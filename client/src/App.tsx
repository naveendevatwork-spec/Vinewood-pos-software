import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LiveTimerProvider, useLiveTimers } from './context/LiveTimerContext';
import { CartProvider, useCart } from './context/CartContext';
import { KDSProvider } from './context/KDSContext';

// Navigation & Common
import { Sidebar } from './components/common/Sidebar';
import { Topbar } from './components/common/Topbar';
import { GlobalSearchModal } from './components/common/GlobalSearchModal';

// Clean Executive Home Dashboard
import { HomeDashboardView } from './components/dashboard/HomeDashboardView';

// Dedicated Operations Views
import { LiveSessionsView } from './components/pos/LiveSessionsView';
import { CafePOSView } from './components/pos/CafePOSView';
import { MerchandisePOSView } from './components/pos/MerchandisePOSView';
import { BillsView } from './components/pos/BillsView';
import { CustomersView } from './components/pos/CustomersView';
import { MembersView } from './components/members/MembersView';
import { ReservationsView } from './components/pos/ReservationsView';
import { PricingSandboxModal } from './components/pos/PricingSandboxModal';
import { ReceiptModal } from './components/pos/ReceiptModal';
import { CheckoutModal } from './components/pos/CheckoutModal';
import { StartSessionModal } from './components/pos/StartSessionModal';
import { SessionDetailModal } from './components/pos/SessionDetailModal';
import { KitchenDisplay } from './components/kds/KitchenDisplay';

// Tournaments & Expenses
import { TournamentsView } from './components/tournaments/TournamentsView';
import { ExpensesView } from './components/expenses/ExpensesView';

// Public Customer QR Views
import { CustomerLiveStationView } from './components/public/CustomerLiveStationView';
import { CustomerBookingView } from './components/public/CustomerBookingView';
import { StationQRCodesModal } from './components/admin/StationQRCodesModal';

// Admin & Configuration Components
import { AdminDashboard } from './components/admin/AdminDashboard';
import { EntertainmentConfig } from './components/admin/EntertainmentConfig';
import { StationsConfig } from './components/admin/StationsConfig';
import { HappyHoursConfig } from './components/admin/HappyHoursConfig';
import { CafeProductsConfig } from './components/admin/CafeProductsConfig';
import { AccessoriesManagement } from './components/admin/AccessoriesManagement';
import { MerchandiseManagement } from './components/admin/MerchandiseManagement';
import { BusinessDayView } from './components/admin/BusinessDayView';
import { InventoryManagement } from './components/admin/InventoryManagement';
import { MembershipConfig } from './components/admin/MembershipConfig';
import { LoyaltyConfig } from './components/admin/LoyaltyConfig';
import { TaxGSTConfig } from './components/admin/TaxGSTConfig';
import { ShopConfig } from './components/admin/ShopConfig';
import { ReceiptConfig } from './components/admin/ReceiptConfig';
import { UserManagement } from './components/admin/UserManagement';
import { AuditLogViewer } from './components/admin/AuditLogViewer';
import { ReportsView } from './components/admin/ReportsView';
import { DayClosingModal } from './components/admin/DayClosingModal';
import { SettingsHub } from './components/admin/SettingsHub';
import { SystemSettingsConfig } from './components/admin/SystemSettingsConfig';
import { BillingConfig } from './components/admin/BillingConfig';
import { FirebaseConfigView } from './components/admin/FirebaseConfigView';

import { Service, Station, LiveSession, Customer, Bill } from './types';
import {
  Gamepad2, Sparkles, Coffee, Package, Users, Award,
  DollarSign, Printer, Shield, History, TrendingUp, Settings, Monitor, Trophy, WalletCards, Receipt, Cpu, Cloud, Store
} from 'lucide-react';

