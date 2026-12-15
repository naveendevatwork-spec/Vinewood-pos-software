import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  RefreshCw,
  Clock,
  Wallet,
  Sparkles,
  Award,
  MoreVertical,
  ChevronRight,
  Archive,
  RotateCcw,
  Trash2,
  AlertTriangle,
  SlidersHorizontal,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Calendar
} from 'lucide-react';
import { MembershipPlan } from '../../types';
import { apiFetch } from '../../utils/api';
import { AddMemberStepperModal } from './AddMemberStepperModal';
import { MemberProfileModal } from './MemberProfileModal';
import { AdjustBalanceModal } from './AdjustBalanceModal';

export const MembersView: React.FC = () => {
  // Members state
  const [members, setMembers] = useState<any[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'ARCHIVED'>('ALL');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [profileMemberId, setProfileMemberId] = useState<number | null>(null);
  const [adjustMember, setAdjustMember] = useState<any | null>(null);

  // Permanent Delete modal state
  const [deleteCandidate, setDeleteCandidate] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Fetch plans
  const fetchPlans = async () => {
    try {
      const res = await fetch('/api/memberships/plans?includeArchived=true');
      const data = await res.json();
      if (data.success && data.plans) {
        setPlans(data.plans);
      }
    } catch (e) {
      console.error('Error fetching plans:', e);
    }
  };

  // Fetch members (only registered members with membership subscriptions)
  const fetchMembers = async () => {
    setLoading(true);
    try {
      let url = `/api/customers?status=${statusFilter}&members_only=true`;
      if (searchQuery.trim()) {
        url += `&query=${encodeURIComponent(searchQuery.trim())}`;
      }

      const res = await apiFetch(url);
      const data = await res.json();
      if (data.success && data.customers) {
        setMembers(data.customers);
      }
    } catch (err) {
      console.error('Error loading members:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [statusFilter, searchQuery]);

  // Handle Archive / Restore toggle
  const handleArchiveToggle = async (member: any) => {
    try {
      const res = await apiFetch(`/api/customers/${member.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        fetchMembers();
      }
    } catch (err) {
      console.error('Archive error:', err);
    }
  };

  // Handle Permanent Delete
  const handlePermanentDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await apiFetch(`/api/customers/${deleteCandidate.id}/permanent`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to permanently delete member.');

      setDeleteCandidate(null);
      fetchMembers();
    } catch (err: any) {
      setDeleteError(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Status badge helper
  const renderStatusBadge = (m: any) => {
    if (m.is_archived) {
      return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-stone-200 text-stone-700">ARCHIVED</span>;
    }
    if (!m.membership_expiry) {
      return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-stone-100 text-stone-600">NO PLAN</span>;
    }
    const expiry = new Date(m.membership_expiry);
    const today = new Date();
    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">EXPIRED</span>;
    }
    if (diffDays <= 7) {
      return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900">EXPIRING ({diffDays}d)</span>;
    }
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900">ACTIVE</span>;
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#FAF7F7] text-stone-900 overflow-hidden font-sans">
      
      {/* Top Header */}
      <div className="p-6 bg-white border-b border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#20050A] text-amber-400 flex items-center justify-center shadow-inner">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#2E070F] tracking-tight">Members Directory</h1>
              <p className="text-xs text-stone-500 font-medium">
                Customer membership management, playtime balances & profiles
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => fetchMembers()}
            className="p-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 transition"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black tracking-wide shadow-md transition flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4 text-amber-400" />
            <span>+ ADD MEMBER</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-[#FAF7F7] border-b border-stone-200/80 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, phone, member ID, or tier..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto bg-stone-100 p-1 rounded-2xl border border-stone-200">
          {(
            [
              { id: 'ALL', label: 'All Members' },
              { id: 'ACTIVE', label: 'Active' },
              { id: 'EXPIRING', label: 'Expiring Soon' },
              { id: 'EXPIRED', label: 'Expired' },
              { id: 'ARCHIVED', label: 'Archived' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-[#2E070F] shadow-sm font-black'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Members Grid / Table Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3 text-[#84353F]">
            <RefreshCw className="w-8 h-8 animate-spin" />
            <p className="text-xs font-bold uppercase tracking-wider">Loading Members Directory...</p>
          </div>
        ) : members.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white rounded-3xl border border-stone-200 shadow-sm max-w-xl mx-auto mt-8">
            <Users className="w-12 h-12 text-stone-300 mb-3" />
            <h3 className="text-base font-black text-stone-800">No Members Found</h3>
            <p className="text-xs text-stone-500 max-w-sm mt-1 mb-5">
              {searchQuery
                ? `No members match your search "${searchQuery}".`
                : statusFilter === 'ARCHIVED'
                ? 'No archived members currently.'
                : 'There are no members in this view. Click below to enroll your first member!'}
            </p>
            {statusFilter !== 'ARCHIVED' && (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="px-5 py-2.5 bg-[#20050A] text-white rounded-xl text-xs font-black shadow hover:bg-[#320812] transition flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4 text-amber-400" />
                <span>+ ADD MEMBER</span>
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-stone-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F7] text-stone-600 uppercase font-black text-[10px] tracking-wider border-b border-stone-200">
                  <tr>
                    <th className="px-5 py-3.5">Member</th>
                    <th className="px-5 py-3.5">ID & Contact</th>
                    <th className="px-5 py-3.5">Membership Tier</th>
                    <th className="px-5 py-3.5">Playtime Left</th>
                    <th className="px-5 py-3.5">Wallet & Points</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-stone-800 font-medium">
                  {members.map((m) => (
                    <tr
                      key={m.id}
                      className="hover:bg-amber-50/30 transition-colors group cursor-pointer"
                      onClick={() => setProfileMemberId(m.id)}
                    >
                      {/* Name & Avatar */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-2xl bg-[#20050A] text-amber-300 font-black flex items-center justify-center text-xs shadow-sm flex-shrink-0">
                            {m.name?.charAt(0)?.toUpperCase() || 'M'}
                          </div>
                          <div>
                            <div className="font-black text-sm text-[#2E070F] group-hover:text-[#84353F] transition-colors">
                              {m.name}
                            </div>
                            <div className="text-[10px] text-stone-400 flex items-center gap-1.5 mt-0.5">
                              {m.gender && <span>{m.gender}</span>}
                              {m.total_visits > 0 && <span>• {m.total_visits} visits</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* ID & Contact */}
                      <td className="px-5 py-3.5">
                        <div className="font-mono text-xs font-bold text-stone-700">
                          #VW-{String(m.id).padStart(4, '0')}
                        </div>
                        <div className="text-xs text-stone-500 mt-0.5">{m.phone || 'No Phone'}</div>
                      </td>

                      {/* Tier */}
                      <td className="px-5 py-3.5">
                        {m.membership_name ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300/60 flex items-center gap-1">
                              <Award className="w-3 h-3 text-amber-600" />
                              {m.membership_name}
                            </span>
                            {m.membership_expiry && (
                              <span className="text-[10px] text-stone-400 font-medium">
                                Exp: {m.membership_expiry}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-400 text-xs italic">None</span>
                        )}
                      </td>

                      {/* Playtime */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 font-mono font-bold text-[#84353F] text-xs">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          <span>
                            {m.remaining_hours || 0}h {m.remaining_minutes || 0}m
                          </span>
                        </div>
                      </td>

                      {/* Wallet & Points */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 text-emerald-700 font-bold font-mono text-xs">
                            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                            <span>₹{Number(m.wallet_balance || 0).toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex items-center gap-1 text-amber-600 font-bold font-mono text-xs">
                            <Sparkles className="w-3 h-3 text-amber-500" />
                            <span>{m.points_balance || 0}</span>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-3.5">
                        {renderStatusBadge(m)}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setProfileMemberId(m.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#2E070F] font-bold text-xs transition"
                            title="Open Profile"
                          >
                            Profile
                          </button>

                          <button
                            onClick={() => setAdjustMember(m)}
                            className="p-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-600 transition"
                            title="Adjust Balance"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {m.is_archived ? (
                            <>
                              <button
                                onClick={() => handleArchiveToggle(m)}
                                className="p-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition"
                                title="Restore Member"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteCandidate(m)}
                                className="p-1.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 transition"
                                title="Delete Permanently"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => handleArchiveToggle(m)}
                              className="p-1.5 rounded-xl border border-stone-200 hover:bg-rose-50 hover:text-rose-700 text-stone-400 transition"
                              title="Archive Member"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom summary bar */}
            <div className="px-6 py-3 bg-[#FAF7F7] border-t border-stone-200 flex items-center justify-between text-xs text-stone-500 font-medium">
              <span>Showing {members.length} members</span>
              <span>Vinewood Member Ledger Active</span>
            </div>
          </div>
        )}
      </div>

      {/* 5-STEP ADD MEMBER MODAL */}
      <AddMemberStepperModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        plans={plans}
        onMemberCreated={(newMemberId) => {
          setIsAddModalOpen(false);
          fetchMembers();
          setProfileMemberId(newMemberId);
        }}
      />

      {/* MEMBER PROFILE MODAL */}
      <MemberProfileModal
        isOpen={!!profileMemberId}
        onClose={() => setProfileMemberId(null)}
        memberId={profileMemberId}
        onRefresh={() => fetchMembers()}
        plans={plans}
      />

      {/* ADJUST BALANCE MODAL */}
      {adjustMember && (
        <AdjustBalanceModal
          isOpen={!!adjustMember}
          onClose={() => setAdjustMember(null)}
          member={adjustMember}
          onSuccess={() => {
            setAdjustMember(null);
            fetchMembers();
          }}
        />
      )}

      {/* PERMANENT DELETE CONFIRMATION MODAL */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center gap-3 text-rose-700">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-rose-700" />
              </div>
              <div>
                <h3 className="font-black text-base text-stone-900">Permanently Delete Member?</h3>
                <p className="text-xs text-stone-500">Irreversible Action</p>
              </div>
            </div>

            <div className="p-4 bg-rose-50 rounded-2xl border border-rose-100 text-xs text-rose-900 space-y-2">
              <p className="font-bold">
                You are about to permanently delete <span className="underline">{deleteCandidate.name}</span> (#VW-{String(deleteCandidate.id).padStart(4, '0')}).
              </p>
              <p className="text-rose-700 leading-relaxed">
                If this member has past billing or session records, their personal details (phone, email, name) will be anonymized to preserve financial books and tax audits. If they have no records, they will be completely erased.
              </p>
            </div>

            {deleteError && (
              <div className="p-3 bg-red-100 text-red-800 rounded-xl text-xs font-semibold">
                {deleteError}
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePermanentDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shadow disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Permanent Deletion'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
