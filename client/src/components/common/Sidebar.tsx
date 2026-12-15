import React, { useState } from 'react';
import {
  LayoutDashboard,
  Activity,
  Layers,
  BarChart3,
  Settings,
  Timer,
  Receipt,
  Coffee,
  CalendarDays,
  Users,
  Award,
  Sparkles,
  Trophy,
  WalletCards,
  Shield,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  QrCode,
  Plus,
  Monitor,
  Gamepad2,
  TrendingUp,
  Printer,
  DollarSign,
  History,
  ShoppingBag,
  Package,
  ChefHat,
  Store
} from 'lucide-react';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { useKDS } from '../../context/KDSContext';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onOpenQRCodes?: () => void;
  onQuickStart?: () => void;
}

interface NavGroup {
  id: string;
  label: string;
  icon: any;
  defaultSubTab: string;
  count?: number;
  items?: {
    id: string;
    label: string;
    icon: any;
    count?: number;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  onOpenQRCodes,
  onQuickStart
}) => {
  const { sessions } = useLiveTimers();
  const activeCount = (Array.isArray(sessions) ? sessions : []).filter(
    s => s && (s.status === 'RUNNING' || s.status === 'PAUSED')
  ).length;

  const { activeCount: kdsActiveCount } = useKDS();

  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    POS: true,
    OPERATIONS: false,
    MANAGEMENT: false,
    MEMBERSHIP: false,
    ANALYTICS: false,
    TOURNAMENTS: false,
    SETTINGS: false
  });

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const navGroups: NavGroup[] = [
    {
      id: 'HOME',
      label: 'Home',
      icon: LayoutDashboard,
      defaultSubTab: 'HOME'
    },
    {
      id: 'POS',
      label: 'POS',
      icon: ShoppingBag,
      defaultSubTab: 'LIVE_SESSIONS',
      count: activeCount,
      items: [
        { id: 'LIVE_SESSIONS', label: 'Entertainment POS / Live Sessions', icon: Timer, count: activeCount },
        { id: 'CAFE_POS', label: 'Cafe POS', icon: Coffee },
        { id: 'MERCHANDISE_POS', label: 'Merchandise POS', icon: Package }
      ]
    },
    {
      id: 'KDS',
      label: 'KDS',
      icon: ChefHat,
      defaultSubTab: 'KDS',
      count: kdsActiveCount
    },
    {
      id: 'OPERATIONS',
      label: 'Operations',
      icon: Activity,
      defaultSubTab: 'BUSINESS_DAY',
      items: [
        { id: 'BUSINESS_DAY', label: 'Business Day', icon: History },
        { id: 'RESERVATIONS', label: 'Bookings', icon: CalendarDays }
      ]
    },
    {
      id: 'MANAGEMENT',
      label: 'Management',
      icon: Layers,
      defaultSubTab: 'CUSTOMERS',
      items: [
        { id: 'CUSTOMERS', label: 'Customers', icon: Users },
        { id: 'STATIONS', label: 'Stations', icon: Monitor },
        { id: 'SERVICES', label: 'Services', icon: Gamepad2 },
        { id: 'ACCESSORIES', label: 'Accessories', icon: Layers },
        { id: 'CAFE_MENU', label: 'Cafe Menu', icon: Coffee },
        { id: 'MERCHANDISE', label: 'Merchandise', icon: Package },
        { id: 'ADMIN_USERS', label: 'Staff & Roles', icon: Shield }
      ]
    },
    {
      id: 'MEMBERSHIP',
      label: 'Membership',
      icon: Award,
      defaultSubTab: 'MEMBERS',
      items: [
        { id: 'MEMBERS', label: 'Members', icon: Users },
        { id: 'MEMBERSHIPS', label: 'Membership Tiers', icon: Award },
        { id: 'LOYALTY', label: 'Loyalty Rules', icon: Sparkles }
      ]
    },
    {
      id: 'TOURNAMENTS',
      label: 'Tournaments',
      icon: Trophy,
      defaultSubTab: 'TOURNAMENTS',
      items: [
        { id: 'TOURNAMENT_CREATE', label: 'Create Tournament', icon: Plus },
        { id: 'TOURNAMENTS', label: 'Manage Tournaments', icon: Trophy },
        { id: 'TOURNAMENT_OPERATIONS', label: 'Tournament Operations', icon: Activity }
      ]
    },
    {
      id: 'ANALYTICS',
      label: 'Analytics',
      icon: BarChart3,
      defaultSubTab: 'BILLS',
      items: [
        { id: 'BILLS', label: 'Bills & Invoices', icon: Receipt },
        { id: 'REPORTS', label: 'Reports', icon: TrendingUp },
        { id: 'EXPENSES', label: 'Club Expenses', icon: WalletCards }
      ]
    },
    {
      id: 'SETTINGS',
      label: 'Settings',
      icon: Settings,
      defaultSubTab: 'ADMIN_RECEIPT',
      items: [
        { id: 'ADMIN_RECEIPT', label: 'Shop', icon: Store },
        { id: 'ADMIN_BILLING', label: 'Billing', icon: Receipt },
        { id: 'ADMIN_GST', label: 'Tax / GST', icon: DollarSign },
        { id: 'ADMIN_SETTINGS', label: 'System', icon: Settings }
      ]
    }
  ];

  // Helper to determine if a group is currently active
  const isGroupActive = (group: NavGroup) => {
    if (group.id === 'HOME' && (currentTab === 'HOME' || currentTab === 'DASHBOARD')) return true;
    if (group.items) {
      return group.items.some(item => item.id === currentTab);
    }
    return group.id === currentTab;
  };

  // Keep active category expanded on navigation
  React.useEffect(() => {
    const activeGroup = navGroups.find(g => isGroupActive(g));
    if (activeGroup && !expandedGroups[activeGroup.id]) {
      setExpandedGroups(prev => ({
        ...prev,
        [activeGroup.id]: true
      }));
    }
  }, [currentTab]);

  const handleGroupClick = (group: NavGroup) => {
    if (group.id === 'HOME' || !group.items) {
      setCurrentTab(group.defaultSubTab);
      return;
    }

    if (isCollapsed) {
      // In collapsed mode, click jumps to default child tab
      setCurrentTab(group.defaultSubTab);
    } else {
      // In expanded mode, toggle expand/collapse accordion and navigate to first tab if not in group
      toggleGroup(group.id);
      if (!isGroupActive(group)) {
        setCurrentTab(group.defaultSubTab);
      }
    }
  };

  return (
    <aside
      className={`relative z-30 flex flex-col justify-between select-none transition-all duration-300 ease-in-out shrink-0 bg-[#25070D]/90 backdrop-blur-md border-r border-[#4A141E] ${
        isCollapsed ? 'w-[84px] px-2.5 py-4' : 'w-[260px] px-4 py-5'
      }`}
    >
      {/* Top Header: Logo & Toggle Button */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#45141D]">
          {/* Logo & Brand Name */}
          <button
            onClick={() => setCurrentTab('HOME')}
            className="flex items-center space-x-3 text-left group cursor-pointer"
            title="VINEWOOD Entertainment"
          >
            {/* Official Brand Logo */}
            <img
              src="/logo.png"
              alt="VINEWOOD"
              className="w-11 h-11 rounded-2xl object-cover shadow-lg group-hover:scale-105 transition-transform border border-white/20 shrink-0"
            />

            {!isCollapsed && (
              <div className="leading-tight animate-fadeIn">
                <span className="font-black tracking-wider text-base text-white block drop-shadow-sm">
                  VINEWOOD
                </span>
                <span className="text-[10px] uppercase font-bold tracking-widest text-rose-300/60 block">
                  Club Control
                </span>
              </div>
            )}
          </button>

          {/* Expand / Collapse Toggle Button */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="w-8 h-8 rounded-xl bg-[#360F16] hover:bg-[#4E1721] text-rose-200/80 hover:text-white border border-[#521A24] flex items-center justify-center transition-all cursor-pointer shadow-sm"
            title={isCollapsed ? 'Expand Navigation' : 'Collapse Navigation'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Categories */}
        <nav className="space-y-2 overflow-y-auto max-h-[calc(100vh-210px)] custom-scroll pr-1">
          {navGroups.map(group => {
            const GroupIcon = group.icon;
            const groupActive = isGroupActive(group);
            const isExpanded = expandedGroups[group.id];

            return (
              <div key={group.id} className="space-y-1 relative group/item">
                {/* Main Category Button */}
                <button
                  onClick={() => handleGroupClick(group)}
                  className={`w-full flex items-center rounded-2xl transition-all cursor-pointer ${
                    isCollapsed
                      ? 'justify-center p-2.5'
                      : 'justify-between px-3.5 py-2.5'
                  } ${
                    groupActive
                      ? 'bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white shadow-maroon border border-white/20'
                      : 'bg-[#EDE8E8] hover:bg-white text-[#380B12] shadow-sm border border-black/5 hover:border-black/10'
                  }`}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    {/* Floating Icon Container */}
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        groupActive
                          ? 'bg-white/20 text-white'
                          : 'text-[#380B12]'
                      }`}
                    >
                      <GroupIcon className="w-5 h-5" />
                    </div>

                    {!isCollapsed && (
                      <span className="font-extrabold text-xs tracking-wide truncate">
                        {group.label}
                      </span>
                    )}
                  </div>

                  {/* Right elements in expanded mode: Badge & Accordion arrow */}
                  {!isCollapsed && (
                    <div className="flex items-center space-x-1.5 shrink-0">
                      {group.count !== undefined && group.count > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white font-mono text-[10px] font-black shadow-xs">
                          {group.count}
                        </span>
                      )}
                      {group.items && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isExpanded ? 'rotate-180 text-white/90' : 'text-current opacity-60'
                          }`}
                        />
                      )}
                    </div>
                  )}

                  {/* Badge in collapsed mode */}
                  {isCollapsed && group.count !== undefined && group.count > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white font-mono text-[9px] font-black flex items-center justify-center shadow-md">
                      {group.count}
                    </span>
                  )}
                </button>

                {/* Sub-items in EXPANDED mode */}
                {!isCollapsed && group.items && isExpanded && (
                  <div className="pl-5 pr-1 py-1 space-y-1 animate-fadeIn border-l-2 border-[#521A24]/60 ml-5 my-1">
                    {group.items.map(subItem => {
                      const SubIcon = subItem.icon;
                      const isSubActive = currentTab === subItem.id;

                      return (
                        <button
                          key={subItem.id}
                          onClick={() => setCurrentTab(subItem.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                            isSubActive
                              ? 'bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white shadow-sm border border-white/20'
                              : 'text-rose-200/70 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 truncate">
                            <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isSubActive ? 'text-white' : 'text-rose-300/60'}`} />
                            <span className="truncate">{subItem.label}</span>
                          </div>

                          {subItem.count !== undefined && subItem.count > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white font-mono text-[9px] font-black">
                              {subItem.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Floating Flyout Menu in COLLAPSED mode on hover */}
                {isCollapsed && (
                  <div className="absolute left-[78px] top-0 hidden group-hover/item:block z-50 animate-fadeIn pl-2">
                    <div className="w-48 bg-[#330C14] border border-[#64212D] rounded-2xl shadow-2xl p-2 space-y-1">
                      <div className="px-2.5 py-1.5 font-black text-xs text-white uppercase tracking-wider border-b border-[#4A1620] flex items-center justify-between">
                        <span>{group.label}</span>
                        {group.count !== undefined && group.count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-mono font-bold">
                            {group.count}
                          </span>
                        )}
                      </div>

                      {group.items ? (
                        group.items.map(sub => {
                          const SIcon = sub.icon;
                          const isSubActive = currentTab === sub.id;
                          return (
                            <button
                              key={sub.id}
                              onClick={() => setCurrentTab(sub.id)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                                isSubActive
                                  ? 'bg-[#84353F] text-white'
                                  : 'text-rose-200/80 hover:text-white hover:bg-white/5'
                              }`}
                            >
                              <div className="flex items-center space-x-2">
                                <SIcon className="w-3.5 h-3.5" />
                                <span>{sub.label}</span>
                              </div>
                              {sub.count !== undefined && sub.count > 0 && (
                                <span className="px-1.5 rounded-full bg-emerald-500 text-white text-[9px] font-mono">
                                  {sub.count}
                                </span>
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <button
                          onClick={() => setCurrentTab('HOME')}
                          className="w-full text-left px-2.5 py-1.5 text-xs text-rose-200 font-bold hover:text-white"
                        >
                          Open Dashboard
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Standee QR & Quick Action */}
      <div className="pt-3 border-t border-[#45141D] flex flex-col space-y-2.5">
        {onOpenQRCodes && (
          <button
            onClick={onOpenQRCodes}
            title="Station Standee QR Codes"
            className={`flex items-center rounded-2xl transition-all cursor-pointer bg-[#330C14] hover:bg-[#4E1721] text-rose-200 hover:text-white border border-[#521A24] shadow-sm ${
              isCollapsed ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
            }`}
          >
            <QrCode className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="text-xs font-extrabold truncate">Station QR Hub</span>}
          </button>
        )}

        <button
          onClick={onQuickStart || onOpenQRCodes}
          title="Quick Start Action"
          className={`flex items-center rounded-2xl transition-all cursor-pointer border-2 border-dashed border-[#64212D] hover:border-[#9C414B] text-rose-300 hover:text-white hover:bg-white/5 ${
            isCollapsed ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2'
          }`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          {!isCollapsed && <span className="text-xs font-bold truncate">Quick Action</span>}
        </button>
      </div>
    </aside>
  );
};
