const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { createOpenBill, addItemToBill, processPayment } = require('../services/billingService');
const { enqueueOutbox } = require('../services/cloudSyncEngine');

// GET /api/memberships/plans (List all tiers with usage statistics)
router.get('/plans', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const plans = all(`
    SELECT m.*,
           (SELECT COUNT(*) FROM customer_memberships cm WHERE cm.membership_id = m.id AND cm.is_archived = 0) as total_enrolled,
           (SELECT COUNT(*) FROM customer_memberships cm WHERE cm.membership_id = m.id AND cm.is_archived = 0 AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')) as active_members,
           COALESCE((SELECT SUM(cm.price_paid) FROM customer_memberships cm WHERE cm.membership_id = m.id), 0.0) as total_revenue
    FROM memberships m
    WHERE COALESCE(m.is_deleted, 0) = 0
    ${includeArchived ? '' : 'AND m.is_archived = 0'}
    ORDER BY m.price ASC, m.id ASC
  `);

  const benefits = all(`
    SELECT msb.*, s.name as service_name, s.short_name
    FROM membership_service_benefits msb
    JOIN services s ON msb.service_id = s.id
  `);

  const populated = plans.map(p => ({
    ...p,
    benefits: benefits.filter(b => b.membership_id === p.id)
  }));

  res.json({ success: true, plans: populated });
});

