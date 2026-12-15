import React, { useState } from 'react';
import { X, Square, ShoppingBag, CreditCard } from 'lucide-react';
import { LiveSession } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { useCart } from '../../context/CartContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  session: LiveSession | null;
}

export const StopSessionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  session
}) => {
  const { stopSession } = useLiveTimers();
  const { addItem, setIsCheckoutOpen, loadOpenBill, refreshOpenBills } = useCart();
  const [loading, setLoading] = useState(false);

  if (!isOpen || !session) return null;

  const handleStopAndAddToCart = async () => {
    setLoading(true);
    try {
      const res = await stopSession(session.id);
      if (res.success) {
        if (res.billId) {
          await loadOpenBill(res.billId);
          await refreshOpenBills();
        } else {
          const sum = res.summary;
          addItem({
            itemType: 'ENTERTAINMENT',
            referenceId: sum.serviceId,
            name: `${sum.serviceName} (${sum.stationName || 'Station'})`,
            quantity: 1,
            unitPrice: sum.baseCharge,
            taxRate: sum.gstRate,
            session_duration_mins: sum.totalDurationMins,
            raw_charge: sum.rawBaseCharge,
            min_charge: sum.minChargeAmount,
            min_charge_applied: sum.minChargeApplied ? 1 : 0,
            modifiers: (sum.itemizedAddons || []).map((a: any) => ({
              name: a.name,
              price: a.totalPrice
            }))
          });
        }
        onClose();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleStopAndPayNow = async () => {
    setLoading(true);
    try {
      const res = await stopSession(session.id);
      if (res.success) {
        if (res.billId) {
          await loadOpenBill(res.billId);
          await refreshOpenBills();
        } else {
          const sum = res.summary;
          addItem({
            itemType: 'ENTERTAINMENT',
            referenceId: sum.serviceId,
            name: `${sum.serviceName} (${sum.stationName || 'Station'})`,
            quantity: 1,
            unitPrice: sum.baseCharge,
            taxRate: sum.gstRate,
            session_duration_mins: sum.totalDurationMins,
            raw_charge: sum.rawBaseCharge,
            min_charge: sum.minChargeAmount,
            min_charge_applied: sum.minChargeApplied ? 1 : 0,
            modifiers: (sum.itemizedAddons || []).map((a: any) => ({
              name: a.name,
              price: a.totalPrice
            }))
          });
        }
        onClose();
        setIsCheckoutOpen(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-lg bg-red-50 text-[#D9232E]">
              <Square className="w-4 h-4 fill-current" />
            </div>
            <h3 className="text-base font-bold text-gray-900">
              End Session: {session.station_name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cost Summary Breakdown */}
        <div className="p-5 space-y-4">
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-2 text-xs">
            <div className="flex justify-between text-gray-500">
              <span>Station / Service:</span>
              <span className="font-semibold text-gray-900">{session.station_name} ({session.service_short_name})</span>
            </div>

            <div className="flex justify-between text-gray-500">
              <span>Customer:</span>
              <span className="font-semibold text-gray-900">{session.customer_name || 'Walk-in Guest'}</span>
            </div>

            <div className="flex justify-between text-gray-500">
              <span>Billable Duration:</span>
              <span className="font-bold text-gray-900 font-mono">{session.liveBillableMins || 1} minutes</span>
            </div>

            {session.minChargeApplied ? (
              <div className="p-2.5 bg-rose-50/70 border border-rose-200 rounded-lg space-y-1 my-1">
                <div className="flex justify-between text-gray-600">
                  <span>Actual Usage:</span>
                  <span className="font-mono">₹{Number(session.rawBaseCharge || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#84353F] font-bold">
                  <span>Minimum Charge Floor:</span>
                  <span className="font-mono">₹{Number(session.minChargeAmount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-gray-900 font-bold pt-1 border-t border-rose-200/60">
                  <span>Final Service Charge:</span>
                  <span className="font-mono text-[#84353F]">₹{Number(session.currentBaseCharge || 0).toFixed(2)}</span>
                </div>
              </div>
            ) : (
              <div className="flex justify-between text-gray-500">
                <span>Base Rate Charge:</span>
                <span className="font-mono text-gray-900">₹{(session.currentBaseCharge || 0).toFixed(2)}</span>
              </div>
            )}

            {(session.currentDiscountAmount || 0) > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Member / Promo Discount:</span>
                <span className="font-mono">-₹{(session.currentDiscountAmount || 0).toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-gray-500">
              <span>GST (CGST + SGST):</span>
              <span className="font-mono text-gray-900">₹{(session.currentGstAmount || 0).toFixed(2)}</span>
            </div>

            <div className="pt-2 border-t border-gray-200 flex justify-between text-sm font-bold text-gray-900">
              <span>Final Calculated Amount:</span>
              <span className="text-xl font-bold font-mono text-[#D9232E]">
                ₹{(session.currentRunningAmount || 0).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-2">
            <button
              disabled={loading}
              onClick={handleStopAndPayNow}
              className="w-full py-2.5 px-4 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center space-x-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>End &amp; Pay Immediately</span>
            </button>

            <button
              disabled={loading}
              onClick={handleStopAndAddToCart}
              className="w-full py-2.5 px-4 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold text-xs border border-gray-200 transition-colors flex items-center justify-center space-x-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-gray-600" />
              <span>End &amp; Add to Open Bill</span>
            </button>

            <button
              onClick={onClose}
              className="w-full py-2 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
