import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Receipt,
  User,
  Phone,
  Clock,
  Calendar,
  CreditCard,
  Banknote,
  QrCode,
  Split,
  Gamepad2,
  Coffee,
  ShoppingBag,
  Plus,
  Printer,
  ChevronDown,
  ChevronUp,
  Tag,
  CheckCircle2,
  Filter
} from 'lucide-react';
import { formatISTDateTime, parseToDate } from '../../utils/timezone';

interface OrderHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPrintReceipt?: (bill: any) => void;
}

type DateFilter = 'TODAY' | 'YESTERDAY' | 'LAST_7_DAYS' | 'THIS_MONTH' | 'ALL';

export const OrderHistoryModal: React.FC<OrderHistoryModalProps> = ({
  isOpen,
  onClose,
  onPrintReceipt
}) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilter>('TODAY');
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDateFilter('TODAY');
    setExpandedOrderId(null);
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/bills/history/all?limit=500');
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
          setOrders(data.orders);
          setExpandedOrderId(null);
        }
      } catch (err) {
        console.error('Failed to load order history', err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [isOpen]);

  if (!isOpen) return null;

  // Compute Order Type
  const getOrderType = (order: any): { label: string; color: string; icon: any } => {
    const items = order.items || [];
    const hasEnt = items.some((it: any) => it.item_type === 'ENTERTAINMENT');
    const hasCafe = items.some((it: any) => it.item_type === 'CAFE');
    const hasMerch = items.some((it: any) => it.item_type === 'ADDON' && it.variant_name === 'MERCHANDISE');
    
    if (hasEnt && (hasCafe || hasMerch)) {
      return { label: 'Combined Visit', color: 'bg-purple-100 text-purple-900 border-purple-300', icon: SparklesIcon };
    }
    if (hasEnt) {
      return { label: 'Entertainment', color: 'bg-blue-100 text-blue-900 border-blue-300', icon: Gamepad2 };
    }
    if (hasCafe) {
      return { label: 'Cafe Order', color: 'bg-amber-100 text-amber-900 border-amber-300', icon: Coffee };
    }
    if (hasMerch) {
      return { label: 'Merchandise', color: 'bg-emerald-100 text-emerald-900 border-emerald-300', icon: ShoppingBag };
    }
    return { label: 'Standard Order', color: 'bg-stone-100 text-stone-900 border-stone-300', icon: Receipt };
  };

  const SparklesIcon = (props: any) => <Gamepad2 {...props} />;

  // Helper to extract local IST business date (YYYY-MM-DD)
  const getISTDateStr = (dateInput: string | Date | number | null | undefined): string => {
    const d = parseToDate(dateInput);
    if (!d) return '';
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  };

  const now = new Date();
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const yestDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yestStr = yestDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const sevenDaysAgoDate = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  const sevenDaysAgoStr = sevenDaysAgoDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const thisMonthStr = todayStr.substring(0, 7);

  // Filter orders
  const filteredOrders = orders.filter((order: any) => {
    // 1. Date Filter (using local business date)
    if (dateFilter !== 'ALL') {
      const orderDateStr = getISTDateStr(order.created_at || order.updated_at);
      if (dateFilter === 'TODAY' && orderDateStr !== todayStr) return false;
      if (dateFilter === 'YESTERDAY' && orderDateStr !== yestStr) return false;
      if (dateFilter === 'LAST_7_DAYS' && (orderDateStr < sevenDaysAgoStr || orderDateStr > todayStr)) return false;
      if (dateFilter === 'THIS_MONTH' && !orderDateStr.startsWith(thisMonthStr)) return false;
    }

    // 2. Search Query Filter
    const q = searchQuery.toLowerCase().trim();
    const orderNo = (order.order_number || `VW${order.id}`).toLowerCase();
    const custName = (order.customer_name || '').toLowerCase();
    const custPhone = (order.customer_phone || '').toLowerCase();
    const invoiceNo = (order.invoice_number || '').toLowerCase();
    
    const matchesSearch = !q || orderNo.includes(q) || custName.includes(q) || custPhone.includes(q) || invoiceNo.includes(q);
    if (!matchesSearch) return false;

    // 3. Order Type Filter
    if (typeFilter !== 'ALL') {
      const typeInfo = getOrderType(order);
      if (typeFilter === 'COMBINED' && typeInfo.label !== 'Combined Visit') return false;
      if (typeFilter === 'ENTERTAINMENT' && typeInfo.label !== 'Entertainment') return false;
      if (typeFilter === 'CAFE' && typeInfo.label !== 'Cafe Order') return false;
      if (typeFilter === 'MERCHANDISE' && typeInfo.label !== 'Merchandise') return false;
    }

    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-[#FAF7F7] text-[#2E070F] rounded-[30px] shadow-2xl border border-white/60 flex flex-col overflow-hidden">
        
        {/* Modal Header */}
        <div className="p-5 sm:px-6 bg-gradient-to-r from-[#29070F] via-[#350A13] to-[#20050A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#C26D75] flex items-center justify-center text-white shadow-md shrink-0">
              <Receipt className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center space-x-2.5">
                <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-tight">
                  Completed Order History
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/15 text-rose-200 border border-white/20">
                  {filteredOrders.length} {filteredOrders.length === 1 ? 'Order' : 'Orders'}
                </span>
              </div>
              <p className="text-xs text-rose-200/80 mt-0.5 font-medium">
                Permanent log of all settled bills, customer transactions, and payments
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter and Search Bar */}
        <div className="px-4 py-3 sm:px-6 border-b border-gray-200 bg-white/75 space-y-2.5 shrink-0">
          {/* Row 1: Search Input & Order Type Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search by order #, customer name, phone..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setExpandedOrderId(null);
                }}
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F0ECEC] border border-gray-300 text-xs text-[#2E070F] font-semibold focus:bg-white focus:border-[#84353F] focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setExpandedOrderId(null);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category / Order-Type Tabs */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0 custom-scroll text-xs font-bold">
              {[
                { id: 'ALL', label: 'All Orders' },
                { id: 'COMBINED', label: 'Combined' },
                { id: 'ENTERTAINMENT', label: 'Entertainment' },
                { id: 'CAFE', label: 'Cafe' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab.id);
                    setExpandedOrderId(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap text-xs ${
                    typeFilter === tab.id
                      ? 'bg-[#84353F] text-white shadow-xs font-black'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Date-based History Filters */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-gray-100">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-gray-500">
              <Calendar className="w-3.5 h-3.5 text-[#84353F]" />
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-600">Date:</span>
            </div>

            <div className="flex items-center space-x-1.5 overflow-x-auto pb-0.5 custom-scroll text-xs font-bold">
              {[
                { id: 'TODAY', label: 'Today' },
                { id: 'YESTERDAY', label: 'Yesterday' },
                { id: 'LAST_7_DAYS', label: 'Last 7 Days' },
                { id: 'THIS_MONTH', label: 'This Month' },
                { id: 'ALL', label: 'All Orders' }
              ].map(dTab => (
                <button
                  key={dTab.id}
                  type="button"
                  onClick={() => {
                    setDateFilter(dTab.id as DateFilter);
                    setExpandedOrderId(null);
                  }}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap text-xs ${
                    dateFilter === dTab.id
                      ? 'bg-[#84353F] text-white shadow-xs font-black'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  {dTab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Orders List Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 custom-scroll">
          {loading ? (
            <div className="py-16 text-center text-gray-500 text-xs font-bold">
              Loading order history...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-16 text-center rounded-2xl bg-white border border-dashed border-gray-300 p-6 space-y-2">
              <Receipt className="w-10 h-10 text-gray-300 mx-auto" />
              <p className="text-sm font-black text-[#2E070F]">No completed orders found</p>
              <p className="text-xs text-gray-500">
                {searchQuery ? 'Try clearing your search query.' : 'Settled bills will appear here permanently.'}
              </p>
            </div>
          ) : (
            filteredOrders.map((order: any) => {
              const isExpanded = expandedOrderId === order.id;
              const typeInfo = getOrderType(order);
              const TypeIcon = typeInfo.icon;
              const primaryName = order.customer_name ? order.customer_name.trim() : (order.order_number || `VW${order.id}`);
              const orderNum = order.order_number || `VW${order.id}`;
              const completedTimeStr = formatISTDateTime(order.updated_at || order.created_at);
              const items = order.items || [];
              const payments = order.payments || [];
              const primaryPaymentMethod = payments[0]?.payment_method || 'CASH';

              // Item types
              const entItems = items.filter((it: any) => it.item_type === 'ENTERTAINMENT');
              const cafeItems = items.filter((it: any) => it.item_type === 'CAFE');
              const addonCharges = items.filter((it: any) => it.is_additional_charge || it.item_type === 'ADDON');

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border transition-all shadow-xs overflow-hidden ${
                    isExpanded ? 'bg-white border-[#84353F]/40 ring-1 ring-[#84353F]/20' : 'bg-white hover:bg-gray-50/80 border-gray-200'
                  }`}
                >
                  {/* Collapsed Card Summary Header */}
                  <div
                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                    className="p-4 flex items-center justify-between gap-3 cursor-pointer select-none"
                  >
                    <div className="flex items-center space-x-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#84353F] to-[#5C1A27] text-white flex items-center justify-center font-mono font-black text-xs shadow-xs shrink-0">
                        <TypeIcon className="w-5 h-5 text-rose-100" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-0.5">
                          <span className="font-extrabold text-sm text-[#2E070F] truncate">
                            {primaryName}
                          </span>
                          <span className={`px-2 py-0.2 rounded-full text-[9px] font-black uppercase border ${typeInfo.color}`}>
                            {typeInfo.label}
                          </span>
                          <span className="px-2 py-0.2 rounded-full text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                            PAID
                          </span>
                        </div>

                        <div className="flex items-center space-x-2 text-[11px] text-gray-500 font-mono mt-0.5">
                          <span className="font-bold text-[#84353F]">Order No: {orderNum}</span>
                          <span>•</span>
                          <span>{completedTimeStr}</span>
                          {order.customer_phone && (
                            <>
                              <span>•</span>
                              <span>{order.customer_phone}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 shrink-0">
                      <div className="text-right">
                        <span className="text-sm sm:text-base font-black font-mono text-[#84353F]">
                          ₹{(Number(order.paid_amount) || Number(order.grand_total) || 0).toFixed(2)}
                        </span>
                        <span className="block text-[10px] font-bold text-gray-500 uppercase">
                          Via {primaryPaymentMethod}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="p-1 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
                        title={isExpanded ? 'Collapse' : 'Expand Details'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Itemized Billing Details */}
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 border-t border-gray-100 bg-[#FAF7F7]/60 space-y-3 animate-fadeIn text-xs">
                      
                      {/* Activities / Items Breakdown */}
                      <div className="space-y-2 pt-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
                          Purchased Activities &amp; Products ({items.length})
                        </span>

                        <div className="space-y-1.5">
                          {items.map((it: any, idx: number) => {
                            const isEnt = it.item_type === 'ENTERTAINMENT';
                            const isCafe = it.item_type === 'CAFE';
                            const isAddon = it.is_additional_charge || it.item_type === 'ADDON';

                            return (
                              <div
                                key={idx}
                                className="p-2.5 rounded-xl bg-white border border-gray-200/80 flex items-center justify-between text-xs"
                              >
                                <div className="flex items-center space-x-2.5 min-w-0">
                                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                    isEnt ? 'bg-blue-100 text-blue-800' : isCafe ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                                  }`}>
                                    {isEnt ? <Gamepad2 className="w-3.5 h-3.5" /> : isCafe ? <Coffee className="w-3.5 h-3.5" /> : <Tag className="w-3.5 h-3.5" />}
                                  </div>

                                  <div className="min-w-0">
                                    <span className="font-extrabold text-[#2E070F] truncate block">
                                      {it.name}
                                    </span>
                                    <div className="text-[10px] text-gray-500 font-mono flex items-center space-x-1.5">
                                      {isEnt && it.session_duration_mins ? (
                                        <span>Duration: {it.session_duration_mins} mins</span>
                                      ) : (
                                        <span>{it.quantity} × ₹{Number(it.unit_price).toFixed(2)}</span>
                                      )}
                                      {it.additional_charge_reason && (
                                        <span className="text-amber-900 font-bold">• Reason: {it.additional_charge_reason}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <span className="font-mono font-black text-xs text-[#84353F] shrink-0">
                                  ₹{Number(it.total_amount || (it.quantity * it.unit_price) || 0).toFixed(2)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Financial Summary & Settlement Details */}
                      <div className="p-3 rounded-xl bg-white border border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1 text-gray-600 font-medium">
                          <div className="flex justify-between">
                            <span>Subtotal:</span>
                            <span className="font-mono font-bold">₹{Number(order.subtotal || 0).toFixed(2)}</span>
                          </div>
                          {Number(order.discount_total || 0) > 0 && (
                            <div className="flex justify-between text-[#84353F] font-bold">
                              <span>Discount Applied:</span>
                              <span className="font-mono">-₹{Number(order.discount_total).toFixed(2)}</span>
                            </div>
                          )}
                          {(Number(order.cgst_amount || 0) + Number(order.sgst_amount || 0)) > 0 && (
                            <div className="flex justify-between">
                              <span>Tax / GST:</span>
                              <span className="font-mono font-bold">₹{(Number(order.cgst_amount || 0) + Number(order.sgst_amount || 0)).toFixed(2)}</span>
                            </div>
                          )}
                          <div className="flex justify-between pt-1 border-t border-gray-100 font-black text-[#2E070F]">
                            <span>Total Payable:</span>
                            <span className="font-mono text-[#84353F]">₹{Number(order.grand_total || 0).toFixed(2)}</span>
                          </div>
                        </div>

                        <div className="space-y-1 text-gray-600 font-medium sm:border-l sm:border-gray-200 sm:pl-3">
                          <div className="flex justify-between">
                            <span>Amount Paid:</span>
                            <span className="font-mono font-black text-emerald-800">
                              ₹{Number(order.paid_amount || order.grand_total || 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Payment Method:</span>
                            <span className="font-bold text-[#2E070F]">{primaryPaymentMethod}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Invoice Number:</span>
                            <span className="font-mono text-gray-800">{order.invoice_number || 'N/A'}</span>
                          </div>
                          {order.cashier_name && (
                            <div className="flex justify-between text-[11px] text-gray-500">
                              <span>Cashier:</span>
                              <span className="font-bold">{order.cashier_name}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action Bar */}
                      <div className="flex items-center justify-end space-x-2 pt-1">
                        {onPrintReceipt && (
                          <button
                            type="button"
                            onClick={() => onPrintReceipt(order)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white font-bold text-xs flex items-center space-x-1.5 cursor-pointer shadow-xs transition-all"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>View / Print Receipt</span>
                          </button>
                        )}
                      </div>

                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

      </div>
    </div>
  );
};
