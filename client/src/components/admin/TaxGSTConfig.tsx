import React, { useState, useEffect } from 'react';
import { Check, ShieldAlert, FileText, ToggleLeft, ToggleRight, Building, Percent, Eye } from 'lucide-react';
import { GSTSettings } from '../../types';

export const TaxGSTConfig: React.FC = () => {
  const [gst, setGst] = useState<GSTSettings | null>(null);
  const [formData, setFormData] = useState<Partial<GSTSettings>>({});
  const [savedMsg, setSavedMsg] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchGst = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.success && data.gstSettings) {
        setGst(data.gstSettings);
        setFormData({
          ...data.gstSettings,
          gst_enabled: data.gstSettings.gst_enabled !== undefined ? (Number(data.gstSettings.gst_enabled) === 1 ? 1 : 0) : 1
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchGst();
  }, []);

  const handleToggleGst = async () => {
    const newStatus = isGstEnabled ? 0 : 1;
    setFormData(prev => ({ ...prev, gst_enabled: newStatus }));
    try {
      const res = await fetch('/api/settings/gst/toggle', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gst_enabled: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        setGst(data.gstSettings);
        setFormData(prev => ({
          ...prev,
          ...data.gstSettings,
          gst_enabled: data.gst_enabled
        }));
        window.dispatchEvent(new CustomEvent('gst-settings-updated', { detail: { gst_enabled: data.gst_enabled } }));
        setSavedMsg(true);
        setTimeout(() => setSavedMsg(false), 3500);
      }
    } catch (e) {
      console.error('Failed to toggle GST status', e);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/settings/gst', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (data.success) {
        setSavedMsg(true);
        setTimeout(() => setSavedMsg(false), 3500);
        fetchGst();
        window.dispatchEvent(new CustomEvent('gst-settings-updated', { detail: { gst_enabled: formData.gst_enabled } }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  if (!gst) return <div className="p-4 text-xs text-gray-400">Loading statutory tax configuration...</div>;

  const isGstEnabled = Boolean(formData.gst_enabled === 1 || formData.gst_enabled === true);

  return (
    <div className="space-y-6 select-none max-w-5xl">
      <div className="pb-3 border-b border-gray-200">
        <h2 className="text-base font-bold text-gray-900">GST &amp; Statutory Tax Configuration</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Authoritative master control for Indian GSTIN, CGST/SGST rate rules, tax calculation mode, and customer invoice presentation.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        
        {savedMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2.5 shadow-xs">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">GST &amp; invoice tax configuration updated successfully! Changes apply immediately to new customer bills without altering historical records.</span>
          </div>
        )}

        {/* Master GST Control Card */}
        <div className={`p-5 rounded-xl border transition-all ${
          isGstEnabled
            ? 'bg-rose-50/50 border-rose-200 shadow-xs'
            : 'bg-gray-50 border-gray-200'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center space-x-2">
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${isGstEnabled ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                <h3 className="text-sm font-bold text-gray-900">Master Statutory Tax (GST) Status</h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  isGstEnabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-gray-100 text-gray-600 border-gray-200'
                }`}>
                  {isGstEnabled ? 'GST ENABLED' : 'GST DISABLED'}
                </span>
              </div>
              <p className="text-xs text-gray-600 max-w-2xl">
                {isGstEnabled
                  ? 'Bills generate with statutory CGST & SGST taxes, calculate line-item tax rates, and print registered GSTIN details.'
                  : 'Bills generate in non-GST mode (Grand Total = Subtotal + Addons - Discounts). GSTIN, tax lines, and GST breakdowns are hidden from customer bills.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleGst}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs ${
                isGstEnabled
                  ? 'bg-[#621F29] text-white hover:bg-[#4A1820]'
                  : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
              }`}
            >
              {isGstEnabled ? (
                <>
                  <ToggleRight className="w-5 h-5 text-emerald-400" />
                  <span>GST is Enabled</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-5 h-5 text-gray-500" />
                  <span>GST is Disabled</span>
                </>
              )}
            </button>
          </div>

          {/* Legal Compliance Disclaimer */}
          <div className="mt-3.5 pt-3 border-t border-gray-200/70 flex items-start space-x-2 text-[11px] text-gray-500">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              <strong className="text-gray-700 font-semibold">Important Notice:</strong> Do not treat the software toggle as a determination of the business&apos;s legal tax obligations. Consult your chartered accountant or tax advisor regarding statutory compliance requirements.
            </p>
          </div>
        </div>

        {/* Primary GST Identification & Calculation Settings */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2 pb-2 border-b border-gray-100">
            <Building className="w-4 h-4 text-[#84353F]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Business Registration &amp; Tax Identification</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-gray-700 mb-1 font-bold">Trade Display Name</label>
              <input
                type="text"
                value={formData.trade_name || ''}
                onChange={e => setFormData({ ...formData, trade_name: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-semibold focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. VINEWOOD"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Legal Business Entity Name</label>
              <input
                type="text"
                value={formData.legal_name || ''}
                onChange={e => setFormData({ ...formData, legal_name: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-semibold focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. VINEWOOD ENTERTAINMENT LLP"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">GSTIN (15-character Tax ID)</label>
              <input
                type="text"
                value={formData.gstin || ''}
                onChange={e => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                disabled={!isGstEnabled}
                className={`w-full px-3 py-2 border rounded-lg font-mono uppercase font-bold focus:outline-none focus:border-[#84353F] ${
                  isGstEnabled ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                }`}
                placeholder="e.g. 29AAAAA0000A1Z5"
              />
              {!isGstEnabled && (
                <span className="text-[10px] text-gray-400 mt-0.5 block italic">Disabled while GST is OFF</span>
              )}
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Place of Business / State</label>
              <input
                type="text"
                value={formData.state || ''}
                onChange={e => setFormData({ ...formData, state: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. Kerala / Karnataka"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">State Code (2-digit GST prefix)</label>
              <input
                type="text"
                value={formData.state_code || ''}
                onChange={e => setFormData({ ...formData, state_code: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. 29 or 32"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Invoice Prefix</label>
              <input
                type="text"
                value={formData.invoice_prefix || ''}
                onChange={e => setFormData({ ...formData, invoice_prefix: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-mono uppercase focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. VW-2026-"
              />
            </div>
          </div>
        </div>

        {/* Tax Rates and Calculation Strategy */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2 pb-2 border-b border-gray-100">
            <Percent className="w-4 h-4 text-[#84353F]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Tax Rates &amp; Calculation Rules</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-gray-700 mb-1 font-bold">Default Entertainment GST (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={formData.default_entertainment_gst_rate ?? 18}
                onChange={e => setFormData({ ...formData, default_entertainment_gst_rate: Number(e.target.value) })}
                disabled={!isGstEnabled}
                className={`w-full px-3 py-2 border rounded-lg font-mono focus:outline-none focus:border-[#84353F] ${
                  isGstEnabled ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                }`}
              />
              <span className="text-[10px] text-gray-500 mt-0.5 block">
                {isGstEnabled ? 'Splits into CGST (50%) + SGST (50%)' : '0% in non-GST mode'}
              </span>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Default Café Food &amp; Beverage GST (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={formData.default_cafe_gst_rate ?? 5}
                onChange={e => setFormData({ ...formData, default_cafe_gst_rate: Number(e.target.value) })}
                disabled={!isGstEnabled}
                className={`w-full px-3 py-2 border rounded-lg font-mono focus:outline-none focus:border-[#84353F] ${
                  isGstEnabled ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                }`}
              />
              <span className="text-[10px] text-gray-500 mt-0.5 block">
                {isGstEnabled ? 'Splits into CGST (50%) + SGST (50%)' : '0% in non-GST mode'}
              </span>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Tax Calculation Mode</label>
              <select
                value={formData.tax_calculation_mode || 'EXCLUSIVE'}
                onChange={e => setFormData({ ...formData, tax_calculation_mode: e.target.value as any })}
                disabled={!isGstEnabled}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-[#84353F] ${
                  isGstEnabled ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                }`}
              >
                <option value="EXCLUSIVE">Exclusive (Tax added on top of menu price)</option>
                <option value="INCLUSIVE">Inclusive (Prices include applicable tax)</option>
              </select>
              <span className="text-[10px] text-gray-500 mt-0.5 block">Standard Indian POS model is Exclusive</span>
            </div>
          </div>
        </div>

        {/* Invoice & Thermal Bill Presentation Controls */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2 pb-2 border-b border-gray-100">
            <Eye className="w-4 h-4 text-[#84353F]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Invoice Presentation &amp; Visibility Controls</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="flex items-start space-x-2.5 p-3 rounded-lg border border-gray-200 bg-gray-50/50 cursor-pointer hover:bg-gray-50">
              <input
                type="checkbox"
                checked={Boolean(formData.show_gstin_on_bill ?? 1)}
                onChange={e => setFormData({ ...formData, show_gstin_on_bill: e.target.checked ? 1 : 0 })}
                disabled={!isGstEnabled}
                className="mt-0.5 rounded text-[#84353F] focus:ring-[#84353F]"
              />
              <div>
                <span className="font-bold text-gray-800 block">Show GSTIN on bills and thermal receipts</span>
                <span className="text-[10px] text-gray-500">Prints the 15-digit GSTIN under the business header when GST is active.</span>
              </div>
            </label>

            <label className="flex items-start space-x-2.5 p-3 rounded-lg border border-gray-200 bg-gray-50/50 cursor-pointer hover:bg-gray-50">
              <input
                type="checkbox"
                checked={Boolean(formData.show_tax_breakdown_on_bill ?? 1)}
                onChange={e => setFormData({ ...formData, show_tax_breakdown_on_bill: e.target.checked ? 1 : 0 })}
                disabled={!isGstEnabled}
                className="mt-0.5 rounded text-[#84353F] focus:ring-[#84353F]"
              />
              <div>
                <span className="font-bold text-gray-800 block">Show itemized CGST / SGST breakdown</span>
                <span className="text-[10px] text-gray-500">Prints separate CGST &amp; SGST rows in the summary before Grand Total.</span>
              </div>
            </label>
          </div>
        </div>

        {/* Contact and Registered Address */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center space-x-2 pb-2 border-b border-gray-100">
            <FileText className="w-4 h-4 text-[#84353F]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Official Contact &amp; Registered Venue Address</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-gray-700 mb-1 font-bold">Official Business Phone</label>
              <input
                type="text"
                value={formData.phone || ''}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. +91 98765 43210"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Official Business Email</label>
              <input
                type="email"
                value={formData.email || ''}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. billing@vinewood.in"
              />
            </div>
          </div>

          <div>
            <label className="block text-gray-700 mb-1 font-bold text-xs">Registered Venue Address (multiline)</label>
            <textarea
              rows={2}
              value={formData.address_line1 || ''}
              onChange={e => setFormData({ ...formData, address_line1: e.target.value })}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#84353F]"
              placeholder="e.g. Vazhuthacaud, Thiruvananthapuram, Kerala - 695014"
            />
          </div>
        </div>

        {/* Submit Bar */}
        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white font-bold text-xs shadow-maroon transition-all cursor-pointer flex items-center space-x-2 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save GST & Tax Settings'}</span>
          </button>
        </div>

      </form>
    </div>
  );
};
