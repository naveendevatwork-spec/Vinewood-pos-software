import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Clock,
  Bell,
  CalendarCheck,
  Calculator,
  User,
  Sparkles,
  Shield,
  Cloud,
  RefreshCw,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLiveTimers } from '../../context/LiveTimerContext';

interface TopbarProps {
  onOpenSearch: () => void;
  onOpenCart?: () => void;
  onOpenSandbox?: () => void;
  onOpenDayClosing?: () => void;
  currentTabName: string;
}

export const Topbar: React.FC<TopbarProps> = ({
  onOpenSearch,
  onOpenSandbox,
  onOpenDayClosing,
  currentTabName
}) => {
  const { user } = useAuth();
  const { sessions } = useLiveTimers();
  const [timeStr, setTimeStr] = useState('');
  const [greeting, setGreeting] = useState('Good evening');
  const [syncState, setSyncState] = useState<{
    isSyncing: boolean;
    pendingCount: number;
    lastSyncedAt: string | null;
    isQuotaPaused: boolean;
    isOffline: boolean;
    lastPullStatus: string;
    peerDevice: { deviceId: string; deviceName: string; lastActiveAt: string } | null;
  }>({
    isSyncing: false,
    pendingCount: 0,
    lastSyncedAt: null,
    isQuotaPaused: false,
    isOffline: false,
    lastPullStatus: 'OK',
    peerDevice: null
  });
  const lastFocusSyncRef = useRef<number>(0);

  const fetchSyncStatus = async () => {
    try {
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/firebase/sync-status', { headers });
      const data = await res.json();
      if (data.success && data.data) {
        setSyncState(prev => ({
          ...prev,
          pendingCount: data.data.outbox?.pending || 0,
          lastSyncedAt: data.data.lastPushedAt || data.data.lastPulledAt || null,
          isQuotaPaused: Boolean(data.data.isQuotaPaused),
          isSyncing: Boolean(data.data.isSyncing),
          lastPullStatus: data.data.lastPullStatus || 'OK',
          peerDevice: data.data.peerDevice || null,
          isOffline: false
        }));
      }
    } catch (e) {
      setSyncState(prev => ({ ...prev, isOffline: true }));
    }
  };

  const triggerManualSync = async () => {
    if (syncState.isSyncing) return;
    setSyncState(prev => ({ ...prev, isSyncing: true }));
    try {
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/firebase/sync-now', { method: 'POST', headers });
      const data = await res.json();
      if (data.success && data.status) {
        setSyncState({
          isSyncing: false,
          pendingCount: data.status.outbox?.pending || 0,
          lastSyncedAt: data.status.lastPushedAt || data.status.lastPulledAt || new Date().toISOString(),
          isQuotaPaused: Boolean(data.status.isQuotaPaused),
          isOffline: false
        });
      } else {
        setSyncState(prev => ({ ...prev, isSyncing: false }));
      }
    } catch (err) {
      setSyncState(prev => ({ ...prev, isSyncing: false, isOffline: true }));
    }
  };

  useEffect(() => {
    fetchSyncStatus();
    const syncInterval = setInterval(fetchSyncStatus, 30000);
    return () => clearInterval(syncInterval);
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        })
      );

      const hrs = now.getHours();
      if (hrs < 12) setGreeting('Good morning');
      else if (hrs < 17) setGreeting('Good afternoon');
      else setGreeting('Good evening');
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const activeCount = (Array.isArray(sessions) ? sessions : []).filter(s => s && (s.status === 'RUNNING' || s.status === 'PAUSED')).length;

  return (
    <header className="h-16 bg-[#300C13] border-b border-[#4A1620] sticky top-0 z-20 px-6 flex items-center justify-between select-none text-white shadow-sm">
      
      {/* Left: Greeting matching Reference 1 ("Good evening, VINEWOOD") */}
      <div className="flex items-center space-x-3">
        <div>
          <h2 className="font-extrabold text-sm md:text-base tracking-tight text-white flex items-center gap-2">
            <span>{greeting},</span>
            <span className="text-rose-200 font-black">{user?.name ? user.name.toUpperCase() : 'VINEWOOD'}</span>
          </h2>
          <span className="text-[10px] text-rose-300/60 font-medium tracking-wide block">
            Entertainment Club &amp; Cafe • Flagship
          </span>
        </div>
      </div>

      {/* Center: Rounded search pill matching Reference 1 (Lighter, elegant, high-contrast) */}
      <div className="flex-1 max-w-md mx-6 hidden md:block">
        <button
          onClick={onOpenSearch}
          className="w-full flex items-center space-x-2.5 px-4 py-2 bg-[#FAF7F7] hover:bg-white border border-white/80 rounded-full text-xs text-[#2E070F] transition-all text-left cursor-pointer shadow-sm group"
        >
          <Search className="w-3.5 h-3.5 text-[#84353F] shrink-0 group-hover:scale-110 transition-transform" />
          <span className="flex-1 truncate text-[11px] text-[#6A1622]/80 font-medium">Search stations, customers, bills, food...</span>
          <kbd className="px-2 py-0.5 text-[9px] font-mono bg-[#EDE8E8] text-[#84353F] border border-black/10 rounded-full font-bold">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Right: Cloud Sync, Station Status, Tools, Notification Bell, User Avatar */}
      <div className="flex items-center space-x-2.5">

        {/* Cloud Sync Status Indicator & Manual Sync Button */}
        {syncState.isSyncing ? (
          <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold shadow-xs">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
            <span className="hidden sm:inline">Syncing...</span>
          </div>
        ) : syncState.isQuotaPaused ? (
          <button
            onClick={triggerManualSync}
            title="Firebase cloud quota reached. Running in local mode. Click to retry."
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold shadow-xs transition-all cursor-pointer"
          >
            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
            <span className="hidden sm:inline">Local Mode</span>
          </button>
        ) : syncState.pendingCount > 0 ? (
          <button
            onClick={triggerManualSync}
            title={`${syncState.pendingCount} local changes pending cloud push. Click to sync now.`}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-900 text-xs font-bold shadow-xs transition-all cursor-pointer group"
          >
            <Cloud className="w-3.5 h-3.5 text-blue-600" />
            <span>{syncState.pendingCount} pending</span>
            <RefreshCw className="w-3 h-3 text-blue-600 ml-0.5 group-hover:rotate-180 transition-transform" />
          </button>
        ) : (
          <button
            onClick={triggerManualSync}
            title={syncState.lastSyncedAt ? `Synced with cloud. Click to sync now.` : 'Cloud ready. Click to sync now.'}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F7] hover:bg-white border border-white/80 text-emerald-800 text-xs font-bold shadow-xs transition-all cursor-pointer group"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden lg:inline text-[#2E070F] text-[11px] font-semibold">Synced</span>
          </button>
        )}
        
        {/* Live IST Clock (Lighter, elegant widget) */}
        <div className="hidden xl:flex items-center space-x-1.5 text-xs font-mono font-bold text-[#2E070F] bg-[#FAF7F7] px-3.5 py-1.5 rounded-full border border-white/80 shadow-xs">
          <Clock className="w-3.5 h-3.5 text-[#84353F]" />
          <span>{timeStr} IST</span>
        </div>

        {/* Active Station Pill (High contrast light badge) */}
        {activeCount > 0 && (
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-black shadow-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
            <span>{activeCount} Live Station{activeCount > 1 ? 's' : ''}</span>
          </div>
        )}

        {/* Pricing Sandbox Trigger (Lighter, high-contrast widget) */}
        {onOpenSandbox && (
          <button
            onClick={onOpenSandbox}
            title="Open Rate Calculator"
            className="p-2.5 rounded-xl bg-[#FAF7F7] hover:bg-white text-[#84353F] hover:text-[#52131D] border border-white/80 shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
          </button>
        )}

        {/* Day Closing Trigger (Lighter, high-contrast widget) */}
        {onOpenDayClosing && (
          <button
            onClick={onOpenDayClosing}
            title="Day Closing Register"
            className="p-2.5 rounded-xl bg-[#FAF7F7] hover:bg-white text-[#84353F] hover:text-[#52131D] border border-white/80 shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
          >
            <CalendarCheck className="w-4 h-4" />
          </button>
        )}

        {/* Notifications Icon (Lighter, high-contrast widget) */}
        <button
          onClick={onOpenSearch}
          title="Notifications"
          className="relative p-2.5 rounded-xl bg-[#FAF7F7] hover:bg-white text-[#84353F] hover:text-[#52131D] border border-white/80 shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-[#84353F] rounded-full border-2 border-[#FAF7F7]" />
        </button>

        {/* Staff Profile Avatar (Ref 1 inspired) */}
        <div className="flex items-center space-x-2 pl-2 border-l border-[#521A24]">
          <div className="w-8 h-8 rounded-xl bg-[#84353F] border border-white/30 flex items-center justify-center font-bold text-white text-xs shadow-xs">
            {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
          </div>
          <div className="hidden sm:block text-left">
            <span className="font-extrabold text-xs text-white block leading-tight">
              {user?.name || 'Administrator'}
            </span>
            <span className="text-[10px] font-mono text-rose-200/80 block leading-tight">
              {user?.role_name || 'OWNER'}
            </span>
          </div>
        </div>

      </div>

    </header>
  );
};
