import React, { useState, useEffect } from 'react';
import { X, FolderOpen, Search, User, Phone, CheckCircle2, ShoppingBag, Gamepad2, Coffee, Sparkles } from 'lucide-react';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';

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
  onItemsAdded?: (targetBasket: any) => void;
  onSuccess?: (targetBasket: any) => void;
}

export const AddToExistingBasketModal: React.FC<Props> = ({
  isOpen,
  onClose,
  cartItems = [],
  cartTotal,
  onItemsAdded,
  onSuccess
}) => {
  const [baskets, setBaskets] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBasketId, setSelectedBasketId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const safeCartTotal = (typeof cartTotal === 'number' && !isNaN(cartTotal))
    ? cartTotal
    : (cartItems || []).reduce((acc, it) => acc + (Number(it.unitPrice) || 0) * (Number(it.quantity) || 1), 0);

  const fetchOpenBaskets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/bills/open-sessions');
      const data = await res.json();
      if (data.success && Array.isArray(data.bills)) {
        // Only eligible open baskets (UNPAID or PARTIALLY_PAID)
        const openList = data.bills.filter((b: any) =>
          b && (b.status === 'UNPAID' || b.status === 'PARTIALLY_PAID')
        );
        setBaskets(openList);
        if (openList.length > 0 && !selectedBasketId) {
          setSelectedBasketId(openList[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch open baskets', err);
      setErrorMsg('Failed to load active customer baskets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setErrorMsg('');
      setSubmitting(false);
      fetchOpenBaskets();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredBaskets = baskets.filter((b: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const nameMatch = b.customer_name && b.customer_name.toLowerCase().includes(q);
    const orderMatch = b.order_number && b.order_number.toLowerCase().includes(q);
    const phoneMatch = b.customer_phone && b.customer_phone.includes(q);
    const idMatch = String(b.id).includes(q);
    return nameMatch || orderMatch || phoneMatch || idMatch;
  });

  const selectedBasket = baskets.find((b: any) => b.id === selectedBasketId) || null;

  const handleConfirm = async () => {
    if (!selectedBasketId) {
      setErrorMsg('Please select a customer basket.');
      return;
    }

    if (cartItems.length === 0) {
      setErrorMsg('No cafe items to attach.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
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

      const res = await fetch(`/api/bills/${selectedBasketId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsPayload })
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to attach items to customer basket');
      }

      // Fetch refreshed authoritative bill
      const refreshedRes = await fetch(`/api/bills/${selectedBasketId}`).then(r => r.json());
      const finalizedBill = (refreshedRes && refreshedRes.success) ? refreshedRes.bill : data.bill;

      const cb = onItemsAdded || onSuccess;
      if (cb) cb(finalizedBill);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to add items to customer basket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#4A1420] via-[#84353F] to-[#5C1B28] text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-2xl bg-white/10 flex items-center justify-center text-white">
              <FolderOpen className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight text-white leading-tight">
                Add Cafe Order to Existing Customer Basket
              </h3>
              <p className="text-[11px] text-rose-200/90 font-medium">
                Attach {cartItems.length} items (₹{safeCartTotal.toFixed(2)}) to an active customer visit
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

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search by customer name, order number (e.g. VW157), or phone..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FAF7F7] border border-gray-300 text-xs font-bold text-[#2E070F] focus:bg-white focus:outline-none focus:border-[#84353F]"
            />
          </div>

          {/* Baskets List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-700">
                Active Open Customer Baskets ({filteredBaskets.length})
              </span>
              <span className="text-[10px] text-gray-500">
                Click a basket to select
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-gray-500">
                Loading active customer baskets...
              </div>
            ) : filteredBaskets.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[#FAF7F7] border border-gray-200 text-xs text-gray-500 space-y-1">
                <p className="font-bold text-gray-700">No active customer baskets match your search</p>
                <p className="text-[11px] text-gray-400">
                  Use &quot;Create New Basket&quot; if this customer does not have an active basket yet.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1 custom-scroll">
                {filteredBaskets.map((b: any) => {
                  const isSelected = selectedBasketId === b.id;
                  const hasName = Boolean(b.customer_name && b.customer_name.trim());
                  const orderNo = formatDisplayOrderNumber(b.order_number, b.id);
                  const displayTitle = hasName ? b.customer_name.trim() : orderNo;
                  const isMember = Boolean(b.membership_name || b.membership_tier);
                  const currentAmount = Number(b.grand_total) || 0;
                  const activitiesCount = (b.items || []).filter((it: any) => it.item_type === 'ENTERTAINMENT').length + (b.active_sessions_count || 0);
                  const cafeCount = (b.items || []).filter((it: any) => it.item_type === 'CAFE' || (it.item_type !== 'ENTERTAINMENT' && !it.session_start)).length;

                  return (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBasketId(b.id)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#FAF3F4] border-2 border-[#84353F] shadow-sm ring-1 ring-[#84353F]/20'
                          : 'bg-[#FAF7F7] hover:bg-white border-gray-200 hover:border-[#84353F]/60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center space-x-1.5 flex-wrap">
                          <span className="font-extrabold text-xs text-[#2E070F] truncate">
                            {displayTitle}
                          </span>
                          {isMember && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-0.5 shrink-0">
                              <Sparkles className="w-2.5 h-2.5 text-amber-700" />
                              <span>{b.membership_name || 'Member'}</span>
                            </span>
                          )}
                          {isSelected && (
                            <span className="px-1.5 py-0.2 rounded-md text-[9px] font-black uppercase tracking-wider bg-[#84353F] text-white shrink-0">
                              SELECTED
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-2 text-[10.5px] font-mono text-gray-500 mt-0.5">
                          <span>Order No: <strong className="text-[#84353F]">{orderNo}</strong></span>
                          {b.customer_phone && (
                            <>
                              <span>•</span>
                              <span>{b.customer_phone}</span>
                            </>
                          )}
                        </div>

                        <div className="text-[10px] text-gray-600 font-medium mt-1 flex items-center space-x-2">
                          {activitiesCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-rose-900">
                              <Gamepad2 className="w-3 h-3 text-[#84353F]" />
                              {activitiesCount} {activitiesCount === 1 ? 'Activity' : 'Activities'}
                            </span>
                          )}
                          {cafeCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-900">
                              <Coffee className="w-3 h-3 text-amber-800" />
                              {cafeCount} Cafe
                            </span>
                          )}
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-emerald-100 text-emerald-800">
                            {b.status}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-gray-400 uppercase font-bold block">Current Bill</span>
                        <span className="font-mono font-black text-sm text-[#84353F]">
                          ₹{currentAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Basket Confirmation Bar */}
          {selectedBasket && (
            <div className="p-3 rounded-2xl bg-rose-50/70 border border-[#84353F]/30 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-gray-500 block">Target Customer Basket</span>
                <span className="font-black text-[#2E070F]">
                  {selectedBasket.customer_name ? selectedBasket.customer_name.trim() : formatDisplayOrderNumber(selectedBasket.order_number, selectedBasket.id)}
                </span>
                <span className="text-[10px] font-mono text-[#84353F] ml-1.5 font-bold">
                  ({formatDisplayOrderNumber(selectedBasket.order_number, selectedBasket.id)})
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-gray-500 block">New Basket Total</span>
                <span className="font-mono font-black text-[#84353F] text-sm">
                  ₹{((Number(selectedBasket.grand_total) || 0) + safeCartTotal).toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || !selectedBasketId || cartItems.length === 0}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] via-[#9C414B] to-[#782834] hover:brightness-110 active:scale-[0.99] text-white text-xs font-black shadow-maroon transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>
              {submitting
                ? 'Attaching Items...'
                : `Add ${cartItems.length} Items to Basket (₹${safeCartTotal.toFixed(2)})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
