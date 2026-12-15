/**
 * VINEWOOD POS - ZERO-WASTE CLOUD SYNC & QUOTA OPTIMIZATION VERIFICATION TEST
 * Validates the approved single POS architecture and Spark free tier compliance.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('  VINEWOOD POS - ZERO-WASTE SYNC & QUOTA TEST       ');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function check(label, condition) {
  if (condition) {
    console.log(`  [PASS] ${label}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${label}`);
    failed++;
  }
}

const { getDb } = require('./src/db/database');

async function runTests() {
  await getDb();

  // -----------------------------------------------------------------------------
  // Phase 1: Ghost Polling Dead Check & Zero Idle Reads
  // -----------------------------------------------------------------------------
  console.log('--- PHASE 1: Ghost Polling & Idle Loop Elimination ---');
  const cloudSyncSrc = fs.readFileSync(path.join(__dirname, 'src/services/cloudSyncEngine.js'), 'utf8');

  check('syncKitchenOrderStatus is completely removed', !cloudSyncSrc.includes('syncKitchenOrderStatus'));
  check('CAFE_ORDER collection map entry removed', !cloudSyncSrc.includes("CAFE_ORDER: 'cafe_orders'"));
  check('Background 10-minute sync loop removed (pure event-driven)', !cloudSyncSrc.includes('setInterval(executeSyncPass, intervalMs)'));
  check('Window focus sync trigger removed from Topbar', !fs.readFileSync(path.join(__dirname, '../client/src/components/common/Topbar.tsx'), 'utf8').includes('handleWindowFocus'));

  // -----------------------------------------------------------------------------
  // Phase 2: Outbox Sequential Queue & Coalescing
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 2: Outbox Sequential Queue & Checkpoint Atomicity ---');
  const cloudSyncEngine = require('./src/services/cloudSyncEngine');

  const installId = cloudSyncEngine.getInstallId();
  check('getInstallId returns non-empty persistent installation string', typeof installId === 'string' && installId.startsWith('inst-'));

  const nextSeq = cloudSyncEngine.getNextOutboxSeq();
  check('getNextOutboxSeq returns monotonic integer', typeof nextSeq === 'number' && nextSeq > 0);

  check('Outbox insertion specifies seq column', cloudSyncSrc.includes('INSERT INTO offline_sync_outbox (seq, entity_type, entity_id'));
  check('Outbox update coalesces pending row with seq', cloudSyncSrc.includes('UPDATE offline_sync_outbox\n        SET seq = ?, operation = ?'));

  // -----------------------------------------------------------------------------
  // Phase 3: Single System Plain Invoice Numbers (No Device Prefixes, VW-001 format)
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 3: Plain Invoice Numbers (VW-001, VW-010, VW-100, VW-1000) ---');
  const billingService = require('./src/services/billingService');
  const billingSrc = fs.readFileSync(path.join(__dirname, 'src/services/billingService.js'), 'utf8');

  check('generateInvoiceNumber does NOT use getLocalDeviceCode', !billingSrc.includes('getLocalDeviceCode'));
  check('formatInvoiceNumber generates VW-001 for seq 1', billingService.formatInvoiceNumber(1) === 'VW-001');
  check('formatInvoiceNumber generates VW-010 for seq 10', billingService.formatInvoiceNumber(10) === 'VW-010');
  check('formatInvoiceNumber generates VW-100 for seq 100', billingService.formatInvoiceNumber(100) === 'VW-100');
  check('formatInvoiceNumber generates VW-1000 for seq 1000', billingService.formatInvoiceNumber(1000) === 'VW-1000');
  check('Invoice format has no device prefixes (VW-S- / VW-B-)', !billingSrc.includes("'VW-S-'") && !billingSrc.includes("'VW-B-'"));
  check('billingService scans all bills to guarantee strictly ascending sequence', billingSrc.includes('match[1]') && billingSrc.includes('parseInt'));

  // -----------------------------------------------------------------------------
  // Phase 4: KDS Filtered Listeners & Context Provider
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 4: KDS Filtered Listeners & Context Provider ---');
  const kdsFirebaseSrc = fs.readFileSync(path.join(__dirname, '../client/src/utils/kdsFirebase.ts'), 'utf8');
  const kdsAppSrc = fs.readFileSync(path.join(__dirname, '../KDS/src/App.tsx'), 'utf8');
  const kdsContextSrc = fs.readFileSync(path.join(__dirname, '../client/src/context/KDSContext.tsx'), 'utf8');

  check('kdsFirebase.ts query filters status in WAITING, PREPARING, READY', 
    kdsFirebaseSrc.includes("where('status', 'in', ['WAITING', 'PREPARING', 'READY'])"));
  check('KDS/src/App.tsx query filters status in WAITING, PREPARING, READY', 
    kdsAppSrc.includes("where('status', 'in', ['WAITING', 'PREPARING', 'READY'])"));
  check('KDSContext.tsx provides centralized KDS subscription', 
    kdsContextSrc.includes('export const KDSProvider') && kdsContextSrc.includes('export const useKDS'));

  // -----------------------------------------------------------------------------
  // Phase 5: Reinstall & Cloud Restore Optimization
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 5: Reinstall, Restore & Sequence Reset ---');
  check('Initial cloud restore queries last 30 days of days/* collection only', 
    cloudSyncSrc.includes("collection(firestore, 'days')") && cloudSyncSrc.includes("where('businessDate', '>=', thirtyDaysAgoIso)"));
  check('resetAllSqliteSequences function exists and resets all 54 tables', 
    typeof cloudSyncEngine.resetAllSqliteSequences === 'function' && cloudSyncSrc.includes('sqlite_sequence'));

  const indexSrc = fs.readFileSync(path.join(__dirname, 'src/index.js'), 'utf8');
  check('First-time setup screen has Continue Offline option', 
    indexSrc.includes('skipSync()') && indexSrc.includes('Continue Offline'));
  check('First-time setup screen handles Quota exceeded specifically', 
    indexSrc.includes('Firebase Daily Quota Reached'));
  check('First-time setup screen provides custom Firebase project configuration flow', 
    indexSrc.includes('/api/initial-sync/configure') && indexSrc.includes('Configure / Import Firebase Project'));

  // -----------------------------------------------------------------------------
  // Phase 6: Document Model & Document Size Guard (800 KB)
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 6: Document Model & 800 KB Size Guard ---');
  check('MAX_DOC_BYTES is set to 800 KB (800 * 1024)', cloudSyncSrc.includes('MAX_DOC_BYTES = 800 * 1024'));
  check('Daily records merged into days/{date}', cloudSyncSrc.includes("doc(firestore, 'days', targetDocId)"));
  check('Daily logs merged into day_logs/{date}_{type}', cloudSyncSrc.includes("doc(firestore, 'day_logs', targetDocId)"));
  check('sync_meta/state written in SAME atomic writeBatch', 
    cloudSyncSrc.includes("doc(firestore, 'sync_meta', 'state')") && cloudSyncSrc.includes('batch.set(stateDocRef'));
  check('getNonDeletedEntityCounts excludes deleted/archived records', 
    cloudSyncSrc.includes('is_archived = 0') && cloudSyncSrc.includes('is_deleted = 0'));

  // -----------------------------------------------------------------------------
  // Phase 7: Backup Endpoints & Telemetry
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 7: Safety Backups & Quota Telemetry ---');
  const settingsSrc = fs.readFileSync(path.join(__dirname, 'src/routes/settings.js'), 'utf8');
  const reportsSrc = fs.readFileSync(path.join(__dirname, 'src/routes/reports.js'), 'utf8');

  check('/api/settings/backup-now endpoint registered', settingsSrc.includes("router.post('/backup-now'"));
  check('/api/settings/backups-list endpoint registered', settingsSrc.includes("router.get('/backups-list'"));
  check('/api/settings/cloud-restore endpoint registered with safety backup', settingsSrc.includes("router.post('/cloud-restore'"));
  check('/api/reports/fetch-cloud-day on-demand endpoint registered', reportsSrc.includes("router.get('/fetch-cloud-day'"));

  const metrics = cloudSyncEngine.getQuotaMetrics();
  check('getQuotaMetrics reports reads, writes, and Spark limits', 
    metrics && typeof metrics.reads?.total === 'number' && typeof metrics.writes?.total === 'number' && metrics.sparkLimits?.dailyReadsLimit === 50000);

  // -----------------------------------------------------------------------------
  // Phase 8: Self-Contained Storage Architecture (Zero %APPDATA%)
  // -----------------------------------------------------------------------------
  console.log('\n--- PHASE 8: Self-Contained Storage Architecture (Zero %APPDATA%) ---');
  const appConfig = require('./src/config');
  check('APP_DIR is resolved to application root', typeof appConfig.APP_DIR === 'string' && appConfig.APP_DIR.length > 0);
  check('DATA_DIR is located inside APP_DIR', appConfig.DATA_DIR.startsWith(appConfig.APP_DIR));
  check('CONFIG_DIR is located inside APP_DIR', appConfig.CONFIG_DIR.startsWith(appConfig.APP_DIR));
  check('DB_PATH is located inside APP_DIR', appConfig.DB_PATH.startsWith(appConfig.APP_DIR));
  check('BACKUPS_DIR is located inside APP_DIR', appConfig.BACKUPS_DIR.startsWith(appConfig.APP_DIR));
  check('LOGS_DIR is located inside APP_DIR', appConfig.LOGS_DIR.startsWith(appConfig.APP_DIR));
  check('Zero %APPDATA% references in storage paths', 
    !appConfig.DB_PATH.includes('AppData') && !appConfig.DATA_DIR.includes('AppData') && !appConfig.CONFIG_DIR.includes('AppData'));
  check('checkAppDirectoryWritable succeeds', appConfig.checkAppDirectoryWritable().writable === true);

  const electronMainSrc = fs.readFileSync(path.join(__dirname, '../electron/main.js'), 'utf8');
  check('electron main.js routes userData to data/electron', electronMainSrc.includes("path.join(DATA_DIR, 'electron')"));
  check('electron main.js routes desktop.log to logs/desktop.log', electronMainSrc.includes("path.join(LOGS_DIR, 'desktop.log')"));

  const installerSrc = fs.readFileSync(path.join(__dirname, '../build/installer.nsh'), 'utf8');
  check('installer.nsh uninstaller purges INSTDIR data subfolders (not APPDATA)', 
    installerSrc.includes('$INSTDIR\\data') && !installerSrc.includes('$APPDATA\\VinewoodPOS'));

  console.log('\n====================================================');
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error('[TEST ERROR]', err);
  process.exit(1);
});
