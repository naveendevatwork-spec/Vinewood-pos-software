const express = require('express');
const router = express.Router();
const { all, get, run, forceSave } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { normalizeOrderNumber } = require('../services/orderNumberService');

// GET /api/kds/orders (Active kitchen orders: WAITING, PREPARING, READY, NEW, and recent SERVED)
router.get('/orders', (req, res) => {
  try {
    const station = req.query.station; // 'BAR', 'KITCHEN' or all
    const activeOnly = req.query.activeOnly === 'true';

    let sql = `
      SELECT bi.*, b.invoice_number, b.order_number, b.created_at as bill_time,
             b.status as bill_status, t.table_number, c.name as customer_name
      FROM bill_items bi
      JOIN bills b ON bi.bill_id = b.id
      LEFT JOIN cafe_tables t ON b.table_id = t.id
      LEFT JOIN customers c ON b.customer_id = c.id
      WHERE bi.item_type = 'CAFE'
        AND b.status NOT IN ('CANCELLED', 'VOID')
    `;
    const params = [];

    if (activeOnly) {
      sql += " AND bi.kitchen_status IN ('WAITING', 'PREPARING', 'READY')";
    } else {
      sql += " AND bi.kitchen_status IN ('WAITING', 'PREPARING', 'READY', 'SERVED')";
      // Only include served items from the past 24 hours to keep payload lightweight
      sql += " AND (bi.kitchen_status != 'SERVED' OR bi.ready_at >= datetime('now', '-24 hours') OR bi.sent_to_kds_at >= datetime('now', '-24 hours'))";
    }

    sql += ' ORDER BY bi.id ASC';
    const orders = all(sql, params);

    const parsed = orders.map(o => ({
      ...o,
      order_number: normalizeOrderNumber(o.order_number || ('VW-' + String(o.bill_id).padStart(3, '0'))),
      modifiers: JSON.parse(o.modifiers_json || '[]')
    }));

    res.json({ success: true, orders: parsed });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/kds/orders/:itemId/send (Send item to KDS -> WAITING)
router.post('/orders/:itemId/send', authenticateToken, (req, res) => {
  try {
    const itemId = req.params.itemId;
    const item = get('SELECT * FROM bill_items WHERE id = ?', [itemId]);
    if (!item) {
      return res.status(404).json({ success: false, error: 'Item not found' });
    }

    const nowIso = new Date().toISOString();
    run(`
      UPDATE bill_items
      SET kitchen_status = 'WAITING',
          sent_to_kds_at = COALESCE(sent_to_kds_at, ?)
      WHERE id = ?
    `, [nowIso, itemId]);
    forceSave();

    const updated = get('SELECT * FROM bill_items WHERE id = ?', [itemId]);
    res.json({ success: true, item: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/kds/orders/:itemId/status (Update item status with duplicate-save prevention)
router.put('/orders/:itemId/status', authenticateToken, (req, res) => {
  try {
    const { status, prepDurationSeconds, basketId } = req.body;
    const validStatuses = ['NEW', 'WAITING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid kitchen status.' });
    }

    const itemId = req.params.itemId;
    const current = basketId
      ? get('SELECT id, bill_id, kitchen_status, prep_duration_seconds FROM bill_items WHERE id = ? AND bill_id = ?', [itemId, basketId])
      : get('SELECT id, bill_id, kitchen_status, prep_duration_seconds FROM bill_items WHERE id = ?', [itemId]);
    if (!current) {
      return res.status(404).json({ success: false, error: 'Item not found' });
    }

    // Skip redundant database writes and serialization if status unchanged and no new prep duration
    if (current.kitchen_status === status && (!prepDurationSeconds || current.prep_duration_seconds === prepDurationSeconds)) {
      return res.json({ success: true, status, unchanged: true });
    }

    const nowIso = new Date().toISOString();

    if (status === 'PREPARING') {
      run(`
        UPDATE bill_items
        SET kitchen_status = ?,
            preparing_started_at = COALESCE(preparing_started_at, ?)
        WHERE id = ?
      `, [status, nowIso, itemId]);
    } else if (status === 'READY') {
      run(`
        UPDATE bill_items
        SET kitchen_status = ?,
            ready_at = COALESCE(ready_at, ?),
            prep_duration_seconds = COALESCE(?, prep_duration_seconds)
        WHERE id = ?
      `, [status, nowIso, prepDurationSeconds || null, itemId]);
    } else if (status === 'WAITING') {
      run(`
        UPDATE bill_items
        SET kitchen_status = ?,
            sent_to_kds_at = COALESCE(sent_to_kds_at, ?)
        WHERE id = ?
      `, [status, nowIso, itemId]);
    } else {
      run('UPDATE bill_items SET kitchen_status = ? WHERE id = ?', [status, itemId]);
    }

    forceSave();
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
