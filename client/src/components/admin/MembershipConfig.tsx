import React, { useState, useEffect } from 'react';
import {
  Award,
  Plus,
  Clock,
  Wallet,
  Sparkles,
  Archive,
  RotateCcw,
  Trash2,
  Edit,
  Users,
  AlertCircle,
  Tag,
  CheckCircle,
  X,
  RefreshCw,
  Info,
  Calendar,
  AlertTriangle
} from 'lucide-react';
import { Service } from '../../types';
import { apiFetch } from '../../utils/api';

interface Props {
  services?: Service[];
}

export const MembershipConfig: React.FC<Props> = ({ services = [] }) => {
  // Plans state
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');

  // Toast / feedback state
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Create / Edit modal state
  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingPlan, setEditingPlan] = useState<any | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState<number>(999);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [includedHours, setIncludedHours] = useState<number>(5);
  const [includedMinutes, setIncludedMinutes] = useState<number>(0);
  const [walletAmount, setWalletAmount] = useState<number>(200);
  const [discountPercentage, setDiscountPercentage] = useState<number>(10);
  const [cafeDiscountPercentage, setCafeDiscountPercentage] = useState<number>(5);
  const [bonusPoints, setBonusPoints] = useState<number>(100);
  const [loyaltyMultiplier, setLoyaltyMultiplier] = useState<number>(1.2);
  const [specialConditions, setSpecialConditions] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Usage view modal
  const [viewingUsagePlan, setViewingUsagePlan] = useState<any | null>(null);
  const [usageMembers, setUsageMembers] = useState<any[]>([]);
  const [loadingUsage, setLoadingUsage] = useState<boolean>(false);

  // Archive modal state
  const [archiveCandidate, setArchiveCandidate] = useState<any | null>(null);
  const [isArchiving, setIsArchiving] = useState<boolean>(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Delete modal state
  const [deleteCandidate, setDeleteCandidate] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Restore action state
  const [restoringPlanId, setRestoringPlanId] = useState<string | number | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const fetchPlans = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/memberships/plans?includeArchived=true');
      const data = await res.json();
      if (data.success && data.plans) {
        setPlans(data.plans);
      }
    } catch (err) {
      console.error('Error fetching plans:', err);
      showToast('error', 'Failed to load membership plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  const openCreateModal = () => {
    setEditingPlan(null);
    setName('');
    setCode('');
    setDescription('');
    setPrice(999);
    setDurationDays(30);
    setIncludedHours(5);
    setIncludedMinutes(0);
    setWalletAmount(200);
    setDiscountPercentage(10);
    setCafeDiscountPercentage(5);
    setBonusPoints(100);
    setLoyaltyMultiplier(1.2);
    setSpecialConditions('');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (plan: any) => {
    setEditingPlan(plan);
    setName(plan.name || '');
    setCode(plan.code || '');
    setDescription(plan.description || '');
    setPrice(plan.price || 0);
    setDurationDays(plan.duration_days || 30);
    setIncludedHours(plan.included_hours || 0);
    setIncludedMinutes(plan.included_minutes || 0);
    setWalletAmount(plan.wallet_amount || 0);
    setDiscountPercentage(plan.discount_percentage || 0);
    setCafeDiscountPercentage(plan.cafe_discount_percentage || 0);
    setBonusPoints(plan.bonus_points || 0);
    setLoyaltyMultiplier(plan.loyalty_multiplier || 1.0);
    setSpecialConditions(plan.special_conditions || '');
    setFormError(null);
    setShowModal(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      setFormError('Plan Name and Plan Code are required.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    const payload = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim(),
      price: Number(price) || 0,
      duration_days: Number(durationDays) || 30,
      included_hours: Number(includedHours) || 0,
      included_minutes: Number(includedMinutes) || 0,
      wallet_amount: Number(walletAmount) || 0,
      discount_percentage: Number(discountPercentage) || 0,
      cafe_discount_percentage: Number(cafeDiscountPercentage) || 0,
      bonus_points: Number(bonusPoints) || 0,
      loyalty_multiplier: Number(loyaltyMultiplier) || 1.0,
      special_conditions: specialConditions.trim()
    };

    try {
      const url = editingPlan ? `/api/memberships/plans/${editingPlan.id}` : '/api/memberships/plans';
      const method = editingPlan ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to save membership plan.');

      setShowModal(false);
      showToast('success', editingPlan ? `Tier "${payload.name}" updated successfully.` : `Tier "${payload.name}" created successfully.`);
      fetchPlans();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Open archive confirmation dialog
  const promptArchivePlan = (plan: any) => {
    setArchiveCandidate(plan);
    setArchiveError(null);
  };

  // Confirm archiving active tier
  const handleConfirmArchive = async () => {
    if (!archiveCandidate) return;
    setIsArchiving(true);
    setArchiveError(null);

    try {
      const res = await apiFetch(`/api/memberships/plans/${archiveCandidate.id}/archive`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to archive membership tier.');

      showToast('success', `Membership tier "${archiveCandidate.name}" archived successfully.`);
      setArchiveCandidate(null);
      fetchPlans();
    } catch (err: any) {
      setArchiveError(err.message || 'An error occurred while archiving the tier.');
    } finally {
      setIsArchiving(false);
    }
  };

  // Restore archived tier back to active
  const handleRestorePlan = async (plan: any) => {
    setRestoringPlanId(plan.id);
    try {
      const res = await apiFetch(`/api/memberships/plans/${plan.id}/unarchive`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to restore membership tier.');

      showToast('success', `Membership tier "${plan.name}" restored to Active.`);
      fetchPlans();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to restore membership tier.');
    } finally {
      setRestoringPlanId(null);
    }
  };

  // Open permanent delete confirmation dialog
  const promptDeletePlan = (plan: any) => {
    setDeleteCandidate(plan);
    setDeleteError(null);
  };

  // Confirm permanent deletion of archived tier
  const handlePermanentDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await apiFetch(`/api/memberships/plans/${deleteCandidate.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to delete membership tier.');

      showToast(
        'success',
        data.message || `Membership tier "${deleteCandidate.name}" permanently deleted.`
      );
      setDeleteCandidate(null);
      fetchPlans();
    } catch (err: any) {
      setDeleteError(err.message || 'Failed to delete membership tier.');
    } finally {
      setIsDeleting(false);
    }
  };

  const viewPlanUsage = async (plan: any) => {
    setViewingUsagePlan(plan);
    setLoadingUsage(true);
    try {
      const res = await apiFetch(`/api/memberships/plans/${plan.id}/usage`);
      const data = await res.json();
      if (data.success && data.enrolledMembers) {
        setUsageMembers(data.enrolledMembers);
      }
    } catch (e) {
      console.error('Usage fetch error:', e);
    } finally {
      setLoadingUsage(false);
    }
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const displayedPlans = plans.filter((p) => (activeTab === 'ACTIVE' ? !p.is_archived : p.is_archived));
  const activeCount = plans.filter((p) => !p.is_archived).length;
  const archivedCount = plans.filter((p) => p.is_archived).length;

  return (
    <div className="flex-1 flex flex-col h-full bg-[#FAF7F7] text-stone-900 overflow-hidden font-sans">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`mx-6 mt-4 p-3 rounded-2xl border flex items-center justify-between text-xs font-bold shadow-sm transition-all animate-in fade-in ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-stone-400 hover:text-stone-700 p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="p-6 bg-white border-b border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#20050A] text-amber-400 flex items-center justify-center shadow-inner">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-black text-[#2E070F] tracking-tight">Membership Tiers</h1>
            <p className="text-xs text-stone-500 font-medium">
              Configure subscription tiers, validity, playtime hours, wallet credits & discounts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={fetchPlans}
            className="p-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 transition"
            title="Refresh Tiers"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={openCreateModal}
            className="px-5 py-2.5 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black tracking-wide shadow-md transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>+ CREATE NEW TIER</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="p-4 bg-[#FAF7F7] border-b border-stone-200/80 flex items-center justify-between">
        <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-2xl border border-stone-200">
          <button
            onClick={() => setActiveTab('ACTIVE')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'ACTIVE'
                ? 'bg-white text-[#2E070F] shadow-sm font-black'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Active Tiers ({activeCount})
          </button>
          <button
            onClick={() => setActiveTab('ARCHIVED')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'ARCHIVED'
                ? 'bg-white text-[#2E070F] shadow-sm font-black'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Archived Tiers ({archivedCount})
          </button>
        </div>

        <div className="text-xs text-stone-500 font-medium hidden sm:block">
          Need to add a member? Go to <span className="font-bold text-[#84353F]">Management → Members</span>
        </div>
      </div>

      {/* Tier Cards Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3 text-[#84353F]">
            <RefreshCw className="w-8 h-8 animate-spin" />
            <p className="text-xs font-bold uppercase tracking-wider">Loading Membership Tiers...</p>
          </div>
        ) : displayedPlans.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white rounded-3xl border border-stone-200 shadow-sm max-w-xl mx-auto mt-8">
            <Award className="w-12 h-12 text-stone-300 mb-3" />
            <h3 className="text-base font-black text-stone-800">
              {activeTab === 'ACTIVE' ? 'No Active Tiers' : 'No Archived Tiers'}
            </h3>
            <p className="text-xs text-stone-500 max-w-sm mt-1 mb-5">
              {activeTab === 'ACTIVE'
                ? 'Create membership tiers to offer exclusive gaming hours, discounts, and wallet balances to your customers.'
                : 'Archived tiers will appear here. You can restore them anytime or permanently delete them.'}
            </p>
            {activeTab === 'ACTIVE' && (
              <button
                onClick={openCreateModal}
                className="px-5 py-2.5 bg-[#20050A] text-white rounded-xl text-xs font-black shadow hover:bg-[#320812] transition flex items-center gap-2"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>+ CREATE NEW TIER</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedPlans.map((plan) => {
              const totalEnrolled = plan.total_enrolled || 0;
              const isArchived = Boolean(plan.is_archived);

              return (
                <div
                  key={plan.id}
                  className={`bg-white rounded-3xl border transition-all shadow-sm hover:shadow-md flex flex-col justify-between overflow-hidden ${
                    isArchived
                      ? 'border-stone-300 bg-stone-50/60'
                      : 'border-stone-200/90'
                  }`}
                >
                  {/* Top card header */}
                  <div className="p-6 border-b border-stone-100">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-stone-100 text-stone-700 font-mono tracking-wider">
                            {plan.code}
                          </span>
                          {isArchived && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-stone-200 text-stone-700 tracking-wider flex items-center gap-1">
                              <Archive className="w-3 h-3 text-stone-500" /> ARCHIVED
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-black text-[#2E070F]">{plan.name}</h3>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-black text-[#84353F]">
                          ₹{Number(plan.price || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] font-bold text-stone-500">
                          {plan.duration_days} Days Validity
                        </div>
                      </div>
                    </div>
                    {plan.description && (
                      <p className="text-xs text-stone-500 line-clamp-2 mt-1">{plan.description}</p>
                    )}
                  </div>

                  {/* Quotas & Perks */}
                  <div className="p-6 space-y-3 bg-[#FAF7F7]/50 flex-1">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {/* Playtime */}
                      <div className="p-2.5 rounded-xl bg-white border border-stone-200/70">
                        <div className="text-[10px] font-bold text-stone-500 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#84353F]" /> Included Hours
                        </div>
                        <div className="font-mono font-black text-sm text-[#2E070F] mt-0.5">
                          {plan.included_hours || 0}h {plan.included_minutes || 0}m
                        </div>
                      </div>

                      {/* Wallet */}
                      <div className="p-2.5 rounded-xl bg-white border border-stone-200/70">
                        <div className="text-[10px] font-bold text-stone-500 flex items-center gap-1">
                          <Wallet className="w-3 h-3 text-emerald-600" /> Wallet Balance
                        </div>
                        <div className="font-mono font-black text-sm text-emerald-700 mt-0.5">
                          ₹{Number(plan.wallet_amount || 0).toLocaleString('en-IN')}
                        </div>
                      </div>

                      {/* Discounts */}
                      <div className="p-2.5 rounded-xl bg-white border border-stone-200/70">
                        <div className="text-[10px] font-bold text-stone-500 flex items-center gap-1">
                          <Tag className="w-3 h-3 text-blue-600" /> Gaming Discount
                        </div>
                        <div className="font-mono font-black text-sm text-stone-800 mt-0.5">
                          {plan.discount_percentage || 0}% OFF
                        </div>
                      </div>

                      {/* Cafe Discount */}
                      <div className="p-2.5 rounded-xl bg-white border border-stone-200/70">
                        <div className="text-[10px] font-bold text-stone-500 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-amber-500" /> Cafe Discount
                        </div>
                        <div className="font-mono font-black text-sm text-stone-800 mt-0.5">
                          {plan.cafe_discount_percentage || 0}% OFF
                        </div>
                      </div>
                    </div>

                    {/* Usage summary */}
                    <div className="p-3 bg-white rounded-2xl border border-stone-200/70 flex items-center justify-between text-xs">
                      <div>
                        <div className="text-[10px] font-bold text-stone-400 uppercase">Subscribers</div>
                        <div className="font-black text-[#2E070F]">
                          {plan.active_members || 0} active{' '}
                          <span className="text-stone-400 font-normal">({totalEnrolled} total)</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-bold text-stone-400 uppercase">Revenue</div>
                        <div className="font-black text-emerald-700">
                          ₹{Number(plan.total_revenue || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>

                    {/* Metadata dates for archived tiers */}
                    {isArchived && (
                      <div className="p-2.5 bg-stone-100/70 rounded-xl text-[11px] text-stone-500 flex items-center justify-between font-medium">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-stone-400" /> Created: {formatDate(plan.created_at)}
                        </span>
                        <span>Archived: {formatDate(plan.archived_at || plan.updated_at)}</span>
                      </div>
                    )}
                  </div>

                  {/* Card Actions Footer */}
                  <div className="p-4 bg-white border-t border-stone-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => viewPlanUsage(plan)}
                      className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Usage</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEditModal(plan)}
                        className="p-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-700 transition"
                        title="Edit Tier"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>

                      {isArchived ? (
                        <>
                          <button
                            onClick={() => handleRestorePlan(plan)}
                            disabled={restoringPlanId === plan.id}
                            className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition flex items-center gap-1 disabled:opacity-50"
                            title="Restore Tier to Active"
                          >
                            <RotateCcw className={`w-3.5 h-3.5 ${restoringPlanId === plan.id ? 'animate-spin' : ''}`} />
                            <span>Restore</span>
                          </button>

                          <button
                            onClick={() => promptDeletePlan(plan)}
                            className="px-3 py-1.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold transition flex items-center gap-1"
                            title="Permanently Delete Tier"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => promptArchivePlan(plan)}
                          className="px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 text-stone-600 text-xs font-bold transition flex items-center gap-1.5"
                          title="Archive Tier"
                        >
                          <Archive className="w-3.5 h-3.5 text-stone-500" />
                          <span>Archive</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE / EDIT TIER MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#20050A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-amber-400" />
                <h3 className="font-black text-base">
                  {editingPlan ? `Edit Tier: ${editingPlan.name}` : 'Create New Membership Tier'}
                </h3>
              </div>
              <button onClick={() => setShowModal(false)} className="text-white/80 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSavePlan} className="p-6 overflow-y-auto space-y-4 flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Tier Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. VIP Gold Tier"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Plan Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. VIP-GOLD"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 uppercase focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="Summary of benefits..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Validity (Days) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Included Hours</label>
                  <input
                    type="number"
                    min="0"
                    value={includedHours}
                    onChange={(e) => setIncludedHours(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Included Mins</label>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={includedMinutes}
                    onChange={(e) => setIncludedMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Wallet Credit (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={walletAmount}
                    onChange={(e) => setWalletAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Gaming Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={discountPercentage}
                    onChange={(e) => setDiscountPercentage(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Cafe Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={cafeDiscountPercentage}
                    onChange={(e) => setCafeDiscountPercentage(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Bonus Points</label>
                  <input
                    type="number"
                    min="0"
                    value={bonusPoints}
                    onChange={(e) => setBonusPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs font-bold text-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Special Terms / Rules</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Valid only on weekdays before 6PM"
                  value={specialConditions}
                  onChange={(e) => setSpecialConditions(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs text-stone-800"
                />
              </div>

              <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow transition disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingPlan ? 'Update Tier' : 'Create Tier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PLAN USAGE MODAL */}
      {viewingUsagePlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-[#20050A] text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] text-amber-300 font-bold uppercase tracking-wider">Tier Usage Ledger</span>
                <h3 className="font-black text-base">{viewingUsagePlan.name} ({viewingUsagePlan.code})</h3>
              </div>
              <button onClick={() => setViewingUsagePlan(null)} className="text-white/80 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {loadingUsage ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-[#84353F]" />
                  <span>Loading enrolled members...</span>
                </div>
              ) : usageMembers.length === 0 ? (
                <div className="py-12 text-center text-stone-400 text-xs">
                  No members have enrolled in this tier yet.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-stone-600 mb-2">
                    Enrolled Members ({usageMembers.length})
                  </div>
                  {usageMembers.map((m) => (
                    <div key={m.id} className="p-3 rounded-2xl bg-[#FAF7F7] border border-stone-200/80 flex items-center justify-between">
                      <div>
                        <div className="font-black text-xs text-[#2E070F]">{m.name}</div>
                        <div className="text-[11px] text-stone-500 font-medium">
                          {m.phone} • Enrolled: {m.start_date} to {m.expiry_date}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                        }`}>
                          {m.status}
                        </span>
                        <div className="text-[10px] text-stone-400 font-mono mt-0.5">
                          ₹{m.price_paid}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 py-3 bg-stone-50 border-t border-stone-200 flex justify-end">
              <button
                onClick={() => setViewingUsagePlan(null)}
                className="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold rounded-xl text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARCHIVE TIER CONFIRMATION MODAL */}
      {archiveCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center flex-shrink-0">
                <Archive className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base text-[#2E070F]">Archive Membership Tier?</h3>
                <p className="text-xs font-semibold text-stone-500">
                  {archiveCandidate.name} <span className="font-mono text-stone-400">({archiveCandidate.code})</span>
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-900 leading-relaxed font-medium">
              Archive this membership tier? It will no longer be available for new member enrollments, but existing historical records will be preserved.
            </div>

            <div className="space-y-1.5 text-[11px] text-stone-500 px-1">
              <p className="flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
                <span>Existing members currently on this tier will retain full access until expiration.</span>
              </p>
              <p className="flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
                <span>You can restore this tier back to Active at any time from the Archived Tiers tab.</span>
              </p>
            </div>

            {archiveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{archiveError}</span>
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setArchiveCandidate(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmArchive}
                disabled={isArchiving}
                className="flex-1 py-2.5 rounded-xl bg-[#20050A] hover:bg-[#350812] text-white text-xs font-black shadow transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Archive className="w-3.5 h-3.5 text-amber-400" />
                <span>{isArchiving ? 'Archiving...' : 'Archive Tier'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERMANENT DELETE TIER CONFIRMATION MODAL */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700 flex-shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base text-[#2E070F]">Delete Tier Permanently?</h3>
                <p className="text-xs font-semibold text-stone-500">
                  {deleteCandidate.name} <span className="font-mono text-stone-400">({deleteCandidate.code})</span>
                </p>
              </div>
            </div>

            {Number(deleteCandidate.total_enrolled || 0) > 0 ? (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 leading-relaxed font-medium space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>Historical Member Usage Detected ({deleteCandidate.total_enrolled} enrolled)</span>
                </div>
                <p>
                  This tier has existing member subscriptions. To safeguard customer billing history, financial ledgers, and past invoice records, permanent deletion will retire this tier completely from the catalog while keeping historical references 100% intact.
                </p>
              </div>
            ) : (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 leading-relaxed font-medium">
                This tier has zero member subscriptions. Confirming will permanently remove this tier from the system catalog.
              </div>
            )}

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePermanentDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black shadow transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Deleting...' : 'Delete Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
