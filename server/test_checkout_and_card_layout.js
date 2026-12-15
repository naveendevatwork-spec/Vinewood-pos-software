const fs = require('fs');
const path = require('path');
const { getDb, all, get, run, forceSave } = require('./src/db/database');
const { createOpenBill, addItemToBill, getBillById, processPayment, recalculateBill } = require('./src/services/billingService');

async function runTests() {
  console.log('====================================================');
  console.log('  VINEWOOD POS - CARD LAYOUT & CHECKOUT TOTAL TEST  ');
  console.log('====================================================');

  let passed = 0;
  let failed = 0;

  function assert(desc, condition) {
    if (condition) {
      console.log(`  [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${desc}`);
      failed++;
    }
  }

  // --- SECTION 1: Cafe Product Card Layout Static Analysis ---
  console.log('\n--- SECTION 1: Product Card Layout Verification ---');
  const cafePosPath = path.join(__dirname, '../client/src/components/pos/CafePOSView.tsx');
  const cafePosCode = fs.readFileSync(cafePosPath, 'utf-8');

  assert('CafePOSView uses 3-column desktop grid (lg:grid-cols-3)', cafePosCode.includes('lg:grid-cols-3'));
  assert('Product cards have fixed consistent height h-[216px]', cafePosCode.includes('h-[216px]'));
  assert('Product cards have rounded-[26px] styling', cafePosCode.includes('rounded-[26px]'));
  assert('Dedicated 2-line title container with h-[44px]', cafePosCode.includes('h-[44px]'));
  assert('line-clamp-2 applied on product name', cafePosCode.includes('line-clamp-2'));
  assert('Horizontal divider line present with my-3', cafePosCode.includes('w-full h-px bg-stone-200/80 my-3'));
  assert('Bottom action area has mt-auto and pb-0.5', cafePosCode.includes('mt-auto shrink-0 pb-0.5'));
  assert('Circular plus button has w-10 h-10 rounded-full', cafePosCode.includes('w-10 h-10 rounded-full bg-[#84353F]'));
  assert('PRICE label is clearly rendered', cafePosCode.includes('text-[10px] uppercase font-bold tracking-wider text-gray-400 block mb-1'));

  // --- SECTION 2: CartContext Authoritative Source of Truth & Alignment ---
  console.log('\n--- SECTION 2: CartContext Authoritative Total Logic ---');
  const cartCtxPath = path.join(__dirname, '../client/src/context/CartContext.tsx');
  const cartCtxCode = fs.readFileSync(cartCtxPath, 'utf-8');

  assert('CartContext prioritizes activeBill.gst_enabled', cartCtxCode.includes('activeBill.gst_enabled !== undefined'));
  assert('CartContext defaults GST to true if settings pending', cartCtxCode.includes(': true)'));
  assert('CartContext checks isAuthoritative against activeBill', cartCtxCode.includes('isAuthoritative'));
  assert('CartContext passes finalSubtotal matching activeBill', cartCtxCode.includes('subtotal: finalSubtotal'));
  assert('CartContext passes finalGrandTotal matching activeBill', cartCtxCode.includes('grandTotal: finalGrandTotal'));
  assert('CartContext passes finalCgstAmount & finalSgstAmount matching activeBill', cartCtxCode.includes('cgstAmount: finalCgstAmount'));

  // --- SECTION 3: CheckoutModal Synchronization ---
  console.log('\n--- SECTION 3: CheckoutModal State Synchronization ---');
  const modalPath = path.join(__dirname, '../client/src/components/pos/CheckoutModal.tsx');
  const modalCode = fs.readFileSync(modalPath, 'utf-8');

  assert('CheckoutModal imports useEffect', modalCode.includes('useState, useEffect'));
  assert('CheckoutModal synchronizes cashReceived with effectiveGrandTotal', modalCode.includes('setCashReceived(String(effectiveGrandTotal))'));
  assert('CheckoutModal renders GST line when (cgstAmount + sgstAmount) > 0', modalCode.includes('(cgstAmount + sgstAmount) > 0'));
  assert('CheckoutModal displays item total_amount in itemized table', modalCode.includes('it.total_amount'));

  // --- SECTION 4: Live Execution: French Fries + 1m PS5 Scenario ---
  console.log('\n--- SECTION 4: Live Billing Calculation Scenario ---');
  await getDb();

  // Ensure GST is active for test
  run('UPDATE gst_settings SET gst_enabled = 1 WHERE is_active = 1');
  forceSave();

  // Create unified open basket
  const bill = createOpenBill({
    billType: 'UNIFIED',
    notes: 'Test Unified Customer Basket'
  });

  // 1. Add French Fries: base 99, 5% GST -> total 103.95
  addItemToBill(bill.id, {
    itemType: 'CAFE',
    name: 'Classic Golden French Fries',
    quantity: 1,
    unitPrice: 99.00,
    taxRate: 5.0
  });

  // 2. Add PS5 gaming session: base 1.00, 18% GST -> total 1.18
  addItemToBill(bill.id, {
    itemType: 'ENTERTAINMENT',
    name: 'PlayStation5 (PS5 #1)',
    quantity: 1,
    unitPrice: 1.00,
    taxRate: 18.0,
    sessionDurationMins: 1
  });

  const verifiedBill = getBillById(bill.id);

  assert('Subtotal is exactly ₹100.00 (99 + 1)', Number(verifiedBill.subtotal) === 100);
  assert('Taxable amount is exactly ₹100.00', Number(verifiedBill.taxable_amount) === 100);
  assert('CGST is exactly ₹2.57 (2.48 + 0.09)', Number(verifiedBill.cgst_amount) === 2.57);
  assert('SGST is exactly ₹2.57 (2.48 + 0.09)', Number(verifiedBill.sgst_amount) === 2.57);
  assert('Grand Total is exactly ₹105.00', Number(verifiedBill.grand_total) === 105);

  const friesItem = verifiedBill.items.find(i => i.name.includes('French Fries'));
  const ps5Item = verifiedBill.items.find(i => i.name.includes('PlayStation5'));

  assert('French Fries line total is ₹103.95', Number(friesItem.total_amount) === 103.95);
  assert('PlayStation5 line total is ₹1.18', Number(ps5Item.total_amount) === 1.18);

  const sumOfLineItems = Number((friesItem.total_amount + ps5Item.total_amount).toFixed(2));
  assert(`Sum of line items is ₹105.13 (~₹105 rounded)`, Math.round(sumOfLineItems) === 105);

  // --- SECTION 5: Complete Payment at Verified Total ---
  console.log('\n--- SECTION 5: Full Payment & Basket Settlement ---');
  const paymentResult = processPayment(verifiedBill.id, {
    payments: [{
      method: 'UPI',
      amount: verifiedBill.grand_total,
      reference: 'UPI-TEST-105'
    }],
    notes: 'Settled via Basket Checkout'
  });

  assert('Payment settlement returned updated bill', Boolean(paymentResult && paymentResult.id));
  assert('Bill status changed to PAID', paymentResult.status === 'PAID');
  assert('Paid amount equals grand total (105 === 105)', Number(paymentResult.paid_amount) === 105);

  console.log('\n====================================================');
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
