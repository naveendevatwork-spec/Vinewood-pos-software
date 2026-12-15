const express = require('express');
const router = express.Router();
const { all, get, run, transaction, forceSave } = require('../db/database');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { enqueueOutbox } = require('../services/cloudSyncEngine');

// GET /api/cafe/categories
router.get('/categories', (req, res) => {
  const categories = all('SELECT * FROM cafe_categories WHERE is_archived = 0 ORDER BY display_order ASC');
  res.json({ success: true, categories });
});

// GET /api/cafe/products (Full menu with modifier groups, variants, and stock)
router.get('/products', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const categoryId = req.query.category_id;

  let sql = `
    SELECT p.*, c.name as category_name, i.current_stock, i.low_stock_threshold
    FROM products p
    JOIN cafe_categories c ON p.category_id = c.id
    LEFT JOIN inventory i ON p.id = i.product_id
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

  sql += ' ORDER BY p.display_order ASC, p.id ASC';
  const products = all(sql, params);

  // Fetch all modifier groups and options
  const modGroups = all('SELECT * FROM modifier_groups WHERE is_active = 1 ORDER BY display_order ASC');
  const modOptions = all('SELECT * FROM modifiers WHERE is_active = 1 ORDER BY display_order ASC');
  const pLinks = all('SELECT * FROM product_modifier_groups');
  const variants = all('SELECT * FROM product_variants WHERE is_active = 1');

  // Nest modifiers under products
  const populated = products.map(prod => {
    const linkedGroupIds = pLinks.filter(l => l.product_id === prod.id).map(l => l.modifier_group_id);
    const groups = modGroups.filter(g => linkedGroupIds.includes(g.id)).map(g => ({
      ...g,
      options: modOptions.filter(o => o.group_id === g.id)
    }));

    return {
      ...prod,
      modifierGroups: groups,
      variants: variants.filter(v => v.product_id === prod.id)
    };
  });

  res.json({ success: true, products: populated });
});

// POST /api/cafe/products (Create product)
router.post('/products', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const {
    category_id, name, sku, price, cost_price = 0, tax_rate = 5.0,
    gst_rate = 5.0, hsn_sac = '996331', kitchen_station = 'BAR',
    track_inventory = 0, initial_stock = 0, low_stock_threshold = 10,
    modifier_group_ids = []
  } = req.body;

  if (!category_id || !name || price === undefined) {
    return res.status(400).json({ success: false, error: 'Category, name, and price are required.' });
  }

  const result = transaction(() => {
    const resProd = run(`
      INSERT INTO products (
        category_id, name, sku, price, cost_price, tax_rate, gst_rate,
        hsn_sac, kitchen_station, track_inventory, is_available
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `, [category_id, name, sku || null, price, cost_price, tax_rate, gst_rate, hsn_sac, kitchen_station, track_inventory ? 1 : 0]);

    const prodId = resProd.lastInsertRowid;

    // Link modifier groups
    if (Array.isArray(modifier_group_ids)) {
      for (const gid of modifier_group_ids) {
        run('INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES (?, ?)', [prodId, gid]);
      }
    }

    // Initialize inventory record
    if (track_inventory) {
      run(`
        INSERT INTO inventory (product_id, current_stock, opening_stock, low_stock_threshold)
        VALUES (?, ?, ?, ?)
      `, [prodId, initial_stock, initial_stock, low_stock_threshold]);
    }

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name,
      action: 'CREATE_PRODUCT',
      entityType: 'PRODUCT',
      entityId: prodId,
      newValues: { name, price, sku },
      req
    });

    forceSave();
    try { enqueueOutbox('PRODUCT', prodId); } catch (e) {}
    return prodId;
  });

  res.json({ success: true, productId: result });
});

// PUT /api/cafe/products/:id (Edit product)
router.put('/products/:id', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const prodId = req.params.id;
  const existing = get('SELECT * FROM products WHERE id = ?', [prodId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Product not found.' });

  const {
    category_id, name, sku, price, cost_price, tax_rate, gst_rate,
    hsn_sac, kitchen_station, track_inventory, is_available,
    modifier_group_ids
  } = req.body;

  transaction(() => {
    run(`
      UPDATE products
      SET category_id = COALESCE(?, category_id),
          name = COALESCE(?, name),
          sku = COALESCE(?, sku),
          price = COALESCE(?, price),
          cost_price = COALESCE(?, cost_price),
          tax_rate = COALESCE(?, tax_rate),
          gst_rate = COALESCE(?, gst_rate),
          hsn_sac = COALESCE(?, hsn_sac),
          kitchen_station = COALESCE(?, kitchen_station),
          track_inventory = COALESCE(?, track_inventory),
          is_available = COALESCE(?, is_available),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      category_id, name, sku, price, cost_price, tax_rate, gst_rate,
      hsn_sac, kitchen_station, track_inventory, is_available, prodId
    ]);

    if (Array.isArray(modifier_group_ids)) {
      run('DELETE FROM product_modifier_groups WHERE product_id = ?', [prodId]);
      for (const gid of modifier_group_ids) {
        run('INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES (?, ?)', [prodId, gid]);
      }
    }

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.name,
      action: 'UPDATE_PRODUCT',
      entityType: 'PRODUCT',
      entityId: prodId,
      oldValues: existing,
      newValues: req.body,
      req
    });

    forceSave();
    try { enqueueOutbox('PRODUCT', prodId); } catch (e) {}
  });

  res.json({ success: true });
});

