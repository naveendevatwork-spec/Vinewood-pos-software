const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');

// ==========================================
// MERCHANDISE CATEGORIES
// ==========================================

// GET /api/merchandise/categories
router.get('/categories', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const sql = `
    SELECT c.*,
           (SELECT COUNT(*) FROM merchandise_products WHERE category_id = c.id AND is_archived = 0) as active_products_count
    FROM merchandise_categories c
    ${includeArchived ? '' : 'WHERE c.is_archived = 0'}
    ORDER BY c.display_order ASC, c.id ASC
  `;
  const categories = all(sql);
  res.json({ success: true, categories });
});

// POST /api/merchandise/categories (Create Category)
router.post('/categories', authenticateToken, (req, res) => {
  const { name, description = '', display_order = 0 } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: 'Category name is required.' });
  }

  const result = run(`
    INSERT INTO merchandise_categories (name, description, display_order)
    VALUES (?, ?, ?)
  `, [name.trim(), description.trim(), Number(display_order) || 0]);

  forceSave();
  const created = get('SELECT * FROM merchandise_categories WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, category: created });
});

// PUT /api/merchandise/categories/:id (Update Category)
router.put('/categories/:id', authenticateToken, (req, res) => {
  const catId = Number(req.params.id);
  const existing = get('SELECT * FROM merchandise_categories WHERE id = ?', [catId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Category not found.' });

  const { name, description, display_order, is_archived } = req.body;

  run(`
    UPDATE merchandise_categories
    SET name = COALESCE(?, name),
        description = COALESCE(?, description),
        display_order = COALESCE(?, display_order),
        is_archived = COALESCE(?, is_archived)
    WHERE id = ?
  `, [
    name ? name.trim() : null,
    description !== undefined ? description.trim() : null,
    display_order !== undefined ? Number(display_order) : null,
    is_archived !== undefined ? (is_archived ? 1 : 0) : null,
    catId
  ]);

  forceSave();
  const updated = get('SELECT * FROM merchandise_categories WHERE id = ?', [catId]);
  res.json({ success: true, category: updated });
});

// DELETE /api/merchandise/categories/:id (Archive Category)
router.delete('/categories/:id', authenticateToken, (req, res) => {
  const catId = Number(req.params.id);
  run('UPDATE merchandise_categories SET is_archived = 1 WHERE id = ?', [catId]);
  forceSave();
  res.json({ success: true, message: 'Category archived.' });
});

// ==========================================
// MERCHANDISE PRODUCTS
// ==========================================

// GET /api/merchandise/products
router.get('/products', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const categoryId = req.query.category_id;
  const search = req.query.search;

  let sql = `
    SELECT p.*, c.name as category_name
    FROM merchandise_products p
    LEFT JOIN merchandise_categories c ON p.category_id = c.id
    WHERE 1=1
  `;
  const params = [];

  if (!includeArchived) {
    sql += ' AND p.is_archived = 0';
  }
  if (categoryId) {
    sql += ' AND p.category_id = ?';
    params.push(categoryId);
  }
  if (search && search.trim()) {
    sql += ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)';
    const q = `%${search.trim()}%`;
    params.push(q, q, q);
  }

  sql += ' ORDER BY p.id DESC';
  const products = all(sql, params);
  res.json({ success: true, products });
});