// POST /api/memberships/plans (Create new tier)
router.post('/plans', authenticateToken, requirePermission('memberships.manage'), (req, res) => {
  const {
    name, code, description = '', price, duration_days = 30,
    discount_percentage = 10.0, cafe_discount_percentage = 5.0,
    loyalty_multiplier = 1.5, bonus_points = 100,
    included_hours = 0.0, included_minutes = 0, wallet_amount = 0.0,
    special_conditions = '', benefits = []
  } = req.body;

  if (!name || !code || price === undefined) {
    return res.status(400).json({ success: false, error: 'Name, code, and price are required.' });
  }

  const result = transaction(() => {
    const pRes = run(`
      INSERT INTO memberships (
        name, code, description, price, duration_days,
        discount_percentage, cafe_discount_percentage, loyalty_multiplier, bonus_points,
        included_hours, included_minutes, wallet_amount, special_conditions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      name.trim(),
      code.trim().toUpperCase(),
      description,
      Number(price) || 0,
      Number(duration_days) || 30,
      Number(discount_percentage) || 0,
      Number(cafe_discount_percentage) || 0,
      Number(loyalty_multiplier) || 1.0,
      Number(bonus_points) || 0,
      Number(included_hours) || 0.0,
      Number(included_minutes) || 0,
      Number(wallet_amount) || 0.0,
      special_conditions || null
    ]);

    const planId = pRes.lastInsertRowid;

    for (const b of benefits) {
      if (b.service_id) {
        run(`
          INSERT INTO membership_service_benefits (membership_id, service_id, free_hours, free_sessions)
          VALUES (?, ?, ?, ?)
        `, [planId, b.service_id, b.free_hours || 0, b.free_sessions || 0]);
      }
    }

    recordAudit({
      userId: req.user?.id,
      action: 'CREATE_MEMBERSHIP_PLAN',
      entityType: 'MEMBERSHIP',
      entityId: planId,
      newValues: { name, code, price },
      req
    });

    forceSave();
    return planId;
  });

  try { enqueueOutbox('MEMBERSHIP', result); } catch (e) {}
  res.json({ success: true, planId: result });
});

// PUT /api/memberships/plans/:id (Update tier)
router.put('/plans/:id', authenticateToken, requirePermission('memberships.manage'), (req, res) => {
  const planId = req.params.id;
  const {
    name, code, description, price, duration_days,
    discount_percentage, cafe_discount_percentage, loyalty_multiplier, bonus_points,
    included_hours, included_minutes, wallet_amount, special_conditions
  } = req.body;

  run(`
    UPDATE memberships
    SET name = COALESCE(?, name),
        code = COALESCE(?, code),
        description = COALESCE(?, description),
        price = COALESCE(?, price),
        duration_days = COALESCE(?, duration_days),
        discount_percentage = COALESCE(?, discount_percentage),
        cafe_discount_percentage = COALESCE(?, cafe_discount_percentage),
        loyalty_multiplier = COALESCE(?, loyalty_multiplier),
        bonus_points = COALESCE(?, bonus_points),
        included_hours = COALESCE(?, included_hours),
        included_minutes = COALESCE(?, included_minutes),
        wallet_amount = COALESCE(?, wallet_amount),
        special_conditions = COALESCE(?, special_conditions),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    name, code, description, price, duration_days,
    discount_percentage, cafe_discount_percentage, loyalty_multiplier, bonus_points,
    included_hours, included_minutes, wallet_amount, special_conditions, planId
  ]);

  forceSave();
  try { enqueueOutbox('MEMBERSHIP', planId); } catch (e) {}
  res.json({ success: true, message: 'Membership tier updated successfully.' });
});

// PUT /api/memberships/plans/:id/archive
router.put('/plans/:id/archive', authenticateToken, requirePermission('memberships.manage'), (req, res) => {
  const planId = req.params.id;
  const plan = get('SELECT * FROM memberships WHERE id = ?', [planId]);
  if (!plan) return res.status(404).json({ success: false, error: 'Membership tier not found.' });

  transaction(() => {
    run(`
      UPDATE memberships
      SET is_archived = 1, is_active = 0, archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [planId]);

    recordAudit({
      userId: req.user?.id,
      action: 'ARCHIVE_MEMBERSHIP_PLAN',
      entityType: 'MEMBERSHIP',
      entityId: planId,
      newValues: { name: plan.name, code: plan.code, is_archived: 1 },
      req
    });
    forceSave();
  });

  try { enqueueOutbox('MEMBERSHIP', planId); } catch (e) {}
  res.json({ success: true, message: `Membership tier "${plan.name}" archived successfully.` });
});

// PUT /api/memberships/plans/:id/unarchive
router.put('/plans/:id/unarchive', authenticateToken, requirePermission('memberships.manage'), (req, res) => {
  const planId = req.params.id;
  const plan = get('SELECT * FROM memberships WHERE id = ?', [planId]);
  if (!plan) return res.status(404).json({ success: false, error: 'Membership tier not found.' });

  transaction(() => {
    run(`
      UPDATE memberships
      SET is_archived = 0, is_active = 1, archived_at = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [planId]);

    recordAudit({
      userId: req.user?.id,
      action: 'UNARCHIVE_MEMBERSHIP_PLAN',
      entityType: 'MEMBERSHIP',
      entityId: planId,
      newValues: { name: plan.name, code: plan.code, is_archived: 0 },
      req
    });
    forceSave();
  });

  try { enqueueOutbox('MEMBERSHIP', planId); } catch (e) {}

  res.json({ success: true, message: `Membership tier "${plan.name}" restored successfully.` });
});

// Handler for permanent deletion of archived tiers
const handlePermanentPlanDelete = (req, res) => {
  const planId = req.params.id;
  const plan = get('SELECT * FROM memberships WHERE id = ?', [planId]);

  if (!plan) {
    return res.status(404).json({ success: false, error: 'Membership tier not found.' });
  }

  // Must be archived first
  if (!plan.is_archived) {
    return res.status(400).json({
      success: false,
      error: 'Membership tier must be archived first before permanent deletion.'
    });
  }

  // Check historical usage
  const usageCount = get('SELECT count(*) as c FROM customer_memberships WHERE membership_id = ?', [planId])?.c || 0;

  transaction(() => {
    if (usageCount === 0) {
      // Unused tier: Clean full purge
      run('DELETE FROM membership_service_benefits WHERE membership_id = ?', [planId]);
      run('DELETE FROM memberships WHERE id = ?', [planId]);
      recordAudit({
        userId: req.user?.id,
        action: 'DELETE_MEMBERSHIP_PLAN_PURGED',
        entityType: 'MEMBERSHIP',
        entityId: planId,
        newValues: { name: plan.name, code: plan.code },
        req
      });
    } else {
      // Used tier: Retire from catalog while preserving historical database references for member profiles & invoices
      run(`
        UPDATE memberships
        SET is_deleted = 1, is_archived = 1, is_active = 0, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [planId]);

      recordAudit({
        userId: req.user?.id,
        action: 'DELETE_MEMBERSHIP_PLAN_RETIRED',
        entityType: 'MEMBERSHIP',
        entityId: planId,
        reason: 'Permanent deletion: Retired from tier catalog while preserving historical member ledger references',
        req
      });
    }
    forceSave();
  });

  res.json({
    success: true,
    hasUsage: usageCount > 0,
    usageCount,
    message: usageCount === 0
      ? `Membership tier "${plan.name}" permanently deleted.`
      : `Membership tier "${plan.name}" permanently deleted from catalog. Historical member profiles and invoices remain preserved.`
  });
};

// DELETE /api/memberships/plans/:id (Permanent delete)
router.delete('/plans/:id', authenticateToken, requirePermission('memberships.manage'), handlePermanentPlanDelete);
// DELETE /api/memberships/plans/:id/permanent (Permanent delete alias)
router.delete('/plans/:id/permanent', authenticateToken, requirePermission('memberships.manage'), handlePermanentPlanDelete);

// GET /api/memberships/plans/:id/usage
router.get('/plans/:id/usage', (req, res) => {
  const planId = req.params.id;
  const plan = get('SELECT * FROM memberships WHERE id = ?', [planId]);
  if (!plan) return res.status(404).json({ success: false, error: 'Plan not found.' });

  const enrolledMembers = all(`
    SELECT cm.*, c.name, c.phone, c.email
    FROM customer_memberships cm
    JOIN customers c ON cm.customer_id = c.id
    WHERE cm.membership_id = ?
    ORDER BY cm.id DESC
  `, [planId]);

  res.json({ success: true, plan, enrolledMembers });
});

// POST /api/memberships/enroll (The master single Add Member workflow)
router.post('/enroll', authenticateToken, (req, res) => {
  const {
    // Member details (either existing customerId or new member info)
    customerId,
    name,
    phone,
    email,
    date_of_birth,
    gender,
    notes,
    address,

    // Tier selection & details
    membershipId,
    startDate,
    customPricePaid,
    customHours,
    customMinutes,
    customWallet,

    // Payment & Activation
    paymentMethod = 'UPI',
    paymentStatus = 'PAID',
    activationNotes = ''
  } = req.body;

  if (!membershipId) {
    return res.status(400).json({ success: false, error: 'Membership tier is required.' });
  }

  const result = transaction(() => {
    const plan = get('SELECT * FROM memberships WHERE id = ?', [membershipId]);
    if (!plan || plan.is_archived) {
      throw new Error('Membership tier is invalid or archived.');
    }

    let finalCustomerId = customerId;

    // If new customer details provided
    if (!finalCustomerId) {
      if (!name || !name.trim()) {
        throw new Error('Member name is required.');
      }
      if (!phone || !phone.trim()) {
        throw new Error('Member phone number is required.');
      }

      // Check if phone already exists
      const existing = get('SELECT id, name, is_archived FROM customers WHERE phone = ? AND COALESCE(is_deleted, 0) = 0', [phone.trim()]);
      if (existing) {
        finalCustomerId = existing.id;
        // Unarchive customer if previously archived
        if (existing.is_archived) {
          run('UPDATE customers SET is_archived = 0 WHERE id = ?', [finalCustomerId]);
        }
      } else {
        const cRes = run(`
          INSERT INTO customers (name, phone, email, date_of_birth, gender, notes, address)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          name.trim(),
          phone.trim(),
          email ? email.trim() : null,
          date_of_birth || null,
          gender || null,
          notes || null,
          address || null
        ]);
        finalCustomerId = cRes.lastInsertRowid;
        run('INSERT INTO loyalty_accounts (customer_id, points_balance) VALUES (?, 0)', [finalCustomerId]);
      }
    } else {
      // Ensure existing customer is unarchived upon membership activation
      run('UPDATE customers SET is_archived = 0 WHERE id = ?', [finalCustomerId]);
    }

    const durationDays = plan.duration_days || 30;
    const sDate = startDate || new Date().toISOString().split('T')[0];
    const finalPrice = customPricePaid !== undefined ? Number(customPricePaid) : Number(plan.price);
    const initialHours = customHours !== undefined ? Number(customHours) : Number(plan.included_hours || 0);
    const initialMinutes = customMinutes !== undefined ? Number(customMinutes) : Number(plan.included_minutes || 0);
    const initialWallet = customWallet !== undefined ? Number(customWallet) : Number(plan.wallet_amount || 0);

    // Calculate expiry date
    const startObj = new Date(sDate);
    startObj.setDate(startObj.getDate() + durationDays);
    const expiryDateStr = startObj.toISOString().split('T')[0];

    // Archive any previous active customer memberships for this customer so the new one becomes primary
    run('UPDATE customer_memberships SET is_archived = 1 WHERE customer_id = ? AND status = "ACTIVE"', [finalCustomerId]);

    // Insert new customer_membership
    const subRes = run(`
      INSERT INTO customer_memberships (
        customer_id, membership_id, start_date, expiry_date, status,
        price_paid, notes, remaining_hours, remaining_minutes,
        payment_method, payment_status, is_archived
      ) VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, 0)
    `, [
      finalCustomerId,
      membershipId,
      sDate,
      expiryDateStr,
      finalPrice,
      activationNotes || notes || `Enrolled in ${plan.name}`,
      initialHours,
      initialMinutes,
      paymentMethod,
      paymentStatus
    ]);

    const subId = subRes.lastInsertRowid;

    // Credit wallet balance to member if applicable
    if (initialWallet > 0) {
      run('UPDATE customers SET wallet_balance = wallet_balance + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [initialWallet, finalCustomerId]);
      run(`
        INSERT INTO membership_adjustments (
          customer_id, customer_membership_id, adjustment_type, delta_value,
          previous_value, new_value, reason, staff_name
        ) VALUES (?, ?, 'WALLET', ?, 0, ?, 'Initial wallet credited with plan enrollment', ?)
      `, [finalCustomerId, subId, initialWallet, initialWallet, req.user?.name || 'Staff']);
    }

    // Grant complimentary hours from membership_service_benefits
    const benefits = all('SELECT * FROM membership_service_benefits WHERE membership_id = ?', [membershipId]);
    for (const b of benefits) {
      if (b.free_hours > 0) {
        run(`
          INSERT INTO membership_benefit_ledger (
            customer_membership_id, service_id, action, hours_delta, hours_remaining, notes
          ) VALUES (?, ?, 'GRANTED', ?, ?, ?)
        `, [subId, b.service_id, b.free_hours, b.free_hours, `Granted with plan ${plan.name}`]);
      }
    }

    // Award bonus loyalty points
    if (plan.bonus_points > 0) {
      const account = get('SELECT * FROM loyalty_accounts WHERE customer_id = ?', [finalCustomerId]);
      const curBal = account ? account.points_balance : 0;
      const newBal = curBal + plan.bonus_points;

      if (account) {
        run(`
          UPDATE loyalty_accounts
          SET points_balance = ?, lifetime_points_earned = lifetime_points_earned + ?, updated_at = CURRENT_TIMESTAMP
          WHERE customer_id = ?
        `, [newBal, plan.bonus_points, finalCustomerId]);
      } else {
        run('INSERT INTO loyalty_accounts (customer_id, points_balance, lifetime_points_earned) VALUES (?, ?, ?)', [finalCustomerId, newBal, plan.bonus_points]);
      }

      run(`
        INSERT INTO loyalty_transactions (customer_id, type, points, balance_after, reason, created_by)
        VALUES (?, 'BONUS', ?, ?, 'Welcome bonus points for joining ' || ?, ?)
      `, [finalCustomerId, plan.bonus_points, newBal, plan.name, req.user?.id]);
    }

    // If payment is PAID and price > 0, generate formal bill so financial books and Z-report are 100% accurate
    if (paymentStatus === 'PAID' && finalPrice > 0) {
      try {
        const bill = createOpenBill({
          customerId: finalCustomerId,
          userId: req.user?.id || 1,
          notes: `Membership Enrollment: ${plan.name}`
        });

        addItemToBill(bill.id, {
          itemType: 'MEMBERSHIP',
          referenceId: plan.id,
          name: `Membership: ${plan.name} (${durationDays} Days)`,
          quantity: 1,
          unitPrice: finalPrice,
          taxRate: 18.0
        });

        processPayment(bill.id, {
          payments: [{ paymentMethod: paymentMethod || 'UPI', amount: finalPrice }],
          userId: req.user?.id || 1
        });
      } catch (billErr) {
        console.warn('[MEMBERSHIP ENROLL] Non-fatal bill generation note:', billErr.message);
      }
    }

    recordAudit({
      userId: req.user?.id,
      action: 'ENROLL_MEMBER',
      entityType: 'CUSTOMER_MEMBERSHIP',
      entityId: subId,
      newValues: { customerId: finalCustomerId, planName: plan.name, pricePaid: finalPrice, paymentMethod, paymentStatus },
      req
    });

    forceSave();
    return { customerId: finalCustomerId, subscriptionId: subId, pointsAwarded: plan.bonus_points > 0 };
  });

  try {
    enqueueOutbox('CUSTOMER', result.customerId);
    enqueueOutbox('CUSTOMER_MEMBERSHIP', result.subscriptionId);
    enqueueOutbox('LOYALTY_ACCOUNT', result.customerId);
  } catch (e) {}

  res.json({ success: true, ...result });
});

