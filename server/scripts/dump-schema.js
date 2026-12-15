const db = require('../src/db/database');

async function dumpSummary() {
  await db.getDb();
  const tables = db.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  console.log('TABLE SUMMARY:');
  for (const t of tables) {
    const c = db.all(`SELECT count(*) as cnt FROM ${t.name}`)[0].cnt;
    console.log(`${t.name.padEnd(30)}: ${c} rows`);
  }
}

dumpSummary().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});
