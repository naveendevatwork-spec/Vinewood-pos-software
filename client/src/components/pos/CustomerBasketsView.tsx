import React, { useState } from 'react';
import {
  Gamepad2,
  Plus,
  Play,
  Pause,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Sparkles,
  Phone,
  Receipt,
  User,
  AlertCircle,
  Eye,
  Trash2,
  X
} from 'lucide-react';
import { Station, Service, LiveSession } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { useCart } from '../../context/CartContext';
import { AddServiceToBasketModal } from './AddServiceToBasketModal';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';

interface Props {
  stations: Station[];
  services: Service[];
  onOpenTransferModal: (session: LiveSession) => void;
  onOpenAddBasketModal: () => void;
  removedBasketIds: number[];
  onRemoveBasket: (basketId: number) => void;
}

export const CustomerBasketsView: React.FC<Props> = ({
  stations,
  services,
  onOpenTransferModal,
  onOpenAddBasketModal,
  removedBasketIds,
  onRemoveBasket
}) => {
  const { sessions, pauseSession, resumeSession, stopSession } = useLiveTimers();
  const { openBills, activeBill, loadOpenBill, refreshOpenBills } = useCart();

  const [activeBasketForAddService, setActiveBasketForAddService] = useState<any | null>(null);
  const [stoppingSessionId, setStoppingSessionId] = useState<number | null>(null);

  const safeSessions = Array.isArray(sessions) ? sessions : [];
  const safeOpenBills = Array.isArray(openBills) ? openBills : [];

  // Filter entertainment or unified bills and exclude staff-removed baskets
  const entertainmentBaskets = safeOpenBills.filter(b =>
    !removedBasketIds.includes(b.id) &&
    (b.bill_type === 'ENTERTAINMENT' || b.bill_type === 'UNIFIED' || b.orderType === 'ENTERTAINMENT' || b.active_sessions_count > 0)
  );

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStop = async (sessionId: number, basketId: number) => {
    if (stoppingSessionId === sessionId) return;
    setStoppingSessionId(sessionId);
    try {
      await stopSession(sessionId);
      await refreshOpenBills();
      // Reload current bill in panel to display new line item
      await loadOpenBill(basketId);
    } catch (e: any) {
      console.error('Failed to complete service', e);
      alert(e.message || 'Failed to complete service.');
    } finally {
      setStoppingSessionId(null);
    }
  };

  if (entertainmentBaskets.length === 0) {
    return (
      <div className="py-14 px-6 rounded-3xl bg-[#FAF7F7] border-2 border-dashed border-gray-300 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-[#84353F]/10 text-[#84353F] flex items-center justify-center mx-auto shadow-xs">
          <Gamepad2 className="w-8 h-8" />
        </div>
        <div className="max-w-md mx-auto space-y-1">
          <h3 className="text-base font-black text-[#2E070F]">No Active Customer Baskets</h3>
          <p className="text-xs text-gray-500 font-medium">
            Open Sessions begins empty each business day. Click <span className="font-bold text-[#84353F]">+ ADD SESSION</span> above to create a customer basket when guests arrive.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddBasketModal}
          className="px-5 py-2.5 rounded-2xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-maroon inline-flex items-center space-x-2 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4 text-white" />
          <span>+ ADD SESSION</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {entertainmentBaskets.map(basket => {
        const isSelected = activeBill?.id === basket.id;
        const orderRef = formatDisplayOrderNumber(basket.order_number, basket.id);
        const customerName = basket.customer_name ? basket.customer_name.trim() : orderRef;
        const isMember = Boolean(basket.customer_id && (basket.membership_name || basket.membership_tier));

        // Find all active/running/paused sessions linked to this basket
        const liveServices = safeSessions.filter(s => s && s.bill_id === basket.id);

        // Find all completed entertainment line items already attached to this basket's bill
        const completedServices = (basket.items || []).filter((it: any) =>
          it.item_type === 'ENTERTAINMENT' && it.session_start
        );

        const runningCount = liveServices.filter(s => s.status === 'RUNNING').length;
        const pausedCount = liveServices.filter(s => s.status === 'PAUSED').length;
        const liveTotalCount = liveServices.length;
        const completedCount = completedServices.length;
        const totalServicesCount = liveTotalCount + completedCount;

        // Overall status
        let basketStatusBadge = 'OPEN';
        let basketStatusClass = 'bg-gray-100 text-gray-700 border-gray-300';
        if (runningCount > 0) {
          basketStatusBadge = 'LIVE ACTIVITY';
          basketStatusClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
        } else if (pausedCount > 0) {
          basketStatusBadge = 'PAUSED';
          basketStatusClass = 'bg-amber-100 text-amber-800 border-amber-300';
        } else if (completedCount > 0) {
          basketStatusBadge = 'READY TO BILL';
          basketStatusClass = 'bg-blue-100 text-blue-800 border-blue-300';
        }

        // Live total running value of this basket
        const liveRunningTotal = liveServices.reduce((acc, s) => acc + (Number(s.currentRunningAmount) || 0), 0);
        const billedTotal = Number(basket.grand_total) || 0;
        const totalBasketValue = liveRunningTotal + billedTotal;

        return (
          <div
            key={basket.id}
            className={`rounded-3xl p-5 md:p-6 bg-[#FAF7F7] border transition-all shadow-md hover:shadow-lg ${
              isSelected
                ? 'border-[#84353F] ring-2 ring-[#84353F]/20 bg-white'
                : 'border-white/80 hover:border-[#84353F]/40'
            }`}
          >
            {/* Basket Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-200/80 gap-3">
              <div className="flex items-center space-x-3.5">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-white shrink-0 shadow-sm ${
                  runningCount > 0 ? 'bg-gradient-to-br from-emerald-600 to-teal-700' : 'bg-gradient-to-br from-[#84353F] to-[#9C414B]'
                }`}>
                  <User className="w-5 h-5" />
                </div>

                <div>
                  <div className="flex items-center space-x-2.5">
                    <h3 className="font-black text-sm md:text-base text-[#2E070F] tracking-tight">
                      {customerName}
                    </h3>
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg bg-rose-50 text-[#84353F] border border-rose-200">
                      {orderRef}
                    </span>
                    {isMember && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-700" />
                        <span>{basket.membership_name || 'VIP Member'}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-3 text-xs text-gray-500 mt-1">
                    {basket.customer_phone && (
                      <span className="font-mono flex items-center gap-1">
                        <Phone className="w-3 h-3 text-gray-400" /> {basket.customer_phone}
                      </span>
                    )}
                    <span className="text-gray-300">•</span>
                    <span className="font-semibold text-gray-700">
                      {totalServicesCount} {totalServicesCount === 1 ? 'Service' : 'Services'}
                    </span>
                    {runningCount > 0 && (
                      <>
                        <span className="text-gray-300">•</span>
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                          {runningCount} Live
                        </span>
                      </>
                    )}
                    {completedCount > 0 && (
                      <>
                        <span className="text-gray-300">•</span>
                        <span className="text-gray-600 font-medium">{completedCount} Completed</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Basket Header Right: Status & Quick Actions */}
              <div className="flex items-center space-x-2.5 shrink-0 self-end sm:self-center">
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${basketStatusClass}`}>
                  {basketStatusBadge}
                </span>

                <button
                  type="button"
                  onClick={() => setActiveBasketForAddService(basket)}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-xs flex items-center space-x-1 cursor-pointer transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ ADD SERVICE</span>
                </button>

                <button
                  type="button"
                  onClick={() => loadOpenBill(basket.id)}
                  title="View Bill in Right Panel"
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-[#2E070F] text-white border-[#2E070F]'
                      : 'bg-white hover:bg-gray-100 text-gray-800 border-gray-300'
                  }`}
                >
                  {isSelected ? '✓ Selected' : 'View Bill'}
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveBasket(basket.id)}
                  title="Remove from working slide (keeps sessions and bill safe)"
                  className="p-1.5 rounded-xl text-gray-400 hover:text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Services List inside this Basket */}
            <div className="mt-4 space-y-2.5">
              
              {/* Empty state if no services yet */}
              {totalServicesCount === 0 && (
                <div className="py-6 px-4 rounded-2xl bg-white border border-gray-200 text-center space-y-2">
                  <p className="text-xs text-gray-500 font-medium">
                    This basket has no services assigned yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveBasketForAddService(basket)}
                    className="text-xs font-black text-[#84353F] hover:underline cursor-pointer"
                  >
                    + Assign Entertainment Station Now
                  </button>
                </div>
              )}

              {/* 1. Live Running or Paused Services */}
              {liveServices.map(session => {
                const isRunning = session.status === 'RUNNING';
                const isPaused = session.status === 'PAUSED';
                const elapsedSecs = session.liveElapsedSeconds || 0;
                const runningPrice = session.currentRunningAmount || 0;

                return (
                  <div
                    key={session.id}
                    className="p-3.5 rounded-2xl bg-white border border-gray-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:border-[#84353F]/50 transition-all"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold ${
                        isRunning ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        <Gamepad2 className="w-4 h-4" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <h4 className="font-extrabold text-xs md:text-sm text-[#2E070F] truncate">
                            {session.service_name} • <span className="text-[#84353F]">{session.station_name}</span>
                          </h4>
                          <span className="font-mono text-[10px] text-gray-500 font-bold bg-gray-100 px-1.5 py-0.2 rounded">
                            {session.station_code}
                          </span>
                        </div>

                        {/* Meta status & duration */}
                        <div className="flex items-center space-x-2 text-[11px] text-gray-500 mt-0.5">
                          {isRunning ? (
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-black uppercase bg-emerald-500 text-white flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
                              LIVE
                            </span>
                          ) : (
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-black uppercase bg-amber-500 text-white flex items-center gap-1">
                              PAUSED
                            </span>
                          )}

                          <span className="font-mono font-bold text-gray-800">
                            ⏱ {formatTimer(elapsedSecs)} ({session.liveDurationMins || Math.ceil(elapsedSecs / 60)} mins)
                          </span>

                          <span className="text-gray-300">•</span>
                          <span className="font-mono font-extrabold text-[#84353F]">
                            Running: ₹{Number(runningPrice).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Controls on Live Service: Pause/Resume, Transfer, Done */}
                    <div className="flex items-center space-x-1.5 shrink-0 self-end sm:self-center">
                      {isRunning ? (
                        <button
                          type="button"
                          onClick={() => pauseSession(session.id)}
                          className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
                        >
                          <Pause className="w-3 h-3 text-amber-700" />
                          <span>Pause</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => resumeSession(session.id)}
                          className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
                        >
                          <Play className="w-3 h-3 text-emerald-700 fill-emerald-700" />
                          <span>Resume</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenTransferModal(session)}
                        className="px-2.5 py-1 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200 text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
                      >
                        <ArrowRightLeft className="w-3 h-3 text-gray-500" />
                        <span>Transfer</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStop(session.id, basket.id)}
                        disabled={stoppingSessionId === session.id}
                        className="px-3.5 py-1 rounded-xl bg-[#84353F] hover:bg-[#52131D] text-white text-xs font-black shadow-xs flex items-center space-x-1 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3 text-white" />
                        <span>{stoppingSessionId === session.id ? 'Finalizing...' : 'DONE'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* 2. Completed Services (Pushed to Bill) */}
              {completedServices.map((it: any, idx: number) => {
                return (
                  <div
                    key={`comp-${idx}`}
                    className="p-3 rounded-2xl bg-[#EFECEC]/70 border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-gray-200 text-gray-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-extrabold text-gray-900 truncate">{it.name}</span>
                          <span className="px-2 py-0.2 rounded-full text-[9px] font-black uppercase bg-gray-200 text-gray-700 border border-gray-300">
                            COMPLETED
                          </span>
                        </div>
                        <div className="text-[10px] text-gray-500 font-mono mt-0.5">
                          Duration: {it.session_duration_mins || 0} mins • Added to Customer Bill
                        </div>
                      </div>
                    </div>

                    <div className="font-mono font-bold text-gray-900 shrink-0 self-end sm:self-center">
                      ₹{Number(it.total_amount || (it.unit_price * it.quantity)).toFixed(2)}
                    </div>
                  </div>
                );
              })}

            </div>

            {/* Basket Footer Summary */}
            <div className="mt-4 pt-3 border-t border-gray-200/80 flex items-center justify-between text-xs">
              <span className="text-gray-500 font-medium">
                Basket Bill Total: <span className="font-bold text-[#2E070F] font-mono">₹{totalBasketValue.toFixed(2)}</span>
              </span>
              <button
                type="button"
                onClick={() => loadOpenBill(basket.id)}
                className="text-xs font-black text-[#84353F] hover:text-[#52131D] hover:underline cursor-pointer flex items-center space-x-1"
              >
                <span>Settle / Collect Payment →</span>
              </button>
            </div>

          </div>
        );
      })}

      {/* Add Service Modal */}
      {activeBasketForAddService && (
        <AddServiceToBasketModal
          isOpen={Boolean(activeBasketForAddService)}
          onClose={() => setActiveBasketForAddService(null)}
          basket={activeBasketForAddService}
          stations={stations}
          services={services}
        />
      )}
    </div>
  );
};
