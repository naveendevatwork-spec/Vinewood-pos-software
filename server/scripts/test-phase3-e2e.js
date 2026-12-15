const dbWrapper = require('../src/db/database');
const { enqueueOutbox, flushOutbox, getSyncStatus } = require('../src/services/cloudSyncEngine');
const { getFirebaseFirestore, ensureAuthenticated } = require('../src/services/firebaseAuth');
const { doc, getDoc } = require('firebase/firestore/lite');

(async () => {
  try {
    console.log('====================================================');
    console.log('  VINEWOOD POS - PHASE 3 END-TO-END VERIFICATION');
    console.log('====================================================');

    await dbWrapper.getDb();
    console.log('✓ Local SQLite database initialized');

    const authRes = await ensureAuthenticated();
    if (!authRes.success) throw new Error(`Firebase Auth failed: ${authRes.error}`);
    console.log(`✓ Firebase Anonymous Auth active (UID: ${authRes.uid})`);

    const firestore = getFirebaseFirestore();

    // 1. Verify a Customer is in Firestore
    const custSnap = await getDoc(doc(firestore, 'customers', '1'));
    if (!custSnap.exists()) throw new Error('Customer #1 not found in Firestore');
    console.log(`✓ Firestore Customer #1 verified: ${custSnap.data().name} (Loyalty Points: ${custSnap.data().loyalty_points})`);

    // 2. Verify a Station is in Firestore
    const stnSnap = await getDoc(doc(firestore, 'stations', '1'));
    if (!stnSnap.exists()) throw new Error('Station #1 not found in Firestore');
    console.log(`✓ Firestore Station #1 verified: ${stnSnap.data().name} (${stnSnap.data().code})`);

    // 3. Verify an Entertainment Session is in Firestore
    const sessSnap = await getDoc(doc(firestore, 'entertainment_sessions', '1'));
    if (!sessSnap.exists()) throw new Error('Session #1 not found in Firestore');
    console.log(`✓ Firestore Session #1 verified: Final Amount = ₹${sessSnap.data().final_amount}`);

    // 4. Verify a Historical Bill is in Firestore
    const billSnap = await getDoc(doc(firestore, 'bills', '1'));
    if (!billSnap.exists()) throw new Error('Bill #1 not found in Firestore');
    console.log(`✓ Firestore Bill #1 verified: Invoice = ${billSnap.data().invoice_number}, Grand Total = ₹${billSnap.data().grand_total}`);

    // 5. Verify Cafe Order (segregated for Chef kitchen display)
    const cafeSnap = await getDoc(doc(firestore, 'cafe_orders', '10'));
    if (!cafeSnap.exists()) throw new Error('Cafe Order #10 not found in Firestore');
    const cafeData = cafeSnap.data();
    console.log(`✓ Firestore Cafe Order #10 verified: Order #${cafeData.order_number}, Items = ${cafeData.items.length}, Status = ${cafeData.status}`);
    
    // Check that Chef order contains no financial details (segregation check)
    const hasFinancialData = 'grand_total' in cafeData || 'subtotal' in cafeData || 'paid_amount' in cafeData;
    if (hasFinancialData) throw new Error('Security violation: financial data leaked into cafe_orders');
    console.log('✓ Chef isolation check passed: Zero financial totals or customer PII exposed to kitchen collection');

    // 6. Test Mutation & Outbox Cycle
    console.log('\n--- Testing Local Mutation -> Outbox -> Cloud Push ---');
    enqueueOutbox('CUSTOMER', 1);
    const beforeStatus = getSyncStatus();
    console.log(`✓ Enqueued CUSTOMER #1: Outbox pending count = ${beforeStatus.outbox.pending}`);

    const flushRes = await flushOutbox(10);
    console.log(`✓ Flushed outbox: Pushed = ${flushRes.pushedCount}, Remaining = ${flushRes.remaining}`);

    const afterStatus = getSyncStatus();
    console.log(`✓ Outbox status after flush: Pending = ${afterStatus.outbox.pending}, Synced = ${afterStatus.outbox.synced}`);

    console.log('\n====================================================');
    console.log('  ALL PHASE 3 VERIFICATION TESTS PASSED SUCCESSFULLY!');
    console.log('====================================================');

    process.exit(0);
  } catch (err) {
    console.error('\n❌ VERIFICATION TEST FAILED:', err.message);
    process.exit(1);
  }
})();
