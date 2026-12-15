import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  User,
  Phone,
  Mail,
  Users,
  UserPlus,
  Check,
  Search,
  Award,
  Sparkles,
  Clock,
  Wallet
} from 'lucide-react';
import { Customer } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSelectCustomer: (customer: Customer) => void;
  onCustomerCreated?: (customer: Customer) => void;
}

export const AddCustomerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSelectCustomer,
  onCustomerCreated
}) => {
  // Tabs: 'NEW_CUSTOMER' (default as per UI reference) or 'MEMBERS'
  const [activeTab, setActiveTab] = useState<'NEW_CUSTOMER' | 'MEMBERS'>('NEW_CUSTOMER');

  // Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Live Matching Existing Customers State
  const [matchingCustomers, setMatchingCustomers] = useState<Customer[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<Customer | null>(null);
  const [isMatchingLoading, setIsMatchingLoading] = useState(false);
  const matchDebounceRef = useRef<any>(null);

  // Members Tab State (strictly registered members only)
  const [members, setMembers] = useState<Customer[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);

  // Reset modal state when opened
  useEffect(() => {
    if (isOpen) {
      setActiveTab('NEW_CUSTOMER');
      setFullName('');
      setPhone('');
      setEmail('');
      setFormError('');
      setSelectedMatch(null);
      setMatchingCustomers([]);
      setMemberSearch('');
    }
  }, [isOpen]);

  // Live search matching customers when typing name or phone in New Customer tab
  useEffect(() => {
    if (!isOpen || activeTab !== 'NEW_CUSTOMER') return;

    if (matchDebounceRef.current) {
      clearTimeout(matchDebounceRef.current);
    }

    const queryTerm = fullName.trim() || phone.trim();

    if (queryTerm.length < 2) {
      setMatchingCustomers([]);
      setIsMatchingLoading(false);
      return;
    }

    matchDebounceRef.current = setTimeout(async () => {
      setIsMatchingLoading(true);
      try {
        const cleanPhone = phone.replace(/[\s\-\+]/g, '');
        // Search by query term (matches name, phone, or email)
        const res = await fetch(`/api/customers?query=${encodeURIComponent(queryTerm)}&limit=6`);
        const data = await res.json();

        if (data.success && Array.isArray(data.customers)) {
          let list: Customer[] = data.customers;

          // If phone was entered, prioritize exact or partial phone matches
          if (cleanPhone.length >= 3) {
            list = list.sort((a, b) => {
              const aPhone = (a.phone || '').replace(/[\s\-\+]/g, '');
              const bPhone = (b.phone || '').replace(/[\s\-\+]/g, '');
              const aMatch = aPhone.includes(cleanPhone) ? 1 : 0;
              const bMatch = bPhone.includes(cleanPhone) ? 1 : 0;
              return bMatch - aMatch;
            });
          }

          setMatchingCustomers(list);

          // If the user hasn't manually picked a match, but the entered phone matches an existing customer exactly
          if (!selectedMatch && cleanPhone.length >= 7) {
            const exactPhoneMatch = list.find(c => (c.phone || '').replace(/[\s\-\+]/g, '').endsWith(cleanPhone));
            if (exactPhoneMatch) {
              setSelectedMatch(exactPhoneMatch);
            }
          }
        } else {
          setMatchingCustomers([]);
        }
      } catch (err) {
        console.error('Error during live matching:', err);
        setMatchingCustomers([]);
      } finally {
        setIsMatchingLoading(false);
      }
    }, 250);

    return () => {
      if (matchDebounceRef.current) clearTimeout(matchDebounceRef.current);
    };
  }, [fullName, phone, isOpen, activeTab]);

  // Fetch actual registered members when switching to Members tab
  useEffect(() => {
    if (!isOpen || activeTab !== 'MEMBERS') return;

    const fetchMembers = async () => {
      setIsLoadingMembers(true);
      try {
        let url = '/api/customers?members_only=true&limit=50';
        if (memberSearch.trim()) {
          url += `&query=${encodeURIComponent(memberSearch.trim())}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        if (data.success && Array.isArray(data.customers)) {
          setMembers(data.customers);
        } else {
          setMembers([]);
        }
      } catch (err) {
        console.error('Error fetching members:', err);
        setMembers([]);
      } finally {
        setIsLoadingMembers(false);
      }
    };

    const timer = setTimeout(fetchMembers, memberSearch ? 200 : 0);
    return () => clearTimeout(timer);
  }, [activeTab, memberSearch, isOpen]);

  // Handle selecting a suggested existing customer
  const handleSelectMatchingCustomer = (customer: Customer) => {
    setSelectedMatch(customer);
    setFullName(customer.name);
    setPhone(customer.phone || '');
    setEmail(customer.email || '');
    setFormError('');
  };

  // Submit / Save & Attach to Bill
  const handleSaveAndAttach = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');

    // If an existing customer was selected from the recommendation list
    if (selectedMatch) {
      onSelectCustomer(selectedMatch);
      onClose();
      return;
    }

    if (!fullName.trim()) {
      setFormError('Customer full name is required');
      return;
    }

    setIsSubmitting(true);
    try {
      // Create or retrieve customer with return_existing flag to prevent duplicate creation
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          return_existing: true
        })
      });

      const data = await res.json();
      if (data.success && (data.customer || data.customerId)) {
        const attachedCustomer: Customer = {
          id: data.customer?.id || data.customerId,
          name: data.customer?.name || fullName.trim(),
          phone: data.customer?.phone || phone.trim() || undefined,
          email: email.trim() || undefined,
          total_visits: data.isExisting ? (data.customer?.total_visits || 1) : 1,
          lifetime_spend: data.customer?.lifetime_spend || 0,
          points_balance: data.customer?.points_balance || 0
        };

        if (onCustomerCreated && !data.isExisting) {
          onCustomerCreated(attachedCustomer);
        }
        onSelectCustomer(attachedCustomer);
        onClose();
      } else {
        setFormError(data.error || 'Failed to attach customer');
      }
    } catch (err: any) {
      setFormError(err.message || 'Error communicating with server');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const hasMatches = activeTab === 'NEW_CUSTOMER' && matchingCustomers.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn select-none">
      <div
        className={`w-full ${
          hasMatches ? 'max-w-2xl' : 'max-w-lg'
        } bg-[#20050A] border border-[#52131D]/80 rounded-[32px] shadow-2xl overflow-hidden text-white flex flex-col p-6 sm:p-7 transition-all duration-300`}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-[#84353F]/40 border border-[#84353F]/60 flex items-center justify-center text-white shrink-0 shadow-inner">
              <User className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-extrabold text-base tracking-tight text-white">Attach Customer to Bill</h3>
              <p className="text-xs text-rose-200/70 font-medium">Auto-detects members by name or mobile number</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Centered Top Tabs (Members vs + New Customer) */}
        <div className="flex items-center justify-center gap-3 my-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('MEMBERS');
              setFormError('');
            }}
            className={`px-5 sm:px-6 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'MEMBERS'
                ? 'bg-[#84353F] text-white shadow-lg border border-[#84353F]'
                : 'bg-black/30 border border-white/15 text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Members</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('NEW_CUSTOMER');
              setFormError('');
            }}
            className={`px-5 sm:px-6 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'NEW_CUSTOMER'
                ? 'bg-[#84353F] text-white shadow-lg border border-[#84353F]'
                : 'bg-black/30 border border-white/15 text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>+ New Customer</span>
          </button>
        </div>

        {/* TAB 1: NEW CUSTOMER WITH LIVE MATCHING SUGGESTIONS */}
        {activeTab === 'NEW_CUSTOMER' && (
          <form onSubmit={handleSaveAndAttach} className="space-y-4">
            <div className={`grid grid-cols-1 ${hasMatches ? 'md:grid-cols-12 gap-5' : ''} items-start`}>
              {/* Left Column: Form Fields */}
              <div className={`${hasMatches ? 'md:col-span-7' : 'w-full'} space-y-3.5`}>
                {/* Full Name */}
                <div>
                  <label className="text-xs font-bold text-white/90 block mb-1.5">
                    Full Name *
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-white/40 absolute left-3.5 pointer-events-none" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={e => {
                        setFullName(e.target.value);
                        if (selectedMatch && selectedMatch.name !== e.target.value) {
                          setSelectedMatch(null);
                        }
                      }}
                      placeholder="e.g. Rahul Sharma"
                      autoFocus
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-black/40 border border-[#52131D] focus:border-rose-400 text-white text-xs sm:text-sm placeholder-white/30 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                {/* Phone Number */}
                <div>
                  <label className="text-xs font-bold text-white/90 block mb-1.5">
                    Phone Number (Optional)
                  </label>
                  <div className="relative flex items-center">
                    <Phone className="w-4 h-4 text-white/40 absolute left-3.5 pointer-events-none" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={e => {
                        setPhone(e.target.value);
                        if (selectedMatch && selectedMatch.phone !== e.target.value) {
                          setSelectedMatch(null);
                        }
                      }}
                      placeholder="e.g. 9876543210"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-black/40 border border-[#52131D] focus:border-rose-400 text-white text-xs sm:text-sm placeholder-white/30 focus:outline-none transition-colors font-mono"
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div>
                  <label className="text-xs font-bold text-white/90 block mb-1.5">
                    Email Address (Optional)
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-white/40 absolute left-3.5 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="rahul@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-black/40 border border-[#52131D] focus:border-rose-400 text-white text-xs sm:text-sm placeholder-white/30 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                {/* Selected Match Confirmation Badge */}
                {selectedMatch && (
                  <div className="p-2.5 rounded-xl bg-[#84353F]/40 border border-rose-400/50 flex items-center justify-between text-xs animate-fadeIn">
                    <div className="flex items-center space-x-2">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <span className="font-bold text-white">Existing Customer Selected</span>
                        <div className="text-[11px] text-rose-200/80">
                          {selectedMatch.name} {selectedMatch.phone ? `• ${selectedMatch.phone}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedMatch(null)}
                      className="text-[11px] text-rose-300 hover:text-white underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}

                {/* Form Error Message */}
                {formError && (
                  <div className="text-xs text-rose-300 bg-rose-950/60 p-2.5 rounded-xl border border-rose-500/40">
                    {formError}
                  </div>
                )}
              </div>

              {/* Right Column: Matching Customers Live Recommendations */}
              {hasMatches && (
                <div className="md:col-span-5 flex flex-col space-y-2 mt-2 md:mt-0 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-white/10 md:pl-5 animate-fadeIn">
                  <div className="flex items-center justify-between text-xs font-bold text-white/90 mb-1">
                    <div className="flex items-center space-x-1.5">
                      <User className="w-3.5 h-3.5 text-rose-300" />
                      <span>Matching Customers</span>
                    </div>
                    <span className="bg-[#84353F] text-white font-mono font-bold px-2 py-0.5 rounded-full text-[11px]">
                      {matchingCustomers.length}
                    </span>
                  </div>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 custom-scroll">
                    {matchingCustomers.map(match => {
                      const isSelected = selectedMatch?.id === match.id;
                      return (
                        <div
                          key={match.id}
                          onClick={() => handleSelectMatchingCustomer(match)}
                          className={`p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center space-x-3 ${
                            isSelected
                              ? 'bg-[#84353F]/80 border-rose-300 ring-2 ring-rose-400/50 shadow-md'
                              : 'bg-black/30 hover:bg-[#84353F]/30 border-[#52131D] hover:border-rose-400/60'
                          }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-white text-[#84353F]' : 'bg-white/10 text-white/80'
                            }`}
                          >
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-xs text-white truncate">{match.name}</div>
                            <div className="text-[11px] text-rose-200/70 font-mono mt-0.5 truncate">
                              {match.phone || 'No phone'}
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 mt-5">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-2xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-lg flex items-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{selectedMatch ? 'Attach Selected Customer' : 'Save & Attach to Bill'}</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: REGISTERED MEMBERS ONLY */}
        {activeTab === 'MEMBERS' && (
          <div className="space-y-4">
            {/* Member Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={memberSearch}
                onChange={e => setMemberSearch(e.target.value)}
                placeholder="Search registered members by name, phone, member ID..."
                autoFocus
                className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-black/40 border border-[#52131D] focus:border-rose-400 text-white text-xs sm:text-sm placeholder-white/30 focus:outline-none transition-colors"
              />
            </div>

            {/* Members Directory List */}
            <div className="max-h-[300px] overflow-y-auto pr-1 space-y-2.5 custom-scroll">
              {isLoadingMembers ? (
                <div className="py-12 text-center text-rose-200/60 text-xs">Loading registered members...</div>
              ) : members.length === 0 ? (
                <div className="py-12 text-center text-white/70 space-y-2">
                  <Award className="w-10 h-10 text-stone-500 mx-auto opacity-40" />
                  <p className="font-bold text-sm text-white">No Registered Members Found</p>
                  <p className="text-xs text-rose-200/60 max-w-xs mx-auto">
                    {memberSearch
                      ? `No member profiles match "${memberSearch}".`
                      : 'General walk-in customers are not members. Enroll genuine members with membership plans in the Members Directory.'}
                  </p>
                </div>
              ) : (
                members.map(member => (
                  <div
                    key={member.id}
                    onClick={() => {
                      onSelectCustomer(member);
                      onClose();
                    }}
                    className="p-3.5 rounded-2xl bg-black/30 hover:bg-[#84353F]/40 border border-[#52131D] hover:border-rose-300 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-[#84353F] text-amber-300 font-black flex items-center justify-center text-sm shadow-sm shrink-0">
                        {member.name?.charAt(0)?.toUpperCase() || 'M'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-sm text-white truncate">{member.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300/60 flex items-center gap-1 shrink-0">
                            <Award className="w-3 h-3 text-amber-600" />
                            {member.membership_name || 'Member'}
                          </span>
                        </div>
                        <div className="flex items-center space-x-3 text-[11px] text-rose-200/70 font-mono mt-1">
                          <span>#VW-{String(member.id).padStart(4, '0')}</span>
                          {member.phone && <span>• {member.phone}</span>}
                        </div>
                      </div>
                    </div>

                    {/* Member Privileges Summary */}
                    <div className="text-right shrink-0 flex flex-col items-end text-xs">
                      {member.member_cafe_discount ? (
                        <span className="text-[11px] font-bold text-emerald-400">
                          {member.member_cafe_discount}% Cafe Discount
                        </span>
                      ) : member.member_discount ? (
                        <span className="text-[11px] font-bold text-emerald-400">
                          {member.member_discount}% Member Discount
                        </span>
                      ) : null}
                      <span className="text-[10px] text-amber-400/90 font-mono mt-0.5 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-400" />
                        {member.points_balance || 0} pts
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
