import React, { useState, useEffect } from 'react';
import {
  X,
  Phone,
  Calendar,
  Award,
  Clock,
  Coffee,
  Receipt,
  Sparkles,
  Gamepad2,
  AlertCircle,
  TrendingUp,
  RefreshCw,
  Tag,
  CheckCircle2,
  CalendarDays,
  ShoppingBag,
  Eye,
  CreditCard,
  ChevronRight,
  Filter,
  Wallet,
  Percent,
  ShieldCheck,
  DollarSign,
  Info
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { ReceiptModal } from '../pos/ReceiptModal';
import { Bill } from '../../types';

interface MemberProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberId: number | null;
  onRefresh: () => void;
}

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  isOpen,
  onClose,
  memberId,
  onRefresh
}) => {
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'TRANSACTIONS' | 'ENTERTAINMENT' | 'CAFE' | 'MERCHANDISE' | 'MEMBERSHIP'>('TRANSACTIONS');
  const [transactionFilter, setTransactionFilter] = useState<'ALL' | 'ENTERTAINMENT' | 'CAFE' | 'MERCHANDISE' | 'MEMBERSHIP'>('ALL');

  // Receipt Preview Modal
  const [selectedBillForReceipt, setSelectedBillForReceipt] = useState<Bill | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);

  // Sub-modal states
  const [showExtendModal, setShowExtendModal] = useState<boolean>(false);
  const [extendDays, setExtendDays] = useState<number>(30);
  const [extendReason, setExtendReason] = useState<string>('');
  const [extendStaff, setExtendStaff] = useState<string>('Manager');
  const [isExtending, setIsExtending] = useState<boolean>(false);

  const [showChangeTierModal, setShowChangeTierModal] = useState<boolean>(false);
  const [availablePlans, setAvailablePlans] = useState<any[]>([]);
  const [selectedNewPlanId, setSelectedNewPlanId] = useState<number | null>(null);
  const [changeTierReason, setChangeTierReason] = useState<string>('');
  const [changeTierStaff, setChangeTierStaff] = useState<string>('Manager');
  const [isChangingTier, setIsChangingTier] = useState<boolean>(false);

  const [actionError, setActionError] = useState<string | null>(null);

  const fetchProfile = async () => {
    if (!memberId) return;
    setLoading(true);
    setActionError(null);
    try {
      const [resCust, resSpend, resPlans] = await Promise.all([
        apiFetch(`/api/customers/${memberId}`).then(r => r.json()),
        apiFetch(`/api/customers/${memberId}/spending`).then(r => r.json()).catch(() => null),
        apiFetch('/api/memberships').then(r => r.json()).catch(() => ({ memberships: [] }))
      ]);

      if (resCust && resCust.success) {
        setCustomer({
          ...resCust.customer,
          spendingBreakdown: (resSpend && resSpend.success ? resSpend.spending : null) || resCust.customer.spendingBreakdown
        });
        if (resPlans?.memberships) {
          setAvailablePlans(resPlans.memberships.filter((m: any) => !m.is_archived));
        }
      } else {
        setActionError(resCust.error || 'Failed to load member profile.');
      }
    } catch (err: any) {
      setActionError(err.message || 'Error fetching member profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && memberId) {
      fetchProfile();
      setActiveTab('TRANSACTIONS');
      setTransactionFilter('ALL');
    } else {
      setCustomer(null);
    }
  }, [isOpen, memberId]);

  if (!isOpen) return null;

  // Status calculation
  const getStatusBadge = (c: any) => {
    if (c.is_archived) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-200 text-stone-700">
          <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
          ARCHIVED
        </span>
      );
    }
    const expiry = c.membership_expiry || c.expiry_date;
    if (!expiry) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-600 border border-stone-200">
          <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
          NO ACTIVE PLAN
        </span>
      );
    }
    const expiryDate = new Date(expiry);
    const today = new Date();
    const diffDays = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-[#84353F] border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-[#84353F]" />
          EXPIRED
        </span>
      );
    }
    if (diffDays <= 7) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          EXPIRING ({diffDays}d)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        ACTIVE ({diffDays}d left)
      </span>
    );
  };

  const handleExtendValidity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setIsExtending(true);
    setActionError(null);
    try {
      const res = await apiFetch('/api/memberships/extend-validity', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          customerMembershipId: customer.active_membership_id,
          daysToAdd: extendDays,
          reason: extendReason,
          staffName: extendStaff
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to extend validity.');

      setShowExtendModal(false);
      await fetchProfile();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsExtending(false);
    }
  };

  const handleChangeTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !selectedNewPlanId) return;
    setIsChangingTier(true);
    setActionError(null);
    try {
      const res = await apiFetch('/api/memberships/change-tier', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          newPlanId: selectedNewPlanId,
          reason: changeTierReason,
          staffName: changeTierStaff
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to change tier.');

      setShowChangeTierModal(false);
      await fetchProfile();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsChangingTier(false);
    }
  };

  const handleViewInvoice = (billId: number | string | null, invoiceNumber?: string) => {
    if (!billId) return;
    setSelectedBillForReceipt({
      id: Number(billId),
      invoice_number: invoiceNumber || `BILL-#${billId}`
    } as any);
    setIsReceiptModalOpen(true);
  };

  // Spending & Profile Fields
  const breakdown = customer?.spendingBreakdown || {};
  const entMins = Number(breakdown.totalCompletedEntertainmentMinutes ?? customer?.total_playtime_mins ?? 0);
  const entHours = Math.floor(entMins / 60);
  const entRemMins = entMins % 60;
  const entTimeFormatted = breakdown.totalEntertainmentTimeFormatted || `${entHours} Hours ${entRemMins} Minutes`;

  const entSpend = Number(breakdown.totalEntertainmentSpend ?? 0);
  const cafeSpend = Number(breakdown.totalCafeSpend ?? 0);
  const merchSpend = Number(breakdown.totalMerchandiseSpend ?? 0);
  const eligibleSpend = Number(breakdown.eligibleLifetimeSpend ?? (entSpend + cafeSpend + merchSpend));
  const overallGrandTotal = Number(breakdown.overallGrandTotal ?? (eligibleSpend + (breakdown.totalAdditionalCharges || 0)));
  const totalPaid = Number(breakdown.totalPaidAmount ?? (breakdown.eligibleLifetimeCollected || eligibleSpend));
  const outstandingBal = Number(breakdown.totalOutstandingBalance ?? Math.max(0, overallGrandTotal - totalPaid));

  const planName = breakdown.membershipName || customer?.membership_name || customer?.plan_name || 'Standard Member';
  const planCode = customer?.membership_code || breakdown.membershipCode || 'VW-MEM';
  const startDateStr = customer?.membership_start_date || customer?.start_date;
  const expiryStr = customer?.membership_expiry || customer?.expiry_date;

  // Membership Purchase Payment Info (Section 9)
  const memPurchase = breakdown.membershipPurchase || {
    planName: planName,
    originalPrice: Number(customer?.membership_price || 0),
    amountPaid: Number(customer?.membership_price_paid || 0),
    remainingDue: 0,
    paymentStatus: 'PAID',
    payments: []
  };

  // Plan features (Section 14)
  const planFeatures = breakdown.planFeatures || {
    hasWallet: Boolean(customer?.wallet_balance && Number(customer.wallet_balance) > 0),
    hasHours: Boolean(customer?.remaining_hours || customer?.remaining_minutes),
    hasLoyalty: Boolean(customer?.points_balance && Number(customer.points_balance) > 0),
    hasDiscount: true,
    remainingHours: Number(customer?.remaining_hours || 0),
    remainingMinutes: Number(customer?.remaining_minutes || 0),
    walletBalance: Number(customer?.wallet_balance || 0),
    loyaltyPoints: Number(customer?.points_balance ?? customer?.loyalty_points_balance ?? 0),
    membershipDiscount: 5
  };

  // Lists
  const sessionsList = breakdown.entertainmentSessions || customer?.sessions || [];
  const cafePurchasesList = breakdown.cafePurchases || [];
  const merchPurchasesList = breakdown.merchandisePurchases || [];
  const cafeOrdersList = breakdown.cafeOrders || [];
  const merchOrdersList = breakdown.merchandiseOrders || [];
  const rawTransactions = breakdown.transactionHistory || breakdown.bills || customer?.bills || [];

  // Filtered transactions
  const filteredTransactions = rawTransactions.filter((tx: any) => {
    if (transactionFilter === 'ALL') return true;
    const typeUpper = (tx.type || tx.billType || tx.bill_type || '').toUpperCase();
    if (transactionFilter === 'ENTERTAINMENT') return typeUpper.includes('ENTERTAINMENT') || typeUpper.includes('GAMING');
    if (transactionFilter === 'CAFE') return typeUpper.includes('CAFE') || typeUpper.includes('FOOD');
    if (transactionFilter === 'MERCHANDISE') return typeUpper.includes('MERCHANDISE') || typeUpper.includes('MERCH');
    if (transactionFilter === 'MEMBERSHIP') return typeUpper.includes('MEMBERSHIP');
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs select-none">
      <div className="w-full max-w-5xl max-h-[94vh] bg-[#FAF7F7] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-[#52131F]/20 text-[#2E070F]">
        
        {/* TOP HEADER */}
        <div className="px-6 py-4 bg-white border-b border-stone-200/80 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-[#84353F]/10 border border-[#84353F]/20 text-[#84353F] flex items-center justify-center font-black">
              <Award className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-[#2E070F]">
                VINEWOOD Member Profile
              </h2>
              <p className="text-[11px] font-semibold text-stone-500">
                Verified member profile, entertainment playtime, and audited spending records
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={fetchProfile}
              title="Refresh Member Data"
              className="p-2 rounded-xl text-stone-400 hover:text-[#84353F] hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {actionError && (
          <div className="px-6 py-2 bg-rose-50 border-b border-rose-200 text-xs font-bold text-[#84353F] flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* SCROLLABLE BODY */}
        <div className="flex-1 overflow-y-auto">
          {loading && !customer ? (
            <div className="py-24 text-center">
              <RefreshCw className="w-8 h-8 mx-auto text-[#84353F] animate-spin mb-3" />
              <p className="text-xs font-bold text-stone-500">Loading member profile...</p>
            </div>
          ) : !customer ? (
            <div className="py-24 text-center text-xs text-stone-500">
              Member record not found.
            </div>
          ) : (
            <div className="space-y-4">
              
              {/* TOP MEMBER DETAILS BAR */}
              <div className="p-6 bg-white border-b border-stone-200/80">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center flex-wrap gap-2.5">
                      <h1 className="text-xl font-black text-[#2E070F] tracking-tight">
                        {customer.name}
                      </h1>
                      <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-lg bg-stone-100 text-stone-700 border border-stone-200">
                        MEM-{customer.id}
                      </span>
                      {getStatusBadge(customer)}
                    </div>

                    <div className="flex items-center flex-wrap gap-4 text-xs font-semibold text-stone-500 pt-1">
                      <span className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-stone-400" />
                        <span className="font-mono text-stone-700">{customer.phone || 'No phone'}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-[#84353F]" />
                        <span className="font-bold text-[#84353F]">{planName}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-stone-400" />
                        <span>Joined: {startDateStr ? new Date(startDateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-stone-400" />
                        <span>Expires: {expiryStr ? new Date(expiryStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No Expiry'}</span>
                      </span>
                    </div>
                  </div>

                  {/* QUICK ACTIONS */}
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setShowExtendModal(true)}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#84353F] border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Extend Validity
                    </button>
                    <button
                      onClick={() => {
                        setSelectedNewPlanId(availablePlans[0]?.id || null);
                        setShowChangeTierModal(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Change Tier
                    </button>
                  </div>
                </div>
              </div>

              {/* SECTION 9: MEMBERSHIP PURCHASE PAYMENT SUMMARY */}
              <div className="px-6">
                <div className="p-4 rounded-2xl bg-stone-50/90 border border-stone-200/90 space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-200/80 pb-2.5">
                    <div className="flex items-center space-x-2">
                      <CreditCard className="w-4 h-4 text-[#84353F]" />
                      <span className="text-xs font-black uppercase tracking-wider text-[#2E070F]">
                        Membership Purchase &amp; Payment Ledger
                      </span>
                    </div>
                    <span className="text-[10.5px] font-bold text-stone-400 uppercase tracking-wider">
                      Strictly Excluded from Purchase Spending
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-white rounded-xl border border-stone-200/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">
                        Enrolled Plan
                      </span>
                      <div className="text-xs font-black text-[#2E070F] truncate">
                        {memPurchase.planName || planName}
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-stone-200/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">
                        Plan Fee
                      </span>
                      <div className="text-xs font-black font-mono text-stone-800">
                        ₹{Number(memPurchase.originalPrice || 0).toFixed(2)}
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-stone-200/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">
                        Amount Paid
                      </span>
                      <div className="text-xs font-black font-mono text-emerald-700">
                        ₹{Number(memPurchase.amountPaid || 0).toFixed(2)}
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-stone-200/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">
                        Payment Status
                      </span>
                      <div className="flex items-center justify-between">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          memPurchase.paymentStatus === 'PAID'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : memPurchase.paymentStatus === 'PARTIALLY_PAID'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-rose-50 text-[#84353F] border border-rose-200'
                        }`}>
                          {memPurchase.paymentStatus}
                        </span>
                        {Number(memPurchase.remainingDue || 0) > 0 && (
                          <span className="text-[10px] font-mono text-rose-600 font-bold">
                            Due: ₹{Number(memPurchase.remainingDue).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Payment history records for membership */}
                  {Array.isArray(memPurchase.payments) && memPurchase.payments.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-stone-200/60">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1.5">
                        Membership Payment Receipts ({memPurchase.payments.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {memPurchase.payments.map((p: any, idx: number) => (
                          <div key={p.id || idx} className="text-[11px] bg-white px-3 py-1.5 rounded-lg border border-stone-200 flex items-center space-x-2 font-medium">
                            <span className="font-mono text-stone-500 text-[10px]">
                              {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString('en-IN') : '—'}
                            </span>
                            <span className="font-mono font-black text-emerald-700">
                              ₹{Number(p.amount || 0).toFixed(2)}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-stone-100 text-stone-600 uppercase">
                              {p.paymentMethod || 'UPI'}
                            </span>
                            {p.transactionReference && (
                              <span className="font-mono text-[10px] text-stone-400">
                                Ref: {p.transactionReference}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 4 PRIMARY SPENDING & PLAYTIME SUMMARY CARDS */}
              <div className="px-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  
                  {/* Card 1: Entertainment Playtime Used (Section 10) */}
                  <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                        Playtime Used
                      </span>
                      <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                        <Gamepad2 className="w-4 h-4 stroke-[2.2]" />
                      </div>
                    </div>
                    <div>
                      <div className="text-lg font-black font-mono text-[#2E070F] tracking-tight">
                        {entTimeFormatted}
                      </div>
                      <span className="text-[10px] font-bold text-stone-400 mt-0.5 block">
                        {breakdown.completedSessionsCount ?? sessionsList.length} completed sessions
                      </span>
                    </div>
                  </div>

                  {/* Card 2: Entertainment Spending */}
                  <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                        Entertainment
                      </span>
                      <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
                        <Clock className="w-4 h-4 stroke-[2.2]" />
                      </div>
                    </div>
                    <div>
                      <div className="text-lg font-black font-mono text-[#2E070F] tracking-tight">
                        ₹{entSpend.toFixed(2)}
                      </div>
                      <span className="text-[10px] font-bold text-stone-400 mt-0.5 block truncate">
                        {Array.isArray(breakdown.servicesUsed) && breakdown.servicesUsed.length > 0
                          ? breakdown.servicesUsed.join(', ')
                          : 'Gaming & Stations'}
                      </span>
                    </div>
                  </div>

                  {/* Card 3: Cafe Spending */}
                  <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                        Cafe Spend
                      </span>
                      <div className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
                        <Coffee className="w-4 h-4 stroke-[2.2]" />
                      </div>
                    </div>
                    <div>
                      <div className="text-lg font-black font-mono text-[#2E070F] tracking-tight">
                        ₹{cafeSpend.toFixed(2)}
                      </div>
                      <span className="text-[10px] font-bold text-stone-400 mt-0.5 block">
                        {breakdown.totalCafeOrders ?? cafeOrdersList.length} orders billed
                      </span>
                    </div>
                  </div>

                  {/* Card 4: Merchandise Spending */}
                  <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                        Merchandise Spend
                      </span>
                      <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                        <ShoppingBag className="w-4 h-4 stroke-[2.2]" />
                      </div>
                    </div>
                    <div>
                      <div className="text-lg font-black font-mono text-[#2E070F] tracking-tight">
                        ₹{merchSpend.toFixed(2)}
                      </div>
                      <span className="text-[10px] font-bold text-stone-400 mt-0.5 block">
                        {breakdown.totalMerchandiseOrders ?? merchOrdersList.length} orders billed
                      </span>
                    </div>
                  </div>

                </div>
              </div>

              {/* SECTION 13 & 14: LIFETIME ELIGIBLE FINANCIAL SUMMARY & PLAN FEATURES */}
              <div className="px-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  
                  {/* Lifetime Eligible Spending Equation */}
                  <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/90 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-2">
                        <span className="text-xs font-black uppercase tracking-wider text-[#84353F] flex items-center gap-1.5">
                          <TrendingUp className="w-4 h-4" />
                          Total Eligible Lifetime Spend
                        </span>
                        <div className="p-1 rounded-lg bg-[#84353F] text-white">
                          <Award className="w-3.5 h-3.5" />
                        </div>
                      </div>
                      <div className="text-2xl font-black font-mono text-[#84353F] tracking-tight">
                        ₹{eligibleSpend.toFixed(2)}
                      </div>
                      <p className="text-[10.5px] font-bold text-[#84353F]/80 mt-1">
                        Entertainment (₹{entSpend.toFixed(2)}) + Cafe (₹{cafeSpend.toFixed(2)}) + Merchandise (₹{merchSpend.toFixed(2)})
                      </p>
                    </div>

                    <div className="pt-3 border-t border-rose-200/80 mt-3 flex items-center justify-between text-[11px]">
                      <div>
                        <span className="text-stone-500 font-bold block text-[10px]">TOTAL BILLED</span>
                        <span className="font-mono font-bold text-stone-800">₹{overallGrandTotal.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-stone-500 font-bold block text-[10px]">TOTAL PAID</span>
                        <span className="font-mono font-bold text-emerald-700">₹{totalPaid.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-stone-500 font-bold block text-[10px]">OUTSTANDING</span>
                        <span className={`font-mono font-black ${outstandingBal > 0 ? 'text-rose-600' : 'text-stone-500'}`}>
                          ₹{outstandingBal.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section 14: Dynamic Plan Capabilities */}
                  <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-2">
                        <span className="text-xs font-black uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#84353F]" />
                          Membership Capabilities &amp; Balances
                        </span>
                        <span className="text-[10px] font-mono text-stone-400 font-bold">
                          {planCode}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                        {/* Playtime balance (Hours) */}
                        <div className="p-2 rounded-xl bg-stone-50 border border-stone-200/60">
                          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                            Remaining Playtime
                          </span>
                          <span className="font-mono font-bold text-stone-800">
                            {planFeatures.hasHours
                              ? `${planFeatures.remainingHours}h ${planFeatures.remainingMinutes}m remaining`
                              : 'Standard Hourly Rate'}
                          </span>
                        </div>

                        {/* Wallet Balance */}
                        <div className="p-2 rounded-xl bg-stone-50 border border-stone-200/60">
                          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                            Wallet Balance
                          </span>
                          <span className="font-mono font-bold text-stone-800">
                            {planFeatures.hasWallet
                              ? `₹${Number(planFeatures.walletBalance || 0).toFixed(2)}`
                              : 'Wallet not enabled'}
                          </span>
                        </div>

                        {/* Loyalty Points */}
                        <div className="p-2 rounded-xl bg-stone-50 border border-stone-200/60">
                          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                            Loyalty Points
                          </span>
                          <span className="font-mono font-bold text-amber-700">
                            {customer.points_balance ?? customer.loyalty_points_balance ?? 0} pts
                          </span>
                        </div>

                        {/* Membership Discount */}
                        <div className="p-2 rounded-xl bg-stone-50 border border-stone-200/60">
                          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                            Member Discount
                          </span>
                          <span className="font-mono font-bold text-emerald-700">
                            {planFeatures.membershipDiscount || 5}% Off Cafe &amp; Gaming
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-[10.5px] text-stone-400 font-semibold pt-2 flex items-center gap-1">
                      <Info className="w-3 h-3 text-stone-400" />
                      Dynamic privileges applied automatically at checkout
                    </div>
                  </div>

                </div>
              </div>

              {/* TABS NAVIGATION */}
              <div className="px-6 pt-2">
                <div className="flex items-center space-x-1 border-b border-stone-200 overflow-x-auto">
                  <button
                    onClick={() => setActiveTab('TRANSACTIONS')}
                    className={`px-4 py-2.5 text-xs font-black transition-colors flex items-center space-x-2 border-b-2 -mb-px cursor-pointer shrink-0 ${
                      activeTab === 'TRANSACTIONS'
                        ? 'border-[#84353F] text-[#84353F] bg-white rounded-t-xl'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Transaction History</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-stone-100 text-stone-600 font-mono">
                      {rawTransactions.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab('ENTERTAINMENT')}
                    className={`px-4 py-2.5 text-xs font-black transition-colors flex items-center space-x-2 border-b-2 -mb-px cursor-pointer shrink-0 ${
                      activeTab === 'ENTERTAINMENT'
                        ? 'border-[#84353F] text-[#84353F] bg-white rounded-t-xl'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>Entertainment Usage</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-stone-100 text-stone-600 font-mono">
                      {sessionsList.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab('CAFE')}
                    className={`px-4 py-2.5 text-xs font-black transition-colors flex items-center space-x-2 border-b-2 -mb-px cursor-pointer shrink-0 ${
                      activeTab === 'CAFE'
                        ? 'border-[#84353F] text-[#84353F] bg-white rounded-t-xl'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    <span>Cafe Purchases</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-stone-100 text-stone-600 font-mono">
                      {cafePurchasesList.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab('MERCHANDISE')}
                    className={`px-4 py-2.5 text-xs font-black transition-colors flex items-center space-x-2 border-b-2 -mb-px cursor-pointer shrink-0 ${
                      activeTab === 'MERCHANDISE'
                        ? 'border-[#84353F] text-[#84353F] bg-white rounded-t-xl'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Merchandise Purchases</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-stone-100 text-stone-600 font-mono">
                      {merchPurchasesList.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab('MEMBERSHIP')}
                    className={`px-4 py-2.5 text-xs font-black transition-colors flex items-center space-x-2 border-b-2 -mb-px cursor-pointer shrink-0 ${
                      activeTab === 'MEMBERSHIP'
                        ? 'border-[#84353F] text-[#84353F] bg-white rounded-t-xl'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Membership Details</span>
                  </button>
                </div>
              </div>

              {/* TAB CONTENT PANELS */}
              <div className="px-6 pb-6">
                
                {/* 1. TRANSACTION HISTORY TAB (Section 15: Unified with filters) */}
                {activeTab === 'TRANSACTIONS' && (
                  <div className="space-y-3">
                    {/* Filter Pills */}
                    <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs">
                      <span className="text-[11px] font-bold text-stone-400 mr-1 flex items-center gap-1">
                        <Filter className="w-3 h-3" /> Filter:
                      </span>
                      {(['ALL', 'ENTERTAINMENT', 'CAFE', 'MERCHANDISE', 'MEMBERSHIP'] as const).map(f => (
                        <button
                          key={f}
                          onClick={() => setTransactionFilter(f)}
                          className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer text-xs ${
                            transactionFilter === f
                              ? 'bg-[#84353F] text-white shadow-xs'
                              : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-50'
                          }`}
                        >
                          {f === 'ALL' ? 'All Transactions' : f.charAt(0) + f.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>

                    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
                      {filteredTransactions.length === 0 ? (
                        <div className="p-12 text-center text-xs text-stone-400">
                          No transactions found for the selected filter.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider text-[10.5px]">
                                <th className="py-3 px-4">Invoice / Ref</th>
                                <th className="py-3 px-4">Date &amp; Time</th>
                                <th className="py-3 px-4">Type</th>
                                <th className="py-3 px-4 text-right">Total (₹)</th>
                                <th className="py-3 px-4 text-right">Paid (₹)</th>
                                <th className="py-3 px-4 text-center">Status</th>
                                <th className="py-3 px-4 text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100 font-medium">
                              {filteredTransactions.map((tx: any, idx: number) => {
                                const grand = Number(tx.amount ?? tx.grandTotal ?? tx.grand_total ?? 0);
                                const paid = Number(tx.amountPaid ?? tx.paidAmount ?? tx.paid_amount ?? 0);
                                const status = tx.status || (paid >= grand ? 'PAID' : 'UNPAID');
                                const txType = (tx.type || tx.billType || tx.bill_type || 'BILL').toUpperCase();
                                const invNum = tx.invoiceNumber || tx.invoice_number || (tx.billId ? `BILL-#${tx.billId}` : `REF-${idx + 1}`);

                                return (
                                  <tr key={tx.id || tx.billId || idx} className="hover:bg-stone-50/60 transition-colors">
                                    <td className="py-3 px-4">
                                      <div className="font-mono font-bold text-[#84353F]">
                                        {invNum}
                                      </div>
                                      {(tx.orderNumber || tx.order_number) && (
                                        <div className="text-[10px] text-stone-400 font-mono">
                                          Order: {tx.orderNumber || tx.order_number}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-stone-600 font-mono text-[11px]">
                                      {tx.date || tx.createdAt || tx.created_at ? new Date(tx.date || tx.createdAt || tx.created_at).toLocaleString('en-IN', {
                                        day: '2-digit', month: 'short', year: 'numeric',
                                        hour: '2-digit', minute: '2-digit'
                                      }) : '—'}
                                    </td>
                                    <td className="py-3 px-4">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                        txType.includes('ENTERTAINMENT') ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                                        txType.includes('CAFE') ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                        txType.includes('MERCHANDISE') ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                        txType.includes('MEMBERSHIP') ? 'bg-rose-50 text-[#84353F] border border-rose-200' :
                                        'bg-stone-100 text-stone-700'
                                      }`}>
                                        {txType}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono font-black text-stone-900">
                                      ₹{grand.toFixed(2)}
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                                      ₹{paid.toFixed(2)}
                                    </td>
                                    <td className="py-3 px-4 text-center">
                                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                        status === 'PAID'
                                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                          : status === 'PARTIALLY_PAID'
                                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                          : status === 'VOID'
                                          ? 'bg-stone-100 text-stone-500 border border-stone-200'
                                          : 'bg-rose-50 text-[#84353F] border border-rose-200'
                                      }`}>
                                        {status}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 text-center">
                                      {tx.billId ? (
                                        <button
                                          onClick={() => handleViewInvoice(tx.billId, invNum)}
                                          title="View Receipt / Invoice"
                                          className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#84353F] hover:text-white text-stone-600 transition-colors cursor-pointer"
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                        </button>
                                      ) : (
                                        <span className="text-[10px] text-stone-400 font-mono">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. ENTERTAINMENT USAGE HISTORY TAB */}
                {activeTab === 'ENTERTAINMENT' && (
                  <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
                    {sessionsList.length === 0 ? (
                      <div className="p-12 text-center text-xs text-stone-400">
                        No entertainment session history recorded for this member.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider text-[10.5px]">
                              <th className="py-3 px-4">Station / Service</th>
                              <th className="py-3 px-4">Start Time</th>
                              <th className="py-3 px-4">End Time</th>
                              <th className="py-3 px-4 text-right">Billable Mins</th>
                              <th className="py-3 px-4 text-right">Amount (₹)</th>
                              <th className="py-3 px-4 text-right">Invoice Ref</th>
                              <th className="py-3 px-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 font-medium">
                            {sessionsList.map((s: any, idx: number) => {
                              const sMins = Number(s.durationMins ?? s.duration_mins ?? 0);
                              const sCharge = Number(s.finalCharge ?? s.final_amount ?? s.total_amount ?? 0);
                              return (
                                <tr key={s.id || s.itemId || idx} className="hover:bg-stone-50/60 transition-colors">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-[#2E070F]">
                                      {s.stationName || s.station_name || 'Station'}
                                    </div>
                                    <div className="text-[11px] text-stone-500 font-semibold">
                                      {s.serviceName || s.service_name || 'Entertainment'}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-stone-600 font-mono text-[11px]">
                                    {s.startTime || s.start_time ? new Date(s.startTime || s.start_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                                  </td>
                                  <td className="py-3 px-4 text-stone-600 font-mono text-[11px]">
                                    {s.endTime || s.end_time ? new Date(s.endTime || s.end_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-bold text-stone-800">
                                    {sMins} mins
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-black text-[#84353F]">
                                    ₹{sCharge.toFixed(2)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-stone-500 text-[11px]">
                                    {s.invoiceNumber || s.invoice_number || '—'}
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    {s.billId ? (
                                      <button
                                        onClick={() => handleViewInvoice(s.billId, s.invoiceNumber)}
                                        title="View Receipt / Invoice"
                                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#84353F] hover:text-white text-stone-600 transition-colors cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-stone-400 font-mono">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. CAFE PURCHASES TAB */}
                {activeTab === 'CAFE' && (
                  <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
                    {cafePurchasesList.length === 0 ? (
                      <div className="p-12 text-center text-xs text-stone-400">
                        No cafe orders recorded for this member yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider text-[10.5px]">
                              <th className="py-3 px-4">Item &amp; Modifiers</th>
                              <th className="py-3 px-4 text-center">Qty</th>
                              <th className="py-3 px-4 text-right">Unit Price</th>
                              <th className="py-3 px-4 text-right">Total (₹)</th>
                              <th className="py-3 px-4 text-right">Invoice Ref</th>
                              <th className="py-3 px-4 text-right">Date</th>
                              <th className="py-3 px-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 font-medium">
                            {cafePurchasesList.map((cp: any, idx: number) => {
                              const mods = Array.isArray(cp.modifiers) ? cp.modifiers : [];
                              const cpAmt = Number(cp.totalAmount ?? cp.amount ?? 0);
                              return (
                                <tr key={cp.itemId || idx} className="hover:bg-stone-50/60 transition-colors">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-[#2E070F]">
                                      {cp.productName || cp.name}
                                    </div>
                                    {mods.length > 0 && (
                                      <div className="text-[10.5px] text-[#84353F] font-semibold mt-0.5">
                                        + {mods.map((m: any) => `${m.name || m.optionName}${Number(m.price) > 0 ? ` (+₹${m.price})` : ''}`).join(', ')}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono font-bold text-stone-700">
                                    {cp.quantity || 1}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-stone-600">
                                    ₹{Number(cp.unitPrice || cp.price || 0).toFixed(2)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-black text-[#84353F]">
                                    ₹{cpAmt.toFixed(2)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-stone-500 text-[11px]">
                                    {cp.invoiceNumber || '—'}
                                  </td>
                                  <td className="py-3 px-4 text-right text-stone-500 font-mono text-[11px]">
                                    {cp.date ? new Date(cp.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—'}
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    {cp.billId ? (
                                      <button
                                        onClick={() => handleViewInvoice(cp.billId, cp.invoiceNumber)}
                                        title="View Receipt / Invoice"
                                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#84353F] hover:text-white text-stone-600 transition-colors cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-stone-400 font-mono">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* 4. MERCHANDISE PURCHASES TAB */}
                {activeTab === 'MERCHANDISE' && (
                  <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
                    {merchPurchasesList.length === 0 ? (
                      <div className="p-12 text-center text-xs text-stone-400">
                        No merchandise purchases recorded for this member yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider text-[10.5px]">
                              <th className="py-3 px-4">Product Name</th>
                              <th className="py-3 px-4 text-center">Qty</th>
                              <th className="py-3 px-4 text-right">Unit Price</th>
                              <th className="py-3 px-4 text-right">Total (₹)</th>
                              <th className="py-3 px-4 text-right">Invoice Ref</th>
                              <th className="py-3 px-4 text-right">Date</th>
                              <th className="py-3 px-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 font-medium">
                            {merchPurchasesList.map((mp: any, idx: number) => {
                              const mpAmt = Number(mp.totalAmount ?? mp.amount ?? 0);
                              return (
                                <tr key={mp.itemId || idx} className="hover:bg-stone-50/60 transition-colors">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-[#2E070F]">
                                      {mp.productName || mp.name}
                                    </div>
                                    <span className="text-[10px] font-mono text-stone-400 font-bold uppercase">
                                      Merchandise
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono font-bold text-stone-700">
                                    {mp.quantity || 1}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-stone-600">
                                    ₹{Number(mp.unitPrice || mp.price || 0).toFixed(2)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-black text-[#84353F]">
                                    ₹{mpAmt.toFixed(2)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-stone-500 text-[11px]">
                                    {mp.invoiceNumber || '—'}
                                  </td>
                                  <td className="py-3 px-4 text-right text-stone-500 font-mono text-[11px]">
                                    {mp.date ? new Date(mp.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—'}
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    {mp.billId ? (
                                      <button
                                        onClick={() => handleViewInvoice(mp.billId, mp.invoiceNumber)}
                                        title="View Receipt / Invoice"
                                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#84353F] hover:text-white text-stone-600 transition-colors cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-stone-400 font-mono">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. MEMBERSHIP INFORMATION TAB */}
                {activeTab === 'MEMBERSHIP' && (
                  <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-6 shadow-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Plan details */}
                      <div className="space-y-4">
                        <h3 className="text-xs font-black uppercase tracking-wider text-stone-400">
                          Active Plan Information
                        </h3>
                        
                        <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-100 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Current Tier</span>
                            <span className="text-xs font-black text-[#84353F]">{planName}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Plan Code</span>
                            <span className="text-xs font-mono font-black text-stone-800">{planCode}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Start Date</span>
                            <span className="text-xs font-mono text-stone-700">
                              {startDateStr ? new Date(startDateStr).toLocaleDateString('en-IN') : '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Expiry Date</span>
                            <span className="text-xs font-mono font-bold text-[#84353F]">
                              {expiryStr ? new Date(expiryStr).toLocaleDateString('en-IN') : 'No Expiry'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-rose-100 pt-2">
                            <span className="text-xs font-bold text-stone-600">Status</span>
                            {getStatusBadge(customer)}
                          </div>
                        </div>
                      </div>

                      {/* Loyalty & Benefits */}
                      <div className="space-y-4">
                        <h3 className="text-xs font-black uppercase tracking-wider text-stone-400">
                          Benefits &amp; Points Ledger
                        </h3>

                        <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Points Balance</span>
                            <span className="text-sm font-mono font-black text-amber-700">
                              {customer.points_balance ?? customer.loyalty_points_balance ?? 0} pts
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Total Visits</span>
                            <span className="text-xs font-mono font-bold text-stone-800">
                              {customer.total_visits || breakdown.billsCount || 0} visits
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Total Playtime</span>
                            <span className="text-xs font-mono font-bold text-stone-800">
                              {entTimeFormatted}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-600">Cafe Discount</span>
                            <span className="text-xs font-bold text-emerald-700">
                              {planFeatures.membershipDiscount || 5}% Member Benefit
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-stone-200 pt-2">
                            <span className="text-xs font-bold text-stone-600">Eligible Lifetime Spend</span>
                            <span className="text-xs font-mono font-black text-[#84353F]">
                              ₹{eligibleSpend.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

              </div>

            </div>
          )}
        </div>

      </div>

      {/* RECEIPT MODAL PREVIEW */}
      <ReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false);
          setSelectedBillForReceipt(null);
        }}
        bill={selectedBillForReceipt}
      />

      {/* SUB-MODAL 1: EXTEND VALIDITY */}
      {showExtendModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-5 border border-stone-200 text-[#2E070F] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-sm font-black text-[#2E070F]">Extend Membership Validity</h3>
              <button onClick={() => setShowExtendModal(false)} className="text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExtendValidity} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-600 font-bold mb-1">Days to Add</label>
                <input
                  type="number"
                  min="1"
                  value={extendDays}
                  onChange={e => setExtendDays(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg font-mono font-bold text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-stone-600 font-bold mb-1">Reason for Extension</label>
                <input
                  type="text"
                  placeholder="e.g. VIP goodwill, compensation"
                  value={extendReason}
                  onChange={e => setExtendReason(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowExtendModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-stone-200 text-stone-600 font-bold hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isExtending}
                  className="px-4 py-1.5 rounded-lg bg-[#84353F] hover:bg-[#6e2c34] text-white font-bold shadow-xs cursor-pointer"
                >
                  {isExtending ? 'Saving...' : 'Confirm Extension'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUB-MODAL 2: CHANGE TIER */}
      {showChangeTierModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-5 border border-stone-200 text-[#2E070F] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-sm font-black text-[#2E070F]">Change Membership Tier</h3>
              <button onClick={() => setShowChangeTierModal(false)} className="text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangeTier} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-600 font-bold mb-1">New Membership Tier</label>
                <select
                  value={selectedNewPlanId || ''}
                  onChange={e => setSelectedNewPlanId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg font-bold"
                  required
                >
                  {availablePlans.map((p: any) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.duration_days} days - ₹{p.price})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-stone-600 font-bold mb-1">Reason for Tier Change</label>
                <input
                  type="text"
                  placeholder="e.g. Upgraded by management"
                  value={changeTierReason}
                  onChange={e => setChangeTierReason(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowChangeTierModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-stone-200 text-stone-600 font-bold hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isChangingTier}
                  className="px-4 py-1.5 rounded-lg bg-[#84353F] hover:bg-[#6e2c34] text-white font-bold shadow-xs cursor-pointer"
                >
                  {isChangingTier ? 'Updating...' : 'Confirm Tier Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
