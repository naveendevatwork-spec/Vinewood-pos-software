const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { computeCustomerSpendingBreakdown } = require('../services/billingService');
const { enqueueOutbox } = require('../services/cloudSyncEngine');

// GET /api/customers (Query general customers or members with filtering & live search)
router.get('/', (req, res) => {
  const { query, status, limit = 100, members_only, is_member, type, name, phone } = req.query;
  const onlyMembers = members_only === 'true' || is_member === 'true' || type === 'MEMBER';

  let sql = `
    SELECT c.*, la.points_balance,
           m.name as membership_name, m.code as membership_code, m.discount_percentage as member_discount,
           m.cafe_discount_percentage as member_cafe_discount,
           cm.id as customer_membership_id, cm.membership_id,
           cm.start_date as membership_start, cm.expiry_date as membership_expiry,
           cm.status as membership_status, cm.price_paid as membership_price_paid,
           COALESCE(cm.remaining_hours, 0) as remaining_hours,
           COALESCE(cm.remaining_minutes, 0) as remaining_minutes,
           COALESCE((
             SELECT SUM(mbl.hours_remaining)
             FROM (
               SELECT service_id, MAX(id) as max_id
               FROM membership_benefit_ledger
               WHERE customer_membership_id = cm.id
               GROUP BY service_id
             ) latest
             JOIN membership_benefit_ledger mbl ON latest.max_id = mbl.id
           ), cm.remaining_hours, 0) as free_hours_remaining
    FROM customers c
    LEFT JOIN loyalty_accounts la ON c.id = la.customer_id
    LEFT JOIN customer_memberships cm ON c.id = cm.customer_id AND cm.is_archived = 0 AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
    LEFT JOIN memberships m ON cm.membership_id = m.id
    WHERE COALESCE(c.is_deleted, 0) = 0
  `;
  const params = [];

  if (onlyMembers) {
    // Queries only customers with actual membership plans
    if (status === 'ARCHIVED') {
      sql += ' AND c.is_archived = 1 AND EXISTS (SELECT 1 FROM customer_memberships cmx WHERE cmx.customer_id = c.id)';
    } else if (status === 'ACTIVE') {
      sql += ' AND c.is_archived = 0 AND cm.id IS NOT NULL AND cm.status = "ACTIVE" AND cm.expiry_date >= date("now")';
    } else if (status === 'EXPIRING') {
      sql += " AND c.is_archived = 0 AND cm.id IS NOT NULL AND cm.expiry_date <= date('now', '+7 days') AND cm.expiry_date >= date('now')";
    } else if (status === 'EXPIRED') {
      sql += " AND c.is_archived = 0 AND EXISTS (SELECT 1 FROM customer_memberships cmx WHERE cmx.customer_id = c.id AND (cmx.expiry_date < date('now') OR cmx.status = 'EXPIRED'))";
    } else {
      // Default: all registered members with a valid membership subscription
      sql += ' AND c.is_archived = 0 AND EXISTS (SELECT 1 FROM customer_memberships cmx WHERE cmx.customer_id = c.id AND cmx.is_archived = 0)';
    }
  } else {
    // Queries all customers
    if (status === 'ARCHIVED') {
      sql += ' AND c.is_archived = 1';
    } else if (status === 'MEMBERS_ONLY') {
      sql += ' AND c.is_archived = 0 AND cm.id IS NOT NULL';
    } else if (status === 'CUSTOMERS_ONLY') {
      sql += ' AND c.is_archived = 0 AND cm.id IS NULL';
    } else if (status === 'ACTIVE') {
      sql += ' AND c.is_archived = 0 AND cm.id IS NOT NULL';
    } else if (status === 'EXPIRING') {
      sql += " AND c.is_archived = 0 AND cm.id IS NOT NULL AND cm.expiry_date <= date('now', '+7 days')";
    } else if (status === 'EXPIRED') {
      sql += " AND c.is_archived = 0 AND EXISTS (SELECT 1 FROM customer_memberships cmx WHERE cmx.customer_id = c.id AND (cmx.expiry_date < date('now') OR cmx.status = 'EXPIRED'))";
    } else if (status === 'ALL_INCL_ARCHIVED') {
      // include archived
    } else {
      // Default: all non-archived customers
      sql += ' AND c.is_archived = 0';
    }
  }

  // Live matching search filters
  if (query) {
    sql += ' AND (c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR m.name LIKE ? OR CAST(c.id AS TEXT) LIKE ?)';
    const term = `%${query}%`;
    params.push(term, term, term, term, term);
  } else {
    if (name && phone) {
      sql += ' AND (c.name LIKE ? OR c.phone LIKE ?)';
      params.push(`%${name}%`, `%${phone}%`);
    } else if (name) {
      sql += ' AND c.name LIKE ?';
      params.push(`%${name}%`);
    } else if (phone) {
      const cleanPhone = phone.replace(/[\s\-\+]/g, '');
      sql += ' AND (c.phone LIKE ? OR replace(replace(replace(c.phone, " ", ""), "-", ""), "+", "") LIKE ?)';
      params.push(`%${phone}%`, `%${cleanPhone}%`);
    }
  }

  sql += ' ORDER BY c.id DESC LIMIT ?';
  params.push(Number(limit));

  const customers = all(sql, params);
  res.json({ success: true, customers });
});