// POST /api/merchandise/products (Create Product)
router.post('/products', authenticateToken, (req, res) => {
  const {
    category_id = null,
    name,
    sku = '',
    barcode = '',
    description = '',
    price,
    cost_price = 0,
    tax_rate = 0,
    track_inventory = 0,
    current_stock = 0,
    low_stock_threshold = 5,
    is_active = 1
  } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: 'Product name is required.' });
  }
  if (price === undefined || isNaN(Number(price)) || Number(price) < 0) {
    return res.status(400).json({ success: false, error: 'Valid selling price (₹ >= 0) is required.' });
  }

  const result = run(`
    INSERT INTO merchandise_products (
      category_id, name, sku, barcode, description, price, cost_price,
      tax_rate, track_inventory, current_stock, low_stock_threshold, is_active, is_archived
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `, [
    category_id ? Number(category_id) : null,
    name.trim(),
    sku ? sku.trim() : null,
    barcode ? barcode.trim() : null,
    description ? description.trim() : null,
    Number(price),
    Number(cost_price) || 0,
    Number(tax_rate) || 0,
    track_inventory ? 1 : 0,
    track_inventory ? (Number(current_stock) || 0) : 0,
    Number(low_stock_threshold) || 5,
    is_active !== undefined ? (is_active ? 1 : 0) : 1
  ]);

  forceSave();
  const created = get('SELECT * FROM merchandise_products WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, product: created });
});

// PUT /api/merchandise/products/:id (Update Product)
router.put('/products/:id', authenticateToken, (req, res) => {
  const prodId = Number(req.params.id);
  const existing = get('SELECT * FROM merchandise_products WHERE id = ?', [prodId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Merchandise product not found.' });

  const {
    category_id,
    name,
    sku,
    barcode,
    description,
    price,
    cost_price,
    tax_rate,
    track_inventory,
    current_stock,
    low_stock_threshold,
    is_active,
    is_archived
  } = req.body;

  run(`
    UPDATE merchandise_products
    SET category_id = COALESCE(?, category_id),
        name = COALESCE(?, name),
        sku = COALESCE(?, sku),
        barcode = COALESCE(?, barcode),
        description = COALESCE(?, description),
        price = COALESCE(?, price),
        cost_price = COALESCE(?, cost_price),
        tax_rate = COALESCE(?, tax_rate),
        track_inventory = COALESCE(?, track_inventory),
        current_stock = COALESCE(?, current_stock),
        low_stock_threshold = COALESCE(?, low_stock_threshold),
        is_active = COALESCE(?, is_active),
        is_archived = COALESCE(?, is_archived),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    category_id !== undefined ? (category_id ? Number(category_id) : null) : null,
    name ? name.trim() : null,
    sku !== undefined ? (sku ? sku.trim() : null) : null,
    barcode !== undefined ? (barcode ? barcode.trim() : null) : null,
    description !== undefined ? description.trim() : null,
    price !== undefined ? Number(price) : null,
    cost_price !== undefined ? Number(cost_price) : null,
    tax_rate !== undefined ? Number(tax_rate) : null,
    track_inventory !== undefined ? (track_inventory ? 1 : 0) : null,
    current_stock !== undefined ? Number(current_stock) : null,
    low_stock_threshold !== undefined ? Number(low_stock_threshold) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    is_archived !== undefined ? (is_archived ? 1 : 0) : null,
    prodId
  ]);

  forceSave();
  const updated = get('SELECT * FROM merchandise_products WHERE id = ?', [prodId]);
  res.json({ success: true, product: updated });
});

// POST /api/merchandise/products/:id/archive (Archive Product)
router.post('/products/:id/archive', authenticateToken, (req, res) => {
  const prodId = Number(req.params.id);
  run('UPDATE merchandise_products SET is_archived = 1, is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [prodId]);
  forceSave();
  res.json({ success: true, message: 'Product archived.' });
});

// POST /api/merchandise/products/:id/stock (Adjust stock quantity)
router.post('/products/:id/stock', authenticateToken, (req, res) => {
  const prodId = Number(req.params.id);
  const existing = get('SELECT * FROM merchandise_products WHERE id = ?', [prodId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Product not found.' });

  const { delta, newStock, reason = 'Manual stock adjustment' } = req.body;
  let updatedStock = existing.current_stock || 0;

  if (newStock !== undefined) {
    updatedStock = Math.max(0, Number(newStock));
  } else if (delta !== undefined) {
    updatedStock = Math.max(0, updatedStock + Number(delta));
  }

  run('UPDATE merchandise_products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [updatedStock, prodId]);
  forceSave();

  res.json({ success: true, currentStock: updatedStock });
});

module.exports = router;
