const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { calculateSessionPrice } = require('../services/pricingEngine');
const { enqueueOutbox } = require('../services/cloudSyncEngine');

// GET /api/services (List all services with stations and addons)
router.get('/', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const whereClause = includeArchived ? '' : 'WHERE s.is_archived = 0';

  const services = all(`
    SELECT s.* FROM services s
    ${whereClause}
    ORDER BY s.display_order ASC, s.id ASC
  `);

  const stations = all(`
    SELECT st.*, s.short_name as service_name, s.name as service_full_name
    FROM stations st
    JOIN services s ON st.service_id = s.id
    ${includeArchived ? '' : 'WHERE st.is_archived = 0'}
    ORDER BY st.display_order ASC, st.id ASC
  `);

  const addons = all(`
    SELECT sa.* FROM service_addons sa
    ${includeArchived ? '' : 'WHERE sa.is_archived = 0'}
    ORDER BY sa.id ASC
  `);

  const pricingRules = all('SELECT * FROM service_pricing_rules WHERE is_active = 1');

  // Group stations and addons under services
  const mapped = services.map(svc => ({
    ...svc,
    stations: stations.filter(st => st.service_id === svc.id),
    addons: addons.filter(ad => ad.service_id === svc.id || ad.service_id === null),
    pricingRules: pricingRules.filter(pr => pr.service_id === svc.id)
  }));

  res.json({ success: true, services: mapped, allStations: stations });
});

// GET /api/services/:id
router.get('/:id(\\d+)', (req, res) => {
  const service = get('SELECT * FROM services WHERE id = ?', [req.params.id]);
  if (!service) return res.status(404).json({ success: false, error: 'Service not found.' });
  res.json({ success: true, service });
});

