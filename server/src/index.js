const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { PORT, UPLOADS_DIR, TOURNAMENT_UPLOADS_DIR } = require('./config');
const { getDb, forceSave } = require('./db/database');
const { seedDatabase } = require('./db/seed');

// Route imports
const authRoutes = require('./routes/auth');
const servicesRoutes = require('./routes/services');
const sessionsRoutes = require('./routes/sessions');
const cafeRoutes = require('./routes/cafe');
const billsRoutes = require('./routes/bills');
const customersRoutes = require('./routes/customers');
const membershipsRoutes = require('./routes/memberships');
const loyaltyRoutes = require('./routes/loyalty');
const kdsRoutes = require('./routes/kds');
const reservationsRoutes = require('./routes/reservations');
const reportsRoutes = require('./routes/reports');
const settingsRoutes = require('./routes/settings');
const auditRoutes = require('./routes/audit');
const tournamentsRoutes = require('./routes/tournaments');
const expensesRoutes = require('./routes/expenses');
const publicRoutes = require('./routes/public');
const businessDayRoutes = require('./routes/businessDay');
const merchandiseRoutes = require('./routes/merchandise');
const firebaseConfigRoutes = require('./routes/firebaseConfig');
const { initializeFirebaseService } = require('./services/firebaseConfigManager');
const {
  startBackgroundSync,
  stopBackgroundSync,
  isInitialSyncNeeded,
  performInitialCloudDownload
} = require('./services/cloudSyncEngine');

