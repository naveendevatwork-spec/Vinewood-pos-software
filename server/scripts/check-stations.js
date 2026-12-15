const db = require('../src/db/database');
(async () => {
  await db.getDb();
  const rows = db.all('SELECT id, service_id, name, code, status, is_archived FROM stations');
  console.log('Total stations:', rows.length);
  const byCode = {};
  rows.forEach(r => {
    byCode[r.code] = (byCode[r.code] || 0) + 1;
  });
  const dupes = Object.entries(byCode).filter(([k, v]) => v > 1);
  console.log('Duplicate codes:', dupes);
  const activeSessions = db.all("SELECT id, station_id, status, start_time FROM entertainment_sessions WHERE status IN ('RUNNING', 'PAUSED')");
  console.log('Active sessions in DB:', activeSessions);
  process.exit(0);
})();
