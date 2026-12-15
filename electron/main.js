const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');

// Self-Contained Application Configuration (Strictly Inside Software Directory)
const {
  APP_DIR,
  DATA_DIR,
  LOGS_DIR,
  ACTIVE_PROJECT_ID,
  ensureDirectoriesAndSeed,
  checkAppDirectoryWritable
} = require('../server/src/config');

// Ensure all application directories exist
ensureDirectoriesAndSeed();

// Explicitly verify application directory write permissions
const writeCheck = checkAppDirectoryWritable();
if (!writeCheck.writable) {
  dialog.showErrorBox(
    'Vinewood POS - Storage Permission Error',
    `The application directory "${APP_DIR}" is not writable.\n\nPlease ensure you have write permissions or move Vinewood POS to a user-writable folder.`
  );
}

// 1. Self-Contained Chromium Storage (localStorage, IndexedDB, Cookies, Cache)
const projectElectronDir = path.join(DATA_DIR, 'electron');
if (!fs.existsSync(projectElectronDir)) {
  try { fs.mkdirSync(projectElectronDir, { recursive: true }); } catch (e) {}
}
app.setPath('userData', projectElectronDir);

// 2. Single Instance Lock (POS must run on single active instance)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  console.log('[ELECTRON] Another instance of VINEWOOD POS is already running. Quitting duplicate...');
  app.quit();
  process.exit(0);
}

// 3. Persistent Logging Setup in <AppDir>/logs/
if (!fs.existsSync(LOGS_DIR)) {
  try { fs.mkdirSync(LOGS_DIR, { recursive: true }); } catch (err) {}
}

const logFilePath = path.join(LOGS_DIR, 'desktop.log');
const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

function formatArg(a) {
  if (a instanceof Error) {
    return `${a.name}: ${a.message}\n${a.stack}`;
  }
  if (typeof a === 'object' && a !== null) {
    if (a.message || a.stack) {
      return `${a.message || 'Error'}\n${a.stack || ''}`;
    }
    try { return JSON.stringify(a); } catch (e) { return String(a); }
  }
  return String(a);
}

function appendLog(level, ...args) {
  const timestamp = new Date().toISOString();
  const message = args.map(formatArg).join(' ');
  const formatted = `[${timestamp}] [${level}] ${message}\n`;
  process.stdout.write(formatted);
  try {
    logStream.write(formatted);
  } catch (e) {}
}

const originalLog = console.log;
const originalWarn = console.warn;
const originalError = console.error;

console.log = (...args) => { appendLog('INFO', ...args); };
console.warn = (...args) => { appendLog('WARN', ...args); };
console.error = (...args) => { appendLog('ERROR', ...args); };

console.log('====================================================');
console.log(`  VINEWOOD POS Desktop Application Starting`);
console.log(`  Application Dir: ${APP_DIR}`);
console.log(`  Data Directory:  ${DATA_DIR}`);
console.log(`  Logs Directory:  ${LOGS_DIR}`);
console.log(`  UserData Dir:    ${projectElectronDir}`);
console.log(`  Version:         ${app.getVersion()}`);
console.log(`  Electron:        ${process.versions.electron}`);
console.log(`  Node:            ${process.versions.node}`);
console.log('====================================================');

// 3. Port Finder
function findFreePort(startPort = 5000) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(startPort, '127.0.0.1', () => {
      server.once('close', () => resolve(startPort));
      server.close();
    });
    server.on('error', () => {
      resolve(findFreePort(startPort + 1));
    });
  });
}

let mainWindow = null;
let serverProcess = null;
let activePort = 5000;

// 4. Start Server Programmatically
async function initBackendServer() {
  try {
    activePort = await findFreePort(5000);
    console.log(`[ELECTRON] Launching integrated Express backend on port ${activePort}...`);
    
    // Require backend from server/src/index.js
    const serverModule = require('../server/src/index');
    serverProcess = serverModule;
    await serverModule.startServer(activePort);
    console.log(`[ELECTRON] Integrated backend successfully running on http://127.0.0.1:${activePort}`);
    return activePort;
  } catch (err) {
    console.error('[ELECTRON] Failed to start backend server:', err);
    throw err;
  }
}

// 5. Create Main Application Window
function createMainWindow(port) {
  const iconCandidates = [
    path.resolve(__dirname, '../build/icon.ico'),
    path.resolve(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath || '', 'build/icon.ico'),
    path.join(process.resourcesPath || '', 'icon.ico')
  ];
  let resolvedIcon = undefined;
  for (const c of iconCandidates) {
    if (c && fs.existsSync(c)) {
      resolvedIcon = c;
      break;
    }
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'VINEWOOD POS & Management System',
    icon: resolvedIcon,
    autoHideMenuBar: true,
    backgroundColor: '#20050A',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false
    }
  });

  const appUrl = `http://127.0.0.1:${port}`;
  console.log(`[ELECTRON] Loading VINEWOOD POS UI from ${appUrl}`);
  mainWindow.loadURL(appUrl);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
    console.log('[ELECTRON] Main POS window displayed to user.');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Handle second instance activation
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    console.log('[ELECTRON] Second instance blocked; brought existing window to front.');
  }
});

// 6. IPC Handlers
ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('get-app-version', () => app.getVersion());

// 7. Application Lifecycle Management
app.whenReady().then(async () => {
  try {
    const port = await initBackendServer();
    createMainWindow(port);
  } catch (err) {
    console.error('[ELECTRON FATAL] Error during startup:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && activePort) {
      createMainWindow(activePort);
    }
  });
});

// Clean shutdown
let isQuitting = false;
async function cleanShutdown() {
  if (isQuitting) return;
  isQuitting = true;
  console.log('[ELECTRON] Closing application, stopping server and flushing database...');
  if (serverProcess && typeof serverProcess.stopServer === 'function') {
    try {
      serverProcess.stopServer();
    } catch (e) {
      console.warn('[ELECTRON] Error stopping backend:', e.message);
    }
  }
}

app.on('before-quit', async (e) => {
  await cleanShutdown();
});

app.on('window-all-closed', async () => {
  await cleanShutdown();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