const MainApp: React.FC = () => {
  const { user } = useAuth();
  const { sessions } = useLiveTimers();
  const {
    isCheckoutOpen,
    setIsCheckoutOpen,
    isReceiptOpen,
    setIsReceiptOpen,
    completedBill,
    setCustomer,
    loadOpenBill
  } = useCart();

  // Navigation state: Default to clean executive HOME
  const [currentTab, setCurrentTab] = useState<string>('HOME');
  const [adminSection, setAdminSection] = useState<string>('ADMIN_DASHBOARD');

  // Standalone Customer Screen State (via QR or Preview)
  const [publicMode, setPublicMode] = useState<null | { type: 'LIVE'; code: string } | { type: 'BOOKING' }>(null);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);

  // Venue records
  const [services, setServices] = useState<Service[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Modals state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [isDayClosingOpen, setIsDayClosingOpen] = useState(false);

  // Session specific modals
  const [selectedStation, setSelectedStation] = useState<Station | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);

  const [detailSession, setDetailSession] = useState<LiveSession | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);

  const fetchVenueData = async () => {
    try {
      const [svcRes, custRes] = await Promise.all([
        fetch('/api/services').then(r => r.json()),
        fetch('/api/customers').then(r => r.json())
      ]);
      if (svcRes.success) {
        setServices(svcRes.services);
        setStations(svcRes.allStations || []);
      }
      if (custRes.success) {
        setCustomers(custRes.customers);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchVenueData();

    // Check URL hash ONLY for explicit customer QR scans (e.g. #/live/F1-01 or #/booking)
    const handleHash = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#/live/')) {
        const code = hash.replace('#/live/', '');
        setPublicMode({ type: 'LIVE', code });
      } else if (hash === '#/booking') {
        setPublicMode({ type: 'BOOKING' });
      } else if (hash.startsWith('#/tab/')) {
        const tabWithQuery = hash.replace('#/tab/', '');
        const tab = tabWithQuery.split('?')[0];
        if (tab.startsWith('ADMIN_')) {
          setCurrentTab('SETTINGS');
          setAdminSection(tab);
        } else {
          setCurrentTab(tab);
        }
      } else {
        // Normal root entry (http://localhost:3000/) or reload ALWAYS lands on HOME
        setCurrentTab('HOME');
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const handleOpenStartModal = (station: Station) => {
    const svc = services.find(s => s.id === station.service_id) || null;
    setSelectedStation(station);
    setSelectedService(svc);
    setIsStartModalOpen(true);
  };

  const handleSelectCustomer = (cust: Customer) => {
    setCustomer(cust);
    setCurrentTab('LIVE_SESSIONS');
  };

  const handleSelectBillFromSearch = async (billId: number) => {
    await loadOpenBill(billId);
    setCurrentTab('LIVE_SESSIONS');
  };

  const handleNavigateFromSearch = (tabOrSection: string) => {
    if (tabOrSection.startsWith('ADMIN_')) {
      setCurrentTab('ADMIN');
      setAdminSection(tabOrSection);
    } else {
      setCurrentTab(tabOrSection);
    }
  };

  // ==================== STANDALONE CUSTOMER VIEWS (VIA QR CODE) ====================
  if (publicMode) {
    if (publicMode.type === 'LIVE') {
      return (
        <CustomerLiveStationView
          stationCode={publicMode.code}
          onBackToStaff={() => {
            window.location.hash = '';
            setPublicMode(null);
          }}
        />
      );
    }
    if (publicMode.type === 'BOOKING') {
      return (
        <CustomerBookingView
          onBackToStaff={() => {
            window.location.hash = '';
            setPublicMode(null);
          }}
        />
      );
    }
  }

  // ==================== PRIMARY FULLSCREEN STAFF & ADMIN APPLICATION ====================
  return (
    <div className="w-screen h-screen bg-gradient-to-br from-[#28080F] via-[#20050A] to-[#170306] flex flex-col overflow-hidden font-sans antialiased text-[#FFF5F5] selection:bg-[#9C414B] selection:text-white">
      
      {/* Sleek Floating Top Header Bar */}
      <Topbar
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSandbox={() => setIsSandboxOpen(true)}
        onOpenDayClosing={() => setIsDayClosingOpen(true)}
        currentTabName={currentTab}
      />

      {/* Main Fullscreen Workspace: Collapsible Sidebar + Content Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        
        {/* Collapsible Grouped Navigation Sidebar */}
        <Sidebar
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          onOpenQRCodes={() => setIsQRModalOpen(true)}
          onQuickStart={() => {
            const firstAvail = stations.find(s => s.status === 'AVAILABLE');
            if (firstAvail) handleOpenStartModal(firstAvail);
          }}
        />

        {/* Main Content Scrollable Canvas with Floating Components */}
        <main className="flex-1 p-4 md:p-6 lg:p-7 overflow-y-auto custom-scroll bg-gradient-to-b from-[#26070D] to-[#1E0408]">
          
          {/* TAB 1: EXECUTIVE HOME DASHBOARD (Clean Overview, No Station Grid) */}
          {(currentTab === 'HOME' || currentTab === 'DASHBOARD') && (
            <HomeDashboardView
              onNavigateTab={(tab) => setCurrentTab(tab)}
              stations={stations}
              services={services}
            />
          )}

          {/* TAB 2: OPERATIONS → LIVE SESSIONS (Live Stations + Persistent Current Bill Panel) */}
          {(currentTab === 'LIVE_SESSIONS' || currentTab === 'SESSIONS' || currentTab === 'OPERATIONS' || currentTab === 'POS') && (
            <LiveSessionsView
              stations={stations}
              services={services}
              onOpenLiveStationView={(code) => setPublicMode({ type: 'LIVE', code })}
              onNavigateTab={(tab) => setCurrentTab(tab)}
            />
          )}

          {/* TAB 3: POS → DEDICATED CAFE POS */}
          {(currentTab === 'CAFE_POS' || currentTab === 'CAFE') && (
            <CafePOSView onNavigateTab={(tab) => setCurrentTab(tab)} />
          )}

          {/* TAB: POS → DEDICATED MERCHANDISE POS */}
          {currentTab === 'MERCHANDISE_POS' && (
            <MerchandisePOSView />
          )}

          {/* TAB: KDS → KITCHEN DISPLAY SYSTEM */}
          {currentTab === 'KDS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <KitchenDisplay />
            </div>
          )}

          {/* TAB 4: OPERATIONS → BILLS & INVOICES */}
          {currentTab === 'BILLS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <BillsView
                onSelectReceipt={(bill) => {
                  setReceiptBill(bill);
                  setIsReceiptOpen(true);
                }}
              />
            </div>
          )}

          {/* TAB: OPERATIONS → BUSINESS DAY */}
          {currentTab === 'BUSINESS_DAY' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <BusinessDayView />
            </div>
          )}

          {/* TAB 5: OPERATIONS → RESERVATIONS & BOOKINGS */}
          {currentTab === 'RESERVATIONS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <ReservationsView
                services={services}
                stations={stations}
              />
            </div>
          )}

          {/* TAB 6: MANAGEMENT → STATIONS CONFIG */}
          {currentTab === 'STATIONS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <StationsConfig services={services} onRefresh={fetchVenueData} />
            </div>
          )}

          {/* TAB 7: MANAGEMENT → SERVICES CONFIG */}
          {currentTab === 'SERVICES' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <EntertainmentConfig services={services} onRefresh={fetchVenueData} />
            </div>
          )}

          {/* TAB: MANAGEMENT → ACCESSORIES */}
          {currentTab === 'ACCESSORIES' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <AccessoriesManagement services={services} onRefresh={fetchVenueData} />
            </div>
          )}

          {/* TAB 8: MANAGEMENT → CAFE MENU */}
          {(currentTab === 'CAFE_MENU' || currentTab === 'ADMIN_CAFE') && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <CafeProductsConfig />
            </div>
          )}

          {/* TAB: MANAGEMENT → MERCHANDISE */}
          {currentTab === 'MERCHANDISE' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <MerchandiseManagement />
            </div>
          )}

          {/* TAB: MANAGEMENT → CUSTOMERS */}
          {currentTab === 'CUSTOMERS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <CustomersView
                onSelectCustomer={() => {}}
                onRefreshVenue={fetchVenueData}
              />
            </div>
          )}

          {/* TAB 9: MEMBERSHIP → MEMBERS */}
          {currentTab === 'MEMBERS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <MembersView />
            </div>
          )}

          {/* TAB 10: MEMBERSHIP → MEMBERSHIP TIERS */}
          {(currentTab === 'MEMBERSHIPS' || currentTab === 'MEMBERSHIP' || currentTab === 'MEMBERSHIP_CONFIG') && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <MembershipConfig services={services} />
            </div>
          )}

          {/* TAB 11: MEMBERSHIP → LOYALTY RULES */}
          {currentTab === 'LOYALTY' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <LoyaltyConfig customers={customers} onRefresh={fetchVenueData} />
            </div>
          )}

          {/* TAB 12: TOURNAMENTS (CREATE, MANAGE, OPERATIONS) */}
          {(currentTab === 'TOURNAMENTS' || currentTab === 'TOURNAMENT_CREATE' || currentTab === 'TOURNAMENT_MANAGE' || currentTab === 'TOURNAMENT_OPERATIONS') && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <TournamentsView
                initialTab={
                  currentTab === 'TOURNAMENT_CREATE'
                    ? 'CREATE'
                    : currentTab === 'TOURNAMENT_OPERATIONS'
                    ? 'OPERATIONS'
                    : 'MANAGE'
                }
                onNavigateTab={(tab) => setCurrentTab(tab)}
              />
            </div>
          )}

          {/* TAB 13: MANAGEMENT → STAFF & ROLES */}
          {currentTab === 'ADMIN_USERS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <UserManagement />
            </div>
          )}

          {/* TAB 14: ANALYTICS → REPORTS */}
          {currentTab === 'REPORTS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <ReportsView />
            </div>
          )}

          {/* TAB 15: ANALYTICS → EXPENSES & PROFIT */}
          {currentTab === 'EXPENSES' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <ExpensesView />
            </div>
          )}

          {/* TAB 16: SETTINGS → SHOP */}
          {currentTab === 'ADMIN_RECEIPT' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <ShopConfig />
            </div>
          )}

          {/* TAB 17: SETTINGS → BILLING */}
          {currentTab === 'ADMIN_BILLING' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <ReceiptConfig />
            </div>
          )}

          {/* TAB 16: SETTINGS → TAX & GST */}
          {currentTab === 'ADMIN_GST' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <TaxGSTConfig />
            </div>
          )}

          {/* TAB 17: SETTINGS → HAPPY HOURS */}
          {currentTab === 'ADMIN_HAPPY_HOURS' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <HappyHoursConfig />
            </div>
          )}

          {/* TAB 18: SETTINGS → AUDIT TRAIL */}
          {currentTab === 'ADMIN_AUDIT' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <AuditLogViewer />
            </div>
          )}

          {/* TAB: SETTINGS → SYSTEM SETTINGS & DIAGNOSTICS */}
          {(currentTab === 'ADMIN_SETTINGS' || currentTab === 'SYSTEM_SETTINGS' || currentTab === 'SYSTEM') && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <SystemSettingsConfig onNavigateSection={(sec) => {
                setCurrentTab('SETTINGS');
                setAdminSection(sec);
              }} />
            </div>
          )}

          {/* TAB: SETTINGS → FIREBASE CLOUD & PROJECT SWITCHING */}
          {currentTab === 'ADMIN_FIREBASE' && (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
              <FirebaseConfigView />
            </div>
          )}

          {/* TAB 19: SETTINGS & ADMIN HUB */}
          {(currentTab === 'ADMIN' || currentTab === 'SETTINGS') && (
            <div className="space-y-6">
              {/* Admin Sub-navigation pills (Cafe POS Master Style) */}
              <div className="flex items-center space-x-2 overflow-x-auto pb-3 custom-scroll">
                {[
                  { id: 'ADMIN_DASHBOARD', label: 'Overview', icon: TrendingUp },
                  { id: 'ADMIN_SERVICES', label: 'Rate My Services', icon: Gamepad2 },
                  { id: 'ADMIN_STATIONS', label: 'Stations & QR', icon: Monitor },
                  { id: 'ADMIN_HAPPY_HOURS', label: 'Happy Hours', icon: Sparkles },
                  { id: 'ADMIN_CAFE', label: 'Cafe Products', icon: Coffee },
                  { id: 'ADMIN_INVENTORY', label: 'Inventory', icon: Package },
                  { id: 'ADMIN_MEMBERSHIP', label: 'Memberships', icon: Users },
                  { id: 'ADMIN_LOYALTY', label: 'Loyalty Rules', icon: Award },
                  { id: 'ADMIN_GST', label: 'GST & Tax Settings', icon: DollarSign },
                  { id: 'ADMIN_RECEIPT', label: 'Shop Details', icon: Store },
                  { id: 'ADMIN_BILLING', label: 'Billing & Receipt Design', icon: Receipt },
                  { id: 'ADMIN_USERS', label: 'Staff & Roles', icon: Shield },
                  { id: 'ADMIN_AUDIT', label: 'Audit Trail', icon: History },
                  { id: 'ADMIN_REPORTS', label: 'Reports Hub', icon: TrendingUp },
                  { id: 'ADMIN_SETTINGS', label: 'System Settings', icon: Cpu },
                  { id: 'ADMIN_FIREBASE', label: 'Firebase Cloud', icon: Cloud }
                ].map(sec => {
                  const Icon = sec.icon;
                  const isSelected = adminSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      onClick={() => setAdminSection(sec.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap flex items-center space-x-1.5 transition-all cursor-pointer shadow-sm ${
                        isSelected
                          ? 'bg-[#84353F] text-white shadow-maroon border border-[#9C414B]'
                          : 'bg-[#EDE8E8] hover:bg-white text-[#380B12] border border-black/5'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{sec.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-6 shadow-2xl border border-white/60">
                {adminSection === 'ADMIN_DASHBOARD' && (
                  <AdminDashboard
                    onNavigateSection={(sec) => {
                      if (sec === 'POS' || sec === 'SESSIONS' || sec === 'CAFE' || sec === 'BILLS' || sec === 'RESERVATIONS' || sec === 'TOURNAMENTS' || sec === 'EXPENSES' || sec === 'MEMBERSHIPS') {
                        setCurrentTab(sec);
                      } else {
                        setAdminSection(sec);
                      }
                    }}
                    onOpenDayClosing={() => setIsDayClosingOpen(true)}
                    onOpenQRCodes={() => setIsQRModalOpen(true)}
                  />
                )}
                {adminSection === 'ADMIN_SERVICES' && <EntertainmentConfig services={services} onRefresh={fetchVenueData} />}
                {adminSection === 'ADMIN_STATIONS' && <StationsConfig services={services} onRefresh={fetchVenueData} />}
                {adminSection === 'ADMIN_HAPPY_HOURS' && <HappyHoursConfig />}
                {adminSection === 'ADMIN_CAFE' && <CafeProductsConfig />}
                {adminSection === 'ADMIN_INVENTORY' && <InventoryManagement />}
                {adminSection === 'ADMIN_MEMBERSHIP' && <MembershipConfig services={services} />}
                {adminSection === 'ADMIN_LOYALTY' && <LoyaltyConfig customers={customers} onRefresh={fetchVenueData} />}
                {adminSection === 'ADMIN_GST' && <TaxGSTConfig />}
                {adminSection === 'ADMIN_RECEIPT' && <ShopConfig />}
                {adminSection === 'ADMIN_BILLING' && <ReceiptConfig />}
                {adminSection === 'ADMIN_USERS' && <UserManagement />}
                {adminSection === 'ADMIN_AUDIT' && <AuditLogViewer />}
                {adminSection === 'ADMIN_REPORTS' && <ReportsView />}
                {adminSection === 'ADMIN_SETTINGS' && <SystemSettingsConfig onNavigateSection={(sec) => setAdminSection(sec)} />}
                {adminSection === 'ADMIN_FIREBASE' && <FirebaseConfigView />}
              </div>
            </div>
          )}

        </main>
      </div>

      {/* ==================== GLOBAL APP MODALS ==================== */}

      {/* Global Omnisearch Modal */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectCustomer={handleSelectCustomer}
        onSelectBill={handleSelectBillFromSearch}
        onNavigate={handleNavigateFromSearch}
      />

      {/* Pricing Sandbox Simulator */}
      <PricingSandboxModal
        isOpen={isSandboxOpen}
        onClose={() => setIsSandboxOpen(false)}
        services={services}
        customers={customers}
      />

      {/* Day End Register Closing Modal */}
      <DayClosingModal
        isOpen={isDayClosingOpen}
        onClose={() => setIsDayClosingOpen(false)}
      />

      {/* Printable Station QR Codes & Booking Standee Generator */}
      <StationQRCodesModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
        stations={stations}
        onOpenLiveStationView={(code) => setPublicMode({ type: 'LIVE', code })}
        onOpenCustomerBookingView={() => setPublicMode({ type: 'BOOKING' })}
      />

      {/* Start Session Modal */}
      {selectedStation && (
        <StartSessionModal
          isOpen={isStartModalOpen}
          onClose={() => setIsStartModalOpen(false)}
          station={selectedStation}
          service={selectedService}
        />
      )}

      {/* Session Detail Modal */}
      {detailSession && (
        <SessionDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          session={detailSession}
          stations={stations}
        />
      )}

      {/* Receipt / Invoice Print Modal */}
      {receiptBill && (
        <ReceiptModal
          isOpen={isReceiptOpen}
          onClose={() => {
            setIsReceiptOpen(false);
            setReceiptBill(null);
          }}
          bill={receiptBill}
        />
      )}

    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <LiveTimerProvider>
        <CartProvider>
          <KDSProvider>
            <MainApp />
          </KDSProvider>
        </CartProvider>
      </LiveTimerProvider>
    </AuthProvider>
  );
};

export default App;