// POST /api/services/pricing/simulate (Simulate session price evaluation with rules and minimum charge)
router.post('/pricing/simulate', (req, res) => {
  try {
    const {
      serviceId,
      stationId = null,
      durationMinutes = 60,
      pauseMinutes = 0,
      customerId = null,
      useMembershipBenefit = false
    } = req.body;

    if (!serviceId) {
      return res.status(400).json({ success: false, error: 'Service ID is required.' });
    }

    const evaluation = calculateSessionPrice({
      serviceId: Number(serviceId),
      stationId: stationId ? Number(stationId) : null,
      durationMinutes: Number(durationMinutes),
      pauseTotalSeconds: Number(pauseMinutes) * 60,
      customerId: customerId ? Number(customerId) : null,
      useMembershipBenefit: Boolean(useMembershipBenefit)
    });

    res.json({ success: true, evaluation });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/services (Add brand-new entertainment service)
router.post('/', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const {
    name,
    short_name,
    category = 'GAMING',
    description = '',
    icon = 'Gamepad2',
    color = '#D9232E',
    billing_model = 'HOURLY',
    pricing_mode = 'PROPORTIONAL',
    base_price = 150,
    base_duration_mins = 60,
    billing_increment_mins = 15,
    min_charge = 0,
    min_charge_enabled = 0,
    min_duration_mins = 15,
    max_duration_mins = 480,
    grace_period_mins = 3,
    rounding_method = 'ROUND_UP',
    overtime_rate = null,
    gst_rate = 18.0,
    display_order = 0,
    membership_discount_eligible = 1,
    membership_freetime_eligible = 1,
    loyalty_points_eligible = 1,
    happy_hour_eligible = 1,
    special_pricing_eligible = 1,
    additional_block_duration_mins = null,
    additional_block_price = null,
    stations = []
  } = req.body;

  if (!name || !short_name) {
    return res.status(400).json({ success: false, error: 'Service name and short name are required.' });
  }

  const isMinEnabled = Boolean(min_charge_enabled);
  const minChargeNum = Number(min_charge);
  if (isMinEnabled && (isNaN(minChargeNum) || minChargeNum < 0)) {
    return res.status(400).json({ success: false, error: 'Minimum charge amount must be a valid number >= 0.' });
  }

  const cleanPricingMode = pricing_mode || (billing_model === 'FIXED_SESSION' ? 'FIXED_BLOCK' : 'PROPORTIONAL');
  const cleanBillingModel = cleanPricingMode === 'FIXED_BLOCK' ? 'FIXED_SESSION' : (billing_model || 'HOURLY');

  const result = transaction(() => {
    const sRes = run(`
      INSERT INTO services (
        name, short_name, category, description, icon, color, billing_model, pricing_mode,
        base_price, base_duration_mins, additional_block_duration_mins, additional_block_price,
        billing_increment_mins, min_charge, min_charge_enabled,
        min_duration_mins, max_duration_mins, grace_period_mins, rounding_method,
        overtime_rate, gst_rate, display_order, membership_discount_eligible,
        membership_freetime_eligible, loyalty_points_eligible, happy_hour_eligible,
        special_pricing_eligible, is_active, is_archived
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `, [
      name, short_name, category, description, icon, color, cleanBillingModel, cleanPricingMode,
      Number(base_price), Number(base_duration_mins),
      additional_block_duration_mins ? Number(additional_block_duration_mins) : null,
      additional_block_price !== null && additional_block_price !== undefined && additional_block_price !== '' ? Number(additional_block_price) : null,
      Number(billing_increment_mins),
      Number(min_charge || 0), isMinEnabled ? 1 : 0, Number(min_duration_mins), Number(max_duration_mins),
      Number(grace_period_mins), rounding_method, overtime_rate ? Number(overtime_rate) : null,
      Number(gst_rate), Number(display_order), membership_discount_eligible ? 1 : 0,
      membership_freetime_eligible ? 1 : 0, loyalty_points_eligible ? 1 : 0,
      happy_hour_eligible ? 1 : 0, special_pricing_eligible ? 1 : 0
    ]);

    const serviceId = sRes.lastInsertRowid;

    // Create provided stations if any
    if (Array.isArray(stations) && stations.length > 0) {
      stations.forEach((st, idx) => {
        run(`
          INSERT INTO stations (service_id, name, code, location_area, status, display_order, is_active, is_archived)
          VALUES (?, ?, ?, ?, 'AVAILABLE', ?, 1, 0)
        `, [
          serviceId,
          st.name || `${short_name} #${idx + 1}`,
          st.code || `${short_name.toUpperCase().slice(0, 3)}-0${idx + 1}`,
          st.location_area || null,
          idx + 1
        ]);
      });
    }

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name,
      action: 'CREATE_SERVICE',
      entityType: 'SERVICE',
      entityId: serviceId,
      newValues: { name, short_name, base_price },
      req
    });

    forceSave();
    return serviceId;
  });

  try { enqueueOutbox('SERVICE', result); } catch (e) {}
  res.json({ success: true, serviceId: result });
});

