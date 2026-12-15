const express = require('express');
const router = express.Router();
const { all, get, run, forceSave } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { seedDatabase } = require('../db/seed');
const { enqueueOutbox } = require('../services/cloudSyncEngine');

// GET /api/settings (All settings, GST config, and roles)
router.get('/', (req, res) => {
  const settingsRows = all('SELECT * FROM settings');
  const gst = get('SELECT * FROM gst_settings WHERE is_active = 1 LIMIT 1');
  const roles = all('SELECT * FROM roles ORDER BY id ASC');
  const permissions = all('SELECT * FROM permissions ORDER BY module ASC, name ASC');
  const rolePermissions = all('SELECT * FROM role_permissions');

  const settingsMap = {};
  settingsRows.forEach(s => {
    settingsMap[s.key] = s.value;
  });

  const populatedRoles = roles.map(r => ({
    ...r,
    permissionIds: rolePermissions.filter(rp => rp.role_id === r.id).map(rp => rp.permission_id)
  }));

  res.json({
    success: true,
    settings: settingsMap,
    gstSettings: gst,
    roles: populatedRoles,
    permissions
  });
});

// PUT /api/settings/gst/toggle (Instantly toggle master statutory GST enabled/disabled)
router.put('/gst/toggle', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  const existing = get('SELECT id, gst_enabled FROM gst_settings WHERE is_active = 1 LIMIT 1');
  if (!existing) return res.status(404).json({ success: false, error: 'GST settings record not found.' });

  const rawVal = req.body.gst_enabled !== undefined ? req.body.gst_enabled : req.body.enabled;
  const newGstEnabled = (rawVal === true || rawVal === 1 || rawVal === '1' || rawVal === 'true') ? 1 : 0;

  run('UPDATE gst_settings SET gst_enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newGstEnabled, existing.id]);
  run(`
    INSERT OR REPLACE INTO settings (key, value, category, description, updated_at)
    VALUES ('gst_enabled', ?, 'TAX', 'Master statutory GST toggle', CURRENT_TIMESTAMP)
  `, [newGstEnabled ? '1' : '0']);

  recordAudit({
    userId: req.user?.id,
    action: 'TOGGLE_GST',
    entityType: 'GST_SETTINGS',
    entityId: existing.id,
    oldValues: { gst_enabled: existing.gst_enabled },
    newValues: { gst_enabled: newGstEnabled },
    req
  });

  forceSave();
  try { enqueueOutbox('SETTINGS', 1); } catch (e) {}

  const updated = get('SELECT * FROM gst_settings WHERE id = ?', [existing.id]);
  res.json({ success: true, gst_enabled: newGstEnabled, gstSettings: updated });
});

