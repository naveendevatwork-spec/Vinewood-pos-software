import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Search,
  Printer,
  Ban,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  X
} from 'lucide-react';
import { Bill } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { formatISTDateTime } from '../../utils/timezone';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';

interface Props {
  onSelectReceipt: (bill: Bill) => void;
}

export const BillsView: React.FC<Props> = ({ onSelectReceipt }) => {
  const { hasPermission } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [actionBill, setActionBill] = useState<Bill | null>(null);
  const [modalType, setModalType] = useState<'VOID' | 'REFUND' | null>(null);
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');

  const fetchBills = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (searchTerm.trim()) params.append('search', searchTerm.trim());
      const url = `/api/bills${params.toString() ? '?' + params.toString() : ''}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setBills(data.bills);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBills();
  }, [statusFilter, searchTerm]);

  const handleVoid = async () => {
    if (!actionBill || !reason.trim()) return;
    try {
      const res = await fetch(`/api/bills/${actionBill.id}/void`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (data.success) {
        setModalType(null);
        setReason('');
        fetchBills();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleRefund = async () => {
    if (!actionBill || !reason.trim() || !refundAmount) return;
    try {
      const res = await fetch(`/api/bills/${actionBill.id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refundType: Number(refundAmount) >= actionBill.paid_amount ? 'FULL' : 'PARTIAL',
          amount: Number(refundAmount),
          reason
        })
      });
      const data = await res.json();
      if (data.success) {
        setModalType(null);
        setReason('');
        setRefundAmount('');
        fetchBills();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Paid</span>;
      case 'PARTIALLY_PAID':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">Partially Paid</span>;
      case 'UNPAID':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">Open / Unpaid</span>;
      case 'VOID':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-200">Voided</span>;
      case 'REFUNDED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-[#D9232E] border border-red-200">Refunded</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">{status}</span>;
    }
  };

  const getBillTypeBadge = (billType?: string) => {
    const type = (billType || 'ENTERTAINMENT').toUpperCase();
    switch (type) {
      case 'ENTERTAINMENT':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-[#84353F]/10 text-[#84353F] border border-[#84353F]/20">Entertainment</span>;
      case 'CAFE':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300">Cafe</span>;
      case 'MERCHANDISE':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-purple-100 text-purple-800 border border-purple-300">Merchandise</span>;
      case 'UNIFIED':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-300">Unified</span>;
      default:
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-gray-100 text-gray-700">{type}</span>;
    }
  };

  return (
    <div className="space-y-6 select-none">
      
      {/* Filters Bar */}
      {/* Filters Bar & Search */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-gray-200">
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
          {[
            { id: '', label: 'All Invoices' },
            { id: 'UNPAID', label: 'Open / Unpaid' },
            { id: 'PAID', label: 'Paid' },
            { id: 'VOID', label: 'Voided' },
            { id: 'REFUNDED', label: 'Refunded' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#84353F] text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search order #, invoice, customer..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#84353F]"
          />
        </div>
      </div>

      {/* Invoices Table Card */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase font-semibold border-b border-gray-200">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Cashier</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-400">
                    No invoices found matching criteria.
                  </td>
                </tr>
              ) : (
                bills.map(b => (
                  <tr key={b.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3.5 font-bold font-mono text-xs">
                      {b.order_number ? (
                        <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-[#84353F] font-black border border-rose-200">
                          {formatDisplayOrderNumber(b.order_number, b.id)}
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-bold font-mono text-gray-900">
                      {b.invoice_number}
                    </td>
                    <td className="px-4 py-3.5">
                      {getBillTypeBadge(b.bill_type)}
                    </td>
                    <td className="px-4 py-3.5 text-gray-500 font-mono text-[11px]">
                      {formatISTDateTime(b.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-gray-900 block">{b.customer_name || 'Walk-in Guest'}</span>
                      {b.customer_phone && <span className="text-[10px] text-gray-400 font-mono">{b.customer_phone}</span>}
                    </td>
                    <td className="px-4 py-3.5 text-gray-600">
                      {b.cashier_name || 'System'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold font-mono text-gray-900">
                      ₹{b.grand_total?.toFixed(2)}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {getStatusBadge(b.status)}
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-1.5">
                      <button
                        onClick={() => onSelectReceipt(b)}
                        className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded font-semibold text-[11px] transition-colors"
                      >
                        Receipt
                      </button>

                      {b.status === 'PAID' && hasPermission('pos.refund') && (
                        <button
                          onClick={() => {
                            setActionBill(b);
                            setRefundAmount(String(b.grand_total));
                            setModalType('REFUND');
                          }}
                          className="px-2 py-1 bg-red-50 hover:bg-red-100 text-[#D9232E] rounded font-semibold text-[11px] transition-colors"
                        >
                          Refund
                        </button>
                      )}

                      {b.status === 'UNPAID' && hasPermission('pos.void_bill') && (
                        <button
                          onClick={() => {
                            setActionBill(b);
                            setModalType('VOID');
                          }}
                          className="px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded font-semibold text-[11px] transition-colors"
                        >
                          Void
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void / Refund Dialog */}
      {modalType && actionBill && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-sm shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-sm text-gray-900">
                {modalType === 'VOID' ? 'Void Bill' : 'Process Refund'}
              </h3>
              <button onClick={() => setModalType(null)} className="text-gray-400 hover:text-gray-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-gray-500">Invoice:</span>
                <span className="font-bold text-gray-900 ml-1">{actionBill.invoice_number}</span>
              </div>

              {modalType === 'REFUND' && (
                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Refund Amount (₹)</label>
                  <input
                    type="number"
                    value={refundAmount}
                    onChange={e => setRefundAmount(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="font-bold text-gray-700 block">Mandatory Audit Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Customer cancelled, duplicate entry..."
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setModalType(null)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={modalType === 'VOID' ? handleVoid : handleRefund}
                className="px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