let initialSyncState = {
  needed: false,
  inProgress: false,
  completed: false,
  error: null,
  stats: null
};

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging in development
app.use((req, res, next) => {
  if (process.env.NODE_ENV !== 'production' && !req.url.startsWith('/assets')) {
    console.log(`[HTTP] ${req.method} ${req.url}`);
  }
  next();
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/cafe', cafeRoutes);
app.use('/api/bills', billsRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/memberships', membershipsRoutes);
app.use('/api/loyalty', loyaltyRoutes);
app.use('/api/kds', kdsRoutes);
app.use('/api/reservations', reservationsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/tournaments', tournamentsRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/business-day', businessDayRoutes);
app.use('/api/merchandise', merchandiseRoutes);
app.use('/api/firebase', firebaseConfigRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', venue: 'VINEWOOD POS', timestamp: new Date().toISOString() });
});

// Initial Cloud Sync State & Retry API
app.get('/api/initial-sync/status', (req, res) => {
  res.json({
    success: true,
    ...initialSyncState
  });
});

app.post('/api/initial-sync/retry', async (req, res) => {
  if (initialSyncState.inProgress) {
    return res.status(409).json({ success: false, error: 'Initial sync is already in progress.' });
  }

  console.log('[STARTUP] Cashier requested initial cloud download retry...');
  initialSyncState.inProgress = true;
  initialSyncState.error = null;

  try {
    const result = await performInitialCloudDownload();
    initialSyncState.completed = true;
    initialSyncState.inProgress = false;
    initialSyncState.stats = result.stats;
    console.log('[STARTUP] Initial cloud download retry succeeded. Starting background sync...');
    startBackgroundSync();
    res.json({ success: true, stats: result.stats });
  } catch (err) {
    initialSyncState.completed = false;
    initialSyncState.inProgress = false;
    initialSyncState.error = err.message || 'Retry failed.';
    console.error('[STARTUP] Initial cloud download retry failed:', err.message);
    res.status(500).json({ success: false, error: initialSyncState.error });
  }
});

app.post('/api/initial-sync/skip', (req, res) => {
  console.log('[STARTUP] Cashier chose to skip cloud download and continue with local default catalogue.');
  initialSyncState.needed = false;
  initialSyncState.completed = true;
  initialSyncState.error = null;
  initialSyncState.inProgress = false;

  try {
    const { recordSyncCheckpoint } = require('./services/cloudSyncEngine');
    recordSyncCheckpoint('initial_sync_completed', '1');
  } catch (e) {}

  res.json({ success: true, message: 'Cloud setup skipped. POS loaded with local database.' });
});

// Configure Firebase credentials on clean installation before restore
app.post('/api/initial-sync/configure', async (req, res) => {
  try {
    const { projectId, apiKey, authDomain, appId } = req.body;
    if (!projectId || !apiKey) {
      return res.status(400).json({ success: false, error: 'Project ID and API Key are required.' });
    }
    const { saveCustomFirebaseConfig } = require('./config');
    saveCustomFirebaseConfig({ projectId, apiKey, authDomain, appId });

    const { initializeFirebaseService } = require('./services/firebaseAuth');
    await initializeFirebaseService();

    const { performInitialCloudDownload } = require('./services/cloudSyncEngine');
    const result = await performInitialCloudDownload();
    initialSyncState.completed = true;
    initialSyncState.inProgress = false;
    initialSyncState.error = null;
    initialSyncState.stats = result.stats;
    res.json({ success: true, stats: result.stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Uploads static directory for tournament screenshots and persistent media (in APPDATA)
if (!fs.existsSync(UPLOADS_DIR)) {
  try { fs.mkdirSync(UPLOADS_DIR, { recursive: true }); } catch (e) {}
}
if (!fs.existsSync(TOURNAMENT_UPLOADS_DIR)) {
  try { fs.mkdirSync(TOURNAMENT_UPLOADS_DIR, { recursive: true }); } catch (e) {}
}
app.use('/uploads', express.static(UPLOADS_DIR));

// Robust resolution of client dist (supports development, standard node, and packaged Electron inside ASAR)
function resolveClientDist() {
  const candidates = [
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(__dirname, '../client/dist'),
    path.join(process.resourcesPath || '', 'client/dist'),
    path.join(process.resourcesPath || '', 'app.asar/client/dist'),
    path.resolve(process.cwd(), 'client/dist')
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(path.join(c, 'index.html'))) {
      return c;
    }
  }
  return path.resolve(__dirname, '../../client/dist');
}

const CLIENT_DIST = resolveClientDist();
app.use(express.static(CLIENT_DIST, { index: false }));

// SPA catch-all and First-Launch Setup Screen
app.get('*', (req, res, next) => {
  if (req.url.startsWith('/api') || req.url.startsWith('/uploads')) return next();

  // If initial cloud synchronization is required but incomplete or failed:
  if (initialSyncState.needed && !initialSyncState.completed) {
    const isQuota = initialSyncState.error && (initialSyncState.error.includes('Quota exceeded') || initialSyncState.error.includes('resource-exhausted') || initialSyncState.error.includes('RESOURCE_EXHAUSTED'));
    
    let errorHtml = '';
    if (initialSyncState.error) {
      if (isQuota) {
        errorHtml = `
          <div class="status-box" style="background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); color: #FDE68A;">
            <div style="font-weight: 700; font-size: 16px; margin-bottom: 6px; color: #F59E0B;">Firebase Daily Quota Reached</div>
            <p style="margin-bottom: 12px; font-size: 13px; opacity: 0.95;">The daily free-tier read quota for this Firebase cloud project has been reached. Your local POS database is ready to use offline.</p>
            <p style="font-size: 12px; opacity: 0.85;">You can click <strong>Continue Offline</strong> to immediately launch and run the POS system without waiting.</p>
          </div>
          <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
            <button class="btn" id="skip-btn" onclick="skipSync()">Continue Offline with Local Database</button>
            <button class="btn btn-secondary" id="retry-btn" onclick="retrySync()">Retry Cloud Download</button>
          </div>
        `;
      } else {
        errorHtml = `
          <div class="status-box error-box">
            <div style="font-weight: 700; font-size: 16px; margin-bottom: 6px; color: #EF4444;">Cloud Connection Notice</div>
            <p style="margin-bottom: 12px; font-size: 13px; opacity: 0.9;">${initialSyncState.error}</p>
            <p style="font-size: 12px; opacity: 0.75;">You can continue directly with your local database and built-in default catalogue, or configure your Firebase connection below.</p>
          </div>
          <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
            <button class="btn" id="retry-btn" onclick="retrySync()">Retry Cloud Download</button>
            <button class="btn btn-secondary" id="skip-btn" onclick="skipSync()">Continue Offline</button>
          </div>
        `;
      }

      // Add expandable Firebase project configuration box
      errorHtml += `
        <div style="margin-top: 22px; border-top: 1px solid rgba(255,255,255,0.12); padding-top: 16px;">
          <a href="javascript:void(0)" onclick="toggleConfigForm()" style="color: #F87171; font-size: 12px; font-weight: 600; text-decoration: underline;">Configure / Import Firebase Project</a>
          <div id="cfg-box" style="display: none; margin-top: 14px; text-align: left; background: rgba(0,0,0,0.4); padding: 16px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.08);">
            <label style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #E2E8F0; display: block; margin-bottom: 4px;">Firebase Project ID</label>
            <input type="text" id="cfg-proj" placeholder="e.g. vinewood-a3e82" style="width: 100%; padding: 8px 12px; margin-bottom: 10px; border-radius: 8px; background: rgba(0,0,0,0.6); border: 1px solid rgba(245, 158, 11, 0.3); color: #fff; font-size: 13px; box-sizing: border-box;">
            
            <label style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #E2E8F0; display: block; margin-bottom: 4px;">Firebase Web API Key</label>
            <input type="text" id="cfg-key" placeholder="AIzaSy..." style="width: 100%; padding: 8px 12px; margin-bottom: 12px; border-radius: 8px; background: rgba(0,0,0,0.6); border: 1px solid rgba(245, 158, 11, 0.3); color: #fff; font-size: 13px; box-sizing: border-box;">
            
            <button class="btn" style="width: 100%; padding: 10px;" id="cfg-save-btn" onclick="saveFirebaseConfig()">Save & Connect Cloud</button>
          </div>
        </div>
      `;
    } else {
      errorHtml = `
        <div class="status-box">
          <div class="spinner"></div>
          <div style="font-weight: 600; font-size: 15px; margin-bottom: 4px; color: #F59E0B;">Downloading Business Records...</div>
          <p style="font-size: 13px; opacity: 0.8;">Populating stations, products, customers, and order history from Vinewood Cloud.</p>
        </div>
      `;
    }

    return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>VINEWOOD POS - Cloud Setup</title>
  <link rel="icon" href="/favicon.ico">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: radial-gradient(circle at 50% 20%, #3B0D11 0%, #1A0507 70%, #0D0203 100%);
      color: #FDF2F2;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      background: rgba(30, 8, 10, 0.92);
      border: 1px solid rgba(245, 158, 11, 0.25);
      backdrop-filter: blur(12px);
      border-radius: 20px;
      padding: 40px;
      max-width: 480px;
      width: 100%;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.8);
    }
    .logo {
      width: 120px;
      height: 120px;
      border-radius: 16px;
      margin: 0 auto 18px auto;
      display: block;
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);
      object-fit: cover;
    }
    h1 {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.5px;
      margin-bottom: 6px;
      color: #FFFFFF;
    }
    .subtitle {
      font-size: 13px;
      color: #F87171;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      font-weight: 600;
      margin-bottom: 24px;
    }
    .status-box {
      background: rgba(0, 0, 0, 0.35);
      border-radius: 12px;
      padding: 18px;
      margin-bottom: 20px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 14px;
      line-height: 1.5;
    }
    .error-box {
      background: rgba(220, 38, 38, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.35);
      color: #FECACA;
    }
    .spinner {
      border: 3px solid rgba(245, 158, 11, 0.2);
      border-top: 3px solid #F59E0B;
      border-radius: 50%;
      width: 32px;
      height: 32px;
      animation: spin 1s linear infinite;
      margin: 0 auto 12px auto;
    }
    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    .btn {
      background: linear-gradient(135deg, #B91C1C 0%, #7F1D1D 100%);
      color: #FFFFFF;
      border: 1px solid #DC2626;
      border-radius: 10px;
      padding: 12px 28px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 4px 14px rgba(185, 28, 28, 0.4);
    }
    .btn:hover:not(:disabled) {
      background: linear-gradient(135deg, #DC2626 0%, #991B1B 100%);
      transform: translateY(-1px);
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .btn-secondary {
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #E2E8F0;
      box-shadow: none;
    }
    .btn-secondary:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.18);
      border-color: rgba(255, 255, 255, 0.35);
      color: #FFFFFF;
      transform: translateY(-1px);
    }
    .footer-note {
      margin-top: 20px;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.4);
    }
  </style>
</head>
<body>
  <div class="card">
    <img src="/logo.png" alt="VINEWOOD" class="logo" onerror="this.style.display='none'">
    <h1>First-Time Cloud Setup</h1>
    <div class="subtitle">VINEWOOD POINT OF SALE</div>

    <div id="content">
      ${errorHtml}
    </div>

    <div class="footer-note">Vinewood POS & Entertainment Management System</div>
  </div>

  <script>
    async function retrySync() {
      const btn = document.getElementById('retry-btn');
      if (btn) {
        btn.disabled = true;
        btn.innerText = 'Connecting to Cloud...';
      }
      try {
        const res = await fetch('/api/initial-sync/retry', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          if (btn) btn.innerText = 'Success! Loading POS...';
          setTimeout(() => { window.location.reload(); }, 1200);
        } else {
          alert('Retry failed: ' + (data.error || 'Check internet connectivity'));
          if (btn) {
            btn.disabled = false;
            btn.innerText = 'Retry Cloud Download';
          }
        }
      } catch (e) {
        alert('Server unreachable. Please wait a moment and try again.');
        if (btn) {
          btn.disabled = false;
          btn.innerText = 'Retry Cloud Download';
        }
      }
    }

    async function skipSync() {
      const btn = document.getElementById('skip-btn');
      if (btn) {
        btn.disabled = true;
        btn.innerText = 'Starting POS...';
      }
      try {
        await fetch('/api/initial-sync/skip', { method: 'POST' });
        window.location.reload();
      } catch (e) {
        window.location.reload();
      }
    }

    function toggleConfigForm() {
      const box = document.getElementById('cfg-box');
      if (box) {
        box.style.display = box.style.display === 'none' ? 'block' : 'none';
      }
    }

    async function saveFirebaseConfig() {
      const proj = document.getElementById('cfg-proj').value.trim();
      const key = document.getElementById('cfg-key').value.trim();
      if (!proj || !key) {
        alert('Please enter both Firebase Project ID and Web API Key.');
        return;
      }
      const btn = document.getElementById('cfg-save-btn');
      if (btn) {
        btn.disabled = true;
        btn.innerText = 'Saving & Connecting...';
      }
      try {
        const res = await fetch('/api/initial-sync/configure', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: proj, apiKey: key })
        });
        const data = await res.json();
        if (data.success) {
          alert('Firebase configuration saved successfully! Downloading cloud records...');
          window.location.reload();
        } else {
          alert('Configuration failed: ' + (data.error || 'Invalid credentials'));
          if (btn) {
            btn.disabled = false;
            btn.innerText = 'Save & Connect Cloud';
          }
        }
      } catch (e) {
        alert('Server error saving config: ' + e.message);
        if (btn) {
          btn.disabled = false;
          btn.innerText = 'Save & Connect Cloud';
        }
      }
    }

    // Auto-poll if sync was initiated on startup
    setInterval(async () => {
      try {
        const res = await fetch('/api/initial-sync/status');
        const data = await res.json();
        if (data.completed) {
          window.location.reload();
        }
      } catch (e) {}
    }, 2500);
  </script>
</body>
</html>`);
  }

  const indexPath = path.resolve(CLIENT_DIST, 'index.html');
  res.sendFile(indexPath, err => {
    if (err) {
      res.status(200).send(`
        <!DOCTYPE html>
        <html>
        <head><title>VINEWOOD POS Server Running</title><style>body{background:#0d1117;color:#fff;font-family:sans-serif;padding:40px;text-align:center;}</style></head>
        <body>
          <h1>VINEWOOD POS Server is Online</h1>
          <p>API is active on port ${PORT}. Building frontend interface...</p>
        </body>
        </html>
      `);
    }
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Something went wrong. Please try again.'
  });
});

let httpServerInstance = null;

// Graceful shutdown helper
function stopServer() {
  console.log('[SERVER] Gracefully stopping services...');
  try {
    stopBackgroundSync();
  } catch (e) {
    console.warn('[SERVER] Error stopping sync:', e.message);
  }
  try {
    forceSave();
  } catch (e) {
    console.warn('[SERVER] Error saving DB:', e.message);
  }
  if (httpServerInstance) {
    try {
      httpServerInstance.close();
      httpServerInstance = null;
    } catch (e) {}
  }
}

// Graceful shutdown signals
process.on('SIGINT', () => {
  console.log('\n[SERVER] Gracefully shutting down (SIGINT)...');
  stopServer();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n[SERVER] Terminating (SIGTERM)...');
  stopServer();
  process.exit(0);
});

// Server Initialization
async function startServer(portOverride) {
  try {
    await getDb();
    await initializeFirebaseService();

    // Verify project identity & handle project switching if configured project changed
    try {
      const { handleProjectIdentity } = require('./services/projectManager');
      const { getEffectiveConfig } = require('./services/firebaseConfigManager');
      const eff = getEffectiveConfig();
      if (eff && eff.projectId) {
        handleProjectIdentity(eff.projectId);
      }
    } catch (pmErr) {
      console.warn('[STARTUP] Project identity check notice:', pmErr.message);
    }

    // Check if first-launch initial cloud download is needed
    if (isInitialSyncNeeded()) {
      console.log('[STARTUP] Fresh local installation detected. Initiating initial cloud data download...');
      initialSyncState.needed = true;
      initialSyncState.inProgress = true;

      try {
        const downloadRes = await performInitialCloudDownload();
        initialSyncState.completed = true;
        initialSyncState.inProgress = false;
        initialSyncState.stats = downloadRes.stats;
        console.log('[STARTUP] First-launch cloud download succeeded. Starting normal background sync worker...');
        startBackgroundSync();
      } catch (err) {
        initialSyncState.completed = false;
        initialSyncState.inProgress = false;
        initialSyncState.error = err.message || 'Failed to download cloud data.';
        console.error('[STARTUP] First-launch cloud download failed:', err.message);
        console.warn('[STARTUP] Background outbox sync suspended to protect cloud data until initial setup completes.');
      }
    } else {
      // Subsequent launch or existing local data preserved
      initialSyncState.needed = false;
      initialSyncState.completed = true;
      console.log('[STARTUP] Database already initialized. Starting background sync worker...');
      startBackgroundSync();
      try {
        const { flushOutbox } = require('./services/cloudSyncEngine');
        flushOutbox(50).catch(err => console.warn('[STARTUP] Pending outbox flush notice:', err.message));
      } catch (e) {}
    }

    const listenPort = portOverride || PORT;
    return new Promise((resolve, reject) => {
      httpServerInstance = app.listen(listenPort, '0.0.0.0', () => {
        console.log('====================================================');
        console.log(`  VINEWOOD POS & Management System is LIVE!`);
        console.log(`  Local Server:   http://localhost:${listenPort}`);
        console.log(`  Environment:    ${process.env.NODE_ENV || 'production'}`);
        console.log('====================================================');
        resolve({ app, server: httpServerInstance, port: listenPort });
      });

      httpServerInstance.on('error', (err) => {
        console.error('[SERVER LISTEN ERROR]', err);
        reject(err);
      });
    });
  } catch (err) {
    console.error('[INIT ERROR] Failed to start server:', err);
    throw err;
  }
}

if (require.main === module) {
  startServer().catch(() => process.exit(1));
}

module.exports = { app, startServer, stopServer };
