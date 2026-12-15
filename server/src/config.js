const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

/**
 * Resolves the root application directory:
 * 1. Explicit override via VINEWOOD_APP_DIR
 * 2. In packaged Electron: directory containing VinewoodPOS.exe (path.dirname(process.execPath))
 * 3. In development / Node CLI: workspace root directory (path.resolve(__dirname, '../..'))
 * 
 * STRICT ARCHITECTURE RULE:
 * Absolutely NO persistent data is stored in %APPDATA%, %LOCALAPPDATA%, or external directories.
 * Everything remains 100% self-contained in the application's own directory.
 */
function resolveAppDirectory() {
  if (process.env.VINEWOOD_APP_DIR) {
    return path.resolve(process.env.VINEWOOD_APP_DIR);
  }
  if (process.resourcesPath && !process.defaultApp) {
    return path.dirname(process.execPath);
  }
  return path.resolve(__dirname, '../..');
}

const APP_DIR = resolveAppDirectory();
const SERVER_ROOT = path.resolve(__dirname, '..');

// Multi-path dotenv loader (checks application root .env, server/.env, or cwd/.env)
const envCandidates = [
  path.resolve(APP_DIR, '.env'),
  path.resolve(SERVER_ROOT, '.env'),
  path.resolve(process.cwd(), '.env')
];
for (const envFile of envCandidates) {
  if (fs.existsSync(envFile)) {
    dotenv.config({ path: envFile });
  }
}

// -----------------------------------------------------------------------------
// SELF-CONTAINED APPLICATION DIRECTORIES
// Expected structure:
// VinewoodPOS/
//   - VinewoodPOS.exe
//   - config/
//     - firebase.config.json
//   - data/
//     - vinewood.sqlite
//   - backups/
//   - logs/
//   - uploads/
// -----------------------------------------------------------------------------
const CONFIG_DIR = path.join(APP_DIR, 'config');
const DATA_DIR = path.join(APP_DIR, 'data');
const BACKUPS_DIR = path.join(APP_DIR, 'backups');
const LOGS_DIR = path.join(APP_DIR, 'logs');
const UPLOADS_DIR = path.join(APP_DIR, 'uploads');
const TOURNAMENT_UPLOADS_DIR = path.join(UPLOADS_DIR, 'tournaments');
const ARCHIVES_DIR = path.join(APP_DIR, 'archives');

// Explicit database path override or self-contained data directory
const DB_PATH = process.env.DATABASE_PATH
  ? (path.isAbsolute(process.env.DATABASE_PATH) ? process.env.DATABASE_PATH : path.resolve(APP_DIR, process.env.DATABASE_PATH))
  : path.join(DATA_DIR, 'vinewood.sqlite');

/**
 * Ensures all required application subdirectories exist inside the application directory.
 */
function ensureDirectoriesAndSeed() {
  const dirs = [
    APP_DIR,
    CONFIG_DIR,
    DATA_DIR,
    BACKUPS_DIR,
    LOGS_DIR,
    UPLOADS_DIR,
    TOURNAMENT_UPLOADS_DIR,
    ARCHIVES_DIR
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch (err) {
        console.error(`[STORAGE ERROR] Could not create directory "${dir}":`, err.message);
      }
    }
  }
}

/**
 * Explicitly tests whether the application directory is writable.
 * Never silently redirects storage outside the application directory!
 */
function checkAppDirectoryWritable() {
  try {
    ensureDirectoriesAndSeed();
    const testFile = path.join(DATA_DIR, `.write_test_${Date.now()}`);
    fs.writeFileSync(testFile, 'writable_check');
    fs.unlinkSync(testFile);
    return { writable: true };
  } catch (err) {
    const errorMsg = `[STORAGE FATAL] The application directory "${APP_DIR}" is not writable: ${err.message}. Please run as Administrator or move/install to a user-writable directory.`;
    console.error(errorMsg);
    return { writable: false, error: errorMsg };
  }
}

/**
 * Returns Firebase configuration:
 * 1. From local persistent config file in config/firebase.config.json
 * 2. From environment variables (development & staging)
 * 3. Fallback to embedded build config (used in packaged production EXE where .env is omitted)
 * 4. Graceful unconfigured fallback
 * 
 * STRICT RULE: No reading from %APPDATA% or external directories!
 */
