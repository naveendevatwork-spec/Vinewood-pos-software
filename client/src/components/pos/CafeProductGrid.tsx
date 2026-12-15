import React, { useState, useEffect } from 'react';
import { Coffee, Plus, Search, AlertCircle } from 'lucide-react';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { ModifierModal } from './ModifierModal';

export const CafeProductGrid: React.FC = () => {
  const { addItem } = useCart();
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeModalProduct, setActiveModalProduct] = useState<Product | null>(null);

  useEffect(() => {
    fetch('/api/cafe/categories')
      .then(r => r.json())
      .then(d => {
        if (d.success) setCategories(d.categories);
      });

    fetch('/api/cafe/products')
      .then(r => r.json())
      .then(d => {
        if (d.success) setProducts(d.products);
      });
  }, []);

  const filteredProducts = products.filter(p => {
    if (selectedCatId !== null && p.category_id !== selectedCatId) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.sku && p.sku.toLowerCase().includes(q));
    }
    return true;
  });

  const handleProductClick = (product: any) => {
    const productPrice = (product as any).price ?? product.base_price ?? 0;
    const hasModifiers = product.modifierGroups && product.modifierGroups.length > 0;
    if (hasModifiers) {
      setActiveModalProduct(product);
    } else {
      addItem({
        productId: product.id,
        itemType: 'CAFE',
        name: product.name,
        quantity: 1,
        unitPrice: productPrice,
        taxRate: product.gst_rate || 5.0
      });
    }
  };

  const handleApplyModifiers = (selectedMods: any[], notes: string) => {
    if (!activeModalProduct) return;
    const basePrice = (activeModalProduct as any).price ?? activeModalProduct.base_price ?? 0;
    const modTotal = selectedMods.reduce((acc, m) => acc + (m.price || 0), 0);
    addItem({
      productId: activeModalProduct.id,
      itemType: 'CAFE',
      name: activeModalProduct.name,
      unitPrice: basePrice + modTotal,
      quantity: 1,
      taxRate: activeModalProduct.gst_rate || 5.0,
      notes,
      modifiers: selectedMods.map(m => ({
        modifierId: m.id,
        name: m.name,
        price: m.price
      }))
    });
    setActiveModalProduct(null);
  };

  return (
    <div className="space-y-6 select-none">
      
      {/* Category Pills & Search Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-gray-200">
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 max-w-2xl">
          <button
            onClick={() => setSelectedCatId(null)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              selectedCatId === null
                ? 'bg-[#D9232E] text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            All Products
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCatId(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCatId === cat.id
                  ? 'bg-[#D9232E] text-white'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="relative w-64">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search cafe items..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#D9232E]"
          />
        </div>
      </div>

      {/* Products Grid */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl p-10 bg-white border border-gray-200 text-center shadow-sm my-6">
          <Coffee className="w-12 h-12 text-[#84353F] mx-auto mb-3 opacity-60" />
          <h3 className="text-base font-bold text-gray-900">Cafe Menu is Empty</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-3">
            No cafe products or beverages found. Manage menu items in Management → Cafe Menu.
          </p>
          <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold border border-gray-200">
            <span className="text-[#84353F] font-bold">Management</span>
            <span>→</span>
            <span className="text-[#84353F] font-bold">Cafe Menu</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredProducts.map(p => {
            const hasModifiers = p.modifierGroups && p.modifierGroups.length > 0;
            const isLowStock = p.current_stock !== null && p.current_stock !== undefined && p.current_stock <= (p.low_stock_threshold ?? 10);

            return (
              <div
                key={p.id}
                onClick={() => handleProductClick(p)}
                className="bg-white hover:border-[#D9232E] border border-gray-200 rounded-xl p-4 flex flex-col justify-between cursor-pointer transition-all hover:shadow-xs relative group"
              >
                {isLowStock && (
                  <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center space-x-1">
                    <AlertCircle className="w-2.5 h-2.5" />
                    <span>Low ({p.current_stock})</span>
                  </span>
                )}

                <div>
                  <div className="w-9 h-9 rounded-lg bg-gray-50 text-[#D9232E] flex items-center justify-center mb-3 border border-gray-100">
                    <Coffee className="w-5 h-5" />
                  </div>
                  <h4 className="font-bold text-xs text-gray-900 line-clamp-2 leading-tight">
                    {p.name}
                  </h4>
                  <span className="text-[10px] text-gray-500 mt-1 block">
                    {p.category_name}
                  </span>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-bold text-gray-900 font-mono">
                      ₹{(((p as any).price ?? p.base_price ?? 0)).toFixed(2)}
                    </span>
                    {hasModifiers && (
                      <span className="text-[9px] text-gray-400 block leading-none mt-0.5">
                        + options
                      </span>
                    )}
                  </div>

                  <div className="w-7 h-7 rounded-lg bg-[#FDECEC] text-[#D9232E] group-hover:bg-[#D9232E] group-hover:text-white flex items-center justify-center transition-colors">
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* Modifier Modal */}
      {activeModalProduct && (
        <ModifierModal
          product={activeModalProduct}
          onClose={() => setActiveModalProduct(null)}
          onApply={handleApplyModifiers}
        />
      )}

    </div>
  );
};
