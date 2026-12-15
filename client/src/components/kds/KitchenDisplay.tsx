import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  Play,
  Check,
  Hourglass,
  CookingPot,
  Bell,
  UtensilsCrossed,
  Search,
  Volume2,
  VolumeX,
  RefreshCw
} from 'lucide-react';
import {
  KDSItem,
  KDSStatus,
  formatDuration,
  getElapsedSeconds
} from '../../utils/kdsFirebase';
import { useKDS } from '../../context/KDSContext';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';

export interface GroupedOrderTicket {
  orderKey: string;
  orderNumber: string;
  customerName: string;
  tableOrStation: string;
  sentToKDSAt: number;
  items: KDSItem[];
  allWaiting: boolean;
  allPreparing: boolean;
  allReady: boolean;
  hasWaiting: boolean;
  hasPreparing: boolean;
  hasReady: boolean;
}

// Gentle Web Audio API kitchen chime
function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {
    // Audio might be blocked prior to user interaction
  }
}

export const KitchenDisplay: React.FC = () => {
  const { items, isConnected, updateStatus, refreshOrders } = useKDS();
  const [filterTab, setFilterTab] = useState<'ALL' | 'WAITING' | 'PREPARING' | 'READY'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [updatingDocIds, setUpdatingDocIds] = useState<Set<string>>(new Set());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return localStorage.getItem('vw_kds_sound') !== 'false';
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const prevWaitingCountRef = useRef<number>(0);

  // Live clock tick every second
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Filter active items (strictly WAITING, PREPARING, READY — excludes NEW/SERVED/CANCELLED)
  const activeItems = useMemo(() => {
    return items.filter(it => it.status === 'WAITING' || it.status === 'PREPARING' || it.status === 'READY');
  }, [items]);

  // Audio chime when new waiting orders arrive
  useEffect(() => {
    const currentWaiting = activeItems.filter(it => it.status === 'WAITING').length;
    if (prevWaitingCountRef.current > 0 && currentWaiting > prevWaitingCountRef.current) {
      if (soundEnabled) playKitchenChime();
    }
    prevWaitingCountRef.current = currentWaiting;
  }, [activeItems, soundEnabled]);

  const toggleSound = () => {
    setSoundEnabled(prev => {
      const next = !prev;
      localStorage.setItem('vw_kds_sound', String(next));
      return next;
    });
  };

  const counts = useMemo(() => {
    const waiting = activeItems.filter(it => it.status === 'WAITING').length;
    const preparing = activeItems.filter(it => it.status === 'PREPARING').length;
    const ready = activeItems.filter(it => it.status === 'READY').length;
    return {
      all: activeItems.length,
      waiting,
      preparing,
      ready
    };
  }, [activeItems]);

  // Group items by unique Order/Basket identifier
  const tickets = useMemo<GroupedOrderTicket[]>(() => {
    const map = new Map<string, GroupedOrderTicket>();

    for (const item of activeItems) {
      // Group strictly by basketId (or orderNumber if basketId is missing) to prevent merging different orders
      const orderKey = item.basketId ? `basket_${item.basketId}` : (item.orderNumber ? `order_${item.orderNumber}` : `item_${item.id}`);
      if (!map.has(orderKey)) {
        map.set(orderKey, {
          orderKey,
          orderNumber: item.orderNumber || `VW${item.basketId || ''}`,
          customerName: item.customerName || 'Walk-in',
          tableOrStation: item.tableOrStation || 'Counter / Register',
          sentToKDSAt: item.sentToKDSAt || currentTime,
          items: [],
          allWaiting: true,
          allPreparing: true,
          allReady: true,
          hasWaiting: false,
          hasPreparing: false,
          hasReady: false
        });
      }

      const ticket = map.get(orderKey)!;
      ticket.items.push(item);
      if (item.sentToKDSAt && item.sentToKDSAt < ticket.sentToKDSAt) {
        ticket.sentToKDSAt = item.sentToKDSAt;
      }
      if (item.status === 'WAITING') ticket.hasWaiting = true;
      if (item.status === 'PREPARING') ticket.hasPreparing = true;
      if (item.status === 'READY') ticket.hasReady = true;
    }

    const ticketList = Array.from(map.values()).map(t => ({
      ...t,
      allWaiting: t.items.length > 0 && t.items.every(i => i.status === 'WAITING'),
      allPreparing: t.items.length > 0 && t.items.every(i => i.status === 'PREPARING'),
      allReady: t.items.length > 0 && t.items.every(i => i.status === 'READY')
    }));

    // Filter tickets based on tab and search query
    return ticketList.filter(t => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          t.orderNumber.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.items.some(i => i.itemName.toLowerCase().includes(q));
        if (!matches) return false;
      }

      if (filterTab === 'WAITING') return t.hasWaiting;
      if (filterTab === 'PREPARING') return t.hasPreparing;
      if (filterTab === 'READY') return t.hasReady;
      return true;
    });
  }, [activeItems, filterTab, searchQuery, currentTime]);

  const handleUpdateStatus = async (item: KDSItem, newStatus: KDSStatus) => {
    if (updatingDocIds.has(item.id)) return;
    setUpdatingDocIds(prev => new Set(prev).add(item.id));
    try {
      await updateStatus(item, newStatus);
    } catch (err: any) {
      console.error('[KDS POS] Error updating status:', err);
    } finally {
      setUpdatingDocIds(prev => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  // Accept All: starts preparation on all eligible waiting items in the ticket
  const handleAcceptAll = async (ticket: GroupedOrderTicket) => {
    const waitingItems = ticket.items.filter(it => it.status === 'WAITING');
    for (const it of waitingItems) {
      handleUpdateStatus(it, 'PREPARING');
    }
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshOrders();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  return (
    <div className="space-y-5 select-none font-sans bg-[#F8FAFC] min-h-[calc(100vh-140px)] p-1">
      {/* 1. Header: Clean VINEWOOD Title, Connection Dot, Clock, Search, Sound, Refresh */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between flex-wrap gap-4">
        {/* Branding & Title */}
        <div className="flex items-center space-x-3.5">
          <div>
            <div className="flex items-center space-x-3 flex-wrap">
              <h2 className="text-xl font-black text-[#1E293B] tracking-tight uppercase">
                VINEWOOD KITCHEN DISPLAY SYSTEM
              </h2>
              <span className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                isConnected ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                {isConnected ? 'Live Real-Time' : 'Local / Reconnecting'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Synchronized live with customer baskets, Chef ADS tablet, and point of sale
            </p>
          </div>
        </div>

        {/* Live Clock, Search, Sound, Refresh */}
        <div className="flex items-center space-x-2.5 flex-wrap">
          {/* Live Clock */}
          <div className="hidden sm:flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-slate-700">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{new Date(currentTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, customer, dish..."
              className="pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7F1D1D] focus:bg-white w-48 sm:w-60 transition-all"
            />
          </div>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={toggleSound}
            className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
              soundEnabled
                ? 'bg-rose-50 border-rose-200 text-[#7F1D1D] hover:bg-rose-100'
                : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
            }`}
            title={soundEnabled ? 'Chime sound enabled on new orders' : 'Chime sound muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-all cursor-pointer flex items-center justify-center"
            title="Refresh active kitchen orders from database"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#7F1D1D]' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Status Tabs with Counts */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 custom-scroll">
        {[
          { id: 'ALL', label: 'All Orders', count: counts.all, icon: UtensilsCrossed },
          { id: 'WAITING', label: 'Waiting', count: counts.waiting, icon: Hourglass },
          { id: 'PREPARING', label: 'Preparing', count: counts.preparing, icon: CookingPot },
          { id: 'READY', label: 'Ready', count: counts.ready, icon: Bell }
        ].map(tab => {
          const isActive = filterTab === tab.id;
          const TabIcon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setFilterTab(tab.id as any)}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#7F1D1D] text-white shadow-sm'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <TabIcon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-800'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Grouped Order Tickets Grid */}
      {tickets.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-[#7F1D1D] mx-auto flex items-center justify-center mb-3">
            <ChefHat className="w-8 h-8 stroke-[1.5]" />
          </div>
          <h3 className="text-base font-extrabold text-[#1E293B]">
            {filterTab === 'ALL'
              ? 'No active orders in the kitchen'
              : `No orders in ${filterTab.toLowerCase()} status`}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            Food items sent to KDS from customer baskets appear here grouped under their order ticket with automatic real-time sync.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {tickets.map(ticket => {
            const isAllReady = ticket.allReady;
            const isPreparingAny = ticket.hasPreparing;

            const sentTimeFormatted = ticket.sentToKDSAt
              ? new Date(ticket.sentToKDSAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '—';

            return (
              <div
                key={ticket.orderKey}
                className="bg-white rounded-2xl border-2 border-[#7F1D1D]/30 hover:border-[#7F1D1D] shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-md transition-all"
              >
                <div>
                  {/* Order Ticket Header: Order Number | Customer | Sent Time + Accept All */}
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2 flex-wrap">
                        <span className="text-sm font-black font-mono text-[#7F1D1D] bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                          {formatDisplayOrderNumber(ticket.orderNumber)}
                        </span>
                        <span className="text-sm font-extrabold text-[#1E293B] truncate max-w-[150px]" title={ticket.customerName}>
                          {ticket.customerName}
                        </span>
                      </div>
                      <div className="flex items-center space-x-1.5 text-[11px] font-mono text-slate-500 mt-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-bold text-slate-600">{sentTimeFormatted}</span>
                      </div>
                    </div>

                    {/* Accept All button: Starts preparation on all Waiting items in order */}
                    {ticket.hasWaiting && (
                      <button
                        type="button"
                        onClick={() => handleAcceptAll(ticket)}
                        className="px-3 py-1.5 rounded-xl bg-[#7F1D1D] hover:bg-[#5B1323] text-white font-extrabold text-xs shadow-xs flex items-center space-x-1.5 transition-all active:scale-95 cursor-pointer shrink-0"
                        title="Accept and start preparing all waiting items in this order"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Accept All</span>
                      </button>
                    )}
                  </div>

                  {/* List of Food Items in This Order */}
                  <div className="p-4 space-y-4 divide-y divide-slate-100">
                    {ticket.items.map(item => {
                      const isWaiting = item.status === 'WAITING';
                      const isPreparing = item.status === 'PREPARING';
                      const isReady = item.status === 'READY';
                      const isUpdating = updatingDocIds.has(item.id);

                      // Timers
                      const waitingSecs = getElapsedSeconds(item.sentToKDSAt, isPreparing || isReady ? (item.preparingStartedAt || currentTime) : currentTime);
                      const prepSecs = item.preparingStartedAt ? getElapsedSeconds(item.preparingStartedAt, isReady ? (item.readyAt || currentTime) : currentTime) : 0;
                      const completedDurationSecs = item.prepDurationSeconds || (item.readyAt && item.preparingStartedAt ? Math.round((item.readyAt - item.preparingStartedAt) / 1000) : null);

                      return (
                        <div key={item.id} className="pt-3.5 first:pt-0 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            {/* Quantity & Item Name */}
                            <div className="flex items-start space-x-2.5 min-w-0 flex-1">
                              <span className="text-base font-black font-mono text-[#7F1D1D] shrink-0 pt-0.5">
                                {item.quantity}×
                              </span>
                              <div className="min-w-0">
                                <h4 className="text-sm font-extrabold text-[#1E293B] leading-snug">
                                  {item.itemName}
                                </h4>

                                {/* Customizations / Modifiers */}
                                {item.modifiers && item.modifiers.length > 0 && (
                                  <div className="pt-0.5 space-y-0.5 text-[11px] text-slate-600 pl-1.5 border-l-2 border-amber-300 mt-1">
                                    {item.modifiers.map((m: any, mIdx: number) => (
                                      <div key={mIdx} className="font-semibold text-[#7F1D1D]">
                                        + {m.name}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Special Chef Notes */}
                                {item.notes && (
                                  <div className="mt-1 p-1.5 bg-amber-50 rounded-lg border border-amber-200 text-[10.5px] text-amber-900 font-medium">
                                    <span className="font-bold">Note: </span>
                                    {item.notes}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Item Status Badge & Timer */}
                            <div className="shrink-0 flex flex-col items-end text-right">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider flex items-center space-x-1 ${
                                  isWaiting
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : isPreparing
                                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                }`}
                              >
                                {isWaiting && <Hourglass className="w-2.5 h-2.5 text-amber-600 animate-spin-slow" />}
                                {isPreparing && <CookingPot className="w-2.5 h-2.5 text-blue-600" />}
                                {isReady && <Bell className="w-2.5 h-2.5 text-emerald-600" />}
                                <span>{item.status}</span>
                              </span>

                              <span className="text-[10px] font-mono font-bold mt-1 text-slate-500">
                                {isWaiting && `Wait: ${formatDuration(waitingSecs)}`}
                                {isPreparing && `Prep: ${formatDuration(prepSecs)}`}
                                {isReady && (completedDurationSecs ? `Done in ${formatDuration(completedDurationSecs)}` : 'Ready')}
                              </span>
                            </div>
                          </div>

                          {/* Standard Clickable Action Button (No swipe/sliding interaction) */}
                          <div className="pt-0.5">
                            {isWaiting && (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleUpdateStatus(item, 'PREPARING')}
                                className="w-full py-2 px-3 rounded-xl bg-[#7F1D1D] hover:bg-[#5B1323] text-white font-extrabold text-xs shadow-2xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Start Preparing</span>
                              </button>
                            )}

                            {isPreparing && (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleUpdateStatus(item, 'READY')}
                                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-2xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="w-4 h-4 stroke-[2.5]" />
                                <span>Mark Ready</span>
                              </button>
                            )}

                            {isReady && (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleUpdateStatus(item, 'SERVED')}
                                className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-2xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Mark Served</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
