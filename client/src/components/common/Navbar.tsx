import React, { useState, useEffect } from 'react';
import {
  Gamepad2, Coffee, Receipt, Utensils, Calendar,
  ShieldCheck, Search, ShoppingBag, Clock, Wifi, UserCheck, ChevronDown
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLiveTimers } from '../../context/LiveTimerContext';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onOpenSearch: () => void;
  onOpenCart: () => void;
  onOpenSandbox: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onOpenSearch,
  onOpenCart,
  onOpenSandbox
}) => {
  const { user, staffList, switchUser, isAdmin } = useAuth();
  const { items, grandTotal } = useCart();
  const { sessions } = useLiveTimers();
  const [timeStr, setTimeStr] = useState('');
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const activeSessionsCount = sessions.filter(s => s.status === 'RUNNING' || s.status === 'PAUSED').length;

  return (
    <header className="bg-[#161b22] border-b border-[#30363d] sticky top-0 z-30 select-none shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          {/* Brand Logo & Live Clock */}
          <div className="flex items-center space-x-4">
            <div 
              onClick={() => setCurrentTab('SESSIONS')}
              className="flex items-center space-x-3 cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center shadow-lg shadow-amber-500/20 group-hover:scale-105 transition-transform">
                <Gamepad2 className="w-6 h-6 text-black" />
              </div>
              <div>
                <span className="text-xl font-extrabold tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 font-mono">
                  VINEWOOD
                </span>
                <span className="block text-[10px] uppercase tracking-widest text-gray-400 font-medium">
                  POS & Arena System
                </span>
              </div>
            </div>

            <div className="hidden md:flex items-center space-x-2 pl-4 border-l border-[#30363d] text-xs font-mono text-gray-400">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>{timeStr}</span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800">
                <Wifi className="w-2.5 h-2.5 mr-1" /> ONLINE
              </span>
            </div>
          </div>

          {/* Primary View Navigation */}
          <nav className="hidden lg:flex items-center space-x-1">
            <button
              onClick={() => setCurrentTab('SESSIONS')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                currentTab === 'SESSIONS'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-gray-300 hover:bg-[#21262d] hover:text-white'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <span>Gaming Timers</span>
              {activeSessionsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-xs font-bold bg-amber-500 text-black">
                  {activeSessionsCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setCurrentTab('CAFE')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                currentTab === 'CAFE'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-gray-300 hover:bg-[#21262d] hover:text-white'
              }`}
            >
              <Coffee className="w-4 h-4" />
              <span>Café POS</span>
            </button>

            <button
              onClick={() => setCurrentTab('BILLS')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                currentTab === 'BILLS'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-gray-300 hover:bg-[#21262d] hover:text-white'
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span>Bills & Invoices</span>
            </button>

            <button
              onClick={() => setCurrentTab('KDS')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                currentTab === 'KDS'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-gray-300 hover:bg-[#21262d] hover:text-white'
              }`}
            >
              <Utensils className="w-4 h-4" />
              <span>Kitchen (KDS)</span>
            </button>

            <button
              onClick={() => setCurrentTab('RESERVATIONS')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                currentTab === 'RESERVATIONS'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-gray-300 hover:bg-[#21262d] hover:text-white'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Bookings</span>
            </button>

            {isAdmin && (
              <button
                onClick={() => setCurrentTab('ADMIN')}
                className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  currentTab === 'ADMIN'
                    ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40 shadow-sm'
                    : 'text-purple-400 hover:bg-[#21262d] hover:text-purple-300'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Hub</span>
              </button>
            )}
          </nav>

          {/* Quick Actions & Counter Staff Switcher */}
          <div className="flex items-center space-x-3">
            {/* Global Search Button */}
            <button
              onClick={onOpenSearch}
              title="Global Search (Customers, Bills, Stations)"
              className="p-2 rounded-lg bg-[#21262d] text-gray-300 hover:text-white hover:bg-[#30363d] transition-colors flex items-center space-x-1.5 text-xs font-medium border border-[#30363d]"
            >
              <Search className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline-block px-1 py-0.5 text-[10px] bg-[#161b22] text-gray-400 rounded border border-[#30363d]">Ctrl+K</kbd>
            </button>

            {/* Price Test Sandbox */}
            <button
              onClick={onOpenSandbox}
              title="Test Pricing Calculator"
              className="hidden sm:flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-[#21262d] text-gray-300 hover:text-white hover:bg-[#30363d] text-xs font-medium border border-[#30363d]"
            >
              <span>Calc</span>
            </button>

            {/* Cart Button */}
            <button
              onClick={onOpenCart}
              className="relative flex items-center space-x-2 px-3 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-green-600 text-white font-bold text-sm shadow-md hover:from-emerald-500 hover:to-green-500 transition-all"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>₹{grandTotal}</span>
              {items.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white text-xs flex items-center justify-center font-extrabold border-2 border-[#161b22]">
                  {items.length}
                </span>
              )}
            </button>

            {/* Counter Staff Quick Switcher Dropdown */}
            <div className="relative">
              <button
                onClick={() => setStaffDropdownOpen(!staffDropdownOpen)}
                className="flex items-center space-x-2 px-2.5 py-1.5 rounded-lg bg-[#21262d] text-gray-200 hover:bg-[#30363d] text-xs font-semibold border border-[#30363d]"
              >
                <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
                  {user?.name ? user.name[0] : 'U'}
                </div>
                <div className="text-left hidden xl:block">
                  <span className="block leading-tight font-bold">{user?.name || 'Staff'}</span>
                  <span className="block text-[9px] text-amber-400 uppercase tracking-wider">{user?.role_name || 'STAFF'}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
              </button>

              {staffDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#1c2128] border border-[#30363d] shadow-2xl py-2 z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="px-3 py-1.5 border-b border-[#30363d] text-[11px] text-gray-400 uppercase font-semibold">
                    Switch Counter User
                  </div>
                  {staffList.map(s => (
                    <button
                      key={s.id}
                      onClick={() => {
                        switchUser(s.id);
                        setStaffDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#2d333b] transition-colors ${
                        user?.id === s.id ? 'bg-amber-500/10 text-amber-300 font-bold' : 'text-gray-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <UserCheck className={`w-3.5 h-3.5 ${user?.id === s.id ? 'text-amber-400' : 'text-gray-500'}`} />
                        <span>{s.name}</span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#21262d] text-gray-400 border border-[#30363d]">
                        {s.role_name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    </header>
  );
};
