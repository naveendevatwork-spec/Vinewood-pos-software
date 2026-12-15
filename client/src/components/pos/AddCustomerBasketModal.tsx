import React, { useState, useEffect } from 'react';
import { X, User, Search, Sparkles, Check, Phone, Hash, UserCheck } from 'lucide-react';
import { Customer } from '../../types';
import { useCart } from '../../context/CartContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onBasketCreated?: (bill: any) => void;
}

export const AddCustomerBasketModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onBasketCreated
}) => {
  const { refreshOpenBills, loadOpenBill } = useCart();
  // Customer is preselected by default whenever the modal opens
  const [activeTab, setActiveTab] = useState<'CUSTOMER' | 'MEMBER'>('CUSTOMER');

  // Customer Fields (Optional)
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');

  // Live Matching Customers State
  const [matchingCustomers, setMatchingCustomers] = useState<Customer[]>([]);
  const [selectedCustomerMatch, setSelectedCustomerMatch] = useState<Customer | null>(null);

  // Member Search (strictly registered members)
  const [memberSearchTerm, setMemberSearchTerm] = useState('');
  const [memberResults, setMemberResults] = useState<Customer[]>([]);
  const [selectedMember, setSelectedMember] = useState<Customer | null>(null);
  const [isSearchingMember, setIsSearchingMember] = useState(false);

  // Auto Order Number
  const [nextOrderNumber, setNextOrderNumber] = useState<string>('VW001');
  const [isLoadingOrderNumber, setIsLoadingOrderNumber] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch next order number and reset fields whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setActiveTab('CUSTOMER'); // Customer preselected by default
      setSelectedMember(null);
      setMemberSearchTerm('');
      setMemberResults([]);
      setSelectedCustomerMatch(null);
      setMatchingCustomers([]);
      setCustName('');
      setCustPhone('');

      setIsLoadingOrderNumber(true);
      fetch('/api/bills/order-number/next')
        .then(r => r.json())
        .then(data => {
          if (data.success && data.nextOrderNumber) {
            setNextOrderNumber(data.nextOrderNumber);
          }
        })
        .catch(err => console.error('Failed to load next order number', err))
        .finally(() => setIsLoadingOrderNumber(false));
    }
  }, [isOpen]);

  // Live matching customers search when entering name or phone
  useEffect(() => {
    if (!isOpen || activeTab !== 'CUSTOMER') {
      setMatchingCustomers([]);
      return;
    }
    const term = custName.trim() || custPhone.trim();
    if (term.length < 2) {
      setMatchingCustomers([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/customers?query=${encodeURIComponent(term)}&limit=5`);
        const data = await res.json();
        if (data.success && Array.isArray(data.customers)) {
          setMatchingCustomers(data.customers);
        } else {
          setMatchingCustomers([]);
        }
      } catch {
        setMatchingCustomers([]);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [custName, custPhone, isOpen, activeTab]);

  if (!isOpen) return null;

  // Search Members strictly by registered membership
  const handleMemberSearch = async (term: string) => {
    setMemberSearchTerm(term);
    setSelectedMember(null);
    if (!term.trim()) {
      setMemberResults([]);
      return;
    }
    setIsSearchingMember(true);
    try {
      const res = await fetch(`/api/customers?members_only=true&query=${encodeURIComponent(term.trim())}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.customers)) {
        setMemberResults(data.customers);
      } else {
        setMemberResults([]);
      }
    } catch (e) {
      console.error('Member search error', e);
      setMemberResults([]);
    } finally {
      setIsSearchingMember(false);
    }
  };

  const handleSelectCustomerMatch = (cust: Customer) => {
    setSelectedCustomerMatch(cust);
    setCustName(cust.name);
    setCustPhone(cust.phone || '');
  };

  const handleCreateBasket = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      let customerId: number | null = null;
      let finalCustomerName = '';
      let finalCustomerPhone = '';
      let notes = '';
      const targetOrderNumber: string = nextOrderNumber || 'VW001';

      if (activeTab === 'MEMBER') {
        if (!selectedMember) {
          setErrorMsg('Please search and select a registered member profile.');
          setLoading(false);
          return;
        }
        customerId = selectedMember.id;
        finalCustomerName = (selectedMember.name || '').trim();
        finalCustomerPhone = (selectedMember.phone || '').trim();
        notes = `Member Basket: ${selectedMember.name}${selectedMember.membership_name ? ` (${selectedMember.membership_name})` : ''}`;
      } else {
        // CUSTOMER TAB: If existing match selected
        if (selectedCustomerMatch) {
          customerId = selectedCustomerMatch.id;
          finalCustomerName = selectedCustomerMatch.name;
          finalCustomerPhone = selectedCustomerMatch.phone || '';
          notes = `${finalCustomerName}${finalCustomerPhone ? ` (${finalCustomerPhone})` : ''}`;
        } else {
          const trimmedName = (custName || '').trim();
          const trimmedPhone = (custPhone || '').trim();
          finalCustomerName = trimmedName;
          finalCustomerPhone = trimmedPhone;

          if (trimmedName || trimmedPhone) {
            try {
              const createRes = await fetch('/api/customers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: trimmedName || targetOrderNumber,
                  phone: trimmedPhone || undefined,
                  notes: 'Ordinary Entertainment Customer',
                  return_existing: true
                })
              });
              const createData = await createRes.json();
              if (createData.success && (createData.customer?.id || createData.customerId)) {
                customerId = createData.customer?.id || createData.customerId;
              }
            } catch {
              // ignore
            }
          }

          if (trimmedName) {
            notes = `${trimmedName}${trimmedPhone ? ` (${trimmedPhone})` : ''}`;
          } else {
            notes = targetOrderNumber;
          }
        }
      }

      // Open new entertainment bill / basket
      const res = await fetch('/api/bills/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          customerName: finalCustomerName || undefined,
          phone: finalCustomerPhone || undefined,
          billType: 'ENTERTAINMENT',
          notes,
          orderNumber: targetOrderNumber
        })
      });

      const data = await res.json();
      if (data.success && data.bill) {
        await refreshOpenBills();
        if (data.bill.id) {
          await loadOpenBill(data.bill.id);
        }
        if (onBasketCreated) {
          onBasketCreated(data.bill);
        }
        onClose();
      } else {
        setErrorMsg(data.error || 'Failed to create customer basket.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 select-none animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#4A1420] via-[#84353F] to-[#5C1B28] text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
              <User className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight">Add Customer Basket</h3>
              <p className="text-[11px] text-rose-200/80">Entertainment POS Customer Assignment</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          
          {/* 2 Options Switcher: Customer (default) & Member */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-2xl">
            <button
              type="button"
              onClick={() => { setActiveTab('CUSTOMER'); setErrorMsg(''); }}
              className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center space-x-1.5 ${
                activeTab === 'CUSTOMER'
                  ? 'bg-white text-[#84353F] shadow-sm'
                  : 'text-gray-600 hover:text-black'
              }`}
            >
              <User className="w-3.5 h-3.5 text-[#84353F]" />
              <span>Customer</span>
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('MEMBER'); setErrorMsg(''); }}
              className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center space-x-1.5 ${
                activeTab === 'MEMBER'
                  ? 'bg-white text-[#84353F] shadow-sm'
                  : 'text-gray-600 hover:text-black'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Member</span>
            </button>
          </div>

          {/* ================= OPTION 1: CUSTOMER (DEFAULT) ================= */}
          {activeTab === 'CUSTOMER' && (
            <div className="space-y-3.5 animate-fadeIn">
              
              {/* Order Number (Auto-Generated & Displayed) */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
                  Order Number
                </label>
                <div className="flex items-center space-x-2.5 px-3.5 py-2.5 bg-rose-50/70 border border-rose-200/90 rounded-xl">
                  <Hash className="w-4 h-4 text-[#84353F] shrink-0" />
                  <span className="font-mono font-black text-sm text-[#84353F]">
                    {isLoadingOrderNumber ? 'Generating...' : nextOrderNumber}
                  </span>
                  <span className="text-[10.5px] text-gray-500 font-semibold ml-auto">
                    Auto-generated unique ID
                  </span>
                </div>
              </div>

              {/* Customer Name (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-gray-700 uppercase">
                    Customer Name
                  </label>
                  <span className="text-[10px] text-gray-400 font-semibold">Optional</span>
                </div>
                <input
                  type="text"
                  value={custName}
                  onChange={(e) => {
                    setCustName(e.target.value);
                    if (selectedCustomerMatch && selectedCustomerMatch.name !== e.target.value) {
                      setSelectedCustomerMatch(null);
                    }
                  }}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#84353F] focus:outline-none transition-colors"
                  autoFocus
                />
              </div>

              {/* Phone Number (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-gray-700 uppercase">
                    Phone Number
                  </label>
                  <span className="text-[10px] text-gray-400 font-semibold">Optional</span>
                </div>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="tel"
                    value={custPhone}
                    onChange={(e) => {
                      setCustPhone(e.target.value);
                      if (selectedCustomerMatch && selectedCustomerMatch.phone !== e.target.value) {
                        setSelectedCustomerMatch(null);
                      }
                    }}
                    placeholder="e.g. 9876543210"
                    className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-medium focus:bg-white focus:border-[#84353F] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Selected Existing Customer Match Pill */}
              {selectedCustomerMatch && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-[#84353F] flex items-center justify-between text-xs animate-fadeIn">
                  <div className="flex items-center space-x-2">
                    <UserCheck className="w-4 h-4 text-[#84353F]" />
                    <div>
                      <span className="font-bold text-[#2E070F]">Existing Customer Selected</span>
                      <div className="text-[11px] text-gray-600">
                        {selectedCustomerMatch.name} {selectedCustomerMatch.phone ? `• ${selectedCustomerMatch.phone}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerMatch(null)}
                    className="text-[11px] text-[#84353F] hover:underline font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Compact Matching Customers Recommendations */}
              {!selectedCustomerMatch && matchingCustomers.length > 0 && (
                <div className="space-y-1.5 pt-1 animate-fadeIn">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                    <div className="flex items-center space-x-1 text-[#84353F]">
                      <User className="w-3.5 h-3.5" />
                      <span>Matching Customers</span>
                    </div>
                    <span className="bg-[#84353F] text-white font-mono px-2 py-0.2 rounded-full text-[10px]">
                      {matchingCustomers.length}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 custom-scroll">
                    {matchingCustomers.map(match => (
                      <div
                        key={match.id}
                        onClick={() => handleSelectCustomerMatch(match)}
                        className="p-2 rounded-xl bg-gray-50 hover:bg-rose-50 border border-gray-200 hover:border-[#84353F] transition-all cursor-pointer flex items-center space-x-2.5"
                      >
                        <div className="w-7 h-7 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-600 shrink-0">
                          <User className="w-3.5 h-3.5 text-[#84353F]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-xs text-gray-900 truncate">{match.name}</div>
                          <div className="text-[10px] text-gray-500 font-mono truncate">{match.phone || 'No phone'}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-gray-500 bg-gray-50 p-2.5 rounded-xl border border-gray-200/70 leading-relaxed">
                {custName.trim()
                  ? `Basket Display Name: ${custName.trim()} • Order No: ${nextOrderNumber}`
                  : `No name provided. Basket Display Name: ${nextOrderNumber} • Order No: ${nextOrderNumber}`}
              </p>
            </div>
          )}

          {/* ================= OPTION 2: REGISTERED MEMBER ================= */}
          {activeTab === 'MEMBER' && (
            <div className="space-y-3 animate-fadeIn">
              
              {/* Order Number info */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
                  Order Number
                </label>
                <div className="flex items-center space-x-2 px-3 py-2 bg-rose-50/70 border border-rose-200 rounded-xl">
                  <Hash className="w-4 h-4 text-[#84353F]" />
                  <span className="font-mono font-black text-xs text-[#84353F]">
                    {isLoadingOrderNumber ? '...' : nextOrderNumber}
                  </span>
                  <span className="text-[10px] text-gray-500 ml-auto font-medium">Assigned to this member basket</span>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={memberSearchTerm}
                  onChange={(e) => handleMemberSearch(e.target.value)}
                  placeholder="Search by Member Name, Phone Number, or Member ID..."
                  className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:bg-white focus:border-[#84353F] focus:outline-none"
                  autoFocus
                />
              </div>

              {/* Selected Member Confirmation Pill */}
              {selectedMember && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-[#84353F] text-xs flex items-center justify-between animate-fadeIn">
                  <div className="flex items-center space-x-2">
                    <UserCheck className="w-5 h-5 text-[#84353F]" />
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-black text-[#2E070F]">{selectedMember.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                          {selectedMember.membership_name || selectedMember.membership_tier || 'Member'}
                        </span>
                      </div>
                      <span className="text-[10px] text-gray-600 font-mono">
                        Phone: {selectedMember.phone || 'N/A'} • Points: {selectedMember.loyalty_points_balance || 0}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-black uppercase text-[#84353F] bg-white px-2 py-1 rounded-lg border border-[#84353F]/30">
                    Selected
                  </span>
                </div>
              )}

              {/* Search Results */}
              <div className="max-h-48 overflow-y-auto space-y-1.5 custom-scroll">
                {isSearchingMember ? (
                  <div className="text-center py-4 text-xs text-gray-400">Searching members...</div>
                ) : memberResults.length > 0 ? (
                  memberResults.map(m => {
                    const isSelected = selectedMember?.id === m.id;
                    const isVip = Boolean(m.membership_name || m.membership_tier);
                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedMember(m)}
                        className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                          isSelected
                            ? 'bg-rose-50 border-[#84353F] text-[#84353F]'
                            : 'bg-white border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                            isSelected ? 'bg-[#84353F] text-white' : 'bg-gray-100 text-gray-700'
                          }`}>
                            {m.name.charAt(0)}
                          </div>
                          <div>
                            <span className="font-extrabold block text-gray-900">{m.name}</span>
                            <span className="text-[10px] text-gray-500 font-mono">
                              ID: #{m.id} • {m.phone || 'No phone'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          {isVip && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                              <Sparkles className="w-2.5 h-2.5 text-amber-700" />
                              <span>{m.membership_name || 'Member'}</span>
                            </span>
                          )}
                          {isSelected && <Check className="w-4 h-4 text-[#84353F]" />}
                        </div>
                      </div>
                    );
                  })
                ) : memberSearchTerm.trim() ? (
                  <div className="text-center py-4 text-xs text-gray-400">
                    No members found matching &quot;{memberSearchTerm}&quot;.
                  </div>
                ) : (
                  <div className="text-center py-4 text-xs text-gray-400">
                    Type a name, phone number, or ID to search registered club members.
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-red-600 font-bold bg-red-50 p-2 rounded-xl border border-red-200">{errorMsg}</p>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreateBasket}
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-maroon flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <span>{loading ? 'Creating...' : activeTab === 'MEMBER' ? 'Create Member Basket' : 'Create Customer Basket'}</span>
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