// POST /api/cafe/products/:id/archive
router.post('/products/:id/archive', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const prodId = req.params.id;
  run('UPDATE products SET is_archived = 1, is_available = 0 WHERE id = ?', [prodId]);
  recordAudit({
    userId: req.user?.id,
    action: 'ARCHIVE_PRODUCT',
    entityType: 'PRODUCT',
    entityId: prodId,
    req
  });
  forceSave();
  try { enqueueOutbox('PRODUCT', prodId); } catch (e) {}
  res.json({ success: true });
});

// GET /api/cafe/modifiers
router.get('/modifiers', (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const groupWhere = includeArchived ? '' : 'WHERE is_active = 1';
  const optionWhere = includeArchived ? '' : 'WHERE is_active = 1';

  const groups = all(`SELECT * FROM modifier_groups ${groupWhere} ORDER BY display_order ASC, id ASC`);
  const options = all(`SELECT * FROM modifiers ${optionWhere} ORDER BY display_order ASC, id ASC`);
  const pLinks = all('SELECT * FROM product_modifier_groups');

  const nested = groups.map(g => ({
    ...g,
    linked_products_count: pLinks.filter(l => l.modifier_group_id === g.id).length,
    options: options.filter(o => o.group_id === g.id)
  }));

  res.json({ success: true, modifierGroups: nested });
});

// POST /api/cafe/modifiers/groups
router.post('/modifiers/groups', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const { name, description = '', selection_type = 'SINGLE', min_selections = 0, max_selections = 1, is_mandatory = 0, display_order = 0 } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ success: false, error: 'Customisation group name is required.' });

  const r = run(`
    INSERT INTO modifier_groups (name, description, selection_type, min_selections, max_selections, is_mandatory, display_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `, [name.trim(), description.trim(), selection_type, Number(min_selections) || 0, Number(max_selections) || 1, is_mandatory ? 1 : 0, Number(display_order) || 0]);

  forceSave();
  const created = get('SELECT * FROM modifier_groups WHERE id = ?', [r.lastInsertRowid]);
  res.json({ success: true, groupId: r.lastInsertRowid, group: created });
});

