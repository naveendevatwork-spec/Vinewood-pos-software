import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Sun,
  Moon,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  Gamepad2,
  Coffee,
  Layers,
  CreditCard,
  Banknote,
  QrCode,
  FileText,
  RotateCcw,
  Check,
  X,
  Plus,
  ShieldAlert,
  ArrowRight
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { formatISTDateTime } from '../../utils/timezone';

interface BusinessDayStatus {
  isOpen: boolean;
  currentDay: {
    id: number;
    business_date: string;
    opened_at: string;
    opened_at_ist: string;
    opened_by: number;
    opening_float: number;
    status: 'OPEN' | 'CLOSED';
    notes?: string;
  } | null;
  appMode: string;
  openSessionsCount: number;
  openBillsCount: number;
}

interface ClosingReview {
  billsCount: number;
  entertainment: {
    revenue: number;
    minutes: number;
    hours: number;
  };
  cafe: {
    revenue: number;
    itemsCount: number;
  };
  accessories: {
    revenue: number;
    quantity: number;
  };
  otherRevenue: number;
  payments: {
    cash: number;
    upi: number;
    card: number;
    other: number;
    totalCollected: number;
  };
  financials: {
    subtotal: number;
    discounts: number;
    taxes: number;
    grandTotal: number;
    outstandingBalance: number;
  };
  cashReconciliation: {
    openingFloat: number;
    cashSales: number;
    expectedCash: number;
  };
  warnings: {
    type: string;
    count: number;
    message: string;
  }[];
  canCloseSafely: boolean;
}

interface HistoryItem {
  id: number;
  business_date: string;
  opened_at_ist: string;
  closed_at_ist: string;
  opening_float: number;
  closing_cash_actual: number;
  closing_cash_expected: number;
  cash_difference: number;
  status: string;
  summary_json: string;
  notes: string;
  opened_by_name?: string;
  closed_by_name?: string;
}

