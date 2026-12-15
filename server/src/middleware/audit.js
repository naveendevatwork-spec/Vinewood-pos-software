const { run } = require('../db/database');

function recordAudit({ userId, userName, action, entityType, entityId, oldValues, newValues, reason, req }) {
  try {
    const ip = req ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1') : '127.0.0.1';
    run(`
      INSERT INTO audit_logs (
        user_id, user_name, action, entity_type, entity_id,
        old_values_json, new_values_json, reason, ip_address
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      userId || null,
      userName || 'System',
      action,
      entityType,
      entityId ? String(entityId) : null,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      reason || null,
      ip
    ]);
  } catch (err) {
    console.error('[AUDIT ERROR] Failed to record audit log:', err.message);
  }
}

module.exports = { recordAudit };