// GET /api/memberships/members (Query subscribed members)
router.get('/members', (req, res) => {
  const { status, query } = req.query;
  let sql = `
    SELECT cm.*, c.name as customer_name, c.phone as customer_phone, c.email as customer_email,
           c.wallet_balance, c.total_visits, c.lifetime_spend, c.total_playtime_mins,
           m.name as plan_name, m.code as plan_code, m.price as plan_price,
           m.discount_percentage, m.cafe_discount_percentage,
           la.points_balance as loyalty_points,
           COALESCE(cm.remaining_hours, 0) as remaining_hours,
           COALESCE(cm.remaining_minutes, 0) as remaining_minutes
    FROM customer_memberships cm
    JOIN customers c ON cm.customer_id = c.id
    JOIN memberships m ON cm.membership_id = m.id
    LEFT JOIN loyalty_accounts la ON c.id = la.customer_id
    WHERE COALESCE(c.is_deleted, 0) = 0
  `;
  const params = [];

  if (status === 'ARCHIVED') {
    sql += ' AND (cm.is_archived = 1 OR c.is_archived = 1)';
  } else if (status === 'ACTIVE') {
    sql += " AND cm.is_archived = 0 AND c.is_archived = 0 AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')";
  } else if (status === 'EXPIRING') {
    sql += " AND cm.is_archived = 0 AND c.is_archived = 0 AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now') AND cm.expiry_date <= date('now', '+7 days')";
  } else if (status === 'EXPIRED') {
    sql += " AND cm.is_archived = 0 AND c.is_archived = 0 AND (cm.expiry_date < date('now') OR cm.status = 'EXPIRED')";
  } else {
    // ALL non-archived
    sql += ' AND cm.is_archived = 0 AND c.is_archived = 0';
  }

  if (query) {
    sql += ' AND (c.name LIKE ? OR c.phone LIKE ? OR m.name LIKE ? OR CAST(c.id AS TEXT) LIKE ?)';
    const term = `%${query}%`;
    params.push(term, term, term, term);
  }

  sql += ' ORDER BY cm.id DESC';
  const members = all(sql, params);
  res.json({ success: true, members });
});