export const BusinessDayView: React.FC = () => {
  const [status, setStatus] = useState<BusinessDayStatus | null>(null);
  const [review, setReview] = useState<ClosingReview | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Open Modal State
  const [isOpenModalOpen, setIsOpenModalOpen] = useState(false);
  const [openingFloat, setOpeningFloat] = useState<number>(1000);
  const [openingNotes, setOpeningNotes] = useState('');
  const [isOpeningSubmitting, setIsOpeningSubmitting] = useState(false);
  const [openError, setOpenError] = useState('');

  // Close Modal State
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [actualCash, setActualCash] = useState<number>(0);
  const [closingNotes, setClosingNotes] = useState('');
  const [overrideWarnings, setOverrideWarnings] = useState(false);
  const [isClosingSubmitting, setIsClosingSubmitting] = useState(false);
  const [closeError, setCloseError] = useState('');

  // Detail Modal for past history
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<HistoryItem | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resStatus, resReview, resHistory] = await Promise.all([
        apiFetch('/api/business-day/status').then(r => r.json()),
        apiFetch('/api/business-day/closing-review').then(r => r.json()),
        apiFetch('/api/business-day/history').then(r => r.json())
      ]);

      if (resStatus.success) setStatus(resStatus);
      if (resReview.success) {
        setReview(resReview.summary);
        setActualCash(resReview.summary?.cashReconciliation?.expectedCash || 0);
      }
      if (resHistory.success) setHistory(resHistory.history || []);
    } catch (e) {
      console.error('Failed to load business day data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenDay = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsOpeningSubmitting(true);
    setOpenError('');
    try {
      const res = await apiFetch('/api/business-day/open', {
        method: 'POST',
        body: JSON.stringify({
          openingFloat: Number(openingFloat),
          notes: openingNotes.trim()
        })
      });
      const data = await res.json();
      if (!data.success) {
        setOpenError(data.error || 'Failed to open business day');
        return;
      }
      setIsOpenModalOpen(false);
      showToast('✓ Business day opened successfully!');
      fetchData();
    } catch (err: any) {
      setOpenError(err.message || 'Network error');
    } finally {
      setIsOpeningSubmitting(false);
    }
  };

  const handleCloseDay = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsClosingSubmitting(true);
    setCloseError('');
    try {
      const res = await apiFetch('/api/business-day/close', {
        method: 'POST',
        body: JSON.stringify({
          actualCash: Number(actualCash),
          notes: closingNotes.trim(),
          overrideWarnings
        })
      });
      const data = await res.json();
      if (!data.success) {
        setCloseError(data.error || 'Failed to close business day');
        return;
      }
      setIsCloseModalOpen(false);
      showToast('✓ Business day successfully reconciled and closed!');
      fetchData();
    } catch (err: any) {
      setCloseError(err.message || 'Network error');
    } finally {
      setIsClosingSubmitting(false);
    }
  };

  const expectedCash = review?.cashReconciliation?.expectedCash || 0;
  const cashDifference = actualCash - expectedCash;

  return (
    <div className="space-y-6 select-none text-[#2E070F]">
      {/* Toast */}
      {toastMessage && (
        <div className="bg-[#84353F] text-white px-4 py-2.5 rounded-2xl text-xs font-bold shadow-md flex items-center justify-between animate-fadeIn border border-white/20">
          <div className="flex items-center space-x-2">
            <Check className="w-4 h-4 text-emerald-300" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-[#84353F]/10 border border-[#84353F]/20 flex items-center justify-center text-[#84353F]">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-black text-[#2E070F] tracking-tight">Business-Day Operations</h1>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                status?.appMode === 'LIVE'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}>
                {status?.appMode === 'LIVE' ? 'Live Mode' : 'Trial Mode'}
              </span>
            </div>
            <p className="text-xs text-gray-500 font-medium">
              Manage shift openings, cash floats, daily financial reconciliation, and safe end-of-day closings.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {!status?.isOpen ? (
            <button
              onClick={() => {
                setOpeningFloat(1000);
                setOpeningNotes('');
                setOpenError('');
                setIsOpenModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:brightness-110 text-white text-xs font-black shadow-sm flex items-center space-x-1.5 transition-all cursor-pointer border border-emerald-500"
            >
              <Sun className="w-4 h-4" />
              <span>Open Business Day</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setActualCash(review?.cashReconciliation?.expectedCash || 0);
                setClosingNotes('');
                setCloseError('');
                setOverrideWarnings(false);
                setIsCloseModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-maroon flex items-center space-x-1.5 transition-all cursor-pointer border border-white/20"
            >
              <Moon className="w-4 h-4" />
              <span>Close Business Day</span>
            </button>
          )}

          <button
            onClick={fetchData}
            className="p-2 rounded-xl bg-white border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 transition-all cursor-pointer"
            title="Refresh"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Current Day Status Banner */}
      <div className={`p-5 rounded-3xl border shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 ${
        status?.isOpen
          ? 'bg-emerald-50/60 border-emerald-200'
          : 'bg-stone-50 border-stone-200'
      }`}>
        <div className="flex items-start space-x-3.5">
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold shrink-0 ${
            status?.isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-700'
          }`}>
            {status?.isOpen ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                status?.isOpen
                  ? 'bg-emerald-600 text-white'
                  : 'bg-stone-400 text-white'
              }`}>
                {status?.isOpen ? 'DAY OPEN & ACTIVE' : 'DAY CURRENTLY CLOSED'}
              </span>
              <span className="text-xs font-mono font-bold text-gray-700">
                Date: {status?.currentDay?.business_date || new Date().toISOString().split('T')[0]}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-1">
              {status?.isOpen ? (
                <>Opened at <strong>{status.currentDay?.opened_at_ist || status.currentDay?.opened_at}</strong> • Opening Float: <strong>₹{status.currentDay?.opening_float}</strong></>
              ) : (
                'No business day is currently active. Open today to record shifts and cash float.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3 text-xs">
          <div className="bg-white px-3 py-1.5 rounded-xl border border-gray-200 text-center">
            <span className="text-[10px] text-gray-400 block font-bold uppercase">Active Sessions</span>
            <span className="font-mono font-black text-[#84353F] text-sm">{status?.openSessionsCount || 0}</span>
          </div>
          <div className="bg-white px-3 py-1.5 rounded-xl border border-gray-200 text-center">
            <span className="text-[10px] text-gray-400 block font-bold uppercase">Open Bills</span>
            <span className="font-mono font-black text-amber-700 text-sm">{status?.openBillsCount || 0}</span>
          </div>
        </div>
      </div>

      {/* Safety Warnings Banner if any */}
      {review?.warnings && review.warnings.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          {review.warnings.map((w, idx) => (
            <div key={idx} className="flex items-center space-x-2.5 text-xs text-amber-900 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Live Financial Snapshot Cards */}
      {review && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Entertainment */}
          <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-gray-500 font-bold">
              <span className="flex items-center gap-1.5">
                <Gamepad2 className="w-4 h-4 text-[#84353F]" /> Gaming & Simulators
              </span>
              <span className="font-mono text-gray-400">{review.entertainment.hours}h played</span>
            </div>
            <div className="mt-3">
              <div className="text-xl font-black font-mono text-[#2E070F]">
                ₹{review.entertainment.revenue.toFixed(2)}
              </div>
              <span className="text-[10px] text-gray-400 font-medium">
                {review.entertainment.minutes} total billable minutes
              </span>
            </div>
          </div>

          {/* Cafe */}
          <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-gray-500 font-bold">
              <span className="flex items-center gap-1.5">
                <Coffee className="w-4 h-4 text-amber-700" /> Café & Kitchen
              </span>
              <span className="font-mono text-gray-400">{review.cafe.itemsCount} items</span>
            </div>
            <div className="mt-3">
              <div className="text-xl font-black font-mono text-[#2E070F]">
                ₹{review.cafe.revenue.toFixed(2)}
              </div>
              <span className="text-[10px] text-gray-400 font-medium">Food & Beverage sales</span>
            </div>
          </div>

          {/* Accessories */}
          <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-gray-500 font-bold">
              <span className="flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-purple-700" /> Accessories & Gear
              </span>
              <span className="font-mono text-gray-400">{review.accessories.quantity} units</span>
            </div>
            <div className="mt-3">
              <div className="text-xl font-black font-mono text-[#2E070F]">
                ₹{review.accessories.revenue.toFixed(2)}
              </div>
              <span className="text-[10px] text-gray-400 font-medium">Peripherals & custom gear</span>
            </div>
          </div>

          {/* Total Collections */}
          <div className="bg-white rounded-2xl p-4 border border-rose-200 shadow-xs flex flex-col justify-between bg-rose-50/20">
            <div className="flex items-center justify-between text-xs text-[#84353F] font-bold">
              <span className="flex items-center gap-1.5">
                <DollarSign className="w-4 h-4" /> Total Collections
              </span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#84353F] text-white">
                {review.billsCount} bills
              </span>
            </div>
            <div className="mt-3">
              <div className="text-xl font-black font-mono text-[#621F29]">
                ₹{review.payments.totalCollected.toFixed(2)}
              </div>
              <div className="flex items-center space-x-2 text-[10px] text-gray-500 font-mono mt-0.5">
                <span>C: ₹{review.payments.cash}</span>
                <span>•</span>
                <span>UPI: ₹{review.payments.upi}</span>
                <span>•</span>
                <span>Card: ₹{review.payments.card}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cash Reconciliation Summary */}
      {review && (
        <div className="bg-white rounded-3xl p-5 border border-gray-200 shadow-xs space-y-3">
          <h3 className="text-xs font-black text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
            <Banknote className="w-4 h-4 text-[#84353F]" />
            <span>Cash Drawer Expected Reconciliation</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-center">
              <span className="text-[10px] text-gray-400 block font-bold uppercase">Opening Float</span>
              <span className="font-mono font-bold text-base text-gray-800">
                ₹{review.cashReconciliation.openingFloat.toFixed(2)}
              </span>
            </div>
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-center">
              <span className="text-[10px] text-gray-400 block font-bold uppercase">Cash Sales Today</span>
              <span className="font-mono font-bold text-base text-gray-800">
                + ₹{review.cashReconciliation.cashSales.toFixed(2)}
              </span>
            </div>
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
              <span className="text-[10px] text-emerald-800 block font-bold uppercase">Expected In Drawer</span>
              <span className="font-mono font-black text-lg text-emerald-900">
                = ₹{review.cashReconciliation.expectedCash.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* History Table */}
      <div className="bg-white rounded-3xl p-5 border border-gray-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[#2E070F]">Daily Closing History</h3>
          <span className="text-xs text-gray-400 font-medium">{history.length} records</span>
        </div>

        {history.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-400">
            No previous daily closings recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-gray-200 text-[10px] uppercase font-bold text-gray-400">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Opened</th>
                  <th className="py-2.5 px-3">Closed</th>
                  <th className="py-2.5 px-3 text-right">Opening Float</th>
                  <th className="py-2.5 px-3 text-right">Expected Cash</th>
                  <th className="py-2.5 px-3 text-right">Actual Cash</th>
                  <th className="py-2.5 px-3 text-right">Discrepancy</th>
                  <th className="py-2.5 px-3 text-center">Closed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {history.map(item => (
                  <tr key={item.id} className="hover:bg-gray-50/60 font-medium">
                    <td className="py-2.5 px-3 font-bold text-[#2E070F] font-mono">
                      {item.business_date}
                    </td>
                    <td className="py-2.5 px-3 text-gray-500 font-mono text-[11px]">
                      {item.opened_at_ist}
                    </td>
                    <td className="py-2.5 px-3 text-gray-500 font-mono text-[11px]">
                      {item.closed_at_ist}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      ₹{item.opening_float.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      ₹{item.closing_cash_expected.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      ₹{item.closing_cash_actual.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <span className={`px-2 py-0.5 rounded font-bold ${
                        item.cash_difference === 0
                          ? 'bg-emerald-50 text-emerald-800'
                          : item.cash_difference > 0
                          ? 'bg-blue-50 text-blue-800'
                          : 'bg-rose-50 text-rose-800'
                      }`}>
                        {item.cash_difference > 0 ? `+₹${item.cash_difference.toFixed(2)}` : `₹${item.cash_difference.toFixed(2)}`}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center text-gray-500 text-[11px]">
                      {item.closed_by_name || 'Staff'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* OPEN DAY MODAL */}
      {isOpenModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <Sun className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#2E070F]">Open Business Day</h3>
                  <p className="text-xs text-gray-500 font-medium">Record starting cash float and shift notes</p>
                </div>
              </div>
              <button onClick={() => setIsOpenModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {openError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{openError}</span>
              </div>
            )}

            <form onSubmit={handleOpenDay} className="space-y-3.5 text-xs font-medium">
              <div>
                <label className="block text-gray-700 mb-1 font-bold">Opening Cash Float (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={openingFloat}
                  onChange={e => setOpeningFloat(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-mono font-bold text-sm focus:outline-none focus:border-emerald-600"
                  required
                />
                <span className="text-[10px] text-gray-400 block mt-1">Starting cash in drawer for change</span>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Notes / Shift Details</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Morning shift opened by Cashier 1"
                  value={openingNotes}
                  onChange={e => setOpeningNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsOpenModalOpen(false)}
                  className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isOpeningSubmitting}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center space-x-1.5"
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>{isOpeningSubmitting ? 'Opening...' : 'Confirm & Open Day'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLOSE DAY MODAL */}
      {isCloseModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#84353F]/10 text-[#84353F] flex items-center justify-center font-bold">
                  <Moon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#2E070F]">Close Business Day</h3>
                  <p className="text-xs text-gray-500 font-medium">Reconcile cash drawer and finalize daily transactions</p>
                </div>
              </div>
              <button onClick={() => setIsCloseModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {closeError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{closeError}</span>
              </div>
            )}

            {/* Warnings Alert in Modal */}
            {review?.warnings && review.warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl space-y-1.5 text-xs text-amber-900">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  <span>Active Warnings:</span>
                </div>
                {review.warnings.map((w, i) => (
                  <p key={i} className="text-[11px] pl-5">• {w.message}</p>
                ))}
              </div>
            )}

            <form onSubmit={handleCloseDay} className="space-y-4 text-xs font-medium">
              {/* Cash Reconciliation Block */}
              <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-3">
                <div className="flex justify-between text-gray-600">
                  <span>Opening Float:</span>
                  <span className="font-mono font-bold">₹{review?.cashReconciliation.openingFloat.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Cash Collections Today:</span>
                  <span className="font-mono font-bold">+ ₹{review?.cashReconciliation.cashSales.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-800 font-bold border-t border-gray-200 pt-2">
                  <span>Expected Cash in Drawer:</span>
                  <span className="font-mono font-black text-sm">₹{expectedCash.toFixed(2)}</span>
                </div>

                <div className="pt-2 border-t border-gray-200">
                  <label className="block text-gray-800 mb-1 font-bold">Actual Counted Cash in Drawer (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={actualCash}
                    onChange={e => setActualCash(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-gray-900 font-mono font-bold text-base focus:outline-none focus:border-[#84353F]"
                    required
                  />
                </div>

                <div className={`p-2.5 rounded-xl font-bold text-xs flex justify-between items-center ${
                  cashDifference === 0
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : cashDifference > 0
                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}>
                  <span>Discrepancy:</span>
                  <span className="font-mono">
                    {cashDifference === 0
                      ? '✓ Perfect Balance (₹0.00)'
                      : cashDifference > 0
                      ? `+₹${cashDifference.toFixed(2)} (Overage)`
                      : `-₹${Math.abs(cashDifference).toFixed(2)} (Shortage)`}
                  </span>
                </div>
              </div>

              {/* Warning override if active sessions exist */}
              {review?.warnings && review.warnings.length > 0 && (
                <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl">
                  <label className="flex items-start space-x-2 text-xs font-semibold text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideWarnings}
                      onChange={e => setOverrideWarnings(e.target.checked)}
                      className="mt-0.5 rounded text-[#84353F] focus:ring-[#84353F]"
                    />
                    <span>
                      I acknowledge the active sessions / open bills warnings above and authorize closing the business day.
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Closing Notes / Observations</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Cash drawer counted and handed over to manager"
                  value={closingNotes}
                  onChange={e => setClosingNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F]"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsCloseModalOpen(false)}
                  className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isClosingSubmitting}
                  className="px-5 py-2 bg-[#84353F] hover:bg-[#9C414B] text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center space-x-1.5"
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>{isClosingSubmitting ? 'Closing...' : 'Finalize & Close Day'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
