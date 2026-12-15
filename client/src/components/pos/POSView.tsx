import React, { useState, useEffect } from 'react';
import {
  Gamepad2,
  Coffee,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Tag,
  CreditCard,
  User,
  CheckCircle2,
  Search,
  Play,
  Pause,
  Square,
  Award,
  Sparkles,
  Clock,
  ChevronDown,
  UserPlus,
  X,
  RotateCcw,
  AlertCircle,
  HelpCircle,
  Check
} from 'lucide-react';
import { Service, Station, Product, ModifierOption, Customer, LoyaltyReward, LiveSession } from '../../types';
import { useCart } from '../../context/CartContext';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { ModifierModal } from './ModifierModal';

interface POSViewProps {
  services: Service[];
  stations: Station[];
  customers?: Customer[];
  onRefreshCustomers?: () => void;
  onOpenStartModal: (station: Station) => void;
  onOpenCheckout: () => void;
}

export const POSView: React.FC<POSViewProps> = ({
  services,
  stations,
  customers = [],
  onRefreshCustomers,
  onOpenStartModal,
  onOpenCheckout
}) => {
  const {
    items,
    customer,
    setCustomer,
    subtotal,
    discountTotal,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    grandTotal,
    removeItem,
    updateItemQty,
    clearCart,
    addItem,
    couponCode,
    setCouponCode,
    manualDiscount,
    setManualDiscount,
    activeBill,
    loadOpenBill,
    refreshOpenBills
  } = useCart();

  const {
    sessions,
    pauseSession,
    resumeSession,
    stopSession
  } = useLiveTimers();

  // Catalog state
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);

  // Entertainment service filter
  const [selectedServiceId, setSelectedServiceId] = useState<number | 'ALL'>('ALL');

  // Customer dropdown & modals
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Loyalty Rewards Modal
  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [loyaltyRewards, setLoyaltyRewards] = useState<LoyaltyReward[]>([]);
  const [loadingRewards, setLoadingRewards] = useState(false);

  // Discount / Coupon Modal
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [tempDiscountCode, setTempDiscountCode] = useState('');
  const [tempManualDiscount, setTempManualDiscount] = useState('');

  // Stopping session progress state
  const [stoppingSessionId, setStoppingSessionId] = useState<number | null>(null);

  useEffect(() => {
    fetch('/api/cafe/categories')
      .then(r => r.json())
      .then(d => { if (d.success) setCategories(d.categories); })
      .catch(console.error);

    fetch('/api/cafe/products')
      .then(r => r.json())
      .then(d => { if (d.success) setProducts(d.products); })
      .catch(console.error);
  }, []);

  // Fetch loyalty rewards when opening modal
  const handleOpenRewardModal = async () => {
    setIsRewardModalOpen(true);
    setLoadingRewards(true);
    try {
      const res = await fetch('/api/loyalty/rewards');
      const data = await res.json();
      if (data.success) {
        setLoyaltyRewards(data.rewards.filter((r: LoyaltyReward) => r.is_active === 1));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRewards(false);
    }
  };

  const handleApplyReward = (reward: LoyaltyReward) => {
    // Add discount line item
    addItem({
      item_type: 'DISCOUNT',
      reference_id: reward.points_required,
      name: `Loyalty Reward: ${reward.name} (-₹${reward.discount_value})`,
      unit_price: -Math.abs(reward.discount_value),
      quantity: 1,
      tax_rate: 0
    });
    setIsRewardModalOpen(false);
  };

  const handleProductClick = (prod: Product) => {
    const productPrice = prod.price ?? prod.base_price ?? 0;
    if (prod.modifierGroups && prod.modifierGroups.length > 0) {
      setModifierProduct(prod);
    } else {
      addItem({
        reference_id: prod.id,
        item_type: 'CAFE',
        name: prod.name,
        unit_price: productPrice,
        quantity: 1,
        tax_rate: prod.gst_rate || 5.0
      });
    }
  };

  const handleApplyModifiers = (selectedMods: ModifierOption[], notes: string) => {
    if (!modifierProduct) return;
    const basePrice = modifierProduct.price ?? modifierProduct.base_price ?? 0;
    const modTotal = selectedMods.reduce((acc, m) => acc + m.price, 0);
    addItem({
      reference_id: modifierProduct.id,
      item_type: 'CAFE',
      name: modifierProduct.name,
      unit_price: basePrice + modTotal,
      quantity: 1,
      tax_rate: modifierProduct.gst_rate || 5.0,
      modifiers: selectedMods.map(m => ({
        name: m.name,
        price: m.price
      }))
    });
    setModifierProduct(null);
  };

  // Quick Add Customer
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    setSavingCustomer(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCustName.trim(),
          phone: newCustPhone.trim() || undefined,
          email: newCustEmail.trim() || undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        if (onRefreshCustomers) onRefreshCustomers();
        setCustomer({
          id: data.customerId,
          name: newCustName.trim(),
          phone: newCustPhone.trim(),
          email: newCustEmail.trim(),
          total_visits: 0,
          lifetime_spend: 0,
          points_balance: 0,
          free_hours_remaining: 0
        });
        setIsAddCustomerOpen(false);
        setIsCustomerDropdownOpen(false);
        setNewCustName('');
        setNewCustPhone('');
        setNewCustEmail('');
      } else {
        alert(data.error || 'Failed to create customer');
      }
    } catch (err) {
      console.error(err);
      alert('Error creating customer');
    } finally {
      setSavingCustomer(false);
    }
  };

  // Inline Stop Session on Bill
  const handleStopSessionOnBill = async (session: LiveSession) => {
    if (!confirm(`Stop live session for ${session.station_code} (${session.service_name}) and calculate final amount into the bill?`)) return;
    setStoppingSessionId(session.id);
    try {
      const res = await stopSession(session.id);
      if (res && res.success) {
        if (res.billId) {
          await loadOpenBill(res.billId);
          await refreshOpenBills();
        } else if (res.summary) {
          const summary = res.summary;
          const totalCharge = summary.netPayable ?? summary.baseCharge ?? 0;
          addItem({
            item_type: 'ENTERTAINMENT',
            reference_id: summary.serviceId,
            name: `${summary.serviceName} (${summary.stationName || session.station_code}) - ${summary.totalDurationMins}m`,
            quantity: 1,
            unit_price: totalCharge,
            tax_rate: summary.gstRate || 18.0,
            session_duration_mins: summary.totalDurationMins
          });
        }
      }
    } catch (err) {
      console.error(err);
      alert('Failed to stop session');
    } finally {
      setStoppingSessionId(null);
    }
  };

  // Filter stations based on service pill
  const filteredStations = stations.filter(st => {
    if (selectedServiceId === 'ALL') return true;
    return st.service_id === selectedServiceId;
  });

  // Filter products
  const filteredProducts = products.filter(p => {
    const matchesCat = activeCategory === 'ALL' || p.category_id === activeCategory;
    const matchesSearch = !searchQuery.trim() || p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  // Filter customers for dropdown
  const filteredCustomers = customers.filter(c => {
    if (!customerSearch.trim()) return true;
    const term = customerSearch.toLowerCase();
    return c.name.toLowerCase().includes(term) || (c.phone && c.phone.includes(term));
  });

  // Format seconds to mm:ss or hh:mm:ss
  const formatTimer = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Active sessions relevant to register
  const activeSessions = sessions.filter(s => s.status === 'RUNNING' || s.status === 'PAUSED');

  return (
    <div className="space-y-4 select-none pb-12">

      {/* QUICK ACTION BAR */}
      <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-xs flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider pl-1">
            Quick Actions:
          </span>
          <button
            onClick={clearCart}
            className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-gray-500" />
            <span>New Bill</span>
          </button>
          <button
            onClick={() => {
              const firstAvail = stations.find(s => s.status === 'AVAILABLE');
              if (firstAvail) onOpenStartModal(firstAvail);
            }}
            className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#D9232E] text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Start Session</span>
          </button>
          <button
            onClick={() => setIsAddCustomerOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-gray-500" />
            <span>Add Customer</span>
          </button>
          <button
            onClick={handleOpenRewardModal}
            className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-amber-600" />
            <span>Redeem Points</span>
          </button>
          <button
            onClick={() => setIsDiscountModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5 text-gray-500" />
            <span>Apply Discount</span>
          </button>
        </div>

        <div className="flex items-center space-x-2 text-xs text-gray-500">
          <span className="flex items-center space-x-1 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            <span>Live Register Active</span>
          </span>
        </div>
      </div>

      {/* MAIN SPLIT LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* LEFT COLUMN: ENTERTAINMENT SERVICES & STATIONS + CAFE CATALOG (7 or 8 Cols) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">

          {/* SECTION 1: ENTERTAINMENT SERVICES & STATIONS LAUNCHER */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-red-50 text-[#D9232E] flex items-center justify-center">
                  <Gamepad2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900">
                    ENTERTAINMENT SERVICES &amp; STATIONS
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Select service or click available station to launch timer
                  </p>
                </div>
              </div>

              {/* Free station counter pill */}
              <div className="text-[11px] font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-md">
                {stations.filter(s => s.status === 'AVAILABLE').length} of {stations.length} Available
              </div>
            </div>

            {/* Service selector tabs */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedServiceId('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center space-x-1.5 cursor-pointer ${
                  selectedServiceId === 'ALL'
                    ? 'bg-[#D9232E] text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>All Services</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">
                  {stations.length}
                </span>
              </button>
              {services.map(svc => {
                const svcStations = stations.filter(st => st.service_id === svc.id);
                const isSelected = selectedServiceId === svc.id;
                return (
                  <button
                    key={svc.id}
                    onClick={() => setSelectedServiceId(svc.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center space-x-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#D9232E] text-white shadow-xs'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    <span>{svc.short_name || svc.name}</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">
                      {svcStations.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Stations Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filteredStations.map(station => {
                const svc = services.find(s => s.id === station.service_id);
                const activeSession = sessions.find(s => s.station_id === station.id && (s.status === 'RUNNING' || s.status === 'PAUSED'));
                const isAvailable = station.status === 'AVAILABLE' && !activeSession;
                const isInUse = station.status === 'IN_USE' || !!activeSession;

                return (
                  <div
                    key={station.id}
                    className={`p-3 rounded-xl border transition-all flex flex-col justify-between ${
                      isAvailable
                        ? 'bg-white border-gray-200 hover:border-[#D9232E] hover:shadow-xs'
                        : isInUse
                        ? 'bg-red-50/40 border-red-200'
                        : 'bg-gray-50 border-gray-200 opacity-60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-gray-900 truncate">
                          {station.station_code}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            isAvailable
                              ? 'bg-emerald-50 text-emerald-700'
                              : isInUse
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-200 text-gray-700'
                          }`}
                        >
                          {isAvailable ? 'AVAILABLE' : isInUse ? 'IN USE' : station.status}
                        </span>
                      </div>

                      <div className="text-[11px] text-gray-600 font-medium truncate">
                        {svc ? svc.short_name : 'Gaming'}
                      </div>
                      {station.location_area && (
                        <div className="text-[10px] text-gray-400 truncate mt-0.5">
                          {station.location_area}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-gray-700">
                        ₹{svc?.base_price ?? 0}/hr
                      </span>

                      {isAvailable ? (
                        <button
                          onClick={() => onOpenStartModal(station)}
                          className="px-2.5 py-1 rounded-md bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors shadow-2xs"
                        >
                          <Play className="w-3 h-3" />
                          <span>Start</span>
                        </button>
                      ) : isInUse && activeSession ? (
                        <div className="text-right">
                          <span className="text-[10px] font-mono font-bold text-red-600 block">
                            {formatTimer(activeSession.liveElapsedSeconds)}
                          </span>
                          <span className="text-[10px] text-gray-500 font-semibold">
                            ₹{activeSession.currentRunningAmount.toFixed(2)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-gray-400 font-semibold italic">
                          Unavailable
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 2: CAFE MENU & SNACKS CATALOG */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-red-50 text-[#D9232E] flex items-center justify-center">
                  <Coffee className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900">
                    CAFÉ MENU &amp; SNACKS
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    1-click add refreshments to the live bill
                  </p>
                </div>
              </div>

              {/* Product search input */}
              <div className="relative w-48">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search food & drinks..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                />
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => setActiveCategory('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  activeCategory === 'ALL'
                    ? 'bg-[#D9232E] text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                All Items
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    activeCategory === cat.id
                      ? 'bg-[#D9232E] text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Products Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[460px] overflow-y-auto pr-1">
              {filteredProducts.map(prod => {
                const prodPrice = prod.price ?? prod.base_price ?? 0;
                return (
                  <div
                    key={prod.id}
                    onClick={() => handleProductClick(prod)}
                    className="p-3 bg-white border border-gray-200 rounded-xl hover:border-[#D9232E] hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-xs font-bold text-gray-900 line-clamp-2 leading-tight">
                        {prod.name}
                      </span>
                      <span className="text-[10px] text-gray-500 font-medium block mt-0.5">
                        {prod.category_name}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-sm font-bold text-gray-900">
                        ₹{prodPrice.toFixed(2)}
                      </span>
                      <span className="w-6 h-6 rounded-md bg-[#FDECEC] text-[#D9232E] hover:bg-[#D9232E] hover:text-white transition-colors flex items-center justify-center font-bold text-xs">
                        +
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: STICKY CURRENT BILL & TAKE PAYMENT (5 or 4 Cols) */}
        <div className="lg:col-span-5 xl:col-span-4">
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs sticky top-20 flex flex-col min-h-[640px] justify-between">

            {/* Top: Current Bill Header */}
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                <div className="flex items-center space-x-2">
                  <div className="w-7 h-7 rounded-lg bg-red-50 text-[#D9232E] flex items-center justify-center">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">CURRENT BILL</h3>
                    <span className="text-[10px] font-mono text-gray-500">
                      {activeBill ? activeBill.invoice_number : 'DRAFT'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={clearCart}
                  title="Clear / Reset Bill"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              {/* CUSTOMER SELECTOR AT TOP OF BILL */}
              <div className="relative my-3">
                <div
                  onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                  className="p-3 bg-gray-50 border border-gray-200 rounded-xl hover:border-gray-300 transition-all cursor-pointer flex items-center justify-between"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-600 font-bold text-xs shrink-0">
                      <User className="w-3.5 h-3.5 text-gray-500" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-gray-900 truncate">
                          {customer ? customer.name : 'Walk-in Guest'}
                        </span>
                        {customer?.membership_name && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FDECEC] text-[#D9232E] shrink-0">
                            {customer.membership_name}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-gray-500 flex items-center space-x-2 mt-0.5">
                        {customer?.phone && <span>{customer.phone}</span>}
                        {customer && customer.points_balance !== undefined && (
                          <span className="text-amber-700 font-semibold flex items-center space-x-0.5">
                            <Award className="w-2.5 h-2.5 text-amber-500" />
                            <span>{customer.points_balance} pts</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    {customer && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomer(null);
                        }}
                        className="p-1 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-200 cursor-pointer"
                        title="Deselect customer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <ChevronDown className="w-4 h-4 text-gray-400" />
                  </div>
                </div>

                {/* Selected Customer Benefit Summary Banner */}
                {customer && (
                  <div className="mt-2 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1 text-xs">
                    <div className="flex items-center justify-between text-emerald-900 font-bold">
                      <span className="flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Member Privileges Active</span>
                      </span>
                      {customer.free_hours_remaining !== undefined && customer.free_hours_remaining > 0 ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-200/80 text-emerald-800 text-[10px] font-extrabold">
                          Free time: {customer.free_hours_remaining}h available
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 font-semibold">
                          5% Café Benefit
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-emerald-800 flex items-center justify-between">
                      <span>⭐ Points: <strong>{customer.points_balance || 0}</strong></span>
                      {customer.points_balance && customer.points_balance >= 100 ? (
                        <button
                          onClick={handleOpenRewardModal}
                          className="underline font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                          Redeem Points →
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Dropdown Customer Picker Menu */}
                {isCustomerDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl z-30 p-3 space-y-2 animate-in fade-in">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                      <span className="text-xs font-bold text-gray-700">Select Customer</span>
                      <button
                        onClick={() => {
                          setIsCustomerDropdownOpen(false);
                          setIsAddCustomerOpen(true);
                        }}
                        className="text-xs font-bold text-[#D9232E] hover:underline flex items-center space-x-1 cursor-pointer"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>+ Add Customer</span>
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search by name or phone..."
                        value={customerSearch}
                        onChange={e => setCustomerSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-1">
                      <div
                        onClick={() => {
                          setCustomer(null);
                          setIsCustomerDropdownOpen(false);
                        }}
                        className="p-2 rounded-lg hover:bg-gray-100 cursor-pointer flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-gray-700">Walk-in Guest</span>
                        {!customer && <Check className="w-3.5 h-3.5 text-[#D9232E]" />}
                      </div>

                      {filteredCustomers.map(c => (
                        <div
                          key={c.id}
                          onClick={() => {
                            setCustomer(c);
                            setIsCustomerDropdownOpen(false);
                          }}
                          className="p-2 rounded-lg hover:bg-gray-50 cursor-pointer flex items-center justify-between text-xs border border-transparent hover:border-gray-200"
                        >
                          <div>
                            <span className="font-bold text-gray-900 block truncate">
                              {c.name}
                            </span>
                            <div className="text-[10px] text-gray-500 flex items-center space-x-2">
                              {c.phone && <span>{c.phone}</span>}
                              {c.membership_name && (
                                <span className="text-[#D9232E] font-bold">{c.membership_name}</span>
                              )}
                              <span>⭐ {c.points_balance || 0} pts</span>
                            </div>
                          </div>
                          {customer?.id === c.id && (
                            <Check className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* LIVE SESSION INTEGRATION ON THE BILL */}
              {activeSessions.length > 0 && (
                <div className="mb-3 p-3 rounded-xl bg-red-50/50 border border-red-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-900">
                    <span className="flex items-center space-x-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#D9232E]" />
                      <span>LIVE RUNNING SESSIONS</span>
                    </span>
                    <span className="text-[10px] font-semibold text-red-600 bg-red-100 px-1.5 py-0.2 rounded">
                      {activeSessions.length} Active
                    </span>
                  </div>

                  <div className="space-y-2">
                    {activeSessions.map(sess => (
                      <div
                        key={sess.id}
                        className="p-2.5 rounded-lg bg-white border border-red-100 shadow-2xs text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-bold text-gray-900">
                            {sess.station_code} <span className="font-normal text-gray-600">• {sess.service_name}</span>
                          </div>
                          <span className="font-mono text-xs font-black text-red-600">
                            {formatTimer(sess.liveElapsedSeconds)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-gray-500">
                          <span>Started: {sess.start_time?.substring(11, 16) || 'Just now'}</span>
                          <span className="font-bold text-gray-900">
                            ₹{sess.currentRunningAmount.toFixed(2)}
                          </span>
                        </div>

                        {/* Inline Pause & Stop buttons */}
                        <div className="flex items-center space-x-1.5 pt-1 border-t border-gray-100">
                          {sess.status === 'RUNNING' ? (
                            <button
                              onClick={() => pauseSession(sess.id)}
                              className="flex-1 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-[11px] flex items-center justify-center space-x-1 transition-colors cursor-pointer"
                            >
                              <Pause className="w-3 h-3" />
                              <span>Pause</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => resumeSession(sess.id)}
                              className="flex-1 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-[11px] flex items-center justify-center space-x-1 transition-colors cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Resume</span>
                            </button>
                          )}
                          <button
                            disabled={stoppingSessionId === sess.id}
                            onClick={() => handleStopSessionOnBill(sess)}
                            className="flex-1 py-1 rounded bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-[11px] flex items-center justify-center space-x-1 transition-colors cursor-pointer"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            <span>{stoppingSessionId === sess.id ? 'Stopping...' : 'Stop & Bill'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ITEMIZED BILL ITEMS LIST */}
              <div className="flex-1 overflow-y-auto max-h-[220px] space-y-1.5 pr-1 my-2">
                {items.length === 0 ? (
                  <div className="py-8 text-center text-gray-400">
                    <ShoppingBag className="w-8 h-8 stroke-1 mx-auto mb-1 text-gray-300" />
                    <span className="text-xs font-medium text-gray-500 block">Bill is empty</span>
                    <span className="text-[11px] text-gray-400">Add entertainment sessions or café products</span>
                  </div>
                ) : (
                  items.map((it, idx) => {
                    const isDiscountItem = it.item_type === 'DISCOUNT' || it.unit_price < 0;
                    return (
                      <div
                        key={idx}
                        className={`p-2 rounded-lg border flex items-center justify-between text-xs ${
                          isDiscountItem
                            ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                            : 'bg-gray-50 border-gray-200'
                        }`}
                      >
                        <div className="flex-1 min-w-0 pr-2">
                          <span className="font-bold text-gray-900 truncate block">
                            {it.name}
                          </span>
                          {!isDiscountItem && (
                            <span className="text-[10px] text-gray-500">
                              ₹{it.unit_price.toFixed(2)} × {it.quantity}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-2">
                          <span className={`font-bold ${isDiscountItem ? 'text-emerald-700' : 'text-gray-900'}`}>
                            {isDiscountItem ? `-₹${Math.abs(it.unit_price * it.quantity).toFixed(2)}` : `₹${(it.unit_price * it.quantity).toFixed(2)}`}
                          </span>

                          {!isDiscountItem && it.item_type === 'CAFE' && (
                            <div className="flex items-center space-x-1">
                              <button
                                onClick={() => updateItemQty(idx, it.quantity - 1)}
                                className="w-4 h-4 rounded bg-white border border-gray-300 flex items-center justify-center text-gray-600 hover:bg-gray-100 cursor-pointer"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <span className="w-3 text-center font-bold text-gray-800 text-[11px]">{it.quantity}</span>
                              <button
                                onClick={() => updateItemQty(idx, it.quantity + 1)}
                                className="w-4 h-4 rounded bg-white border border-gray-300 flex items-center justify-center text-gray-600 hover:bg-gray-100 cursor-pointer"
                              >
                                <Plus className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          )}

                          <button
                            onClick={() => removeItem(idx)}
                            className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                            title="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bottom: Totals & Take Payment */}
            <div className="border-t border-gray-200 pt-3 space-y-2 mt-2">
              <div className="space-y-1 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold text-gray-900">₹{subtotal.toFixed(2)}</span>
                </div>
                {discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Discount Total</span>
                    <span>-₹{discountTotal.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-500 text-[11px]">
                  <span>GST (CGST + SGST)</span>
                  <span>₹{(cgstAmount + sgstAmount).toFixed(2)}</span>
                </div>
              </div>

              <div className="border-t border-gray-100 pt-2 flex items-baseline justify-between">
                <span className="text-sm font-bold text-gray-900">GRAND TOTAL</span>
                <span className="text-2xl font-black text-gray-900 font-mono">
                  ₹{grandTotal.toFixed(2)}
                </span>
              </div>

              {/* Primary Action Button: Take Payment */}
              <button
                disabled={items.length === 0}
                onClick={onOpenCheckout}
                className={`w-full py-3.5 rounded-xl text-white font-bold text-sm transition-all shadow-xs flex items-center justify-center space-x-2 ${
                  items.length > 0
                    ? 'bg-[#D9232E] hover:bg-[#B91C26] cursor-pointer shadow-red-200 shadow-md'
                    : 'bg-gray-300 cursor-not-allowed'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Take Payment</span>
              </button>
            </div>

          </div>
        </div>

      </div>

      {/* MODAL 1: ADD CUSTOMER MODAL */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-5 h-5 text-[#D9232E]" />
                <h3 className="text-sm font-bold text-gray-900">Quick Add Customer</h3>
              </div>
              <button onClick={() => setIsAddCustomerOpen(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vikram Malhotra"
                  value={newCustName}
                  onChange={e => setNewCustName(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-semibold mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={newCustPhone}
                  onChange={e => setNewCustPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-semibold mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. vikram@example.com"
                  value={newCustEmail}
                  onChange={e => setNewCustEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddCustomerOpen(false)}
                  className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold cursor-pointer"
                >
                  {savingCustomer ? 'Saving...' : 'Save & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: LOYALTY REWARD VOUCHER PICKER */}
      {isRewardModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <Award className="w-5 h-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Redeem Loyalty Rewards</h3>
                  <span className="text-[11px] text-gray-500">
                    Customer: {customer ? customer.name : 'Walk-in Guest'} (⭐ {customer?.points_balance || 0} pts)
                  </span>
                </div>
              </div>
              <button onClick={() => setIsRewardModalOpen(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!customer ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                Please select a customer on the bill first to redeem their loyalty points.
              </div>
            ) : loadingRewards ? (
              <div className="py-8 text-center text-xs text-gray-500">Loading rewards...</div>
            ) : loyaltyRewards.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-500">
                No active reward vouchers configured in Settings → Loyalty.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {loyaltyRewards.map(rw => {
                  const custBal = customer?.points_balance || 0;
                  const canAfford = custBal >= rw.points_required;
                  return (
                    <div
                      key={rw.id}
                      className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-all ${
                        canAfford
                          ? 'bg-amber-50/40 border-amber-200 hover:border-amber-400'
                          : 'bg-gray-50 border-gray-200 opacity-60'
                      }`}
                    >
                      <div>
                        <span className="font-bold text-gray-900 block">{rw.name}</span>
                        <div className="text-[10px] text-gray-500 mt-0.5">
                          Cost: <strong>{rw.points_required} points</strong> • Discount: <strong>₹{rw.discount_value}</strong>
                        </div>
                      </div>

                      <button
                        disabled={!canAfford}
                        onClick={() => handleApplyReward(rw)}
                        className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center space-x-1 ${
                          canAfford
                            ? 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-2xs'
                            : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                        }`}
                      >
                        <span>Redeem</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setIsRewardModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 font-semibold text-xs hover:bg-gray-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: APPLY DISCOUNT / COUPON */}
      {isDiscountModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-sm shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <Tag className="w-5 h-5 text-[#D9232E]" />
                <h3 className="text-sm font-bold text-gray-900">Apply Discount</h3>
              </div>
              <button onClick={() => setIsDiscountModalOpen(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Coupon / Promo Code</label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    placeholder="e.g. VINEWOOD10"
                    value={tempDiscountCode}
                    onChange={e => setTempDiscountCode(e.target.value)}
                    className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                  />
                  <button
                    onClick={() => {
                      setCouponCode(tempDiscountCode.trim());
                      setIsDiscountModalOpen(false);
                    }}
                    className="px-3 py-2 rounded-lg bg-[#D9232E] text-white font-bold cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-gray-200"></div>
                <span className="flex-shrink mx-2 text-gray-400 text-[10px]">OR MANUAL DISCOUNT</span>
                <div className="flex-grow border-t border-gray-200"></div>
              </div>

              <div>
                <label className="block text-gray-700 font-semibold mb-1">Flat Discount Amount (₹)</label>
                <div className="flex space-x-2">
                  <input
                    type="number"
                    placeholder="e.g. 50"
                    value={tempManualDiscount}
                    onChange={e => setTempManualDiscount(e.target.value)}
                    className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#D9232E]"
                  />
                  <button
                    onClick={() => {
                      setManualDiscount(Number(tempManualDiscount) || 0);
                      setIsDiscountModalOpen(false);
                    }}
                    className="px-3 py-2 rounded-lg bg-gray-800 text-white font-bold cursor-pointer"
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modifier Modal */}
      {modifierProduct && (
        <ModifierModal
          product={modifierProduct}
          onClose={() => setModifierProduct(null)}
          onApply={handleApplyModifiers}
        />
      )}

    </div>
  );
};
