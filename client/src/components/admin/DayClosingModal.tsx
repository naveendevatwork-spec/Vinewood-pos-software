import React, { useState, useEffect } from 'react';
import { X, Lock, CheckCircle2, AlertCircle } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const DayClosingModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [summary, setSummary] = useState<any>(null);
  const [actualCash, setActualCash] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [closedSuccess, setClosedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchSummary = async () => {
    try {
      const res = await fetch('/api/reports/day-closing/summary');
      const data = await res.json();
      if (data.success) {
        setSummary(data.summary);
        setActualCash(String(data.summary.expectedCash));
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSummary();
      setClosedSuccess(false);
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const actualCashNum = Number(actualCash) || 0;
  const cashDiff = summary ? actualCashNum - summary.expectedCash : 0;

  const handleCloseDay = async () => {
    if (!summary) return;
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/reports/day-closing/close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closing_date: summary.closingDate,
          actual_cash: actualCashNum,
          notes
        })
      });
      const data = await res.json();
      if (data.success) {
        setClosedSuccess(true);
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setErrorMsg(data.error || 'Failed to close day.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-red-50 text-[#D9232E]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 leading-tight">
                Register Reconciliation (Z-Report)
              </h3>
              <span className="text-xs text-gray-500 font-mono">
                Date: {summary?.closingDate || new Date().toISOString().split('T')[0]}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {closedSuccess ? (
            <div className="text-center py-10 space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h4 className="text-base font-bold text-gray-900">Register Closed Successfully</h4>
              <p className="text-xs text-gray-500">The day-end reconciliation report has been logged to audit.</p>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#D9232E] text-xs rounded-lg font-medium flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Collections Summary */}
              {summary && (
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-2 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Opening Float:</span>
                    <span className="font-mono text-gray-900">₹{summary.openingFloat?.toFixed(2) || '0.00'}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Cash Sales Collected:</span>
                    <span className="font-mono text-gray-900">₹{summary.cashCollected?.toFixed(2) || '0.00'}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>UPI Digital Collections:</span>
                    <span className="font-mono text-gray-900">₹{summary.upiCollected?.toFixed(2) || '0.00'}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Card Terminal Collections:</span>
                    <span className="font-mono text-gray-900">₹{summary.cardCollected?.toFixed(2) || '0.00'}</span>
                  </div>
                  <div className="pt-2 border-t border-gray-200 flex justify-between font-bold text-gray-900">
                    <span>Expected Drawer Cash:</span>
                    <span className="font-mono text-base text-gray-900">₹{summary.expectedCash?.toFixed(2) || '0.00'}</span>
                  </div>
                </div>
              )}

              {/* Actual Cash Counted */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700 block">
                  Actual Cash Counted in Drawer (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={actualCash}
                  onChange={e => setActualCash(e.target.value)}
                  className="w-full px-3 py-2 text-base font-bold font-mono bg-white border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              {/* Difference Indication */}
              <div className="p-3 rounded-lg border flex items-center justify-between text-xs font-bold">
                <span className="text-gray-700">Discrepancy / Over-Short:</span>
                <span className={`font-mono text-sm ${cashDiff === 0 ? 'text-emerald-600' : cashDiff > 0 ? 'text-blue-600' : 'text-red-600'}`}>
                  {cashDiff === 0 ? 'Exact Match (₹0.00)' : `${cashDiff > 0 ? '+' : ''}₹${cashDiff.toFixed(2)}`}
                </span>
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700 block">
                  Closing Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verified by Night Shift Manager..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-lg text-gray-900"
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!closedSuccess && (
          <div className="px-5 py-3.5 border-t border-gray-200 bg-white flex items-center justify-between">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold"
            >
              Cancel
            </button>

            <button
              disabled={loading}
              onClick={handleCloseDay}
              className="px-5 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{loading ? 'Closing Register...' : 'Finalize Day Closing'}</span>
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
