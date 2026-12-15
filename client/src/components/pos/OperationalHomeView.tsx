import React, { useState, useEffect } from 'react';
import {
  Gamepad2,
  Sparkles,
  Zap,
  TrendingUp,
  Clock,
  CalendarCheck,
  Coffee,
  Plus,
  ArrowUpRight,
  ShieldCheck,
  Trophy,
  Play
} from 'lucide-react';
import { Station, Service, LiveSession, Bill } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { EntertainmentSessionGrid } from './EntertainmentSessionGrid';
import { CurrentBillPanel } from './CurrentBillPanel';
import { StartSessionModal } from './StartSessionModal';
import { SessionDetailModal } from './SessionDetailModal';
import { ReceiptModal } from './ReceiptModal';
import { CheckoutModal } from './CheckoutModal';

interface Props {
  stations: Station[];
  services: Service[];
  onOpenLiveStationView?: (code: string) => void;
  onNavigateTab: (tab: string) => void;
}

export const OperationalHomeView: React.FC<Props> = ({
  stations,
  services,
  onOpenLiveStationView,
  onNavigateTab
}) => {
  const { sessions } = useLiveTimers();

  // Modals state
  const [selectedStation, setSelectedStation] = useState<Station | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);

  const [detailSession, setDetailSession] = useState<LiveSession | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [completedBill, setCompletedBill] = useState<Bill | null>(null);

  const [isSplitCheckoutOpen, setIsSplitCheckoutOpen] = useState(false);

  // Statistics calculation
  const safeStations = Array.isArray(stations) ? stations : [];
  const safeServices = Array.isArray(services) ? services : [];
  const safeSessions = Array.isArray(sessions) ? sessions : [];

  const totalStations = safeStations.length;
  const activeStations = safeSessions.filter(s => s && (s.status === 'RUNNING' || s.status === 'PAUSED')).length;
  const utilizationPct = totalStations > 0 ? Math.round((activeStations / totalStations) * 100) : 0;
  
  // Total running revenue on floor right now
  const floorRunningTotal = safeSessions.reduce((acc, s) => acc + (Number(s?.currentRunningAmount) || 0), 0);

  const handleOpenStartModal = (station: Station) => {
    const svc = safeServices.find(s => s && s.id === station.service_id) || null;
    setSelectedStation(station);
    setSelectedService(svc);
    setIsStartModalOpen(true);
  };

  const handleOpenDetailModal = (session: LiveSession) => {
    setDetailSession(session);
    setIsDetailModalOpen(true);
  };

  return (
    <div className="w-full flex flex-col xl:flex-row gap-6 items-start">
      
      {/* ========================================================================= */}
      {/* CENTER / LEFT-MIDDLE: OPERATIONAL HUB & LIVE STATIONS (Ref 1 inspired)     */}
      {/* ========================================================================= */}
      <div className="flex-1 min-w-0 space-y-6 w-full">
        
        {/* ASYMMETRIC TOP COMPOSITION (Reference 1 Feature Hero + Circular Dial) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          
          {/* Feature Hero Card (Valorant-style from Image 1) - 7 cols */}
          <div className="lg:col-span-7 rounded-[32px] p-6 md:p-7 bg-gradient-to-r from-[#8E3540] via-[#9F414D] to-[#782834] text-white shadow-hero border border-white/20 relative overflow-hidden flex flex-col justify-between">
            {/* Background ambient lighting */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
            
            <div className="relative z-10">
              <div className="flex items-center space-x-2 mb-3">
                <span className="px-3 py-1 rounded-full text-[11px] font-black tracking-wider uppercase bg-white/20 text-white border border-white/30 flex items-center gap-1.5 shadow-sm">
                  <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                  Live Operational Control
                </span>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-black/20 text-rose-100 border border-white/10">
                  Flagship Club
                </span>
              </div>

              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white drop-shadow-sm leading-tight">
                VINEWOOD Entertainment
              </h1>
              <p className="text-xs md:text-sm text-rose-100/85 mt-2 max-w-md font-medium leading-relaxed">
                Live multi-station billing with exact per-second rate accumulation. Complete sessions with <span className="font-extrabold text-white bg-black/30 px-1.5 py-0.5 rounded">DONE</span> to automatically push into the Current Bill.
              </p>
            </div>

            {/* Quick action buttons & floor revenue ticker */}
            <div className="mt-6 pt-4 border-t border-white/20 flex items-center justify-between flex-wrap gap-3 relative z-10">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    const firstAvail = stations.find(s => s.status === 'AVAILABLE');
                    if (firstAvail) handleOpenStartModal(firstAvail);
                  }}
                  className="px-4 py-2 rounded-xl bg-white text-[#621F29] text-xs font-black hover:bg-rose-50 transition-all flex items-center space-x-1.5 shadow-md cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-[#621F29]" />
                  <span>Start Next Station</span>
                </button>

                <button
                  onClick={() => onNavigateTab('RESERVATIONS')}
                  className="px-3.5 py-2 rounded-xl bg-black/25 hover:bg-black/35 text-white text-xs font-bold transition-all border border-white/20 flex items-center space-x-1.5 cursor-pointer"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  <span>Bookings</span>
                </button>
              </div>

              <div className="text-right">
                <span className="text-[10px] uppercase tracking-wider text-rose-200/80 font-bold block">
                  Active Floor Run
                </span>
                <span className="text-base font-black font-mono text-white">
                  ₹{floorRunningTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Circular Data Visual Card ("Your Statistic" from Image 1) - 5 cols */}
          <div className="lg:col-span-5 rounded-[32px] p-6 bg-[#3D1119] border border-[#5E1E2A] text-white shadow-card flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-rose-200/80 block">
                  Club Utilization
                </span>
                <span className="text-[11px] text-rose-300/50">Live floor capacity</span>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-[#29090F] text-rose-200 border border-[#521A24]">
                {activeStations}/{totalStations} Active
              </span>
            </div>

            {/* ORGANIC CIRCULAR WAVE GAUGE (Exact visual from Image 1) */}
            <div className="my-auto py-2 flex items-center justify-center">
              <div className="relative w-36 h-36 flex items-center justify-center">
                {/* Layered circular wave halos */}
                <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#9C414B] via-[#782834] to-[#42141B] opacity-70 blur-md animate-pulse" />
                <div className="absolute inset-2 rounded-full bg-gradient-to-bl from-[#B24B57] via-[#84353F] to-[#2B0A10] opacity-90 shadow-xl" />
                
                {/* Central circular data core */}
                <div className="relative w-24 h-24 rounded-full bg-[#27070D] border-2 border-white/20 flex flex-col items-center justify-center text-center shadow-inner z-10">
                  <span className="text-[9px] uppercase font-bold tracking-wider text-rose-300/70">
                    Utilization
                  </span>
                  <span className="text-2xl font-black font-mono text-white leading-none mt-0.5">
                    {utilizationPct}%
                  </span>
                  <span className="text-[8px] text-emerald-400 font-bold mt-1">
                    ● Peak Hours
                  </span>
                </div>
              </div>
            </div>

            {/* Category breakdown pills at the bottom */}
            <div className="pt-3 border-t border-[#521A24] grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2 rounded-xl bg-[#2D0B12] border border-[#521A24]/60">
                <span className="text-[10px] text-rose-300/60 block">F1 RC</span>
                <span className="font-mono font-black text-rose-100">4 Cars</span>
              </div>
              <div className="p-2 rounded-xl bg-[#2D0B12] border border-[#521A24]/60">
                <span className="text-[10px] text-rose-300/60 block">PS5</span>
                <span className="font-mono font-black text-rose-100">3 Consoles</span>
              </div>
              <div className="p-2 rounded-xl bg-[#2D0B12] border border-[#521A24]/60">
                <span className="text-[10px] text-rose-300/60 block">Pool</span>
                <span className="font-mono font-black text-rose-100">2 Tables</span>
              </div>
            </div>
          </div>

        </div>

        {/* LIVE STATIONS OPERATIONAL GRID */}
        <div className="bg-[#360F16] border border-[#521A24] rounded-[34px] p-6 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-black text-lg text-white tracking-tight flex items-center gap-2">
                Live Entertainment Stations
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#84353F] text-white">
                  {sessions.length} Running
                </span>
              </h3>
              <p className="text-xs text-rose-200/60">
                Real-time timers backed by database timestamps. Click DONE to bill instantly.
              </p>
            </div>
          </div>

          <EntertainmentSessionGrid
            stations={stations}
            services={services}
            onOpenStartModal={handleOpenStartModal}
            onOpenDetailModal={handleOpenDetailModal}
            onOpenLiveStationView={onOpenLiveStationView}
          />
        </div>

      </div>

      {/* ========================================================================= */}
      {/* MIDDLE-RIGHT: CURRENT BILL / CART PANEL (Substantial & Persistent)         */}
      {/* ========================================================================= */}
      <CurrentBillPanel
        onOpenReceiptModal={(bill) => {
          setCompletedBill(bill);
          setIsReceiptOpen(true);
        }}
        onOpenSplitCheckout={() => setIsSplitCheckoutOpen(true)}
      />

      {/* ==================== GLOBAL OPERATIONAL MODALS ==================== */}
      
      {/* Start Session Modal */}
      {selectedStation && (
        <StartSessionModal
          isOpen={isStartModalOpen}
          onClose={() => setIsStartModalOpen(false)}
          station={selectedStation}
          service={selectedService}
        />
      )}

      {/* Live Session Detail Modal (attached snacks / items) */}
      {detailSession && (
        <SessionDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          session={detailSession}
        />
      )}

      {/* Printable Thermal 80mm / A4 Invoice Receipt */}
      {completedBill && (
        <ReceiptModal
          isOpen={isReceiptOpen}
          onClose={() => {
            setIsReceiptOpen(false);
            setCompletedBill(null);
          }}
          bill={completedBill}
        />
      )}

      {/* Split Payment Modal */}
      <CheckoutModal
        isOpen={isSplitCheckoutOpen}
        onClose={() => setIsSplitCheckoutOpen(false)}
        onPaymentSuccess={(bill) => {
          setIsSplitCheckoutOpen(false);
          setCompletedBill(bill);
          setIsReceiptOpen(true);
        }}
      />

    </div>
  );
};
