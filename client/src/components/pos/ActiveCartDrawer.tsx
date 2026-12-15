import React from 'react';
import {
  ShoppingBag,
  X,
  Trash2,
  Plus,
  Minus,
  User,
  CreditCard,
  BookmarkCheck
} from 'lucide-react';
import { useCart } from '../../context/CartContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const ActiveCartDrawer: React.FC<Props> = ({ isOpen, onClose }) => {
  const {
    items,
    customer,
    subtotal,
    discountTotal,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    grandTotal,
    removeItem,
    updateItemQty,
    clearCart,
    saveAsOpenBill,
    setIsCheckoutOpen,
    couponCode,
    setCouponCode,
    activeBill
  } = useCart();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 flex justify-end animate-in fade-in select-none">
      <div className="bg-white border-l border-gray-200 w-full max-w-md h-full flex flex-col justify-between shadow-2xl">
        
        {/* Drawer Header */}
        <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-2.5">
            <ShoppingBag className="w-5 h-5 text-[#D9232E]" />
            <div>
              <h3 className="font-bold text-sm text-gray-900">Current Register Bill</h3>
              <span className="text-[11px] text-gray-500 font-mono">
                {activeBill ? activeBill.invoice_number : 'Draft Invoice'}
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

        {/* Customer Info Bar */}
        <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <User className="w-3.5 h-3.5 text-gray-400" />
            <span className="font-semibold text-gray-800">
              {customer ? customer.name : 'Walk-in Guest'}
            </span>
          </div>
          {customer?.membership_name && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FDECEC] text-[#D9232E] border border-red-100">
              {customer.membership_name}
            </span>
          )}
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-gray-400 py-12">
              <ShoppingBag className="w-12 h-12 stroke-1 mb-2 text-gray-300" />
              <p className="text-xs font-semibold text-gray-600">Your cart is empty</p>
              <p className="text-[11px] text-gray-400 mt-1 max-w-[220px]">
                Add entertainment stations, accessories, or cafe snacks to build the order.
              </p>
            </div>
          ) : (
            items.map((it, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex items-start justify-between"
              >
                <div className="flex-1 mr-2">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs font-bold text-gray-900">{it.name}</span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                      it.item_type === 'ENTERTAINMENT'
                        ? 'bg-red-50 text-[#D9232E] border border-red-100'
                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                    }`}>
                      {it.item_type}
                    </span>
                  </div>

                  {/* Modifiers / Addons subtext */}
                  {it.modifiers && it.modifiers.length > 0 && (
                    <div className="text-[10px] text-gray-500 mt-1 space-y-0.5">
                      {it.modifiers.map((m, mi) => (
                        <div key={mi} className="flex justify-between">
                          <span>· {m.name}</span>
                          {m.price > 0 && <span className="font-mono text-gray-500">+₹{m.price}</span>}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="text-xs font-mono font-bold text-gray-900 mt-1.5">
                    ₹{it.unit_price} × {it.quantity} = ₹{(it.unit_price * it.quantity).toFixed(2)}
                  </div>
                </div>

                {/* Qty & Delete */}
                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    onClick={() => updateItemQty(idx, it.quantity - 1)}
                    className="w-6 h-6 rounded bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center justify-center transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-xs font-bold w-4 text-center text-gray-900">
                    {it.quantity}
                  </span>
                  <button
                    onClick={() => updateItemQty(idx, it.quantity + 1)}
                    className="w-6 h-6 rounded bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center justify-center transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => removeItem(idx)}
                    className="p-1 rounded text-gray-400 hover:text-red-600 transition-colors ml-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Billing Breakdown */}
        {items.length > 0 && (
          <div className="p-4 border-t border-gray-200 bg-white space-y-3">
            
            {/* Coupon Code Input */}
            <div className="flex space-x-1.5">
              <input
                type="text"
                placeholder="Promo / Coupon code"
                value={couponCode}
                onChange={e => setCouponCode(e.target.value)}
                className="w-full px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-900 uppercase placeholder-gray-400 focus:outline-none focus:border-[#D9232E]"
              />
              <button
                type="button"
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 transition-colors"
              >
                Apply
              </button>
            </div>

            {/* Calculations Table */}
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span className="text-gray-900 font-semibold font-mono">₹{subtotal.toFixed(2)}</span>
              </div>
              {discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Discounts:</span>
                  <span className="font-mono">-₹{discountTotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-500 text-[11px]">
                <span>Taxable Value:</span>
                <span className="font-mono">₹{taxableAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-500 text-[11px]">
                <span>CGST + SGST:</span>
                <span className="font-mono">₹{(cgstAmount + sgstAmount).toFixed(2)}</span>
              </div>
              <div className="pt-2 border-t border-gray-100 flex justify-between text-base font-bold text-gray-900">
                <span>Grand Total:</span>
                <span className="font-mono text-xl text-[#D9232E]">₹{grandTotal.toFixed(2)}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button
                onClick={() => {
                  onClose();
                  setIsCheckoutOpen(true);
                }}
                className="w-full py-3 px-4 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center space-x-2 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Take Payment</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    saveAsOpenBill();
                    onClose();
                  }}
                  className="py-2 px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold border border-gray-200 flex items-center justify-center space-x-1 transition-colors"
                >
                  <BookmarkCheck className="w-3.5 h-3.5 text-gray-500" />
                  <span>Hold Bill</span>
                </button>

                <button
                  onClick={clearCart}
                  className="py-2 px-3 rounded-lg bg-gray-100 hover:bg-red-50 hover:text-red-700 text-gray-600 text-xs font-semibold border border-gray-200 transition-colors"
                >
                  Clear All
                </button>
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
