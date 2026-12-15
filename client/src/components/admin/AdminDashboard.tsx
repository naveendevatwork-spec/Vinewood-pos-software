import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Gamepad2,
  Coffee,
  Users,
  Award,
  Clock,
  RefreshCw,
  Sparkles,
  DollarSign,
  CalendarCheck,
  Trophy,
  WalletCards,
  Play,
  CalendarDays,
  Receipt,
  QrCode,
  CheckCircle,
  Percent
} from 'lucide-react';
import { DashboardKPIs } from '../../types';

interface Props {
  onNavigateSection: (section: string) => void;
  onOpenDayClosing: () => void;
  onOpenQRCodes?: () => void;
}

export const AdminDashboard: React.FC<Props> = ({ onNavigateSection, onOpenDayClosing, onOpenQRCodes }) => {
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchKpis = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reports/dashboard');
      const data = await res.json();
      if (data.success) {
        setKpis(data.kpis);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKpis();
  }, []);

  const todaySales = kpis?.todaySales || 0;
  const activeStations = kpis?.activeSessions || 0;
  const totalStations = kpis?.totalStations || 8;
  const utilizationPct = totalStations > 0 ? Math.round((activeStations / totalStations) * 100) : 0;

  return (
    <div className="space-y-6 select-none text-[#2E070F]">
      
      {/* Top Welcome Bar */}
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
        <div>
          <span className="text-xs font-black text-[#6A1622] uppercase tracking-wider">
            Entertainment Club &amp; Cafe Control Center
          </span>
          <h1 className="text-2xl font-black text-[#2E070F] tracking-tight">
            Club Performance &amp; Analytics
          </h1>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={fetchKpis}
            title="Refresh overview metrics"
            className="p-2.5 rounded-xl bg-[#EDE8E8] hover:bg-white text-[#380B12] border border-black/5 shadow-xs transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {onOpenQRCodes && (
            <button
              onClick={onOpenQRCodes}
              className="px-3.5 py-2 rounded-xl bg-[#EDE8E8] hover:bg-white text-[#380B12] border border-black/5 text-xs font-bold shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#84353F]" />
              <span className="hidden sm:inline">Station QRs</span>
            </button>
          )}

          <button
            onClick={onOpenDayClosing}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-maroon flex items-center space-x-2 transition-all cursor-pointer border border-white/20"
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Day-End Closing</span>
          </button>
        </div>
      </div>

      {/* HERO SECTION (Directly inspired by Reference Image 1 & 2) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Left 8 Cols: Dark Maroon Hero Banner Card */}
        <div className="lg:col-span-8 bg-gradient-to-br from-[#4A1620] via-[#5C1D27] to-[#722A34] rounded-3xl p-6 sm:p-8 text-white shadow-hero border border-white/10 relative overflow-hidden flex flex-col justify-between">
          
          {/* Subtle Graphic Gradient Overlay */}
          <div className="absolute -right-16 -top-16 w-64 h-64 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -left-16 -bottom-16 w-64 h-64 bg-black/40 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 flex items-start justify-between">
            <div>
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 text-rose-200 text-xs font-bold mb-3 backdrop-blur-xs border border-white/10">
                <Sparkles className="w-3.5 h-3.5 text-rose-300" />
                <span>Live Arena Operations</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Today&apos;s Gross Revenue
              </h2>
              <div className="text-4xl sm:text-5xl font-black font-mono tracking-tight text-white mt-1">
                ₹{todaySales.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] uppercase font-bold tracking-widest text-rose-200/80 block">
                Occupancy Rate
              </span>
              <span className="text-2xl sm:text-3xl font-black font-mono text-rose-200">
                {utilizationPct}%
              </span>
            </div>
          </div>

          {/* Quick Action Fintech-Style Pill Buttons */}
          <div className="relative z-10 mt-6 pt-6 border-t border-white/15">
            <span className="text-[11px] font-bold text-rose-200/80 uppercase tracking-wider block mb-3">
              Quick Counter Actions
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onNavigateSection('SESSIONS')}
                className="px-4 py-2 rounded-xl bg-white text-[#4A1620] text-xs font-black hover:bg-rose-50 transition-all flex items-center space-x-2 shadow-sm cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-[#4A1620]" />
                <span>Live Stations</span>
              </button>

              <button
                onClick={() => onNavigateSection('POS')}
                className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-all flex items-center space-x-2 border border-white/15 cursor-pointer backdrop-blur-xs"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>New Bill</span>
              </button>

              <button
                onClick={() => onNavigateSection('CAFE')}
                className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-all flex items-center space-x-2 border border-white/15 cursor-pointer backdrop-blur-xs"
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>Cafe Order</span>
              </button>

              <button
                onClick={() => onNavigateSection('RESERVATIONS')}
                className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-all flex items-center space-x-2 border border-white/15 cursor-pointer backdrop-blur-xs"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Advance Bookings</span>
              </button>

              <button
                onClick={() => onNavigateSection('EXPENSES')}
                className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-all flex items-center space-x-2 border border-white/15 cursor-pointer backdrop-blur-xs"
              >
                <WalletCards className="w-3.5 h-3.5" />
                <span>Record Expense</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Abstract Circular Graphic Stats Card (Reference 1 style) */}
        <div className="lg:col-span-4 bg-[#3D1119] rounded-3xl p-6 border border-[#5E1E2A] shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-rose-300/70 uppercase tracking-wider">
                Arena Utilization
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            </div>
            <h3 className="text-base font-extrabold text-white">
              Active Gaming Grid
            </h3>
          </div>

          {/* Abstract Wave / Circular Visual Dial */}
          <div className="my-5 flex flex-col items-center justify-center">
            <div className="relative w-36 h-36 rounded-full bg-gradient-to-tr from-[#9C414B] via-[#782834] to-[#42141B] p-1.5 shadow-maroon flex items-center justify-center">
              <div className="w-full h-full rounded-full bg-[#27070D] flex flex-col items-center justify-center p-3 text-center border border-white/10">
                <span className="text-3xl font-black text-white font-mono leading-none">
                  {activeStations}
                </span>
                <span className="text-[10px] font-bold text-rose-300/70 uppercase tracking-wider mt-1">
                  of {totalStations} Stations Live
                </span>
              </div>
            </div>
          </div>

          {/* Station breakdown row */}
          <div className="grid grid-cols-2 gap-2 text-center pt-3 border-t border-[#521A24]">
            <div className="bg-[#2D0B12] p-2 rounded-xl border border-[#521A24]/60">
              <span className="text-[10px] font-bold text-rose-300/60 block">Available</span>
              <span className="text-xs font-black text-emerald-400">
                {Math.max(0, totalStations - activeStations)} Ready
              </span>
            </div>
            <div className="bg-[#2D0B12] p-2 rounded-xl border border-[#521A24]/60">
              <span className="text-[10px] font-bold text-rose-300/60 block">Running</span>
              <span className="text-xs font-black text-rose-200">
                {activeStations} In Play
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* KPI DETAIL CARDS ROW */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        
        {/* Entertainment Sales */}
        <div
          onClick={() => onNavigateSection('SESSIONS')}
          className="bg-[#44141D] border border-[#5A1C27] rounded-2xl p-4 shadow-card hover:border-[#84353F] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-rose-300/70 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Entertainment</span>
            <Gamepad2 className="w-4 h-4 text-rose-300 group-hover:scale-110 transition-transform" />
          </div>
          <span className="text-lg font-black text-white font-mono block">
            ₹{kpis?.entertainmentRevenue ? kpis.entertainmentRevenue.toFixed(2) : '0.00'}
          </span>
          <span className="text-[10px] text-rose-300/50 mt-1 block">Sims, RC &amp; PS5</span>
        </div>

        {/* Cafe Sales */}
        <div
          onClick={() => onNavigateSection('CAFE')}
          className="bg-[#44141D] border border-[#5A1C27] rounded-2xl p-4 shadow-card hover:border-[#84353F] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-rose-300/70 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Cafe &amp; Bar</span>
            <Coffee className="w-4 h-4 text-rose-300 group-hover:scale-110 transition-transform" />
          </div>
          <span className="text-lg font-black text-white font-mono block">
            ₹{kpis?.cafeRevenue ? kpis.cafeRevenue.toFixed(2) : '0.00'}
          </span>
          <span className="text-[10px] text-rose-300/50 mt-1 block">F&amp;B Orders</span>
        </div>

        {/* Completed Bills */}
        <div
          onClick={() => onNavigateSection('BILLS')}
          className="bg-[#44141D] border border-[#5A1C27] rounded-2xl p-4 shadow-card hover:border-[#84353F] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-rose-300/70 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Invoices</span>
            <Receipt className="w-4 h-4 text-rose-300 group-hover:scale-110 transition-transform" />
          </div>
          <span className="text-lg font-black text-white font-mono block">
            {kpis?.todayOrders || 0}
          </span>
          <span className="text-[10px] text-rose-300/50 mt-1 block">Avg ₹{kpis?.avgBill || 0}/bill</span>
        </div>

        {/* Club Members */}
        <div
          onClick={() => onNavigateSection('MEMBERSHIPS')}
          className="bg-[#44141D] border border-[#5A1C27] rounded-2xl p-4 shadow-card hover:border-[#84353F] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-rose-300/70 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Memberships</span>
            <Award className="w-4 h-4 text-rose-300 group-hover:scale-110 transition-transform" />
          </div>
          <span className="text-lg font-black text-white font-mono block">
            {kpis?.activeMemberships || 0}
          </span>
          <span className="text-[10px] text-rose-300/50 mt-1 block">Active VIP passholders</span>
        </div>

        {/* Advance Bookings */}
        <div
          onClick={() => onNavigateSection('RESERVATIONS')}
          className="bg-[#44141D] border border-[#5A1C27] rounded-2xl p-4 shadow-card hover:border-[#84353F] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-rose-300/70 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Bookings</span>
            <CalendarDays className="w-4 h-4 text-rose-300 group-hover:scale-110 transition-transform" />
          </div>
          <span className="text-lg font-black text-white font-mono block">
            {kpis?.reservationsCount || 0}
          </span>
          <span className="text-[10px] text-rose-300/50 mt-1 block">Scheduled today</span>
        </div>

        {/* Tournaments */}
        <div
          onClick={() => onNavigateSection('TOURNAMENTS')}
          className="bg-[#44141D] border border-[#5A1C27] rounded-2xl p-4 shadow-card hover:border-[#84353F] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-rose-300/70 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Tournaments</span>
            <Trophy className="w-4 h-4 text-rose-300 group-hover:scale-110 transition-transform" />
          </div>
          <span className="text-lg font-black text-white font-mono block">
            Active
          </span>
          <span className="text-[10px] text-rose-300/50 mt-1 block">Podiums &amp; leagues</span>
        </div>

      </div>

    </div>
  );
};
