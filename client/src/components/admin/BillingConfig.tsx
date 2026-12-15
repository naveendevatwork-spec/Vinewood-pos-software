import React, { useState, useEffect } from 'react';
import { DollarSign, Hash, Check, RefreshCw, AlertCircle, Sparkles, Layers } from 'lucide-react';
import { BillingSettings } from '../../types';

export const BillingConfig: React.FC = () => {
  const [settings, setSettings] = useState<BillingSettings>({
    startingSeries: 'VW001',
    autoEnabled: true,
    customAllowed: true,
    nextOrderNumber: 'VW001'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/settings/billing');
      const data = await res.json();
      if (data.success) {
        setSettings({
          startingSeries: data.startingSeries || 'VW001',
          autoEnabled: Boolean(data.autoEnabled),
          customAllowed: Boolean(data.customAllowed),
          nextOrderNumber: data.nextOrderNumber || 'VW001',
          prefix: data.prefix,
          digits: data.digits
        });
      }
    } catch (e: any) {
      console.error('Failed to load billing settings', e);
      setErrorMessage('Failed to load settings. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSavedMessage(false);

    try {
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/settings/billing', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          startingSeries: settings.startingSeries,
          autoEnabled: settings.autoEnabled,
          customAllowed: settings.customAllowed
        })
      });

      const data = await res.json();
      if (data.success) {
        setSettings(prev => ({
          ...prev,
          startingSeries: data.startingSeries,
          autoEnabled: data.autoEnabled,
          customAllowed: data.customAllowed,
          nextOrderNumber: data.nextOrderNumber
        }));
        setSavedMessage(true);
        setTimeout(() => setSavedMessage(false), 3500);
      } else {
        setErrorMessage(data.error || 'Failed to update billing settings.');
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  // Generate demonstration sequence pills from current starting series
  const generateDemoSequence = (series: string) => {
    const match = series.match(/^(.*?)(\d+)$/);
    if (!match) return ['VW001', 'VW002', 'VW003'];
    const prefix = match[1];
    const digits = match[2].length;
    const startNum = parseInt(match[2], 10);

    return [
      `${prefix}${String(startNum).padStart(digits, '0')}`,
      `${prefix}${String(startNum + 1).padStart(digits, '0')}`,
      `${prefix}${String(startNum + 2).padStart(digits, '0')}`,
      `${prefix}${String(startNum + 3).padStart(digits, '0')}`
    ];
  };

  const demoPills = generateDemoSequence(settings.startingSeries);

  return (
    <div className="space-y-6 select-none animate-in fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center space-x-2">
            <span className="p-2 rounded-xl bg-[#84353F] text-white">
              <Hash className="w-5 h-5" />
            </span>
            <span>Billing &amp; Order Series Configuration</span>
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Configure automatic order numbering series, starting sequence, custom manual overrides, and collision rules
          </p>
        </div>

        <button
          onClick={fetchSettings}
          disabled={loading}
          className="px-3.5 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-200 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#84353F]' : ''}`} />
          <span>Refresh Next No.</span>
        </button>
      </div>

      {savedMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2 shadow-xs">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Order numbering settings saved successfully! Future orders will increment from this series.</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-[#D9232E] text-xs font-bold flex items-center space-x-2 shadow-xs">
          <AlertCircle className="w-4 h-4 text-[#D9232E] shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Settings Card */}
      <form onSubmit={handleSave} className="bg-white border border-gray-200 rounded-3xl p-6 shadow-sm space-y-6">
        
        {/* Next Available Order Badge Banner */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-stone-50 via-[#FAF7F7] to-rose-50 border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-0.5">
              Live Sequence Status
            </span>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-extrabold text-gray-800">Next Available Order Number:</span>
              <span className="px-3 py-1 rounded-xl bg-[#84353F] text-white font-mono font-black text-sm tracking-wide shadow-sm">
                {settings.nextOrderNumber}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              Guaranteed unique across both Cafe POS and Entertainment bills. Collisions are automatically prevented.
            </p>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-[10px] uppercase font-bold text-gray-400 block">Sequence Progression</span>
            <div className="flex items-center space-x-1.5 mt-1 font-mono text-xs">
              {demoPills.map((pill, idx) => (
                <React.Fragment key={idx}>
                  <span className={`px-2 py-0.5 rounded-md font-bold ${idx === 0 ? 'bg-[#84353F]/10 text-[#84353F] border border-[#84353F]/30' : 'bg-gray-100 text-gray-600'}`}>
                    {pill}
                  </span>
                  {idx < demoPills.length - 1 && <span className="text-gray-300">→</span>}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>

        {/* Form Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          
          {/* Starting Series Input */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-800">
              Starting Order Number / Series
            </label>
            <input
              type="text"
              value={settings.startingSeries}
              onChange={e => setSettings({ ...settings, startingSeries: e.target.value })}
              placeholder="e.g. VW001 or ORD0001"
              required
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-mono font-bold text-sm focus:outline-none focus:border-[#84353F] focus:bg-white transition-colors"
            />
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Supports prefix + digits (e.g. <strong className="text-gray-700">VW001</strong>, <strong className="text-gray-700">VINEWOOD100</strong>, <strong className="text-gray-700">ORD0001</strong>). Leading zeros are strictly preserved when incrementing (e.g. VW009 → VW010).
            </p>
          </div>

          {/* Automatic Numbering Toggle */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-800">
              Automatic Series Increment
            </label>
            <div className="flex items-center space-x-2 bg-gray-50 p-1.5 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setSettings({ ...settings, autoEnabled: true })}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  settings.autoEnabled
                    ? 'bg-[#84353F] text-white shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                ON (Automatic)
              </button>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, autoEnabled: false })}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  !settings.autoEnabled
                    ? 'bg-white text-gray-800 shadow-xs border border-gray-200'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                OFF (Manual Only)
              </button>
            </div>
            <p className="text-[11px] text-gray-500">
              When ON, the system automatically advances the series (e.g. VW042 → VW043) without requiring staff typing.
            </p>
          </div>

          {/* Custom Manual Override Permission */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-800">
              Allow Custom Manual Order Number Override
            </label>
            <div className="flex items-center space-x-2 bg-gray-50 p-1.5 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setSettings({ ...settings, customAllowed: true })}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  settings.customAllowed
                    ? 'bg-[#84353F] text-white shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                ON (Allowed)
              </button>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, customAllowed: false })}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  !settings.customAllowed
                    ? 'bg-white text-gray-800 shadow-xs border border-gray-200'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                OFF (Disabled)
              </button>
            </div>
            <p className="text-[11px] text-gray-500">
              Enables the optional <strong className="text-gray-700">[ Use Custom ]</strong> toggle in POS so staff can enter custom references like <em>VIP-2026-05</em> or <em>BIRTHDAY001</em>.
            </p>
          </div>

          {/* Duplicate Safety Note Card */}
          <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-1">
            <span className="text-[10px] uppercase font-bold text-stone-500 flex items-center space-x-1">
              <Sparkles className="w-3 h-3 text-[#84353F]" />
              <span>Duplicate Protection</span>
            </span>
            <p className="text-[11px] text-stone-700 leading-relaxed font-medium">
              Every finalized order number is protected by a unique database constraint. If staff attempts to reuse an existing number, the system will immediately reject it with:
            </p>
            <span className="block text-[11px] font-mono font-bold text-[#84353F] bg-white px-2.5 py-1 rounded-lg border border-stone-200">
              &quot;Order number already exists. Please use a different order number.&quot;
            </span>
          </div>

        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-gray-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold transition-all shadow-md flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>{saving ? 'Saving Changes...' : 'Save Order Series Settings'}</span>
          </button>
        </div>

      </form>
    </div>
  );
};
