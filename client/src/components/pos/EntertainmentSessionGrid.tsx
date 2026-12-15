import React, { useState } from 'react';
import {
  Gamepad2,
  Play,
  Pause,
  Clock,
  User,
  Receipt,
  QrCode,
  Sparkles,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  XCircle,
  Coffee,
  Plus,
  Zap,
  Check,
  ArrowRightLeft,
  RefreshCw,
  ShoppingBag,
  X
} from 'lucide-react';
import { Station, Service, LiveSession } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';
import { useCart } from '../../context/CartContext';
import { AddAccessoryModal } from './AddAccessoryModal';
import { AddCustomerBasketModal } from './AddCustomerBasketModal';

interface Props {
  stations: Station[];
  services: Service[];
  onOpenStartModal: (station: Station) => void;
  onOpenDetailModal: (session: LiveSession) => void;
  onOpenTransferModal: (session: LiveSession) => void;
  onOpenStopModal?: (session: LiveSession) => void;
  onOpenLiveStationView?: (code: string) => void;
}

export const EntertainmentSessionGrid: React.FC<Props> = ({
  stations,
  services,
  onOpenStartModal,
  onOpenDetailModal,
  onOpenTransferModal,
  onOpenLiveStationView
}) => {

  const { sessions, pauseSession, resumeSession, stopSession, refreshSessions } = useLiveTimers();
  const { addItem, setCustomer, customer, loadOpenBill, refreshOpenBills, activeBill, openBills } = useCart();
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [selectedSessionForAccessory, setSelectedSessionForAccessory] = useState<{ session: LiveSession; station: Station } | null>(null);
  const [showOrphanModal, setShowOrphanModal] = useState(false);
  const [finishingSessionIds, setFinishingSessionIds] = useState<Set<number>>(new Set());

  // Customer Basket Assignment state on DONE
  const [pendingDoneSession, setPendingDoneSession] = useState<{ session: LiveSession; stationName: string } | null>(null);
  const [showSelectBasketModal, setShowSelectBasketModal] = useState(false);
  const [isAddBasketModalOpenForDone, setIsAddBasketModalOpenForDone] = useState(false);

  const handleAddAccessoryToSession = async (accessory: { id?: number; name: string; price: number; quantity: number }) => {
    if (!selectedSessionForAccessory) return;
    const { session, station } = selectedSessionForAccessory;
    try {
      const billId = session.bill_id;
      if (billId) {
        await fetch(`/api/bills/${billId}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemType: 'ADDON',
            referenceId: accessory.id || Date.now(),
            name: accessory.name,
            unitPrice: accessory.price,
            quantity: accessory.quantity,
            taxRate: 18.0
          })
        });
        await loadOpenBill(billId);
        await refreshOpenBills();
        await refreshSessions();
      } else {
        addItem({
          item_type: 'ADDON',
          reference_id: accessory.id || Date.now(),
          name: `${accessory.name} (${station.name})`,
          unit_price: accessory.price,
          quantity: accessory.quantity,
          total_amount: accessory.price * accessory.quantity,
          tax_rate: 18.0
        });
      }

      setToastNotice(`✓ Added ${accessory.quantity}x "${accessory.name}" to ${station.name} (${session.customer_name || 'Guest'})'s bill!`);
      setTimeout(() => setToastNotice(null), 3500);
    } catch (e) {
      console.error('Failed to add accessory to session bill', e);
    }
  };

  const handleRemoveAccessoryFromSession = async (session: LiveSession, addonId: number, addonName: string) => {
    try {
      if (session.bill_id) {
        await fetch(`/api/bills/${session.bill_id}/items/${addonId}`, { method: 'DELETE' });
        await refreshSessions();
        await refreshOpenBills();
        setToastNotice(`✓ Removed "${addonName}" from session bill`);
        setTimeout(() => setToastNotice(null), 3000);
      }
    } catch (e) {
      console.error('Failed to remove accessory from bill', e);
    }
  };

  const handleResolveSession = async (sessionId: number, action: 'COMPLETE' | 'CANCEL') => {
    try {
      await fetch(`/api/sessions/${sessionId}/resolve-orphaned`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, notes: 'Resolved from Live Sessions grid' })
      });
      await refreshSessions();
      await refreshOpenBills();
      setToastNotice(`✓ Resolved session #${sessionId} (${action})`);
      setTimeout(() => setToastNotice(null), 3000);
    } catch (e) {
      console.error('Failed to resolve orphaned session', e);
    }
  };

  const handleResolveAllOrphaned = async () => {
    try {
      await fetch('/api/sessions/resolve-all-orphaned', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'COMPLETE', notes: 'Batch resolved interrupted sessions' })
      });
      await refreshSessions();
      await refreshOpenBills();
      setShowOrphanModal(false);
      setToastNotice('✓ All interrupted sessions resolved safely. Active counters updated.');
      setTimeout(() => setToastNotice(null), 3500);
    } catch (e) {
      console.error('Failed to resolve all orphaned sessions', e);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const safeStations = Array.isArray(stations) ? stations : [];
  const safeServices = Array.isArray(services) ? services : [];
  const safeSessions = Array.isArray(sessions) ? sessions : [];

  const stationCards = safeStations.map(st => {
    const activeSession = safeSessions.find(s => s && s.station_id === st.id);
    const service = safeServices.find(sv => sv && sv.id === st.service_id);
    return {
      station: st,
      service,
      session: activeSession
    };
  });

  const filteredStations = stationCards.filter(({ station, service, session }) => {
    if (filterCategory === 'ACTIVE') return session !== undefined;
    if (filterCategory === 'AVAILABLE') return station.status === 'AVAILABLE';
    if (filterCategory === 'GAMING') return service?.category === 'GAMING';
    if (filterCategory === 'POOL') return service?.category === 'POOL';
    if (filterCategory === 'SIMULATOR') return service?.category === 'SIMULATOR';
    if (filterCategory === 'RC') return service?.category === 'RC';
    return true;
  });

  // Dedicated completion and assignment executor
  const executeCompleteSession = async (session: LiveSession, stationName: string, targetBillId: number) => {
    if (finishingSessionIds.has(session.id)) return;
    setFinishingSessionIds(prev => new Set(prev).add(session.id));

    try {
      const result = await stopSession(session.id, { billId: targetBillId });
      if (result && result.success) {
        await refreshSessions();
        await loadOpenBill(targetBillId);
        await refreshOpenBills();

        const basketName = result.bill?.customer_name || result.bill?.order_number || `Basket #${targetBillId}`;
        setToastNotice(`✓ ${stationName} completed and assigned to ${basketName}! Station is now AVAILABLE.`);
        setTimeout(() => setToastNotice(null), 4000);
      } else {
        alert(result?.error || 'Failed to complete session.');
      }
    } catch (err: any) {
      console.error('Failed to stop session', err);
      alert('Error finalizing session: ' + (err.message || 'Unknown error'));
    } finally {
      setFinishingSessionIds(prev => {
        const next = new Set(prev);
        next.delete(session.id);
        return next;
      });
    }
  };

  // Direct DONE handler:
  // Completes session into its associated customer basket or active basket
  const handleDoneSession = async (session: LiveSession, stationName: string) => {
    const targetBillId = session.bill_id || (activeBill ? activeBill.id : null);
    if (!targetBillId) {
      setPendingDoneSession({ session, stationName });
      setShowSelectBasketModal(true);
      return;
    }

    await executeCompleteSession(session, stationName, targetBillId);
  };

  // Dedicated Station Card Renderer for Two-Column Independent Layout
  const renderStationCard = (station: Station, service?: Service, session?: LiveSession) => {
    const isRunning = session && session.status === 'RUNNING';
    const isPaused = session && session.status === 'PAUSED';
    const hasActiveSession = Boolean(session && (session.status === 'RUNNING' || session.status === 'PAUSED'));
    const isMaintenance = !hasActiveSession && (station.status === 'MAINTENANCE' || station.status === 'DISABLED');

    // ==================== 1. ACTIVE RUNNING / PAUSED STATION ====================
    if (hasActiveSession && session) {
      return (
        <div
          key={station.id}
          className="bg-[#FAF7F7] hover:bg-white border border-white/60 hover:border-[#84353F]/50 rounded-3xl p-5 shadow-card hover:shadow-xl flex flex-col justify-between transition-all group relative text-[#2E070F] w-full"
        >
          <div>
            {/* Card Header: Station Name & Status */}
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center space-x-1.5 mb-1">
                  <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-md bg-[#84353F]/10 text-[#84353F] border border-[#84353F]/20">
                    {station.code}
                  </span>
                  {session.customer_membership_id && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5 text-amber-700" /> VIP Member
                    </span>
                  )}
                </div>
                <h4 className="font-black text-base text-[#2E070F] tracking-tight group-hover:text-[#84353F] transition-colors">
                  {station.name}
                </h4>
                <span className="text-xs text-gray-500 font-medium">
                  {service?.name}
                </span>
              </div>

              <div className="flex items-center space-x-1.5">
                {onOpenLiveStationView && (
                  <button
                    onClick={() => onOpenLiveStationView(station.code)}
                    title="Open Customer Live QR Screen"
                    className="p-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#380B12] border border-gray-200 transition-all cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>
                )}

                <span className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-black ${
                  isRunning
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'}`}></span>
                  <span>{isRunning ? 'LIVE' : 'PAUSED'}</span>
                </span>
              </div>
            </div>

            {/* Eye-catching Burgundy Timer Box */}
            <div className="my-3.5 p-4 rounded-2xl bg-gradient-to-br from-[#300C13] to-[#45151D] border border-[#5E1E2A] text-white text-center shadow-inner relative overflow-hidden">
              <div className="text-[10px] font-bold text-rose-300/80 uppercase tracking-widest mb-0.5">
                Elapsed Billable Time
              </div>
              <div className="text-3xl font-black font-mono tracking-tight text-white drop-shadow-md">
                {formatTimer(session.liveElapsedSeconds || 0)}
              </div>

              <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-rose-200/80 font-medium">Running Amount</span>
                <span className="font-mono font-black text-white text-sm">
                  ₹{(session.currentRunningAmount || 0).toFixed(2)}
                </span>
              </div>

              {session.pause_total_seconds > 0 && (
                <div className="text-[10px] text-amber-300 mt-1 font-mono">
                  Paused: {Math.floor(session.pause_total_seconds / 60)}m
                </div>
              )}
            </div>

            {/* Customer, Order and Start Time */}
            <div className="space-y-1 text-xs text-gray-600">
              <div className="flex items-center justify-between">
                <span className="text-gray-400 flex items-center gap-1">
                  <User className="w-3.5 h-3.5" /> Customer:
                </span>
                <span className="font-extrabold text-[#2E070F] truncate max-w-[150px]">
                  {session.customer_name || (session.bill_order_number || session.bill_id ? formatDisplayOrderNumber(session.bill_order_number, session.bill_id) : 'Unassigned')}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-400 flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5" /> Order:
                </span>
                <span className="font-mono font-bold text-[#84353F]">
                  {(session.bill_order_number || session.bill_id) ? formatDisplayOrderNumber(session.bill_order_number, session.bill_id) : 'N/A'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Started:
                </span>
                <span className="font-mono text-gray-700">
                  {new Date(session.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>

            {/* Station Accessories Section (INSIDE the Live Timer Card) */}
            {(station.accessories_enabled === undefined || Number(station.accessories_enabled) === 1 || station.accessories_enabled === true) && (
              <div className="mt-3 p-2.5 rounded-2xl bg-white border border-gray-200/90 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 flex items-center gap-1">
                    <Gamepad2 className="w-3 h-3 text-[#84353F]" />
                    Accessories ({session.attachedAddons?.length || 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedSessionForAccessory({ session, station })}
                    className="text-[10px] font-bold text-[#84353F] hover:text-[#52131F] flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {session.attachedAddons && session.attachedAddons.length > 0 ? (
                  <div className="space-y-1 pt-0.5">
                    {session.attachedAddons.map((addon) => (
                      <div
                        key={addon.id}
                        className="flex items-center justify-between text-[11px] py-1 px-2 rounded-xl bg-gray-50 border border-gray-100"
                      >
                        <div className="flex items-center space-x-1.5 truncate">
                          <span className="font-bold text-gray-900 truncate">{addon.name}</span>
                          <span className="text-[10px] text-gray-500 font-mono">×{addon.quantity}</span>
                        </div>
                        <div className="flex items-center space-x-2 shrink-0">
                          <span className="font-mono font-bold text-gray-900 text-[10px]">
                            ₹{Number(addon.total_amount || addon.unit_price * addon.quantity).toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAccessoryFromSession(session, addon.id, addon.name)}
                            title="Remove accessory from customer session bill"
                            className="p-0.5 rounded text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[10px] text-gray-400 italic py-0.5">
                    No accessories attached.
                  </div>
                )}
              </div>
            )}

            {session.isOrphaned && (
              <div className="mt-2.5 p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
                <div className="flex items-center space-x-1.5 truncate">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="text-[10px] font-bold truncate">Interrupted ({session.orphanReason})</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleResolveSession(session.id, 'COMPLETE')}
                  className="px-2 py-0.5 bg-amber-700 hover:bg-amber-800 text-white rounded text-[10px] font-bold cursor-pointer shrink-0"
                >
                  Resolve
                </button>
              </div>
            )}
          </div>

          {/* Card Action Controls: Two Dedicated Rows - NEVER CLIPPED */}
          <div className="mt-4 pt-3 border-t border-gray-200 space-y-2">
            <div className="grid grid-cols-2 gap-2 w-full">
              {isRunning ? (
                <button
                  onClick={() => pauseSession(session.id, 'Cashier pause')}
                  className="w-full min-w-0 py-2.5 px-2 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 text-xs font-black transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs truncate"
                  title="Pause Billable Timer"
                >
                  <Pause className="w-3.5 h-3.5 shrink-0 fill-amber-700 text-amber-700" />
                  <span className="truncate">PAUSE</span>
                </button>
              ) : (
                <button
                  onClick={() => resumeSession(session.id)}
                  className="w-full min-w-0 py-2.5 px-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 text-xs font-black transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs truncate"
                  title="Resume Billable Timer"
                >
                  <Play className="w-3.5 h-3.5 shrink-0 fill-emerald-700 text-emerald-700" />
                  <span className="truncate">RESUME</span>
                </button>
              )}

              <button
                onClick={() => onOpenTransferModal(session)}
                className="w-full min-w-0 py-2.5 px-2 rounded-xl bg-[#EDE8E8] hover:bg-white text-[#380B12] text-xs font-black transition-all border border-black/10 flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs truncate"
                title="Transfer Live Session to another station"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0 text-[#84353F]" />
                <span className="truncate">TRANSFER</span>
              </button>
            </div>

            {/* DONE BUTTON: Full-width, prominent, guaranteed visible */}
            {(() => {
              const isFinishing = finishingSessionIds.has(session.id);
              return (
                <button
                  disabled={isFinishing}
                  onClick={() => handleDoneSession(session, station.name)}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#84353F] via-[#9C414B] to-[#782834] hover:brightness-110 disabled:opacity-60 text-white text-xs font-black tracking-wide transition-all shadow-maroon flex items-center justify-center space-x-2 cursor-pointer border border-white/20"
                  title="Complete Session & Automatically Add to Current Bill"
                >
                  {isFinishing ? (
                    <RefreshCw className="w-4 h-4 text-amber-300 animate-spin shrink-0" />
                  ) : (
                    <Zap className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" />
                  )}
                  <span className="truncate">{isFinishing ? 'FINALIZING...' : 'DONE → ADD TO BILL'}</span>
                </button>
              );
            })()}
          </div>
        </div>
      );
    }

    // ==================== 2. MAINTENANCE / DISABLED STATION ====================
    if (isMaintenance) {
      return (
        <div
          key={station.id}
          className="bg-[#FAF7F7] border border-gray-200 rounded-3xl p-5 shadow-card flex flex-col justify-between transition-all opacity-75 text-[#2E070F] w-full"
        >
          <div>
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-md bg-gray-200 text-gray-700 border border-gray-300">
                  {station.code}
                </span>
                <h4 className="font-black text-base text-gray-700 tracking-tight mt-1">
                  {station.name}
                </h4>
                <span className="text-xs text-gray-500 font-medium">
                  {service?.name}
                </span>
              </div>

              <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                {station.status}
              </span>
            </div>

            <div className="my-6 text-center py-6 rounded-2xl bg-gray-100 border border-gray-200 space-y-1">
              <span className="text-xs text-gray-500 font-bold block">
                Station Unavailable
              </span>
              <span className="text-[11px] text-gray-400 block">
                Under {station.status.toLowerCase()} mode
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-gray-200">
            <div className="w-full py-2.5 px-4 rounded-xl bg-gray-200 text-gray-500 text-xs font-bold text-center">
              Station {station.status}
            </div>
          </div>
        </div>
      );
    }

    // ==================== 3. AVAILABLE STATION ====================
    return (
      <div
        key={station.id}
        className="bg-[#FAF7F7] hover:bg-white border border-white/60 hover:border-[#84353F]/40 rounded-3xl p-5 shadow-card hover:shadow-xl flex flex-col justify-between transition-all group text-[#2E070F] w-full"
      >
        <div>
          <div className="flex items-start justify-between">
            <div>
              <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-md bg-gray-200 text-gray-700 border border-gray-300">
                {station.code}
              </span>
              <h4 className="font-black text-base text-[#2E070F] tracking-tight mt-1 group-hover:text-[#84353F] transition-colors">
                {station.name}
              </h4>
              <span className="text-xs text-gray-500 font-medium">
                {service?.name}
              </span>
            </div>

            <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
              AVAILABLE
            </span>
          </div>

          <div className="my-6 text-center py-4 rounded-2xl bg-[#F0ECEC] border border-gray-300/60 space-y-1">
            <span className="text-xs text-gray-500 font-medium block">Standard Rate</span>
            <div className="font-mono font-black text-xl text-[#2E070F]">
              ₹{service?.base_price || 0}
              <span className="text-xs font-normal text-gray-500"> / {service?.base_duration_mins || 60}m</span>
            </div>
            <span className="text-[10px] text-gray-400 font-medium block">
              Mode: {service?.pricing_mode || 'PROPORTIONAL'}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-gray-200 flex items-center space-x-2">
          <button
            onClick={() => onOpenStartModal(station)}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow-maroon border border-white/20"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Start Session</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col space-y-4 select-none overflow-hidden h-full">
      
      {/* Toast Notification Banner */}
      {toastNotice && (
        <div className="bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white px-4 py-2.5 rounded-2xl text-xs font-black shadow-hero flex items-center justify-between animate-fadeIn border border-white/20">
          <div className="flex items-center space-x-2">
            <Check className="w-4 h-4 text-emerald-300" />
            <span>{toastNotice}</span>
          </div>
          <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full uppercase tracking-wider">
            Current Bill Updated
          </span>
        </div>
      )}

      {/* Interrupted Sessions Detected Banner */}
      {(() => {
        const orphaned = safeSessions.filter(s => s && s.isOrphaned);
        if (orphaned.length === 0) return null;
        return (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between shadow-sm animate-fadeIn">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center font-bold">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-900 tracking-wide uppercase">
                  {orphaned.length} Interrupted Session{orphaned.length > 1 ? 's' : ''} Detected
                </h4>
                <p className="text-[11px] text-amber-800/80 mt-0.5">
                  These sessions were running when a previous server shutdown or station reset occurred. Review or resolve them to keep station counts accurate.
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowOrphanModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
              >
                <span>Review &amp; Resolve ({orphaned.length})</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Category Filter Pills (Master Cafe POS inspired) */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 custom-scroll shrink-0">
        {[
          { id: 'ALL', label: 'All Stations' },
          { id: 'ACTIVE', label: 'Live Running', count: safeSessions.filter(s => s && (s.status === 'RUNNING' || s.status === 'PAUSED')).length },
          { id: 'AVAILABLE', label: 'Available' },
          { id: 'RC', label: 'F1 RC Racing' },
          { id: 'GAMING', label: 'PS5 Gaming' },
          { id: 'POOL', label: 'Billiards / Pool' },
          { id: 'SIMULATOR', label: 'Sim Racing' },
        ].map(tab => {
          const isSelected = filterCategory === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilterCategory(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-sm flex items-center space-x-1.5 ${
                isSelected
                  ? 'bg-[#84353F] text-white shadow-maroon border border-[#9C414B]'
                  : 'bg-[#EDE8E8] hover:bg-white text-[#380B12] border border-black/5'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-black/10 text-[#380B12]'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Grid of Station Cards - Independent Two-Column Layout */}
      {filteredStations.length === 0 ? (
        <div className="flex-1 min-h-0 overflow-y-auto rounded-3xl p-10 bg-[#FAF7F7] border border-white/60 text-center shadow-lg my-4">
          <Gamepad2 className="w-12 h-12 text-[#84353F] mx-auto mb-3 opacity-60" />
          <h3 className="text-lg font-black text-[#2E070F]">No Stations Configured</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto mt-1 mb-4">
            Gaming stations will appear here once added in the management console.
          </p>
          <a
            href="#/tab/ADMIN_STATIONS"
            className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Venue Stations</span>
          </a>
        </div>
      ) : (
        (() => {
          const col1: typeof filteredStations = [];
          const col2: typeof filteredStations = [];
          filteredStations.forEach((item, idx) => {
            if (idx % 2 === 0) col1.push(item);
            else col2.push(item);
          });

          return (
            <div className="flex-1 min-h-0 overflow-y-auto custom-scroll pr-1 pb-4 flex flex-col md:flex-row gap-4 items-start">
              {/* Column 1 */}
              <div className="flex-1 min-w-0 flex flex-col gap-4 w-full">
                {col1.map(({ station, service, session }) => renderStationCard(station, service, session))}
              </div>

              {/* Column 2 */}
              <div className="flex-1 min-w-0 flex flex-col gap-4 w-full">
                {col2.map(({ station, service, session }) => renderStationCard(station, service, session))}
              </div>
            </div>
          );
        })()
      )}

      {/* COMPACT STATION ACCESSORY PICKER MODAL */}
      {selectedSessionForAccessory && (
        <AddAccessoryModal
          isOpen={Boolean(selectedSessionForAccessory)}
          onClose={() => setSelectedSessionForAccessory(null)}
          session={selectedSessionForAccessory.session}
          station={selectedSessionForAccessory.station}
        />
      )}

      {/* RESOLVE ORPHANED SESSIONS MODAL */}
      {showOrphanModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200">
            <div className="px-6 py-4 bg-gradient-to-r from-amber-600 to-amber-700 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-5 h-5 text-amber-200" />
                <h3 className="font-black text-sm tracking-wide">Review Interrupted Sessions</h3>
              </div>
              <button
                onClick={() => setShowOrphanModal(false)}
                className="text-white/80 hover:text-white text-xs cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto space-y-3 custom-scroll">
              <p className="text-xs text-gray-600">
                These sessions were running when a previous server shutdown or station reset occurred. You can safely complete or cancel them.
              </p>
              {safeSessions.filter(s => s && s.isOrphaned).map((s) => (
                <div key={s.id} className="p-3 rounded-2xl bg-amber-50/60 border border-amber-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-extrabold text-amber-950 block">Station: {s.station_name}</span>
                    <span className="text-[10px] text-gray-500 font-mono">Started: {new Date(s.start_time).toLocaleTimeString()} • Reason: {s.orphanReason}</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => handleResolveSession(s.id, 'COMPLETE')}
                      className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveSession(s.id, 'VOID')}
                      className="px-2.5 py-1 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg text-xs font-bold cursor-pointer"
                      title="Cancel orphaned session"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-200 p-4">
              <span className="text-xs text-gray-500 font-medium">
                {safeSessions.filter(s => s && s.isOrphaned).length} session(s) pending
              </span>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setShowOrphanModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200 cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={handleResolveAllOrphaned}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#84353F] hover:bg-[#9C414B] text-white shadow-sm cursor-pointer"
                >
                  Complete All ({safeSessions.filter(s => s && s.isOrphaned).length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Modal: Select Customer Basket Before Completing Service */}
      {showSelectBasketModal && pendingDoneSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs select-none animate-fadeIn">
          <div className="w-full max-w-md bg-white border border-gray-200 rounded-3xl p-6 shadow-2xl text-[#2E070F] space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#84353F]/10 text-[#84353F] flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-sm text-[#2E070F]">Select Customer Basket</h4>
                  <p className="text-[11px] text-gray-500 font-medium">Assign {pendingDoneSession.stationName} service</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSelectBasketModal(false);
                  setPendingDoneSession(null);
                }}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="font-semibold text-[11.5px]">
                Please select a customer basket before completing and billing this service.
              </span>
            </div>

            {/* List of open customer baskets */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1 custom-scroll">
              {(() => {
                const openBaskets = (openBills || []).filter((b: any) => b && (b.status === 'UNPAID' || b.status === 'PARTIALLY_PAID'));
                if (openBaskets.length === 0) {
                  return (
                    <div className="text-center py-6 text-xs text-gray-400 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                      No customer baskets currently open.
                      <p className="mt-1 text-gray-500 font-semibold">Click &quot;+ Add Customer Basket&quot; below to create one.</p>
                    </div>
                  );
                }

                return openBaskets.map((b: any) => {
                  const displayName = b.customer_name ? `Customer • ${b.customer_name}` : `Customer • ${b.order_number || ('VW' + b.id)}`;
                  return (
                    <div
                      key={b.id}
                      className="p-3 rounded-2xl bg-[#FAF7F7] hover:bg-rose-50/60 border border-gray-200 hover:border-[#84353F] transition-all flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="font-extrabold text-xs text-[#2E070F]">{displayName}</span>
                          {b.membership_name && (
                            <span className="text-[9px] font-black bg-amber-100 text-amber-900 px-1.5 py-0.2 rounded-full border border-amber-300">
                              {b.membership_name}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-500 font-mono mt-0.5 block">
                          {b.order_number || `Bill #${b.id}`} • Current: ₹{Number(b.grand_total || 0).toFixed(0)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const sess = pendingDoneSession.session;
                          const stName = pendingDoneSession.stationName;
                          setShowSelectBasketModal(false);
                          setPendingDoneSession(null);
                          await executeCompleteSession(sess, stName, b.id);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-xs cursor-pointer transition-colors"
                      >
                        Assign &amp; Complete
                      </button>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Modal Bottom Actions */}
            <div className="pt-2 border-t border-gray-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowSelectBasketModal(false);
                  setPendingDoneSession(null);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
              >
                Keep Running (Cancel)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSelectBasketModal(false);
                  setIsAddBasketModalOpenForDone(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-maroon cursor-pointer flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Create New Basket</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Basket Modal (triggered from Done prompt) */}
      <AddCustomerBasketModal
        isOpen={isAddBasketModalOpenForDone}
        onClose={() => {
          setIsAddBasketModalOpenForDone(false);
          setPendingDoneSession(null);
        }}
        onBasketCreated={async (newBill) => {
          setIsAddBasketModalOpenForDone(false);
          if (pendingDoneSession && newBill?.id) {
            const sess = pendingDoneSession.session;
            const stName = pendingDoneSession.stationName;
            setPendingDoneSession(null);
            await executeCompleteSession(sess, stName, newBill.id);
          }
        }}
      />
    </div>
  );
};
