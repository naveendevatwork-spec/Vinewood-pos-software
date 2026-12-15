import React, { useState, useEffect } from 'react';
import { Printer, QrCode, Check, Eye, Layout, Type, Image as ImageIcon } from 'lucide-react';
import QRCode from 'qrcode';
import { GSTSettings } from '../../types';

export const ReceiptConfig: React.FC = () => {
  const [formData, setFormData] = useState<Partial<GSTSettings>>({});
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewQrUrl, setPreviewQrUrl] = useState<string>('');

  const fetchGst = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.success && data.gstSettings) {
        setFormData({
          ...data.gstSettings,
          upi_qr_enabled: data.gstSettings.upi_qr_enabled ?? data.gstSettings.show_upi_qr_on_receipt ?? 0,
          show_upi_qr_on_receipt: data.gstSettings.upi_qr_enabled ?? data.gstSettings.show_upi_qr_on_receipt ?? 0
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchGst();
  }, []);

  const isQrEnabled = Boolean(
    (formData.upi_qr_enabled !== undefined && formData.upi_qr_enabled !== 0 && formData.upi_qr_enabled !== false) ||
    (formData.show_upi_qr_on_receipt !== undefined && formData.show_upi_qr_on_receipt !== 0 && formData.show_upi_qr_on_receipt !== false)
  );

  useEffect(() => {
    if (isQrEnabled && formData.upi_id) {
      const payee = encodeURIComponent(formData.upi_payee_name || formData.trade_name || 'VINEWOOD');
      const uri = `upi://pay?pa=${encodeURIComponent(formData.upi_id)}&pn=${payee}&am=302.40&cu=INR&tn=${encodeURIComponent('Receipt Preview')}`;
      QRCode.toDataURL(uri, { width: 130, margin: 1 })
        .then(url => setPreviewQrUrl(url))
        .catch(err => {
          console.error('[QR] Preview generation error:', err);
          setPreviewQrUrl('');
        });
    } else {
      setPreviewQrUrl('');
    }
  }, [isQrEnabled, formData.upi_id, formData.upi_payee_name, formData.trade_name]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...formData,
        upi_qr_enabled: isQrEnabled ? 1 : 0,
        show_upi_qr_on_receipt: isQrEnabled ? 1 : 0
      };

      const res = await fetch('/api/settings/receipt', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3500);
        fetchGst();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const isGstActive = Boolean(formData.gst_enabled === 1 || formData.gst_enabled === true);

  return (
    <div className="space-y-6 select-none max-w-6xl">
      <div className="pb-3 border-b border-gray-200">
        <h2 className="text-base font-bold text-gray-900">Receipt Design &amp; Thermal Printer Configuration</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Configure shop details, multiline address, thermal paper size, headers, footers, terms, layout spacing, and dynamic UPI payment QR.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Editor Column (7 cols) */}
        <form onSubmit={handleSave} className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-5 space-y-5 shadow-xs text-xs">
          {saved && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2.5 shadow-xs">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-medium">Receipt layout and print settings saved successfully! All previews and thermal printouts are updated.</span>
            </div>
          )}

          {/* Section: Shop Identity */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2 pb-1.5 border-b border-gray-100">
              <Printer className="w-4 h-4 text-[#84353F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Shop Header &amp; Contact Details</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-700 mb-1 font-bold">Shop Trade Display Name</label>
                <input
                  type="text"
                  value={formData.trade_name || ''}
                  onChange={e => setFormData({ ...formData, trade_name: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-semibold focus:outline-none focus:border-[#84353F]"
                  placeholder="e.g. VINEWOOD"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Legal Business Name</label>
                <input
                  type="text"
                  value={formData.legal_name || ''}
                  onChange={e => setFormData({ ...formData, legal_name: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                  placeholder="e.g. VINEWOOD ENTERTAINMENT LLP"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Official Phone Number</label>
                <input
                  type="text"
                  value={formData.phone || ''}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#84353F]"
                  placeholder="e.g. +91 98765 43210"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Official Email</label>
                <input
                  type="email"
                  value={formData.email || ''}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                  placeholder="e.g. contact@vinewood.in"
                />
              </div>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Registered Venue Address (Multiline supported)</label>
              <textarea
                rows={2}
                value={formData.address_line1 || ''}
                onChange={e => setFormData({ ...formData, address_line1: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="e.g. 104 Brigade Road, MG Road Corner&#10;Bengaluru, Karnataka - 560001"
              />
            </div>
          </div>

          {/* Section: Logo & Paper Size */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center space-x-2 pb-1.5 border-b border-gray-100">
              <Layout className="w-4 h-4 text-[#84353F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Paper Layout &amp; Logo Settings</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-gray-700 mb-1 font-bold">Paper Size</label>
                <select
                  value={formData.receipt_paper_size || '80mm'}
                  onChange={e => setFormData({ ...formData, receipt_paper_size: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                >
                  <option value="80mm">Thermal 80mm Standard (Default)</option>
                  <option value="58mm">Thermal 58mm Compact</option>
                  <option value="A4">Standard A4 Full Page</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Receipt Font Size</label>
                <select
                  value={formData.receipt_font_size || 'MEDIUM'}
                  onChange={e => setFormData({ ...formData, receipt_font_size: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                >
                  <option value="SMALL">Compact (Small)</option>
                  <option value="MEDIUM">Standard (Medium)</option>
                  <option value="LARGE">Large (High Legibility)</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Receipt Padding</label>
                <select
                  value={formData.receipt_padding || 'NORMAL'}
                  onChange={e => setFormData({ ...formData, receipt_padding: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                >
                  <option value="COMPACT">Compact / Paper Saving</option>
                  <option value="NORMAL">Standard Balanced</option>
                  <option value="SPACIOUS">Spacious / Executive</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-gray-700 mb-1 font-bold">Brand Logo URL (Optional)</label>
                <input
                  type="text"
                  value={formData.logo_url || ''}
                  onChange={e => setFormData({ ...formData, logo_url: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                  placeholder="https://example.com/logo.png"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Date &amp; Time Presentation</label>
                <select
                  value={formData.date_time_format || 'DD/MM/YYYY hh:mm A'}
                  onChange={e => setFormData({ ...formData, date_time_format: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                >
                  <option value="DD/MM/YYYY hh:mm A">DD/MM/YYYY hh:mm A (12-hour IST)</option>
                  <option value="YYYY-MM-DD HH:mm">YYYY-MM-DD HH:mm (24-hour)</option>
                  <option value="DD MMM YYYY, hh:mm A">DD MMM YYYY, hh:mm A</option>
                </select>
              </div>
            </div>

            <div>
              <label className="flex items-center space-x-2 text-gray-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.show_logo_on_receipt)}
                  onChange={e => setFormData({ ...formData, show_logo_on_receipt: e.target.checked ? 1 : 0 })}
                  className="rounded text-[#84353F] focus:ring-[#84353F]"
                />
                <span>Render brand logo on receipt header</span>
              </label>
            </div>
          </div>

          {/* Section: Custom Messages & Terms */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center space-x-2 pb-1.5 border-b border-gray-100">
              <Type className="w-4 h-4 text-[#84353F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">Header, Footer &amp; Terms Messages</h3>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Receipt Welcome Header</label>
              <input
                type="text"
                value={formData.receipt_header_msg || ''}
                onChange={e => setFormData({ ...formData, receipt_header_msg: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="Welcome to VINEWOOD — Gaming, Lounge & Café"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Thank-you Footer Message</label>
              <input
                type="text"
                value={formData.receipt_footer_msg || ''}
                onChange={e => setFormData({ ...formData, receipt_footer_msg: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="Thank you for visiting! Love from Vinewood!"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">Terms &amp; Refund Policy Note</label>
              <textarea
                rows={2}
                value={formData.receipt_terms || ''}
                onChange={e => setFormData({ ...formData, receipt_terms: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="Goods & services once sold cannot be refunded without supervisor approval."
              />
            </div>
          </div>

          {/* Section: UPI QR Payment Settings */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center space-x-2 pb-1.5 border-b border-gray-100">
              <QrCode className="w-4 h-4 text-[#84353F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">UPI QR Payment Configuration</h3>
            </div>

            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-[11px] text-amber-900">
              <p>
                <strong>Authoritative UPI Setting:</strong> Toggling the checkbox below directly controls whether the standard NPCI UPI QR code is rendered on previews and printed thermal receipts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-700 mb-1 font-bold">UPI Payment ID (VPA) *</label>
                <input
                  type="text"
                  value={formData.upi_id || ''}
                  onChange={e => setFormData({ ...formData, upi_id: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#84353F]"
                  placeholder="e.g. vinewood@upi or mobile@okhdfcbank"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">UPI Payee Display Name</label>
                <input
                  type="text"
                  value={formData.upi_payee_name || ''}
                  onChange={e => setFormData({ ...formData, upi_payee_name: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                  placeholder="e.g. VINEWOOD"
                />
              </div>
            </div>

            <div>
              <label className="block text-gray-700 mb-1 font-bold">UPI Payment Instructions Text</label>
              <input
                type="text"
                value={formData.upi_instructions || ''}
                onChange={e => setFormData({ ...formData, upi_instructions: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#84353F]"
                placeholder="Scan with any UPI App (GPay, PhonePe, Paytm)"
              />
            </div>

            <div className="pt-1">
              <label className="flex items-center space-x-2 text-gray-800 font-bold cursor-pointer p-2 bg-gray-50 rounded-lg border border-gray-200">
                <input
                  type="checkbox"
                  checked={isQrEnabled}
                  onChange={e => {
                    const checked = e.target.checked ? 1 : 0;
                    setFormData({
                      ...formData,
                      upi_qr_enabled: checked,
                      show_upi_qr_on_receipt: checked
                    });
                  }}
                  className="rounded text-[#84353F] focus:ring-[#84353F] w-4 h-4"
                />
                <span>Print dynamic UPI payment QR code on customer bills and thermal receipts</span>
              </label>
            </div>
          </div>

          {/* Section: Visibility Options */}
          <div className="space-y-2 pt-2">
            <label className="block text-gray-700 font-bold">Additional Receipt Meta Visibility</label>
            <div className="space-y-2 text-[11px]">
              <label className="flex items-center space-x-2.5 cursor-pointer p-2.5 bg-gray-50 hover:bg-gray-100/70 rounded-lg border border-gray-200 transition-colors">
                <input
                  type="checkbox"
                  checked={Boolean(formData.show_order_number_on_receipt ?? 1)}
                  onChange={e => setFormData({ ...formData, show_order_number_on_receipt: e.target.checked ? 1 : 0 })}
                  className="rounded text-[#84353F] focus:ring-[#84353F] w-4 h-4"
                />
                <span className="font-semibold text-gray-800">Show Order Number prominently</span>
              </label>
              <label className="flex items-center space-x-2.5 cursor-pointer p-2.5 bg-gray-50 hover:bg-gray-100/70 rounded-lg border border-gray-200 transition-colors">
                <input
                  type="checkbox"
                  checked={Boolean(formData.show_payment_status_on_receipt ?? 0)}
                  onChange={e => setFormData({ ...formData, show_payment_status_on_receipt: e.target.checked ? 1 : 0 })}
                  className="rounded text-[#84353F] focus:ring-[#84353F] w-4 h-4"
                />
                <span className="font-semibold text-gray-800">Show Payment Status</span>
              </label>
              <label className="flex items-center space-x-2.5 cursor-pointer p-2.5 bg-gray-50 hover:bg-gray-100/70 rounded-lg border border-gray-200 transition-colors">
                <input
                  type="checkbox"
                  checked={Boolean(formData.show_recorded_payments_on_receipt ?? 0)}
                  onChange={e => setFormData({ ...formData, show_recorded_payments_on_receipt: e.target.checked ? 1 : 0 })}
                  className="rounded text-[#84353F] focus:ring-[#84353F] w-4 h-4"
                />
                <span className="font-semibold text-gray-800">Show Recorded Payments</span>
              </label>
            </div>
          </div>

          {/* Save Button */}
          <div className="pt-4 border-t border-gray-200 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white font-bold text-xs shadow-maroon transition-all cursor-pointer flex items-center space-x-2 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Receipt Layout'}</span>
            </button>
          </div>
        </form>

        {/* Live Thermal Slip Preview Column (5 cols) */}
        <div className="lg:col-span-5 bg-gray-100 border border-gray-200 rounded-xl p-5 flex flex-col items-center sticky top-4">
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wider flex items-center space-x-1.5">
              <Eye className="w-3.5 h-3.5 text-[#84353F]" />
              <span>Live Thermal Slip Preview</span>
            </span>
            <span className="text-[10px] bg-white px-2 py-0.5 rounded border border-gray-200 font-mono font-bold text-gray-600">
              {formData.receipt_paper_size || '80mm'}
            </span>
          </div>

          {/* Simulated Thermal Paper */}
          <div className={`bg-white text-gray-900 p-5 font-mono rounded-lg shadow-sm border border-gray-200 space-y-2 ${
            formData.receipt_paper_size === '58mm'
              ? 'w-64 text-[10px]'
              : 'w-76 text-[11px]'
          }`}>
            
            {/* Logo if enabled */}
            {Boolean(formData.show_logo_on_receipt) && formData.logo_url && (
              <div className="text-center pb-1">
                <img src={formData.logo_url} alt="Logo" className="h-10 mx-auto object-contain" />
              </div>
            )}

            {/* Business Header */}
            <div className="text-center pb-2 border-b-2 border-dashed border-gray-300">
              <h3 className="font-black text-sm uppercase font-sans text-[#621F29] tracking-wider">
                {formData.trade_name || 'VINEWOOD'}
              </h3>
              {formData.legal_name && (
                <p className="text-[9px] text-gray-500 font-sans font-medium">{formData.legal_name}</p>
              )}
              {formData.address_line1 && (
                <p className="text-[9px] text-gray-600 font-sans whitespace-pre-line leading-tight mt-0.5">
                  {formData.address_line1}
                </p>
              )}
              <p className="text-[9px] text-gray-600 font-sans mt-0.5">
                Phone: {formData.phone || '+91 98765 43210'}
                {formData.email ? ` • ${formData.email}` : ''}
              </p>
              
              {/* GSTIN: Hidden if GST is disabled or show_gstin_on_bill is 0 */}
              {isGstActive && Boolean(formData.show_gstin_on_bill ?? 1) && (
                <p className="text-[9.5px] font-bold pt-1 text-gray-900">
                  GSTIN: {formData.gstin || '29AAAAA0000A1Z5'}
                </p>
              )}

              {/* Title Header */}
              <div className="text-[9px] uppercase tracking-wider font-bold text-gray-600 bg-gray-50 py-0.5 mt-1 border border-gray-200 rounded">
                {isGstActive ? 'TAX INVOICE' : 'BILL OF SUPPLY / INVOICE'}
              </div>

              {formData.receipt_header_msg && (
                <p className="text-[8.5px] text-gray-500 font-sans italic mt-1">
                  {formData.receipt_header_msg}
                </p>
              )}
            </div>

            {/* Bill Meta */}
            <div className="py-1 border-b border-dashed border-gray-200 text-[10px] space-y-0.5">
              <div className="flex justify-between">
                <span className="text-gray-500">Invoice:</span>
                <span className="font-bold">VW-PREVIEW-001</span>
              </div>
              {Boolean(formData.show_order_number_on_receipt ?? 1) && (
                <div className="flex justify-between font-bold">
                  <span className="text-gray-600">Order No:</span>
                  <span className="text-[#621F29] font-black">VW001</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-gray-500">Customer:</span>
                <span>Rahul S. (Premium)</span>
              </div>
            </div>

            {/* Items Table */}
            <div className="py-1.5 border-b-2 border-dashed border-gray-300">
              <div className="flex justify-between text-[9px] font-bold text-gray-400 uppercase pb-1 border-b border-gray-100">
                <span className="w-1/2">Item Description</span>
                <span className="w-1/4 text-center">Qty</span>
                <span className="w-1/4 text-right">Amount</span>
              </div>
              <div className="space-y-1 pt-1 text-[10px]">
                <div className="flex justify-between font-bold">
                  <span className="w-1/2 truncate">PS5 Gaming Session</span>
                  <span className="w-1/4 text-center">1</span>
                  <span className="w-1/4 text-right">₹150.00</span>
                </div>

                <div className="flex justify-between font-bold">
                  <span className="w-1/2 truncate">Hazelnut Latte</span>
                  <span className="w-1/4 text-center">2</span>
                  <span className="w-1/4 text-right">₹120.00</span>
                </div>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="py-1 text-[10px] space-y-0.5">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span>₹270.00</span>
              </div>
              <div className="flex justify-between text-[#84353F]">
                <span>Accessories:</span>
                <span>₹30.00</span>
              </div>
              
              {/* GST Lines: ONLY rendered if GST is active */}
              {isGstActive && Boolean(formData.show_tax_breakdown_on_bill ?? 1) ? (
                <>
                  <div className="flex justify-between text-gray-500 text-[9px]">
                    <span>Taxable Amount:</span>
                    <span>₹270.00</span>
                  </div>
                  <div className="flex justify-between text-gray-500 text-[9px]">
                    <span>CGST:</span>
                    <span>₹16.20</span>
                  </div>
                  <div className="flex justify-between text-gray-500 text-[9px]">
                    <span>SGST:</span>
                    <span>₹16.20</span>
                  </div>
                </>
              ) : null}

              <div className="flex justify-between text-xs pt-1 border-t border-gray-200 font-black">
                <span>TOTAL:</span>
                <span className="text-[#621F29]">{isGstActive ? '₹332.40' : '₹300.00'}</span>
              </div>
            </div>

            {/* Optional Payment Details in Preview */}
            {(Boolean(formData.show_payment_status_on_receipt) || Boolean(formData.show_recorded_payments_on_receipt)) && (
              <div className="py-1 text-[9.5px] border-t border-dashed border-gray-200 space-y-1">
                {Boolean(formData.show_payment_status_on_receipt) && (
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-medium">Payment Status:</span>
                    <span className="font-bold uppercase text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                      PAID
                    </span>
                  </div>
                )}
                {Boolean(formData.show_recorded_payments_on_receipt) && (
                  <div className="pt-0.5 space-y-0.5">
                    <div className="text-[8.5px] uppercase font-bold text-gray-400">Recorded Payments:</div>
                    <div className="flex justify-between text-[8.5px] text-gray-600">
                      <span>UPI • 12/10/2026, 04:30 pm</span>
                      <span className="font-mono font-bold text-gray-900">{isGstActive ? '₹332.40' : '₹300.00'}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Real UPI QR Rendering */}
            {isQrEnabled && (
              <div className="py-2 text-center border-t border-dashed border-gray-300">
                {previewQrUrl ? (
                  <img
                    src={previewQrUrl}
                    alt="UPI Payment QR"
                    className="w-24 h-24 mx-auto border border-gray-200 rounded p-1 bg-white shadow-2xs"
                  />
                ) : (
                  <div className="w-24 h-24 bg-gray-50 rounded border border-gray-200 mx-auto flex items-center justify-center">
                    <QrCode className="w-8 h-8 text-gray-400" />
                  </div>
                )}
                <span className="text-[9.5px] font-bold text-gray-800 mt-1 block">
                  Scan &amp; Pay: {formData.upi_id || 'vinewood@upi'}
                </span>
                <span className="text-[8.5px] text-gray-500 font-sans block leading-tight">
                  {formData.upi_instructions || 'Scan with any UPI App (GPay, PhonePe, Paytm)'}
                </span>
              </div>
            )}

            {/* Footer Messages & Terms */}
            <div className="pt-2 text-center text-[9px] text-gray-500 font-sans border-t border-dashed border-gray-300 space-y-0.5">
              <p className="font-bold text-gray-700">
                {formData.receipt_footer_msg || 'Thank you for visiting VINEWOOD!'}
              </p>
              <p className="text-[8px] text-gray-400 italic leading-tight">
                {formData.receipt_terms || 'Goods & services once sold cannot be refunded without supervisor approval.'}
              </p>
              <p className="text-[7.5px] text-gray-400 font-mono pt-1">
                Print Time: 12/10/2026 04:30 PM • Vinewood POS
              </p>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
