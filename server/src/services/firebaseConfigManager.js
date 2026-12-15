const { initializeApp, deleteApp } = require('firebase/app');
const { getFirebaseConfig, DB_PATH } = require('../config');
const db = require('../db/database');

let activeFirebaseApp = null;
let currentStatus = 'INITIALIZING'; // 'NOT_CONFIGURED' | 'CONNECTED' | 'OFFLINE' | 'ERROR'
let lastConnectionError = null;

/**
 * Masks sensitive keys for client/UI consumption.
 */
function maskString(str, visibleChars = 4) {
  if (!str || typeof str !== 'string') return '';
  if (str.length <= visibleChars * 2) return '****';
  return str.substring(0, visibleChars) + '...' + str.substring(str.length - visibleChars);
}

/**
 * Validates configuration structure and sanity.
 */
function validateConfig(config) {
  if (!config || typeof config !== 'object') {
    return { valid: false, error: 'Configuration must be an object.' };
  }
  const { projectId, apiKey, authDomain, appId } = config;
  if (!projectId || typeof projectId !== 'string' || projectId.trim() === '' || projectId === 'your_project_id' || projectId.includes('YOUR_')) {
    return { valid: false, error: 'Valid Firebase Project ID is required in .env.' };
  }
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '' || apiKey === 'your_api_key' || apiKey.includes('YOUR_')) {
    return { valid: false, error: 'Valid Firebase API Key is required in .env.' };
  }
  if (!authDomain || typeof authDomain !== 'string') {
    return { valid: false, error: 'Valid Auth Domain is required in .env.' };
  }
  if (!appId || typeof appId !== 'string') {
    return { valid: false, error: 'Valid App ID is required in .env.' };
  }
  return { valid: true };
}

/**
 * Returns sanitized configuration suitable for UI display and status queries.
 */
function getSanitizedConfig() {
  const config = getFirebaseConfig();

  // Query database state if table exists
  let dbState = null;
  try {
    dbState = db.get('SELECT * FROM firebase_config_state ORDER BY id DESC LIMIT 1');
  } catch (e) {}

  if (!config.isConfigured) {
    return {
      isConfigured: false,
      status: 'NOT_CONFIGURED',
      projectId: config.projectId || 'Not Configured (.env placeholder)',
      environment: config.environment || 'development',
      authDomain: config.authDomain || null,
      storageBucket: config.storageBucket || null,
      apiKeyMasked: null,
      appIdMasked: null,
      source: config.source,
      activeDatabasePath: DB_PATH,
      lastTestedAt: dbState?.last_tested_at || null,
      message: 'Running in Local-Only mode. Configure .env with your Firebase project credentials to enable cloud sync.',
      lastError: lastConnectionError
    };
  }

  return {
    isConfigured: true,
    status: currentStatus,
    projectId: config.projectId,
    environment: config.environment,
    authDomain: config.authDomain,
    storageBucket: config.storageBucket,
    apiKeyMasked: maskString(config.apiKey, 6),
    appIdMasked: maskString(config.appId, 8),
    source: config.source,
    activeDatabasePath: DB_PATH,
    lastTestedAt: dbState?.last_tested_at || null,
    message: currentStatus === 'CONNECTED'
      ? `Connected to Firebase project [${config.projectId}] (via ${config.source})`
      : (currentStatus === 'OFFLINE' ? 'Operating in Offline / Local-Only mode.' : 'Configured via .env. Run connection test to verify.'),
    lastError: lastConnectionError
  };
}

/**
 * Tests connection to the active environment-configured Firebase project.
 * Uses REST check with timeout to verify Google reachability without altering DB.
 */
