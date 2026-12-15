/**
 * Test Validation Script for:
 * 1. KDS Swipe-to-Action Sliders (Desktop & ADS)
 * 2. Desktop KDS Order Grouping
 * 3. Bidirectional Real-time Synchronization
 * 4. Android Push / Local Notifications
 * 5. Completed Order "Send to KDS" bug fix
 * 6. Print Time label update
 * 7. Shop & Billing tab simplification
 */

const fs = require('fs');
const path = require('path');

let passed = 0;
let failed = 0;

function check(desc, condition) {
  if (condition) {
    console.log(`  [PASS] ${desc}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${desc}`);
    failed++;
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('  VINEWOOD POS + KDS + ADS WORKFLOW VALIDATION      ');
  console.log('====================================================\n');

  // 1. Swipe Slider Components
  console.log('--- 1. Swipe-to-Action Slider Components ---');
  const desktopSliderPath = path.join(__dirname, '../client/src/components/kds/SwipeSlider.tsx');
  const kdsSliderPath = path.join(__dirname, '../KDS/src/components/SwipeSlider.tsx');
  check('Desktop SwipeSlider exists', fs.existsSync(desktopSliderPath));
  check('KDS ADS SwipeSlider exists', fs.existsSync(kdsSliderPath));
  
  const desktopSliderSrc = fs.readFileSync(desktopSliderPath, 'utf8');
  check('Desktop SwipeSlider has touch events', desktopSliderSrc.includes('onTouchStart') && desktopSliderSrc.includes('onTouchMove'));
  check('Desktop SwipeSlider has mouse drag events', desktopSliderSrc.includes('onMouseDown') && desktopSliderSrc.includes('mousemove'));
  check('Desktop SwipeSlider has threshold check (>= 0.70)', desktopSliderSrc.includes('0.70'));
  check('Desktop SwipeSlider supports blue, emerald, purple variants', desktopSliderSrc.includes('variant = \'blue\'') && desktopSliderSrc.includes('emerald') && desktopSliderSrc.includes('purple'));

  // 2. Desktop KDS Order Grouping & Accept All
  console.log('\n--- 2. Desktop KDS Order Grouping & Accept All ---');
  const kdsDisplaySrc = fs.readFileSync(path.join(__dirname, '../client/src/components/kds/KitchenDisplay.tsx'), 'utf8');
  check('KitchenDisplay defines GroupedOrderTicket interface', kdsDisplaySrc.includes('interface GroupedOrderTicket'));
  check('KitchenDisplay groups items by basketId / orderKey', kdsDisplaySrc.includes('orderKey') && kdsDisplaySrc.includes('map.get(orderKey)'));
  check('KitchenDisplay renders Accept All button in header', kdsDisplaySrc.includes('Accept All'));
  check('KitchenDisplay imports and renders SwipeSlider', kdsDisplaySrc.includes('SwipeSlider') && kdsDisplaySrc.includes('Slide to Start Preparing'));
  check('KitchenDisplay has Slide to Mark Ready', kdsDisplaySrc.includes('Slide to Mark Ready'));
  check('KitchenDisplay has Slide to Mark Served', kdsDisplaySrc.includes('Slide to Mark Served'));

  // 3. ADS Android KDS App (KDS/src/App.tsx)
  console.log('\n--- 3. Chef / ADS Mobile KDS App ---');
  const adsAppSrc = fs.readFileSync(path.join(__dirname, '../KDS/src/App.tsx'), 'utf8');
  check('ADS App imports LocalNotifications', adsAppSrc.includes('@capacitor/local-notifications'));
  check('ADS App imports App lifecycle listener', adsAppSrc.includes('@capacitor/app'));
  check('ADS App imports SwipeSlider', adsAppSrc.includes('SwipeSlider'));
  check('ADS App renders Accept All button in header', adsAppSrc.includes('Accept All'));
  check('ADS App suppresses system notifications in foreground', adsAppSrc.includes('isForegroundRef.current') && adsAppSrc.includes('playKitchenChime'));
  check('ADS App schedules notification when backgrounded', adsAppSrc.includes('LocalNotifications.schedule'));
  check('ADS App dedupes notifications with Set', adsAppSrc.includes('notifiedOrdersRef'));
  check('ADS App uses SwipeSlider for Start Preparing', adsAppSrc.includes('label="Slide to Start Preparing"'));
  check('ADS App uses SwipeSlider for Mark Ready', adsAppSrc.includes('label="Slide to Mark Ready"'));
  check('ADS App uses SwipeSlider for Mark Served', adsAppSrc.includes('label="Slide to Mark Served"'));

  // 4. Android Manifest Permissions
  console.log('\n--- 4. Android Manifest Permissions ---');
  const manifestSrc = fs.readFileSync(path.join(__dirname, '../KDS/android/app/src/main/AndroidManifest.xml'), 'utf8');
  check('AndroidManifest has POST_NOTIFICATIONS', manifestSrc.includes('android.permission.POST_NOTIFICATIONS'));
  check('AndroidManifest has VIBRATE', manifestSrc.includes('android.permission.VIBRATE'));
  check('AndroidManifest has WAKE_LOCK', manifestSrc.includes('android.permission.WAKE_LOCK'));

  // 5. Completed Order Bug Fix in Customer Basket (CurrentBillPanel.tsx)
  console.log('\n--- 5. Completed Order Bug Fix in Basket ---');
  const currentBillSrc = fs.readFileSync(path.join(__dirname, '../client/src/components/pos/CurrentBillPanel.tsx'), 'utf8');
  check('CurrentBillPanel checks isServed status', currentBillSrc.includes('isServed = rawStatus === \'SERVED\''));
  check('CurrentBillPanel displays Served ✓ badge', currentBillSrc.includes('Served ✓'));
  check('CurrentBillPanel prevents Send to KDS for served items', currentBillSrc.includes('isNotSent = !isWaiting && !isPreparing && !isReady && !isServed'));
  check('CurrentBillPanel unsent filter excludes completed items', currentBillSrc.includes('st === \'NEW\' || st === \'NOT_SENT\''));

  // 6. Real-time Firebase Sync Architecture
  console.log('\n--- 6. Real-time Synchronization Architecture ---');
  const kdsFirebaseSrc = fs.readFileSync(path.join(__dirname, '../client/src/utils/kdsFirebase.ts'), 'utf8');
  const kdsContextSrc = fs.readFileSync(path.join(__dirname, '../client/src/context/KDSContext.tsx'), 'utf8');
  check('kdsFirebase query includes SERVED status so POS tracks completions', kdsFirebaseSrc.includes('[\'WAITING\', \'PREPARING\', \'READY\', \'SERVED\']'));
  check('KDSContext synchronizes remote changes to local SQLite API', kdsContextSrc.includes('/api/kds/orders/'));

  // 7. Settings Simplification (Shop vs Billing)
  console.log('\n--- 7. Settings Simplification (Shop vs Billing) ---');
  const shopConfigPath = path.join(__dirname, '../client/src/components/admin/ShopConfig.tsx');
  check('ShopConfig component exists', fs.existsSync(shopConfigPath));
  const shopConfigSrc = fs.readFileSync(shopConfigPath, 'utf8');
  check('ShopConfig contains Trade Name input', shopConfigSrc.includes('trade_name'));
  check('ShopConfig contains Legal Name input', shopConfigSrc.includes('legal_name'));
  check('ShopConfig contains Phone input', shopConfigSrc.includes('phone'));
  check('ShopConfig contains Email input', shopConfigSrc.includes('email'));
  check('ShopConfig contains Address input', shopConfigSrc.includes('address_line1'));
  check('ShopConfig removed receipt paper size settings', !shopConfigSrc.includes('receipt_paper_size'));
  check('ShopConfig removed logo placement settings', !shopConfigSrc.includes('show_logo_on_receipt'));
  check('ShopConfig removed Additional Meta Visibility settings', !shopConfigSrc.includes('show_order_number_on_receipt'));
  
  const appSrc = fs.readFileSync(path.join(__dirname, '../client/src/App.tsx'), 'utf8');
  check('App.tsx maps Shop tab to ShopConfig', appSrc.includes('currentTab === \'ADMIN_RECEIPT\' && (') && appSrc.includes('<ShopConfig />'));
  check('App.tsx maps Billing tab to ReceiptConfig', appSrc.includes('currentTab === \'ADMIN_BILLING\' && (') && appSrc.includes('<ReceiptConfig />'));

  // 8. Billing Print Time
  console.log('\n--- 8. Billing Print Time Label ---');
  const receiptModalSrc = fs.readFileSync(path.join(__dirname, '../client/src/components/pos/ReceiptModal.tsx'), 'utf8');
  const receiptConfigSrc = fs.readFileSync(path.join(__dirname, '../client/src/components/admin/ReceiptConfig.tsx'), 'utf8');
  check('ReceiptModal displays Print Time', receiptModalSrc.includes('Print Time: {formatISTDateTime(new Date())}'));
  check('ReceiptConfig displays Print Time', receiptConfigSrc.includes('Print Time: 12/10/2026 04:30 PM • Vinewood POS'));

  console.log('\n====================================================');
  console.log(`  OVERALL RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');
  if (failed > 0) process.exit(1);
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