function getFirebaseConfig() {
  // 1. Check local persistent config file in config/firebase.config.json
  const customConfigPath = path.join(CONFIG_DIR, 'firebase.config.json');
  if (fs.existsSync(customConfigPath)) {
    try {
      const customConfig = JSON.parse(fs.readFileSync(customConfigPath, 'utf-8'));
      if (customConfig.projectId && customConfig.apiKey && customConfig.projectId !== 'your_project_id') {
        return {
          ...customConfig,
          source: 'config_file',
          isConfigured: true
        };
      }
    } catch (e) {
      console.warn('[FIREBASE] Error reading config/firebase.config.json:', e.message);
    }
  }

  // 2. Check process.env (VITE_FIREBASE_* or FIREBASE_*)
  const apiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '';
  const authDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || '';
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '';
  const storageBucket = process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || '';
  const messagingSenderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID || '';
  const appId = process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '';
  const environment = process.env.VITE_FIREBASE_ENVIRONMENT || process.env.NODE_ENV || 'development';

  if (projectId && apiKey && projectId !== 'your_project_id' && !projectId.includes('YOUR_')) {
    return {
      apiKey,
      authDomain,
      projectId,
      storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
      messagingSenderId,
      appId,
      environment,
      source: 'environment',
      isConfigured: true
    };
  }

  // 3. Fallback: check embedded build config (used in packaged production EXE)
  const buildConfigPath = path.resolve(__dirname, 'config', 'firebase.build.json');
  if (fs.existsSync(buildConfigPath)) {
    try {
      const buildConfig = JSON.parse(fs.readFileSync(buildConfigPath, 'utf-8'));
      if (buildConfig.projectId && buildConfig.apiKey && buildConfig.projectId !== 'your_project_id') {
        return {
          ...buildConfig,
          source: 'build',
          isConfigured: true
        };
      }
    } catch (e) {
      console.warn('[FIREBASE] Error reading embedded build config:', e.message);
    }
  }

  // 4. Unconfigured fallback
  return {
    apiKey: apiKey || '',
    authDomain: authDomain || '',
    projectId: projectId || 'Not Configured',
    storageBucket: storageBucket || '',
    messagingSenderId: messagingSenderId || '',
    appId: appId || '',
    environment,
    source: 'none',
    isConfigured: false
  };
}

/**
 * Saves custom Firebase configuration into the application's own config/firebase.config.json.
 */
function saveCustomFirebaseConfig(configObj) {
  if (!configObj || typeof configObj !== 'object' || !configObj.projectId || !configObj.apiKey) {
    throw new Error('Valid projectId and apiKey are required.');
  }
  if (!fs.existsSync(CONFIG_DIR)) {
    try { fs.mkdirSync(CONFIG_DIR, { recursive: true }); } catch (e) {}
  }
  const customConfigPath = path.join(CONFIG_DIR, 'firebase.config.json');
  fs.writeFileSync(customConfigPath, JSON.stringify({
    apiKey: configObj.apiKey,
    authDomain: configObj.authDomain || `${configObj.projectId}.firebaseapp.com`,
    projectId: configObj.projectId,
    storageBucket: configObj.storageBucket || `${configObj.projectId}.firebasestorage.app`,
    messagingSenderId: configObj.messagingSenderId || '',
    appId: configObj.appId || '',
    environment: configObj.environment || 'production',
    savedAt: new Date().toISOString()
  }, null, 2), 'utf-8');
  return { success: true, path: customConfigPath };
}

function getActiveProjectNamespace() {
  const cfg = getFirebaseConfig();
  if (cfg && cfg.projectId && cfg.isConfigured && cfg.projectId !== 'your_project_id') {
    return cfg.projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  return 'local_default';
}

module.exports = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'vinewood_dev_jwt_secret_change_in_production',
  JWT_EXPIRES_IN: '24h',
  SERVER_ROOT,
  APP_DIR,
  BASE_DATA_DIR: APP_DIR,
  PROJECT_DIR: APP_DIR,
  ACTIVE_PROJECT_ID: getActiveProjectNamespace(),
  CONFIG_DIR,
  DATA_DIR,
  BACKUPS_DIR,
  LOGS_DIR,
  UPLOADS_DIR,
  TOURNAMENT_UPLOADS_DIR,
  ARCHIVES_DIR,
  DB_PATH,
  DB_DIR: DATA_DIR,
  ensureDirectoriesAndSeed,
  checkAppDirectoryWritable,
  getFirebaseConfig,
  saveCustomFirebaseConfig
};
