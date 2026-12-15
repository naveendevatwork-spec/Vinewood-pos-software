const express = require('express');
const router = express.Router();
const { all, get, run } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const {
  createOpenBill,
  addItemToBill,
  getBillById,
  getOpenBills,
  recalculateBill,
  processPayment,
  voidBill,
  processRefund,
  mergeBills,
  updateBillOrderNumber,
  updateBillCustomer,
  removeItemFromBill,
  updateItemQuantity
} = require('../services/billingService');
const { getNextOrderNumber, validateOrderNumber } = require('../services/orderNumberService');
const { enqueueOutbox } = require('../services/cloudSyncEngine');

// GET /api/bills/open-sessions (List active open customer sessions / bills scoped to current business day)
router.get('/open-sessions', (req, res) => {
  try {
    const activeDay = get("SELECT id FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    const filterType = req.query.type ? req.query.type.toUpperCase() : undefined;
    let bills = [];
    if (req.query.allDays === 'true' || !activeDay) {
      bills = getOpenBills(undefined, filterType);
    } else {
      bills = getOpenBills(activeDay.id, filterType);
    }
    res.json({
      success: true,
      bills,
      openBills: bills,
      activeBusinessDayId: activeDay ? activeDay.id : null
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/bills/order-number/next (Get next automatic order number)
router.get('/order-number/next', (req, res) => {
  try {
    const data = getNextOrderNumber();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/bills/order-number/validate (Validate custom order number format and uniqueness)
router.post('/order-number/validate', (req, res) => {
  try {
    const { orderNumber, currentBillId } = req.body;
    const result = validateOrderNumber(orderNumber, currentBillId);
    if (!result.valid) {
      return res.status(400).json({ success: false, error: result.error });
    }
    res.json({ success: true, orderNumber: result.orderNumber });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/bills/history/all (Dedicated endpoint for completed order history)
router.get('/history/all', (req, res) => {
  try {
    const { search, limit = 100 } = req.query;
    let sql = `
      SELECT b.*, c.name as customer_name, c.phone as customer_phone,
             u.name as cashier_name
      FROM bills b
      LEFT JOIN customers c ON b.customer_id = c.id
      LEFT JOIN users u ON b.cashier_id = u.id
      WHERE b.status = 'PAID'
    `;
    const params = [];
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      sql += ' AND (b.invoice_number LIKE ? OR b.order_number LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)';
      params.push(q, q, q, q);
    }
    sql += ' ORDER BY b.updated_at DESC, b.id DESC LIMIT ?';
    params.push(Number(limit));

    const bills = all(sql, params);
    
    // Attach items and payments summary for quick inspection
    const enriched = bills.map(b => {
      const items = all('SELECT * FROM bill_items WHERE bill_id = ?', [b.id]);
      const payments = all('SELECT * FROM payments WHERE bill_id = ?', [b.id]);
      return {
        ...b,
        items,
        payments
      };
    });

    res.json({ success: true, orders: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/bills (Query bills with status / date filter / search)
router.get('/', (req, res) => {
  const { status, limit = 50, date, search } = req.query;
  let sql = `
    SELECT b.*, c.name as customer_name, c.phone as customer_phone,
           t.table_number, u.name as cashier_name
    FROM bills b
    LEFT JOIN customers c ON b.customer_id = c.id
    LEFT JOIN cafe_tables t ON b.table_id = t.id
    LEFT JOIN users u ON b.cashier_id = u.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    if (status === 'OPEN') {
      sql += " AND b.status IN ('UNPAID', 'PARTIALLY_PAID')";
    } else {
      sql += ' AND b.status = ?';
      params.push(status);
    }
  }
  if (date) {
    sql += ' AND date(b.created_at) = ?';
    params.push(date);
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    sql += ' AND (b.invoice_number LIKE ? OR b.order_number LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)';
    params.push(q, q, q, q);
  }

  sql += ' ORDER BY b.id DESC LIMIT ?';
  params.push(Number(limit));

  const bills = all(sql, params);
  res.json({ success: true, bills });
});

// GET /api/bills/tables (Dine-in tables)
router.get('/tables', (req, res) => {
  const tables = all('SELECT * FROM cafe_tables WHERE is_active = 1 ORDER BY table_number ASC');
  res.json({ success: true, tables });
});

// POST /api/bills/open (Start a new open bill)
router.post('/open', authenticateToken, (req, res) => {
  try {
    let { customerId, customerName, name, phone, tableId, billType = 'UNIFIED', notes = '', orderNumber } = req.body;
    const resolvedName = (customerName || name || '').trim();
    const resolvedPhone = (phone || '').trim();

    // Automatically resolve or register ordinary customer if name or phone provided
    if (customerId) {
      if (resolvedName) {
        const curr = get('SELECT id, name, phone FROM customers WHERE id = ?', [customerId]);
        if (curr && (!curr.name || curr.name.startsWith('VW') || curr.name === 'Customer' || (resolvedName && curr.name !== resolvedName))) {
          run('UPDATE customers SET name = ?, phone = COALESCE(?, phone), updated_at = CURRENT_TIMESTAMP WHERE id = ?', [resolvedName, resolvedPhone || null, customerId]);
        }
      }
    } else if (resolvedName || resolvedPhone) {
      let existing = null;
      if (resolvedPhone) {
        existing = get('SELECT id, name FROM customers WHERE phone = ? AND COALESCE(is_deleted, 0) = 0', [resolvedPhone]);
      }
      if (!existing && resolvedName) {
        existing = get('SELECT id, name FROM customers WHERE LOWER(name) = LOWER(?) AND COALESCE(is_deleted, 0) = 0', [resolvedName]);
      }
      if (existing) {
        customerId = existing.id;
        if (resolvedName && (!existing.name || existing.name.startsWith('VW') || existing.name === 'Customer')) {
          run('UPDATE customers SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [resolvedName, customerId]);
        }
      } else {
        const customerNameToUse = resolvedName || (resolvedPhone ? `Customer (${resolvedPhone})` : (orderNumber || 'Customer'));
        const cRes = run('INSERT INTO customers (name, phone, notes) VALUES (?, ?, ?)', [customerNameToUse, resolvedPhone || null, 'Entertainment Customer Basket']);
        customerId = cRes.lastInsertRowid;
        run('INSERT INTO loyalty_accounts (customer_id, points_balance) VALUES (?, 0)', [customerId]);
        try { enqueueOutbox('CUSTOMER', customerId); } catch (e) {}
      }
    }

    const bill = createOpenBill({
      customerId,
      tableId,
      billType,
      notes: notes || (resolvedName ? `Customer: ${resolvedName}` : ''),
      cashierId: req.user?.id,
      orderNumber
    });
    res.json({ success: true, bill });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/bills/:id (Full single bill details with items and payments)
router.get('/:id', (req, res) => {
  const bill = getBillById(req.params.id);
  if (!bill) return res.status(404).json({ success: false, error: 'Bill not found.' });
  res.json({ success: true, bill });
});

// GET /api/bills/:id/spending-breakdown (Itemized spending breakdown for a confirmed or open bill)
router.get('/:id/spending-breakdown', (req, res) => {
  try {
    const bill = getBillById(req.params.id);
    if (!bill) return res.status(404).json({ success: false, error: 'Bill not found.' });
    res.json({ success: true, spendingBreakdown: bill.spendingBreakdown });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/bills/:id/items (Add cafe item, addon or entertainment item, or batch of items)
router.post('/:id/items', authenticateToken, (req, res) => {
  try {
    const billId = req.params.id;
    const itemsList = Array.isArray(req.body) ? req.body : (Array.isArray(req.body.items) ? req.body.items : null);
    if (itemsList && itemsList.length > 0) {
      let updatedBill = null;
      for (const item of itemsList) {
        updatedBill = addItemToBill(billId, item);
      }
      return res.json({ success: true, bill: updatedBill });
    }
    const updatedBill = addItemToBill(billId, req.body);
    res.json({ success: true, bill: updatedBill });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/bills/:id/recalculate (Apply coupon or discount)
router.post('/:id/recalculate', authenticateToken, (req, res) => {
  try {
    const billId = req.params.id;
    const { couponCode, manualDiscount } = req.body;
    recalculateBill(billId, couponCode, manualDiscount);
    const bill = getBillById(billId);
    res.json({ success: true, bill });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/bills/:id/pay (Complete payment)
router.post('/:id/pay', authenticateToken, (req, res) => {
  try {
    const billId = req.params.id;
    const { payments, notes, orderNumber, customerId, manualDiscount, discountTotal } = req.body;
    const updated = processPayment(billId, {
      payments,
      notes,
      cashierId: req.user?.id,
      orderNumber,
      customerId,
      manualDiscount: manualDiscount !== undefined ? manualDiscount : discountTotal
    });
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/bills/:id/customer (Attach or update customer on an open bill)
router.put('/:id/customer', authenticateToken, (req, res) => {
  try {
    const billId = req.params.id;
    const { customerId } = req.body;
    const updated = updateBillCustomer(billId, customerId);
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/bills/:id/order-number (Update order number on an open bill)
router.put('/:id/order-number', authenticateToken, (req, res) => {
  try {
    const billId = req.params.id;
    const { orderNumber } = req.body;
    const updated = updateBillOrderNumber(billId, orderNumber);
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/bills/:id/items/:itemId (Update item quantity on an open bill)
router.put('/:id/items/:itemId', authenticateToken, (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { quantity } = req.body;
    const updated = updateItemQuantity(id, itemId, quantity);
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// DELETE /api/bills/:id/items/:itemId (Remove an item or additional charge from an open bill)
router.delete('/:id/items/:itemId', authenticateToken, (req, res) => {
  try {
    const { id, itemId } = req.params;
    const updated = removeItemFromBill(id, itemId);
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/bills/:id/void (Void bill)
router.post('/:id/void', authenticateToken, requirePermission('pos.void_bill'), (req, res) => {
  try {
    const billId = req.params.id;
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ success: false, error: 'A mandatory void reason is required.' });

    const updated = voidBill(billId, reason, req.user?.id);
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/bills/:id/refund (Process full/partial refund)
router.post('/:id/refund', authenticateToken, requirePermission('pos.refund'), (req, res) => {
  try {
    const billId = req.params.id;
    const { refundType, amount, reason } = req.body;
    if (!amount || !reason) return res.status(400).json({ success: false, error: 'Amount and reason are required.' });

    const updated = processRefund(billId, {
      refundType,
      amount,
      reason,
      authorizedBy: req.user?.id
    });
    res.json({ success: true, bill: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/bills/merge (Merge two bills)
router.post('/merge', authenticateToken, (req, res) => {
  try {
    const { targetBillId, sourceBillId } = req.body;
    if (!targetBillId || !sourceBillId) {
      return res.status(400).json({ success: false, error: 'Target and source bill IDs are required.' });
    }
    const merged = mergeBills(targetBillId, sourceBillId, req.user?.id);
    res.json({ success: true, bill: merged });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