// PUT /api/services/:id (Update service configuration)
router.put('/:id(\\d+)', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const serviceId = req.params.id;
  const existing = get('SELECT * FROM services WHERE id = ?', [serviceId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Service not found.' });

  const {
    name, short_name, category, description, icon, color, billing_model, pricing_mode,
    base_price, base_duration_mins, billing_increment_mins, min_charge, min_charge_enabled,
    min_duration_mins, max_duration_mins, grace_period_mins, rounding_method,
    overtime_rate, gst_rate, display_order, membership_discount_eligible,
    membership_freetime_eligible, loyalty_points_eligible, happy_hour_eligible,
    special_pricing_eligible, is_active,
    additional_block_duration_mins, additional_block_price
  } = req.body;

  if (min_charge_enabled !== undefined && Boolean(min_charge_enabled)) {
    if (min_charge !== undefined && (isNaN(Number(min_charge)) || Number(min_charge) < 0)) {
      return res.status(400).json({ success: false, error: 'Minimum charge amount must be a valid number >= 0.' });
    }
  }

  const cleanPricingMode = pricing_mode !== undefined ? pricing_mode : existing.pricing_mode;
  let cleanBillingModel = billing_model !== undefined ? billing_model : existing.billing_model;
  if (cleanPricingMode === 'FIXED_BLOCK') {
    cleanBillingModel = 'FIXED_SESSION';
  }

  run(`
    UPDATE services
    SET name = COALESCE(?, name),
        short_name = COALESCE(?, short_name),
        category = COALESCE(?, category),
        description = COALESCE(?, description),
        icon = COALESCE(?, icon),
        color = COALESCE(?, color),
        billing_model = COALESCE(?, billing_model),
        pricing_mode = COALESCE(?, pricing_mode),
        base_price = COALESCE(?, base_price),
        base_duration_mins = COALESCE(?, base_duration_mins),
        additional_block_duration_mins = ?,
        additional_block_price = ?,
        billing_increment_mins = COALESCE(?, billing_increment_mins),
        min_charge = COALESCE(?, min_charge),
        min_charge_enabled = COALESCE(?, min_charge_enabled),
        min_duration_mins = COALESCE(?, min_duration_mins),
        max_duration_mins = COALESCE(?, max_duration_mins),
        grace_period_mins = COALESCE(?, grace_period_mins),
        rounding_method = COALESCE(?, rounding_method),
        overtime_rate = COALESCE(?, overtime_rate),
        gst_rate = COALESCE(?, gst_rate),
        display_order = COALESCE(?, display_order),
        membership_discount_eligible = COALESCE(?, membership_discount_eligible),
        membership_freetime_eligible = COALESCE(?, membership_freetime_eligible),
        loyalty_points_eligible = COALESCE(?, loyalty_points_eligible),
        happy_hour_eligible = COALESCE(?, happy_hour_eligible),
        special_pricing_eligible = COALESCE(?, special_pricing_eligible),
        is_active = COALESCE(?, is_active),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    name, short_name, category, description, icon, color, cleanBillingModel, cleanPricingMode,
    base_price !== undefined ? Number(base_price) : null,
    base_duration_mins !== undefined ? Number(base_duration_mins) : null,
    additional_block_duration_mins !== undefined ? (additional_block_duration_mins ? Number(additional_block_duration_mins) : null) : existing.additional_block_duration_mins,
    additional_block_price !== undefined ? (additional_block_price !== null && additional_block_price !== '' ? Number(additional_block_price) : null) : existing.additional_block_price,
    billing_increment_mins !== undefined ? Number(billing_increment_mins) : null,
    min_charge !== undefined ? Number(min_charge) : null,
    min_charge_enabled !== undefined ? (min_charge_enabled ? 1 : 0) : null,
    min_duration_mins !== undefined ? Number(min_duration_mins) : null,
    max_duration_mins !== undefined ? Number(max_duration_mins) : null,
    grace_period_mins !== undefined ? Number(grace_period_mins) : null,
    rounding_method, overtime_rate !== undefined ? (overtime_rate ? Number(overtime_rate) : null) : null,
    gst_rate !== undefined ? Number(gst_rate) : null,
    display_order !== undefined ? Number(display_order) : null,
    membership_discount_eligible !== undefined ? (membership_discount_eligible ? 1 : 0) : null,
    membership_freetime_eligible !== undefined ? (membership_freetime_eligible ? 1 : 0) : null,
    loyalty_points_eligible !== undefined ? (loyalty_points_eligible ? 1 : 0) : null,
    happy_hour_eligible !== undefined ? (happy_hour_eligible ? 1 : 0) : null,
    special_pricing_eligible !== undefined ? (special_pricing_eligible ? 1 : 0) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    serviceId
  ]);

  recordAudit({
    userId: req.user?.id,
    userName: req.user?.name,
    action: 'UPDATE_SERVICE',
    entityType: 'SERVICE',
    entityId: serviceId,
    oldValues: existing,
    newValues: req.body,
    req
  });

  forceSave();
  try { enqueueOutbox('SERVICE', serviceId); } catch (e) {}
  res.json({ success: true });
});

// POST /api/services/:id/duplicate (Duplicate an existing service)
router.post('/:id(\\d+)/duplicate', authenticateToken, requirePermission('services.manage'), (req, res) => {
  try {
    const serviceId = req.params.id;
    const orig = get('SELECT * FROM services WHERE id = ?', [serviceId]);
    if (!orig) return res.status(404).json({ success: false, error: 'Service not found.' });

    const newName = `${orig.name} (Copy)`;
    const newShortName = `${orig.short_name} Copy`;

    const result = transaction(() => {
      const sRes = run(`
        INSERT INTO services (
          name, short_name, category, description, icon, color, billing_model, pricing_mode,
          base_price, base_duration_mins, billing_increment_mins, min_charge, min_charge_enabled,
          min_duration_mins, max_duration_mins, grace_period_mins, rounding_method,
          overtime_rate, gst_rate, display_order, membership_discount_eligible,
          membership_freetime_eligible, loyalty_points_eligible, happy_hour_eligible,
          special_pricing_eligible, is_active, is_archived
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
      `, [
        newName, newShortName, orig.category, orig.description, orig.icon, orig.color,
        orig.billing_model, orig.pricing_mode || 'PROPORTIONAL', orig.base_price, orig.base_duration_mins, orig.billing_increment_mins,
        orig.min_charge, orig.min_charge_enabled ? 1 : 0, orig.min_duration_mins, orig.max_duration_mins, orig.grace_period_mins,
        orig.rounding_method, orig.overtime_rate, orig.gst_rate, orig.display_order + 1,
        orig.membership_discount_eligible, orig.membership_freetime_eligible, orig.loyalty_points_eligible,
        orig.happy_hour_eligible, orig.special_pricing_eligible
      ]);

      const newServiceId = sRes.lastInsertRowid;

      // Duplicate stations
      const origStations = all('SELECT * FROM stations WHERE service_id = ? AND is_archived = 0', [serviceId]);
      origStations.forEach((st, idx) => {
        run(`
          INSERT INTO stations (service_id, name, code, location_area, status, display_order, is_active, is_archived)
          VALUES (?, ?, ?, ?, 'AVAILABLE', ?, 1, 0)
        `, [
          newServiceId,
          `${st.name} (Copy)`,
          `${st.code}-CPY${idx + 1}`,
          st.location_area,
          st.display_order
        ]);
      });

      recordAudit({
        userId: req.user?.id,
        action: 'DUPLICATE_SERVICE',
        entityType: 'SERVICE',
        entityId: newServiceId,
        newValues: { fromServiceId: serviceId, name: newName },
        req
      });

      forceSave();
      return newServiceId;
    });

    try { enqueueOutbox('SERVICE', result); } catch (e) {}
    res.json({ success: true, serviceId: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/services/:id/archive (Soft-delete / archive)
router.post('/:id(\\d+)/archive', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const serviceId = req.params.id;
  run('UPDATE services SET is_archived = 1, is_active = 0 WHERE id = ?', [serviceId]);
  recordAudit({
    userId: req.user?.id,
    action: 'ARCHIVE_SERVICE',
    entityType: 'SERVICE',
    entityId: serviceId,
    req
  });
  forceSave();
  try { enqueueOutbox('SERVICE', serviceId); } catch (e) {}
  res.json({ success: true });
});

// POST /api/services/:id/restore
router.post('/:id(\\d+)/restore', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const serviceId = req.params.id;
  run('UPDATE services SET is_archived = 0, is_active = 1 WHERE id = ?', [serviceId]);
  recordAudit({
    userId: req.user?.id,
    action: 'RESTORE_SERVICE',
    entityType: 'SERVICE',
    entityId: serviceId,
    req
  });
  forceSave();
  try { enqueueOutbox('SERVICE', serviceId); } catch (e) {}
  res.json({ success: true });
});

// DELETE /api/services/:id (Safe delete if unused, otherwise archive)
router.delete('/:id(\\d+)', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const serviceId = req.params.id;
  const sessionsCount = all('SELECT count(*) as count FROM entertainment_sessions WHERE service_id = ?', [serviceId])[0].count;
  const billItemsCount = all("SELECT count(*) as count FROM bill_items WHERE item_type = 'ENTERTAINMENT' AND reference_id = ?", [serviceId])[0].count;

  if (sessionsCount > 0 || billItemsCount > 0) {
    // Preserve historical data: soft delete instead
    run('UPDATE services SET is_archived = 1, is_active = 0 WHERE id = ?', [serviceId]);
    return res.json({ success: true, archived: true, message: 'Service archived to protect historical invoices.' });
  }

  // Safe hard delete
  transaction(() => {
    run('DELETE FROM stations WHERE service_id = ?', [serviceId]);
    run('DELETE FROM service_addons WHERE service_id = ?', [serviceId]);
    run('DELETE FROM services WHERE id = ?', [serviceId]);
    forceSave();
  });

  res.json({ success: true, deleted: true });
});

// ==========================================
// STATIONS & RESOURCES MANAGEMENT
// ==========================================

// GET /api/services/stations (List all stations)
router.get('/stations', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const where = includeArchived ? '' : 'WHERE st.is_archived = 0';

  const stations = all(`
    SELECT st.*, s.name as service_full_name, s.short_name as service_name, s.color as service_color
    FROM stations st
    JOIN services s ON st.service_id = s.id
    ${where}
    ORDER BY s.display_order ASC, st.display_order ASC, st.id ASC
  `);

  res.json({ success: true, stations });
});

// POST /api/services/stations (Add new station)
router.post('/stations', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const { service_id, name, code, location_area = '', display_order = 0, accessories_enabled = 1 } = req.body;
  if (!service_id || !name || !code) {
    return res.status(400).json({ success: false, error: 'Service, station name, and station code are required.' });
  }

  // Check unique code
  const existingCode = get('SELECT id FROM stations WHERE code = ? AND is_archived = 0', [code.trim()]);
  if (existingCode) {
    return res.status(400).json({ success: false, error: `Station code "${code}" already exists. Use a unique code.` });
  }

  const accEnabled = accessories_enabled !== undefined ? (accessories_enabled ? 1 : 0) : 1;
  const result = run(`
    INSERT INTO stations (service_id, name, code, location_area, status, display_order, is_active, is_archived, accessories_enabled)
    VALUES (?, ?, ?, ?, 'AVAILABLE', ?, 1, 0, ?)
  `, [service_id, name.trim(), code.trim().toUpperCase(), location_area.trim(), Number(display_order), accEnabled]);

  recordAudit({
    userId: req.user?.id,
    action: 'CREATE_STATION',
    entityType: 'STATION',
    entityId: result.lastInsertRowid,
    newValues: req.body,
    req
  });

  forceSave();
  try { enqueueOutbox('STATION', result.lastInsertRowid); } catch (e) {}
  res.json({ success: true, stationId: result.lastInsertRowid });
});

// PUT /api/services/stations/:id (Update station)
router.put('/stations/:id', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const stationId = req.params.id;
  const existing = get('SELECT * FROM stations WHERE id = ?', [stationId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Station not found.' });

  const { service_id, name, code, location_area, status, display_order, is_active, accessories_enabled } = req.body;

  let cleanStatus = status;
  if (status === 'DISABLED') cleanStatus = 'OUT_OF_SERVICE';

  if (code && code.trim().toUpperCase() !== existing.code) {
    const checkOther = get('SELECT id FROM stations WHERE code = ? AND id != ? AND is_archived = 0', [code.trim().toUpperCase(), stationId]);
    if (checkOther) {
      return res.status(400).json({ success: false, error: `Station code "${code}" is already in use.` });
    }
  }

  run(`
    UPDATE stations
    SET service_id = COALESCE(?, service_id),
        name = COALESCE(?, name),
        code = COALESCE(?, code),
        location_area = COALESCE(?, location_area),
        status = COALESCE(?, status),
        display_order = COALESCE(?, display_order),
        is_active = COALESCE(?, is_active),
        accessories_enabled = COALESCE(?, accessories_enabled),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    service_id ? Number(service_id) : null,
    name ? name.trim() : null,
    code ? code.trim().toUpperCase() : null,
    location_area !== undefined ? location_area : null,
    cleanStatus || null,
    display_order !== undefined ? Number(display_order) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    accessories_enabled !== undefined ? (accessories_enabled ? 1 : 0) : null,
    stationId
  ]);

  recordAudit({
    userId: req.user?.id,
    action: 'UPDATE_STATION',
    entityType: 'STATION',
    entityId: stationId,
    oldValues: existing,
    newValues: req.body,
    req
  });

  forceSave();
  try { enqueueOutbox('STATION', stationId); } catch (e) {}
  res.json({ success: true });
});

// POST /api/services/stations/:id/duplicate (Duplicate station)
router.post('/stations/:id/duplicate', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const stationId = req.params.id;
  const orig = get('SELECT * FROM stations WHERE id = ?', [stationId]);
  if (!orig) return res.status(404).json({ success: false, error: 'Station not found.' });

  // Generate unique code
  let newCode = `${orig.code}-COPY`;
  let counter = 1;
  while (get('SELECT id FROM stations WHERE code = ?', [newCode])) {
    counter++;
    newCode = `${orig.code}-${counter}`;
  }

  const result = run(`
    INSERT INTO stations (service_id, name, code, location_area, status, display_order, is_active, is_archived, accessories_enabled)
    VALUES (?, ?, ?, ?, 'AVAILABLE', ?, 1, 0, ?)
  `, [
    orig.service_id,
    `${orig.name} (Copy)`,
    newCode,
    orig.location_area,
    orig.display_order + 1,
    orig.accessories_enabled !== undefined ? orig.accessories_enabled : 1
  ]);

  recordAudit({
    userId: req.user?.id,
    action: 'DUPLICATE_STATION',
    entityType: 'STATION',
    entityId: result.lastInsertRowid,
    newValues: { fromStationId: stationId, newCode },
    req
  });

  forceSave();
  const created = get('SELECT * FROM stations WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, stationId: result.lastInsertRowid, code: newCode, station: created });
});

// PUT /api/services/stations/:id/status (Set status: AVAILABLE, MAINTENANCE, DISABLED)
router.put('/stations/:id/status', authenticateToken, (req, res) => {
  const stationId = req.params.id;
  const { status, reason = '' } = req.body;

  const validStatuses = ['AVAILABLE', 'MAINTENANCE', 'DISABLED'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, error: `Invalid status. Must be one of ${validStatuses.join(', ')}` });
  }

  const station = get('SELECT * FROM stations WHERE id = ?', [stationId]);
  if (!station) return res.status(404).json({ success: false, error: 'Station not found.' });

  if ((station.status === 'RUNNING' || station.status === 'PAUSED') && status !== 'AVAILABLE') {
    return res.status(400).json({ success: false, error: 'Cannot alter status of an active running station. Stop the session first.' });
  }

  run(`
    UPDATE stations
    SET status = ?, maintenance_status = ?, maintenance_notes = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [status, status === 'MAINTENANCE' ? 'UNDER_REPAIR' : null, reason || null, stationId]);

  recordAudit({
    userId: req.user?.id,
    action: `SET_STATION_STATUS_${status}`,
    entityType: 'STATION',
    entityId: stationId,
    reason,
    req
  });

  forceSave();
  res.json({ success: true, status });
});

// POST /api/services/stations/:id/archive (Soft-delete station)
router.post('/stations/:id/archive', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const stationId = req.params.id;
  const station = get('SELECT * FROM stations WHERE id = ?', [stationId]);
  if (!station) return res.status(404).json({ success: false, error: 'Station not found.' });

  if (station.status === 'RUNNING' || station.status === 'PAUSED') {
    return res.status(400).json({ success: false, error: 'Cannot archive a station with an active session.' });
  }

  run('UPDATE stations SET is_archived = 1, is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [stationId]);
  recordAudit({
    userId: req.user?.id,
    action: 'ARCHIVE_STATION',
    entityType: 'STATION',
    entityId: stationId,
    req
  });
  forceSave();
  try { enqueueOutbox('STATION', stationId); } catch (e) {}
  res.json({ success: true });
});

// POST /api/services/stations/:id/restore
router.post('/stations/:id/restore', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const stationId = req.params.id;
  run('UPDATE stations SET is_archived = 0, is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [stationId]);
  recordAudit({
    userId: req.user?.id,
    action: 'RESTORE_STATION',
    entityType: 'STATION',
    entityId: stationId,
    req
  });
  forceSave();
  try { enqueueOutbox('STATION', stationId); } catch (e) {}
  res.json({ success: true });
});

// PUT /api/services/stations/:id/maintenance (Toggle maintenance mode)
router.put('/stations/:id/maintenance', authenticateToken, (req, res) => {
  const stationId = req.params.id;
  const { inMaintenance, reason = 'Hardware check' } = req.body;

  const station = get('SELECT * FROM stations WHERE id = ?', [stationId]);
  if (!station) return res.status(404).json({ success: false, error: 'Station not found.' });

  if (station.status === 'RUNNING' || station.status === 'PAUSED') {
    return res.status(400).json({ success: false, error: 'Cannot put an active station into maintenance. Stop the session first.' });
  }

  const newStatus = inMaintenance ? 'MAINTENANCE' : 'AVAILABLE';
  run(`
    UPDATE stations
    SET status = ?, maintenance_status = ?, maintenance_notes = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [newStatus, inMaintenance ? 'UNDER_REPAIR' : null, inMaintenance ? reason : null, stationId]);

  recordAudit({
    userId: req.user?.id,
    action: inMaintenance ? 'ENTER_MAINTENANCE' : 'EXIT_MAINTENANCE',
    entityType: 'STATION',
    entityId: stationId,
    reason,
    req
  });

  forceSave();
  res.json({ success: true, status: newStatus });
});