// GET /api/customers/:id (Deep Member Profile with historical ledgers)
router.get('/:id', (req, res) => {
  const customerId = req.params.id;
  const customer = get(`
    SELECT c.*, la.points_balance, la.lifetime_points_earned, la.lifetime_points_redeemed,
           m.name as membership_name, m.code as membership_code, m.discount_percentage,
           m.cafe_discount_percentage, m.duration_days as plan_duration_days,
           cm.id as active_membership_id, cm.membership_id, cm.start_date as membership_start,
           cm.expiry_date as membership_expiry, cm.status as membership_status,
           cm.price_paid as membership_price_paid,
           COALESCE(cm.remaining_hours, 0) as remaining_hours,
           COALESCE(cm.remaining_minutes, 0) as remaining_minutes
    FROM customers c
    LEFT JOIN loyalty_accounts la ON c.id = la.customer_id
    LEFT JOIN customer_memberships cm ON c.id = cm.customer_id AND cm.is_archived = 0 AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
    LEFT JOIN memberships m ON cm.membership_id = m.id
    WHERE c.id = ?
  `, [customerId]);

  if (!customer) return res.status(404).json({ success: false, error: 'Member not found.' });

  // Membership subscriptions history
  const membershipHistory = all(`
    SELECT cm.*, m.name as plan_name, m.code as plan_code, m.price as plan_price
    FROM customer_memberships cm
    JOIN memberships m ON cm.membership_id = m.id
    WHERE cm.customer_id = ?
    ORDER BY cm.id DESC
  `, [customerId]);

  // Bills & payments history
  const bills = all(`
    SELECT b.id, b.invoice_number, b.grand_total, b.paid_amount, b.status,
           (SELECT payment_method FROM payments WHERE bill_id = b.id ORDER BY id DESC LIMIT 1) as payment_method,
           b.created_at
    FROM bills b
    WHERE b.customer_id = ?
    ORDER BY b.id DESC LIMIT 20
  `, [customerId]);

  // Sessions history
  const sessions = all(`
    SELECT es.*, st.name as station_name, st.code as station_code, s.name as service_name
    FROM entertainment_sessions es
    JOIN stations st ON es.station_id = st.id
    JOIN services s ON es.service_id = s.id
    WHERE es.customer_id = ?
    ORDER BY es.id DESC LIMIT 20
  `, [customerId]);

  // Balance adjustments ledger
  const adjustments = all(`
    SELECT * FROM membership_adjustments
    WHERE customer_id = ?
    ORDER BY id DESC LIMIT 25
  `, [customerId]);

  // Loyalty transactions history
  const pointsHistory = all(`
    SELECT * FROM loyalty_transactions
    WHERE customer_id = ?
    ORDER BY id DESC LIMIT 25
  `, [customerId]);

  const spendingBreakdown = computeCustomerSpendingBreakdown(customerId);

  res.json({
    success: true,
    customer: {
      ...customer,
      membershipHistory,
      bills,
      recentBills: bills,
      sessions,
      adjustments,
      pointsHistory,
      spendingBreakdown
    }
  });
});

