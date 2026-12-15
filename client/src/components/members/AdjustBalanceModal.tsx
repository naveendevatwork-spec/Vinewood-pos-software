import React, { useState } from 'react';
import { X, Clock, Wallet, Sparkles, Check, AlertCircle, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../utils/api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  member: any;
  onSuccess: () => void;
}

export const AdjustBalanceModal: React.FC<Props> = ({
  isOpen,
  onClose,
  member,
  onSuccess
}) => {
  const [adjustType, setAdjustType] = useState<'HOURS' | 'MINUTES' | 'WALLET' | 'POINTS'>('HOURS');
  const [adjustAction, setAdjustAction] = useState<'ADD' | 'DEDUCT'>('ADD');
  const [adjustAmount, setAdjustAmount] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustStaff, setAdjustStaff] = useState<string>('Manager');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !member) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(adjustAmount);
    if (isNaN(val) || val <= 0) {
      setErrorMsg('Please enter a valid positive number for adjustment.');
      return;
    }
    if (!adjustReason.trim()) {
      setErrorMsg('Please provide a reason for the adjustment audit log.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const delta = adjustAction === 'ADD' ? val : -val;

    try {
      const res = await apiFetch('/api/memberships/adjust-balance', {
        method: 'POST',
        body: JSON.stringify({
          customerId: member.id || member.customer_id,
          customerMembershipId: member.customer_membership_id || member.active_membership_id,
          adjustmentType: adjustType,
          deltaValue: delta,
          reason: adjustReason.trim(),
          staffName: adjustStaff.trim() || 'Staff'
        })
      });

      const data = await res.json();
      if (data.success) {
        onSuccess();
        onClose();
      } else {
        setErrorMsg(data.error || 'Failed to adjust balance.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Network error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-[#FAF7F7] text-[#2E070F] rounded-[32px] w-full max-w-md shadow-2xl border border-white/80 overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="p-6 bg-gradient-to-r from-[#20050A] via-[#350A12] to-[#20050A] text-white flex items-center justify-between border-b border-[#4A1620]">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#84353F] text-rose-100">
                Audit Trail Tracked
              </span>
              <span className="text-xs font-mono text-rose-200/80">
                ID #{member.id || member.customer_id}
              </span>
            </div>
            <h3 className="text-lg font-black tracking-tight text-white mt-1">
              Adjust Member Balance
            </h3>
            <span className="text-xs text-rose-200/70 font-medium">
              Member: {member.name || member.customer_name}
            </span>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          
          {/* Target Type Selector */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
              Select Balance to Adjust
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'HOURS', label: 'Hours', icon: Clock },
                { id: 'MINUTES', label: 'Mins', icon: Clock },
                { id: 'WALLET', label: 'Wallet (₹)', icon: Wallet },
                { id: 'POINTS', label: 'Points', icon: Sparkles }
              ].map(t => {
                const Icon = t.icon;
                const isSel = adjustType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdjustType(t.id as any)}
                    className={`py-2 px-1 rounded-xl text-xs font-black flex flex-col items-center justify-center space-y-1 transition-all cursor-pointer border ${
                      isSel
                        ? 'bg-[#84353F] text-white border-[#84353F] shadow-sm'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-[#84353F]/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Direction (Add or Deduct) */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
              Action
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustAction('ADD')}
                className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  adjustAction === 'ADD'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-white text-gray-700 border-gray-200'
                }`}
              >
                + Add / Credit Balance
              </button>
              <button
                type="button"
                onClick={() => setAdjustAction('DEDUCT')}
                className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  adjustAction === 'DEDUCT'
                    ? 'bg-rose-700 text-white border-rose-700 shadow-sm'
                    : 'bg-white text-gray-700 border-gray-200'
                }`}
              >
                - Deduct Balance
              </button>
            </div>
          </div>

          {/* Amount Input */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
              Amount to {adjustAction === 'ADD' ? 'Add' : 'Deduct'} *
            </label>
            <div className="relative">
              <input
                type="number"
                step={adjustType === 'HOURS' ? '0.5' : '1'}
                min="0.1"
                placeholder={adjustType === 'HOURS' ? 'e.g. 2.5' : 'e.g. 500'}
                value={adjustAmount}
                onChange={e => setAdjustAmount(e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-mono font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                required
              />
              <span className="absolute right-3.5 top-2.5 text-xs text-gray-400 font-bold">
                {adjustType === 'HOURS' ? 'Hours' : adjustType === 'MINUTES' ? 'Mins' : adjustType === 'WALLET' ? 'INR' : 'Points'}
              </span>
            </div>
          </div>

          {/* Reason for Audit Log */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
              Reason / Justification (Required for Audit Trail) *
            </label>
            <input
              type="text"
              placeholder="e.g. Complimentary weekend bonus, goodwill credit, tournament prize..."
              value={adjustReason}
              onChange={e => setAdjustReason(e.target.value)}
              className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
              required
            />
          </div>

          {/* Staff Attribution */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-1.5">
              Authorized By (Staff Member)
            </label>
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-[#84353F] shrink-0" />
              <input
                type="text"
                value={adjustStaff}
                onChange={e => setAdjustStaff(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                placeholder="Manager / Owner"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Action buttons */}
          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-maroon flex items-center space-x-1.5 transition-all cursor-pointer border border-white/20 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving...' : 'Apply & Record Audit'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
