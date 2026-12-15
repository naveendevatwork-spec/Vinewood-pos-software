const http = require('http');
// Run query directly from db
const db = require('../src/db/database');
(async () => {
  await db.getDb();
  const includeArchived = false;
  const stations = db.all(`
    SELECT st.*, s.short_name as service_name, s.name as service_full_name
    FROM stations st
    JOIN services s ON st.service_id = s.id
    ${includeArchived ? '' : 'WHERE st.is_archived = 0'}
    ORDER BY st.display_order ASC, st.id ASC
  `);
  console.log('stations count:', stations.length);
  const ids = stations.map(s => s.id);
  const uniqueIds = new Set(ids);
  console.log('Unique ids count:', uniqueIds.size);
  if (ids.length !== uniqueIds.size) {
    console.log('DUPLICATE IDS FOUND!');
  } else {
    console.log('No duplicate IDs.');
  }
  process.exit(0);
})();
