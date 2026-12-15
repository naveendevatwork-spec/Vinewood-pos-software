const assert = require('assert');
const path = require('path');
const fs = require('fs');
const {
  BASE_DATA_DIR,
  DB_DIR,
  ARCHIVES_DIR,
  BACKUPS_DIR,
  LOGS_DIR,
  DB_PATH,
  getFirebaseConfig
} = require('../src/config');
const db = require('../src/db/database');
const fcm = require('../src/services/firebaseConfigManager');

async function runEnvironmentConfigVerification() {
  console.log('========================================================');
  console.log('  VINEWOOD POS - ENVIRONMENT CONFIG (.ENV) VERIFICATION');
  console.log('========================================================\n');

  // TEST 1: Path Externalization (Local SQLite Remains in %APPDATA%/VinewoodPOS)
  console.log('[TEST 1] Verifying Path Externalization & Directories...');
  assert(fs.existsSync(BASE_DATA_DIR), 'BASE_DATA_DIR must exist');
  assert(fs.existsSync(DB_DIR), 'DB_DIR must exist');
  assert(fs.existsSync(ARCHIVES_DIR), 'ARCHIVES_DIR must exist');
  assert(fs.existsSync(BACKUPS_DIR), 'BACKUPS_DIR must exist');
  assert(fs.existsSync(LOGS_DIR), 'LOGS_DIR must exist');
  assert(fs.existsSync(DB_PATH), 'Active SQLite database must exist in DB_DIR');
  
  // Verify NO runtime dependency on firebase.config.json
  const legacyJsonPath = path.join(BASE_DATA_DIR, 'config', 'firebase.config.json');
  assert(!fs.existsSync(legacyJsonPath), 'Runtime firebase.config.json must NOT exist in %APPDATA%');

  console.log(`  ✓ Data directory: ${BASE_DATA_DIR}`);
  console.log(`  ✓ Database path:  ${DB_PATH}`);
  console.log(`  ✓ Verified zero dependency on external firebase.config.json`);
  console.log('  ✓ TEST 1 PASSED!\n');

  // TEST 2: Database Integrity & Existing Records Intact
  console.log('[TEST 2] Verifying Database Integrity & Existing Records...');
  const dbInstance = await db.getDb();
  assert(dbInstance, 'Database instance must be initialized');

  const users = db.all('SELECT count(*) as cnt FROM users');
  const customers = db.all('SELECT count(*) as cnt FROM customers');
  const stations = db.all('SELECT count(*) as cnt FROM stations');
  const products = db.all('SELECT count(*) as cnt FROM products');
  const bills = db.all('SELECT count(*) as cnt FROM bills');

  console.log(`  ✓ Users in DB:       ${users[0].cnt}`);
  console.log(`  ✓ Customers in DB:   ${customers[0].cnt}`);
  console.log(`  ✓ Stations in DB:    ${stations[0].cnt}`);
  console.log(`  ✓ Cafe Products:     ${products[0].cnt}`);
  console.log(`  ✓ Total Bills in DB: ${bills[0].cnt}`);

  assert(users[0].cnt > 0, 'Users must exist in database');
  assert(stations[0].cnt > 0, 'Stations must exist in database');
  assert(products[0].cnt > 0, 'Products must exist in database');
  console.log('  ✓ TEST 2 PASSED!\n');

  // TEST 3: Atomic Durability & Force Save
  console.log('[TEST 3] Verifying Atomic Write-Replace & Transaction Commit...');
  db.transaction(() => {
    db.run(
      'INSERT INTO audit_logs (user_name, action, entity_type, reason, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
      ['TestRunner', 'DURABILITY_TEST', 'VERIFICATION', 'Testing atomic write-replace on transaction commit']
    );
  });

  const testLog = db.get('SELECT * FROM audit_logs WHERE action = ?', ['DURABILITY_TEST']);
  assert(testLog, 'Inserted transaction log must exist in database');
  db.run('DELETE FROM audit_logs WHERE action = ?', ['DURABILITY_TEST']);
  db.forceSave();
  console.log('  ✓ Atomic write-replace and transaction commit passed.');
  console.log('  ✓ TEST 3 PASSED!\n');

  // TEST 4: Environment-Based Firebase Configuration
  console.log('[TEST 4] Verifying Environment Configuration Loading...');
  const envCfg = getFirebaseConfig();
  assert(envCfg !== null, 'getFirebaseConfig must return an object');
  console.log(`  ✓ Environment Config Source: ${envCfg.source}`);
  console.log(`  ✓ Project ID:                ${envCfg.projectId}`);
  console.log(`  ✓ Configured Status:         ${envCfg.isConfigured}`);

  const sanitized = fcm.getSanitizedConfig();
  assert(sanitized.apiKeyMasked === null || typeof sanitized.apiKeyMasked === 'string', 'API key must be masked or null');
  console.log(`  ✓ Sanitized Status:          ${sanitized.status}`);
  console.log('  ✓ TEST 4 PASSED!\n');

  // TEST 5: Embedded Build Configuration Check
  console.log('[TEST 5] Verifying Embedded Build Configuration (scripts/prepare-build.js)...');
  const buildConfigPath = path.resolve(__dirname, '../src/config/firebase.build.json');
  assert(fs.existsSync(buildConfigPath), 'firebase.build.json must exist in server/src/config/');
  const buildJson = JSON.parse(fs.readFileSync(buildConfigPath, 'utf-8'));
  assert(buildJson.projectId, 'Embedded build config must specify projectId');
  console.log(`  ✓ Embedded Build Project ID: ${buildJson.projectId}`);
  console.log(`  ✓ Embedded Build Timestamp:  ${buildJson.builtAt}`);
  console.log('  ✓ TEST 5 PASSED!\n');

  // TEST 6: Live HTTP Endpoints & Removal of Switch Route
  console.log('[TEST 6] Verifying Live HTTP Endpoints on Port 5000...');
  const healthRes = await fetch('http://localhost:5000/api/health').then(r => r.json());
  assert.strictEqual(healthRes.status, 'healthy');
  console.log(`  ✓ GET /api/health passed`);

  const configApiRes = await fetch('http://localhost:5000/api/firebase/config').then(r => r.json());
  assert(configApiRes.success, 'GET /api/firebase/config must succeed');
  assert.strictEqual(configApiRes.data.source, 'none'); // placeholder .env
  console.log(`  ✓ GET /api/firebase/config passed (Status: ${configApiRes.data.status})`);

  // Verify that switch-project endpoint is removed / disabled (returns 404)
  const switchRes = await fetch('http://localhost:5000/api/firebase/switch-project', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ newConfig: {} })
  });
  assert.strictEqual(switchRes.status, 404, 'POST /api/firebase/switch-project must return 404 Not Found');
  console.log(`  ✓ POST /api/firebase/switch-project confirmed REMOVED (HTTP 404)`);

  const testConnRes = await fetch('http://localhost:5000/api/firebase/test-connection', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }).then(r => r.json());
  assert.strictEqual(testConnRes.success, false);
  console.log(`  ✓ POST /api/firebase/test-connection handled placeholder gracefully: ${testConnRes.result?.error}`);
  console.log('  ✓ TEST 6 PASSED!\n');

  console.log('========================================================');
  console.log('  ALL ENVIRONMENT CONFIGURATION TESTS PASSED!           ');
  console.log('========================================================');
}

runEnvironmentConfigVerification().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('\n❌ Verification Failed:', err);
  process.exit(1);
});
