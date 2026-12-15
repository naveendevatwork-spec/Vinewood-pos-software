import React, { useState, useEffect } from 'react';
import { X, Printer, CheckCircle2, QrCode, User, ChevronDown, ChevronUp, Gamepad2, Coffee, Layers, DollarSign } from 'lucide-react';
import QRCode from 'qrcode';
import { Bill, GSTSettings } from '../../types';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';
import { formatISTDateTime, formatISTTimeOnly } from '../../utils/timezone';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bill: Bill | null;
}

export const ReceiptModal: React.FC<Props> = ({ isOpen, onClose, bill }) => {
  const [gstSettings, setGstSettings] = useState<GSTSettings | null>(null);
  const [receiptSize, setReceiptSize] = useState<'80mm' | '58mm' | 'A4'>('80mm');
  const [fullBill, setFullBill] = useState<Bill | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showMemberBreakdown, setShowMemberBreakdown] = useState<boolean>(false);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        if (d.success && d.gstSettings) {
          setGstSettings(d.gstSettings);
          if (d.gstSettings.receipt_paper_size === 'A4') {
            setReceiptSize('A4');
          } else if (d.gstSettings.receipt_paper_size === '58mm') {
            setReceiptSize('58mm');
          } else {
            setReceiptSize('80mm');
          }
        }
      })
      .catch(err => console.error('Failed to fetch settings in ReceiptModal:', err));
  }, []);

  useEffect(() => {
    if (bill && bill.id) {
      // Fetch full bill details with items, payments and breakdown
      fetch(`/api/bills/${bill.id}`)
        .then(r => r.json())
        .then(d => {
          if (d.success && d.bill) {
            setFullBill(d.bill);
          } else {
            setFullBill(bill);
          }
        })
        .catch(() => setFullBill(bill));
    } else {
      setFullBill(bill);
    }
  }, [bill]);

  const currentBill = fullBill || bill;

  // Authoritative GST active check: Master toggle in gst_settings rules over everything
  const masterGstEnabled = gstSettings ? Boolean(Number(gstSettings.gst_enabled) === 1) : false;
  const billGst = currentBill?.gst_enabled !== undefined && currentBill?.gst_enabled !== null
    ? Boolean(Number(currentBill.gst_enabled) === 1)
    : masterGstEnabled;
  const isGstActive = masterGstEnabled && billGst;

  // Generate UPI QR code
  useEffect(() => {
    if (!currentBill || !gstSettings) return;

    const isQrEnabled = Boolean(
      (gstSettings.upi_qr_enabled !== undefined && Number(gstSettings.upi_qr_enabled) === 1) ||
      (gstSettings.show_upi_qr_on_receipt !== undefined && Number(gstSettings.show_upi_qr_on_receipt) === 1)
    );

    if (isQrEnabled && gstSettings.upi_id) {
      const gTotal = (currentBill.grand_total > 0
        ? currentBill.grand_total
        : (currentBill.paid_amount > 0 ? currentBill.paid_amount : currentBill.subtotal)) || 0;
      const payee = encodeURIComponent(gstSettings.upi_payee_name || gstSettings.trade_name || 'VINEWOOD');
      const invoiceNo = encodeURIComponent(currentBill.invoice_number || 'Bill');
      const upiUri = `upi://pay?pa=${encodeURIComponent(gstSettings.upi_id)}&pn=${payee}&am=${Number(gTotal).toFixed(2)}&cu=INR&tn=${invoiceNo}`;

      QRCode.toDataURL(upiUri, { width: 140, margin: 1 })
        .then(url => setQrDataUrl(url))
        .catch(err => {
          console.error('[QR] Failed to generate invoice QR:', err);
          setQrDataUrl('');
        });
    } else {
      setQrDataUrl('');
    }
  }, [currentBill, gstSettings]);

  if (!isOpen || !bill || !currentBill) return null;

  const discountTotal = Number(currentBill.discount_total) || 0;
  const grandTotal = (Number(currentBill.grand_total) > 0
    ? Number(currentBill.grand_total)
    : (Number(currentBill.paid_amount) > 0 ? Number(currentBill.paid_amount) : Math.max(0, (Number(currentBill.subtotal) || 0) - discountTotal))) || 0;
  const subtotal = (Number(currentBill.subtotal) > 0 ? Number(currentBill.subtotal) : (grandTotal + discountTotal)) || 0;
  const taxableAmount = (Number(currentBill.taxable_amount) > 0
    ? Number(currentBill.taxable_amount)
    : (isGstActive ? Math.round((grandTotal / 1.18) * 100) / 100 : Math.max(0, subtotal - discountTotal))) || 0;
  const cgstAmount = isGstActive ? ((Number(currentBill.cgst_amount) > 0 ? Number(currentBill.cgst_amount) : Math.round(((grandTotal - taxableAmount) / 2) * 100) / 100) || 0) : 0;
  const sgstAmount = isGstActive ? ((Number(currentBill.sgst_amount) > 0 ? Number(currentBill.sgst_amount) : Math.round(((grandTotal - taxableAmount) / 2) * 100) / 100) || 0) : 0;
  
  const itemsList = (currentBill.items && currentBill.items.length > 0) ? currentBill.items : [
    {
      name: 'Gaming & Club Services',
      quantity: 1,
      total_amount: grandTotal
    }
  ];

  const breakdown = currentBill.spendingBreakdown;
  const isMemberLinked = Boolean(currentBill.customer_id);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        
        {/* Modal Controls Header (Hidden on print) */}
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between bg-white print:hidden">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-gray-900 leading-none">
                Invoice: {currentBill.invoice_number}
              </h3>
              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded mt-1 inline-block ${
                isGstActive ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-gray-100 text-gray-600 border border-gray-200'
              }`}>
                {isGstActive ? 'GST Active' : 'Non-GST Bill'}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="flex rounded-lg bg-gray-100 p-0.5 border border-gray-200 text-xs">
              <button
                onClick={() => setReceiptSize('80mm')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  receiptSize === '80mm' ? 'bg-[#621F29] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                80mm
              </button>
              <button
                onClick={() => setReceiptSize('58mm')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  receiptSize === '58mm' ? 'bg-[#621F29] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                58mm
              </button>
              <button
                onClick={() => setReceiptSize('A4')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  receiptSize === 'A4' ? 'bg-[#621F29] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                A4
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Paper Container */}
        <div className="p-6 overflow-y-auto bg-gray-100 flex flex-col items-center space-y-4">
          
          {/* Member Spending Quick Alert (if linked) */}
          {isMemberLinked && (
            <div className="w-full max-w-lg bg-white border border-rose-200 rounded-xl p-3 shadow-xs print:hidden">
              <div
                className="flex items-center justify-between cursor-pointer"
                onClick={() => setShowMemberBreakdown(!showMemberBreakdown)}
              >
                <div className="flex items-center space-x-2">
                  <User className="w-4 h-4 text-[#84353F]" />
                  <span className="text-xs font-bold text-gray-900">
                    Member Spending &amp; Service Breakdown: {currentBill.customer_name}
                  </span>
                </div>
                <div className="flex items-center space-x-1.5 text-xs text-[#84353F] font-bold">
                  <span>{showMemberBreakdown ? 'Hide Details' : 'View Breakdown'}</span>
                  {showMemberBreakdown ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </div>

              {showMemberBreakdown && breakdown && (
                <div className="mt-3 pt-3 border-t border-gray-100 space-y-3 text-xs">
                  {/* Category Summary Badges */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2 bg-gray-50 rounded-lg border border-gray-200">
                      <span className="text-[10px] text-gray-500 block uppercase font-bold">Entertainment</span>
                      <span className="font-mono font-bold text-gray-900">₹{breakdown.totalEntertainmentSpend.toFixed(2)}</span>
                    </div>
                    <div className="p-2 bg-gray-50 rounded-lg border border-gray-200">
                      <span className="text-[10px] text-gray-500 block uppercase font-bold">Café Items</span>
                      <span className="font-mono font-bold text-gray-900">₹{breakdown.totalCafeSpend.toFixed(2)}</span>
                    </div>
                    {Number(breakdown.totalMerchandiseSpend || 0) > 0 && (
                      <div className="p-2 bg-gray-50 rounded-lg border border-gray-200">
                        <span className="text-[10px] text-gray-500 block uppercase font-bold">Merchandise</span>
                        <span className="font-mono font-bold text-gray-900">₹{(breakdown.totalMerchandiseSpend || 0).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="p-2 bg-gray-50 rounded-lg border border-gray-200">
                      <span className="text-[10px] text-gray-500 block uppercase font-bold">Accessories</span>
                      <span className="font-mono font-bold text-gray-900">₹{breakdown.totalAccessoriesSpend.toFixed(2)}</span>
                    </div>
                    <div className="p-2 bg-rose-50 rounded-lg border border-rose-200">
                      <span className="text-[10px] text-[#84353F] block uppercase font-bold">Bill Total</span>
                      <span className="font-mono font-bold text-[#621F29]">₹{breakdown.grandTotal.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Itemized Entertainment Sessions */}
                  {breakdown.entertainmentItems && breakdown.entertainmentItems.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-gray-500 flex items-center space-x-1">
                        <Gamepad2 className="w-3 h-3 text-[#84353F]" />
                        <span>Entertainment Services Used</span>
                      </span>
                      <div className="bg-gray-50 rounded-lg p-2 space-y-1">
                        {breakdown.entertainmentItems.map((es: any, idx: number) => (
                          <div key={idx} className="flex justify-between text-[11px]">
                            <span>
                              <strong>{es.serviceName}</strong>
                              {es.durationMins ? <span className="text-gray-500"> ({es.durationMins} mins)</span> : null}
                            </span>
                            <span className="font-mono font-bold">₹{es.finalCharge.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Itemized Accessories */}
                  {breakdown.accessoryItems && breakdown.accessoryItems.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-gray-500 flex items-center space-x-1">
                        <Layers className="w-3 h-3 text-[#84353F]" />
                        <span>Accessories &amp; Peripherals</span>
                      </span>
                      <div className="bg-gray-50 rounded-lg p-2 space-y-1">
                        {breakdown.accessoryItems.map((ac: any, idx: number) => (
                          <div key={idx} className="flex justify-between text-[11px]">
                            <span>{ac.accessoryName} × {ac.quantity}</span>
                            <span className="font-mono font-bold">₹{ac.totalAmount.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Itemized Cafe Orders & Customisations */}
                  {breakdown.cafeItems && breakdown.cafeItems.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-gray-500 flex items-center space-x-1">
                        <Coffee className="w-3 h-3 text-[#84353F]" />
                        <span>Café Purchases &amp; Customisations</span>
                      </span>
                      <div className="bg-gray-50 rounded-lg p-2 space-y-1">
                        {breakdown.cafeItems.map((cf: any, idx: number) => (
                          <div key={idx} className="text-[11px]">
                            <div className="flex justify-between">
                              <span>{cf.productName} × {cf.quantity}</span>
                              <span className="font-mono font-bold">₹{cf.totalAmount.toFixed(2)}</span>
                            </div>
                            {cf.modifiers && cf.modifiers.length > 0 && (
                              <div className="text-[10px] text-gray-500 pl-2">
                                {cf.modifiers.map((m: any, mi: number) => (
                                  <span key={mi} className="mr-2">+ {m.name} (₹{m.price || m.additional_price || 0})</span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Payments & Outstanding */}
                  <div className="pt-1 flex justify-between font-mono font-bold text-xs">
                    <span>Paid: ₹{breakdown.paidAmount.toFixed(2)}</span>
                    <span className={breakdown.outstandingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                      Balance: ₹{breakdown.outstandingBalance.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Actual Receipt Paper Slip */}
          <div className={`bg-white text-gray-900 p-6 font-mono border border-gray-200 shadow-sm print-area ${
            receiptSize === '58mm'
              ? 'w-[280px] text-[10px] rounded-lg'
              : receiptSize === '80mm'
              ? 'w-[360px] text-xs rounded-lg'
              : 'w-full max-w-2xl text-xs rounded-lg p-8'
          }`}>
            
            {/* Logo if configured */}
            {Boolean(gstSettings?.show_logo_on_receipt) && gstSettings?.logo_url && (
              <div className="text-center pb-2">
                <img src={gstSettings.logo_url} alt="Logo" className="h-10 mx-auto object-contain" />
              </div>
            )}

            {/* Business Header */}
            <div className="text-center space-y-1 pb-3 border-b-2 border-dashed border-gray-300">
              <h1 className="text-xl font-black tracking-wider uppercase font-sans text-[#621F29]">
                {gstSettings?.trade_name || 'VINEWOOD'}
              </h1>
              <div className="text-[10px] text-gray-600 font-sans font-medium leading-tight space-y-0.5">
                {gstSettings?.legal_name && <p>{gstSettings.legal_name}</p>}
                {gstSettings?.address_line1 && (
                  <p className="whitespace-pre-line">{gstSettings.address_line1}</p>
                )}
                <p>Phone: {gstSettings?.phone || '+91 98765 43210'}</p>
              </div>

              {/* GSTIN: Rendered ONLY if GST is active AND show_gstin_on_bill is true */}
              {isGstActive && Boolean(gstSettings?.show_gstin_on_bill ?? 1) && gstSettings?.gstin && (
                <p className="text-[11px] font-bold font-mono pt-1 text-gray-800">
                  GSTIN: {gstSettings.gstin}
                </p>
              )}

              {/* Title Header: Distinguishes Tax Invoice from Bill of Supply */}
              <div className="text-[10px] uppercase tracking-wider font-bold text-gray-600 bg-gray-50 py-0.5 mt-1 border border-gray-200 rounded">
                {isGstActive ? 'TAX INVOICE' : 'BILL OF SUPPLY / INVOICE'}
              </div>

              {gstSettings?.receipt_header_msg && (
                <p className="text-[9px] text-gray-500 font-sans italic pt-0.5">
                  {gstSettings.receipt_header_msg}
                </p>
              )}
            </div>

            {/* Bill Meta */}
            <div className="py-2.5 border-b border-dashed border-gray-300 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-gray-500">Invoice No:</span>
                <span className="font-bold text-gray-900">{currentBill.invoice_number}</span>
              </div>
              {currentBill.order_number && Boolean(gstSettings?.show_order_number_on_receipt ?? 1) && (
                <div className="flex justify-between font-bold">
                  <span className="text-gray-600">Order No:</span>
                  <span className="font-mono text-[#621F29] font-black">{formatDisplayOrderNumber(currentBill.order_number, currentBill.id)}</span>
                </div>
              )}
              {currentBill.customer_name && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Customer:</span>
                  <span className="font-semibold text-gray-900">{currentBill.customer_name}</span>
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="py-2.5 border-b-2 border-dashed border-gray-300">
              <div className="flex justify-between font-bold text-[10px] uppercase text-gray-500 pb-1 border-b border-gray-200">
                <span className="w-1/2">Item Description</span>
                <span className="w-1/4 text-center">Qty</span>
                <span className="w-1/4 text-right">Amount</span>
              </div>

              <div className="space-y-1.5 pt-2">
                {itemsList.map((it, idx) => (
                  <div key={idx} className="text-[11px]">
                    <div className="flex justify-between font-semibold text-gray-900">
                      <span className="w-1/2 truncate">{it.name}</span>
                      <span className="w-1/4 text-center">{it.quantity}</span>
                      <span className="w-1/4 text-right">₹{Number(it.total_amount != null ? it.total_amount : ((it.unit_price || 0) * it.quantity)).toFixed(2)}</span>
                    </div>

                    {/* Meta breakdowns */}
                    {it.is_additional_charge ? (
                      <div className="text-[9.5px] text-[#621F29] pl-2 font-medium">
                        Reason: {it.additional_charge_reason || it.name}
                      </div>
                    ) : null}
                    {it.min_charge_applied ? (
                      <div className="text-[9.5px] text-gray-500 pl-2 mt-0.5 space-y-0.5 font-mono">
                        <div>Calculated: ₹{Number(it.raw_charge || 0).toFixed(2)}</div>
                        <div className="text-[#84353F] font-semibold">Minimum Charge Applied: ₹{Number(it.min_charge || 0).toFixed(2)}</div>
                      </div>
                    ) : null}
                    {it.modifiers && it.modifiers.length > 0 && (
                      <div className="text-[9px] text-gray-500 pl-2">
                        {it.modifiers.map((m: any, mi: number) => (
                          <div key={mi}>+ {m.name} (₹{m.price || m.additional_price || 0})</div>
                        ))}
                      </div>
                    )}
                    {it.addons && it.addons.length > 0 && (
                      <div className="text-[9px] text-gray-500 pl-2">
                        {it.addons.map((a: any, ai: number) => (
                          <div key={ai}>+ {a.name} (₹{a.totalPrice || a.price})</div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Subtotal, Taxes & Grand Total */}
            <div className="py-2.5 border-b-2 border-dashed border-gray-300 space-y-1 text-[11px]">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span className="font-semibold text-gray-900">₹{subtotal.toFixed(2)}</span>
              </div>
              {(currentBill.additional_charges_total || 0) > 0 && (
                <div className="flex justify-between text-[#621F29] font-medium">
                  <span>Additional Charges:</span>
                  <span className="font-semibold">₹{Number(currentBill.additional_charges_total).toFixed(2)}</span>
                </div>
              )}
              {discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Discount:</span>
                  <span>-₹{discountTotal.toFixed(2)}</span>
                </div>
              )}

              {/* Tax Rows: ONLY rendered if GST is active AND show_tax_breakdown_on_bill is true */}
              {isGstActive && Boolean(gstSettings?.show_tax_breakdown_on_bill ?? 1) && (
                <>
                  <div className="flex justify-between text-gray-500 text-[10px]">
                    <span>Taxable Value:</span>
                    <span>₹{taxableAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500 text-[10px]">
                    <span>CGST:</span>
                    <span>₹{cgstAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500 text-[10px]">
                    <span>SGST:</span>
                    <span>₹{sgstAmount.toFixed(2)}</span>
                  </div>
                </>
              )}

              <div className="pt-2 border-t border-gray-200 flex justify-between text-sm font-bold text-gray-900">
                <span>TOTAL:</span>
                <span className="text-base text-[#621F29] font-black">₹{grandTotal.toFixed(2)}</span>
              </div>
            </div>

            {/* Optional Payment Details: Payment Status & Recorded Payments */}
            {(Boolean(gstSettings?.show_payment_status_on_receipt) || Boolean(gstSettings?.show_recorded_payments_on_receipt)) && (
              <div className="py-2.5 border-b border-dashed border-gray-300 text-[11px] space-y-1.5">
                {Boolean(gstSettings?.show_payment_status_on_receipt) && (
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 font-medium">Payment Status:</span>
                    {currentBill.status === 'PAID' ? (
                      <span className="font-black uppercase text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                        PAID
                      </span>
                    ) : currentBill.status === 'PARTIALLY_PAID' ? (
                      <span className="font-black uppercase text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200">
                        PARTIALLY PAID (₹{Number(currentBill.paid_amount || 0).toFixed(2)} / ₹{Number(grandTotal).toFixed(2)})
                      </span>
                    ) : (
                      <span className="font-black uppercase text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded border border-rose-200">
                        NOT PAID (UNPAID)
                      </span>
                    )}
                  </div>
                )}

                {Boolean(gstSettings?.show_recorded_payments_on_receipt) && (
                  currentBill.payments && currentBill.payments.length > 0 ? (
                    <div className="pt-1 space-y-1">
                      <div className="text-[10px] uppercase font-bold text-gray-400">Recorded Payments:</div>
                      {currentBill.payments.map((p: any, idx: number) => (
                        <div key={idx} className="flex justify-between text-[10px] text-gray-600">
                          <span>{p.payment_method || p.paymentMethod || 'Settlement'} • {formatISTDateTime(p.created_at)}</span>
                          <span className="font-mono font-bold text-gray-900">₹{Number(p.amount || 0).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10px] text-rose-500 italic pt-0.5">
                      No payment recorded on this bill yet.
                    </div>
                  )
                )}
              </div>
            )}

            {/* Real UPI QR Code */}
            {qrDataUrl && (
              <div className="py-2.5 text-center border-b border-dashed border-gray-300">
                <img
                  src={qrDataUrl}
                  alt="UPI Payment QR"
                  className="w-28 h-28 mx-auto border border-gray-200 rounded p-1 bg-white shadow-2xs"
                />
                <span className="text-[10px] font-bold text-gray-800 mt-1 block">
                  Scan &amp; Pay: {gstSettings?.upi_id}
                </span>
                <span className="text-[9px] text-gray-500 font-sans block leading-tight">
                  {gstSettings?.upi_instructions || 'Scan with any UPI App (GPay, PhonePe, Paytm)'}
                </span>
              </div>
            )}

            {/* Footer Notice */}
            <div className="pt-3 text-center space-y-1 text-[10px] text-gray-500 font-sans">
              <p className="font-bold text-gray-700">
                {gstSettings?.receipt_footer_msg || 'Thank you for visiting VINEWOOD!'}
              </p>
              {gstSettings?.receipt_terms && (
                <p className="text-[8.5px] text-gray-400 italic leading-tight">
                  {gstSettings.receipt_terms}
                </p>
              )}
              <p className="text-[9px] text-gray-500 font-mono pt-1">
                Print Time: {formatISTDateTime(new Date())}
              </p>
              <p className="text-[8px] text-gray-400 pt-0.5 font-mono">System Powered by Vinewood POS</p>
            </div>

          </div>
        </div>

        {/* Footer Actions (Hidden on print) */}
        <div className="px-5 py-3 border-t border-gray-200 bg-white flex items-center justify-between print:hidden">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold transition-colors"
          >
            Close
          </button>

          <button
            onClick={handlePrint}
            className="px-5 py-2 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-bold shadow-maroon transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Invoice</span>
          </button>
        </div>

      </div>
    </div>
  );
};
