const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');

// GET /api/loyalty/config (Full configurable loyalty state)
router.get('/config', (req, res) => {
  try {
    const settingsRows = all("SELECT key, value FROM settings WHERE category = 'LOYALTY'");
    const settingsMap = {};
    for (const r of settingsRows) {
      settingsMap[r.key] = r.value;
    }

    const rewards = all('SELECT * FROM loyalty_rewards WHERE is_archived = 0 ORDER BY display_order ASC, points_required ASC');
    const legacyRules = all('SELECT * FROM loyalty_rules WHERE is_active = 1 ORDER BY id ASC');

    res.json({
      success: true,
      config: {
        earn_entertainment: Number(settingsMap.loyalty_earn_entertainment || 10),
        earn_cafe: Number(settingsMap.loyalty_earn_cafe || 5),
        earn_membership: Number(settingsMap.loyalty_earn_membership || 20),
        earn_default: Number(settingsMap.loyalty_earn_default || 1),
        spend_per_point_unit: Number(settingsMap.loyalty_spend_per_point_unit || 100),
        redeem_ratio: Number(settingsMap.loyalty_redeem_ratio || 2), // 2 points = 1 rupee
        min_points_redeem: Number(settingsMap.loyalty_min_points_redeem || 100),
        max_points_bill: Number(settingsMap.loyalty_max_points_bill || 1000),
        redemption_category: settingsMap.loyalty_redemption_category || 'BOTH',
        bonus_first_visit: Number(settingsMap.loyalty_bonus_first_visit || 50),
        bonus_birthday: Number(settingsMap.loyalty_bonus_birthday || 100),
        bonus_membership: Number(settingsMap.loyalty_bonus_membership || 100)
      },
      rewards,
      legacyRules
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/loyalty/config (Update global loyalty settings)
router.put('/config', authenticateToken, requirePermission('loyalty.manage'), (req, res) => {
  try {
    const {
      earn_entertainment,
      earn_cafe,
      earn_membership,
      earn_default,
      spend_per_point_unit,
      redeem_ratio,
      min_points_redeem,
      max_points_bill,
      redemption_category,
      bonus_first_visit,
      bonus_birthday,
      bonus_membership
    } = req.body;

    const updates = [
      ['loyalty_earn_entertainment', String(earn_entertainment ?? 10)],
      ['loyalty_earn_cafe', String(earn_cafe ?? 5)],
      ['loyalty_earn_membership', String(earn_membership ?? 20)],
      ['loyalty_earn_default', String(earn_default ?? 1)],
      ['loyalty_spend_per_point_unit', String(spend_per_point_unit ?? 100)],
      ['loyalty_redeem_ratio', String(redeem_ratio ?? 2)],
      ['loyalty_min_points_redeem', String(min_points_redeem ?? 100)],
      ['loyalty_max_points_bill', String(max_points_bill ?? 1000)],
      ['loyalty_redemption_category', redemption_category || 'BOTH'],
      ['loyalty_bonus_first_visit', String(bonus_first_visit ?? 50)],
      ['loyalty_bonus_birthday', String(bonus_birthday ?? 100)],
      ['loyalty_bonus_membership', String(bonus_membership ?? 100)]
    ];

    transaction(() => {
      for (const [k, v] of updates) {
        run('INSERT OR REPLACE INTO settings (key, value, category, description) VALUES (?, ?, "LOYALTY", ?)', [k, v, `Updated loyalty setting ${k}`]);
      }

      recordAudit({
        userId: req.user?.id,
        userName: req.user?.name,
        action: 'UPDATE_LOYALTY_CONFIG',
        entityType: 'LOYALTY_CONFIG',
        newValues: req.body,
        req
      });

      forceSave();
    });

    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/loyalty/rewards (List rewards vouchers)
router.get('/rewards', (req, res) => {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    const where = includeArchived ? '' : 'WHERE is_archived = 0';
    const rewards = all(`SELECT * FROM loyalty_rewards ${where} ORDER BY display_order ASC, points_required ASC`);
    res.json({ success: true, rewards });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loyalty/rewards (Create new loyalty reward)
router.post('/rewards', authenticateToken, requirePermission('loyalty.manage'), (req, res) => {
  try {
    const {
      title,
      description = '',
      points_required,
      reward_value,
      category_restriction = 'BOTH',
      expiry_days = null,
      display_order = 0
    } = req.body;

    const titleVal = title || req.body.name;
    const rewardVal = reward_value !== undefined ? reward_value : req.body.discount_value;

    if (!titleVal || !points_required || !rewardVal) {
      return res.status(400).json({ success: false, error: 'Title, points required, and reward value are mandatory.' });
    }

    const result = run(`
      INSERT INTO loyalty_rewards (
        title, description, points_required, reward_value,
        category_restriction, expiry_days, display_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `, [
      titleVal, description, Number(points_required), Number(rewardVal),
      category_restriction, expiry_days ? Number(expiry_days) : null, Number(display_order)
    ]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name,
      action: 'CREATE_LOYALTY_REWARD',
      entityType: 'LOYALTY_REWARD',
      entityId: result.lastInsertRowid,
      newValues: req.body,
      req
    });

    forceSave();
    res.json({ success: true, rewardId: result.lastInsertRowid, reward: { id: result.lastInsertRowid, title: titleVal, points_required, reward_value: rewardVal } });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/loyalty/rewards/:id (Edit reward)
router.put('/rewards/:id', authenticateToken, requirePermission('loyalty.manage'), (req, res) => {
  try {
    const rewardId = req.params.id;
    const existing = get('SELECT * FROM loyalty_rewards WHERE id = ?', [rewardId]);
    if (!existing) return res.status(404).json({ success: false, error: 'Reward not found.' });

    const {
      title,
      description,
      points_required,
      reward_value,
      category_restriction,
      expiry_days,
      display_order,
      is_active
    } = req.body;

    run(`
      UPDATE loyalty_rewards
      SET title = COALESCE(?, title),
          description = COALESCE(?, description),
          points_required = COALESCE(?, points_required),
          reward_value = COALESCE(?, reward_value),
          category_restriction = COALESCE(?, category_restriction),
          expiry_days = COALESCE(?, expiry_days),
          display_order = COALESCE(?, display_order),
          is_active = COALESCE(?, is_active),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      title, description, points_required ? Number(points_required) : null,
      reward_value ? Number(reward_value) : null, category_restriction,
      expiry_days !== undefined ? (expiry_days ? Number(expiry_days) : null) : null,
      display_order !== undefined ? Number(display_order) : null,
      is_active !== undefined ? Number(is_active) : null,
      rewardId
    ]);

    recordAudit({
      userId: req.user?.id,
      action: 'UPDATE_LOYALTY_REWARD',
      entityType: 'LOYALTY_REWARD',
      entityId: rewardId,
      oldValues: existing,
      newValues: req.body,
      req
    });

    forceSave();
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/loyalty/rewards/:id/toggle (Activate / Deactivate)
router.post('/rewards/:id/toggle', authenticateToken, requirePermission('loyalty.manage'), (req, res) => {
  try {
    const rewardId = req.params.id;
    const reward = get('SELECT is_active FROM loyalty_rewards WHERE id = ?', [rewardId]);
    if (!reward) return res.status(404).json({ success: false, error: 'Reward not found.' });

    const newActive = reward.is_active ? 0 : 1;
    run('UPDATE loyalty_rewards SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newActive, rewardId]);

    recordAudit({
      userId: req.user?.id,
      action: newActive ? 'ACTIVATE_LOYALTY_REWARD' : 'DEACTIVATE_LOYALTY_REWARD',
      entityType: 'LOYALTY_REWARD',
      entityId: rewardId,
      req
    });

    forceSave();
    res.json({ success: true, is_active: newActive });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/loyalty/rewards/:id/archive (Safe delete / archive)
router.post('/rewards/:id/archive', authenticateToken, requirePermission('loyalty.manage'), (req, res) => {
  try {
    const rewardId = req.params.id;
    run('UPDATE loyalty_rewards SET is_archived = 1, is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [rewardId]);

    recordAudit({
      userId: req.user?.id,
      action: 'ARCHIVE_LOYALTY_REWARD',
      entityType: 'LOYALTY_REWARD',
      entityId: rewardId,
      req
    });

    forceSave();
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/loyalty/ledger/:customerId
router.get('/ledger/:customerId', (req, res) => {
  try {
    const customerId = req.params.customerId;
    const account = get('SELECT * FROM loyalty_accounts WHERE customer_id = ?', [customerId]);
    const rawTransactions = all(`
      SELECT lt.*, u.name as created_by_name, b.invoice_number
      FROM loyalty_transactions lt
      LEFT JOIN users u ON lt.created_by = u.id
      LEFT JOIN bills b ON lt.bill_id = b.id
      WHERE lt.customer_id = ?
      ORDER BY lt.id DESC LIMIT 100
    `, [customerId]);

    const transactions = rawTransactions.map(tx => {
      const isEarn = tx.points > 0 || tx.type === 'EARNED' || tx.type === 'BONUS';
      return {
        id: tx.id,
        date: tx.created_at,
        description: tx.reason || (tx.type === 'EARNED' ? `Earned on Bill ${tx.invoice_number || ''}` : tx.type),
        type: tx.type,
        points_earned: isEarn ? Math.abs(tx.points) : 0,
        points_redeemed: !isEarn ? Math.abs(tx.points) : 0,
        balance: tx.balance_after,
        created_by_name: tx.created_by_name || 'System'
      };
    });

    res.json({ success: true, account, transactions });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loyalty/adjust (Manual point adjustment with required reason)
router.post('/adjust', authenticateToken, requirePermission('loyalty.manage'), (req, res) => {
  const { customerId, pointsDelta, reason } = req.body;
  if (!customerId || pointsDelta === undefined || !reason || !reason.trim()) {
    return res.status(400).json({ success: false, error: 'Customer, points delta, and a mandatory authorization reason are required.' });
  }

  const delta = Number(pointsDelta);
  if (delta === 0) return res.status(400).json({ success: false, error: 'Points delta cannot be zero.' });

  transaction(() => {
    const account = get('SELECT * FROM loyalty_accounts WHERE customer_id = ?', [customerId]);
    const curBal = account ? account.points_balance : 0;
    const newBal = Math.max(0, curBal + delta);

    if (account) {
      run(`
        UPDATE loyalty_accounts
        SET points_balance = ?,
            lifetime_points_earned = lifetime_points_earned + CASE WHEN ? > 0 THEN ? ELSE 0 END,
            lifetime_points_redeemed = lifetime_points_redeemed + CASE WHEN ? < 0 THEN ? ELSE 0 END,
            updated_at = CURRENT_TIMESTAMP
        WHERE customer_id = ?
      `, [newBal, delta, delta, delta, Math.abs(delta), customerId]);
    } else {
      run('INSERT INTO loyalty_accounts (customer_id, points_balance, lifetime_points_earned, lifetime_points_redeemed) VALUES (?, ?, ?, ?)', [
        customerId,
        newBal,
        delta > 0 ? delta : 0,
        delta < 0 ? Math.abs(delta) : 0
      ]);
    }

    run(`
      INSERT INTO loyalty_transactions (customer_id, type, points, balance_after, reason, created_by)
      VALUES (?, 'ADJUSTED', ?, ?, ?, ?)
    `, [customerId, delta, newBal, reason.trim(), req.user?.id]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name,
      action: 'ADJUST_LOYALTY_POINTS',
      entityType: 'LOYALTY_ACCOUNT',
      entityId: customerId,
      oldValues: { points: curBal },
      newValues: { points: newBal, delta },
      reason: reason.trim(),
      req
    });

    forceSave();
  });

  res.json({ success: true });
});

module.exports = router;
