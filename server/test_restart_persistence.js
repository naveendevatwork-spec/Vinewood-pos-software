const db = require('./src/db/database');
const { handleProjectIdentity } = require('./src/services/projectManager');
const { ACTIVE_PROJECT_ID } = require('./src/config');
const assert = require('assert');

(async () => {
  console.log('\n--- EXECUTING TEST D: RESTART AND PERSISTENCE AUDIT ---');
  const d = await db.getDb();
  
  // 1. Confirm active project
  const projectCheck = handleProjectIdentity(ACTIVE_PROJECT_ID);
  console.log('1. Active project status:', projectCheck);
  assert(projectCheck.switched === false, 'Switched is false on restart');
  assert(projectCheck.currentProjectId === ACTIVE_PROJECT_ID, `Project is ${ACTIVE_PROJECT_ID}`);

  // 2. Confirm no old customer records or customer baskets
  const custCount = d.exec('SELECT count(*) FROM customers;')[0].values[0][0];
  const openBaskets = d.exec("SELECT count(*) FROM bills WHERE status IN ('UNPAID', 'PARTIALLY_PAID');")[0].values[0][0];
  console.log(`2. Customers: ${custCount}, Open Baskets: ${openBaskets}`);
  assert(custCount === 0, 'Zero customers in fresh project');
  assert(openBaskets === 0, 'Zero open baskets in fresh project');

  // 3. Confirm default catalogue
  const servicesCount = d.exec('SELECT count(*) FROM services;')[0].values[0][0];
  const categoriesCount = d.exec('SELECT count(*) FROM cafe_categories;')[0].values[0][0];
  const productsCount = d.exec('SELECT count(*) FROM products;')[0].values[0][0];
  console.log(`3. Services: ${servicesCount}, Categories: ${categoriesCount}, Products: ${productsCount}`);
  assert(servicesCount >= 8, 'Default services present');
  assert(categoriesCount >= 5, 'Default categories present');
  assert(productsCount >= 8, 'Default products present');

  // 4. Confirm GST settings
  const gstRow = d.exec('SELECT id, legal_name, default_entertainment_gst_rate, default_cafe_gst_rate, gst_enabled FROM gst_settings WHERE id = 1;');
  console.log('4. GST configuration:', JSON.stringify(gstRow[0].values[0]));
  assert(gstRow.length > 0 && gstRow[0].values.length > 0, 'GST settings intact');

  console.log('All Test D assertions PASSED successfully!\n');
})();