// PUT /api/cafe/modifiers/groups/:id
router.put('/modifiers/groups/:id', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const groupId = req.params.id;
  const existing = get('SELECT * FROM modifier_groups WHERE id = ?', [groupId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Customisation group not found.' });

  const { name, description, selection_type, min_selections, max_selections, is_mandatory, display_order, is_active } = req.body;

  run(`
    UPDATE modifier_groups
    SET name = COALESCE(?, name),
        description = COALESCE(?, description),
        selection_type = COALESCE(?, selection_type),
        min_selections = COALESCE(?, min_selections),
        max_selections = COALESCE(?, max_selections),
        is_mandatory = COALESCE(?, is_mandatory),
        display_order = COALESCE(?, display_order),
        is_active = COALESCE(?, is_active)
    WHERE id = ?
  `, [
    name ? name.trim() : null,
    description !== undefined ? description.trim() : null,
    selection_type || null,
    min_selections !== undefined ? Number(min_selections) : null,
    max_selections !== undefined ? Number(max_selections) : null,
    is_mandatory !== undefined ? (is_mandatory ? 1 : 0) : null,
    display_order !== undefined ? Number(display_order) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    groupId
  ]);

  forceSave();
  const updated = get('SELECT * FROM modifier_groups WHERE id = ?', [groupId]);
  res.json({ success: true, group: updated });
});

// DELETE /api/cafe/modifiers/groups/:id (Archive group)
router.delete('/modifiers/groups/:id', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const groupId = req.params.id;
  run('UPDATE modifier_groups SET is_active = 0 WHERE id = ?', [groupId]);
  forceSave();
  res.json({ success: true, message: 'Customisation group archived.' });
});

// POST /api/cafe/modifiers/groups/:id/restore
router.post('/modifiers/groups/:id/restore', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const groupId = req.params.id;
  run('UPDATE modifier_groups SET is_active = 1 WHERE id = ?', [groupId]);
  forceSave();
  res.json({ success: true, message: 'Customisation group restored.' });
});

// POST /api/cafe/modifiers/options
router.post('/modifiers/options', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const { group_id, name, price = 0, cost_price = 0, is_default = 0, display_order = 0 } = req.body;
  if (!group_id || !name || !name.trim()) return res.status(400).json({ success: false, error: 'Group ID and option name are required.' });

  const numPrice = Number(price);
  if (isNaN(numPrice) || numPrice < 0) return res.status(400).json({ success: false, error: 'Valid price (₹ >= 0) is required.' });

  const r = run(`
    INSERT INTO modifiers (group_id, name, price, cost_price, is_default, display_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `, [Number(group_id), name.trim(), numPrice, Number(cost_price) || 0, is_default ? 1 : 0, Number(display_order) || 0]);

  forceSave();
  const created = get('SELECT * FROM modifiers WHERE id = ?', [r.lastInsertRowid]);
  res.json({ success: true, optionId: r.lastInsertRowid, option: created });
});

// PUT /api/cafe/modifiers/options/:id
router.put('/modifiers/options/:id', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const optionId = req.params.id;
  const existing = get('SELECT * FROM modifiers WHERE id = ?', [optionId]);
  if (!existing) return res.status(404).json({ success: false, error: 'Option not found.' });

  const { name, price, cost_price, is_default, display_order, is_active } = req.body;

  const numPrice = price !== undefined ? Number(price) : existing.price;
  if (isNaN(numPrice) || numPrice < 0) return res.status(400).json({ success: false, error: 'Valid price (₹ >= 0) is required.' });

  run(`
    UPDATE modifiers
    SET name = COALESCE(?, name),
        price = ?,
        cost_price = COALESCE(?, cost_price),
        is_default = COALESCE(?, is_default),
        display_order = COALESCE(?, display_order),
        is_active = COALESCE(?, is_active)
    WHERE id = ?
  `, [
    name ? name.trim() : null,
    numPrice,
    cost_price !== undefined ? Number(cost_price) : null,
    is_default !== undefined ? (is_default ? 1 : 0) : null,
    display_order !== undefined ? Number(display_order) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    optionId
  ]);

  forceSave();
  const updated = get('SELECT * FROM modifiers WHERE id = ?', [optionId]);
  res.json({ success: true, option: updated });
});

// DELETE /api/cafe/modifiers/options/:id
router.delete('/modifiers/options/:id', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const optionId = req.params.id;
  run('UPDATE modifiers SET is_active = 0 WHERE id = ?', [optionId]);
  forceSave();
  res.json({ success: true, message: 'Option archived.' });
});

// POST /api/cafe/modifiers/options/:id/restore
router.post('/modifiers/options/:id/restore', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const optionId = req.params.id;
  run('UPDATE modifiers SET is_active = 1 WHERE id = ?', [optionId]);
  forceSave();
  res.json({ success: true, message: 'Option restored.' });
});

