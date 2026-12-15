import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Award,
  Sparkles,
  Activity,
  ArrowUpRight,
  Receipt,
  Users,
  CalendarCheck,
  Gamepad2,
  Coffee
} from 'lucide-react';
import { Station, Service } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { OrderHistoryModal } from './OrderHistoryModal';
import { ReceiptModal } from '../pos/ReceiptModal';

interface HomeDashboardViewProps {
  onNavigateTab: (tab: string) => void;
  stations?: Station[];
  services?: Service[];
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  stations = [],
  services = []
}) => {
  const { sessions } = useLiveTimers();
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [upcomingReservations, setUpcomingReservations] = useState<any[]>([]);
  const [activeMembersCount, setActiveMembersCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [selectedReceiptBill, setSelectedReceiptBill] = useState<any | null>(null);

  const safeStations = Array.isArray(stations) ? stations : [];
  const safeSessions = Array.isArray(sessions) ? sessions : [];
  const activeStationsCount = safeSessions.filter(s => s && (s.status === 'RUNNING' || s.status === 'PAUSED')).length;
  const totalStationsCount = safeStations.length;
  const floorOccupancyPct = totalStationsCount > 0 ? Math.round((activeStationsCount / totalStationsCount) * 100) : 0;

  useEffect(() => {
    const fetchDashboardInfo = async () => {
      try {
        const [dashRes, resRes, custRes] = await Promise.all([
          fetch('/api/reports/dashboard').then(r => r.json()).catch(() => ({ success: false })),
          fetch('/api/reservations').then(r => r.json()).catch(() => ({ success: false })),
          fetch('/api/customers').then(r => r.json()).catch(() => ({ success: false }))
        ]);

        if (dashRes && dashRes.success && dashRes.kpis) {
          setDashboardData(dashRes.kpis);
        }

        if (resRes && resRes.success && Array.isArray(resRes.reservations)) {
          setUpcomingReservations(resRes.reservations);
        }

        if (custRes && custRes.success && Array.isArray(custRes.customers)) {
          const members = custRes.customers.filter((c: any) => c.membership_id || c.membership_name);
          setActiveMembersCount(members.length);
        }
      } catch (err) {
        console.error('Failed to load dashboard metrics', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardInfo();
  }, []);

  const todayRevenue = Number(dashboardData?.todaySales ?? 0);
  const cafeRevenue = Number(dashboardData?.cafeRevenue ?? 0);
  const entertainmentRevenue = Number(dashboardData?.entertainmentRevenue ?? 0);
  const todayOrders = Number(dashboardData?.todayOrders ?? 0);
  const avgBill = todayOrders > 0 ? Math.round(todayRevenue / todayOrders) : 0;

  return (
    <div className="w-full space-y-6 select-none animate-fadeIn">
      
      {/* Top Welcome & Executive Overview Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5 mb-1.5">
            <span className="px-3 py-1 rounded-full text-[11px] font-black tracking-wider uppercase bg-[#84353F] text-white border border-[#9C414B] flex items-center gap-1.5 shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Executive Dashboard
            </span>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#380E16] text-rose-200/80 border border-[#521A24]">
              VINEWOOD Operations
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            Daily Business Overview
          </h1>
          <p className="text-xs md:text-sm text-rose-200/70 mt-1">
            Real-time business performance, revenue streams, business activity and membership status.
          </p>
        </div>
      </div>

      {/* 4 Clean Minimal Overview Elements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* ==================== 1. TODAY'S REVENUE ==================== */}
        <div className="lg:col-span-7 rounded-[32px] p-6 md:p-8 bg-[#FAF7F7] text-[#2E070F] shadow-2xl border border-white/60 flex flex-col justify-between relative overflow-hidden group hover:shadow-3xl transition-all">
          <div className="absolute -right-8 -bottom-8 w-44 h-44 rounded-full bg-[#84353F]/5 pointer-events-none" />
          
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#84353F] text-white flex items-center justify-center shadow-md">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs uppercase font-black tracking-wider text-[#6A1622] block">
                    Today&apos;s Revenue
                  </span>
                  <span className="text-[11px] text-gray-500 font-medium">All closed &amp; settled bills</span>
                </div>
              </div>

              {todayRevenue > 0 ? (
                <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                  <ArrowUpRight className="w-3.5 h-3.5" /> Live Register
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#EFECEC] text-stone-600 border border-stone-300">
                  Register Open
                </span>
              )}
            </div>

            {/* Giant Revenue Number */}
            <div className="my-3">
              <div className="text-4xl md:text-5xl font-black font-mono tracking-tight text-[#2E070F]">
                ₹{todayRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <span className="text-xs text-gray-500 font-medium block mt-1">
                Generated across {todayOrders} customer orders • Avg order value: ₹{avgBill}
              </span>
            </div>
          </div>

          {/* Revenue Breakdown Chips */}
          <div className="pt-4 border-t border-gray-200/80 grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
            <div className="p-3 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
              <span className="text-[10px] uppercase font-bold text-gray-500 block">Entertainment</span>
              <span className="text-sm font-black font-mono text-[#380B12]">
                ₹{entertainmentRevenue.toLocaleString('en-IN', { minimumFractionDigits: 0 })}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
              <span className="text-[10px] uppercase font-bold text-gray-500 block">Cafe &amp; Food</span>
              <span className="text-sm font-black font-mono text-[#84353F]">
                ₹{cafeRevenue.toLocaleString('en-IN', { minimumFractionDigits: 0 })}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#EFECEC] border border-gray-300/50 col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase font-bold text-gray-500 block">Live Sessions</span>
              <span className="text-sm font-black font-mono text-emerald-700">
                {activeStationsCount} Active
              </span>
            </div>
          </div>
        </div>

        {/* ==================== 2. FLOOR OCCUPANCY & CAPACITY ==================== */}
        <div className="lg:col-span-5 rounded-[32px] p-6 md:p-7 bg-[#FAF7F7] text-[#2E070F] shadow-2xl border border-white/60 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-[#6A1622] block">
                Floor Capacity
              </span>
              <span className="text-[11px] text-gray-500">Real-time station occupancy</span>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-black bg-[#EFECEC] text-[#2E070F] border border-gray-300">
              {activeStationsCount}/{totalStationsCount} Active
            </span>
          </div>

          {/* Concentric Circular Wave Gauge */}
          <div className="my-auto py-4 flex items-center justify-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#9C414B] via-[#782834] to-[#42141B] opacity-40 blur-md animate-pulse" />
              <div className="absolute inset-2 rounded-full bg-gradient-to-bl from-[#B24B57] via-[#84353F] to-[#621F29] opacity-90 shadow-xl" />
              
              <div className="relative w-24 h-24 rounded-full bg-[#FAF7F7] border-2 border-white flex flex-col items-center justify-center text-center shadow-lg z-10">
                <span className="text-[9px] uppercase font-bold tracking-wider text-gray-500">
                  Occupancy
                </span>
                <span className="text-2xl font-black font-mono text-[#2E070F] leading-none mt-0.5">
                  {floorOccupancyPct}%
                </span>
                <span className="text-[8px] text-emerald-600 font-bold mt-1">
                  ● {floorOccupancyPct > 50 ? 'Peak Rush' : 'Healthy Flow'}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-gray-200/80 flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>{totalStationsCount - activeStationsCount} Stations Available</span>
            <span className="font-mono font-bold text-[#84353F]">{floorOccupancyPct}% Floor Load</span>
          </div>
        </div>

        {/* ==================== 3. TODAY'S BUSINESS ACTIVITY ==================== */}
        <div className="lg:col-span-6 rounded-[30px] p-6 bg-[#FAF7F7] text-[#2E070F] shadow-xl border border-white/60 flex flex-col justify-between group hover:shadow-2xl transition-all">
          <div>
            <div className="flex items-center space-x-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#84353F] text-white flex items-center justify-center shadow-sm">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs uppercase font-black tracking-wider text-[#6A1622] block">
                  Business Activity
                </span>
                <span className="text-[11px] text-gray-500 font-medium">Today&apos;s transaction &amp; operational volume</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <button
                type="button"
                onClick={() => setIsOrderHistoryOpen(true)}
                className="p-3.5 rounded-2xl bg-[#EFECEC] hover:bg-[#E4DFDF] border border-gray-300/50 hover:border-[#84353F]/40 transition-all cursor-pointer group/tile text-left focus:outline-none focus:ring-2 focus:ring-[#84353F]/40 shadow-xs"
                title="View Complete Order History"
              >
                <div className="flex items-center justify-between text-gray-500 mb-1">
                  <div className="flex items-center space-x-1.5">
                    <Receipt className="w-3.5 h-3.5 text-[#84353F]" />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Total Orders</span>
                  </div>
                  <span className="text-[9.5px] font-bold text-[#84353F] opacity-70 group-hover/tile:opacity-100 transition-opacity">
                    History →
                  </span>
                </div>
                <div className="text-2xl font-black font-mono text-[#2E070F] group-hover/tile:text-[#84353F] transition-colors">
                  {todayOrders}
                </div>
                <span className="text-[10px] text-gray-500">Closed &amp; settled • Click to inspect</span>
              </button>

              <div className="p-3.5 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
                <div className="flex items-center space-x-2 text-gray-500 mb-1">
                  <Gamepad2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="text-[10px] uppercase font-bold">Floor Sessions</span>
                </div>
                <div className="text-2xl font-black font-mono text-[#2E070F]">
                  {activeStationsCount}
                </div>
                <span className="text-[10px] text-emerald-700 font-semibold">Running &amp; live</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
                <div className="flex items-center space-x-2 text-gray-500 mb-1">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-700" />
                  <span className="text-[10px] uppercase font-bold">Avg Ticket</span>
                </div>
                <div className="text-2xl font-black font-mono text-[#2E070F]">
                  ₹{avgBill}
                </div>
                <span className="text-[10px] text-gray-500">Per order average</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
                <div className="flex items-center space-x-2 text-gray-500 mb-1">
                  <CalendarCheck className="w-3.5 h-3.5 text-amber-700" />
                  <span className="text-[10px] uppercase font-bold">Bookings</span>
                </div>
                <div className="text-2xl font-black font-mono text-[#2E070F]">
                  {upcomingReservations.length}
                </div>
                <span className="text-[10px] text-gray-500">Scheduled today</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-200 text-xs text-gray-500 flex justify-between">
            <span>Operating Status: Operational</span>
            <span className="font-bold text-[#84353F]">All POS systems connected</span>
          </div>
        </div>

        {/* ==================== 4. MEMBERSHIP OVERVIEW ==================== */}
        <div className="lg:col-span-6 rounded-[30px] p-6 bg-[#FAF7F7] text-[#2E070F] shadow-xl border border-white/60 flex flex-col justify-between group hover:shadow-2xl transition-all">
          <div>
            <div className="flex items-center space-x-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#84353F] text-amber-300 flex items-center justify-center shadow-sm">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs uppercase font-black tracking-wider text-[#6A1622] block">
                  Membership Overview
                </span>
                <span className="text-[11px] text-gray-500 font-medium">VIP Club members &amp; loyalty tier status</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="p-3.5 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
                <div className="flex items-center space-x-2 text-gray-500 mb-1">
                  <Users className="w-3.5 h-3.5 text-amber-800" />
                  <span className="text-[10px] uppercase font-bold">Active VIPs</span>
                </div>
                <div className="text-2xl font-black font-mono text-[#2E070F]">
                  {activeMembersCount}
                </div>
                <span className="text-[10px] text-amber-800 font-semibold">Registered VIP members</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
                <div className="flex items-center space-x-2 text-gray-500 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#84353F]" />
                  <span className="text-[10px] uppercase font-bold">Club Privilege</span>
                </div>
                <div className="text-2xl font-black font-mono text-[#84353F]">
                  10%
                </div>
                <span className="text-[10px] text-gray-500">Auto-applied perk</span>
              </div>
            </div>

            <div className="mt-3.5 p-3 rounded-2xl bg-[#EFECEC] border border-gray-300/50">
              <span className="text-[10px] uppercase font-bold text-gray-500 block mb-1">Available Membership Tiers</span>
              <div className="flex items-center space-x-2 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300">Vinewood Signature</span>
                <span className="px-2 py-0.5 rounded-md bg-stone-200 text-stone-800 border border-stone-300">Gold Elite</span>
                <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300">Weekend Pass</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-200 text-xs text-gray-500 flex justify-between">
            <span>VIP Benefits: Active</span>
            <span className="font-bold text-[#84353F]">Complimentary hours enabled</span>
          </div>
        </div>

      </div>

      {/* Global Order History Modal (Triggered by Total Orders tile) */}
      <OrderHistoryModal
        isOpen={isOrderHistoryOpen}
        onClose={() => setIsOrderHistoryOpen(false)}
        onPrintReceipt={(order) => setSelectedReceiptBill(order)}
      />

      {/* View / Print Receipt Modal */}
      {selectedReceiptBill && (
        <ReceiptModal
          isOpen={!!selectedReceiptBill}
          onClose={() => setSelectedReceiptBill(null)}
          bill={selectedReceiptBill}
        />
      )}

    </div>
  );
};
