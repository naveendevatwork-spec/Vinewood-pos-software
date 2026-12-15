import React, { useState, useEffect } from 'react';
import { X, Check, Coffee, Plus, Minus } from 'lucide-react';
import { useCart } from '../../context/CartContext';

interface Props {
  isOpen?: boolean;
  onClose: () => void;
  product: any;
  onApply?: (selectedMods: any[], notes: string) => void;
}

export const ModifierModal: React.FC<Props> = ({
  isOpen = true,
  onClose,
  product,
  onApply
}) => {
  const { addItem } = useCart();
  const [selectedOptions, setSelectedOptions] = useState<Record<number, number[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');

  useEffect(() => {
    if (product) {
      setQuantity(1);
      setSpecialInstructions('');
      const initial: Record<number, number[]> = {};
      (product.modifierGroups || []).forEach((g: any) => {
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
    }
  }, [product]);

  if (!product) return null;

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

  (product.modifierGroups || []).forEach((g: any) => {
    const chosenIds = selectedOptions[g.id] || [];
    (g.options || []).forEach((opt: any) => {
      if (chosenIds.includes(opt.id)) {
        extraCost += opt.price;
        chosenModifiersList.push({ id: opt.id, name: `${g.name}: ${opt.name}`, price: opt.price });
      }
    });
  });

  const basePrice = product.base_price ?? product.price ?? 0;
  const unitPrice = basePrice + extraCost;
  const totalPrice = unitPrice * quantity;

  const handleAddToCart = () => {
    if (onApply) {
      onApply(chosenModifiersList, specialInstructions);
    } else {
      addItem({
        itemType: 'CAFE',
        referenceId: product.id,
        productId: product.id,
        name: product.name,
        quantity,
        unitPrice,
        taxRate: product.gst_rate || product.tax_rate || 5.0,
        notes: specialInstructions,
        modifiers: chosenModifiersList.map(m => ({
          modifierId: m.id,
          name: m.name,
          price: m.price
        }))
      });
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-red-50 text-[#D9232E]">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 leading-tight">
                Customize {product.name}
              </h2>
              <span className="text-xs text-gray-500 font-mono">
                Base Price: ₹{basePrice.toFixed(2)}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modifiers List */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {(product.modifierGroups || []).map((group: any) => (
            <div key={group.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {group.name}
                </span>
                <span className="text-[11px] text-gray-400">
                  {group.selection_type === 'SINGLE' ? 'Choose 1' : `Max ${group.max_selections || 'any'}`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(group.options || []).map((option: any) => {
                  const isSelected = (selectedOptions[group.id] || []).includes(option.id);
                  return (
                    <div
                      key={option.id}
                      onClick={() => handleToggleOption(group, option)}
                      className={`p-3 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-colors ${
                        isSelected
                          ? 'bg-[#FDECEC] border-[#D9232E] text-[#D9232E] font-semibold'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          isSelected ? 'bg-[#D9232E] border-[#D9232E] text-white' : 'border-gray-300'
                        }`}>
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                        <span>{option.name}</span>
                      </div>
                      {option.price > 0 && (
                        <span className="text-[11px] font-mono font-bold text-gray-700">
                          +₹{option.price}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Special Instructions Note */}
          <div className="space-y-1.5 pt-2 border-t border-gray-100">
            <span className="text-xs font-bold text-gray-700">Special Instructions</span>
            <input
              type="text"
              placeholder="e.g. Extra hot, Less ice, Oat milk separate"
              value={specialInstructions}
              onChange={e => setSpecialInstructions(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
            />
          </div>

          {/* Quantity Selector */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-xs font-bold text-gray-700">Quantity</span>
            <div className="flex items-center space-x-3 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-6 h-6 rounded bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center justify-center font-bold"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono font-bold text-sm text-gray-900 w-6 text-center">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                className="w-6 h-6 rounded bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center justify-center font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-gray-200 bg-white flex items-center justify-between">
          <div>
            <span className="text-[10px] text-gray-400 block uppercase font-bold">Total</span>
            <span className="text-xl font-bold font-mono text-gray-900">₹{totalPrice.toFixed(2)}</span>
          </div>

          <button
            onClick={handleAddToCart}
            className="px-5 py-2.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add to Order</span>
          </button>
        </div>

      </div>
    </div>
  );
};