// ==========================================
// ACCESSORIES & SERVICE ADDONS MANAGEMENT
// ==========================================

// GET /api/services/addons
router.get('/addons', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const serviceId = req.query.service_id || req.query.serviceId;

  let sql = 'SELECT sa.*, s.name as service_name, s.short_name as service_short_name FROM service_addons sa LEFT JOIN services s ON sa.service_id = s.id';
  const conditions = [];
  const params = [];

  if (!includeArchived) {
    conditions.push('sa.is_archived = 0');
  }

  if (serviceId) {
    conditions.push('(sa.service_id = ? OR sa.service_id IS NULL)');
    params.push(Number(serviceId));
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }

  sql += ' ORDER BY sa.name ASC';
  const addons = all(sql, params);
  res.json({ success: true, addons });
});

// POST /api/services/addons
router.post('/addons', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const {
    name,
    price,
    service_id = null,
    description = '',
    pricing_type = 'PER_SESSION',
    default_qty = 1,
    max_qty = 10,
    tax_rate = 18.0
  } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: 'Accessory name is required.' });
  }

  const numPrice = Number(price);
  if (isNaN(numPrice) || numPrice < 0) {
    return res.status(400).json({ success: false, error: 'Valid price (₹ >= 0) is required.' });
  }

  const result = run(`
    INSERT INTO service_addons (
      service_id, name, description, price, tax_rate, pricing_type,
      default_qty, max_qty, is_active, is_archived
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
  `, [
    service_id ? Number(service_id) : null,
    name.trim(),
    description ? description.trim() : null,
    numPrice,
    Number(tax_rate) || 18.0,
    pricing_type || 'PER_SESSION',
    Number(default_qty) || 1,
    Number(max_qty) || 10
  ]);

  const addonId = result.lastInsertRowid;
  const created = get('SELECT * FROM service_addons WHERE id = ?', [addonId]);

  recordAudit({
    userId: req.user?.id,
    action: 'CREATE_ACCESSORY',
    entityType: 'SERVICE_ADDON',
    entityId: addonId,
    newValues: req.body,
    req
  });

  forceSave();
  res.json({ success: true, addon: created });
});

