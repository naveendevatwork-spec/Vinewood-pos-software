import React, { useState, useEffect } from 'react';
import { Store, Building, Phone, Mail, MapPin, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { GSTSettings } from '../../types';

export const ShopConfig: React.FC = () => {
  const [formData, setFormData] = useState<Partial<GSTSettings>>({
    trade_name: '',
    legal_name: '',
    phone: '',
    email: '',
    address_line1: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const fetchShopDetails = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.success && data.gstSettings) {
        setFormData({
          trade_name: data.gstSettings.trade_name || '',
          legal_name: data.gstSettings.legal_name || '',
          phone: data.gstSettings.phone || '',
          email: data.gstSettings.email || '',
          address_line1: data.gstSettings.address_line1 || ''
        });
      }
    } catch (e: any) {
      console.error('[ShopConfig] Failed to load shop settings:', e);
      setErrorMessage('Failed to load shop settings. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShopDetails();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setErrorMessage('');

    try {
      const res = await fetch('/api/settings/receipt', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (data.success) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3500);
        fetchShopDetails();
      } else {
        setErrorMessage(data.error || 'Failed to update shop details.');
      }
    } catch (e: any) {
      console.error('[ShopConfig] Save error:', e);
      setErrorMessage(e.message || 'Network error saving shop settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 select-none max-w-4xl font-sans">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-black text-[#2E070F] flex items-center space-x-2">
            <span className="p-2 rounded-xl bg-[#84353F] text-white">
              <Store className="w-5 h-5" />
            </span>
            <span>Shop Profile &amp; Venue Details</span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage official shop trade name, registered business entity, contact numbers, and venue address.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchShopDetails}
          disabled={loading}
          className="px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-200 rounded-xl shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#84353F]' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {saved && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2.5 shadow-2xs">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Shop profile details updated successfully!</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center space-x-2.5 shadow-2xs">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSave} className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-xs text-xs">
        
        {/* Business Names */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-gray-700 mb-1.5 font-bold flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-[#84353F]" />
              <span>Shop Trade Display Name</span>
            </label>
            <input
              type="text"
              required
              value={formData.trade_name || ''}
              onChange={e => setFormData({ ...formData, trade_name: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-bold focus:outline-none focus:border-[#84353F] focus:bg-white transition-colors"
              placeholder="e.g. VINEWOOD"
            />
            <p className="text-[10.5px] text-gray-400 mt-1">The primary customer-facing brand name displayed across POS and receipts.</p>
          </div>

          <div>
            <label className="block text-gray-700 mb-1.5 font-bold flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-[#84353F]" />
              <span>Legal Business / Entity Name</span>
            </label>
            <input
              type="text"
              value={formData.legal_name || ''}
              onChange={e => setFormData({ ...formData, legal_name: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-semibold focus:outline-none focus:border-[#84353F] focus:bg-white transition-colors"
              placeholder="e.g. VINEWOOD ENTERTAINMENT LLP"
            />
            <p className="text-[10.5px] text-gray-400 mt-1">Registered firm or corporate entity for official compliance.</p>
          </div>
        </div>

        {/* Contact Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-gray-700 mb-1.5 font-bold flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#84353F]" />
              <span>Official Phone Number</span>
            </label>
            <input
              type="text"
              value={formData.phone || ''}
              onChange={e => setFormData({ ...formData, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-mono font-semibold focus:outline-none focus:border-[#84353F] focus:bg-white transition-colors"
              placeholder="e.g. +91 98765 43210"
            />
          </div>

          <div>
            <label className="block text-gray-700 mb-1.5 font-bold flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#84353F]" />
              <span>Official Contact Email</span>
            </label>
            <input
              type="email"
              value={formData.email || ''}
              onChange={e => setFormData({ ...formData, email: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F] focus:bg-white transition-colors"
              placeholder="e.g. support@vinewood.in"
            />
          </div>
        </div>

        {/* Address */}
        <div>
          <label className="block text-gray-700 mb-1.5 font-bold flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#84353F]" />
            <span>Registered Venue Address (Multiline supported)</span>
          </label>
          <textarea
            rows={3}
            value={formData.address_line1 || ''}
            onChange={e => setFormData({ ...formData, address_line1: e.target.value })}
            className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F] focus:bg-white transition-colors"
            placeholder="e.g. 104 Brigade Road, MG Road Corner&#10;Bengaluru, Karnataka - 560001"
          />
          <p className="text-[10.5px] text-gray-400 mt-1">Physical store address printed on bills and invoices.</p>
        </div>

        {/* Save Button */}
        <div className="pt-2 flex items-center justify-end">
          <button
            type="submit"
            disabled={saving || loading}
            className={`px-5 py-2.5 rounded-xl bg-[#84353F] hover:bg-[#6c2630] text-white font-extrabold text-xs shadow-md transition-all flex items-center space-x-1.5 cursor-pointer active:scale-98 ${
              saving ? 'opacity-60 cursor-not-allowed' : ''
            }`}
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>{saving ? 'Saving Changes...' : 'Save Shop Profile'}</span>
          </button>
        </div>

      </form>
    </div>
  );
};
