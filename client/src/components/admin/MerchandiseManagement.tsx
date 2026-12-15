import React, { useState, useEffect } from 'react';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Archive,
  Tag,
  AlertTriangle,
  Boxes,
  Barcode,
  X,
  Check,
  RefreshCw,
  FolderPlus,
  DollarSign,
  TrendingDown
} from 'lucide-react';

interface MerchandiseProduct {
  id: number;
  category_id: number | null;
  category_name?: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  price: number;
  cost_price: number;
  tax_rate: number;
  track_inventory: number;
  current_stock: number;
  low_stock_threshold: number;
  is_active: number;
  is_archived: number;
  created_at: string;
}

interface MerchandiseCategory {
  id: number;
  name: string;
  description: string | null;
  display_order: number;
  is_archived: number;
  active_products_count?: number;
}

export const MerchandiseManagement: React.FC = () => {
  const [products, setProducts] = useState<MerchandiseProduct[]>([]);
  const [categories, setCategories] = useState<MerchandiseCategory[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');

  // Product modal
  const [showProductModal, setShowProductModal] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<MerchandiseProduct | null>(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [price, setPrice] = useState<number>(0);
  const [costPrice, setCostPrice] = useState<number>(0);
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');
  const [taxRate, setTaxRate] = useState<number>(0);
  const [trackInventory, setTrackInventory] = useState<boolean>(false);
  const [currentStock, setCurrentStock] = useState<number>(0);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(5);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [productError, setProductError] = useState<string>('');

  // Category modal
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [categoryError, setCategoryError] = useState('');

  // Stock Adjustment modal
  const [adjustingProduct, setAdjustingProduct] = useState<MerchandiseProduct | null>(null);
  const [stockDelta, setStockDelta] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        fetch('/api/merchandise/products').then(r => r.json()),
        fetch('/api/merchandise/categories').then(r => r.json())
      ]);
      if (pRes.success) setProducts(pRes.products || []);
      if (cRes.success) setCategories(cRes.categories || []);
    } catch (e) {
      console.error('Failed to load merchandise data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setName('');
    setCategoryId(categories[0]?.id || null);
    setPrice(499);
    setCostPrice(250);
    setSku('');
    setBarcode('');
    setDescription('');
    setTaxRate(0);
    setTrackInventory(false);
    setCurrentStock(10);
    setLowStockThreshold(3);
    setIsActive(true);
    setProductError('');
    setShowProductModal(true);
  };

  const handleOpenEditProduct = (p: MerchandiseProduct) => {
    setEditingProduct(p);
    setName(p.name);
    setCategoryId(p.category_id);
    setPrice(Number(p.price) || 0);
    setCostPrice(Number(p.cost_price) || 0);
    setSku(p.sku || '');
    setBarcode(p.barcode || '');
    setDescription(p.description || '');
    setTaxRate(Number(p.tax_rate) || 0);
    setTrackInventory(Boolean(p.track_inventory));
    setCurrentStock(Number(p.current_stock) || 0);
    setLowStockThreshold(Number(p.low_stock_threshold) || 5);
    setIsActive(Boolean(p.is_active));
    setProductError('');
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setProductError('Product name is required.');
      return;
    }
    if (price < 0 || isNaN(price)) {
      setProductError('Valid price is required.');
      return;
    }

    setProductError('');
    try {
      const url = editingProduct
        ? `/api/merchandise/products/${editingProduct.id}`
        : '/api/merchandise/products';
      const method = editingProduct ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category_id: categoryId,
          name: name.trim(),
          sku: sku.trim() || null,
          barcode: barcode.trim() || null,
          description: description.trim() || null,
          price: Number(price),
          cost_price: Number(costPrice) || 0,
          tax_rate: Number(taxRate) || 0,
          track_inventory: trackInventory ? 1 : 0,
          current_stock: trackInventory ? Number(currentStock) || 0 : 0,
          low_stock_threshold: Number(lowStockThreshold) || 5,
          is_active: isActive ? 1 : 0
        })
      }).then(r => r.json());

      if (!res.success) {
        throw new Error(res.error || 'Failed to save product.');
      }

      setShowProductModal(false);
      fetchData();
    } catch (err: any) {
      setProductError(err.message || 'Error saving product.');
    }
  };

  const handleArchiveProduct = async (id: number) => {
    if (!confirm('Archive this merchandise product? It will be removed from Merchandise POS sales, but historical invoices are preserved.')) {
      return;
    }
    try {
      await fetch(`/api/merchandise/products/${id}/archive`, { method: 'POST' });
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      setCategoryError('Category name is required.');
      return;
    }
    setCategoryError('');
    try {
      const res = await fetch('/api/merchandise/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCatName.trim(),
          description: newCatDesc.trim() || null
        })
      }).then(r => r.json());

      if (!res.success) {
        throw new Error(res.error || 'Failed to create category.');
      }

      setShowCategoryModal(false);
      setNewCatName('');
      setNewCatDesc('');
      fetchData();
    } catch (err: any) {
      setCategoryError(err.message || 'Error creating category.');
    }
  };

  const handleSaveStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingProduct) return;
    try {
      await fetch(`/api/merchandise/products/${adjustingProduct.id}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          delta: stockDelta,
          reason: adjustReason.trim() || 'Inventory replenishment'
        })
      });
      setAdjustingProduct(null);
      setStockDelta(0);
      setAdjustReason('');
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesCategory =
      selectedCategoryFilter === 'ALL' ||
      String(p.category_id) === selectedCategoryFilter;
    const matchesSearch =
      !searchTerm ||
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.barcode && p.barcode.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none animate-in fade-in">
      
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
        <div>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 text-[#84353F] flex items-center justify-center font-black">
              <Package className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#2E070F] tracking-tight">
                Merchandise Management
              </h1>
              <p className="text-xs font-semibold text-stone-500">
                Configure physical products, die-cast models, apparel, stock and pricing
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => setShowCategoryModal(true)}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 font-bold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <FolderPlus className="w-4 h-4 text-stone-500" />
            <span>New Category</span>
          </button>
          
          <button
            onClick={handleOpenAddProduct}
            className="px-4 py-2 rounded-xl bg-[#84353F] hover:bg-[#6e2c34] text-white font-bold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Merchandise Product</span>
          </button>
        </div>
      </div>

      {/* FILTER BAR & SEARCH */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Category Pills */}
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0 custom-scroll">
          <button
            onClick={() => setSelectedCategoryFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              selectedCategoryFilter === 'ALL'
                ? 'bg-[#84353F] text-white shadow-xs'
                : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            All Products ({products.length})
          </button>

          {categories.map(c => (
            <button
              key={c.id}
              onClick={() => setSelectedCategoryFilter(String(c.id))}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategoryFilter === String(c.id)
                  ? 'bg-[#84353F] text-white shadow-xs'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search merchandise, SKU, code..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-semibold text-stone-900 focus:outline-none focus:border-[#84353F]"
          />
        </div>
      </div>

      {/* PRODUCTS TABLE / EMPTY STATE */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-20 text-center">
            <RefreshCw className="w-7 h-7 mx-auto text-[#84353F] animate-spin mb-2" />
            <p className="text-xs font-bold text-stone-500">Loading catalog...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center">
              <Package className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#2E070F]">Merchandise Catalog is Empty</h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1">
                No fictional products have been created. Click "Add Merchandise Product" to add real shop items, die-casts, or apparel.
              </p>
            </div>
            <button
              onClick={handleOpenAddProduct}
              className="px-4 py-2 rounded-xl bg-[#84353F] hover:bg-[#6e2c34] text-white text-xs font-bold shadow-xs cursor-pointer inline-flex items-center space-x-1.5"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add First Product</span>
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center text-xs text-stone-400">
            No products match the selected search or category filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider text-[10.5px]">
                  <th className="py-3 px-4">Product Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 font-mono">SKU / Code</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">Cost Price</th>
                  <th className="py-3 px-4">Inventory Status</th>
                  <th className="py-3 px-4 text-center">Active</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 font-medium">
                {filteredProducts.map(p => {
                  const isTracked = Boolean(p.track_inventory);
                  const isLow = isTracked && p.current_stock <= p.low_stock_threshold;
                  const isOut = isTracked && p.current_stock <= 0;
                  return (
                    <tr key={p.id} className="hover:bg-stone-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#2E070F]">{p.name}</div>
                        {p.description && (
                          <div className="text-[11px] text-stone-400 truncate max-w-xs">{p.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700 font-bold text-[11px]">
                          {p.category_name || 'Uncategorized'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-stone-600">
                        {p.sku || p.barcode || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-stone-900">
                        ₹{Number(p.price).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-stone-500">
                        ₹{Number(p.cost_price || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4">
                        {isTracked ? (
                          <div className="flex items-center space-x-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                                isOut
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : isLow
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {p.current_stock} in stock
                            </span>
                            <button
                              onClick={() => {
                                setAdjustingProduct(p);
                                setStockDelta(0);
                              }}
                              className="text-[10px] text-[#84353F] hover:underline font-bold cursor-pointer"
                            >
                              [Adjust]
                            </button>
                          </div>
                        ) : (
                          <span className="text-stone-400 text-[11px] italic">Non-tracked</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`w-2.5 h-2.5 rounded-full inline-block ${
                            p.is_active ? 'bg-emerald-500' : 'bg-stone-300'
                          }`}
                        />
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => handleOpenEditProduct(p)}
                          className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors"
                          title="Edit Product"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleArchiveProduct(p.id)}
                          className="p-1.5 rounded-lg bg-stone-100 hover:bg-rose-50 text-stone-500 hover:text-[#84353F] transition-colors"
                          title="Archive Product"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: ADD / EDIT PRODUCT */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 border border-stone-200 text-[#2E070F] space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-black text-[#2E070F]">
                {editingProduct ? `Edit ${editingProduct.name}` : 'New Merchandise Product'}
              </h3>
              <button onClick={() => setShowProductModal(false)} className="text-stone-400 hover:text-stone-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {productError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-[#84353F]">
                {productError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-stone-700 font-bold mb-1">Product Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Vinewood Racing Hoodie, Die-Cast 1:24 GT"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-bold text-sm text-[#2E070F]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-bold mb-1">Category</label>
                  <select
                    value={categoryId || ''}
                    onChange={e => setCategoryId(e.target.value ? Number(e.target.value) : null)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-bold"
                  >
                    <option value="">-- No Category --</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-stone-700 font-bold mb-1">SKU / Item Code</label>
                  <input
                    type="text"
                    placeholder="e.g. MERCH-HD-01"
                    value={sku}
                    onChange={e => setSku(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-700 font-bold mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={price}
                    onChange={e => setPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono font-black text-[#84353F]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-stone-700 font-bold mb-1">Cost Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={costPrice}
                    onChange={e => setCostPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 font-bold mb-1">Tax / GST (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={taxRate}
                    onChange={e => setTaxRate(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-stone-700 font-bold mb-1">Barcode / UPC (Optional)</label>
                <input
                  type="text"
                  placeholder="Scan or enter barcode"
                  value={barcode}
                  onChange={e => setBarcode(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block text-stone-700 font-bold mb-1">Description (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Size details, color, material or notes"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs"
                />
              </div>

              {/* INVENTORY TRACKING SECTION */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
                <label className="flex items-center space-x-2 cursor-pointer font-bold text-xs text-stone-800">
                  <input
                    type="checkbox"
                    checked={trackInventory}
                    onChange={e => setTrackInventory(e.target.checked)}
                    className="rounded text-[#84353F] focus:ring-[#84353F]"
                  />
                  <span>Enable Inventory Tracking for this Product</span>
                </label>

                {trackInventory && (
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-200">
                    <div>
                      <label className="block text-stone-600 font-bold mb-1">Stock Quantity</label>
                      <input
                        type="number"
                        min="0"
                        value={currentStock}
                        onChange={e => setCurrentStock(parseInt(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 font-bold mb-1">Low Stock Warning</label>
                      <input
                        type="number"
                        min="1"
                        value={lowStockThreshold}
                        onChange={e => setLowStockThreshold(parseInt(e.target.value) || 5)}
                        className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-stone-600 font-bold hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#84353F] hover:bg-[#6e2c34] text-white font-bold shadow-sm cursor-pointer"
                >
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD CATEGORY */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-5 border border-stone-200 text-[#2E070F] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-sm font-black text-[#2E070F]">New Merchandise Category</h3>
              <button onClick={() => setShowCategoryModal(false)} className="text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {categoryError && (
              <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-xs font-bold text-[#84353F]">
                {categoryError}
              </div>
            )}

            <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-700 font-bold mb-1">Category Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Apparel, Die-cast Cars, Collectibles"
                  value={newCatName}
                  onChange={e => setNewCatName(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-stone-700 font-bold mb-1">Description (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Official Vinewood branded merchandise"
                  value={newCatDesc}
                  onChange={e => setNewCatDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-stone-200 text-stone-600 font-bold hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-[#84353F] hover:bg-[#6e2c34] text-white font-bold shadow-xs cursor-pointer"
                >
                  Create Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ADJUST STOCK */}
      {adjustingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-5 border border-stone-200 text-[#2E070F] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-sm font-black text-[#2E070F]">
                Stock for: {adjustingProduct.name}
              </h3>
              <button onClick={() => setAdjustingProduct(null)} className="text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStockAdjustment} className="space-y-3 text-xs">
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 flex items-center justify-between">
                <span className="font-bold text-stone-600">Current Stock:</span>
                <span className="font-mono font-black text-sm text-stone-900">{adjustingProduct.current_stock}</span>
              </div>

              <div>
                <label className="block text-stone-700 font-bold mb-1">Quantity to Add (+) or Deduct (-)</label>
                <input
                  type="number"
                  placeholder="e.g. +10 or -2"
                  value={stockDelta}
                  onChange={e => setStockDelta(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono font-bold text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-stone-700 font-bold mb-1">Reason / Reference</label>
                <input
                  type="text"
                  placeholder="e.g. Shipment received, inventory check"
                  value={adjustReason}
                  onChange={e => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setAdjustingProduct(null)}
                  className="px-3.5 py-1.5 rounded-xl border border-stone-200 text-stone-600 font-bold hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-[#84353F] hover:bg-[#6e2c34] text-white font-bold shadow-xs cursor-pointer"
                >
                  Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