// POST /api/memberships/adjust-balance (Manual adjustment with audit trail)
router.post('/adjust-balance', authenticateToken, (req, res) => {
  const { customerId, customerMembershipId, adjustmentType, deltaValue, reason, staffName } = req.body;
  if (!customerId || !adjustmentType || deltaValue === undefined || !reason) {
    return res.status(400).json({ success: false, error: 'customerId, adjustmentType, deltaValue, and reason are required.' });
  }

  const result = transaction(() => {
    let previousValue = 0;
    let newValue = 0;
    const delta = Number(deltaValue);

    if (adjustmentType === 'HOURS' || adjustmentType === 'MINUTES') {
      const activeMem = get(`
        SELECT cm.* FROM customer_memberships cm
        WHERE cm.customer_id = ? AND cm.is_archived = 0
        ORDER BY cm.id DESC LIMIT 1
      `, [customerId]);

      const subId = customerMembershipId || activeMem?.id;
      const prevHours = activeMem ? Number(activeMem.remaining_hours || 0) : 0;
      previousValue = adjustmentType === 'HOURS' ? prevHours : Math.round(prevHours * 60);

      const deltaHours = adjustmentType === 'HOURS' ? delta : delta / 60;
      const newHours = Math.max(0, prevHours + deltaHours);
      newValue = adjustmentType === 'HOURS' ? newHours : Math.round(newHours * 60);

      if (subId) {
        run(`
          UPDATE customer_memberships
          SET remaining_hours = ?, remaining_minutes = ?
          WHERE id = ?
        `, [newHours, Math.round(newHours * 60), subId]);

        // Also record in benefit ledger
        const firstSvc = get('SELECT id FROM services WHERE is_active = 1 LIMIT 1');
        if (firstSvc) {
          run(`
            INSERT INTO membership_benefit_ledger (
              customer_membership_id, service_id, action, hours_delta, hours_remaining, notes
            ) VALUES (?, ?, 'BONUS', ?, ?, ?)
          `, [subId, firstSvc.id, deltaHours, newHours, `Manual balance adjustment: ${reason}`]);
        }
      }
    } else if (adjustmentType === 'WALLET') {
      const cust = get('SELECT wallet_balance FROM customers WHERE id = ?', [customerId]);
      previousValue = cust ? Number(cust.wallet_balance || 0) : 0;
      newValue = Math.max(0, previousValue + delta);
      run('UPDATE customers SET wallet_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newValue, customerId]);
    } else if (adjustmentType === 'POINTS') {
      const la = get('SELECT points_balance FROM loyalty_accounts WHERE customer_id = ?', [customerId]);
      previousValue = la ? Number(la.points_balance || 0) : 0;
      newValue = Math.max(0, previousValue + Math.round(delta));
      if (la) {
        run('UPDATE loyalty_accounts SET points_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE customer_id = ?', [newValue, customerId]);
      } else {
        run('INSERT INTO loyalty_accounts (customer_id, points_balance) VALUES (?, ?)', [customerId, newValue]);
      }
      run(`
        INSERT INTO loyalty_transactions (customer_id, type, points, balance_after, reason, created_by)
        VALUES (?, 'ADJUSTED', ?, ?, ?, ?)
      `, [customerId, Math.round(delta), newValue, reason, req.user?.id]);
    }

    const staff = staffName || req.user?.name || 'Staff';

    const adjRes = run(`
      INSERT INTO membership_adjustments (
        customer_id, customer_membership_id, adjustment_type, delta_value,
        previous_value, new_value, reason, staff_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [customerId, customerMembershipId || null, adjustmentType, delta, previousValue, newValue, reason, staff]);

    recordAudit({
      userId: req.user?.id,
      action: 'MEMBERSHIP_BALANCE_ADJUST',
      entityType: 'CUSTOMER',
      entityId: customerId,
      newValues: { adjustmentType, delta, previousValue, newValue, reason, staff },
      req
    });

    forceSave();
    return { adjustmentId: adjRes.lastInsertRowid, previousValue, newValue };
  });

  try {
    enqueueOutbox('CUSTOMER', customerId);
    enqueueOutbox('LOYALTY_ACCOUNT', customerId);
    if (customerMembershipId) {
      enqueueOutbox('CUSTOMER_MEMBERSHIP', customerMembershipId);
    } else if (adjustmentType === 'HOURS' || adjustmentType === 'MINUTES') {
      const latestSub = get('SELECT id FROM customer_memberships WHERE customer_id = ? AND is_archived = 0 ORDER BY id DESC LIMIT 1', [customerId]);
      if (latestSub) enqueueOutbox('CUSTOMER_MEMBERSHIP', latestSub.id);
    }
  } catch (e) {}

  res.json({ success: true, ...result });
});

// GET /api/memberships/adjustments/:customerId (Audit log)
router.get('/adjustments/:customerId', (req, res) => {
  const adjustments = all(`
    SELECT * FROM membership_adjustments
    WHERE customer_id = ?
    ORDER BY id DESC
  `, [req.params.customerId]);

  res.json({ success: true, adjustments });
});

// POST /api/memberships/extend-validity
router.post('/extend-validity', authenticateToken, (req, res) => {
  const { customerId, customerMembershipId, daysToAdd, reason, staffName } = req.body;
  const days = parseInt(daysToAdd);
  if (isNaN(days) || days <= 0) {
    return res.status(400).json({ success: false, error: 'Valid positive number of days is required.' });
  }

  const result = transaction(() => {
    let sub = null;
    if (customerMembershipId) {
      sub = get('SELECT * FROM customer_memberships WHERE id = ?', [customerMembershipId]);
    } else if (customerId) {
      sub = get(`
        SELECT * FROM customer_memberships
        WHERE customer_id = ? AND is_archived = 0
        ORDER BY expiry_date DESC LIMIT 1
      `, [customerId]);
    }

    if (!sub) {
      throw new Error('Active membership subscription not found for this member.');
    }

    const prevExpiry = sub.expiry_date;
    const baseDate = new Date(prevExpiry) > new Date() ? new Date(prevExpiry) : new Date();
    baseDate.setDate(baseDate.getDate() + days);
    const newExpiry = baseDate.toISOString().split('T')[0];

    run(`
      UPDATE customer_memberships
      SET expiry_date = ?, status = 'ACTIVE'
      WHERE id = ?
    `, [newExpiry, sub.id]);

    const staff = staffName || req.user?.name || 'Staff';
    recordAudit({
      userId: req.user?.id,
      action: 'EXTEND_MEMBERSHIP_VALIDITY',
      entityType: 'CUSTOMER_MEMBERSHIP',
      entityId: sub.id,
      newValues: { daysAdded: days, previousExpiry: prevExpiry, newExpiry, reason, staff },
      req
    });

    forceSave();
    return { subscriptionId: sub.id, previousExpiry: prevExpiry, newExpiry };
  });

  try {
    enqueueOutbox('CUSTOMER_MEMBERSHIP', result.subscriptionId);
  } catch (e) {}

  res.json({ success: true, ...result });
});

// POST /api/memberships/change-tier
router.post('/change-tier', authenticateToken, (req, res) => {
  const { customerId, newPlanId, reason, staffName } = req.body;
  if (!customerId || !newPlanId) {
    return res.status(400).json({ success: false, error: 'Customer ID and new Plan ID are required.' });
  }

  const result = transaction(() => {
    const plan = get('SELECT * FROM memberships WHERE id = ? AND is_archived = 0', [newPlanId]);
    if (!plan) {
      throw new Error('Selected membership tier is invalid or archived.');
    }

    const prevSub = get(`
      SELECT cm.*, m.name as old_plan_name
      FROM customer_memberships cm
      JOIN memberships m ON cm.membership_id = m.id
      WHERE cm.customer_id = ? AND cm.is_archived = 0
      ORDER BY cm.id DESC LIMIT 1
    `, [customerId]);

    // Archive previous membership if active
    if (prevSub) {
      run(`
        UPDATE customer_memberships
        SET status = 'UPGRADED'
        WHERE id = ?
      `, [prevSub.id]);
    }

    const startDate = new Date().toISOString().split('T')[0];
    const expiryDateObj = new Date();
    expiryDateObj.setDate(expiryDateObj.getDate() + (plan.duration_days || 30));
    const expiryDate = expiryDateObj.toISOString().split('T')[0];

    const insRes = run(`
      INSERT INTO customer_memberships (
        customer_id, membership_id, start_date, expiry_date,
        price_paid, status, remaining_hours, remaining_minutes,
        payment_method, payment_status, notes
      ) VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, 'TIER_SWITCH', 'PAID', ?)
    `, [
      customerId,
      plan.id,
      startDate,
      expiryDate,
      plan.price,
      plan.included_hours || 0,
      plan.included_minutes || 0,
      reason || 'Tier changed by staff'
    ]);

    const newSubId = insRes.lastInsertRowid;

    // Credit plan wallet if any
    if (plan.wallet_amount > 0) {
      run('UPDATE customers SET wallet_balance = wallet_balance + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [plan.wallet_amount, customerId]);
    }

    const staff = staffName || req.user?.name || 'Staff';
    recordAudit({
      userId: req.user?.id,
      action: 'CHANGE_MEMBERSHIP_TIER',
      entityType: 'CUSTOMER_MEMBERSHIP',
      entityId: newSubId,
      newValues: { customerId, oldPlan: prevSub?.old_plan_name, newPlan: plan.name, reason, staff },
      req
    });

    forceSave();
    return { subscriptionId: newSubId, prevSubscriptionId: prevSub?.id || null, planName: plan.name, expiryDate };
  });

  try {
    if (result.prevSubscriptionId) {
      enqueueOutbox('CUSTOMER_MEMBERSHIP', result.prevSubscriptionId);
    }
    enqueueOutbox('CUSTOMER_MEMBERSHIP', result.subscriptionId);
    enqueueOutbox('CUSTOMER', customerId);
  } catch (e) {}

  res.json({ success: true, ...result });
});

module.exports = router;

