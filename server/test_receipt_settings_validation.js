/**
 * VINEWOOD POS - RECEIPT LAYOUT & METADATA SETTINGS VALIDATION
 * Code-level assertions for Section 1, 2, 3, and 4 requirements.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getDb, get, all, run, forceSave } = require('./src/db/database');
const cloudSyncEngine = require('./src/services/cloudSyncEngine');

console.log('====================================================');
console.log('  RECEIPT SETTINGS & METADATA VALIDATION TEST       ');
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

async function runValidation() {
  await getDb();

  // 1. Database Schema & Fresh-Install Defaults
  console.log('--- SECTION 1: Schema & Default Settings ---');
  const gst = get('SELECT * FROM gst_settings WHERE is_active = 1 LIMIT 1');
  check('gst_settings table has show_order_number_on_receipt column', gst.show_order_number_on_receipt !== undefined);
  check('gst_settings table has show_payment_status_on_receipt column', gst.show_payment_status_on_receipt !== undefined);
  check('gst_settings table has show_recorded_payments_on_receipt column', gst.show_recorded_payments_on_receipt !== undefined);

  // Check default values in defaultCatalog.js
  const defaultCatalogSrc = fs.readFileSync(path.join(__dirname, 'src/db/defaultCatalog.js'), 'utf8');
  check('Default catalog sets show_order_number_on_receipt = 1 (ON)', defaultCatalogSrc.includes('show_order_number_on_receipt: 1'));
  check('Default catalog sets show_payment_status_on_receipt = 0 (OFF)', defaultCatalogSrc.includes('show_payment_status_on_receipt: 0'));
  check('Default catalog sets show_recorded_payments_on_receipt = 0 (OFF)', defaultCatalogSrc.includes('show_recorded_payments_on_receipt: 0'));

  // 2. Settings Persistence & Outbox Enqueue
  console.log('\n--- SECTION 2: Persistence & Cloud Sync Payload ---');
  const settingsRouteSrc = fs.readFileSync(path.join(__dirname, 'src/routes/settings.js'), 'utf8');
  check('PUT /api/settings/receipt extracts show_payment_status_on_receipt', settingsRouteSrc.includes('show_payment_status_on_receipt'));
  check('PUT /api/settings/receipt extracts show_recorded_payments_on_receipt', settingsRouteSrc.includes('show_recorded_payments_on_receipt'));
  check('PUT /api/settings/receipt calls enqueueOutbox("SETTINGS", 1)', settingsRouteSrc.includes("enqueueOutbox('SETTINGS', 1)"));

  const cloudSyncSrc = fs.readFileSync(path.join(__dirname, 'src/services/cloudSyncEngine.js'), 'utf8');
  check('cloudSyncEngine SETTINGS payload includes gst_settings', cloudSyncSrc.includes('gst_settings: gst || null'));
  check('performInitialCloudDownload fetches settings collection', cloudSyncSrc.includes("collection(firestore, 'settings')"));
  check('performInitialCloudDownload restores gst_settings with COALESCE', cloudSyncSrc.includes('show_payment_status_on_receipt = COALESCE(?'));

  // Test payload generation directly
  const payload = cloudSyncEngine.generatePayload('SETTINGS', '1');
  check('generatePayload("SETTINGS") returns object with gst_settings', payload && payload.gst_settings && typeof payload.gst_settings === 'object');
  check('gst_settings payload has show_order_number_on_receipt', payload.gst_settings.show_order_number_on_receipt !== undefined);
  check('gst_settings payload has show_payment_status_on_receipt', payload.gst_settings.show_payment_status_on_receipt !== undefined);
  check('gst_settings payload has show_recorded_payments_on_receipt', payload.gst_settings.show_recorded_payments_on_receipt !== undefined);

  // 3. UI Settings Panel (ReceiptConfig.tsx)
  console.log('\n--- SECTION 3: Settings UI Options (ReceiptConfig.tsx) ---');
  const receiptConfigSrc = fs.readFileSync(path.join(__dirname, '../client/src/components/admin/ReceiptConfig.tsx'), 'utf8');
  check('UI has Show Order Number prominently option', receiptConfigSrc.includes('Show Order Number prominently'));
  check('UI has Show Payment Status option', receiptConfigSrc.includes('Show Payment Status'));
  check('UI has Show Recorded Payments option', receiptConfigSrc.includes('Show Recorded Payments'));
  check('UI removed Show Cashier Name option from visibility section', !receiptConfigSrc.includes('<span>Show Cashier Name</span>'));
  check('UI removed Show Customer Phone option from visibility section', !receiptConfigSrc.includes('<span>Show Customer Phone</span>'));
  check('UI removed Show session duration & modifiers option', !receiptConfigSrc.includes('Show session duration &amp; modifiers'));
  check('Live preview replaces "Print Type:" with "Print Time:"', receiptConfigSrc.includes('Print Time:'));

  // 4. Generated Bill / Receipt Layout (ReceiptModal.tsx)
  console.log('\n--- SECTION 4: Receipt Layout (ReceiptModal.tsx) ---');
  const receiptModalSrc = fs.readFileSync(path.join(__dirname, '../client/src/components/pos/ReceiptModal.tsx'), 'utf8');
  check('Reprinted label changed to Print Time', receiptModalSrc.includes('Print Time: {formatISTDateTime(new Date())}'));
  check('ReceiptModal removed Bill Created timestamp from bill meta', !receiptModalSrc.includes('<span>Bill Created:</span>'));
  check('ReceiptModal removed Payment Settled timestamp from bill meta', !receiptModalSrc.includes('<span>Payment Settled:</span>'));
  check('ReceiptModal removed session timestamps from item breakdown', !receiptModalSrc.includes('Session: {formatISTTimeOnly'));
  check('Payment Status renders conditionally on show_payment_status_on_receipt', 
    receiptModalSrc.includes('Boolean(gstSettings?.show_payment_status_on_receipt)'));
  check('Recorded Payments renders conditionally on show_recorded_payments_on_receipt', 
    receiptModalSrc.includes('Boolean(gstSettings?.show_recorded_payments_on_receipt)'));

  console.log('\n====================================================');
  console.log(`  VALIDATION RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runValidation().catch(err => {
  console.error('[VALIDATION ERROR]', err);
  process.exit(1);
});
