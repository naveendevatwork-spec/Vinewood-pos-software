const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Test the isolated project lifecycle
async function testProjectLifecycle() {
  console.log('====================================================');
  console.log('  TESTING PROJECT-BASED DATA ISOLATION & LIFECYCLE  ');
  console.log('====================================================\n');

  const appData = process.env.APPDATA || path.join(process.env.USERPROFILE, 'AppData', 'Roaming');
  const baseDir = path.join(appData, 'VinewoodPOS');
  const projectsDir = path.join(baseDir, 'Projects');

  // Verify Base Directory & Projects root exist
  assert(fs.existsSync(baseDir), 'Base data root %APPDATA%/VinewoodPOS exists');
  assert(fs.existsSync(projectsDir), 'Projects directory %APPDATA%/VinewoodPOS/Projects exists');

  // Active Project: vinewood-a3e82
  const activeProjDir = path.join(projectsDir, 'vinewood-a3e82');
  assert(fs.existsSync(activeProjDir), 'Project namespace for vinewood-a3e82 exists');

  const activeDbPath = path.join(activeProjDir, 'database', 'vinewood.sqlite');
  assert(fs.existsSync(activeDbPath), 'Database exists under Projects/vinewood-a3e82/database/vinewood.sqlite');

  // Verify database content in vinewood-a3e82
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  const dbBuf = fs.readFileSync(activeDbPath);
  const db = new SQL.Database(dbBuf);

  // Check metadata
  const meta = db.exec("SELECT value FROM cloud_sync_metadata WHERE key = 'current_project_id';");
  assert(meta[0].values[0][0] === 'vinewood-a3e82', 'Database is bound to vinewood-a3e82');

  // Check customer and open basket isolation
  const custCount = db.exec("SELECT count(*) FROM customers;")[0].values[0][0];
  const openBills = db.exec("SELECT count(*) FROM bills WHERE status IN ('UNPAID', 'PARTIALLY_PAID');")[0].values[0][0];
  console.log(`vinewood-a3e82 live check -> Customers: ${custCount}, Open Baskets: ${openBills}`);
  assert(custCount === 0, 'vinewood-a3e82 starts with ZERO customers');
  assert(openBills === 0, 'vinewood-a3e82 starts with ZERO customer baskets');

  // Check default catalog in vinewood-a3e82
  const prods = db.exec("SELECT count(*) FROM products;")[0].values[0][0];
  const services = db.exec("SELECT count(*) FROM services;")[0].values[0][0];
  console.log(`vinewood-a3e82 live check -> Products: ${prods}, Services: ${services}`);
  assert(prods >= 8, 'Default products present');
  assert(services >= 8, 'Default services present');

  // Verify NSIS uninstall script exists and contains clean RMDir
  const nshPath = path.resolve(__dirname, '../build/installer.nsh');
  assert(fs.existsSync(nshPath), 'NSIS installer.nsh script exists in build/');
  const nshContent = fs.readFileSync(nshPath, 'utf8');
  assert(nshContent.includes('RMDir /r "$APPDATA\\VinewoodPOS"'), 'installer.nsh contains complete RMDir for %APPDATA%/VinewoodPOS');
  assert(nshContent.includes('MessageBox MB_YESNO'), 'installer.nsh prompts user with explicit data deletion warning');

  // Verify package.json configuration
  const pkgPath = path.resolve(__dirname, '../package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert(pkg.build.nsis.include === 'build/installer.nsh', 'package.json includes build/installer.nsh');
  assert(pkg.build.nsis.deleteAppDataOnUninstall === true, 'package.json configures deleteAppDataOnUninstall: true');

  console.log('\n[ALL TESTS PASSED] Self-contained project isolation & clean uninstall verified!\n');
}

testProjectLifecycle().catch(err => {
  console.error('[TEST FAILED]', err);
  process.exit(1);
});
