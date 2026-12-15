const express = require('express');
const router = express.Router();
const { getDb, all, get, run } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');

// GET all expenses with summary stats
router.get('/', async (req, res) => {
  try {
    await getDb();
    const { startDate, endDate, category } = req.query;

    let query = `
      SELECT e.*, u.name as staff_name 
      FROM expenses e
      LEFT JOIN users u ON e.staff_id = u.id
      WHERE e.is_archived = 0
    `;
    const params = [];

    if (startDate) {
      query += ' AND e.expense_date >= ?';
      params.push(startDate);
    }
    if (endDate) {
      query += ' AND e.expense_date <= ?';
      params.push(endDate);
    }
    if (category && category !== 'ALL') {
      query += ' AND e.category = ?';
      params.push(category);
    }

    query += ' ORDER BY e.expense_date DESC, e.id DESC';

    const expenses = all(query, params);

    // Calculate Summary Totals
    const today = new Date().toISOString().split('T')[0];
    const firstDayOfMonth = today.substring(0, 7) + '-01';

    const todayTotalRow = get(`
      SELECT COALESCE(SUM(amount), 0) as total 
      FROM expenses 
      WHERE is_archived = 0 AND expense_date = ?
    `, [today]);

    const monthTotalRow = get(`
      SELECT COALESCE(SUM(amount), 0) as total 
      FROM expenses 
      WHERE is_archived = 0 AND expense_date >= ?
    `, [firstDayOfMonth]);

    const categoryBreakdown = all(`
      SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count 
      FROM expenses 
      WHERE is_archived = 0 
      GROUP BY category 
      ORDER BY total DESC
    `);

    // Today's Revenue and Net Profit
    const revenueRow = get(`
      SELECT 
        COALESCE(SUM(grand_total), 0) as gross_revenue,
        COALESCE(SUM(discount_total), 0) as total_discounts
      FROM bills 
      WHERE status = 'PAID' AND date(created_at) = ?
    `, [today]);

    const todayGrossRevenue = revenueRow ? revenueRow.gross_revenue : 0;
    const todayExpenses = todayTotalRow ? todayTotalRow.total : 0;
    const todayNetProfit = todayGrossRevenue - todayExpenses;

    res.json({
      success: true,
      expenses,
      summary: {
        todayExpenses,
        monthExpenses: monthTotalRow ? monthTotalRow.total : 0,
        todayGrossRevenue,
        todayNetProfit,
        categoryBreakdown
      }
    });
  } catch (err) {
    console.error('[EXPENSES GET] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST add expense
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const {
      category = 'MISC',
      title,
      amount,
      expense_date = new Date().toISOString().split('T')[0],
      payment_method = 'CASH',
      description = '',
      receipt_url = '',
      is_recurring = false
    } = req.body;

    if (!title || amount === undefined || isNaN(amount) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, error: 'Valid expense title and positive amount are required' });
    }

    const staffId = req.user?.id || null;

    const result = run(`
      INSERT INTO expenses (
        category, title, amount, expense_date, payment_method,
        staff_id, description, receipt_url, is_recurring
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      category,
      title,
      Number(amount),
      expense_date,
      payment_method,
      staffId,
      description,
      receipt_url,
      is_recurring ? 1 : 0
    ]);

    const expenseId = result.lastInsertRowid;

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name || 'Staff',
      action: 'CREATE_EXPENSE',
      entityType: 'EXPENSE',
      entityId: expenseId,
      oldValues: null,
      newValues: req.body,
      reason: `Recorded expense ₹${amount} for ${title}`,
      req
    });

    res.json({ success: true, expenseId });
  } catch (err) {
    console.error('[EXPENSE CREATE] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update expense
router.put('/:id', requireAuth, async (req, res) => {
  try {
    await getDb();
    const id = req.params.id;
    const existing = get('SELECT * FROM expenses WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, error: 'Expense not found' });

    const {
      category,
      title,
      amount,
      expense_date,
      payment_method,
      description,
      receipt_url,
      is_recurring
    } = req.body;

    run(`
      UPDATE expenses SET
        category = COALESCE(?, category),
        title = COALESCE(?, title),
        amount = COALESCE(?, amount),
        expense_date = COALESCE(?, expense_date),
        payment_method = COALESCE(?, payment_method),
        description = COALESCE(?, description),
        receipt_url = COALESCE(?, receipt_url),
        is_recurring = COALESCE(?, is_recurring)
      WHERE id = ?
    `, [
      category,
      title,
      amount !== undefined ? Number(amount) : null,
      expense_date,
      payment_method,
      description,
      receipt_url,
      is_recurring !== undefined ? (is_recurring ? 1 : 0) : null,
      id
    ]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name || 'Staff',
      action: 'UPDATE_EXPENSE',
      entityType: 'EXPENSE',
      entityId: id,
      oldValues: existing,
      newValues: req.body,
      reason: 'Updated expense record',
      req
    });

    res.json({ success: true, message: 'Expense updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE soft delete expense
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await getDb();
    const id = req.params.id;
    run('UPDATE expenses SET is_archived = 1 WHERE id = ?', [id]);
    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name || 'Staff',
      action: 'DELETE_EXPENSE',
      entityType: 'EXPENSE',
      entityId: id,
      oldValues: null,
      newValues: null,
      reason: 'Archived expense',
      req
    });
    res.json({ success: true, message: 'Expense archived' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
