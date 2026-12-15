const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const {
  DB_PATH,
  DB_DIR,
  BACKUPS_DIR,
  ARCHIVES_DIR,
  ensureDirectoriesAndSeed
} = require('../config');

let dbInstance = null;
let SQL = null;
let saveTimeout = null;
let transactionDepth = 0;
let hooksRegistered = false;

function ensureDataDir() {
  ensureDirectoriesAndSeed();
}

/**
 * Creates a verified startup backup into BACKUPS_DIR,
 * maintaining up to 10 most recent backups.
 */
function createStartupBackup() {
  try {
    if (!fs.existsSync(DB_PATH)) return;
    const stat = fs.statSync(DB_PATH);
    if (stat.size === 0) return;

    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }

    const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUPS_DIR, `vinewood_backup_${dateStr}.sqlite`);
    fs.copyFileSync(DB_PATH, backupFile);

    // Keep only last 10 backups
    const files = fs.readdirSync(BACKUPS_DIR)
      .filter(f => f.startsWith('vinewood_backup_') && f.endsWith('.sqlite'))
      .map(f => ({ name: f, time: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
      .sort((a, b) => b.time - a.time);

    if (files.length > 10) {
      for (const old of files.slice(10)) {
        try { fs.unlinkSync(path.join(BACKUPS_DIR, old.name)); } catch (e) {}
      }
    }
    console.log(`[DB] Created startup database backup: ${path.basename(backupFile)}`);
  } catch (err) {
    console.warn('[DB] Warning creating startup backup:', err.message);
  }
}

/**
 * Atomic write-replace:
 * Exports the SQLite database in memory, writes to a temporary file (.tmp),
 * flushes, and atomically replaces DB_PATH.
 */
function saveToDisk() {
  if (!dbInstance || transactionDepth > 0) return;
  try {
    ensureDataDir();
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    const tempPath = DB_PATH + '.tmp';

    fs.writeFileSync(tempPath, buffer);

    try {
      fs.renameSync(tempPath, DB_PATH);
    } catch (err) {
      if (err.code === 'EEXIST' || err.code === 'EPERM' || err.code === 'EBUSY') {
        try {
          fs.unlinkSync(DB_PATH);
          fs.renameSync(tempPath, DB_PATH);
        } catch (unlinkErr) {
          fs.copyFileSync(tempPath, DB_PATH);
          try { fs.unlinkSync(tempPath); } catch (e) {}
        }
      } else {
        throw err;
      }
    }
  } catch (err) {
    console.error('[DB] Error persisting SQLite database to disk:', err);
  }
}

function scheduleSave() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(saveToDisk, 50);
}

function forceSave() {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  if (!dbInstance) return;
  if (transactionDepth > 0) {
    scheduleSave();
    return;
  }
  saveToDisk();
}

/**
 * Register clean shutdown signal hooks
 */
function registerShutdownHooks() {
  if (hooksRegistered) return;
  hooksRegistered = true;

  const handleExit = (signal) => {
    try {
      if (dbInstance) {
        console.log(`[DB] Flushing database before exit (${signal})...`);
        forceSave();
      }
    } catch (e) {
      console.error('[DB] Error flushing database on shutdown:', e);
    }
  };

  process.on('SIGINT', () => handleExit('SIGINT'));
  process.on('SIGTERM', () => handleExit('SIGTERM'));
  process.on('beforeExit', () => handleExit('beforeExit'));
}

/**
 * Resolves sql-wasm.wasm binary buffer matching the exact loaded sql.js module
 * across local development, standard Node.js, and packaged Electron (ASAR / asar.unpacked).
 */
