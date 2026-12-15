const path = require('path');
const fs = require('fs');

async function runTests() {
  console.log('====================================================');
  console.log('  VINEWOOD POS - ARCHITECTURAL VERIFICATION SUITE   ');
  console.log('====================================================\n');

  const db = require('./src/db/database');
  await db.getDb();

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${message}`);
      failed++;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST A: Default Catalogue & Fresh Schema Verification
  // ---------------------------------------------------------------------------
  console.log('--- TEST A: Default Catalogue Verification ---');
  const services = db.all('SELECT * FROM services');
  const categories = db.all('SELECT * FROM cafe_categories');
  const products = db.all('SELECT * FROM products WHERE is_archived = 0');
  const memberships = db.all('SELECT * FROM memberships WHERE is_archived = 0');
  const roles = db.all('SELECT * FROM roles');
  const gst = db.get('SELECT * FROM gst_settings WHERE is_active = 1 LIMIT 1');

  assert(services.length >= 3, `Default services exist: found ${services.length} services`);
  assert(categories.length >= 5, `Default cafe categories exist: found ${categories.length} categories`);
  assert(products.length >= 5, `Default cafe products exist: found ${products.length} products`);
  assert(memberships.length >= 2, `Default memberships exist: found ${memberships.length} plans`);
  assert(roles.length >= 4, `Default roles exist: found ${roles.length} roles`);
  assert(gst !== null, `Default GST configuration is active`);

  const allValidNames = services.every(s => s.name && s.name.trim().length > 0) &&
                        products.every(p => p.name && p.name.trim().length > 0);
  assert(allValidNames, 'All services and products have valid, non-empty names');

  // ---------------------------------------------------------------------------
  // TEST B: Event-Driven Outbox Hooks (No Spurious Intermediate Uploads)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST B: Event-Driven Outbox Verification ---');
  const billing = require('./src/services/billingService');

  const beforeCountRow = db.get('SELECT count(*) as c FROM offline_sync_outbox WHERE status = "PENDING"');
  const countBefore = beforeCountRow ? beforeCountRow.c : 0;

  // 1. Create open bill
  const openBill = billing.createOpenBill({
    customerId: null,
    billType: 'CAFE',
    cashierId: 1
  });
  assert(openBill && openBill.id, `Created open bill #${openBill.id}`);

  // Check outbox after creating open bill: MUST NOT INCREASE
  const countAfterOpen = db.get('SELECT count(*) as c FROM offline_sync_outbox WHERE status = "PENDING"').c;
  assert(countAfterOpen === countBefore, `Open bill did not create pending outbox entry (${countAfterOpen} === ${countBefore})`);

  // 2. Add cafe item to unpaid bill
  const testProd = products[0];
  billing.addItemToBill(openBill.id, {
    itemType: 'CAFE',
    referenceId: testProd.id,
    name: testProd.name,
    unitPrice: testProd.price,
    quantity: 2
  });

  const countAfterItem = db.get('SELECT count(*) as c FROM offline_sync_outbox WHERE status = "PENDING"').c;
  assert(countAfterItem === countBefore, `Adding item to open bill did not create outbox entry (${countAfterItem} === ${countBefore})`);

  // 3. Process payment settlement (PAID) with valid payments array
  const billBeforePay = billing.getBillById(openBill.id);
  const totalAmount = billBeforePay.grand_total;
  const settledBill = billing.processPayment(openBill.id, {
    payments: [{
      method: 'CASH',
      amount: totalAmount,
      receivedAmount: totalAmount
    }],
    cashierId: 1
  });
  assert(settledBill.status === 'PAID', `Bill status is PAID (paid_amount: ${settledBill.paid_amount})`);

  // Outbox MUST now contain the settled bill
  const countAfterPay = db.get('SELECT count(*) as c FROM offline_sync_outbox WHERE status = "PENDING"').c;
  assert(countAfterPay > countBefore, `Payment settlement enqueued outbox entries (${countAfterPay} > ${countBefore})`);

  const billOutboxEntry = db.get('SELECT * FROM offline_sync_outbox WHERE entity_type = "BILL" AND entity_id = ? AND status = "PENDING"', [String(openBill.id)]);
  assert(billOutboxEntry !== null, `Outbox entry created for paid Bill #${openBill.id}`);

  // ---------------------------------------------------------------------------
  // TEST C: Empty String to NULL Normalization (SQLite Safety)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST C: Empty String / NULL Safety ---');
  try {
    const p1 = db.run(
      'INSERT INTO products (category_id, name, sku, price, is_available, is_archived) VALUES (?, ?, ?, ?, 1, 0)',
      [categories[0].id, 'Test Coffee Alpha', null, 50]
    );
    const p2 = db.run(
      'INSERT INTO products (category_id, name, sku, price, is_available, is_archived) VALUES (?, ?, ?, ?, 1, 0)',
      [categories[0].id, 'Test Coffee Beta', null, 60]
    );
    assert(p1.lastInsertRowid && p2.lastInsertRowid, 'Multiple products with NULL SKU insert without collision');

    db.run('DELETE FROM products WHERE id IN (?, ?)', [p1.lastInsertRowid, p2.lastInsertRowid]);
    db.forceSave();
  } catch (err) {
    assert(false, `Product SKU NULL safety failed: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // TEST D: Checkpoint-Based Incremental Sync & Outbox Flush
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST D: Checkpoint-Based Incremental Sync ---');
  const syncEngine = require('./src/services/cloudSyncEngine');

  const statusBeforeFlush = syncEngine.getSyncStatus();
  console.log(`  Pending outbox items to flush: ${statusBeforeFlush.outbox.pending}`);

  // Flush outbox
  const flushResult = await syncEngine.flushOutbox(25);
  assert(flushResult.success === true, `Outbox flush completed (pushed: ${flushResult.pushedCount}, currentRev: ${flushResult.currentRevision})`);

  const statusAfterFlush = syncEngine.getSyncStatus();
  assert(statusAfterFlush.lastPushedRevision > 0, `last_pushed_revision is set to #${statusAfterFlush.lastPushedRevision}`);
  assert(statusAfterFlush.lastPulledRevision === statusAfterFlush.lastPushedRevision, `last_pulled_revision (#${statusAfterFlush.lastPulledRevision}) is aligned with pushed revision`);

  // Run incremental pull when up-to-date: MUST result in 0 downloads
  const pullResult = await syncEngine.pullIncrementalChanges();
  assert(pullResult.success === true && (pullResult.pulledCount === 0 || pullResult.upToDate === true), `Incremental pull when up-to-date performs ZERO downloads (pulled: ${pullResult.pulledCount})`);

  // ---------------------------------------------------------------------------
  // TEST E: Project Switching & Isolation Routine
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST E: Project Switching & Archive Routine ---');
  const { handleProjectIdentity } = require('./src/services/projectManager');
  const { getEffectiveConfig } = require('./src/services/firebaseConfigManager');

  const activeProjectId = getEffectiveConfig()?.projectId || 'vinewood-a3e82';
  const checkResult = handleProjectIdentity(activeProjectId);
  assert(checkResult.switched === false, `Current configured project [${activeProjectId}] confirmed active without switch`);

  // ---------------------------------------------------------------------------
  // TEST F: Cafe POS UI Grid Layout & Product Card Layout Check
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST F: Cafe POS Grid Spacing & Card Layout Check ---');
  const cafeViewPath = path.resolve(__dirname, '../client/src/components/pos/CafePOSView.tsx');
  const cafeContent = fs.readFileSync(cafeViewPath, 'utf8');
  assert(!cafeContent.includes('gap-4.5'), 'No invalid gap-4.5 Tailwind class in CafePOSView.tsx');
  assert(cafeContent.includes('lg:grid-cols-3'), 'Three-column desktop layout (lg:grid-cols-3) confirmed');
  assert(cafeContent.includes('gap-5') || cafeContent.includes('gap-6'), 'Standard gap spacing (gap-5 / gap-6) applied');
  assert(cafeContent.includes('h-[44px]'), 'Fixed 2-line title height (h-[44px]) reserved for identical divider alignment');
  assert(cafeContent.includes('line-clamp-2'), 'line-clamp-2 applied to ensure natural 2-line wrapping');
  assert(cafeContent.includes('mt-auto'), 'mt-auto applied to anchor price and plus button to bottom');

  // ---------------------------------------------------------------------------
  // TEST G: Customer Basket Local-Only Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST G: Customer Basket Local-Only Verification ---');
  const timerService = require('./src/services/timerService');
  const { generatePayload } = require('./src/services/cloudSyncEngine');

  const draftBill = billing.createOpenBill({
    orderNumber: `VW-DFT-${Date.now().toString().slice(-6)}`,
    billType: 'CAFE',
    cashierId: 1
  });
  assert(draftBill.status === 'UNPAID', 'Draft basket created with UNPAID status');

  const outboxForDraft = db.get('SELECT * FROM offline_sync_outbox WHERE entity_type = "BILL" AND entity_id = ?', [String(draftBill.id)]);
  assert(outboxForDraft === null, 'No outbox record generated on empty basket creation');

  billing.addItemToBill(draftBill.id, {
    name: 'Draft Croissant',
    quantity: 2,
    unitPrice: 120,
    itemType: 'CAFE'
  });

  const outboxAfterItem = db.get('SELECT * FROM offline_sync_outbox WHERE entity_type = "BILL" AND entity_id = ?', [String(draftBill.id)]);
  assert(outboxAfterItem === null, 'No outbox record generated when adding items to basket');

  const draftPayload = generatePayload('BILL', draftBill.id);
  assert(draftPayload === null, 'generatePayload strictly returns NULL for UNPAID customer basket');

  // Cleanup draft bill
  db.run('DELETE FROM bill_items WHERE bill_id = ?', [draftBill.id]);
  db.run('DELETE FROM bills WHERE id = ?', [draftBill.id]);
  db.forceSave();

  // ---------------------------------------------------------------------------
  // TEST H: Legacy Unbound DB Isolation Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST H: Legacy Unbound DB Isolation Check ---');
  // Temporarily insert a dummy legacy bill and remove current_project_id
  db.run('DELETE FROM cloud_sync_metadata WHERE key = "current_project_id"');
  const tempLegacyBill = db.run(
    "INSERT INTO bills (invoice_number, order_number, bill_type, status, subtotal, grand_total, created_at, updated_at) VALUES ('LEGACY-01', 'LEG01', 'CAFE', 'UNPAID', 100, 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
  );
  db.forceSave();

  const isolationResult = handleProjectIdentity(activeProjectId);
  assert(isolationResult.switched === true, 'Legacy unbound DB with existing bills detected and isolated (switched: true)');
  assert(isolationResult.currentProjectId === activeProjectId, `Bound to active project [${activeProjectId}]`);
  
  const legacyBillCheck = db.get('SELECT * FROM bills WHERE invoice_number = "LEGACY-01"');
  assert(legacyBillCheck === null, 'Legacy bill completely purged from active database');

  // ---------------------------------------------------------------------------
  // TEST I: GST Toggle & Calculation Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST I: GST Toggle & Calculations ---');
  const gstRow = db.get('SELECT gst_enabled FROM gst_settings WHERE id = 1');
  assert(gstRow !== null, 'GST settings record exists');

  console.log('\n====================================================');
  console.log(`  VERIFICATION RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('[TEST ERROR]', err);
  process.exit(1);
});
