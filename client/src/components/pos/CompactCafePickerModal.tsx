import React, { useState, useEffect } from 'react';
import { Coffee, Search, Plus, X, Sparkles, Check, Flame } from 'lucide-react';
import { CafeProduct, CafeModifier } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onAddCafeItem: (item: {
    productId: number;
    name: string;
    price: number;
    quantity: number;
    modifiers: CafeModifier[];
  }) => void;
}

export const CompactCafePickerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onAddCafeItem
}) => {
  const [products, setProducts] = useState<any[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<number, number[]>>({});
  const [itemQty, setItemQty] = useState<number>(1);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetch('/api/cafe/products')
        .then(r => r.json())
        .then(data => {
          if (data.success) {
            setProducts(data.products || []);
          }
        })
        .catch(console.error);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const categories = [
    { id: 'ALL', label: 'All Items' },
    { id: 'SNACKS', label: 'Snacks & Fries' },
    { id: 'BURGERS', label: 'Burgers & Rolls' },
    { id: 'DRINKS', label: 'Mocktails & Sodas' },
    { id: 'COFFEE', label: 'Coffee & Shakes' },
    { id: 'COMBOS', label: 'Gamer Platters' },
  ];

  const filteredProducts = products.filter(p => {
    const matchesCat = activeCategory === 'ALL' || p.category === activeCategory || p.category_name === activeCategory;
    const matchesSearch = !searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleSelectProduct = (product: any) => {
    const hasGroups = Array.isArray(product.modifierGroups) && product.modifierGroups.length > 0;
    if (hasGroups) {
      setSelectedProduct(product);
      setItemQty(1);
      const initial: Record<number, number[]> = {};
      product.modifierGroups.forEach((g: any) => {
        const defaultOpts = (g.options || []).filter((o: any) => o.is_default).map((o: any) => o.id);
        if (defaultOpts.length > 0) {
          initial[g.id] = defaultOpts;
        } else if (g.selection_type === 'SINGLE' && g.options?.length > 0) {
          initial[g.id] = [g.options[0].id];
        } else {
          initial[g.id] = [];
        }
      });
      setSelectedOptions(initial);
    } else {
      const basePrice = Number(product.price ?? product.base_price ?? 0);
      onAddCafeItem({
        productId: product.id,
        name: product.name,
        price: basePrice,
        quantity: 1,
        modifiers: []
      });
      showNotice(product.name);
    }
  };

  const handleToggleOption = (group: any, option: any) => {
    setSelectedOptions(prev => {
      const current = prev[group.id] || [];
      if (group.selection_type === 'SINGLE') {
        return { ...prev, [group.id]: [option.id] };
      } else {
        if (current.includes(option.id)) {
          return { ...prev, [group.id]: current.filter((id: number) => id !== option.id) };
        } else {
          if (group.max_selections && current.length >= group.max_selections) {
            return prev;
          }
          return { ...prev, [group.id]: [...current, option.id] };
        }
      }
    });
  };

  let extraCost = 0;
  const chosenModifiersList: Array<{ id: number; name: string; price: number }> = [];

  if (selectedProduct && Array.isArray(selectedProduct.modifierGroups)) {
    selectedProduct.modifierGroups.forEach((g: any) => {
      const chosenIds = selectedOptions[g.id] || [];
      (g.options || []).forEach((opt: any) => {
        if (chosenIds.includes(opt.id)) {
          extraCost += (Number(opt.price) || 0);
          chosenModifiersList.push({
            id: opt.id,
            name: `${g.name}: ${opt.name}`,
            price: Number(opt.price) || 0
          });
        }
      });
    });
  }

  const basePrice = Number(selectedProduct?.price ?? selectedProduct?.base_price ?? 0);
  const unitPriceWithMods = basePrice + extraCost;

  const handleConfirmModifierAdd = () => {
    if (!selectedProduct) return;
    onAddCafeItem({
      productId: selectedProduct.id,
      name: selectedProduct.name,
      price: unitPriceWithMods,
      quantity: itemQty,
      modifiers: chosenModifiersList as any
    });
    showNotice(selectedProduct.name);
    setSelectedProduct(null);
    setSelectedOptions({});
    setItemQty(1);
  };

  const showNotice = (name: string) => {
    setAddedNotice(`Added "${name}" to Current Bill!`);
    setTimeout(() => setAddedNotice(null), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl bg-[#3B1218] border border-[#64212D] rounded-[32px] shadow-2xl overflow-hidden text-white flex flex-col max-h-[85vh]">
        
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#300C13] border-b border-[#521A24] flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#84353F] to-[#9C414B] flex items-center justify-center shadow-md">
              <Coffee className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm tracking-tight text-white flex items-center gap-2">
                Add Cafe Food &amp; Drinks
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#84353F] text-rose-100">
                  Instant Cart
                </span>
              </h3>
              <p className="text-[11px] text-rose-200/70">Select items to instantly add to the current bill on this screen</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-white/10 text-rose-200/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Added Notification Banner */}
        {addedNotice && (
          <div className="bg-emerald-600/90 text-white px-4 py-2 text-xs font-bold text-center flex items-center justify-center space-x-2 animate-fadeIn">
            <Check className="w-3.5 h-3.5" />
            <span>{addedNotice}</span>
          </div>
        )}

        {/* Controls: Search and Categories */}
        <div className="p-5 pb-3 border-b border-[#521A24] space-y-3 shrink-0">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-rose-300/60 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Search burgers, mocktails, coffee, snacks..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[#28090F] border border-[#521A24] rounded-xl text-white placeholder-rose-200/40 text-xs focus:outline-none focus:border-[#9C414B]"
            />
          </div>

          {/* Category Tabs */}
          <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 custom-scroll">
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-[#84353F] text-white shadow-md'
                    : 'bg-[#2E0B12] hover:bg-[#3E111B] text-rose-200/70'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid / Modifier Selector */}
        <div className="flex-1 overflow-y-auto p-5 custom-scroll">
          {selectedProduct ? (
            /* Modifier Selection Sub-View */
            <div className="space-y-4 bg-[#2D0B12] rounded-2xl p-5 border border-[#551B25]">
              <div className="flex items-center justify-between pb-3 border-b border-[#551B25]">
                <div>
                  <h4 className="font-extrabold text-base text-white">{selectedProduct.name}</h4>
                  <p className="text-xs text-rose-200/70">Base Price: ₹{basePrice.toFixed(2)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="text-xs text-rose-300 hover:text-white underline cursor-pointer"
                >
                  Back to menu
                </button>
              </div>

              {/* Dynamic Modifier Groups */}
              <div className="space-y-4">
                {(selectedProduct.modifierGroups || []).map((group: any) => (
                  <div key={group.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black uppercase tracking-wider text-rose-200">
                        {group.name}
                      </label>
                      <span className="text-[10px] text-rose-300/70 font-medium">
                        {group.selection_type === 'SINGLE' ? 'Select 1' : 'Optional Multi'}
                        {group.is_mandatory ? ' • Mandatory' : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(group.options || []).map((opt: any) => {
                        const isChecked = (selectedOptions[group.id] || []).includes(opt.id);
                        return (
                          <div
                            key={opt.id}
                            onClick={() => handleToggleOption(group, opt)}
                            className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                              isChecked
                                ? 'bg-[#84353F]/60 border-[#9C414B] text-white shadow-xs'
                                : 'bg-[#3A1018] border-[#551B25] text-rose-200/70 hover:border-rose-300/40'
                            }`}
                          >
                            <span className="text-xs font-bold truncate pr-1">{opt.name}</span>
                            <span className="text-xs font-mono font-extrabold text-rose-200 shrink-0">
                              {opt.price > 0 ? `+₹${opt.price}` : 'Free'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#551B25]">
                <div className="flex items-center space-x-2">
                  <span className="text-xs text-rose-200/80 font-bold">Quantity:</span>
                  <div className="flex items-center space-x-1.5 bg-[#1F060A] p-1 rounded-lg border border-[#551B25]">
                    <button
                      type="button"
                      onClick={() => setItemQty(q => Math.max(1, q - 1))}
                      className="w-6 h-6 rounded bg-[#3A1018] text-white text-xs font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-2 text-xs font-mono font-bold text-white">{itemQty}</span>
                    <button
                      type="button"
                      onClick={() => setItemQty(q => q + 1)}
                      className="w-6 h-6 rounded bg-[#3A1018] text-white text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmModifierAdd}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:from-[#9C414B] hover:to-[#B24B57] text-white text-xs font-black shadow-maroon cursor-pointer transition-all flex items-center space-x-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Add to Current Bill (₹{(unitPriceWithMods * itemQty).toFixed(2)})
                  </span>
                </button>
              </div>
            </div>
          ) : (
            /* Items Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredProducts.map(prod => (
                <div
                  key={prod.id}
                  onClick={() => handleSelectProduct(prod)}
                  className="p-3.5 rounded-2xl bg-[#44141D] hover:bg-[#521A24] border border-[#5A1C27] hover:border-[#84353F] transition-all cursor-pointer flex flex-col justify-between group shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <h5 className="font-extrabold text-xs text-white group-hover:text-rose-100 tracking-tight">
                        {prod.name}
                      </h5>
                      <span className={`w-2 h-2 rounded-full shrink-0 mt-1 ${prod.is_veg ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                    </div>
                    {prod.description && (
                      <p className="text-[10px] text-rose-200/60 line-clamp-1 mt-0.5">{prod.description}</p>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-[#5A1C27] flex items-center justify-between">
                    <span className="font-mono font-extrabold text-sm text-white">
                      ₹{Number(prod.price).toFixed(2)}
                    </span>
                    <button
                      className="px-2 py-1 rounded-lg bg-[#84353F] group-hover:bg-[#9C414B] text-white text-[11px] font-bold flex items-center space-x-1 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{prod.modifiers && prod.modifiers.length > 0 ? 'Custom' : 'Add'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-[#300C13] border-t border-[#521A24] flex items-center justify-between shrink-0">
          <span className="text-xs text-rose-200/70">
            Selected items are immediately added to the right-side Current Bill
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
