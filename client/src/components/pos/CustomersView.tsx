import React, { useState, useEffect } from 'react';
import { Users, Search, Plus, Award, Phone, Mail, Clock, ShoppingBag, X, Check, Eye, Gamepad2, Coffee, Layers, FileText, Printer } from 'lucide-react';
import { Customer, Bill } from '../../types';
import { useCart } from '../../context/CartContext';
import { ReceiptModal } from './ReceiptModal';

interface Props {
  onSelectCustomer?: (cust: Customer) => void;
  onRefreshVenue?: () => void;
}

export const CustomersView: React.FC<Props> = ({ onSelectCustomer, onRefreshVenue }) => {
  const { customer: currentCartCustomer, setCustomer } = useCart();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedCustDetail, setSelectedCustDetail] = useState<any | null>(null);
  const [profileTab, setProfileTab] = useState<'OVERVIEW' | 'SPENDING' | 'INVOICES'>('OVERVIEW');
  const [inspectingBill, setInspectingBill] = useState<Bill | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [statusFilter, setStatusFilter] = useState<string>('');

  const fetchCustomers = async () => {
    try {
      let url = '/api/customers?limit=50';
      if (statusFilter) url += `&status=${statusFilter}`;
      if (searchQuery.trim()) url += `&query=${encodeURIComponent(searchQuery)}`;
      const res = await fetch(url).then(r => r.json());
      if (res.success) {
        setCustomers(res.customers);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [searchQuery, statusFilter]);

  const handleToggleArchive = async (custId: number, archive: boolean) => {
    try {
      const endpoint = archive ? `/api/customers/${custId}/archive` : `/api/customers/${custId}/unarchive`;
      await fetch(endpoint, { method: 'PUT' });
      fetchCustomers();
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateCustomer = async () => {
    if (!name.trim()) return;
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() || undefined, email: email.trim() || undefined, notes: notes.trim() || undefined })
      }).then(r => r.json());

      if (res.success) {
        setShowAddModal(false);
        setName('');
        setPhone('');
        setEmail('');
        setNotes('');
        fetchCustomers();
        if (onRefreshVenue) onRefreshVenue();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleViewProfile = async (cId: number) => {
    try {
      const [resCust, resSpend] = await Promise.all([
        fetch(`/api/customers/${cId}`).then(r => r.json()),
        fetch(`/api/customers/${cId}/spending`).then(r => r.json()).catch(() => null)
      ]);
      if (resCust.success) {
        const custData = resCust.customer || resCust;
        setSelectedCustDetail({
          ...custData,
          spendingBreakdown: (resSpend && resSpend.success ? resSpend.spending : null) || custData.spendingBreakdown
        });
        setProfileTab('OVERVIEW');
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 select-none">
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-black text-[#2E070F] tracking-tight">Customer Directory &amp; CRM</h2>
          <p className="text-xs text-gray-500 mt-0.5">Manage customer profiles, memberships, loyalty points balance, and lifetime spend</p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="relative w-64 md:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by phone, name, email..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
            />
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white font-black text-xs shadow-maroon flex items-center space-x-1.5 transition-colors cursor-pointer border border-white/20"
          >
            <Plus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
        {[
          { id: '', label: 'All Customers' },
          { id: 'MEMBERS_ONLY', label: 'VIP Members Only' },
          { id: 'ACTIVE', label: 'Active Members' },
          { id: 'EXPIRING', label: 'Expiring Soon' },
          { id: 'ARCHIVED', label: 'Archived' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
              statusFilter === tab.id
                ? 'bg-[#84353F] text-white border-[#84353F] shadow-sm'
                : 'bg-[#F0ECEC] hover:bg-white text-gray-700 border-gray-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>


      {/* Customer List Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Membership</th>
                <th className="py-3 px-4 text-center">Loyalty Points</th>
                <th className="py-3 px-4 text-right">Lifetime Spend</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {customers.map(c => {
                const isCartSelected = currentCartCustomer?.id === c.id;
                return (
                  <tr key={c.id} className="hover:bg-amber-50/30 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-gray-900">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-xl bg-[#20050A] text-amber-300 font-black flex items-center justify-center text-xs shadow-xs shrink-0">
                          {c.name?.charAt(0)?.toUpperCase() || 'C'}
                        </div>
                        <div>
                          <span className="font-bold text-gray-900">{c.name}</span>
                          <div className="text-[10px] text-gray-400 flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-gray-500 font-semibold">#VW-{String(c.id).padStart(4, '0')}</span>
                            {c.total_visits > 0 && <span>• {c.total_visits} visits</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-gray-700">
                      <div>{c.phone || <span className="text-gray-400 italic">No phone</span>}</div>
                      {c.email && <span className="text-[10.5px] text-gray-400 font-sans">{c.email}</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      {c.membership_name ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          <Award className="w-3 h-3 mr-1 text-amber-600" />
                          {c.membership_name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600">
                          Regular
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold text-gray-800">
                      {c.points_balance || 0} pts
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-gray-900">
                      ₹{(c.lifetime_spend || 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <button
                        onClick={() => handleViewProfile(c.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-xs font-medium shadow-xs transition-colors cursor-pointer"
                      >
                        Profile
                      </button>
                      {onSelectCustomer && (
                        <button
                          onClick={() => onSelectCustomer(c)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer ${
                            isCartSelected
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-white hover:bg-rose-50 text-[#84353F] border border-gray-200'
                          }`}
                        >
                          {isCartSelected ? 'Active in Cart' : 'Select'}
                        </button>
                      )}

                      {c.is_archived ? (
                        <button
                          onClick={() => handleToggleArchive(c.id, false)}
                          className="px-2 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold transition-colors cursor-pointer border border-gray-200"
                        >
                          Restore
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleArchive(c.id, true)}
                          className="px-2 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold transition-colors cursor-pointer border border-red-200"
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}

            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Profile Inspection Modal */}
      {selectedCustDetail && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">{selectedCustDetail.name}</h3>
                <p className="text-xs text-gray-500 font-mono">{selectedCustDetail.phone} {selectedCustDetail.email ? `• ${selectedCustDetail.email}` : ''}</p>
              </div>
              <button
                onClick={() => setSelectedCustDetail(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Tabs Navigation */}
            <div className="flex border-b border-gray-100 text-xs">
              <button
                type="button"
                onClick={() => setProfileTab('OVERVIEW')}
                className={`flex-1 py-2 font-bold text-center border-b-2 transition-colors cursor-pointer ${
                  profileTab === 'OVERVIEW'
                    ? 'border-[#84353F] text-[#84353F]'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('SPENDING')}
                className={`flex-1 py-2 font-bold text-center border-b-2 transition-colors cursor-pointer ${
                  profileTab === 'SPENDING'
                    ? 'border-[#84353F] text-[#84353F]'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                Spending Breakdown
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('INVOICES')}
                className={`flex-1 py-2 font-bold text-center border-b-2 transition-colors cursor-pointer ${
                  profileTab === 'INVOICES'
                    ? 'border-[#84353F] text-[#84353F]'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                Invoices ({selectedCustDetail.bills?.length || selectedCustDetail.recentBills?.length || 0})
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* TAB 1: OVERVIEW */}
              {profileTab === 'OVERVIEW' && (
                <>
                  {/* Membership info */}
                  <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-700">Membership Tier</span>
                      <span className="font-bold text-[#D9232E]">{selectedCustDetail.membership_name || 'None (Standard)'}</span>
                    </div>
                    {selectedCustDetail.membership_expiry && (
                      <div className="flex items-center justify-between text-gray-500">
                        <span>Valid Until:</span>
                        <span className="font-mono">{new Date(selectedCustDetail.membership_expiry).toLocaleDateString()}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-gray-500">
                      <span>Loyalty Points Balance:</span>
                      <span className="font-bold font-mono text-gray-900">{selectedCustDetail.points_balance || 0} pts</span>
                    </div>
                    <div className="flex items-center justify-between text-gray-500">
                      <span>Total Lifetime Spend:</span>
                      <span className="font-bold font-mono text-gray-900">₹{Number(selectedCustDetail.lifetime_spend || 0).toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Complimentary Hours */}
                  <div>
                    <h4 className="font-bold text-gray-800 mb-2">Complimentary Gaming Hours Available</h4>
                    {selectedCustDetail.complimentaryHours && selectedCustDetail.complimentaryHours.length > 0 ? (
                      <div className="space-y-1.5">
                        {selectedCustDetail.complimentaryHours.map((ch: any, idx: number) => (
                          <div key={idx} className="flex justify-between p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800">
                            <span>{ch.service_name}</span>
                            <span className="font-bold font-mono">{ch.hours_remaining} hrs left</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-gray-400 text-xs italic">No complimentary hours associated.</p>
                    )}
                  </div>
                </>
              )}

              {/* TAB 2: SPENDING & SESSIONS BREAKDOWN */}
              {profileTab === 'SPENDING' && (
                <div className="space-y-3.5">
                  {selectedCustDetail.spendingBreakdown ? (
                    <>
                      {/* Metric summary badges */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-[10px] text-gray-500 block uppercase font-bold">Entertainment</span>
                          <span className="font-mono font-bold text-gray-900 text-sm">₹{Number(selectedCustDetail.spendingBreakdown.totalEntertainmentSpend || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-[10px] text-gray-500 block uppercase font-bold">Café Orders</span>
                          <span className="font-mono font-bold text-gray-900 text-sm">₹{Number(selectedCustDetail.spendingBreakdown.totalCafeSpend || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-[10px] text-gray-500 block uppercase font-bold">Accessories</span>
                          <span className="font-mono font-bold text-gray-900 text-sm">₹{Number(selectedCustDetail.spendingBreakdown.totalAccessoriesSpend || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-2.5 bg-rose-50 rounded-xl border border-rose-200">
                          <span className="text-[10px] text-[#84353F] block uppercase font-bold">Total Invoiced</span>
                          <span className="font-mono font-bold text-[#621F29] text-sm">₹{Number(selectedCustDetail.spendingBreakdown.overallGrandTotal || 0).toFixed(2)}</span>
                          {Number(selectedCustDetail.spendingBreakdown.totalOutstandingBalance || 0) > 0 && (
                            <span className="block text-[10px] text-amber-700 font-bold mt-0.5">
                              Due: ₹{Number(selectedCustDetail.spendingBreakdown.totalOutstandingBalance).toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Entertainment Services Used */}
                      <div className="space-y-1.5">
                        <h5 className="font-bold text-gray-800 flex items-center space-x-1.5 text-xs">
                          <Gamepad2 className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>Entertainment Services Used ({selectedCustDetail.spendingBreakdown.entertainmentSessions?.length || 0})</span>
                        </h5>
                        {selectedCustDetail.spendingBreakdown.entertainmentSessions && selectedCustDetail.spendingBreakdown.entertainmentSessions.length > 0 ? (
                          <div className="max-h-40 overflow-y-auto space-y-1 bg-gray-50 rounded-lg p-2 border border-gray-100">
                            {selectedCustDetail.spendingBreakdown.entertainmentSessions.map((es: any, idx: number) => (
                              <div key={idx} className="flex justify-between items-center text-[11px] py-0.5 border-b border-gray-200/50 last:border-0">
                                <div>
                                  <span className="font-bold text-gray-900">{es.serviceName}</span>
                                  {es.durationMins ? <span className="text-gray-500 ml-1">({es.durationMins} mins)</span> : null}
                                  <span className="text-[10px] text-gray-400 block font-mono">{es.invoiceNumber} • {new Date(es.date).toLocaleDateString()}</span>
                                </div>
                                <span className="font-mono font-bold text-gray-900">₹{Number(es.finalCharge).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-gray-400 italic text-[11px] p-2 bg-gray-50 rounded-lg">No entertainment sessions logged yet.</p>
                        )}
                      </div>

                      {/* Cafe Purchases & Customisations */}
                      <div className="space-y-1.5">
                        <h5 className="font-bold text-gray-800 flex items-center space-x-1.5 text-xs">
                          <Coffee className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>Café Purchases &amp; Menu Customisations ({selectedCustDetail.spendingBreakdown.cafePurchases?.length || 0})</span>
                        </h5>
                        {selectedCustDetail.spendingBreakdown.cafePurchases && selectedCustDetail.spendingBreakdown.cafePurchases.length > 0 ? (
                          <div className="max-h-40 overflow-y-auto space-y-1 bg-gray-50 rounded-lg p-2 border border-gray-100">
                            {selectedCustDetail.spendingBreakdown.cafePurchases.map((cf: any, idx: number) => (
                              <div key={idx} className="text-[11px] py-1 border-b border-gray-200/50 last:border-0">
                                <div className="flex justify-between items-center">
                                  <div>
                                    <span className="font-bold text-gray-900">{cf.productName} × {cf.quantity}</span>
                                    <span className="text-[10px] text-gray-400 ml-2 font-mono">{cf.invoiceNumber} • {new Date(cf.date).toLocaleDateString()}</span>
                                  </div>
                                  <span className="font-mono font-bold text-gray-900">₹{Number(cf.totalAmount).toFixed(2)}</span>
                                </div>
                                {cf.modifiers && cf.modifiers.length > 0 && (
                                  <div className="text-[10px] text-gray-500 pl-2 mt-0.5">
                                    {cf.modifiers.map((m: any, mi: number) => (
                                      <span key={mi} className="mr-2">+ {m.name} (₹{m.price || m.additional_price || 0})</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-gray-400 italic text-[11px] p-2 bg-gray-50 rounded-lg">No café items purchased yet.</p>
                        )}
                      </div>

                      {/* Accessories Used */}
                      {selectedCustDetail.spendingBreakdown.accessoriesUsed && selectedCustDetail.spendingBreakdown.accessoriesUsed.length > 0 && (
                        <div className="space-y-1.5">
                          <h5 className="font-bold text-gray-800 flex items-center space-x-1.5 text-xs">
                            <Layers className="w-3.5 h-3.5 text-[#84353F]" />
                            <span>Accessories &amp; Peripherals ({selectedCustDetail.spendingBreakdown.accessoriesUsed.length})</span>
                          </h5>
                          <div className="max-h-32 overflow-y-auto space-y-1 bg-gray-50 rounded-lg p-2 border border-gray-100">
                            {selectedCustDetail.spendingBreakdown.accessoriesUsed.map((ac: any, idx: number) => (
                              <div key={idx} className="flex justify-between items-center text-[11px] py-0.5 border-b border-gray-200/50 last:border-0">
                                <div>
                                  <span className="font-bold text-gray-900">{ac.accessoryName} × {ac.quantity}</span>
                                  <span className="text-[10px] text-gray-400 block font-mono">{ac.invoiceNumber} • {new Date(ac.date).toLocaleDateString()}</span>
                                </div>
                                <span className="font-mono font-bold text-gray-900">₹{Number(ac.totalAmount).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-gray-400 italic text-xs">No member spending records available.</p>
                  )}
                </div>
              )}

              {/* TAB 3: INVOICES HISTORY */}
              {profileTab === 'INVOICES' && (
                <div>
                  <h4 className="font-bold text-gray-800 mb-2">Member Invoices &amp; Bills</h4>
                  {(selectedCustDetail.bills || selectedCustDetail.recentBills || []).length > 0 ? (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {(selectedCustDetail.bills || selectedCustDetail.recentBills || []).map((b: any) => (
                        <div key={b.id} className="flex justify-between items-center p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs hover:bg-gray-100/70 transition-colors">
                          <div className="space-y-0.5">
                            <div className="flex items-center space-x-2">
                              <span className="font-bold font-mono text-gray-900">{b.invoice_number}</span>
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                                b.status === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : b.status === 'PARTIALLY_PAID'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}>
                                {b.status}
                              </span>
                            </div>
                            <span className="text-[10px] text-gray-500 font-mono block">
                              {new Date(b.created_at).toLocaleString()} {b.payment_method ? `• ${b.payment_method}` : ''}
                            </span>
                          </div>

                          <div className="flex items-center space-x-2.5">
                            <div className="text-right">
                              <span className="font-bold font-mono text-gray-900 block">₹{Number(b.grand_total).toFixed(2)}</span>
                              {b.status === 'PARTIALLY_PAID' && (
                                <span className="text-[10px] text-amber-700 font-mono block">Paid: ₹{Number(b.paid_amount || 0).toFixed(2)}</span>
                              )}
                            </div>
                            <button
                              onClick={() => setInspectingBill(b)}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 hover:bg-rose-50 hover:text-[#84353F] hover:border-rose-200 text-gray-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer flex items-center space-x-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-400 text-xs italic">No prior bills found for this member.</p>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => {
                  onSelectCustomer(selectedCustDetail);
                  setSelectedCustDetail(null);
                }}
                className="px-4 py-2 bg-[#84353F] hover:bg-[#621F29] text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Set Customer on Current Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">Register New Customer</h3>
                <p className="text-xs text-gray-500">Create profile for quick loyalty &amp; billing</p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Customer Full Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Phone Number (Optional)</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Email Address (Optional)</label>
                <input
                  type="email"
                  placeholder="rahul@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Customer Notes</label>
                <textarea
                  rows={2}
                  placeholder="Preferences, gaming setup, birthday..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={!name.trim()}
                onClick={handleCreateCustomer}
                className="px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-xs transition-colors"
              >
                Save Customer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Inspection Modal */}
      <ReceiptModal
        isOpen={Boolean(inspectingBill)}
        bill={inspectingBill}
        onClose={() => setInspectingBill(null)}
      />

    </div>
  );
};
