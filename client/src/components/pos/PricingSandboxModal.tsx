import React, { useState } from 'react';
import { X, Calculator, Play, CheckCircle2 } from 'lucide-react';
import { Service, Customer } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  services?: Service[];
  customers?: Customer[];
}

export const PricingSandboxModal: React.FC<Props> = ({
  isOpen,
  onClose,
  services = [],
  customers = []
}) => {
  const safeServices = Array.isArray(services) ? services : [];
  const safeCustomers = Array.isArray(customers) ? customers : [];
  const [selectedServiceId, setSelectedServiceId] = useState<number>(safeServices[0]?.id || 1);
  const [durationMins, setDurationMins] = useState<number>(60);
  const [pauseMins, setPauseMins] = useState<number>(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [useMembershipBenefit, setUseMembershipBenefit] = useState<boolean>(false);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSimulate = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/services/pricing/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: selectedServiceId,
          durationMinutes: Number(durationMins),
          pauseMinutes: Number(pauseMins),
          customerId: selectedCustomerId ? Number(selectedCustomerId) : null,
          useMembershipBenefit
        })
      });
      const data = await res.json();
      if (data.success) {
        setResult(data.evaluation);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-red-50 text-[#D9232E]">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 leading-tight">
                Pricing Simulator &amp; Rule Tester
              </h3>
              <span className="text-xs text-gray-500">
                Dry-run tariffs, overtime rounding, happy hours, and member free hours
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

        {/* Inputs */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-gray-700 mb-1 font-bold">Select Service</label>
              <select
                value={selectedServiceId}
                onChange={e => setSelectedServiceId(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
              >
                {safeServices.map(s => (
                  <option key={s.id} value={s.id}>{s.name} (₹{s.base_price}/{s.base_duration_mins}m)</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Customer Tier / Member</label>
              <select
                value={selectedCustomerId}
                onChange={e => setSelectedCustomerId(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
              >
                <option value="">Walk-in Guest (Standard Tariff)</option>
                {safeCustomers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.membership_name ? `(${c.membership_name})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Session Duration (Minutes)</label>
              <input
                type="number"
                min="1"
                value={durationMins}
                onChange={e => setDurationMins(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Pause Duration (Minutes)</label>
              <input
                type="number"
                min="0"
                value={pauseMins}
                onChange={e => setPauseMins(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
              />
            </div>
          </div>

          <label className="flex items-center space-x-2 text-xs text-gray-700 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={useMembershipBenefit}
              onChange={e => setUseMembershipBenefit(e.target.checked)}
              className="rounded text-[#D9232E] focus:ring-[#D9232E]"
            />
            <span>Deduct complimentary membership free hour</span>
          </label>

          <button
            onClick={handleSimulate}
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{loading ? 'Evaluating Rules...' : 'Run Pricing Simulation'}</span>
          </button>

          {/* Results Output */}
          {result && (
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                <span className="font-bold text-gray-900">Simulation Outcome</span>
                <span className="text-xl font-bold font-mono text-[#D9232E]">
                  ₹{(result.finalAmount || 0).toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-gray-600">
                <div>Duration: <strong>{result.totalDurationMins}m</strong></div>
                <div>Billable: <strong>{result.billableMins}m</strong></div>
                <div>Base Rate: <strong>₹{result.baseCharge?.toFixed(2)}</strong> {result.minChargeApplied && <span className="text-[10px] text-[#84353F] block font-medium">(Floor ₹{result.minChargeAmount} applied over ₹{result.rawBaseCharge})</span>}</div>
                <div>Discounts: <strong className="text-emerald-600">-₹{result.discountAmount?.toFixed(2)}</strong></div>
                <div>Taxable: <strong>₹{result.taxableAmount?.toFixed(2)}</strong></div>
                <div>GST: <strong>₹{(result.cgstAmount + result.sgstAmount)?.toFixed(2)}</strong></div>
              </div>

              {result.appliedRules && result.appliedRules.length > 0 && (
                <div className="pt-2 border-t border-gray-200">
                  <span className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Applied Rules</span>
                  <div className="space-y-0.5">
                    {result.appliedRules.map((r: string, idx: number) => (
                      <div key={idx} className="text-[11px] text-gray-700 flex items-center space-x-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>{r}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-200 bg-white flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