// ==========================================
// PRODUCT-MODIFIER LINKING & UNLINKING
// ==========================================

// POST /api/cafe/products/:id/modifiers/link (Link a modifier group to product)
router.post('/products/:id/modifiers/link', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const prodId = Number(req.params.id);
  const groupId = Number(req.body.modifierGroupId || req.body.groupId || req.body.group_id);
  if (!groupId) return res.status(400).json({ success: false, error: 'Customisation group ID is required.' });

  run('INSERT OR IGNORE INTO product_modifier_groups (product_id, modifier_group_id) VALUES (?, ?)', [prodId, groupId]);
  forceSave();
  res.json({ success: true, message: 'Customisation linked to menu item.' });
});

// DELETE /api/cafe/products/:id/modifiers/:groupId (Unlink a modifier group from product)
router.delete('/products/:id/modifiers/:groupId', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const prodId = Number(req.params.id);
  const groupId = Number(req.params.groupId);

  run('DELETE FROM product_modifier_groups WHERE product_id = ? AND modifier_group_id = ?', [prodId, groupId]);
  forceSave();
  res.json({ success: true, message: 'Customisation unlinked from menu item without deleting the underlying option.' });
});

// PUT /api/cafe/products/:id/modifiers (Sync all modifier groups for product)
router.put('/products/:id/modifiers', authenticateToken, requirePermission('cafe.manage'), (req, res) => {
  const prodId = Number(req.params.id);
  const groupIds = Array.isArray(req.body.modifierGroupIds) ? req.body.modifierGroupIds : [];

  transaction(() => {
    run('DELETE FROM product_modifier_groups WHERE product_id = ?', [prodId]);
    for (const gid of groupIds) {
      run('INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES (?, ?)', [prodId, Number(gid)]);
    }
  });

  forceSave();
  res.json({ success: true, message: 'Product customisations updated.' });
});


// GET /api/cafe/inventory
router.get('/inventory', (req, res) => {
  const items = all(`
    SELECT i.*, p.name as product_name, p.sku, c.name as category_name
    FROM inventory i
    JOIN products p ON i.product_id = p.id
    JOIN cafe_categories c ON p.category_id = c.id
    WHERE p.is_archived = 0
    ORDER BY i.current_stock ASC
  `);

  const history = all(`
    SELECT st.*, p.name as product_name, u.name as authorized_by_name
    FROM stock_transactions st
    JOIN products p ON st.product_id = p.id
    LEFT JOIN users u ON st.authorized_by = u.id
    ORDER BY st.created_at DESC LIMIT 50
  `);

  res.json({ success: true, inventory: items, history });
});

// POST /api/cafe/inventory/adjust
router.post('/inventory/adjust', authenticateToken, requirePermission('inventory.manage'), (req, res) => {
  const { product_id, transaction_type, quantity, reason } = req.body;
  if (!product_id || !transaction_type || quantity === undefined || !reason) {
    return res.status(400).json({ success: false, error: 'Product, transaction type, quantity, and reason are required.' });
  }

  const inv = get('SELECT * FROM inventory WHERE product_id = ?', [product_id]);
  if (!inv) return res.status(404).json({ success: false, error: 'Inventory record not found.' });

  const qtyNum = Number(quantity);
  const newStock = Math.max(0, inv.current_stock + qtyNum);

  run('UPDATE inventory SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE product_id = ?', [newStock, product_id]);
  run(`
    INSERT INTO stock_transactions (product_id, transaction_type, quantity, previous_stock, new_stock, reason, authorized_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [product_id, transaction_type, qtyNum, inv.current_stock, newStock, reason, req.user?.id]);

  recordAudit({
    userId: req.user?.id,
    action: 'INVENTORY_ADJUSTMENT',
    entityType: 'INVENTORY',
    entityId: product_id,
    oldValues: { stock: inv.current_stock },
    newValues: { stock: newStock, delta: qtyNum, type: transaction_type },
    reason,
    req
  });

  forceSave();
  try { enqueueOutbox('PRODUCT', product_id); } catch (e) {}
  res.json({ success: true, newStock });
});

module.exports = router;