// GET /api/customers/:id/spending (Member-wise spending and services breakdown)
router.get('/:id/spending', (req, res) => {
  try {
    const spending = computeCustomerSpendingBreakdown(req.params.id);
    if (!spending) return res.status(404).json({ success: false, error: 'Member not found.' });
    res.json({ success: true, spending });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/customers (Create general customer)
router.post('/', authenticateToken, (req, res) => {
  const { name, phone, email, date_of_birth, gender, notes, address, return_existing } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ success: false, error: 'Customer name is required.' });

  try {
    const result = transaction(() => {
      // Check duplicate phone if provided
      if (phone && phone.trim()) {
        const existing = get('SELECT id, name, phone, email, is_archived FROM customers WHERE phone = ? AND COALESCE(is_deleted, 0) = 0', [phone.trim()]);
        if (existing) {
          if (return_existing) {
            // Restore if archived
            if (existing.is_archived) {
              run('UPDATE customers SET is_archived = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [existing.id]);
            }
            return { customerId: existing.id, isExisting: true, name: existing.name, phone: existing.phone };
          }
          throw new Error(`A customer with phone number "${phone}" already exists (${existing.name}).`);
        }
      }

      const cRes = run(`
        INSERT INTO customers (name, phone, email, date_of_birth, gender, notes, address)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        name.trim(),
        phone ? phone.trim() : null,
        email ? email.trim() : null,
        date_of_birth || null,
        gender || null,
        notes || null,
        address || null
      ]);

      const customerId = cRes.lastInsertRowid;

      // Initialize loyalty account
      run('INSERT INTO loyalty_accounts (customer_id, points_balance) VALUES (?, 0)', [customerId]);

      recordAudit({
        userId: req.user?.id,
        action: 'REGISTER_CUSTOMER',
        entityType: 'CUSTOMER',
        entityId: customerId,
        newValues: { name: name.trim(), phone: phone ? phone.trim() : null, email: email ? email.trim() : null },
        req
      });

      forceSave();
      try { enqueueOutbox('CUSTOMER', customerId); } catch (e) {}
      return { customerId, isExisting: false, name: name.trim(), phone: phone ? phone.trim() : null };
    });

    res.json({
      success: true,
      customerId: result.customerId,
      customer: { id: result.customerId, name: result.name, phone: result.phone },
      isExisting: result.isExisting
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/customers/:id
router.put('/:id', authenticateToken, (req, res) => {
  const customerId = req.params.id;
  const { name, phone, email, date_of_birth, gender, notes, address } = req.body;

  run(`
    UPDATE customers
    SET name = COALESCE(?, name),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        date_of_birth = COALESCE(?, date_of_birth),
        gender = COALESCE(?, gender),
        notes = COALESCE(?, notes),
        address = COALESCE(?, address),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [name, phone, email, date_of_birth, gender, notes, address, customerId]);

  forceSave();
  try { enqueueOutbox('CUSTOMER', customerId); } catch (e) {}
  res.json({ success: true, message: 'Member details updated.' });
});

// PUT /api/customers/:id/archive
router.put('/:id/archive', authenticateToken, (req, res) => {
  const customerId = req.params.id;
  const affectedSubs = all('SELECT id FROM customer_memberships WHERE customer_id = ?', [customerId]).map(r => r.id);
  transaction(() => {
    run('UPDATE customers SET is_archived = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [customerId]);
    run('UPDATE customer_memberships SET is_archived = 1 WHERE customer_id = ?', [customerId]);
    recordAudit({
      userId: req.user?.id,
      action: 'ARCHIVE_MEMBER',
      entityType: 'CUSTOMER',
      entityId: customerId,
      reason: req.body?.reason || 'Member archived by staff',
      req
    });
    forceSave();
    try {
      enqueueOutbox('CUSTOMER', customerId);
      for (const subId of affectedSubs) enqueueOutbox('CUSTOMER_MEMBERSHIP', subId);
    } catch (e) {}
  });
  res.json({ success: true, message: 'Member archived successfully.' });
});

// PUT /api/customers/:id/unarchive
router.put('/:id/unarchive', authenticateToken, (req, res) => {
  const customerId = req.params.id;
  const affectedSubs = all('SELECT id FROM customer_memberships WHERE customer_id = ? AND status = "ACTIVE"', [customerId]).map(r => r.id);
  transaction(() => {
    run('UPDATE customers SET is_archived = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [customerId]);
    run('UPDATE customer_memberships SET is_archived = 0 WHERE customer_id = ? AND status = "ACTIVE"', [customerId]);
    recordAudit({
      userId: req.user?.id,
      action: 'UNARCHIVE_MEMBER',
      entityType: 'CUSTOMER',
      entityId: customerId,
      reason: req.body?.reason || 'Member restored by staff',
      req
    });
    forceSave();
    try {
      enqueueOutbox('CUSTOMER', customerId);
      for (const subId of affectedSubs) enqueueOutbox('CUSTOMER_MEMBERSHIP', subId);
    } catch (e) {}
  });
  res.json({ success: true, message: 'Member restored successfully.' });
});

// DELETE /api/customers/:id (Soft-archive / toggle archive)
router.delete('/:id', authenticateToken, (req, res) => {
  const customerId = req.params.id;
  const cust = get('SELECT id, name, is_archived FROM customers WHERE id = ?', [customerId]);
  if (!cust) return res.status(404).json({ success: false, error: 'Member not found.' });

  const newStatus = cust.is_archived ? 0 : 1;
  const affectedSubs = all('SELECT id FROM customer_memberships WHERE customer_id = ?', [customerId]).map(r => r.id);
  transaction(() => {
    run('UPDATE customers SET is_archived = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newStatus, customerId]);
    run('UPDATE customer_memberships SET is_archived = ? WHERE customer_id = ?', [newStatus, customerId]);
    recordAudit({
      userId: req.user?.id,
      action: newStatus === 1 ? 'ARCHIVE_MEMBER' : 'RESTORE_MEMBER',
      entityType: 'CUSTOMER',
      entityId: customerId,
      newValues: { is_archived: newStatus },
      req
    });
    forceSave();
    try {
      enqueueOutbox('CUSTOMER', customerId);
      for (const subId of affectedSubs) enqueueOutbox('CUSTOMER_MEMBERSHIP', subId);
    } catch (e) {}
  });

  res.json({
    success: true,
    is_archived: newStatus,
    message: newStatus === 1 ? 'Member archived successfully.' : 'Member restored successfully.'
  });
});

// DELETE /api/customers/:id/permanent (Safe irreversible delete after archiving)
router.delete('/:id/permanent', authenticateToken, (req, res) => {
  const customerId = req.params.id;
  const member = get('SELECT * FROM customers WHERE id = ?', [customerId]);

  if (!member) {
    return res.status(404).json({ success: false, error: 'Member record not found.' });
  }

  if (member.is_archived !== 1) {
    return res.status(400).json({
      success: false,
      error: 'Member must be archived first before permanent deletion. Active members cannot be permanently deleted.'
    });
  }

  const affectedSubs = all('SELECT id FROM customer_memberships WHERE customer_id = ?', [customerId]).map(r => r.id);
  let purged = false;

  transaction(() => {
    // Check if member has financial records (bills, sessions, reservations)
    const hasBills = get('SELECT count(*) as c FROM bills WHERE customer_id = ?', [customerId])?.c > 0;
    const hasSessions = get('SELECT count(*) as c FROM entertainment_sessions WHERE customer_id = ?', [customerId])?.c > 0;
    const hasReservations = get('SELECT count(*) as c FROM reservations WHERE customer_id = ?', [customerId])?.c > 0;

    if (hasBills || hasSessions || hasReservations) {
      // Safe anonymization: Wipe all personal identifiable information (PII) while retaining ledger links
      run(`
        UPDATE customers
        SET name = 'Deleted Member #' || id,
            phone = NULL,
            email = NULL,
            date_of_birth = NULL,
            gender = NULL,
            address = NULL,
            notes = 'Account permanently deleted and anonymized on ' || CURRENT_TIMESTAMP,
            is_deleted = 1,
            is_archived = 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [customerId]);

      run('UPDATE customer_memberships SET is_archived = 1, status = "CANCELLED" WHERE customer_id = ?', [customerId]);
      run('UPDATE loyalty_accounts SET points_balance = 0 WHERE customer_id = ?', [customerId]);

      recordAudit({
        userId: req.user?.id,
        action: 'DELETE_MEMBER_ANONYMIZED',
        entityType: 'CUSTOMER',
        entityId: customerId,
        reason: 'Permanent deletion: Anonymized personal data while preserving financial accounting history',
        req
      });
    } else {
      // No historical financial records: Full clean purge of child records and member row
      purged = true;
      run('DELETE FROM membership_adjustments WHERE customer_id = ?', [customerId]);
      run('DELETE FROM loyalty_transactions WHERE customer_id = ?', [customerId]);
      run('DELETE FROM loyalty_accounts WHERE customer_id = ?', [customerId]);
      run('DELETE FROM membership_benefit_ledger WHERE customer_membership_id IN (SELECT id FROM customer_memberships WHERE customer_id = ?)', [customerId]);
      run('DELETE FROM customer_memberships WHERE customer_id = ?', [customerId]);
      run('DELETE FROM customers WHERE id = ?', [customerId]);

      recordAudit({
        userId: req.user?.id,
        action: 'DELETE_MEMBER_PURGED',
        entityType: 'CUSTOMER',
        entityId: customerId,
        reason: 'Permanent deletion: Unused member record purged completely',
        req
      });
    }

    forceSave();
  });

  try {
    enqueueOutbox('CUSTOMER', customerId, purged ? 'DELETE' : 'UPSERT');
    for (const subId of affectedSubs) {
      enqueueOutbox('CUSTOMER_MEMBERSHIP', subId, purged ? 'DELETE' : 'UPSERT');
    }
  } catch (e) {}

  res.json({ success: true, message: 'Member permanently deleted.' });
});

module.exports = router;
