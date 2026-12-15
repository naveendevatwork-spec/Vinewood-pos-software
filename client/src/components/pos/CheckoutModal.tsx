import React, { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  Banknote,
  QrCode,
  Split,
  Award,
  AlertCircle,
  Gamepad2,
  Coffee,
  Check,
  Receipt,
  Sparkles
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onPaymentSuccess?: (bill: any) => void;
}

export const CheckoutModal: React.FC<Props> = ({ isOpen, onClose, onPaymentSuccess }) => {
  const {
    items,
    customer,
    activeBill,
    orderNumber,
    subtotal,
    discountTotal,
    cgstAmount,
    sgstAmount,
    grandTotal,
    completePayment
  } = useCart();

  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('UPI');
  const [cashReceived, setCashReceived] = useState<string>(String(grandTotal));
  const [upiRef, setUpiRef] = useState('');
  const [cardRef, setCardRef] = useState('');
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);

  // Split payment state
  const [splitCash, setSplitCash] = useState<string>(String(Math.floor(grandTotal / 2)));
  const [splitUpi, setSplitUpi] = useState<string>(String(Math.round((grandTotal - Math.floor(grandTotal / 2)) * 100) / 100));
  const [splitCard, setSplitCard] = useState<string>('0');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Points discount calculation
  let pointsDiscount = 0;
  if (useLoyaltyPoints && customer && (customer.loyalty_points_balance || customer.points_balance) && (customer.loyalty_points_balance || customer.points_balance || 0) >= 100) {
    const pts = customer.loyalty_points_balance || customer.points_balance || 0;
    const redeemUnits = Math.floor(pts / 100);
    pointsDiscount = Math.min(redeemUnits * 50, grandTotal);
  }

  const effectiveGrandTotal = Math.max(0, grandTotal - pointsDiscount);
  const cashReceivedNum = Number(cashReceived) || 0;
  const changeDue = Math.max(0, cashReceivedNum - effectiveGrandTotal);

  const splitTotal = (Number(splitCash) || 0) + (Number(splitUpi) || 0) + (Number(splitCard) || 0);

  // Synchronize payment tendered and split totals with effectiveGrandTotal whenever modal opens or total updates
  // Unconditionally placed before any early returns to strictly adhere to React Rules of Hooks
  useEffect(() => {
    if (isOpen) {
      setCashReceived(String(effectiveGrandTotal));
      setSplitCash(String(Math.floor(effectiveGrandTotal / 2)));
      setSplitUpi(String(Math.round((effectiveGrandTotal - Math.floor(effectiveGrandTotal / 2)) * 100) / 100));
      setSplitCard('0');
      setErrorMsg('');
    }
  }, [isOpen, effectiveGrandTotal]);

  if (!isOpen) return null;

  const displayOrderNo = formatDisplayOrderNumber(activeBill?.order_number || orderNumber, activeBill?.id);
  const hasName = Boolean(customer?.name?.trim() || activeBill?.customer_name?.trim());
  const displayCustomerName = hasName ? (customer?.name?.trim() || activeBill?.customer_name?.trim()) : displayOrderNo;

  const handlePay = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const paymentsList: any[] = [];

      if (paymentMode === 'CASH') {
        if (cashReceivedNum < effectiveGrandTotal) {
          setErrorMsg('Tendered cash cannot be less than the total bill payable.');
          setLoading(false);
          return;
        }
        paymentsList.push({
          paymentMethod: 'CASH',
          amount: effectiveGrandTotal,
          amountTendered: cashReceivedNum,
          changeGiven: changeDue
        });
      } else if (paymentMode === 'UPI') {
        paymentsList.push({
          paymentMethod: 'UPI',
          amount: effectiveGrandTotal,
          reference_number: upiRef || `UPI-${Date.now().toString().slice(-6)}`
        });
      } else if (paymentMode === 'CARD') {
        paymentsList.push({
          paymentMethod: 'CARD',
          amount: effectiveGrandTotal,
          reference_number: cardRef || 'POS-CARD-AUTH'
        });
      } else if (paymentMode === 'SPLIT') {
        if (Math.abs(splitTotal - effectiveGrandTotal) > 0.05) {
          setErrorMsg(`Split payments total (₹${splitTotal}) must match Grand Total (₹${effectiveGrandTotal}).`);
          setLoading(false);
          return;
        }
        if (Number(splitCash) > 0) {
          paymentsList.push({ paymentMethod: 'CASH', amount: Number(splitCash) });
        }
        if (Number(splitUpi) > 0) {
          paymentsList.push({ paymentMethod: 'UPI', amount: Number(splitUpi), reference_number: upiRef || 'UPI-SPLIT' });
        }
        if (Number(splitCard) > 0) {
          paymentsList.push({ paymentMethod: 'CARD', amount: Number(splitCard), reference_number: cardRef || 'CARD-SPLIT' });
        }
      }

      const res = await completePayment(paymentsList, `Settled via Basket Checkout (${displayOrderNo})`);
      if (res) {
        if (onPaymentSuccess) {
          onPaymentSuccess(res);
        }
        onClose();
      } else {
        setErrorMsg('Payment processing failed.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Payment error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fadeIn select-none">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#4A1420] via-[#84353F] to-[#5C1B28] text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-white">
              <Receipt className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight text-white leading-tight">
                Final Checkout &amp; Basket Settlement
              </h3>
              <p className="text-[11px] text-rose-200/90 font-medium">
                {hasName && <span className="font-bold">{displayCustomerName} • </span>}Order No: <span className="font-mono font-bold">{displayOrderNo}</span>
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
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-bold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Basket Overview Banner */}
          <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-[#84353F]/30 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
                {hasName ? 'Customer & Order' : 'Order Identifier'}
              </span>
              <div className="flex items-center space-x-2 mt-0.5">
                <span className="font-black text-sm text-[#2E070F]">{displayCustomerName}</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black font-mono bg-[#84353F] text-white">
                  Order No: {displayOrderNo}
                </span>
              </div>
              <div className="text-[10.5px] text-gray-500 mt-1 font-mono">
                Visit Date: {new Date(activeBill?.created_at || Date.now()).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}, {new Date(activeBill?.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-gray-500 block">Total Items &amp; Services</span>
              <span className="font-mono font-black text-xs text-[#84353F]">{items.length} items</span>
            </div>
          </div>

          {/* Activities & Bill Items Breakdown Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-700">
                Itemized Activities &amp; Services
              </span>
              <span className="text-[10px] font-mono text-gray-500">
                {items.length} item{items.length === 1 ? '' : 's'}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="p-4 text-center rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-500">
                No items or activities on this customer basket.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs max-h-52 overflow-y-auto custom-scroll">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F7] text-[10px] uppercase font-black text-gray-500 border-b border-gray-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Activity / Item</th>
                      <th className="py-2 px-2 text-center">Type</th>
                      <th className="py-2 px-2 text-center">Duration / Qty</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((it, idx) => {
                      const isGaming = it.item_type === 'ENTERTAINMENT';
                      const isCafe = it.item_type === 'CAFE';
                      const isAddon = it.item_type === 'ADDON';
                      const durationMins = it.session_duration_mins;
                      const durationDisplay = isGaming
                        ? (durationMins ? (durationMins >= 60 ? `${Math.floor(durationMins / 60)}h ${durationMins % 60}m` : `${durationMins}m`) : '-')
                        : `Qty: ${it.quantity || 1}`;

                      return (
                        <tr key={idx} className="hover:bg-rose-50/30 transition-colors">
                          <td className="py-2 px-3">
                            <div className="font-extrabold text-[#2E070F] flex items-center gap-1.5">
                              {isGaming ? <Gamepad2 className="w-3.5 h-3.5 text-[#84353F] shrink-0" /> : isCafe ? <Coffee className="w-3.5 h-3.5 text-amber-800 shrink-0" /> : null}
                              <span className="truncate">{it.name}</span>
                            </div>
                            {it.additional_charge_reason && (
                              <div className="text-[10px] text-amber-800 font-medium">Reason: {it.additional_charge_reason}</div>
                            )}
                            {it.modifiers && it.modifiers.length > 0 && (
                              <div className="text-[10px] text-gray-500">({it.modifiers.map((m: any) => m.name).join(', ')})</div>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              isGaming ? 'bg-[#84353F]/10 text-[#84353F]' : isCafe ? 'bg-amber-100 text-amber-800' : isAddon ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-700'
                            }`}>
                              {isGaming ? 'Gaming' : isCafe ? 'Cafe' : isAddon ? 'Addon' : (it.item_type || 'Item')}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono text-[11px] text-gray-700">
                            {durationDisplay}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-black text-xs text-[#84353F]">
                            ₹{Number(it.total_amount || (it.quantity * it.unit_price)).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bill Summary Box */}
          <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 space-y-1.5 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span className="font-mono font-bold text-[#2E070F]">₹{subtotal.toFixed(2)}</span>
            </div>
            {discountTotal > 0 && (
              <div className="flex justify-between text-[#84353F] font-bold">
                <span>Discounts &amp; Privileges</span>
                <span className="font-mono">-₹{discountTotal.toFixed(2)}</span>
              </div>
            )}
            {(cgstAmount + sgstAmount) > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>GST (CGST + SGST)</span>
                <span className="font-mono font-bold">₹{(cgstAmount + sgstAmount).toFixed(2)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-gray-200 flex justify-between items-baseline">
              <span className="font-black text-sm uppercase text-[#2E070F]">Total Payable:</span>
              <span className="text-2xl font-black font-mono text-[#84353F]">
                ₹{effectiveGrandTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2">
            <span className="text-[11px] font-black uppercase text-gray-600 block">
              Payment Method
            </span>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'UPI', label: 'UPI QR', icon: QrCode },
                { id: 'CASH', label: 'Cash', icon: Banknote },
                { id: 'CARD', label: 'Card', icon: CreditCard },
                { id: 'SPLIT', label: 'Split', icon: Split }
              ].map(tab => {
                const Icon = tab.icon;
                const isSelected = paymentMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaymentMode(tab.id as any)}
                    className={`py-2 px-2 rounded-xl border text-xs font-black flex flex-col items-center justify-center space-y-1 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#84353F] border-[#84353F] text-white shadow-xs'
                        : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[10px]">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CASH MODE: Tendered & Change */}
          {paymentMode === 'CASH' && (
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-200 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-gray-700">Cash Received (₹):</span>
                <input
                  type="number"
                  step="any"
                  value={cashReceived}
                  onChange={e => setCashReceived(e.target.value)}
                  className="w-32 px-2.5 py-1.5 text-xs font-bold font-mono bg-white border border-gray-300 rounded-xl text-right text-gray-900 focus:outline-none focus:border-[#84353F]"
                />
              </div>
              {cashReceivedNum > 0 && (
                <div className="flex items-center justify-between pt-1 border-t border-gray-200 text-xs font-bold">
                  <span className="text-gray-600">Change Due:</span>
                  <span className="font-mono text-emerald-800 text-sm">
                    ₹{changeDue.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* UPI MODE: QR Display */}
          {paymentMode === 'UPI' && (
            <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200 text-center space-y-2">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(`upi://pay?pa=vinewood@okhdfcbank&pn=VINEWOOD&am=${effectiveGrandTotal}&cu=INR`)}`}
                alt="UPI QR"
                className="w-32 h-32 mx-auto rounded-xl shadow-xs bg-white p-2 border border-gray-200"
              />
              <span className="text-[10px] text-gray-500 font-mono block">Scan with any UPI app (GPay / PhonePe / Paytm)</span>
            </div>
          )}

          {/* SPLIT MODE */}
          {paymentMode === 'SPLIT' && (
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-200 space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 mb-0.5">Cash (₹)</label>
                  <input
                    type="number"
                    value={splitCash}
                    onChange={e => setSplitCash(e.target.value)}
                    className="w-full px-2 py-1 text-xs font-mono font-bold bg-white border border-gray-300 rounded-lg text-right"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 mb-0.5">UPI (₹)</label>
                  <input
                    type="number"
                    value={splitUpi}
                    onChange={e => setSplitUpi(e.target.value)}
                    className="w-full px-2 py-1 text-xs font-mono font-bold bg-white border border-gray-300 rounded-lg text-right"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 mb-0.5">Card (₹)</label>
                  <input
                    type="number"
                    value={splitCard}
                    onChange={e => setSplitCard(e.target.value)}
                    className="w-full px-2 py-1 text-xs font-mono font-bold bg-white border border-gray-300 rounded-lg text-right"
                  />
                </div>
              </div>
              <div className="flex justify-between pt-1 border-t border-gray-200 font-mono text-[11px]">
                <span>Total Split: ₹{splitTotal.toFixed(2)}</span>
                <span className={Math.abs(splitTotal - effectiveGrandTotal) < 0.05 ? 'text-emerald-700 font-bold' : 'text-red-600 font-bold'}>
                  Target: ₹{effectiveGrandTotal.toFixed(2)}
                </span>
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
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
            disabled={loading || items.length === 0}
            onClick={handlePay}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-maroon transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
          >
            <span>{loading ? 'Processing...' : `Complete Payment & Close Basket (₹${effectiveGrandTotal.toFixed(2)})`}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
