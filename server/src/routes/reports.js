const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave, roundCurrency } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');

// GET /api/reports/dashboard (Executive KPIs)
router.get('/dashboard', (req, res) => {
  // 1. Today's sales & completed orders
  const todaySales = get(`
    SELECT COUNT(DISTINCT b.id) as total_orders,
           COALESCE(SUM(b.paid_amount), COALESCE(SUM(b.grand_total), 0)) as total_revenue,
           COALESCE(SUM(b.discount_total), 0) as total_discounts,
           COALESCE(SUM(b.cgst_amount + b.sgst_amount), 0) as total_tax
    FROM bills b
    WHERE b.status IN ('PAID', 'PARTIALLY_PAID')
      AND (
        date(b.updated_at, 'localtime') = date('now', 'localtime')
        OR date(b.created_at, 'localtime') = date('now', 'localtime')
        OR date(b.created_at) = date('now')
        OR EXISTS (
          SELECT 1 FROM payments p 
          WHERE p.bill_id = b.id 
            AND (date(p.created_at, 'localtime') = date('now', 'localtime') OR date(p.created_at) = date('now'))
        )
      )
  `);

  // 2. Breakdown by category today
  const cafeRevenue = get(`
    SELECT COALESCE(SUM(bi.total_amount), 0) as revenue
    FROM bill_items bi
    JOIN bills b ON bi.bill_id = b.id
    WHERE bi.item_type = 'CAFE'
      AND b.status IN ('PAID', 'PARTIALLY_PAID')
      AND (
        date(b.updated_at, 'localtime') = date('now', 'localtime')
        OR date(b.created_at, 'localtime') = date('now', 'localtime')
        OR date(b.created_at) = date('now')
      )
  `);

  const entertainmentRevenue = get(`
    SELECT COALESCE(SUM(bi.total_amount), 0) as revenue
    FROM bill_items bi
    JOIN bills b ON bi.bill_id = b.id
    WHERE bi.item_type IN ('ENTERTAINMENT', 'ADDON')
      AND b.status IN ('PAID', 'PARTIALLY_PAID')
      AND (
        date(b.updated_at, 'localtime') = date('now', 'localtime')
        OR date(b.created_at, 'localtime') = date('now', 'localtime')
        OR date(b.created_at) = date('now')
      )
  `);

  // 3. Station Occupancy
  const stationsCount = get(`
    SELECT
      COUNT(*) as total_stations,
      SUM(CASE WHEN status IN ('RUNNING', 'PAUSED') THEN 1 ELSE 0 END) as occupied_stations,
      SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) as available_stations,
      SUM(CASE WHEN status = 'MAINTENANCE' THEN 1 ELSE 0 END) as maintenance_stations
    FROM stations
    WHERE is_archived = 0
  `);

  // 4. Low stock items count
  const lowStock = get(`
    SELECT COUNT(*) as low_stock_count
    FROM inventory i
    JOIN products p ON i.product_id = p.id
    WHERE p.is_archived = 0 AND i.current_stock <= i.low_stock_threshold
  `);

  // 5. Active Sessions count
  const activeSessions = get(`
    SELECT COUNT(*) as active_count
    FROM entertainment_sessions
    WHERE status IN ('RUNNING', 'PAUSED')
  `);

  // 6. Customers served today
  const customersToday = get(`
    SELECT COUNT(DISTINCT customer_id) as count
    FROM bills
    WHERE customer_id IS NOT NULL AND date(created_at) = date('now')
  `);

  const avgBill = todaySales.total_orders > 0 
    ? roundCurrency(todaySales.total_revenue / todaySales.total_orders) 
    : 0;

  res.json({
    success: true,
    kpis: {
      todaySales: roundCurrency(todaySales.total_revenue),
      todayOrders: todaySales.total_orders,
      todayDiscounts: roundCurrency(todaySales.total_discounts),
      todayTax: roundCurrency(todaySales.total_tax),
      cafeRevenue: roundCurrency(cafeRevenue.revenue),
      entertainmentRevenue: roundCurrency(entertainmentRevenue.revenue),
      activeSessions: activeSessions.active_count,
      totalStations: stationsCount.total_stations,
      occupiedStations: stationsCount.occupied_stations || 0,
      availableStations: stationsCount.available_stations || 0,
      maintenanceStations: stationsCount.maintenance_stations || 0,
      lowStockCount: lowStock.low_stock_count,
      customersToday: customersToday.count || 0,
      avgBill
    }
  });
});

