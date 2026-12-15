const assert = require('assert');
const { getDb, all, get, forceSave } = require('../src/db/database');
const { seedDatabase } = require('../src/db/seed');
const { calculateSessionPrice } = require('../src/services/pricingEngine');
const { startSession, pauseSession, resumeSession, stopSession, getLiveSessions } = require('../src/services/timerService');
const { createOpenBill, addItemToBill, processPayment, getBillById } = require('../src/services/billingService');

async function runFullPosTests() {
  console.log('\n>>> STARTING VINEWOOD POS INTEGRATION TEST SUITE <<<\n');
  const db = await getDb();
  await seedDatabase(true); // Fresh clean seed
  const { runMigrations } = require('../src/db/migrations');
  runMigrations(db);

  // 1. Pricing Engine Test
  console.log('[TEST 1] Testing Pure Pricing Engine Calculations...');
  const ps5Service = get("SELECT * FROM services WHERE short_name = 'PS5 Gaming'");
  assert(ps5Service, 'PS5 Service must exist');

  // Exact 1 hour: should be base price ₹150 + 18% GST = ₹177
  const eval1 = calculateSessionPrice({
    serviceId: ps5Service.id,
    durationMinutes: 60,
    evaluationDate: new Date('2026-09-08T10:00:00Z') // Tuesday 10 AM (non-happy hour)
  });
  assert.strictEqual(eval1.baseCharge, 150.0, '1 hour base charge should be ₹150');
  assert.strictEqual(eval1.taxableAmount, 150.0, 'Taxable amount should be ₹150');
  assert.strictEqual(eval1.finalAmount, 177.0, '1 hour PS5 with GST should be ₹177');
  console.log('  ✓ 1 hour PS5 base + GST calculation passed: ₹177');

  // Overtime with 15-min increment: 1h 20m should round up to 1h 30m (75 mins overtime portion)
  const eval2 = calculateSessionPrice({
    serviceId: ps5Service.id,
    durationMinutes: 80,
    evaluationDate: new Date('2026-09-08T10:00:00Z')
  });
  // 60m base (₹150) + 30m extra (₹75) = ₹225 base
  assert.strictEqual(eval2.baseCharge, 225.0, '80 mins should round to 90 mins = ₹225');
  console.log('  ✓ 80 mins rounded up to 90 mins billing increment passed: ₹225');

  // Complimentary Benefit deduction test
  const rahul = get("SELECT * FROM customers WHERE name LIKE '%Rahul%'");
  assert(rahul, 'Customer Rahul must exist');
  const evalMember = calculateSessionPrice({
    serviceId: ps5Service.id,
    durationMinutes: 45,
    customerId: rahul.id,
    useMembershipBenefit: true,
    evaluationDate: new Date('2026-09-08T10:00:00Z')
  });
  assert.strictEqual(evalMember.freeMinutesUsed, 45, 'Should deduct all 45 minutes as complimentary');
  assert.strictEqual(evalMember.baseCharge, 0.0, 'Base charge should be ₹0 with full free hours');
  console.log('  ✓ Complimentary membership free hours deduction passed: 45 mins deducted, ₹0 charge');

  // 2. Entertainment Timer Lifecycle Test
  console.log('\n[TEST 2] Testing Live Entertainment Timer Lifecycle...');
  const ps5Station = get("SELECT * FROM stations WHERE code = 'PS5-01'");
  assert.strictEqual(ps5Station.status, 'AVAILABLE', 'Station should initially be AVAILABLE');

  // Start session
  const sessionRes = startSession({
    stationId: ps5Station.id,
    serviceId: ps5Service.id,
    customerId: rahul.id,
    useMembershipBenefit: false,
    userId: 1
  });
  assert(sessionRes.success, 'Session should start successfully');

  // Verify station status
  const stationActive = get("SELECT * FROM stations WHERE code = 'PS5-01'");
  assert.strictEqual(stationActive.status, 'RUNNING', 'Station status should be RUNNING');

  // Check live session monitor
  const liveSessions = getLiveSessions();
  assert(liveSessions.some(s => s.id === sessionRes.sessionId), 'Session should appear in live sessions');
  console.log('  ✓ Session started on PS5-01, station marked RUNNING, visible in live monitor');

  // Pause session
  const pauseRes = pauseSession(sessionRes.sessionId, 'Gamer went for snack', 1);
  assert.strictEqual(pauseRes.status, 'PAUSED');
  const stationPaused = get("SELECT * FROM stations WHERE code = 'PS5-01'");
  assert.strictEqual(stationPaused.status, 'PAUSED');
  console.log('  ✓ Session paused successfully, station marked PAUSED');

  // Resume session
  const resumeRes = resumeSession(sessionRes.sessionId, 1);
  assert.strictEqual(resumeRes.status, 'RUNNING');
  const stationResumed = get("SELECT * FROM stations WHERE code = 'PS5-01'");
  assert.strictEqual(stationResumed.status, 'RUNNING');
  console.log('  ✓ Session resumed successfully, station marked RUNNING');

  // Stop session with Extra Controller add-on
  const extraController = get("SELECT * FROM service_addons WHERE name LIKE '%Extra DualSense%'");
  assert(extraController, 'Extra Controller addon must exist');

  const stopRes = stopSession(sessionRes.sessionId, {
    addons: [{ addonId: extraController.id, quantity: 1 }],
    userId: 1
  });
  assert(stopRes.success, 'Session should stop successfully');
  assert(stopRes.summary.addonsCharge === 50.0, 'Addon charge should be ₹50');

  const stationFreed = get("SELECT * FROM stations WHERE code = 'PS5-01'");
  assert.strictEqual(stationFreed.status, 'AVAILABLE', 'Station must be restored to AVAILABLE');
  console.log('  ✓ Session stopped, addon ₹50 calculated, station restored to AVAILABLE');

  // 3. Unified Single Bill & Cafe Integration Test
  console.log('\n[TEST 3] Testing Unified Bill (Gaming + Cafe + Modifiers + Split Payment)...');
  const openBill = createOpenBill({
    customerId: rahul.id,
    billType: 'UNIFIED',
    cashierId: 1
  });
  assert(openBill.invoice_number.startsWith('VW-2026-'), 'Invoice number must have proper format');
  console.log(`  ✓ Open bill created: ${openBill.invoice_number}`);

  // Add Gaming Session
  addItemToBill(openBill.id, {
    itemType: 'ENTERTAINMENT',
    referenceId: ps5Service.id,
    name: 'PS5 Gaming Lounge (PS5 Station #1)',
    quantity: 1,
    unitPrice: 150.0,
    taxRate: 18.0,
    sessionDurationMins: 60
  });

  // Add Extra Controller Add-on
  addItemToBill(openBill.id, {
    itemType: 'ADDON',
    referenceId: extraController.id,
    name: 'Extra DualSense Controller',
    quantity: 1,
    unitPrice: 50.0,
    taxRate: 18.0
  });

  // Add Freshly Brewed Coffee with Oat Milk modifier (+₹30)
  const coffee = get("SELECT * FROM products WHERE name LIKE '%Freshly Brewed Coffee%'");
  assert(coffee, 'Coffee product must exist');
  addItemToBill(openBill.id, {
    itemType: 'CAFE',
    referenceId: coffee.id,
    name: 'Freshly Brewed Coffee',
    quantity: 1,
    unitPrice: 60.0,
    taxRate: 5.0,
    modifiers: [{ name: 'Oat Milk', price: 30.0 }]
  });

  // Add Peri Peri Fries
  const fries = get("SELECT * FROM products WHERE name LIKE '%Peri Peri%'");
  assert(fries, 'Peri Peri fries must exist');
  addItemToBill(openBill.id, {
    itemType: 'CAFE',
    referenceId: fries.id,
    name: 'Peri Peri Seasoned Fries',
    quantity: 1,
    unitPrice: 120.0,
    taxRate: 5.0
  });

  const populatedBill = getBillById(openBill.id);
  assert.strictEqual(populatedBill.items.length, 4, 'Bill must contain 4 line items');
  console.log(`  ✓ Unified bill populated with 4 items. Subtotal: ₹${populatedBill.subtotal}, Grand Total: ₹${populatedBill.grand_total}`);

  // 4. Split Payment Processing
  console.log('\n[TEST 4] Testing Split Payment Processing (Cash + UPI)...');
  const halfAmount = Math.floor(populatedBill.grand_total / 2);
  const remainingAmount = populatedBill.grand_total - halfAmount;

  const paidBill = processPayment(openBill.id, {
    payments: [
      { method: 'CASH', amount: halfAmount, receivedAmount: halfAmount + 50 }, // ₹50 change
      { method: 'UPI', amount: remainingAmount, reference: 'UPI-REF-99887766' }
    ],
    cashierId: 1
  });

  assert.strictEqual(paidBill.status, 'PAID', 'Bill status must be PAID');
  assert.strictEqual(paidBill.paid_amount, populatedBill.grand_total, 'Paid amount must match grand total');
  assert.strictEqual(paidBill.payments.length, 2, 'Must record 2 payments');
  assert.strictEqual(paidBill.payments[0].change_amount, 50.0, 'Change returned must be ₹50');
  console.log(`  ✓ Split payment succeeded: ₹${halfAmount} Cash + ₹${remainingAmount} UPI. Status = PAID, Change returned = ₹50`);

  // Verify Loyalty Points awarded to Rahul
  const rahulLoyalty = get("SELECT points_balance FROM loyalty_accounts WHERE customer_id = ?", [rahul.id]);
  assert(rahulLoyalty.points_balance > 350, 'Rahul points balance must increase');
  console.log(`  ✓ Customer loyalty points awarded automatically. New balance: ${rahulLoyalty.points_balance} points`);

  // Verify Inventory deducted for Fries
  const friesInv = get("SELECT current_stock FROM inventory WHERE product_id = ?", [fries.id]);
  assert.strictEqual(friesInv.current_stock, 44, 'Fries stock must decrease by 1 (45 -> 44)');
  console.log(`  ✓ Cafe inventory stock deducted automatically: 45 -> ${friesInv.current_stock}`);

  console.log('\n>>> ALL 4 CORE POS INTEGRATION SUITES PASSED FLAWLESSLY! <<<\n');
}

runFullPosTests()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('\n❌ Test Suite Failed:', err);
    process.exit(1);
  });