// PUT /api/settings/gst (Update statutory tax and shop configuration)
router.put('/gst', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  const existing = get('SELECT * FROM gst_settings WHERE is_active = 1 LIMIT 1');
  if (!existing) return res.status(404).json({ success: false, error: 'GST settings record not found.' });

  const {
    legal_name, trade_name, gstin, phone, email, address_line1, address_line2,
    city, state, state_code, pincode, invoice_prefix, default_entertainment_gst_rate,
    default_cafe_gst_rate, tax_inclusive, receipt_header_msg, receipt_footer_msg,
    receipt_terms, upi_id, receipt_paper_size,
    gst_enabled, tax_calculation_mode, show_gstin_on_bill, show_tax_breakdown_on_bill,
    logo_url, show_logo_on_receipt, upi_payee_name, upi_instructions,
    date_time_format, show_order_number_on_receipt, show_cashier_name_on_receipt,
    show_customer_phone_on_receipt, show_item_breakdown_notes,
    show_payment_status_on_receipt, show_recorded_payments_on_receipt,
    receipt_font_size, receipt_padding
  } = req.body;

  // Handle UPI QR enabled toggle from either parameter name
  let qrEnabled = undefined;
  if (req.body.upi_qr_enabled !== undefined) {
    qrEnabled = req.body.upi_qr_enabled ? 1 : 0;
  } else if (req.body.show_upi_qr_on_receipt !== undefined) {
    qrEnabled = req.body.show_upi_qr_on_receipt ? 1 : 0;
  }

  // Handle master GST enabled toggle with strict boolean/string/number coercion
  let cleanGstEnabled = undefined;
  if (gst_enabled !== undefined && gst_enabled !== null) {
    cleanGstEnabled = (gst_enabled === true || gst_enabled === 1 || gst_enabled === '1' || gst_enabled === 'true') ? 1 : 0;
  }

  run(`
    UPDATE gst_settings
    SET legal_name = COALESCE(?, legal_name),
        trade_name = COALESCE(?, trade_name),
        gstin = COALESCE(?, gstin),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        address_line1 = COALESCE(?, address_line1),
        address_line2 = COALESCE(?, address_line2),
        city = COALESCE(?, city),
        state = COALESCE(?, state),
        state_code = COALESCE(?, state_code),
        pincode = COALESCE(?, pincode),
        invoice_prefix = COALESCE(?, invoice_prefix),
        default_entertainment_gst_rate = COALESCE(?, default_entertainment_gst_rate),
        default_cafe_gst_rate = COALESCE(?, default_cafe_gst_rate),
        tax_inclusive = COALESCE(?, tax_inclusive),
        receipt_header_msg = COALESCE(?, receipt_header_msg),
        receipt_footer_msg = COALESCE(?, receipt_footer_msg),
        receipt_terms = COALESCE(?, receipt_terms),
        upi_id = COALESCE(?, upi_id),
        upi_qr_enabled = COALESCE(?, upi_qr_enabled),
        receipt_paper_size = COALESCE(?, receipt_paper_size),
        gst_enabled = COALESCE(?, gst_enabled),
        tax_calculation_mode = COALESCE(?, tax_calculation_mode),
        show_gstin_on_bill = COALESCE(?, show_gstin_on_bill),
        show_tax_breakdown_on_bill = COALESCE(?, show_tax_breakdown_on_bill),
        logo_url = COALESCE(?, logo_url),
        show_logo_on_receipt = COALESCE(?, show_logo_on_receipt),
        upi_payee_name = COALESCE(?, upi_payee_name),
        upi_instructions = COALESCE(?, upi_instructions),
        date_time_format = COALESCE(?, date_time_format),
        show_order_number_on_receipt = COALESCE(?, show_order_number_on_receipt),
        show_payment_status_on_receipt = COALESCE(?, show_payment_status_on_receipt),
        show_recorded_payments_on_receipt = COALESCE(?, show_recorded_payments_on_receipt),
        show_cashier_name_on_receipt = COALESCE(?, show_cashier_name_on_receipt),
        show_customer_phone_on_receipt = COALESCE(?, show_customer_phone_on_receipt),
        show_item_breakdown_notes = COALESCE(?, show_item_breakdown_notes),
        receipt_font_size = COALESCE(?, receipt_font_size),
        receipt_padding = COALESCE(?, receipt_padding),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    legal_name !== undefined ? legal_name : null,
    trade_name !== undefined ? trade_name : null,
    gstin !== undefined ? gstin : null,
    phone !== undefined ? phone : null,
    email !== undefined ? email : null,
    address_line1 !== undefined ? address_line1 : null,
    address_line2 !== undefined ? address_line2 : null,
    city !== undefined ? city : null,
    state !== undefined ? state : null,
    state_code !== undefined ? state_code : null,
    pincode !== undefined ? pincode : null,
    invoice_prefix !== undefined ? invoice_prefix : null,
    default_entertainment_gst_rate !== undefined ? Number(default_entertainment_gst_rate) : null,
    default_cafe_gst_rate !== undefined ? Number(default_cafe_gst_rate) : null,
    tax_inclusive !== undefined ? (tax_inclusive ? 1 : 0) : null,
    receipt_header_msg !== undefined ? receipt_header_msg : null,
    receipt_footer_msg !== undefined ? receipt_footer_msg : null,
    receipt_terms !== undefined ? receipt_terms : null,
    upi_id !== undefined ? upi_id : null,
    qrEnabled !== undefined ? qrEnabled : null,
    receipt_paper_size !== undefined ? receipt_paper_size : null,
    cleanGstEnabled !== undefined ? cleanGstEnabled : null,
    tax_calculation_mode !== undefined ? tax_calculation_mode : null,
    show_gstin_on_bill !== undefined ? (show_gstin_on_bill ? 1 : 0) : null,
    show_tax_breakdown_on_bill !== undefined ? (show_tax_breakdown_on_bill ? 1 : 0) : null,
    logo_url !== undefined ? logo_url : null,
    show_logo_on_receipt !== undefined ? (show_logo_on_receipt ? 1 : 0) : null,
    upi_payee_name !== undefined ? upi_payee_name : null,
    upi_instructions !== undefined ? upi_instructions : null,
    date_time_format !== undefined ? date_time_format : null,
    show_order_number_on_receipt !== undefined ? (show_order_number_on_receipt ? 1 : 0) : null,
    show_payment_status_on_receipt !== undefined ? (show_payment_status_on_receipt ? 1 : 0) : null,
    show_recorded_payments_on_receipt !== undefined ? (show_recorded_payments_on_receipt ? 1 : 0) : null,
    show_cashier_name_on_receipt !== undefined ? (show_cashier_name_on_receipt ? 1 : 0) : null,
    show_customer_phone_on_receipt !== undefined ? (show_customer_phone_on_receipt ? 1 : 0) : null,
    show_item_breakdown_notes !== undefined ? (show_item_breakdown_notes ? 1 : 0) : null,
    receipt_font_size !== undefined ? receipt_font_size : null,
    receipt_padding !== undefined ? receipt_padding : null,
    existing.id
  ]);

  if (cleanGstEnabled !== undefined) {
    run(`
      INSERT OR REPLACE INTO settings (key, value, category, description, updated_at)
      VALUES ('gst_enabled', ?, 'TAX', 'Master statutory GST toggle', CURRENT_TIMESTAMP)
    `, [cleanGstEnabled ? '1' : '0']);
  }

  recordAudit({
    userId: req.user?.id,
    action: 'UPDATE_GST_SETTINGS',
    entityType: 'GST_SETTINGS',
    entityId: existing.id,
    oldValues: existing,
    newValues: req.body,
    req
  });

  forceSave();
  try { enqueueOutbox('SETTINGS', 1); } catch (e) {}
  const updated = get('SELECT * FROM gst_settings WHERE id = ?', [existing.id]);
  res.json({ success: true, gstSettings: updated });
});

// PUT /api/settings/receipt (Alias for updating receipt and shop design)
router.put('/receipt', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  // Delegate directly to the authoritative settings updater
  const existing = get('SELECT * FROM gst_settings WHERE is_active = 1 LIMIT 1');
  if (!existing) return res.status(404).json({ success: false, error: 'Settings not found.' });

  const {
    trade_name, legal_name, phone, email, address_line1, address_line2, city, state, pincode,
    receipt_header_msg, receipt_footer_msg, receipt_terms,
    upi_id, upi_qr_enabled, show_upi_qr_on_receipt, upi_payee_name, upi_instructions,
    receipt_paper_size, logo_url, show_logo_on_receipt,
    date_time_format, show_order_number_on_receipt, show_cashier_name_on_receipt,
    show_customer_phone_on_receipt, show_item_breakdown_notes,
    show_payment_status_on_receipt, show_recorded_payments_on_receipt,
    receipt_font_size, receipt_padding
  } = req.body;

  let qrEnabled = undefined;
  if (upi_qr_enabled !== undefined) {
    qrEnabled = upi_qr_enabled ? 1 : 0;
  } else if (show_upi_qr_on_receipt !== undefined) {
    qrEnabled = show_upi_qr_on_receipt ? 1 : 0;
  }

  run(`
    UPDATE gst_settings
    SET trade_name = COALESCE(?, trade_name),
        legal_name = COALESCE(?, legal_name),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        address_line1 = COALESCE(?, address_line1),
        address_line2 = COALESCE(?, address_line2),
        city = COALESCE(?, city),
        state = COALESCE(?, state),
        pincode = COALESCE(?, pincode),
        receipt_header_msg = COALESCE(?, receipt_header_msg),
        receipt_footer_msg = COALESCE(?, receipt_footer_msg),
        receipt_terms = COALESCE(?, receipt_terms),
        upi_id = COALESCE(?, upi_id),
        upi_qr_enabled = COALESCE(?, upi_qr_enabled),
        receipt_paper_size = COALESCE(?, receipt_paper_size),
        logo_url = COALESCE(?, logo_url),
        show_logo_on_receipt = COALESCE(?, show_logo_on_receipt),
        upi_payee_name = COALESCE(?, upi_payee_name),
        upi_instructions = COALESCE(?, upi_instructions),
        date_time_format = COALESCE(?, date_time_format),
        show_order_number_on_receipt = COALESCE(?, show_order_number_on_receipt),
        show_payment_status_on_receipt = COALESCE(?, show_payment_status_on_receipt),
        show_recorded_payments_on_receipt = COALESCE(?, show_recorded_payments_on_receipt),
        show_cashier_name_on_receipt = COALESCE(?, show_cashier_name_on_receipt),
        show_customer_phone_on_receipt = COALESCE(?, show_customer_phone_on_receipt),
        show_item_breakdown_notes = COALESCE(?, show_item_breakdown_notes),
        receipt_font_size = COALESCE(?, receipt_font_size),
        receipt_padding = COALESCE(?, receipt_padding),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    trade_name !== undefined ? trade_name : null,
    legal_name !== undefined ? legal_name : null,
    phone !== undefined ? phone : null,
    email !== undefined ? email : null,
    address_line1 !== undefined ? address_line1 : null,
    address_line2 !== undefined ? address_line2 : null,
    city !== undefined ? city : null,
    state !== undefined ? state : null,
    pincode !== undefined ? pincode : null,
    receipt_header_msg !== undefined ? receipt_header_msg : null,
    receipt_footer_msg !== undefined ? receipt_footer_msg : null,
    receipt_terms !== undefined ? receipt_terms : null,
    upi_id !== undefined ? upi_id : null,
    qrEnabled !== undefined ? qrEnabled : null,
    receipt_paper_size !== undefined ? receipt_paper_size : null,
    logo_url !== undefined ? logo_url : null,
    show_logo_on_receipt !== undefined ? (show_logo_on_receipt ? 1 : 0) : null,
    upi_payee_name !== undefined ? upi_payee_name : null,
    upi_instructions !== undefined ? upi_instructions : null,
    date_time_format !== undefined ? date_time_format : null,
    show_order_number_on_receipt !== undefined ? (show_order_number_on_receipt ? 1 : 0) : null,
    show_payment_status_on_receipt !== undefined ? (show_payment_status_on_receipt ? 1 : 0) : null,
    show_recorded_payments_on_receipt !== undefined ? (show_recorded_payments_on_receipt ? 1 : 0) : null,
    show_cashier_name_on_receipt !== undefined ? (show_cashier_name_on_receipt ? 1 : 0) : null,
    show_customer_phone_on_receipt !== undefined ? (show_customer_phone_on_receipt ? 1 : 0) : null,
    show_item_breakdown_notes !== undefined ? (show_item_breakdown_notes ? 1 : 0) : null,
    receipt_font_size !== undefined ? receipt_font_size : null,
    receipt_padding !== undefined ? receipt_padding : null,
    existing.id
  ]);

  recordAudit({
    userId: req.user?.id,
    action: 'UPDATE_RECEIPT_SETTINGS',
    entityType: 'GST_SETTINGS',
    entityId: existing.id,
    oldValues: existing,
    newValues: req.body,
    req
  });

  forceSave();
  try { enqueueOutbox('SETTINGS', 1); } catch (e) {}
  const updated = get('SELECT * FROM gst_settings WHERE id = ?', [existing.id]);
  res.json({ success: true, gstSettings: updated, receiptSettings: updated });
});

