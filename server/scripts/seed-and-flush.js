const dbWrapper = require('../src/db/database');
const { queueAllLocalDataForUpload, flushOutbox, getSyncStatus } = require('../src/services/cloudSyncEngine');
const { getFirebaseFirestore, ensureAuthenticated } = require('../src/services/firebaseAuth');
const { doc, getDoc } = require('firebase/firestore/lite');

(async () => {
  try {
    await dbWrapper.getDb();
    console.log('[SEED] Database initialized.');

    await ensureAuthenticated();
    console.log('[SEED] Firebase authenticated anonymously.');

    // 1. Queue all existing data
    const queuedCount = queueAllLocalDataForUpload();
    console.log(`[SEED] Queued ${queuedCount} business records.`);

    // 2. Flush outbox in batches of 40
    let remaining = 1;
    let totalPushed = 0;
    let batchNumber = 1;

    while (remaining > 0) {
      console.log(`[SEED] Flushing batch #${batchNumber}...`);
      const res = await flushOutbox(40);
      if (!res.success) {
        console.error('[SEED] Flush failed:', res.error);
        break;
      }
      totalPushed += res.pushedCount;
      remaining = res.remaining;
      console.log(`[SEED] Batch #${batchNumber} complete. Pushed: ${res.pushedCount}, Remaining: ${remaining}`);
      batchNumber++;
      if (res.pushedCount === 0 && res.remaining > 0) {
        console.warn('[SEED] Progress stalled, breaking loop.');
        break;
      }
    }

    console.log(`[SEED] Seeding finished! Total items pushed to Cloud Firestore: ${totalPushed}`);

    // 3. Verify sample documents from each collection
    const firestore = getFirebaseFirestore();

    const sampleCust = await getDoc(doc(firestore, 'customers', '1'));
    console.log('[VERIFY] customers/1 exists:', sampleCust.exists(), sampleCust.data()?.name);

    const sampleStn = await getDoc(doc(firestore, 'stations', '1'));
    console.log('[VERIFY] stations/1 exists:', sampleStn.exists(), sampleStn.data()?.name);

    const sampleProd = await getDoc(doc(firestore, 'products', '1'));
    console.log('[VERIFY] products/1 exists:', sampleProd.exists(), sampleProd.data()?.name);

    const sampleSess = await getDoc(doc(firestore, 'entertainment_sessions', '1'));
    console.log('[VERIFY] entertainment_sessions/1 exists:', sampleSess.exists(), 'final_amount:', sampleSess.data()?.final_amount);

    const sampleBill = await getDoc(doc(firestore, 'bills', '1'));
    console.log('[VERIFY] bills/1 exists:', sampleBill.exists(), 'invoice:', sampleBill.data()?.invoice_number, 'items:', sampleBill.data()?.items?.length);

    const sampleCafeOrder = await getDoc(doc(firestore, 'cafe_orders', '1'));
    console.log('[VERIFY] cafe_orders/1 exists:', sampleCafeOrder.exists());

    const status = getSyncStatus();
    console.log('[VERIFY] Final Sync Status:', status);

    process.exit(0);
  } catch (err) {
    console.error('[SEED] Fatal error:', err);
    process.exit(1);
  }
})();