// GET /api/reports/sales (Historical sales filtered by date)
router.get('/sales', (req, res) => {
  const { startDate, endDate } = req.query;
  let sql = `
    SELECT b.*, c.name as customer_name, u.name as cashier_name
    FROM bills b
    LEFT JOIN customers c ON b.customer_id = c.id
    LEFT JOIN users u ON b.cashier_id = u.id
    WHERE b.status IN ('PAID', 'PARTIALLY_PAID')
  `;
  const params = [];

  if (startDate) {
    sql += ' AND date(b.created_at) >= ?';
    params.push(startDate);
  }
  if (endDate) {
    sql += ' AND date(b.created_at) <= ?';
    params.push(endDate);
  }

  sql += ' ORDER BY b.id DESC';
  const bills = all(sql, params);

  // Aggregation by payment method
  const paymentsByMethod = all(`
    SELECT p.payment_method, SUM(p.amount) as total_amount, COUNT(*) as count
    FROM payments p
    JOIN bills b ON p.bill_id = b.id
    WHERE b.status IN ('PAID', 'PARTIALLY_PAID')
    GROUP BY p.payment_method
  `);

  res.json({ success: true, bills, paymentsByMethod });
});

// GET /api/reports/fetch-cloud-day (Fetch historical business day older than 30 days from cloud on demand)
router.get('/fetch-cloud-day', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ success: false, error: 'date query parameter (YYYY-MM-DD) is required.' });
  try {
    const { fetchOlderHistoryOnDemand } = require('../services/cloudSyncEngine');
    const result = await fetchOlderHistoryOnDemand(date);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/station-utilization (Hours sold, revenue, average duration)
router.get('/station-utilization', (req, res) => {
  const utilization = all(`
    SELECT s.id as station_id, s.name as station_name, s.code,
           sv.name as service_name,
           COUNT(es.id) as total_sessions,
           ROUND(SUM(es.final_amount), 2) as total_revenue,
           ROUND(SUM(CAST((julianday(COALESCE(es.end_time, datetime('now'))) - julianday(es.start_time)) * 24 AS REAL)), 2) as total_hours_played
    FROM stations s
    JOIN services sv ON s.service_id = sv.id
    LEFT JOIN entertainment_sessions es ON s.id = es.station_id AND es.status = 'COMPLETED'
    WHERE s.is_archived = 0
    GROUP BY s.id
    ORDER BY total_revenue DESC
  `);

  res.json({ success: true, utilization });
});

// GET /api/reports/cafe-performance (Top products & gross margins)
router.get('/cafe-performance', (req, res) => {
  const products = all(`
    SELECT p.id, p.name, p.price, p.cost_price, c.name as category_name,
           COALESCE(SUM(bi.quantity), 0) as quantity_sold,
           ROUND(COALESCE(SUM(bi.total_amount), 0), 2) as total_revenue,
           ROUND(COALESCE(SUM(bi.quantity * (bi.unit_price - bi.cost_price)), 0), 2) as estimated_margin
    FROM products p
    JOIN cafe_categories c ON p.category_id = c.id
    LEFT JOIN bill_items bi ON p.id = bi.reference_id AND bi.item_type = 'CAFE'
    WHERE p.is_archived = 0
    GROUP BY p.id
    ORDER BY quantity_sold DESC
  `);

  res.json({ success: true, products });
});

// GET /api/reports/day-closing/summary (Current register balance)
router.get('/day-closing/summary', (req, res) => {
  const closingDate = req.query.date || new Date().toISOString().split('T')[0];

  const sales = get(`
    SELECT COUNT(*) as bills_count,
           COALESCE(SUM(subtotal), 0) as gross_sales,
           COALESCE(SUM(discount_total), 0) as total_discounts,
           COALESCE(SUM(cgst_amount + sgst_amount), 0) as total_tax,
           COALESCE(SUM(grand_total), 0) as net_sales
    FROM bills
    WHERE date(created_at) = ? AND status IN ('PAID', 'PARTIALLY_PAID')
  `, [closingDate]);

  const paymentBreakdown = all(`
    SELECT p.payment_method, COALESCE(SUM(p.amount), 0) as total
    FROM payments p
    JOIN bills b ON p.bill_id = b.id
    WHERE date(b.created_at) = ? AND b.status IN ('PAID', 'PARTIALLY_PAID')
    GROUP BY p.payment_method
  `, [closingDate]);

  const refunds = get(`
    SELECT COALESCE(SUM(amount), 0) as total_refunds
    FROM refunds
    WHERE date(created_at) = ?
  `, [closingDate]);

  const methodMap = {};
  paymentBreakdown.forEach(p => {
    methodMap[p.payment_method] = roundCurrency(p.total);
  });

  const existingClosing = get('SELECT * FROM day_closings WHERE closing_date = ?', [closingDate]);

  res.json({
    success: true,
    summary: {
      closingDate,
      billsCount: sales.bills_count,
      grossSales: roundCurrency(sales.gross_sales),
      totalDiscounts: roundCurrency(sales.total_discounts),
      totalTax: roundCurrency(sales.total_tax),
      netSales: roundCurrency(sales.net_sales),
      totalRefunds: roundCurrency(refunds.total_refunds),
      expectedCash: methodMap['CASH'] || 0,
      totalUpi: methodMap['UPI'] || 0,
      totalCard: methodMap['CARD'] || 0,
      totalOther: (methodMap['BANK_TRANSFER'] || 0) + (methodMap['OTHER'] || 0),
      isClosed: Boolean(existingClosing),
      existingClosing
    }
  });
});

// POST /api/reports/day-closing/close (Submit day closing with cash reconciliation)
router.post('/day-closing/close', authenticateToken, requirePermission('day_closing.manage'), (req, res) => {
  const {
    closing_date,
    actual_cash,
    notes = ''
  } = req.body;

  if (!closing_date || actual_cash === undefined) {
    return res.status(400).json({ success: false, error: 'Closing date and actual cash count are required.' });
  }

  const existing = get('SELECT id, is_locked FROM day_closings WHERE closing_date = ?', [closing_date]);
  if (existing && existing.is_locked) {
    return res.status(400).json({ success: false, error: 'This business day is already closed and locked.' });
  }

  const result = transaction(() => {
    // Compute expected numbers
    const sales = get(`
      SELECT COUNT(*) as bills_count,
             COALESCE(SUM(subtotal), 0) as gross_sales,
             COALESCE(SUM(discount_total), 0) as total_discounts,
             COALESCE(SUM(cgst_amount + sgst_amount), 0) as total_tax,
             COALESCE(SUM(grand_total), 0) as net_sales
      FROM bills
      WHERE date(created_at) = ? AND status IN ('PAID', 'PARTIALLY_PAID')
    `, [closing_date]);

    const paymentBreakdown = all(`
      SELECT p.payment_method, COALESCE(SUM(p.amount), 0) as total
      FROM payments p
      JOIN bills b ON p.bill_id = b.id
      WHERE date(b.created_at) = ? AND b.status IN ('PAID', 'PARTIALLY_PAID')
      GROUP BY p.payment_method
    `, [closing_date]);

    const refunds = get(`
      SELECT COALESCE(SUM(amount), 0) as total_refunds
      FROM refunds
      WHERE date(created_at) = ?
    `, [closing_date]);

    const methodMap = {};
    paymentBreakdown.forEach(p => {
      methodMap[p.payment_method] = roundCurrency(p.total);
    });

    const expectedCash = methodMap['CASH'] || 0;
    const actualCashNum = roundCurrency(Number(actual_cash));
    const cashDiff = roundCurrency(actualCashNum - expectedCash);

    const r = run(`
      INSERT OR REPLACE INTO day_closings (
        closing_date, closed_by, total_bills_count, gross_sales, net_sales,
        total_discounts, total_tax, total_refunds, total_cash_expected,
        total_cash_actual, cash_difference, total_upi, total_card, total_other,
        notes, is_locked
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `, [
      closing_date, req.user?.id, sales.bills_count, roundCurrency(sales.gross_sales), roundCurrency(sales.net_sales),
      roundCurrency(sales.total_discounts), roundCurrency(sales.total_tax), roundCurrency(refunds.total_refunds),
      expectedCash, actualCashNum, cashDiff,
      methodMap['UPI'] || 0, methodMap['CARD'] || 0, (methodMap['BANK_TRANSFER'] || 0) + (methodMap['OTHER'] || 0),
      notes
    ]);

    recordAudit({
      userId: req.user?.id,
      action: 'DAY_CLOSING',
      entityType: 'DAY_CLOSING',
      entityId: r.lastInsertRowid,
      newValues: { closingDate: closing_date, expectedCash, actualCash: actualCashNum, difference: cashDiff },
      reason: notes,
      req
    });

    forceSave();
    return r.lastInsertRowid;
  });

  res.json({ success: true, closingId: result });
});

module.exports = router;
