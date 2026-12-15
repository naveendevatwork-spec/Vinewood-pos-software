import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Award,
  User,
  Phone,
  Mail,
  Calendar,
  Wallet,
  Clock,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Search,
  CreditCard,
  Banknote,
  QrCode,
  AlertCircle,
  CheckCircle2,
  Tag,
  ShieldCheck
} from 'lucide-react';
import { MembershipPlan, Customer } from '../../types';
import { apiFetch } from '../../utils/api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  plans: MembershipPlan[];
  onMemberCreated: (memberId: number) => void;
}

export const AddMemberStepperModal: React.FC<Props> = ({
  isOpen,
  onClose,
  plans,
  onMemberCreated
}) => {
  // Stepper step (1 to 5)
  const [step, setStep] = useState<number>(1);

  // Step 1: Member Info
  const [existingSearch, setExistingSearch] = useState('');
  const [existingCustomers, setExistingCustomers] = useState<any[]>([]);
  const [selectedExistingCustomer, setSelectedExistingCustomer] = useState<any | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
  const [notes, setNotes] = useState('');

  // Step 2: Tier Selection
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [showComparison, setShowComparison] = useState<boolean>(false);

  // Step 3: Details Calculation & Customization
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [customPrice, setCustomPrice] = useState<number>(0);
  const [customHours, setCustomHours] = useState<number>(0);
  const [customMinutes, setCustomMinutes] = useState<number>(0);
  const [customWallet, setCustomWallet] = useState<number>(0);

  // Step 4: Payment
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CASH' | 'CARD' | 'OTHER'>('UPI');
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'PENDING' | 'PARTIALLY_PAID'>('PAID');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [activationNotes, setActivationNotes] = useState('');

  // Status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filter only active tiers
  const activePlans = plans.filter(p => !p.is_archived);

  // Reset state on open
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setExistingSearch('');
      setSelectedExistingCustomer(null);
      setName('');
      setPhone('');
      setEmail('');
      setDob('');
      setGender('');
      setNotes('');
      setSelectedPlanId(activePlans[0]?.id || null);
      setStartDate(new Date().toISOString().split('T')[0]);
      setPaymentMethod('UPI');
      setPaymentStatus('PAID');
      setDiscountAmount(0);
      setActivationNotes('');
      setErrorMessage(null);
    }
  }, [isOpen]);

  // Search existing customers
  useEffect(() => {
    if (existingSearch.trim().length >= 2) {
      const term = encodeURIComponent(existingSearch.trim());
      fetch(`/api/customers?query=${term}&limit=5`)
        .then(r => r.json())
        .then(data => {
          if (data.success) {
            setExistingCustomers(data.customers || []);
          }
        })
        .catch(() => {});
    } else {
      setExistingCustomers([]);
    }
  }, [existingSearch]);

  // When a plan is chosen, populate default calculations for Step 3
  const selectedPlan = activePlans.find(p => p.id === selectedPlanId);

  useEffect(() => {
    if (selectedPlan) {
      setCustomPrice(selectedPlan.price);
      setCustomHours(Number(selectedPlan.included_hours) || 0);
      setCustomMinutes(Number(selectedPlan.included_minutes) || 0);
      setCustomWallet(Number(selectedPlan.wallet_amount) || 0);
    }
  }, [selectedPlanId]);

  if (!isOpen) return null;

  // Compute expiry date
  const computeExpiryDate = () => {
    if (!selectedPlan) return '';
    const d = new Date(startDate || new Date().toISOString().split('T')[0]);
    d.setDate(d.getDate() + (selectedPlan.duration_days || 30));
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const finalAmount = Math.max(0, customPrice - discountAmount);

  // Select an existing customer
  const handlePickExisting = (cust: any) => {
    setSelectedExistingCustomer(cust);
    setName(cust.name || '');
    setPhone(cust.phone || '');
    setEmail(cust.email || '');
    setDob(cust.date_of_birth || '');
    setGender(cust.gender || '');
    setNotes(cust.notes || '');
    setExistingSearch('');
    setExistingCustomers([]);
  };

  const handleClearExisting = () => {
    setSelectedExistingCustomer(null);
    setName('');
    setPhone('');
    setEmail('');
    setDob('');
    setGender('');
    setNotes('');
  };

  // Submit enrollment
  const handleFinalSubmit = async () => {
    if (!selectedPlanId) {
      setErrorMessage('Please choose a membership tier.');
      setStep(2);
      return;
    }
    if (!name.trim() || !phone.trim()) {
      setErrorMessage('Member name and phone number are required.');
      setStep(1);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const payload = {
        customerId: selectedExistingCustomer?.id || null,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        date_of_birth: dob || null,
        gender: gender || null,
        notes: notes.trim() || null,

        membershipId: selectedPlanId,
        startDate,
        customPricePaid: finalAmount,
        customHours,
        customMinutes,
        customWallet,

        paymentMethod,
        paymentStatus,
        activationNotes: activationNotes.trim() || `Enrolled in ${selectedPlan?.name}`
      };

      const res = await apiFetch('/api/memberships/enroll', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data.success) {
        onMemberCreated(data.customerId);
        onClose();
      } else {
        setErrorMessage(data.error || 'Failed to enroll member.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 animate-fadeIn">
      <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[36px] w-full max-w-4xl shadow-2xl border border-white/80 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Top Stepper Header */}
        <div className="p-6 bg-gradient-to-r from-[#20050A] via-[#380B12] to-[#20050A] text-white flex flex-col gap-4 border-b border-[#4A1620]">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-[#84353F] border border-white/20 flex items-center justify-center shadow-md">
                <Award className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <span>Add New Member</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Step {step} of 5
                  </span>
                </h3>
                <span className="text-xs text-rose-200/70 font-medium">
                  Enroll a customer into a VINEWOOD VIP membership tier
                </span>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Stepper Progress Bar */}
          <div className="grid grid-cols-5 gap-2 pt-2">
            {[
              { num: 1, label: '01 Member' },
              { num: 2, label: '02 Tier' },
              { num: 3, label: '03 Details' },
              { num: 4, label: '04 Payment' },
              { num: 5, label: '05 Confirm' }
            ].map(s => {
              const isPast = step > s.num;
              const isCurrent = step === s.num;
              return (
                <div key={s.num} className="flex flex-col space-y-1">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      isPast
                        ? 'bg-emerald-400'
                        : isCurrent
                        ? 'bg-amber-400'
                        : 'bg-white/20'
                    }`}
                  />
                  <span
                    className={`text-[10px] font-black tracking-wider uppercase truncate ${
                      isCurrent
                        ? 'text-amber-300'
                        : isPast
                        ? 'text-emerald-300'
                        : 'text-white/40'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Stepper Body Container */}
        <div className="flex-1 overflow-y-auto p-6 custom-scroll space-y-6">
          
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 1: MEMBER DETAILS & EXISTING SEARCH                  */}
          {/* ========================================================= */}
          {step === 1 && (
            <div className="space-y-5 animate-fadeIn">
              
              {/* Existing Customer Quick Search */}
              <div className="p-4 bg-white rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-[#6A1622] flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5" />
                    <span>Search Existing Customer</span>
                  </span>
                  <span className="text-[10px] text-gray-500 font-medium">
                    Prevent accidental duplicate records
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search by phone number or name to enroll an existing guest..."
                    value={existingSearch}
                    onChange={e => setExistingSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-[#FAF7F7] border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                  />
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                </div>

                {/* Autocomplete Dropdown */}
                {existingCustomers.length > 0 && (
                  <div className="p-2 bg-white rounded-xl border border-gray-300 shadow-lg space-y-1.5">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2">
                      Matching Guests Found
                    </span>
                    {existingCustomers.map(c => (
                      <div
                        key={c.id}
                        onClick={() => handlePickExisting(c)}
                        className="p-2.5 rounded-lg hover:bg-rose-50 border border-transparent hover:border-rose-200 flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <div>
                          <span className="text-xs font-black text-[#2E070F] block">{c.name}</span>
                          <span className="text-[10px] font-mono text-gray-500">{c.phone || 'No phone'}</span>
                        </div>
                        <button
                          type="button"
                          className="px-2.5 py-1 rounded-md bg-[#84353F] text-white text-[10px] font-bold"
                        >
                          Enroll This Guest
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Selected existing customer pill */}
                {selectedExistingCustomer && (
                  <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-900">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>
                        Enrolling existing guest: <strong>{selectedExistingCustomer.name}</strong> ({selectedExistingCustomer.phone})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearExisting}
                      className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      Clear &amp; Create New
                    </button>
                  </div>
                )}
              </div>

              {/* Member Form Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="e.g. Rahul Sharma"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                      required
                    />
                    <User className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Phone Number *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="e.g. +91 98765 43210"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                      required
                    />
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Email Address (Optional)
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      placeholder="e.g. rahul@example.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                    />
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Date of Birth (Optional)
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={dob}
                      onChange={e => setDob(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                    />
                    <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    Gender (Optional)
                  </label>
                  <select
                    value={gender}
                    onChange={e => setGender(e.target.value as any)}
                    className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                  >
                    <option value="">Prefer not to say</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1">
                    VIP Notes / Preferences (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. VIP tournament finalist, prefers PS5 lounge..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                  />
                </div>
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 2: CHOOSE MEMBERSHIP TIER (REQUIRED)                 */}
          {/* ========================================================= */}
          {step === 2 && (
            <div className="space-y-4 animate-fadeIn">
              
              <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                <div>
                  <h4 className="text-sm font-black text-[#2E070F]">
                    Select a Membership Tier for {name || 'the Member'} *
                  </h4>
                  <p className="text-xs text-gray-500">
                    Staff must choose one active tier to enroll this person
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowComparison(!showComparison)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-300 text-xs font-bold text-gray-700 shadow-xs flex items-center space-x-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{showComparison ? 'Card View' : 'Compare Tiers'}</span>
                </button>
              </div>

              {/* Comparison Table View */}
              {showComparison ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-4 overflow-x-auto shadow-xs">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-500 text-[10px] uppercase font-black">
                        <th className="py-2 pr-3">Tier Name</th>
                        <th className="py-2 px-3">Price</th>
                        <th className="py-2 px-3">Validity</th>
                        <th className="py-2 px-3">Included Playtime</th>
                        <th className="py-2 px-3">Discount</th>
                        <th className="py-2 px-3">Wallet &amp; Points</th>
                        <th className="py-2 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {activePlans.map(p => {
                        const isSel = selectedPlanId === p.id;
                        return (
                          <tr key={p.id} className={isSel ? 'bg-[#84353F]/5 font-bold' : ''}>
                            <td className="py-3 pr-3 text-[#2E070F] font-black">{p.name}</td>
                            <td className="py-3 px-3 font-mono font-black text-[#84353F]">₹{p.price}</td>
                            <td className="py-3 px-3">{p.duration_days} Days</td>
                            <td className="py-3 px-3">{Number(p.included_hours) || 0} Hours</td>
                            <td className="py-3 px-3">{p.discount_percentage}% Off</td>
                            <td className="py-3 px-3">₹{p.wallet_amount || 0} • {p.bonus_points} pts</td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedPlanId(p.id)}
                                className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer transition-all ${
                                  isSel
                                    ? 'bg-[#84353F] text-white shadow-xs'
                                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                }`}
                              >
                                {isSel ? 'Selected ✓' : 'Select'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                /* Card Grid View */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activePlans.map(p => {
                    const isSel = selectedPlanId === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPlanId(p.id)}
                        className={`p-5 rounded-3xl transition-all cursor-pointer flex flex-col justify-between relative border-2 ${
                          isSel
                            ? 'bg-white border-[#84353F] shadow-lg ring-4 ring-[#84353F]/15'
                            : 'bg-white border-gray-200 hover:border-gray-300 hover:shadow-md'
                        }`}
                      >
                        {isSel && (
                          <div className="absolute top-4 right-4 px-2 py-0.5 rounded-full bg-[#84353F] text-white text-[10px] font-black flex items-center gap-1 shadow-xs">
                            <Check className="w-3 h-3" />
                            <span>SELECTED</span>
                          </div>
                        )}

                        <div>
                          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500 font-bold block">
                            Tier Code: {p.code}
                          </span>
                          <h4 className="text-base font-black text-[#2E070F] mt-0.5 mb-2">
                            {p.name}
                          </h4>

                          <div className="my-2.5 pb-2.5 border-b border-gray-100 flex items-baseline space-x-1.5">
                            <span className="text-2xl font-black font-mono text-[#84353F]">
                              ₹{p.price}
                            </span>
                            <span className="text-xs text-gray-500 font-medium">
                              / {p.duration_days} Days Validity
                            </span>
                          </div>

                          <div className="space-y-1.5 text-xs text-gray-600 mb-4">
                            <div className="flex items-center space-x-2">
                              <Clock className="w-3.5 h-3.5 text-[#84353F]" />
                              <span>
                                <strong>{Number(p.included_hours) || 0} Hours</strong> {p.included_minutes ? `${p.included_minutes}m` : ''} Free Playtime
                              </span>
                            </div>

                            <div className="flex items-center space-x-2">
                              <Tag className="w-3.5 h-3.5 text-[#84353F]" />
                              <span>
                                <strong>{p.discount_percentage}% Off</strong> Entertainment
                              </span>
                            </div>

                            {p.cafe_discount_percentage > 0 && (
                              <div className="flex items-center space-x-2">
                                <Tag className="w-3.5 h-3.5 text-rose-600" />
                                <span>
                                  <strong>{p.cafe_discount_percentage}% Off</strong> Cafe &amp; Kitchen
                                </span>
                              </div>
                            )}

                            {p.wallet_amount > 0 && (
                              <div className="flex items-center space-x-2">
                                <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                                <span>
                                  <strong>₹{p.wallet_amount}</strong> Initial Wallet Credit
                                </span>
                              </div>
                            )}

                            {p.bonus_points > 0 && (
                              <div className="flex items-center space-x-2">
                                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                <span>
                                  <strong>{p.bonus_points} Bonus</strong> Loyalty Points
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlanId(p.id);
                          }}
                          className={`w-full py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                            isSel
                              ? 'bg-[#84353F] text-white shadow-xs'
                              : 'bg-gray-100 hover:bg-[#84353F] hover:text-white text-gray-700'
                          }`}
                        >
                          {isSel ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Plan Selected</span>
                            </>
                          ) : (
                            <span>Select This Tier</span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 3: MEMBERSHIP DETAILS & CALCULATION                  */}
          {/* ========================================================= */}
          {step === 3 && selectedPlan && (
            <div className="space-y-5 animate-fadeIn">
              
              {/* Highlight summary card */}
              <div className="p-5 rounded-3xl bg-gradient-to-r from-[#20050A] via-[#350A12] to-[#20050A] text-white border border-[#4A1620] shadow-md">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-2">
                    <Award className="w-5 h-5 text-amber-400" />
                    <span className="text-sm font-black uppercase tracking-wider text-rose-200">
                      {selectedPlan.name}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-amber-300">
                    {selectedPlan.duration_days} Days Plan
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center pt-2 border-t border-white/10">
                  <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-[10px] text-rose-200/60 uppercase font-black block">Start Date</span>
                    <span className="text-xs font-bold text-white block mt-0.5">
                      {new Date(startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-[10px] text-rose-200/60 uppercase font-black block">Expires On</span>
                    <span className="text-xs font-bold text-amber-300 block mt-0.5">
                      {computeExpiryDate()}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-[10px] text-rose-200/60 uppercase font-black block">Included Time</span>
                    <span className="text-xs font-bold text-emerald-300 block mt-0.5">
                      {customHours}h {customMinutes ? `${customMinutes}m` : ''}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-[10px] text-rose-200/60 uppercase font-black block">Discount</span>
                    <span className="text-xs font-bold text-white block mt-0.5">
                      {selectedPlan.discount_percentage}% Off
                    </span>
                  </div>
                </div>
              </div>

              {/* Editable Fields for Authorized Staff */}
              <div className="p-5 bg-white rounded-3xl border border-gray-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <span className="text-xs font-black uppercase tracking-wider text-[#6A1622] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Authorized Adjustments &amp; Effective Dates</span>
                  </span>
                  <span className="text-[10px] text-gray-500 font-medium">
                    Adjust quotas if permitted for promotions
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-[11px] font-bold text-gray-600 block mb-1">
                      Activation Start Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F7] border border-gray-200 rounded-xl text-xs font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-600 block mb-1">
                      Included Hours (Initial Quota)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={customHours}
                      onChange={e => setCustomHours(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-[#FAF7F7] border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-600 block mb-1">
                      Initial Wallet Credit (₹)
                    </label>
                    <input
                      type="number"
                      step="50"
                      min="0"
                      value={customWallet}
                      onChange={e => setCustomWallet(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-[#FAF7F7] border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                    />
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 4: PAYMENT / ACTIVATION                              */}
          {/* ========================================================= */}
          {step === 4 && selectedPlan && (
            <div className="space-y-5 animate-fadeIn">
              
              {/* Payment Summary Box */}
              <div className="p-5 bg-white rounded-3xl border border-gray-200 shadow-xs space-y-4">
                <span className="text-xs font-black uppercase tracking-wider text-[#6A1622] block pb-2 border-b border-gray-100">
                  Billing &amp; Payment Calculation
                </span>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Base Tier Price ({selectedPlan.name}):</span>
                    <span className="font-mono font-bold text-gray-900">₹{customPrice.toFixed(2)}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Discount / Promo Waiver:</span>
                    <div className="flex items-center space-x-1.5 w-32">
                      <span className="text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        max={customPrice}
                        value={discountAmount}
                        onChange={e => setDiscountAmount(parseFloat(e.target.value) || 0)}
                        className="w-full px-2 py-1 bg-[#FAF7F7] border border-gray-200 rounded-lg text-xs font-mono font-bold text-right text-rose-700 focus:outline-none focus:border-[#84353F]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-200 flex justify-between items-baseline">
                    <span className="text-sm font-black text-[#2E070F]">Total Payable Now:</span>
                    <span className="text-2xl font-black font-mono text-[#84353F]">
                      ₹{finalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
                  Payment Method *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: 'UPI', label: 'UPI / QR', icon: QrCode },
                    { id: 'CASH', label: 'Cash', icon: Banknote },
                    { id: 'CARD', label: 'Card / POS', icon: CreditCard },
                    { id: 'OTHER', label: 'Comp / Other', icon: Tag }
                  ].map(m => {
                    const Icon = m.icon;
                    const isSel = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as any)}
                        className={`p-3 rounded-2xl text-xs font-black flex flex-col items-center justify-center space-y-1.5 border transition-all cursor-pointer ${
                          isSel
                            ? 'bg-[#84353F] text-white border-[#84353F] shadow-sm'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Status */}
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
                  Payment Collection Status *
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'PAID', label: 'Fully Paid', color: 'emerald' },
                    { id: 'PENDING', label: 'Payment Pending', color: 'amber' },
                    { id: 'PARTIALLY_PAID', label: 'Partially Paid', color: 'blue' }
                  ].map(s => {
                    const isSel = paymentStatus === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setPaymentStatus(s.id as any)}
                        className={`py-2 px-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                          isSel
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-gray-700 border-gray-200'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 5: FINAL CONFIRMATION                                */}
          {/* ========================================================= */}
          {step === 5 && selectedPlan && (
            <div className="space-y-5 animate-fadeIn">
              
              <div className="p-6 bg-white rounded-3xl border border-gray-200 shadow-sm space-y-4">
                <div className="flex items-center space-x-3 pb-3 border-b border-gray-100">
                  <div className="w-12 h-12 rounded-2xl bg-[#84353F] text-white flex items-center justify-center font-bold text-lg shadow-sm">
                    {name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="text-base font-black text-[#2E070F]">{name}</h4>
                    <span className="text-xs font-mono text-gray-500 font-bold">{phone} {email ? `• ${email}` : ''}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-100">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Selected Tier</span>
                    <span className="text-xs font-black text-[#84353F] block mt-0.5">{selectedPlan.name}</span>
                  </div>

                  <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-100">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Validity Window</span>
                    <span className="text-xs font-bold text-gray-800 block mt-0.5">{startDate} → {computeExpiryDate()}</span>
                  </div>

                  <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-100">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Amount Paid</span>
                    <span className="text-sm font-black font-mono text-emerald-700 block mt-0.5">₹{finalAmount} ({paymentMethod})</span>
                  </div>

                  <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-100">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Playtime Quota</span>
                    <span className="text-xs font-bold text-gray-800 block mt-0.5">{customHours} Hours {customMinutes ? `${customMinutes}m` : ''}</span>
                  </div>

                  <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-100">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Wallet Credit</span>
                    <span className="text-xs font-bold text-gray-800 block mt-0.5">₹{customWallet}</span>
                  </div>

                  <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-100">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Privilege Discount</span>
                    <span className="text-xs font-bold text-gray-800 block mt-0.5">{selectedPlan.discount_percentage}% Off Floor</span>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-900 flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Clicking <strong>&quot;CREATE MEMBER&quot;</strong> will enroll the member into <strong>{selectedPlan.name}</strong>, credit the initial hours and wallet, record the payment transaction, and immediately open the new Member Profile.
                  </p>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Footer Navigation Buttons */}
        <div className="p-5 bg-white border-t border-gray-200 flex items-center justify-between">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div>
            {step < 5 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && (!name.trim() || !phone.trim())) {
                    setErrorMessage('Please provide both Member Name and Phone Number.');
                    return;
                  }
                  if (step === 2 && !selectedPlanId) {
                    setErrorMessage('Please select a membership tier to proceed.');
                    return;
                  }
                  setErrorMessage(null);
                  setStep(step + 1);
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-maroon flex items-center space-x-2 transition-all cursor-pointer border border-white/20"
              >
                <span>Continue to Step {step + 1}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleFinalSubmit}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:brightness-110 text-white text-xs font-black shadow-md flex items-center space-x-2 transition-all cursor-pointer border border-white/20 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{isSubmitting ? 'Enrolling Member...' : 'CREATE MEMBER'}</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
