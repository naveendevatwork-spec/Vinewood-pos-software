import React, { useState, useEffect } from 'react';
import { ShoppingBag, Search, Plus, Minus, X, Check, Tag, Package } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onAddMerchandiseItem: (item: {
    productId: number;
    name: string;
    price: number;
    quantity: number;
  }) => void;
}

export const CompactMerchandisePickerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onAddMerchandiseItem
}) => {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      Promise.all([
        fetch('/api/merchandise/products').then(r => r.json()).catch(() => ({ success: false })),
        fetch('/api/merchandise/categories').then(r => r.json()).catch(() => ({ success: false }))
      ]).then(([prodData, catData]) => {
        if (prodData && prodData.success && Array.isArray(prodData.products)) {
          setProducts(prodData.products.filter((p: any) => p && !p.is_archived && p.is_active !== 0));
        }
        if (catData && catData.success && Array.isArray(catData.categories)) {
          setCategories(catData.categories.filter((c: any) => c && !c.is_archived));
        }
        setLoading(false);
      }).catch(err => {
        console.error('Failed to load merchandise', err);
        setLoading(false);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredProducts = products.filter(p => {
    if (selectedCatId !== null && p.category_id !== selectedCatId) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (p.name && p.name.toLowerCase().includes(q)) || (p.sku && p.sku.toLowerCase().includes(q));
    }
    return true;
  });

  const showNotice = (name: string) => {
    setAddedNotice(`Added ${name}!`);
    setTimeout(() => setAddedNotice(null), 2500);
  };

  const handleSelectProduct = (product: any) => {
    const price = Number(product.price || 0);
    onAddMerchandiseItem({
      productId: product.id,
      name: product.name,
      price,
      quantity: 1
    });
    showNotice(product.name);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none animate-fadeIn">
      <div className="bg-[#FAF7F7] border border-white/60 rounded-[32px] w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-[#28080E] via-[#380E17] to-[#25090F] text-white flex items-center justify-between border-b border-[#52131F]">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-[#84353F] flex items-center justify-center text-white shadow-sm">
              <ShoppingBag className="w-5 h-5 text-rose-200" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight uppercase">Add Merchandise</h3>
              <p className="text-[11px] text-rose-200/80">Select collectibles, apparel, or club merchandise</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Temporary added notification */}
        {addedNotice && (
          <div className="px-5 py-2 bg-emerald-600 text-white text-xs font-bold flex items-center justify-between animate-fadeIn">
            <span className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> {addedNotice}
            </span>
            <button onClick={() => setAddedNotice(null)} className="text-white/80 hover:text-white">
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Search & Filter */}
        <div className="p-4 bg-white border-b border-gray-200 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search merchandise by name, SKU..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-9 py-2 bg-[#FAF7F7] border border-gray-300 rounded-xl text-xs font-semibold text-[#2E070F] focus:bg-white focus:border-[#84353F] focus:outline-none transition-all"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Pills */}
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 custom-scroll">
            <button
              onClick={() => setSelectedCatId(null)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
                selectedCatId === null
                  ? 'bg-[#84353F] text-white shadow-xs'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
              }`}
            >
              All Items ({products.length})
            </button>
            {categories.map(cat => {
              const count = products.filter(p => p.category_id === cat.id).length;
              const isSelected = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
                    isSelected
                      ? 'bg-[#84353F] text-white shadow-xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        <div className="p-4 flex-1 overflow-y-auto custom-scroll">
          {loading ? (
            <div className="py-12 text-center text-xs text-gray-500 font-bold">
              Loading merchandise...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 space-y-2">
              <Package className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-xs font-bold text-gray-700">No merchandise found</p>
              <p className="text-[11px] text-gray-400">Try a different search term or category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredProducts.map(p => {
                const price = Number(p.price || 0);
                return (
                  <div
                    key={p.id}
                    onClick={() => handleSelectProduct(p)}
                    className="p-3.5 rounded-2xl bg-white hover:bg-purple-50/40 border border-gray-200 hover:border-purple-300 transition-all cursor-pointer flex items-center justify-between group shadow-2xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-extrabold text-xs text-[#2E070F] group-hover:text-purple-900 truncate">
                        {p.name}
                      </div>
                      <div className="flex items-center space-x-2 text-[10px] text-gray-500 font-mono mt-0.5">
                        {p.sku && <span>SKU: {p.sku}</span>}
                        {p.current_stock !== undefined && (
                          <span className={p.current_stock > 0 ? 'text-emerald-700' : 'text-red-600'}>
                            Stock: {p.current_stock}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="font-mono font-black text-xs text-[#84353F]">
                        ₹{price.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        className="w-7 h-7 rounded-xl bg-purple-100 group-hover:bg-[#84353F] text-purple-900 group-hover:text-white flex items-center justify-center transition-colors shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-black transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