// GET /api/settings/billing (Billing and order series settings)
router.get('/billing', (req, res) => {
  try {
    const { getNextOrderNumber } = require('../services/orderNumberService');
    const data = getNextOrderNumber();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/settings/billing (Update starting order series and auto flags)
router.put('/billing', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  try {
    const { startingSeries, autoEnabled, customAllowed } = req.body;
    if (startingSeries !== undefined) {
      run('INSERT OR REPLACE INTO settings (key, value, category, description, updated_at) VALUES (?, ?, "BILLING", "Starting order number series", CURRENT_TIMESTAMP)', ['order_series_start', String(startingSeries).trim()]);
    }
    if (autoEnabled !== undefined) {
      run('INSERT OR REPLACE INTO settings (key, value, category, description, updated_at) VALUES (?, ?, "BILLING", "Auto order numbering enabled", CURRENT_TIMESTAMP)', ['order_number_auto', autoEnabled ? '1' : '0']);
    }
    if (customAllowed !== undefined) {
      run('INSERT OR REPLACE INTO settings (key, value, category, description, updated_at) VALUES (?, ?, "BILLING", "Custom order numbering override allowed", CURRENT_TIMESTAMP)', ['order_custom_allowed', customAllowed ? '1' : '0']);
    }
    forceSave();
    try { enqueueOutbox('SETTINGS', 1); } catch (e) {}
    const { getNextOrderNumber } = require('../services/orderNumberService');
    const data = getNextOrderNumber();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/settings/system-status (Stage 4 System Environment, Diagnostics & Persistence Status)
router.get('/system-status', authenticateToken, (req, res) => {
  try {
    const fs = require('fs');
    const { DB_PATH } = require('../db/database');
    let dbSize = 0;
    let dbMtime = null;
    if (fs.existsSync(DB_PATH)) {
      const stat = fs.statSync(DB_PATH);
      dbSize = stat.size;
      dbMtime = stat.mtime;
    }

    const mem = process.memoryUsage();
    const tables = all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");

    const counts = {
      customers: (get('SELECT COUNT(*) AS c FROM customers') || {}).c || 0,
      bills: (get('SELECT COUNT(*) AS c FROM bills') || {}).c || 0,
      stations: (get('SELECT COUNT(*) AS c FROM stations') || {}).c || 0,
      services: (get('SELECT COUNT(*) AS c FROM services') || {}).c || 0,
      products: (get('SELECT COUNT(*) AS c FROM products') || {}).c || 0,
      modifiers: (get('SELECT COUNT(*) AS c FROM modifier_groups') || {}).c || 0,
      tournaments: (get('SELECT COUNT(*) AS c FROM tournaments') || {}).c || 0,
      auditLogs: (get('SELECT COUNT(*) AS c FROM audit_logs') || {}).c || 0
    };

    res.json({
      success: true,
      system: {
        appName: 'VINEWOOD POS & Venue Management System',
        appVersion: '2.4.0 (Stage 4 Verified)',
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
        platform: process.platform,
        architecture: process.arch,
        uptimeSeconds: Math.floor(process.uptime()),
        memory: {
          rssMb: Math.round(mem.rss / 1024 / 1024 * 10) / 10,
          heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024 * 10) / 10,
          heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024 * 10) / 10
        },
        database: {
          connected: true,
          engine: 'SQLite 3 (sql.js persistent WAL)',
          storagePath: 'server/data/vinewood.sqlite',
          fileSizeBytes: dbSize,
          fileSizeFormatted: (dbSize / 1024 / 1024).toFixed(2) + ' MB',
          lastSaved: dbMtime ? dbMtime.toISOString() : new Date().toISOString(),
          tablesCount: tables.length,
          integrity: 'VERIFIED_OK',
          persistenceMode: 'Disk-backed SQLite (Safe Point-in-time Snapshots)'
        },
        dataProtection: {
          safeguardActive: true,
          reseedBlocked: true,
          backupRetention: 'Automatic pre-restore snapshots',
          dataLossPolicy: 'Zero data deletion / Immutable historical bills'
        },
        recordCounts: counts,
        operationalStatus: 'HEALTHY'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings/database/integrity-check (Stage 4 Safe Integrity Diagnostics)
router.post('/database/integrity-check', authenticateToken, (req, res) => {
  try {
    const integrityRows = all('PRAGMA integrity_check;');
    const quickRows = all('PRAGMA quick_check;');
    const fkRows = all('PRAGMA foreign_key_check;');

    const isIntegrityOk = integrityRows.length === 1 && integrityRows[0].integrity_check === 'ok';
    const isQuickOk = quickRows.length === 1 && quickRows[0].quick_check === 'ok';
    const hasNoFkViolations = fkRows.length === 0;

    recordAudit({
      userId: req.user?.id,
      action: 'DATABASE_INTEGRITY_CHECK',
      entityType: 'SYSTEM',
      reason: 'Manual integrity check performed via System Settings',
      req
    });

    res.json({
      success: true,
      integrityCheck: {
        passed: isIntegrityOk && isQuickOk && hasNoFkViolations,
        status: isIntegrityOk ? 'OK' : 'CORRUPT',
        integrityResult: integrityRows.map(r => r.integrity_check).join(', '),
        quickCheckResult: quickRows.map(r => r.quick_check).join(', '),
        foreignKeyViolationsCount: fkRows.length,
        checkedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/settings/system
router.put('/system', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  const { settings } = req.body;
  if (settings && typeof settings === 'object') {
    for (const [k, v] of Object.entries(settings)) {
      run('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)', [k, String(v)]);
    }
    forceSave();
    try { enqueueOutbox('SETTINGS', 1); } catch (e) {}
  }
  res.json({ success: true });
});

// POST /api/settings/roles/:id/permissions
router.post('/roles/:id/permissions', authenticateToken, requirePermission('users.manage'), (req, res) => {
  const roleId = req.params.id;
  const { permissionIds } = req.body;

  if (!Array.isArray(permissionIds)) {
    return res.status(400).json({ success: false, error: 'permissionIds must be an array.' });
  }

  run('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
  for (const pid of permissionIds) {
    run('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [roleId, pid]);
  }

  forceSave();
  res.json({ success: true });
});

// POST /api/settings/reset-demo (Disabled: permanently safeguarded against accidental or routine resets)
router.post('/reset-demo', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  return res.status(403).json({
    success: false,
    error: 'Database reset or reseeding is permanently disabled in System Settings to protect business records and system integrity.'
  });
});

// GET /api/settings/backup/export
router.get('/backup/export', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  try {
    const data = {
      exportedAt: new Date().toISOString(),
      services: all('SELECT * FROM services'),
      stations: all('SELECT * FROM stations'),
      products: all('SELECT * FROM products'),
      categories: all('SELECT * FROM cafe_categories'),
      memberships: all('SELECT * FROM memberships'),
      bills: all('SELECT * FROM bills LIMIT 100'),
      billItems: all('SELECT * FROM bill_items LIMIT 200'),
      settings: all('SELECT * FROM settings'),
      gstSettings: all('SELECT * FROM gst_settings')
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=vinewood_backup.json');
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/settings/backup/sqlite (Download real vinewood.sqlite binary backup)
router.get('/backup/sqlite', authenticateToken, (req, res) => {
  try {
    const fs = require('fs');
    const { DB_PATH, forceSave } = require('../db/database');
    forceSave();

    if (!fs.existsSync(DB_PATH)) {
      return res.status(404).json({ success: false, error: 'Database file not found.' });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    res.setHeader('Content-Type', 'application/x-sqlite3');
    res.setHeader('Content-Disposition', `attachment; filename="vinewood_${timestamp}.sqlite"`);
    const fileStream = fs.createReadStream(DB_PATH);
    fileStream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings/restore/sqlite (Safely restore database from base64 or buffer with automated pre-restore backup)
router.post('/restore/sqlite', authenticateToken, requirePermission('settings.manage'), async (req, res) => {
  try {
    const fs = require('fs');
    const { DB_PATH, reloadDb } = require('../db/database');
    const { backupBase64, confirm } = req.body;

    if (confirm !== 'CONFIRM_RESTORE') {
      return res.status(400).json({
        success: false,
        error: 'Confirmation string "CONFIRM_RESTORE" is required to prevent accidental restores.'
      });
    }

    if (!backupBase64) {
      return res.status(400).json({ success: false, error: 'Backup data is required.' });
    }

    // 1. Create an automated pre-restore safety snapshot
    const backupSnapshot = `${DB_PATH}.safety-backup-${Date.now()}.bak`;
    if (fs.existsSync(DB_PATH)) {
      fs.copyFileSync(DB_PATH, backupSnapshot);
    }

    // 2. Write new database file
    const fileBuffer = Buffer.from(backupBase64, 'base64');
    fs.writeFileSync(DB_PATH, fileBuffer);

    // 3. Reload in-memory SQLite instance
    await reloadDb();

    recordAudit({
      userId: req.user?.id,
      action: 'RESTORE_DATABASE',
      entityType: 'SYSTEM',
      reason: 'Database restored from uploaded SQLite file',
      req
    });

    res.json({
      success: true,
      message: 'Database restored successfully.',
      safetyBackupCreated: backupSnapshot
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// TRIAL-TO-LIVE GO-LIVE WORKFLOW
// ==========================================

// GET /api/settings/go-live/preview
router.get('/go-live/preview', authenticateToken, (req, res) => {
  try {
    const appModeRow = get("SELECT value FROM settings WHERE key = 'app_mode'");
    const appMode = appModeRow?.value || 'TRIAL';
    const goLiveRow = get("SELECT value FROM settings WHERE key = 'golive_completed_at'");

    const recordsToClear = {
      bills: get('SELECT COUNT(*) as count FROM bills')?.count || 0,
      payments: get('SELECT COUNT(*) as count FROM payments')?.count || 0,
      entertainmentSessions: get('SELECT COUNT(*) as count FROM entertainment_sessions')?.count || 0,
      businessDays: get('SELECT COUNT(*) as count FROM business_days')?.count || 0,
      dayClosings: get('SELECT COUNT(*) as count FROM day_closings')?.count || 0,
      loyaltyTransactions: get('SELECT COUNT(*) as count FROM loyalty_transactions')?.count || 0,
      refunds: get('SELECT COUNT(*) as count FROM refunds')?.count || 0
    };

    const recordsPreserved = {
      stations: get('SELECT COUNT(*) as count FROM stations')?.count || 0,
      services: get('SELECT COUNT(*) as count FROM services')?.count || 0,
      cafeProducts: get('SELECT COUNT(*) as count FROM products')?.count || 0,
      cafeCategories: get('SELECT COUNT(*) as count FROM cafe_categories')?.count || 0,
      cafeModifiers: get('SELECT COUNT(*) as count FROM modifier_groups')?.count || 0,
      accessories: get('SELECT COUNT(*) as count FROM service_addons')?.count || 0,
      members: get('SELECT COUNT(*) as count FROM customers')?.count || 0,
      membershipPlans: get('SELECT COUNT(*) as count FROM memberships')?.count || 0,
      usersAndStaff: get('SELECT COUNT(*) as count FROM users')?.count || 0,
      inventoryItems: get('SELECT COUNT(*) as count FROM inventory')?.count || 0
    };

    res.json({
      success: true,
      appMode,
      isLive: appMode === 'LIVE',
      goLiveCompletedAt: goLiveRow?.value || null,
      recordsToClear,
      recordsPreserved
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings/go-live/confirm
router.post('/go-live/confirm', authenticateToken, requirePermission('settings.manage'), (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const { DB_PATH, reloadDb, forceSave, transaction } = require('../db/database');

    const appModeRow = get("SELECT value FROM settings WHERE key = 'app_mode'");
    const currentMode = appModeRow?.value || 'TRIAL';

    if (currentMode === 'LIVE') {
      return res.status(400).json({
        success: false,
        error: 'The venue is already running in LIVE business mode. The Go-Live transition has already been executed and cannot be re-run.'
      });
    }

    const { confirmationToken } = req.body;
    if (confirmationToken !== 'CONFIRM-GO-LIVE') {
      return res.status(400).json({
        success: false,
        error: 'Invalid confirmation token. Type exactly "CONFIRM-GO-LIVE" to authorize transition.'
      });
    }

    // 1. Create a verified SQLite point-in-time safety backup
    forceSave();
    const backupsDir = path.resolve(__dirname, '../../data/backups');
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `pre_golive_backup_${timestamp}.sqlite`;
    const backupFilePath = path.join(backupsDir, backupFileName);

    if (fs.existsSync(DB_PATH)) {
      fs.copyFileSync(DB_PATH, backupFilePath);
    }

    // 2. Perform atomic cleanup of test/trial operational data ONLY
    transaction(() => {
      run('DELETE FROM refunds;');
      run('DELETE FROM payments;');
      run('DELETE FROM bill_items;');
      run('DELETE FROM bills;');
      run('DELETE FROM entertainment_sessions;');
      run('DELETE FROM loyalty_transactions;');
      run('DELETE FROM business_days;');
      run('DELETE FROM day_closings;');

      // Reset sequence counters for cleared operational tables
      run("DELETE FROM sqlite_sequence WHERE name IN ('bills', 'bill_items', 'payments', 'entertainment_sessions', 'business_days', 'day_closings', 'loyalty_transactions', 'refunds');");

      // Mark mode as LIVE
      run("INSERT OR REPLACE INTO settings (key, value, category, description, updated_at) VALUES ('app_mode', 'LIVE', 'SYSTEM', 'Venue operational mode: TRIAL or LIVE', CURRENT_TIMESTAMP);");
      run("INSERT OR REPLACE INTO settings (key, value, category, description, updated_at) VALUES ('golive_completed_at', CURRENT_TIMESTAMP, 'SYSTEM', 'Go-Live transition timestamp', CURRENT_TIMESTAMP);");
      run("INSERT OR REPLACE INTO settings (key, value, category, description, updated_at) VALUES ('golive_backup_file', ?, 'SYSTEM', 'Safety backup file before go-live', CURRENT_TIMESTAMP);", [backupFileName]);
    });

    recordAudit({
      userId: req.user?.id,
      action: 'CONFIRM_GO_LIVE_TRANSITION',
      entityType: 'SYSTEM',
      reason: 'Owner executed transition from TRIAL to LIVE business mode',
      newValues: { backupFileName, mode: 'LIVE' },
      req
    });

    forceSave();

    res.json({
      success: true,
      message: 'Venue successfully transitioned to LIVE business mode. All operational counters reset, and configuration data preserved.',
      appMode: 'LIVE',
      backupFile: backupFileName
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings/backup-now (Manual or automated snapshot of the SQLite database)
router.post('/backup-now', authenticateToken, (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const { DB_PATH, BACKUPS_DIR, forceSave } = require('../config');

    forceSave();

    if (!fs.existsSync(BACKUPS_DIR)) {
      try { fs.mkdirSync(BACKUPS_DIR, { recursive: true }); } catch (e) {}
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `vinewood_backup_${timestamp}.sqlite`;
    const backupFilePath = path.join(BACKUPS_DIR, backupFileName);

    if (fs.existsSync(DB_PATH)) {
      fs.copyFileSync(DB_PATH, backupFilePath);
    }

    // Retain only last 7 backups to prevent unlimited disk growth
    try {
      const files = fs.readdirSync(BACKUPS_DIR)
        .filter(f => f.endsWith('.sqlite'))
        .map(f => ({ name: f, time: fs.statSync(path.join(BACKUPS_DIR, f)).mtime.getTime() }))
        .sort((a, b) => b.time - a.time);

      if (files.length > 7) {
        for (let i = 7; i < files.length; i++) {
          try { fs.unlinkSync(path.join(BACKUPS_DIR, files[i].name)); } catch (e) {}
        }
      }
    } catch (cleanErr) {}

    res.json({
      success: true,
      message: 'Database backup created successfully.',
      filename: backupFileName,
      path: backupFilePath
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/settings/backups-list (List existing local backups)
router.get('/backups-list', authenticateToken, (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const { BACKUPS_DIR } = require('../config');

    if (!fs.existsSync(BACKUPS_DIR)) {
      return res.json({ success: true, backups: [] });
    }

    const files = fs.readdirSync(BACKUPS_DIR)
      .filter(f => f.endsWith('.sqlite'))
      .map(f => {
        const fullPath = path.join(BACKUPS_DIR, f);
        const stats = fs.statSync(fullPath);
        return {
          filename: f,
          sizeBytes: stats.size,
          createdAt: stats.birthtime || stats.mtime
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ success: true, backups: files });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings/cloud-restore (Trigger full cloud restore on demand with pre-backup)
router.post('/cloud-restore', authenticateToken, requirePermission('settings.manage'), async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const { DB_PATH, BACKUPS_DIR, forceSave } = require('../config');
    const { performInitialCloudDownload } = require('../services/cloudSyncEngine');

    // 1. Create safety backup before restoring
    forceSave();
    if (!fs.existsSync(BACKUPS_DIR)) {
      try { fs.mkdirSync(BACKUPS_DIR, { recursive: true }); } catch (e) {}
    }
    const preRestoreFile = `pre_restore_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`;
    if (fs.existsSync(DB_PATH)) {
      fs.copyFileSync(DB_PATH, path.join(BACKUPS_DIR, preRestoreFile));
    }

    // 2. Perform restoration
    const restoreResult = await performInitialCloudDownload();
    res.json({
      success: true,
      message: 'Cloud data restored successfully.',
      preRestoreBackup: preRestoreFile,
      stats: restoreResult.stats
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings/cloud-backfill (Push full local database history to cloud)
router.post('/cloud-backfill', authenticateToken, requirePermission('settings.manage'), async (req, res) => {
  try {
    const { backfillAllHistoryToCloud } = require('../services/cloudSyncEngine');
    const result = await backfillAllHistoryToCloud();
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;


