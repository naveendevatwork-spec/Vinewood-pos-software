const express = require('express');
const router = express.Router();
const { all } = require('../db/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

// GET /api/audit (List audit entries with filters)
router.get('/', authenticateToken, requireRole('OWNER', 'MANAGER'), (req, res) => {
  const { action, entityType, limit = 100 } = req.query;
  let sql = 'SELECT * FROM audit_logs WHERE 1=1';
  const params = [];

  if (action) {
    sql += ' AND action = ?';
    params.push(action);
  }
  if (entityType) {
    sql += ' AND entity_type = ?';
    params.push(entityType);
  }

  sql += ' ORDER BY id DESC LIMIT ?';
  params.push(Number(limit));

  const logs = all(sql, params);
  const parsed = logs.map(l => ({
    ...l,
    oldValues: l.old_values_json ? JSON.parse(l.old_values_json) : null,
    newValues: l.new_values_json ? JSON.parse(l.new_values_json) : null
  }));

  res.json({ success: true, logs: parsed });
});

module.exports = router;