// PUT /api/services/addons/:id
router.put('/addons/:id', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const addonId = req.params.id;
  const existing = get('SELECT * FROM service_addons WHERE id = ?', [addonId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Accessory not found.' });

  const {
    name,
    price,
    service_id,
    description,
    pricing_type,
    default_qty,
    max_qty,
    is_active
  } = req.body;

  const numPrice = price !== undefined ? Number(price) : existing.price;
  if (isNaN(numPrice) || numPrice < 0) {
    return res.status(400).json({ success: false, error: 'Valid price (₹ >= 0) is required.' });
  }

  run(`
    UPDATE service_addons
    SET name = COALESCE(?, name),
        price = ?,
        service_id = ?,
        description = COALESCE(?, description),
        pricing_type = COALESCE(?, pricing_type),
        default_qty = COALESCE(?, default_qty),
        max_qty = COALESCE(?, max_qty),
        is_active = COALESCE(?, is_active)
    WHERE id = ?
  `, [
    name ? name.trim() : null,
    numPrice,
    service_id !== undefined ? (service_id ? Number(service_id) : null) : existing.service_id,
    description !== undefined ? description.trim() : null,
    pricing_type || null,
    default_qty !== undefined ? Number(default_qty) : null,
    max_qty !== undefined ? Number(max_qty) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    addonId
  ]);

  const updated = get('SELECT * FROM service_addons WHERE id = ?', [addonId]);

  recordAudit({
    userId: req.user?.id,
    action: 'UPDATE_ACCESSORY',
    entityType: 'SERVICE_ADDON',
    entityId: addonId,
    oldValues: existing,
    newValues: req.body,
    req
  });

  forceSave();
  res.json({ success: true, addon: updated });
});

// POST /api/services/addons/:id/archive
router.post('/addons/:id/archive', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const addonId = req.params.id;
  run('UPDATE service_addons SET is_archived = 1, is_active = 0 WHERE id = ?', [addonId]);
  forceSave();
  try { enqueueOutbox('STATION', stationId); } catch (e) {}
  res.json({ success: true });
});

// POST /api/services/addons/:id/restore
router.post('/addons/:id/restore', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const addonId = req.params.id;
  run('UPDATE service_addons SET is_archived = 0, is_active = 1 WHERE id = ?', [addonId]);
  forceSave();
  try { enqueueOutbox('STATION', stationId); } catch (e) {}
  res.json({ success: true });
});

// DELETE /api/services/addons/:id
router.delete('/addons/:id', authenticateToken, requirePermission('services.manage'), (req, res) => {
  const addonId = req.params.id;
  const inBills = all("SELECT count(*) as c FROM bill_items WHERE item_type = 'ADDON' AND reference_id = ?", [addonId])[0].c;
  if (inBills > 0) {
    run('UPDATE service_addons SET is_archived = 1, is_active = 0 WHERE id = ?', [addonId]);
    forceSave();
    return res.json({ success: true, archived: true, message: 'Accessory is referenced in past bills and was safely archived.' });
  }
  run('DELETE FROM service_addons WHERE id = ?', [addonId]);
  forceSave();
  res.json({ success: true, deleted: true });
});

module.exports = router;