function getSqlWasmBinary() {
  try {
    // 1. Resolve relative to the exact sql.js module that was loaded by require('sql.js')
    const sqlJsMain = require.resolve('sql.js');
    const directWasm = path.resolve(path.dirname(sqlJsMain), 'sql-wasm.wasm');
    if (fs.existsSync(directWasm)) {
      return fs.readFileSync(directWasm);
    }
    const distWasm = path.resolve(path.dirname(sqlJsMain), 'dist', 'sql-wasm.wasm');
    if (fs.existsSync(distWasm)) {
      return fs.readFileSync(distWasm);
    }
  } catch (err) {
    // fallback if require.resolve fails
  }

  const resourcesDir = process.resourcesPath || '';
  const candidates = [
    // 2. Packaged Electron app.asar.unpacked
    path.join(resourcesDir, 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(resourcesDir, 'app.asar.unpacked', 'server', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    // 3. Extra resources
    path.join(resourcesDir, 'sql-wasm.wasm'),
    // 4. Local node_modules candidates
    path.resolve(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(__dirname, '../../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'server/node_modules/sql.js/dist/sql-wasm.wasm')
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      try {
        return fs.readFileSync(p);
      } catch (err) {
        console.warn(`[DB] Found WASM at ${p} but could not read:`, err.message);
      }
    }
  }
  return null;
}

/**
 * Resolves schema.sql content across development, standard Node, and packaged Electron (ASAR).
 */
function resolveSchemaSql() {
  const candidates = [
    path.resolve(__dirname, 'schema.sql'),
    path.join(process.resourcesPath || '', 'server/src/db/schema.sql'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked/server/src/db/schema.sql'),
    path.join(process.resourcesPath || '', 'app.asar/server/src/db/schema.sql'),
    path.resolve(process.cwd(), 'server/src/db/schema.sql')
  ];

  for (const c of candidates) {
    if (c && fs.existsSync(c)) {
      try {
        const content = fs.readFileSync(c, 'utf8');
        if (content && content.length > 100) {
          console.log(`[DB] Resolved base schema.sql from: ${c}`);
          return content;
        }
      } catch (e) {
        console.warn(`[DB] Found schema file at ${c} but could not read:`, e.message);
      }
    }
  }
  throw new Error('Critical: schema.sql could not be found in any expected location.');
}

async function getDb() {
  if (dbInstance) return dbInstance;

  ensureDataDir();
  registerShutdownHooks();

  const wasmBinary = getSqlWasmBinary();
  SQL = await initSqlJs(wasmBinary ? { wasmBinary } : {});

  let isBrandNewDb = false;

  if (fs.existsSync(DB_PATH)) {
    try {
      const fileBuffer = fs.readFileSync(DB_PATH);
      if (fileBuffer.length === 0) {
        throw new Error('Database file is 0 bytes.');
      }
      dbInstance = new SQL.Database(fileBuffer);
      // Create backup on successful load
      createStartupBackup();
    } catch (e) {
      console.warn('[DB] Could not load existing DB file, attempting recovery or fresh database:', e.message);
      
      // Attempt recovery from latest backup if exists
      let recovered = false;
      if (fs.existsSync(BACKUPS_DIR)) {
        const backups = fs.readdirSync(BACKUPS_DIR)
          .filter(f => f.startsWith('vinewood_backup_') && f.endsWith('.sqlite'))
          .map(f => ({ name: f, time: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
          .sort((a, b) => b.time - a.time);

        if (backups.length > 0) {
          try {
            const recoveryFile = path.join(BACKUPS_DIR, backups[0].name);
            console.log(`[DB] Restoring from recent backup: ${recoveryFile}`);
            const recoveryBuffer = fs.readFileSync(recoveryFile);
            dbInstance = new SQL.Database(recoveryBuffer);
            recovered = true;
          } catch (recErr) {
            console.error('[DB] Recovery from backup failed:', recErr.message);
          }
        }
      }

      if (!recovered) {
        dbInstance = new SQL.Database();
        isBrandNewDb = true;
      }
    }
  } else {
    dbInstance = new SQL.Database();
    isBrandNewDb = true;
  }

  // 1. Check if base schema exists in database
  let hasBaseTables = false;
  try {
    const checkSettings = dbInstance.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='settings';");
    hasBaseTables = Boolean(checkSettings && checkSettings.length > 0 && checkSettings[0].values && checkSettings[0].values.length > 0);
  } catch (e) {
    hasBaseTables = false;
  }

  // 2. If empty or missing base tables, run schema.sql FIRST before migrations!
  if (!hasBaseTables || isBrandNewDb) {
    console.log('[DB] Base schema not detected. Initializing database schema from schema.sql...');
    const schemaSql = resolveSchemaSql();
    dbInstance.run(schemaSql);
    console.log('[DB] Base schema applied successfully.');
  }

  // 3. Enable foreign keys
  dbInstance.run('PRAGMA foreign_keys = ON;');

  // 4. Run dynamic schema migrations in order
  const { runMigrations } = require('./migrations');
  runMigrations(dbInstance);

  // 5. Verify all required core tables exist
  const requiredTables = [
    'settings', 'gst_settings', 'users', 'roles', 'permissions',
    'services', 'stations', 'products', 'memberships',
    'bills', 'bill_items', 'entertainment_sessions', 'payments',
    'offline_sync_outbox', 'cloud_sync_metadata'
  ];
  for (const tbl of requiredTables) {
    const check = dbInstance.exec(`SELECT name FROM sqlite_master WHERE type='table' AND name='${tbl}';`);
    if (!check || check.length === 0 || check[0].values.length === 0) {
      throw new Error(`CRITICAL: Required table "${tbl}" is missing from database after initialization.`);
    }
  }

  // 6. Ensure default system administrator exists if users table is empty
  try {
    const userCheck = dbInstance.exec('SELECT count(*) FROM users;');
    const uCount = (userCheck && userCheck.length > 0 && userCheck[0].values.length > 0) ? userCheck[0].values[0][0] : 0;
    if (uCount === 0) {
      // Ensure admin role exists in roles table
      dbInstance.run(`
        INSERT OR IGNORE INTO roles (id, name, display_name, description, is_system)
        VALUES (1, 'ADMIN', 'System Administrator', 'Full system access', 1);
      `);

      const bcrypt = require('bcryptjs');
      const hash = bcrypt.hashSync('password123', 10);
      const stmt = dbInstance.prepare(`
        INSERT INTO users (name, username, password_hash, role_id, status)
        VALUES ('System Administrator', 'admin', ?, 1, 'ACTIVE')
      `);
      stmt.bind([hash]);
      stmt.step();
      stmt.free();
      console.log('[SECURITY] Initialized default administrator account (admin / password123).');
    }
  } catch (userErr) {
    console.warn('[SECURITY] Could not verify/seed admin user:', userErr.message);
  }

  // 7. Ensure built-in default catalogue is present
  try {
    const { initializeDefaultCatalog } = require('./defaultCatalog');
    const databaseWrapper = { all, get, run, exec, transaction, forceSave };
    initializeDefaultCatalog(databaseWrapper, { force: false });
  } catch (catErr) {
    console.warn('[CATALOG] Error verifying default catalog:', catErr.message);
  }

  // 8. Enforce project identity and data isolation
  try {
    const { getFirebaseConfig } = require('../config');
    const { handleProjectIdentity } = require('../services/projectManager');
    const cfg = getFirebaseConfig();
    if (cfg && cfg.projectId && cfg.projectId !== 'your_project_id' && !cfg.projectId.includes('YOUR_')) {
      handleProjectIdentity(cfg.projectId);
    }
  } catch (projErr) {
    console.warn('[DB] Project identity check notice:', projErr.message);
  }

  // 9. Save verified database to disk
  forceSave();

  return dbInstance;
}

// Helper: Query multiple rows (returns array of plain JS objects)
function all(sql, params = []) {
  if (!dbInstance) throw new Error('Database not initialized. Call getDb() first.');
  const cleanParams = Array.isArray(params) ? params.map(p => p === undefined ? null : p) : params;
  const stmt = dbInstance.prepare(sql);
  stmt.bind(cleanParams);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

// Helper: Query single row (returns object or null)
function get(sql, params = []) {
  const rows = all(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

// Helper: Execute INSERT/UPDATE/DELETE
function run(sql, params = []) {
  if (!dbInstance) throw new Error('Database not initialized. Call getDb() first.');
  const cleanParams = Array.isArray(params) ? params.map(p => p === undefined ? null : p) : params;
  const stmt = dbInstance.prepare(sql);
  stmt.bind(cleanParams);
  stmt.step();
  stmt.free();

  const lastIdRes = dbInstance.exec('SELECT last_insert_rowid() AS id;');
  const changesRes = dbInstance.exec('SELECT changes() AS changes;');

  const lastInsertRowid = (lastIdRes[0] && lastIdRes[0].values[0]) ? lastIdRes[0].values[0][0] : 0;
  const changes = (changesRes[0] && changesRes[0].values[0]) ? changesRes[0].values[0][0] : 0;

  scheduleSave();
  return { lastInsertRowid, changes };
}

// Helper: Run raw script containing multiple statements
function exec(sql) {
  if (!dbInstance) throw new Error('Database not initialized. Call getDb() first.');
  dbInstance.run(sql);
  scheduleSave();
}

// Helper: Run transaction (supports nested transaction via depth check)
function transaction(fn) {
  if (!dbInstance) throw new Error('Database not initialized. Call getDb() first.');
  
  if (transactionDepth > 0) {
    // Nested call, just execute fn directly
    return fn();
  }

  transactionDepth++;
  dbInstance.run('BEGIN TRANSACTION;');
  try {
    const result = fn();
    dbInstance.run('COMMIT;');
    transactionDepth--;
    // Financial transactions flush immediately to guarantee persistence
    forceSave();
    return result;
  } catch (err) {
    transactionDepth--;
    try {
      dbInstance.run('ROLLBACK;');
    } catch (rbErr) {
      // ignore rollback error if already rolled back by sqlite
    }
    throw err;
  }
}

// Helper to safely format currency / decimal to 2 decimal places
function roundCurrency(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

async function reloadDb(customDbPath = null) {
  if (saveTimeout) clearTimeout(saveTimeout);
  if (!SQL) SQL = await initSqlJs();
  const targetPath = customDbPath || DB_PATH;
  if (fs.existsSync(targetPath)) {
    const fileBuffer = fs.readFileSync(targetPath);
    dbInstance = new SQL.Database(fileBuffer);
    dbInstance.run('PRAGMA foreign_keys = ON;');
    const { runMigrations } = require('./migrations');
    runMigrations(dbInstance);
  }
}

/**
 * Safely archive the current active SQLite database into ARCHIVES_DIR.
 * Called before switching Firebase projects.
 */
function archiveCurrentDatabase(projectId = 'default') {
  if (!dbInstance) return null;
  forceSave();
  try {
    if (!fs.existsSync(ARCHIVES_DIR)) {
      fs.mkdirSync(ARCHIVES_DIR, { recursive: true });
    }
    const cleanProject = (projectId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archiveFileName = `vinewood_archive_${cleanProject}_${timestamp}.sqlite`;
    const archiveFilePath = path.join(ARCHIVES_DIR, archiveFileName);

    if (fs.existsSync(DB_PATH)) {
      fs.copyFileSync(DB_PATH, archiveFilePath);
      console.log(`[DB] Successfully archived current database to: ${archiveFilePath}`);
      return archiveFilePath;
    }
    return null;
  } catch (err) {
    console.error('[DB] Failed to archive current database:', err);
    throw err;
  }
}

/**
 * Resets local database to a clean, fresh state for a new Firebase project.
 */
async function resetToCleanDatabase(initialAdmin = true) {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  if (!SQL) SQL = await initSqlJs();

  dbInstance = new SQL.Database();
  const schemaSql = resolveSchemaSql();
  dbInstance.run(schemaSql);
  dbInstance.run('PRAGMA foreign_keys = ON;');

  const { runMigrations } = require('./migrations');
  runMigrations(dbInstance);

  const databaseWrapper = { all, get, run, exec, transaction, forceSave };
  const { initializeDefaultCatalog } = require('./defaultCatalog');
  initializeDefaultCatalog(databaseWrapper, { force: true });

  forceSave();
  return dbInstance;
}

module.exports = {
  getDb,
  all,
  get,
  run,
  exec,
  transaction,
  forceSave,
  scheduleSave,
  roundCurrency,
  reloadDb,
  archiveCurrentDatabase,
  resetToCleanDatabase,
  createStartupBackup,
  DB_PATH
};
