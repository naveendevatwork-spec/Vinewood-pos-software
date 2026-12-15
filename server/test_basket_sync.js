const db = require('./src/db/database');
const billing = require('./src/services/billingService');
const assert = require('assert');

(async () => {
  console.log('\n--- EXECUTING TEST C: BASKET SYNCHRONIZATION AUDIT ---');
  await db.getDb();
  
  // 1. Create a customer basket
  const basket = billing.createOpenBill({
    orderNumber: `TEST-BSK-${Date.now().toString().slice(-6)}`,
    billType: 'CAFE',
    cashierId: 1
  });
  console.log('1. Basket created:', basket.id, 'Status:', basket.status);
  assert(basket.status === 'UNPAID', 'Basket is UNPAID');
  
  // 2. Add multiple cafe products
  billing.addItemToBill(basket.id, {
    name: 'Espresso Roast',
    quantity: 2,
    unitPrice: 90,
    itemType: 'CAFE'
  });
  billing.addItemToBill(basket.id, {
    name: 'Club Sandwich',
    quantity: 1,
    unitPrice: 150,
    itemType: 'CAFE'
  });
  console.log('2. Added multiple products to basket.');

  // 3. Verify no Firebase outbox entry is generated for draft bill
  const outboxCheck = db.all('SELECT * FROM offline_sync_outbox WHERE entity_type = "BILL" AND entity_id = ?', [String(basket.id)]);
  console.log('3. Outbox records for open basket:', outboxCheck.length, '(Expected: 0)');
  assert(outboxCheck.length === 0, 'No outbox entries generated for draft basket');

  // 4. Verify local persistence
  const loadedBill = billing.getBillById(basket.id);
  console.log('4. Local persistence verified: Total =', loadedBill.grand_total, 'Items =', loadedBill.items.length);
  assert(loadedBill.items.length === 2, 'Two items locally persisted');

  // 5. Complete payment
  const paid = billing.processPayment(basket.id, {
    payments: [{
      method: 'UPI',
      amount: loadedBill.grand_total,
      receivedAmount: loadedBill.grand_total
    }],
    cashierId: 1
  });
  console.log('5. Payment processed. Status:', paid.status);
  assert(paid.status === 'PAID', 'Bill is now PAID');

  // 6. Verify outbox now contains the bill exactly once
  const outboxPaid = db.all('SELECT * FROM offline_sync_outbox WHERE entity_type = "BILL" AND entity_id = ?', [String(basket.id)]);
  console.log('6. Outbox records for settled bill:', outboxPaid.length, '(Expected: 1)');
  assert(outboxPaid.length === 1, 'Settled bill enqueued to outbox exactly once');

  // Cleanup test bill
  db.run('DELETE FROM offline_sync_outbox WHERE entity_id = ?', [String(basket.id)]);
  db.run('DELETE FROM payments WHERE bill_id = ?', [basket.id]);
  db.run('DELETE FROM bill_items WHERE bill_id = ?', [basket.id]);
  db.run('DELETE FROM bills WHERE id = ?', [basket.id]);
  db.forceSave();
  console.log('All Test C assertions PASSED successfully!\n');
})();
