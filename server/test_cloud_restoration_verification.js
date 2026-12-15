const { getDb, all } = require('./src/db/database');
const { performInitialCloudDownload } = require('./src/services/cloudSyncEngine');

async function verifyInitialCloudDownload() {
  console.log('=== STARTING CLOUD RESTORATION VERIFICATION ===');
  await getDb();

  console.log('\n--- 1. Performing First Initial Cloud Download ---');
  const res1 = await performInitialCloudDownload();
  console.log('Download Result 1:', res1);

  console.log('\n--- 2. Checking Foreign Key Integrity ---');
  const violations = all('PRAGMA foreign_key_check;');
  console.log('Violations count:', violations.length);
  if (violations.length > 0) {
    console.error('Violations found:', violations);
    process.exit(1);
  }

  console.log('\n--- 3. Verifying Restored Station Records ---');
  const stations = all('SELECT id, name, code, service_id FROM stations WHERE id IN (51, 55)');
  console.log('Restored Stations:', stations);
  const st51 = stations.find(s => s.id === 51);
  const st55 = stations.find(s => s.id === 55);

  if (!st51 || st51.service_id !== 7) {
    throw new Error(`Station 51 verification failed! Expected service_id: 7, got: ${st51 ? st51.service_id : 'missing'}`);
  }
  if (!st55 || st55.service_id !== 9) {
    throw new Error(`Station 55 verification failed! Expected service_id: 9, got: ${st55 ? st55.service_id : 'missing'}`);
  }
  console.log('Station 51 and 55 service_id mappings verified successfully!');

  console.log('\n--- 4. Verifying Restored Sessions Records ---');
  const sessions = all('SELECT id, station_id, service_id, bill_id, customer_id FROM entertainment_sessions');
  console.log('Restored Sessions:', sessions);

  console.log('\n--- 5. Verifying Restored Bills Records ---');
  const bills = all('SELECT id, invoice_number, order_number, status, grand_total FROM bills');
  console.log('Restored Bills Count:', bills.length);
  console.log('Bills summary:', bills);

  console.log('\n--- 6. Testing Idempotent Retry of Cloud Download ---');
  const res2 = await performInitialCloudDownload();
  console.log('Download Result 2 (Retry):', res2);

  const retryViolations = all('PRAGMA foreign_key_check;');
  console.log('Retry violations count:', retryViolations.length);
  if (retryViolations.length > 0) {
    throw new Error('Retry produced foreign key violations!');
  }

  const billsAfterRetry = all('SELECT count(*) as count FROM bills')[0].count;
  if (billsAfterRetry !== bills.length) {
    throw new Error(`Duplicate bills created on retry! Before: ${bills.length}, After: ${billsAfterRetry}`);
  }

  console.log('\n=== ALL CLOUD RESTORATION INTEGRITY VERIFICATIONS PASSED CLEANLY (0 VIOLATIONS) ===');
}

verifyInitialCloudDownload().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