async function testConnection() {
  const cfg = getFirebaseConfig();
  const validation = validateConfig(cfg);
  if (!validation.valid) {
    return {
      success: false,
      status: 'NOT_CONFIGURED',
      error: validation.error,
      projectId: cfg?.projectId || null
    };
  }

  const { projectId, apiKey } = cfg;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/system/ping?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    const data = await response.json().catch(() => ({}));

    // HTTP 200 or 403 Permission Denied proves that the API Key and Project ID exist on Google Cloud
    if (response.ok || response.status === 403) {
      const now = new Date().toISOString();
      try {
        db.run(`
          INSERT INTO firebase_config_state (
            project_id, environment, auth_domain, storage_bucket, is_connected, last_tested_at, status
          ) VALUES (?, ?, ?, ?, 1, ?, 'CONNECTED')
        `, [projectId, cfg.environment, cfg.authDomain, cfg.storageBucket || null, now]);
        db.forceSave();
      } catch (e) {}

      currentStatus = 'CONNECTED';
      lastConnectionError = null;

      return {
        success: true,
        status: 'CONNECTED',
        projectId,
        environment: cfg.environment,
        testedAt: now,
        message: `Successfully connected to Firebase project: ${projectId}`
      };
    }

    const errorMsg = data?.error?.message || `HTTP ${response.status}: ${response.statusText}`;
    currentStatus = 'ERROR';
    lastConnectionError = errorMsg;

    return {
      success: false,
      status: 'ERROR',
      projectId,
      error: errorMsg,
      message: `Firebase API Error: ${errorMsg}`
    };

  } catch (netErr) {
    clearTimeout(timeoutId);
    const isTimeout = netErr.name === 'AbortError';
    const isOffline = netErr.code === 'ENOTFOUND' || netErr.code === 'ECONNREFUSED' || isTimeout;
    const errorMsg = isTimeout
      ? 'Connection timed out after 6 seconds.'
      : (isOffline ? 'Network unreachable / offline. Local POS operating smoothly.' : netErr.message);

    currentStatus = 'OFFLINE';
    lastConnectionError = errorMsg;

    return {
      success: false,
      status: 'OFFLINE',
      projectId,
      error: errorMsg,
      message: `Offline / Connection warning: ${errorMsg}`
    };
  }
}

/**
 * Initializes the main Firebase SDK instance on server startup from .env or build config.
 */
async function initializeFirebaseService() {
  const config = getFirebaseConfig();

  if (!config.isConfigured) {
    currentStatus = 'NOT_CONFIGURED';
    console.log('[FIREBASE] Running in Local-Only mode (.env credentials not configured or placeholder).');
    return null;
  }

  const validation = validateConfig(config);
  if (!validation.valid) {
    currentStatus = 'ERROR';
    lastConnectionError = validation.error;
    console.warn(`[FIREBASE] Configuration warning: ${validation.error}. Local-Only mode active.`);
    return null;
  }

  try {
    if (activeFirebaseApp) {
      try {
        await deleteApp(activeFirebaseApp);
      } catch (e) {}
      activeFirebaseApp = null;
    }

    activeFirebaseApp = initializeApp(config, 'vinewood-pos-main');
    console.log(`[FIREBASE] Initialized Firebase SDK for project: ${config.projectId} (${config.environment}) [Source: ${config.source}]`);

    // Asynchronously test connection in background
    testConnection().then(res => {
      if (res.success) {
        console.log(`[FIREBASE] Connection verified: ${res.projectId} (Status: CONNECTED)`);
      } else {
        console.warn(`[FIREBASE] Connection test result: ${res.status} - ${res.error || res.message}`);
      }
    }).catch(e => {
      console.warn('[FIREBASE] Background connection check failed:', e.message);
    });

    return activeFirebaseApp;
  } catch (initErr) {
    currentStatus = 'ERROR';
    lastConnectionError = initErr.message;
    console.error('[FIREBASE] Initialization error:', initErr.message);
    return null;
  }
}

module.exports = {
  validateConfig,
  getSanitizedConfig,
  getEffectiveConfig: getSanitizedConfig,
  testConnection,
  initializeFirebaseService
};
