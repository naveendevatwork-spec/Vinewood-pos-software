import React, { useState } from 'react';
import {
  Zap,
  Activity,
  Gamepad2
} from 'lucide-react';
import { Station, Service, LiveSession, Bill } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { EntertainmentSessionGrid } from './EntertainmentSessionGrid';
import { CurrentBillPanel } from './CurrentBillPanel';
import { StartSessionModal } from './StartSessionModal';
import { SessionDetailModal } from './SessionDetailModal';
import { TransferSessionModal } from './TransferSessionModal';
import { ReceiptModal } from './ReceiptModal';
import { CheckoutModal } from './CheckoutModal';

interface Props {
  stations: Station[];
  services: Service[];
  onOpenLiveStationView?: (code: string) => void;
  onNavigateTab: (tab: string) => void;
}

export const LiveSessionsView: React.FC<Props> = ({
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

  const [transferSession, setTransferSession] = useState<LiveSession | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [completedBill, setCompletedBill] = useState<Bill | null>(null);

  const [isSplitCheckoutOpen, setIsSplitCheckoutOpen] = useState(false);
  const [transferToast, setTransferToast] = useState<string | null>(null);

  // Statistics
  const safeStations = Array.isArray(stations) ? stations : [];
  const safeServices = Array.isArray(services) ? services : [];
  const safeSessions = Array.isArray(sessions) ? sessions : [];

  const activeStations = safeSessions.filter(s => s && (s.status === 'RUNNING' || s.status === 'PAUSED')).length;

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

  const handleOpenTransferModal = (session: LiveSession) => {
    setTransferSession(session);
    setIsTransferModalOpen(true);
  };

  return (
    <div className="w-full h-[calc(100vh-5.5rem)] flex flex-col xl:flex-row gap-6 items-stretch select-none overflow-hidden animate-fadeIn">
      
      {/* ========================================================================= */}
      {/* CENTER / MAIN FLOOR: STATIONS & RUNNING ENTERTAINMENT SERVICES            */}
      {/* ========================================================================= */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden space-y-3.5 w-full">
        
        {/* Entertainment POS Header - Exact Match to Cafe POS Design Style */}
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-r from-[#29070F] via-[#350A13] to-[#20050A] border border-[#521622] px-5 py-3.5 md:px-6 md:py-4 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          {/* Left section: Icon + Divider + Two-Line Heading & Subtitle */}
          <div className="flex items-center shrink-0 z-10">
            {/* Gamepad Icon in soft pink rounded square */}
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-[20px] bg-[#C26D75] flex items-center justify-center text-white shadow-md shrink-0">
              <Gamepad2 className="w-7 h-7 md:w-8 md:h-8 text-white stroke-[2.2]" />
            </div>

            {/* Vertical Divider */}
            <div className="h-10 md:h-12 w-[1px] bg-white/20 mx-3.5 md:mx-4 shrink-0 hidden sm:block" />

            {/* Title Section (Guaranteed never to wrap individual words) */}
            <div className="shrink-0">
              <h1 className="text-xl sm:text-[22px] md:text-2xl font-black text-white tracking-tight leading-[1.1]">
                <span className="block whitespace-nowrap">Entertainment</span>
                <span className="block whitespace-nowrap">POS</span>
              </h1>
              <p className="text-[11px] md:text-xs text-rose-200/80 mt-1 font-medium whitespace-nowrap">
                Live sessions &amp; entertainment customer baskets
              </p>
            </div>
          </div>

          {/* Right Section: Live Session Stats */}
          <div className="flex items-center space-x-3 shrink-0 z-10">
            <div className="px-4 py-2 rounded-2xl bg-[#180407]/90 border border-[#631F2C] flex items-center space-x-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs uppercase font-extrabold text-rose-200/90 tracking-wider">
                Live Sessions:
              </span>
              <span className="text-xl md:text-2xl font-black font-mono text-white">
                {activeStations}
              </span>
            </div>
            <div className="hidden sm:flex items-center px-3.5 py-2 rounded-2xl bg-[#180407]/60 border border-[#631F2C]/60 text-xs font-bold text-rose-200/70 font-mono">
              <span>{Math.max(0, safeStations.length - activeStations)} Available</span>
            </div>
          </div>

          {/* Decorative Subtle Background Waves */}
          <svg className="absolute bottom-0 left-0 right-0 w-full h-16 pointer-events-none opacity-20 overflow-hidden" viewBox="0 0 1440 120" fill="none" preserveAspectRatio="none">
            <path d="M0,45 C280,100 480,20 720,60 C960,100 1200,30 1440,65 L1440,120 L0,120 Z" fill="#E8828F" fillOpacity="0.25" />
            <path d="M0,70 C360,115 640,45 920,80 C1160,110 1340,65 1440,75 L1440,120 L0,120 Z" fill="#000000" fillOpacity="0.5" />
          </svg>
        </div>

        {/* Transfer Success Notice */}
        {transferToast && (
          <div className="p-3 rounded-2xl bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white text-xs font-black shadow-hero border border-white/20 animate-fadeIn flex items-center justify-between shrink-0">
            <span>✓ {transferToast}</span>
            <button onClick={() => setTransferToast(null)} className="text-white/80 hover:text-white text-xs cursor-pointer">✕</button>
          </div>
        )}

        {/* Entertainment Session Grid: Available Stations, Service Cards, Live & Paused Timers, Controls */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <EntertainmentSessionGrid
            stations={stations}
            services={services}
            onOpenStartModal={handleOpenStartModal}
            onOpenDetailModal={handleOpenDetailModal}
            onOpenTransferModal={handleOpenTransferModal}
            onOpenLiveStationView={onOpenLiveStationView}
          />
        </div>

      </div>

      {/* ========================================================================= */}
      {/* RIGHT PANEL: CURRENT BILL AREA — NEW CUSTOMER BASKET SYSTEM & CHECKOUT    */}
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

      {/* Live Session Detail Modal */}
      {detailSession && (
        <SessionDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          session={detailSession}
          stations={stations}
        />
      )}

      {/* Transfer Live Session Modal */}
      {transferSession && (
        <TransferSessionModal
          isOpen={isTransferModalOpen}
          onClose={() => {
            setIsTransferModalOpen(false);
            setTransferSession(null);
          }}
          session={transferSession}
          stations={stations}
          onTransferSuccess={(fromName, toName) => {
            setTransferToast(`Live session successfully transferred from ${fromName} to ${toName}!`);
            setTimeout(() => setTransferToast(null), 4000);
          }}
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
