const dbWrapper = require('../src/db/database');
const { getFirebaseFirestore, ensureAuthenticated } = require('../src/services/firebaseAuth');
const { doc, getDoc } = require('firebase/firestore/lite');

(async () => {
  await dbWrapper.getDb();
  await ensureAuthenticated();
  const snap = await getDoc(doc(getFirebaseFirestore(), 'cafe_orders', '10'));
  console.log('cafe_orders/10 exists:', snap.exists());
  if (snap.exists()) {
    console.log('Order data:', snap.data());
  }
  process.exit(0);
})();
