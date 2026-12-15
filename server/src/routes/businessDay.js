const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave, roundCurrency } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { getISTDateString, getISTDateTimeString } = require('../utils/timezone');
const { uploadDailySummary } = require('../services/cloudSyncEngine');

// GET /api/business-day/status
router.get('/status', (req, res) => {
  try {
    const activeDay = get("SELECT * FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    const appModeRow = get("SELECT value FROM settings WHERE key = 'app_mode'");
    const appMode = appModeRow?.value || 'TRIAL';

    const openSessions = all("SELECT id, station_id, status FROM entertainment_sessions WHERE status IN ('RUNNING', 'PAUSED')");
    const openBills = all("SELECT id, status, grand_total FROM bills WHERE status IN ('UNPAID', 'PARTIALLY_PAID')");

    res.json({
      success: true,
      isOpen: Boolean(activeDay),
      currentDay: activeDay || null,
      appMode,
      openSessionsCount: openSessions.length,
      openBillsCount: openBills.length
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business-day/open
router.post('/open', authenticateToken, (req, res) => {
  try {
    const activeDay = get("SELECT * FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    if (activeDay) {
      return res.status(400).json({
        success: false,
        error: `Business day #${activeDay.id} is already open (Date: ${activeDay.business_date}). Please close it before opening a new day.`
      });
    }

    const openingFloat = Number(req.body.openingFloat || req.body.opening_float || 0);
    const notes = req.body.notes || '';
    const istDate = getISTDateString();
    const istTime = getISTDateTimeString();

    const result = run(`
      INSERT INTO business_days (
        business_date, opened_at, opened_at_ist, opened_by, opening_float,
        status, notes, created_at, updated_at
      ) VALUES (?, CURRENT_TIMESTAMP, ?, ?, ?, 'OPEN', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `, [istDate, istTime, req.user?.id || 1, openingFloat, notes]);

    const dayId = result.lastInsertRowid;
    const created = get('SELECT * FROM business_days WHERE id = ?', [dayId]);

    recordAudit({
      userId: req.user?.id,
      action: 'OPEN_BUSINESS_DAY',
      entityType: 'BUSINESS_DAY',
      entityId: dayId,
      newValues: { openingFloat, istDate, istTime },
      req
    });

    forceSave();
    res.json({ success: true, businessDay: created });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/business-day/closing-review
router.get('/closing-review', (req, res) => {
  try {
    const dayId = req.query.dayId ? Number(req.query.dayId) : null;
    let day = null;
    if (dayId) {
      day = get('SELECT * FROM business_days WHERE id = ?', [dayId]);
    } else {
      day = get("SELECT * FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    }

    if (!day) {
      // Fallback: Return summary for today even if no business day record exists
      day = {
        id: null,
        business_date: getISTDateString(),
        opened_at: new Date(new Date().setHours(0, 0, 0, 0)).toISOString(),
        opening_float: 0.0,
        status: 'NONE'
      };
    }

    // Bills relevant to this business day
    let bills = [];
    if (day.id) {
      bills = all(`
        SELECT * FROM bills
        WHERE (business_day_id = ? OR (business_day_id IS NULL AND created_at >= ?))
          AND status != 'VOID'
        ORDER BY id ASC
      `, [day.id, day.opened_at]);
    } else {
      bills = all(`
        SELECT * FROM bills
        WHERE date(created_at) = date('now') AND status != 'VOID'
        ORDER BY id ASC
      `);
    }

    const billIds = bills.map(b => b.id);
    let billItems = [];
    let payments = [];

    if (billIds.length > 0) {
      const placeholders = billIds.map(() => '?').join(',');
      billItems = all(`SELECT * FROM bill_items WHERE bill_id IN (${placeholders})`, billIds);
      payments = all(`SELECT * FROM payments WHERE bill_id IN (${placeholders})`, billIds);
    }

    // Category Breakdowns
    let entertainmentRevenue = 0;
    let entertainmentMinutes = 0;
    let cafeRevenue = 0;
    let cafeItemsSold = 0;
    let accessoriesRevenue = 0;
    let accessoriesQty = 0;
    let otherRevenue = 0;

    for (const item of billItems) {
      const itType = (item.item_type || '').toUpperCase();
      const amt = Number(item.total_amount || 0);
      const qty = Number(item.quantity || 1);

      if (['ENTERTAINMENT', 'SERVICE', 'STATION'].includes(itType)) {
        entertainmentRevenue += amt;
        entertainmentMinutes += Number(item.session_duration_mins || 0);
      } else if (['CAFE', 'PRODUCT'].includes(itType)) {
        cafeRevenue += amt;
        cafeItemsSold += qty;
      } else if (['ADDON', 'ACCESSORY'].includes(itType)) {
        accessoriesRevenue += amt;
        accessoriesQty += qty;
      } else {
        otherRevenue += amt;
      }
    }

    // Payment Breakdowns
    let cashPayments = 0;
    let upiPayments = 0;
    let cardPayments = 0;
    let otherPayments = 0;

    for (const p of payments) {
      const method = (p.payment_method || '').toUpperCase();
      const pAmt = Number(p.amount || 0);
      if (method === 'CASH') cashPayments += pAmt;
      else if (method === 'UPI') upiPayments += pAmt;
      else if (method === 'CARD') cardPayments += pAmt;
      else otherPayments += pAmt;
    }

    const totalCollected = roundCurrency(cashPayments + upiPayments + cardPayments + otherPayments);

    // Bill totals
    let grandTotalInvoiced = 0;
    let subtotalInvoiced = 0;
    let discountsGiven = 0;
    let taxCollected = 0;
    let outstandingBalance = 0;

    for (const b of bills) {
      grandTotalInvoiced += Number(b.grand_total || 0);
      subtotalInvoiced += Number(b.subtotal || 0);
      discountsGiven += Number(b.discount_amount || 0);
      taxCollected += (Number(b.cgst_amount || 0) + Number(b.sgst_amount || 0));
      const paid = Number(b.paid_amount || 0);
      const gTot = Number(b.grand_total || 0);
      if (b.status === 'UNPAID' || b.status === 'PARTIALLY_PAID') {
        outstandingBalance += Math.max(0, gTot - paid);
      }
    }

    // Warnings & Safety Checks
    const activeSessions = all("SELECT es.id, s.name as station_name FROM entertainment_sessions es JOIN stations s ON es.station_id = s.id WHERE es.status IN ('RUNNING', 'PAUSED')");
    const unpaidBills = bills.filter(b => b.status === 'UNPAID' || b.status === 'PARTIALLY_PAID');

    const warnings = [];
    if (activeSessions.length > 0) {
      warnings.push({
        type: 'ACTIVE_SESSIONS',
        count: activeSessions.length,
        message: `${activeSessions.length} active gaming session(s) are currently running (${activeSessions.map(s => s.station_name).join(', ')}). Stop or complete them before closing.`
      });
    }
    if (unpaidBills.length > 0) {
      warnings.push({
        type: 'UNPAID_BILLS',
        count: unpaidBills.length,
        message: `${unpaidBills.length} bill(s) have pending balances totaling ₹${roundCurrency(outstandingBalance)}.`
      });
    }

    const openingFloat = Number(day.opening_float || 0);
    const expectedCashInDrawer = roundCurrency(openingFloat + cashPayments);

    res.json({
      success: true,
      businessDay: day,
      summary: {
        billsCount: bills.length,
        entertainment: {
          revenue: roundCurrency(entertainmentRevenue),
          minutes: Math.round(entertainmentMinutes),
          hours: roundCurrency(entertainmentMinutes / 60)
        },
        cafe: {
          revenue: roundCurrency(cafeRevenue),
          itemsCount: cafeItemsSold
        },
        accessories: {
          revenue: roundCurrency(accessoriesRevenue),
          quantity: accessoriesQty
        },
        otherRevenue: roundCurrency(otherRevenue),
        payments: {
          cash: roundCurrency(cashPayments),
          upi: roundCurrency(upiPayments),
          card: roundCurrency(cardPayments),
          other: roundCurrency(otherPayments),
          totalCollected
        },
        financials: {
          subtotal: roundCurrency(subtotalInvoiced),
          discounts: roundCurrency(discountsGiven),
          taxes: roundCurrency(taxCollected),
          grandTotal: roundCurrency(grandTotalInvoiced),
          outstandingBalance: roundCurrency(outstandingBalance)
        },
        cashReconciliation: {
          openingFloat: roundCurrency(openingFloat),
          cashSales: roundCurrency(cashPayments),
          expectedCash: expectedCashInDrawer
        },
        warnings,
        canCloseSafely: activeSessions.length === 0
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business-day/close
router.post('/close', authenticateToken, (req, res) => {
  try {
    const activeDay = get("SELECT * FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    if (!activeDay) {
      return res.status(400).json({ success: false, error: 'No active open business day found to close.' });
    }

    const {
      actualCash = 0,
      notes = '',
      overrideWarnings = false
    } = req.body;

    const actualCashNum = Number(actualCash);
    if (isNaN(actualCashNum) || actualCashNum < 0) {
      return res.status(400).json({ success: false, error: 'Valid closing cash count is required.' });
    }

    // Safety checks
    const activeSessions = all("SELECT id FROM entertainment_sessions WHERE status IN ('RUNNING', 'PAUSED')");
    if (activeSessions.length > 0 && !overrideWarnings) {
      return res.status(400).json({
        success: false,
        error: `Cannot close business day while ${activeSessions.length} session(s) are actively running. Stop sessions first or confirm warning override.`,
        hasActiveSessions: true
      });
    }

    // Re-compute financial snapshot
    const bills = all(`
      SELECT * FROM bills
      WHERE (business_day_id = ? OR (business_day_id IS NULL AND created_at >= ?))
        AND status != 'VOID'
    `, [activeDay.id, activeDay.opened_at]);

    const billIds = bills.map(b => b.id);
    let payments = [];
    if (billIds.length > 0) {
      const placeholders = billIds.map(() => '?').join(',');
      payments = all(`SELECT * FROM payments WHERE bill_id IN (${placeholders})`, billIds);
    }

    let cashSales = 0;
    for (const p of payments) {
      if ((p.payment_method || '').toUpperCase() === 'CASH') {
        cashSales += Number(p.amount || 0);
      }
    }

    const openingFloat = Number(activeDay.opening_float || 0);
    const expectedCash = roundCurrency(openingFloat + cashSales);
    const cashDifference = roundCurrency(actualCashNum - expectedCash);

    const istTime = getISTDateTimeString();
    const summaryData = {
      closedByUserId: req.user?.id || 1,
      actualCash: actualCashNum,
      expectedCash,
      cashDifference,
      openingFloat,
      cashSales,
      billsCount: bills.length,
      timestampIST: istTime
    };

    transaction(() => {
      // 1. Link unlinked bills and sessions to this business day
      if (billIds.length > 0) {
        const placeholders = billIds.map(() => '?').join(',');
        run(`UPDATE bills SET business_day_id = ? WHERE id IN (${placeholders})`, [activeDay.id, ...billIds]);
        run(`UPDATE payments SET business_day_id = ? WHERE bill_id IN (${placeholders})`, [activeDay.id, ...billIds]);
      }
      run(`UPDATE entertainment_sessions SET business_day_id = ? WHERE created_at >= ? AND business_day_id IS NULL`, [activeDay.id, activeDay.opened_at]);

      // 2. Mark business day CLOSED
      run(`
        UPDATE business_days
        SET status = 'CLOSED',
            closed_at = CURRENT_TIMESTAMP,
            closed_at_ist = ?,
            closed_by = ?,
            closing_cash_actual = ?,
            closing_cash_expected = ?,
            cash_difference = ?,
            summary_json = ?,
            notes = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [
        istTime,
        req.user?.id || 1,
        actualCashNum,
        expectedCash,
        cashDifference,
        JSON.stringify(summaryData),
        notes,
        activeDay.id
      ]);
    });

    recordAudit({
      userId: req.user?.id,
      action: 'CLOSE_BUSINESS_DAY',
      entityType: 'BUSINESS_DAY',
      entityId: activeDay.id,
      newValues: summaryData,
      req
    });

    // Cloud reporting optimization: Push exactly 1 daily summary document to Firestore
    uploadDailySummary(activeDay.business_date, summaryData).catch(e => {
      console.warn('[BUSINESS DAY] Non-blocking notice uploading daily summary:', e.message);
    });

    forceSave();
    const closedDay = get('SELECT * FROM business_days WHERE id = ?', [activeDay.id]);
    res.json({
      success: true,
      businessDay: closedDay,
      summary: summaryData
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/business-day/history
router.get('/history', (req, res) => {
  try {
    const history = all(`
      SELECT bd.*, u_open.name as opened_by_name, u_close.name as closed_by_name
      FROM business_days bd
      LEFT JOIN users u_open ON bd.opened_by = u_open.id
      LEFT JOIN users u_close ON bd.closed_by = u_close.id
      ORDER BY bd.id DESC
      LIMIT 50
    `);
    res.json({ success: true, history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/business-day/:id
router.get('/:id', (req, res) => {
  try {
    const day = get(`
      SELECT bd.*, u_open.name as opened_by_name, u_close.name as closed_by_name
      FROM business_days bd
      LEFT JOIN users u_open ON bd.opened_by = u_open.id
      LEFT JOIN users u_close ON bd.closed_by = u_close.id
      WHERE bd.id = ?
    `, [req.params.id]);

    if (!day) return res.status(404).json({ success: false, error: 'Business day not found.' });
    res.json({ success: true, businessDay: day });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
