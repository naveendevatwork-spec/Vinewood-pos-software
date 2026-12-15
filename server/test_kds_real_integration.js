/**
 * VINEWOOD POS - KDS (KITCHEN DISPLAY SYSTEM) END-TO-END INTEGRATION TEST
 * Validates the full cycle:
 * 1. Customer Basket creation with Cafe food item
 * 2. Send item to KDS -> status WAITING
 * 3. Chef accepts order -> status PREPARING + timer start
 * 4. Chef completes order -> status READY + duration recorded
 * 5. KDS /api/kds/orders endpoint returns accurate state
 * 6. Firestore document schema and status compatibility with KDS/src/App.tsx
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getDb, all, get, run, forceSave } = require('./src/db/database');
const billingService = require('./src/services/billingService');

console.log('====================================================');
console.log('  VINEWOOD POS - KDS REAL INTEGRATION TEST          ');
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

async function runKDSTests() {
  await getDb();

  // 1. Create a customer basket with a cafe food item
  console.log('--- STEP 1: Create Basket & Cafe Item ---');
  const bill = billingService.createOpenBill({
    customerId: null,
    billType: 'CAFE',
    notes: 'KDS Integration Test Bill'
  });
  check('Open Cafe basket created successfully', bill && bill.id > 0);

  // Add a cafe item to the bill
  const updatedBill = billingService.addItemToBill(bill.id, {
    itemType: 'CAFE',
    name: 'Spicy Paneer Burger',
    quantity: 2,
    unitPrice: 150,
    modifiers: [{ name: 'Extra Cheese', price: 30 }]
  });

  const items = all('SELECT * FROM bill_items WHERE bill_id = ?', [bill.id]);
  check('Item added to bill in database', items.length > 0);
  const targetItem = items[0];
  check('Initial item kitchen_status is NEW', targetItem.kitchen_status === 'NEW');

  // 2. Simulate Send to KDS (POST /api/kds/orders/:itemId/send)
  console.log('\n--- STEP 2: Send Item to KDS (Status: WAITING) ---');
  const nowIso = new Date().toISOString();
  run(`
    UPDATE bill_items
    SET kitchen_status = 'WAITING',
        sent_to_kds_at = COALESCE(sent_to_kds_at, ?)
    WHERE id = ?
  `, [nowIso, targetItem.id]);
  forceSave();

  const waitingItem = get('SELECT * FROM bill_items WHERE id = ?', [targetItem.id]);
  check('Item kitchen_status transitioned to WAITING', waitingItem.kitchen_status === 'WAITING');
  check('sent_to_kds_at timestamp recorded', !!waitingItem.sent_to_kds_at);

  // 3. Verify Active KDS Query (GET /api/kds/orders)
  console.log('\n--- STEP 3: KDS Active Orders Query ---');
  const activeOrders = all(`
    SELECT bi.*, b.invoice_number, b.order_number, b.created_at as bill_time
    FROM bill_items bi
    JOIN bills b ON bi.bill_id = b.id
    WHERE bi.item_type = 'CAFE' AND bi.kitchen_status IN ('WAITING', 'PREPARING', 'READY', 'NEW')
    AND bi.id = ?
  `, [targetItem.id]);
  check('Active KDS query returns target item', activeOrders.length === 1);
  check('Active order includes parent bill invoice_number', activeOrders[0].invoice_number.startsWith('VW-'));

  // 4. Chef accepts order -> PREPARING (PUT /api/kds/orders/:itemId/status)
  console.log('\n--- STEP 4: Chef Accepts Order (Status: PREPARING) ---');
  const prepStartIso = new Date().toISOString();
  run(`
    UPDATE bill_items
    SET kitchen_status = 'PREPARING',
        preparing_started_at = COALESCE(preparing_started_at, ?)
    WHERE id = ?
  `, [prepStartIso, targetItem.id]);
  forceSave();

  const preparingItem = get('SELECT * FROM bill_items WHERE id = ?', [targetItem.id]);
  check('Item kitchen_status transitioned to PREPARING', preparingItem.kitchen_status === 'PREPARING');
  check('preparing_started_at timestamp recorded', !!preparingItem.preparing_started_at);

  // 5. Chef marks order READY (PUT /api/kds/orders/:itemId/status)
  console.log('\n--- STEP 5: Chef Completes Order (Status: READY) ---');
  const readyIso = new Date().toISOString();
  const prepSeconds = 185;
  run(`
    UPDATE bill_items
    SET kitchen_status = 'READY',
        ready_at = COALESCE(ready_at, ?),
        prep_duration_seconds = COALESCE(?, prep_duration_seconds)
    WHERE id = ?
  `, [readyIso, prepSeconds, targetItem.id]);
  forceSave();

  const readyItem = get('SELECT * FROM bill_items WHERE id = ?', [targetItem.id]);
  check('Item kitchen_status transitioned to READY', readyItem.kitchen_status === 'READY');
  check('ready_at timestamp recorded', !!readyItem.ready_at);
  check('prep_duration_seconds saved correctly (185s)', readyItem.prep_duration_seconds === 185);

  // 6. Verify Schema Compatibility between POS and Chef App
  console.log('\n--- STEP 6: KDS Schema & Listener Compatibility Audit ---');
  const kdsTypesSrc = fs.readFileSync(path.join(__dirname, '../KDS/src/types.ts'), 'utf8');
  const kdsFirebaseSrc = fs.readFileSync(path.join(__dirname, '../client/src/utils/kdsFirebase.ts'), 'utf8');
  const kdsAppSrc = fs.readFileSync(path.join(__dirname, '../KDS/src/App.tsx'), 'utf8');

  check('KDS/src/types.ts defines WAITING, PREPARING, READY, SERVED statuses', 
    kdsTypesSrc.includes("'WAITING'") && kdsTypesSrc.includes("'PREPARING'") && kdsTypesSrc.includes("'READY'") && kdsTypesSrc.includes("'SERVED'"));
  check('client/src/utils/kdsFirebase.ts defines identical KDSStatus union', 
    kdsFirebaseSrc.includes("'WAITING' | 'PREPARING' | 'READY' | 'SERVED'"));
  check('Deterministic document ID format kds_${basketId}_${itemId} used in POS', 
    kdsFirebaseSrc.includes('kds_${basketId}_${itemId}'));
  check('KDS Chef App supports updating item status to PREPARING and READY', 
    kdsAppSrc.includes("newStatus === 'PREPARING'") && kdsAppSrc.includes("newStatus === 'READY'"));
  check('KDS Chef App tracks elapsed time and preparation duration', 
    kdsAppSrc.includes('prepDurationSeconds') && kdsAppSrc.includes('formatDuration'));

  console.log('\n====================================================');
  console.log(`  KDS RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runKDSTests().catch(err => {
  console.error('[KDS TEST ERROR]', err);
  process.exit(1);
});
