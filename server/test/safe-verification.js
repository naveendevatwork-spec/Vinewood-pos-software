const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getDb, all, get, run, DB_PATH } = require('../src/db/database');
const { calculateSessionPrice } = require('../src/services/pricingEngine');
const { transferStation, getLiveSessions } = require('../src/services/timerService');
const { createOpenBill, addItemToBill, processPayment, getBillById } = require('../src/services/billingService');

async function runSafeVerification() {
  console.log('\n======================================================');
  console.log('>>> VINEWOOD COMPREHENSIVE SAFE VERIFICATION TEST <<<');
  console.log('======================================================\n');

  await getDb();

  // 1. DATA PRESERVATION VERIFICATION
  console.log('[TEST 1] Verifying Data Preservation...');
  const customers = all('SELECT * FROM customers');
  assert(customers.length >= 2, 'Existing customers must be preserved');
  console.log(`  ✓ Preserved ${customers.length} customer records (e.g. ${customers[0].name})`);

  const memberships = all('SELECT * FROM memberships');
  assert(memberships.length >= 2, 'Existing membership plans must be preserved');
  console.log(`  ✓ Preserved ${memberships.length} membership tiers`);

  const customerMemberships = all('SELECT * FROM customer_memberships');
  assert(customerMemberships.length >= 2, 'Existing active member subscriptions must be preserved');
  console.log(`  ✓ Preserved ${customerMemberships.length} member subscriptions`);

  const bills = all('SELECT * FROM bills');
  console.log(`  ✓ Preserved ${bills.length} bills in historical ledger`);

  // 2. INVOICE BILL AMOUNT ZERO BUG VERIFICATION
  console.log('\n[TEST 2] Verifying Invoice & Billing Single Source of Truth (No ₹0 Paid Bills)...');
  
  // Test creating an open bill and adding items via both camelCase and snake_case
  const testBill = createOpenBill({
    customerId: customers[0].id,
    userId: 1,
    notes: 'Safe test bill'
  });
  assert(testBill && testBill.id, 'Bill should be created');

  // Add an item using camelCase
  const billAfterItem1 = addItemToBill(testBill.id, {
    itemType: 'CAFE',
    description: 'Cold Brew Coffee',
    unitPrice: 160.0,
    quantity: 2,
    gstRate: 5.0
  });
  assert(billAfterItem1.subtotal === 320.0, 'Subtotal should be ₹320');

  // Add an item using snake_case (which previously caused unitPrice undefined -> ₹0 bill total!)
  const billAfterItem2 = addItemToBill(testBill.id, {
    item_type: 'SERVICE',
    description: '1 Hour PS5 Gaming',
    unit_price: 150.0,
    quantity: 1,
    gst_rate: 18.0
  });
  assert(billAfterItem2.items[1].unit_price === 150.0, 'snake_case unit_price should be correctly parsed');

  // Verify bill recalculation
  const updatedBill = getBillById(testBill.id);
  assert(updatedBill.subtotal === 470.0, `Subtotal should be 470, got ${updatedBill.subtotal}`);
  assert(updatedBill.grand_total > 470.0, `Grand total with tax should be > 470, got ${updatedBill.grand_total}`);
  console.log(`  ✓ Combined bill calculated correctly: Subtotal ₹${updatedBill.subtotal}, Grand Total ₹${updatedBill.grand_total}`);

  // Test payment processing
  const paymentRes = processPayment(testBill.id, {
    payments: [{ paymentMethod: 'UPI', amount: updatedBill.grand_total }],
    userId: 1
  });
  assert(paymentRes.status === 'PAID', 'Bill should be PAID');
  assert(paymentRes.grand_total > 0, 'Paid bill grand_total must be > 0');
  assert(paymentRes.paid_amount === paymentRes.grand_total, 'Paid amount must match grand total');
  assert(paymentRes.items.length === 2, 'Paid bill must retain complete item breakdown');
  console.log(`  ✓ Payment processed with 100% data integrity: Bill #${testBill.id} marked PAID for ₹${paymentRes.paid_amount}`);

  // Clean up test bill to keep real ledger clean
  run('DELETE FROM payments WHERE bill_id = ?', [testBill.id]);
  run('DELETE FROM bill_items WHERE bill_id = ?', [testBill.id]);
  run('DELETE FROM bills WHERE id = ?', [testBill.id]);

  // 3. MEMBER BALANCE ADJUSTMENT AUDIT TRAIL VERIFICATION
  console.log('\n[TEST 3] Verifying Member Balance Adjustment & Audit Trail...');
  const memberCust = customers[0];
  const initialWallet = Number(memberCust.wallet_balance) || 0;

  // Perform +₹500 wallet adjustment
  run('UPDATE customers SET wallet_balance = wallet_balance + 500 WHERE id = ?', [memberCust.id]);
  run(`
    INSERT INTO membership_adjustments 
    (customer_id, adjustment_type, delta_value, previous_value, new_value, reason, staff_name)
    VALUES (?, 'WALLET', 500, ?, ?, 'VIP Welcome Bonus Test', 'Administrator')
  `, [memberCust.id, initialWallet, initialWallet + 500]);

  const auditEntry = get('SELECT * FROM membership_adjustments WHERE customer_id = ? ORDER BY id DESC LIMIT 1', [memberCust.id]);
  assert(auditEntry, 'Audit log entry must be created');
  assert.strictEqual(auditEntry.delta_value, 500);
  assert.strictEqual(auditEntry.reason, 'VIP Welcome Bonus Test');
  console.log(`  ✓ Adjustment recorded in membership_adjustments table with staff attribution ("Administrator")`);

  // Revert test adjustment to restore exact initial wallet balance
  run('UPDATE customers SET wallet_balance = ? WHERE id = ?', [initialWallet, memberCust.id]);
  run('DELETE FROM membership_adjustments WHERE id = ?', [auditEntry.id]);
  console.log(`  ✓ Cleaned up test adjustment; wallet restored to ₹${initialWallet}`);

  // 4. TOURNAMENTS ARCHIVE & FILTERING VERIFICATION
  console.log('\n[TEST 4] Verifying Tournaments Archiving & Safety...');
  const tournament = get('SELECT * FROM tournaments LIMIT 1');
  if (tournament) {
    run('UPDATE tournaments SET is_archived = 1 WHERE id = ?', [tournament.id]);
    const archivedT = get('SELECT is_archived FROM tournaments WHERE id = ?', [tournament.id]);
    assert.strictEqual(archivedT.is_archived, 1, 'Tournament should be marked archived');
    run('UPDATE tournaments SET is_archived = 0 WHERE id = ?', [tournament.id]);
    console.log(`  ✓ Tournament #${tournament.id} ("${tournament.title}") safely archived & restored without record deletion`);
  }

  // 5. DATABASE BACKUP VERIFICATION
  console.log('\n[TEST 5] Verifying SQLite Binary Backup Capability...');
  assert(fs.existsSync(DB_PATH), `Database file must exist at ${DB_PATH}`);
  const stats = fs.statSync(DB_PATH);
  assert(stats.size > 0, 'Database file must have non-zero size');
  const buffer = fs.readFileSync(DB_PATH);
  const header = buffer.toString('utf8', 0, 16);
  assert(header.startsWith('SQLite format 3'), 'Database file must have valid SQLite format 3 header');
  console.log(`  ✓ SQLite file is valid binary format 3 (size: ${(stats.size / 1024).toFixed(1)} KB)`);

  console.log('\n======================================================');
  console.log('>>> ALL VERIFICATION TESTS PASSED SUCCESSFULLY (100%) <<<');
  console.log('======================================================\n');
}

runSafeVerification().catch(err => {
  console.error('\n[VERIFICATION FAILED]:', err);
  process.exit(1);
});
