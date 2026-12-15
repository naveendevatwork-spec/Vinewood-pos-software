const express = require('express');
const router = express.Router();
const { all, run, forceSave } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');

// GET /api/reservations
router.get('/', (req, res) => {
  const { date } = req.query;
  let sql = `
    SELECT r.*, s.name as service_name, st.name as station_name
    FROM reservations r
    JOIN services s ON r.service_id = s.id
    LEFT JOIN stations st ON r.station_id = st.id
    WHERE 1=1
  `;
  const params = [];

  if (date) {
    sql += ' AND r.reservation_date = ?';
    params.push(date);
  }

  sql += ' ORDER BY r.reservation_date ASC, r.start_time ASC';
  const reservations = all(sql, params);
  res.json({ success: true, reservations });
});

// POST /api/reservations
router.post('/', authenticateToken, (req, res) => {
  const {
    customer_id = null, customer_name, phone, service_id, station_id = null,
    reservation_date, start_time, duration_mins = 60, guest_count = 1, notes = ''
  } = req.body;

  if (!customer_name || !phone || !service_id || !reservation_date || !start_time) {
    return res.status(400).json({ success: false, error: 'Customer name, phone, service, date, and start time are required.' });
  }

  const resR = run(`
    INSERT INTO reservations (
      customer_id, customer_name, phone, service_id, station_id,
      reservation_date, start_time, duration_mins, guest_count, status, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RESERVED', ?, ?)
  `, [customer_id, customer_name, phone, service_id, station_id, reservation_date, start_time, duration_mins, guest_count, notes, req.user?.id]);

  forceSave();
  res.json({ success: true, reservationId: resR.lastInsertRowid });
});

// PUT /api/reservations/:id/status
router.put('/:id/status', authenticateToken, (req, res) => {
  const { status } = req.body;
  run('UPDATE reservations SET status = ? WHERE id = ?', [status, req.params.id]);
  forceSave();
  res.json({ success: true, status });
});

// Waitlist
router.get('/waitlist', (req, res) => {
  const list = all(`
    SELECT w.*, s.name as service_name
    FROM waitlist w
    JOIN services s ON w.service_id = s.id
    WHERE w.status IN ('WAITING', 'NOTIFIED')
    ORDER BY w.id ASC
  `);
  res.json({ success: true, waitlist: list });
});

router.post('/waitlist', authenticateToken, (req, res) => {
  const { customer_name, phone, service_id, party_size = 1, estimated_wait_mins = 15, notes = '' } = req.body;
  if (!customer_name || !service_id) {
    return res.status(400).json({ success: false, error: 'Customer name and service are required.' });
  }

  const r = run(`
    INSERT INTO waitlist (customer_name, phone, service_id, party_size, estimated_wait_mins, status, notes)
    VALUES (?, ?, ?, ?, ?, 'WAITING', ?)
  `, [customer_name, phone || null, service_id, party_size, estimated_wait_mins, notes]);

  forceSave();
  res.json({ success: true, waitlistId: r.lastInsertRowid });
});

router.put('/waitlist/:id/status', authenticateToken, (req, res) => {
  const { status } = req.body;
  run('UPDATE waitlist SET status = ? WHERE id = ?', [status, req.params.id]);
  forceSave();
  res.json({ success: true, status });
});

module.exports = router;
