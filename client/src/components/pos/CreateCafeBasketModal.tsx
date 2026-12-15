import React, { useState, useEffect } from 'react';
import { X, ShoppingBag, Sparkles, User, Phone, CheckCircle2, Coffee } from 'lucide-react';

interface CafeCartItem {
  id: string;
  productId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  taxRate: number;
  notes?: string;
  modifiers?: { modifierId: number; name: string; price: number }[];
  isAdditionalCharge?: boolean;
  additionalChargeReason?: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CafeCartItem[];
  cartTotal?: number;
  initialCustomer?: any;
  onBasketCreated: (createdBasket: any) => void;
}

export const CreateCafeBasketModal: React.FC<Props> = ({
  isOpen,
  onClose,
  cartItems = [],
  cartTotal,
  initialCustomer,
  onBasketCreated
}) => {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const safeCartTotal = (typeof cartTotal === 'number' && !isNaN(cartTotal))
    ? cartTotal
    : (cartItems || []).reduce((acc, it) => acc + (Number(it.unitPrice) || 0) * (Number(it.quantity) || 1), 0);

  // Fetch fresh auto-generated order number when modal opens
  useEffect(() => {
    if (isOpen) {
      setCustomerName(initialCustomer?.name || '');
      setPhone(initialCustomer?.phone || '');
      setErrorMsg('');
      setLoading(false);

      fetch('/api/bills/order-number/next')
        .then(r => r.json())
        .then(data => {
          if (data.success && data.nextOrderNumber) {
            setOrderNumber(data.nextOrderNumber);
          }
        })
        .catch(err => console.error('Failed to get order number', err));
    }
  }, [isOpen, initialCustomer]);

  if (!isOpen) return null;

  const handleCreate = async () => {
    if (cartItems.length === 0) {
      setErrorMsg('No cafe items to add to the customer basket.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const trimmedName = customerName.trim();
      const trimmedPhone = phone.trim();
      const targetOrderNo = orderNumber.trim();

      // 1. Create open unified customer basket
      const openRes = await fetch('/api/bills/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: trimmedName || undefined,
          phone: trimmedPhone || undefined,
          orderNumber: targetOrderNo || undefined,
          billType: 'UNIFIED',
          notes: trimmedName ? `Customer Visit: ${trimmedName}` : 'Customer Basket'
        })
      });

      const openData = await openRes.json();
      if (!openData.success || !openData.bill) {
        throw new Error(openData.error || 'Failed to create customer basket');
      }

      const billId = openData.bill.id;

      // 2. Batch attach cafe items to this customer basket
      const itemsPayload = cartItems.map(item => ({
        item_type: item.isAdditionalCharge ? 'ADDON' : 'CAFE',
        reference_id: item.productId,
        name: item.name,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        modifiers: item.modifiers || [],
        notes: item.notes || '',
        is_additional_charge: item.isAdditionalCharge ? 1 : 0,
        additional_charge_reason: item.additionalChargeReason || item.name
      }));

      const itemsRes = await fetch(`/api/bills/${billId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsPayload })
      });

      const itemsData = await itemsRes.json();
      if (!itemsData.success) {
        console.warn('Items response warning:', itemsData);
      }

      // Fetch refreshed authoritative bill
      const refreshedRes = await fetch(`/api/bills/${billId}`).then(r => r.json());
      const finalizedBill = (refreshedRes && refreshedRes.success) ? refreshedRes.bill : openData.bill;

      onBasketCreated(finalizedBill);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to create customer basket');
    } finally {
      setLoading(false);
    }
  };

  const displayCustomerTitle = customerName.trim() || orderNumber || 'New Customer';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#4A1420] via-[#84353F] to-[#5C1B28] text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-2xl bg-white/10 flex items-center justify-center text-white">
              <ShoppingBag className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight text-white leading-tight">
                Create New Customer Basket
              </h3>
              <p className="text-[11px] text-rose-200/90 font-medium">
                Unified Customer Visit • Entertainment &amp; Cafe
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 overflow-y-auto custom-scroll flex-1">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-bold">
              {errorMsg}
            </div>
          )}

          {/* Unique Order Number Banner */}
          <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-[#84353F]/30 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
                Generated Basket Identifier
              </span>
              <span className="font-extrabold text-sm text-[#2E070F] mt-0.5 block">
                {displayCustomerTitle}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-gray-500 block">Basket / Order No</span>
              <span className="font-mono font-black text-sm px-2.5 py-0.5 rounded-lg bg-[#84353F] text-white inline-block">
                {orderNumber || 'Auto'}
              </span>
            </div>
          </div>

          {/* Form Fields: Optional Name & Phone */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-black uppercase text-gray-700">
                  Customer Name
                </label>
                <span className="text-[10px] font-bold text-gray-400 uppercase">Optional</span>
              </div>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="e.g. Rahul Sharma (Leave empty for order no only)"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FAF7F7] border border-gray-300 text-xs font-bold text-[#2E070F] focus:bg-white focus:outline-none focus:border-[#84353F]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-black uppercase text-gray-700">
                  Mobile Number
                </label>
                <span className="text-[10px] font-bold text-gray-400 uppercase">Optional</span>
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FAF7F7] border border-gray-300 text-xs font-mono font-bold text-[#2E070F] focus:bg-white focus:outline-none focus:border-[#84353F]"
                />
              </div>
            </div>
          </div>

          {/* Cafe Items Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-700">
                Initial Cafe Items ({cartItems.length})
              </span>
              <span className="font-mono font-black text-xs text-[#84353F]">
                ₹{safeCartTotal.toFixed(2)}
              </span>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1.5 custom-scroll pr-1 border border-gray-200/80 rounded-2xl p-2.5 bg-gray-50/50">
              {cartItems.map((item, idx) => {
                const uPrice = Number(item.unitPrice || 0);
                const q = Number(item.quantity || 1);
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs py-1 border-b border-gray-200/50 last:border-b-0"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-extrabold text-[#2E070F] block truncate">
                        {item.name}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        {q} × ₹{uPrice.toFixed(2)}
                        {item.modifiers && item.modifiers.length > 0 && (
                          <span className="text-rose-800 ml-1">
                            (+ {item.modifiers.map(m => m.name).join(', ')})
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="font-mono font-black text-xs text-gray-800 shrink-0">
                      ₹{(uPrice * q).toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Information Notice */}
          <div className="p-3 rounded-2xl bg-[#F0ECEC] border border-gray-300/60 text-[11px] text-gray-700 leading-relaxed">
            💡 This basket will be immediately available in <strong>Entertainment POS</strong>. The customer can play PS5, billiards, sim racing, or add more cafe items later. All services combine on one final bill at checkout.
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleCreate}
            disabled={loading || cartItems.length === 0}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] via-[#9C414B] to-[#782834] hover:brightness-110 active:scale-[0.99] text-white text-xs font-black shadow-maroon transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>{loading ? 'Creating Basket...' : `Create Customer Basket (₹${safeCartTotal.toFixed(2)})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
