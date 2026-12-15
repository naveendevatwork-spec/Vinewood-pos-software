import React, { useState, useEffect } from 'react';
import {
  Coffee,
  Search,
  Plus,
  Minus,
  Trash2,
  Receipt,
  User,
  UserPlus,
  CreditCard,
  Banknote,
  QrCode,
  Split,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  Tag,
  ArrowRight,
  Printer,
  ChevronRight,
  X,
  FolderOpen,
  Bookmark,
  Clock,
  Eye,
  EyeOff
} from 'lucide-react';
import { Product, Customer, CafeModifier, Bill } from '../../types';
import { ModifierModal } from './ModifierModal';
import { AddCustomerModal } from './AddCustomerModal';
import { ReceiptModal } from './ReceiptModal';
import { useCart } from '../../context/CartContext';
import { sendItemToKDS } from '../../utils/kdsFirebase';

interface CafeCartItem {
  id: string; // unique item instance id
  productId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  taxRate: number;
  notes?: string;
  modifiers?: { modifierId: number; name: string; price: number }[];
  isAdditionalCharge?: boolean;
  additionalChargeReason?: string;
}

export const CafePOSView: React.FC<{ onNavigateTab?: (tab: string) => void }> = ({ onNavigateTab }) => {
  const { addItem: addUnifiedItem, isGstEnabled, openBills, refreshOpenBills, refreshSettings } = useCart();

  // Catalog State
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Modifier modal state
  const [activeModalProduct, setActiveModalProduct] = useState<Product | null>(null);

  // Cafe-Only Cart State (Independent from entertainment cart)
  const [cartItems, setCartItems] = useState<CafeCartItem[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);

  // Financial & Payment State
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('UPI');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Receipt Modal State
  const [completedBill, setCompletedBill] = useState<Bill | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Order Number & Series State
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [isCustomOrder, setIsCustomOrder] = useState<boolean>(false);
  const [nextAutoOrderNumber, setNextAutoOrderNumber] = useState<string>('');
  const [customOrderAllowed, setCustomOrderAllowed] = useState<boolean>(true);

  // Additional Charge state
  const [isAddingCharge, setIsAddingCharge] = useState<boolean>(false);
  const [chargeAmount, setChargeAmount] = useState<string>('');
  const [chargeReason, setChargeReason] = useState<string>('');
  const [chargeError, setChargeError] = useState<string>('');

  // Load auto order number
  const loadOrderNumber = async () => {
    try {
      const res = await fetch('/api/bills/order-number/next').then(r => r.json());
      if (res.success) {
        setNextAutoOrderNumber(res.nextOrderNumber || '');
        setCustomOrderAllowed(Boolean(res.customAllowed));
        if (!isCustomOrder) {
          setOrderNumber(res.nextOrderNumber || '');
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (refreshSettings) refreshSettings();
    loadOrderNumber();

    const loadData = async () => {
      try {
        const [catRes, prodRes] = await Promise.all([
          fetch('/api/cafe/categories').then(r => r.json()).catch(() => ({ success: false })),
          fetch('/api/cafe/products').then(r => r.json()).catch(() => ({ success: false }))
        ]);
        if (catRes && catRes.success) setCategories(catRes.categories);
        if (prodRes && prodRes.success) setProducts(prodRes.products);
      } catch (err) {
        console.error('Failed to load cafe data', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  useEffect(() => {
    if (!isCustomOrder && nextAutoOrderNumber) {
      setOrderNumber(nextAutoOrderNumber);
    }
  }, [isCustomOrder, nextAutoOrderNumber]);

  // Filter products by category & search
  const filteredProducts = products.filter(p => {
    if (selectedCatId !== null && p.category_id !== selectedCatId) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.sku && p.sku.toLowerCase().includes(q));
    }
    return true;
  });

  // Handle product click
  const handleProductClick = (product: Product) => {
    const hasModifiers = product.modifierGroups && product.modifierGroups.length > 0;
    if (hasModifiers) {
      setActiveModalProduct(product);
    } else {
      const price = Number((product as any).price ?? product.base_price ?? 0);
      addToCafeCart({
        id: `${product.id}-${Date.now()}`,
        productId: product.id,
        name: product.name,
        unitPrice: price,
        quantity: 1,
        taxRate: product.gst_rate || 5.0
      });
    }
  };

  const handleApplyModifiers = (selectedMods: any[], notes: string) => {
    if (!activeModalProduct) return;
    const basePrice = Number((activeModalProduct as any).price ?? activeModalProduct.base_price ?? 0);
    const modTotal = selectedMods.reduce((acc, m) => acc + (m.price || 0), 0);
    const modKey = selectedMods.map(m => m.id).sort().join('-');

    addToCafeCart({
      id: `${activeModalProduct.id}-${modKey}-${Date.now()}`,
      productId: activeModalProduct.id,
      name: activeModalProduct.name,
      unitPrice: basePrice + modTotal,
      quantity: 1,
      taxRate: activeModalProduct.gst_rate || 5.0,
      notes,
      modifiers: selectedMods.map(m => ({
        modifierId: m.id,
        name: m.name,
        price: m.price
      }))
    });

    setActiveModalProduct(null);
  };

  const addToCafeCart = (item: CafeCartItem) => {
    setCartItems(prev => {
      // If exact same product and modifiers, increment quantity
      const existingIdx = prev.findIndex(
        i => i.productId === item.productId &&
             JSON.stringify(i.modifiers || []) === JSON.stringify(item.modifiers || [])
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx].quantity += item.quantity;
        return updated;
      }
      return [...prev, item];
    });
  };

  const updateQty = (index: number, delta: number) => {
    setCartItems(prev => {
      const updated = [...prev];
      const newQty = updated[index].quantity + delta;
      if (newQty <= 0) {
        updated.splice(index, 1);
      } else {
        updated[index].quantity = newQty;
      }
      return updated;
    });
  };

  const removeItem = (index: number) => {
    setCartItems(prev => prev.filter((_, idx) => idx !== index));
  };

  // Calculations
  const subtotal = cartItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const additionalChargesTotal = cartItems
    .filter(it => it.isAdditionalCharge)
    .reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);

  // Membership discount
  const isMember = Boolean(customer && (customer.membership_name || customer.membership_tier));
  const memberDiscount = isMember ? Math.round(subtotal * 0.10) : 0; // 10% member benefit

  // Manual discount
  let manualDiscount = 0;
  if (discountType === 'PERCENT') {
    manualDiscount = Math.round((subtotal * (discountVal / 100)) * 100) / 100;
  } else {
    manualDiscount = discountVal;
  }

  const totalDiscount = memberDiscount + manualDiscount;
  const taxable = Math.max(0, subtotal - totalDiscount);
  const gstAmount = isGstEnabled ? Math.round(taxable * 0.05 * 100) / 100 : 0; // 5% cafe composite GST when enabled
  const grandTotal = Math.round((taxable + gstAmount) * 100) / 100;

  const cashReceivedNum = parseFloat(cashTendered) || 0;
  const changeDue = Math.max(0, cashReceivedNum - grandTotal);

  const handleAddAdditionalCharge = () => {
    const amt = parseFloat(chargeAmount);
    if (isNaN(amt) || amt <= 0) {
      setChargeError('Please enter a valid amount greater than ₹0.');
      return;
    }
    if (!chargeReason.trim()) {
      setChargeError('Reason is mandatory.');
      return;
    }
    const newItem: CafeCartItem = {
      id: `charge-${Date.now()}`,
      productId: Date.now(),
      name: `Additional Charge: ${chargeReason.trim()}`,
      unitPrice: amt,
      quantity: 1,
      taxRate: 0,
      isAdditionalCharge: true,
      additionalChargeReason: chargeReason.trim()
    };
    setCartItems(prev => [...prev, newItem]);
    setChargeAmount('');
    setChargeReason('');
    setChargeError('');
    setIsAddingCharge(false);
  };

  // Checkout and generate Cafe-only bill
  const handleProcessCafeBill = async () => {
    if (cartItems.length === 0) {
      alert('Your cafe cart is empty. Please select food or drinks first.');
      return;
    }

    setIsProcessing(true);
    try {
      // 1. Open cafe bill
      const openRes = await fetch('/api/bills/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer?.id || null,
          billType: 'CAFE',
          orderNumber: orderNumber ? orderNumber.trim() : undefined,
          notes: 'Settled via dedicated Cafe POS'
        })
      }).then(r => r.json());

      if (!openRes.success || !openRes.bill) {
        throw new Error(openRes.error || 'Failed to create cafe order.');
      }

      const billId = openRes.bill.id;

      // 2. Add each item
      for (const item of cartItems) {
        await fetch(`/api/bills/${billId}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_type: item.isAdditionalCharge ? 'ADDON' : 'CAFE',
            reference_id: item.productId,
            name: item.name,
            unit_price: item.unitPrice,
            quantity: item.quantity,
            modifiers: item.modifiers || [],
            notes: item.notes || '',
            isAdditionalCharge: item.isAdditionalCharge ? 1 : 0,
            reason: item.additionalChargeReason || item.name
          })
        });
      }

      // 3. Apply discount if any
      if (totalDiscount > 0) {
        await fetch(`/api/bills/${billId}/recalculate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ manualDiscount: totalDiscount })
        });
      }

      // 4. Settle payment
      const payRes = await fetch(`/api/bills/${billId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payments: [
            {
              paymentMethod: paymentMode,
              amount: grandTotal,
              amountTendered: paymentMode === 'CASH' ? cashReceivedNum : grandTotal,
              changeGiven: paymentMode === 'CASH' ? changeDue : 0,
              upiRef: paymentMode === 'UPI' ? `UPI-CAFE-${Date.now().toString().slice(-6)}` : null
            }
          ],
          customerId: customer?.id || null,
          notes: 'Settled at Cafe Counter',
          orderNumber: orderNumber ? orderNumber.trim() : undefined
        })
      }).then(r => r.json());

      if (payRes.success && payRes.bill) {
        setCompletedBill(payRes.bill);
        setIsReceiptOpen(true);

        // Auto-send cafe items to KDS for the kitchen
        if (Array.isArray(payRes.bill.items)) {
          for (const bi of payRes.bill.items) {
            if (bi.item_type === 'CAFE') {
              sendItemToKDS({
                basketId: payRes.bill.id,
                orderNumber: payRes.bill.order_number || `VW${payRes.bill.id}`,
                customerName: customer?.name || payRes.bill.customer_name || 'Walk-in',
                tableOrStation: payRes.bill.table_number ? `Table ${payRes.bill.table_number}` : 'Cafe Counter',
                itemId: bi.id,
                itemName: bi.name,
                quantity: bi.quantity,
                unitPrice: bi.unit_price,
                modifiers: Array.isArray(bi.modifiers)
                  ? bi.modifiers
                  : (typeof bi.modifiers_json === 'string' ? JSON.parse(bi.modifiers_json || '[]') : []),
                notes: bi.notes || ''
              }).catch(err => console.warn('[KDS] Failed to auto-send cafe bill item to KDS:', err));
            }
          }
        }

        // Reset cafe cart
        setCartItems([]);
        setCustomer(null);
        setDiscountVal(0);
        setCashTendered('');
        setIsCustomOrder(false);
        loadOrderNumber();
        if (refreshOpenBills) refreshOpenBills();
      } else {
        throw new Error(payRes.error || 'Payment failed.');
      }
    } catch (err: any) {
      console.error(err);
      alert('Error finalizing cafe bill: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };



  return (
    <div className="w-full h-[calc(100vh-5.5rem)] flex flex-col xl:flex-row gap-6 items-stretch select-none overflow-hidden animate-fadeIn">
      
      {/* ========================================================================= */}
      {/* LEFT / CENTER: CAFE CATALOG & PRODUCT GRID                                 */}
      {/* ========================================================================= */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden space-y-3.5 w-full">
        
        {/* Cafe & Restaurant POS Header - Exact Match to Design Reference */}
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-r from-[#29070F] via-[#350A13] to-[#20050A] border border-[#521622] px-5 py-4 md:px-6 md:py-4.5 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          {/* Left section: Icon + Divider + Two-Line Heading & Subtitle */}
          <div className="flex items-center shrink-0 z-10">
            {/* Coffee Icon */}
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-[20px] bg-[#C26D75] flex items-center justify-center text-white shadow-md shrink-0">
              <Coffee className="w-7 h-7 md:w-8 md:h-8 text-white stroke-[2.2]" />
            </div>

            {/* Vertical Divider */}
            <div className="h-10 md:h-12 w-[1px] bg-white/20 mx-3.5 md:mx-4 shrink-0 hidden sm:block" />

            {/* Title Section (Guaranteed never to wrap individual words or collide) */}
            <div className="shrink-0">
              <h1 className="text-xl sm:text-[22px] md:text-2xl font-black text-white tracking-tight leading-[1.1]">
                <span className="block whitespace-nowrap">Cafe &amp;</span>
                <span className="block whitespace-nowrap">Restaurant POS</span>
              </h1>
              <p className="text-[11px] md:text-xs text-rose-200/80 mt-1 font-medium whitespace-nowrap">
                Manage cafe orders and customer baskets
              </p>
            </div>
          </div>

          {/* Right Section: Compact Pill Search Bar */}
          <div className="w-full sm:w-[210px] md:w-[230px] shrink-0 z-10">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-rose-300/60 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search coffee, burgers..."
                className="w-full pl-9 pr-8 py-2 md:py-2.5 rounded-full bg-[#180407]/90 border border-[#631F2C] text-xs text-white placeholder-rose-300/40 focus:outline-none focus:border-[#9C414B] focus:ring-1 focus:ring-[#9C414B] shadow-inner transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-rose-300/60 hover:text-white p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Decorative Subtle Background Waves */}
          <svg className="absolute bottom-0 left-0 right-0 w-full h-16 pointer-events-none opacity-20 overflow-hidden" viewBox="0 0 1440 120" fill="none" preserveAspectRatio="none">
            <path d="M0,45 C280,100 480,20 720,60 C960,100 1200,30 1440,65 L1440,120 L0,120 Z" fill="#E8828F" fillOpacity="0.25" />
            <path d="M0,70 C360,115 640,45 920,80 C1160,110 1340,65 1440,75 L1440,120 L0,120 Z" fill="#000000" fillOpacity="0.5" />
          </svg>
        </div>

        {/* Category Pills (Floating Light-Grey & Maroon Pills) */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 custom-scroll shrink-0">
          <button
            onClick={() => setSelectedCatId(null)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-sm ${
              selectedCatId === null
                ? 'bg-[#84353F] text-white shadow-maroon border border-[#9C414B]'
                : 'bg-[#EDE8E8] hover:bg-white text-[#380B12] border border-black/5'
            }`}
          >
            All Menu ({products.length})
          </button>
          {categories.map(cat => {
            const count = products.filter(p => p.category_id === cat.id).length;
            const isSelected = selectedCatId === cat.id;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCatId(cat.id)}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-sm flex items-center space-x-1.5 ${
                  isSelected
                    ? 'bg-[#84353F] text-white shadow-maroon border border-[#9C414B]'
                    : 'bg-[#EDE8E8] hover:bg-white text-[#380B12] border border-black/5'
                }`}
              >
                <span>{cat.name}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-black/10 text-[#380B12]'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating Light-Grey Product Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div className="flex-1 min-h-0 overflow-y-auto rounded-3xl p-10 bg-[#FAF7F7] border border-white/60 text-center shadow-lg my-4">
            <Coffee className="w-12 h-12 text-[#84353F] mx-auto mb-3 opacity-60" />
            <h3 className="text-lg font-black text-[#2E070F]">Cafe Menu is Empty</h3>
            <p className="text-xs text-stone-600 max-w-sm mx-auto mt-1 mb-3 font-medium">
              No food or beverage items available. Menu items are managed in:
            </p>
            <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold border border-stone-200">
              <span className="text-[#84353F] font-black">Management</span>
              <span>→</span>
              <span className="text-[#84353F] font-black">Cafe Menu</span>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-1.5 pb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 xl:gap-6">
            {filteredProducts.map(product => {
              const price = Number((product as any).price ?? product.base_price ?? 0);
              const hasModifiers = product.modifierGroups && product.modifierGroups.length > 0;

              return (
                <div
                  key={product.id}
                  onClick={() => handleProductClick(product)}
                  className="p-5 rounded-[26px] bg-[#FAF7F7] hover:bg-white border border-stone-200/60 shadow-sm hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between h-[216px] group relative overflow-hidden select-none"
                >
                  <div className="flex flex-col">
                    {/* Header: Product Icon & Optional Customizable Badge */}
                    <div className="flex items-start justify-between h-10 shrink-0">
                      <div className="w-10 h-10 rounded-2xl bg-[#6E222C] text-white flex items-center justify-center shadow-xs shrink-0">
                        <Coffee className="w-5 h-5 text-white stroke-[2.2]" />
                      </div>

                      {hasModifiers ? (
                        <span className="px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase bg-[#84353F]/10 text-[#84353F] border border-[#84353F]/20 shrink-0">
                          Customizable
                        </span>
                      ) : null}
                    </div>

                    {/* Product Name: Dedicated Fixed 2-Line Area for Identical Divider Alignment Across All Cards */}
                    <div className="mt-3 h-[44px] flex items-start overflow-hidden shrink-0">
                      <h4 className="font-extrabold text-base text-[#2E070F] group-hover:text-[#84353F] transition-colors leading-[22px] line-clamp-2">
                        {product.name}
                      </h4>
                    </div>
                  </div>

                  {/* Horizontal Divider at Fixed Vertical Position */}
                  <div className="w-full h-px bg-stone-200/80 my-3 shrink-0" />

                  {/* Bottom Action Area: Price & Circular Plus Button Anchored Safely Inside Card */}
                  <div className="flex items-center justify-between mt-auto shrink-0 pb-0.5">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 block mb-1">Price</span>
                      <span className="font-black font-mono text-base lg:text-lg text-[#2E070F] leading-none">
                        ₹{price.toFixed(2)}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="w-10 h-10 rounded-full bg-[#84353F] group-hover:bg-[#6E222C] text-white flex items-center justify-center shadow-xs transition-transform group-hover:scale-105 active:scale-95 cursor-pointer shrink-0"
                    >
                      <Plus className="w-5 h-5 text-white stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* ========================================================================= */}
      {/* RIGHT: DEDICATED CAFE CART & CHECKOUT PANEL                                */}
      {/* ========================================================================= */}
      <div className="w-full xl:w-[420px] 2xl:w-[450px] shrink-0 h-full flex flex-col min-h-0 bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-4.5 md:p-5 shadow-2xl border border-white/60 relative overflow-hidden">
        
        {/* Top Fixed Header & Customer Info */}
        <div className="shrink-0 pb-3 border-b border-gray-200">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#84353F] text-white flex items-center justify-center shadow-xs">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-black text-sm tracking-tight text-[#2E070F] uppercase">
                  Cafe Order Cart
                </h3>
                <div className="flex items-center space-x-2 mt-0.5">
                  <span className="text-[11px] text-gray-500 font-bold tracking-tight">Order No:</span>
                  {!isCustomOrder ? (
                    <div className="flex items-center space-x-1.5">
                      <span className="font-mono text-xs text-[#84353F] font-black bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-200">
                        {orderNumber || 'Auto'}
                      </span>
                      {customOrderAllowed && (
                        <button
                          type="button"
                          onClick={() => setIsCustomOrder(true)}
                          className="text-[11px] text-gray-600 hover:text-[#84353F] underline font-bold cursor-pointer transition-colors"
                        >
                          [ Use Custom ]
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center space-x-1.5">
                      <input
                        type="text"
                        value={orderNumber}
                        onChange={(e) => setOrderNumber(e.target.value)}
                        placeholder="e.g. VW-C1-001"
                        className="w-28 px-2 py-0.5 text-xs font-mono font-bold bg-white border border-[#84353F] rounded-lg text-[#2E070F] focus:outline-none focus:ring-1 focus:ring-[#84353F]"
                      />
                      <button
                        type="button"
                        onClick={() => setIsCustomOrder(false)}
                        className="text-[10px] text-gray-500 hover:text-gray-800 underline font-bold cursor-pointer"
                      >
                        [ Revert Auto ]
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {cartItems.length > 0 && (
              <button
                onClick={() => setCartItems([])}
                title="Clear Cart"
                className="p-1.5 rounded-xl bg-gray-100 hover:bg-red-50 text-gray-500 hover:text-red-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Customer Attachment */}
          <div className="mt-3 p-2.5 rounded-2xl bg-[#F0ECEC] border border-gray-300/60 flex items-center justify-between">
            {!customer ? (
              <>
                <div className="flex items-center space-x-2 text-xs text-gray-600 font-medium">
                  <User className="w-4 h-4 text-gray-400" />
                  <span>Walk-in Customer</span>
                </div>
                <button
                  onClick={() => setIsCustomerModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold transition-all shadow-sm flex items-center space-x-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>+ Attach</span>
                </button>
              </>
            ) : (
              <div className="flex items-center justify-between w-full">
                <div>
                  <span className="font-extrabold text-xs text-[#2E070F] block">
                    {customer.name}
                  </span>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {customer.phone} {isMember && '• VIP Member (10% Off)'}
                  </span>
                </div>
                <button
                  onClick={() => setCustomer(null)}
                  className="text-xs text-red-600 font-bold hover:underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Center: Cart Items, Add Charge, Ordering Modes */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-1 py-2.5 custom-scroll">
          {/* Cart Items List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-500">
                Ordered Items ({cartItems.length})
              </span>
            </div>

            <div className="space-y-2">
              {cartItems.length === 0 ? (
                <div className="py-8 text-center rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 p-4 space-y-2">
                  <Coffee className="w-8 h-8 text-gray-300 mx-auto" />
                  <p className="text-xs font-bold text-gray-700">Cafe cart is empty</p>
                  <p className="text-[11px] text-gray-500">
                    Click any food or beverage card on the left to add items.
                  </p>
                </div>
              ) : (
                cartItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-2xl bg-white border shadow-xs flex items-center justify-between ${
                      item.isAdditionalCharge ? 'border-amber-300 bg-amber-50/40' : 'border-gray-200'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <h5 className="font-extrabold text-xs text-[#2E070F] truncate">
                        {item.name}
                      </h5>
                      {item.isAdditionalCharge ? (
                        <div className="text-[10px] text-amber-900 font-bold truncate">
                          Reason: {item.additionalChargeReason || item.name}
                        </div>
                      ) : (
                        <>
                          {item.modifiers && item.modifiers.length > 0 && (
                            <div className="text-[10px] text-rose-800 font-semibold truncate">
                              + {item.modifiers.map(m => m.name).join(', ')}
                            </div>
                          )}
                          <span className="font-mono text-[10px] text-gray-500">
                            ₹{item.unitPrice.toFixed(2)} each
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      {/* Qty +/- (Only for standard products, not single additional charges) */}
                      {!item.isAdditionalCharge ? (
                        <div className="flex items-center space-x-1.5 bg-gray-100 rounded-xl p-1 border border-gray-200">
                          <button
                            onClick={() => updateQty(idx, -1)}
                            className="w-5 h-5 rounded-lg bg-white text-gray-700 hover:bg-gray-200 flex items-center justify-center cursor-pointer shadow-xs"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono font-black text-xs px-1 text-[#2E070F]">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQty(idx, 1)}
                            className="w-5 h-5 rounded-lg bg-white text-gray-700 hover:bg-gray-200 flex items-center justify-center cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : null}

                      <span className="font-mono font-black text-xs text-[#2E070F] w-14 text-right">
                        ₹{(item.unitPrice * item.quantity).toFixed(2)}
                      </span>

                      <button
                        onClick={() => removeItem(idx)}
                        className="p-1 text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Additional Charge Control (Collapsed / Expandable) */}
            {isAddingCharge ? (
              <div className="mt-3 p-3.5 rounded-2xl bg-white border border-[#84353F]/40 shadow-xs space-y-2.5 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#84353F] uppercase flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" /> Additional Charge / Packaging
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingCharge(false);
                      setChargeAmount('');
                      setChargeReason('');
                      setChargeError('');
                    }}
                    className="text-gray-400 hover:text-gray-700 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-600 uppercase mb-0.5">
                      Amount (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      placeholder="20"
                      value={chargeAmount}
                      onChange={(e) => { setChargeAmount(e.target.value); setChargeError(''); }}
                      className="w-full px-2.5 py-1.5 bg-[#FAF7F7] border border-gray-300 rounded-xl text-xs font-mono font-bold text-[#2E070F] focus:bg-white focus:border-[#84353F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-600 uppercase mb-0.5">
                      Reason * (Mandatory)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Takeaway Packaging, Ice Extra"
                      value={chargeReason}
                      onChange={(e) => { setChargeReason(e.target.value); setChargeError(''); }}
                      className="w-full px-2.5 py-1.5 bg-[#FAF7F7] border border-gray-300 rounded-xl text-xs text-[#2E070F] font-medium focus:bg-white focus:border-[#84353F] focus:outline-none"
                    />
                  </div>
                </div>

                {chargeError && (
                  <p className="text-[11px] text-red-600 font-bold">{chargeError}</p>
                )}

                <div className="flex justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingCharge(false);
                      setChargeAmount('');
                      setChargeReason('');
                      setChargeError('');
                    }}
                    className="px-3 py-1 rounded-xl text-xs text-gray-600 hover:bg-gray-100 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddAdditionalCharge}
                    className="px-3.5 py-1 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Add Charge
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddingCharge(true)}
                  className="w-full py-1.5 px-3 rounded-xl bg-white hover:bg-[#F5EEEE] text-[#84353F] border border-dashed border-[#84353F]/40 text-xs font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5 text-[#84353F]" />
                  <span>Add Additional Charge</span>
                </button>
              </div>
            )}
          </div>

          {/* Direct Checkout Controls: Discount, Financial Breakdown, Payment Methods */}
          <div className="space-y-4 animate-fadeIn">
            {/* Discount Selector */}
            <div className="pt-3 border-t border-gray-200">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-bold text-gray-600 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-[#84353F]" /> Apply Discount
                </span>
                <div className="flex items-center space-x-1 bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setDiscountType('PERCENT')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${discountType === 'PERCENT' ? 'bg-[#84353F] text-white' : 'text-gray-600'}`}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountType('FLAT')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${discountType === 'FLAT' ? 'bg-[#84353F] text-white' : 'text-gray-600'}`}
                  >
                    ₹
                  </button>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  min="0"
                  value={discountVal || ''}
                  onChange={e => setDiscountVal(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full px-3 py-1.5 rounded-xl bg-white border border-gray-300 font-mono font-bold text-xs text-[#2E070F] focus:border-[#84353F] focus:outline-none"
                />
                <span className="text-xs font-mono font-bold text-[#84353F] shrink-0">
                  -₹{(Number(totalDiscount) || 0).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Bill Financial Summary */}
            <div className="p-3.5 rounded-2xl bg-[#F0ECEC] border border-gray-300/60 space-y-1.5 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span className="font-mono font-bold">₹{(Number(subtotal) || 0).toFixed(2)}</span>
              </div>
              {additionalChargesTotal > 0 && (
                <div className="flex justify-between text-amber-900 font-bold">
                  <span>Additional Charges:</span>
                  <span className="font-mono">+₹{(Number(additionalChargesTotal) || 0).toFixed(2)}</span>
                </div>
              )}
              {totalDiscount > 0 && (
                <div className="flex justify-between text-[#84353F] font-bold">
                  <span>Total Discount:</span>
                  <span className="font-mono">-₹{(Number(totalDiscount) || 0).toFixed(2)}</span>
                </div>
              )}
              {isGstEnabled && (
                <div className="flex justify-between text-gray-600">
                  <span>GST (5% composite):</span>
                  <span className="font-mono font-bold">₹{(Number(gstAmount) || 0).toFixed(2)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-gray-300 flex justify-between items-baseline">
                <span className="font-black text-sm uppercase text-[#2E070F]">Total Payable:</span>
                <span className="text-2xl font-black font-mono text-[#84353F]">
                  ₹{(Number(grandTotal) || 0).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase text-gray-500 block">
                Payment Method
              </span>

              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'UPI', label: 'UPI', icon: QrCode },
                  { id: 'CASH', label: 'Cash', icon: Banknote },
                  { id: 'CARD', label: 'Card', icon: CreditCard },
                  { id: 'SPLIT', label: 'Split', icon: Split }
                ].map(method => {
                  const Icon = method.icon;
                  const isSelected = paymentMode === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMode(method.id as any)}
                      className={`py-2 px-1 rounded-xl text-xs font-black transition-all flex flex-col items-center justify-center space-y-1 cursor-pointer border ${
                        isSelected
                          ? 'bg-[#84353F] text-white shadow-sm border-[#9C414B]'
                          : 'bg-white text-gray-700 hover:bg-gray-100 border-gray-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="text-[10px]">{method.label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMode === 'CASH' && (
                <div className="pt-2 flex items-center space-x-2">
                  <input
                    type="number"
                    value={cashTendered}
                    onChange={e => setCashTendered(e.target.value)}
                    placeholder="Cash given ₹"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-gray-300 font-mono text-xs font-bold"
                  />
                  <span className="text-xs font-mono font-bold text-emerald-800 shrink-0">
                    Change: ₹{(Number(changeDue) || 0).toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Direct Single Checkout Action Button */}
        <div className="shrink-0 pt-3 border-t border-gray-200">
          <button
            type="button"
            onClick={handleProcessCafeBill}
            disabled={isProcessing || cartItems.length === 0}
            className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#84353F] via-[#9C414B] to-[#782834] hover:brightness-110 disabled:opacity-50 text-white font-black text-xs tracking-wider uppercase transition-all shadow-maroon flex items-center justify-center space-x-2 cursor-pointer border border-white/20 active:scale-[0.99]"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>
              {isProcessing ? 'Processing Payment...' : `Checkout • ₹${(Number(grandTotal) || 0).toFixed(2)}`}
            </span>
          </button>
        </div>

      </div>

      {/* Modifier Modal */}
      {activeModalProduct && (
        <ModifierModal
          isOpen={Boolean(activeModalProduct)}
          onClose={() => setActiveModalProduct(null)}
          product={activeModalProduct}
          onApply={handleApplyModifiers}
        />
      )}

      {/* Attach Customer Modal */}
      <AddCustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        onSelectCustomer={(c) => {
          setCustomer(c);
          setIsCustomerModalOpen(false);
        }}
      />



      {/* Printable Invoice Receipt Modal */}
      {completedBill && (
        <ReceiptModal
          isOpen={isReceiptOpen}
          onClose={() => {
            setIsReceiptOpen(false);
            setCompletedBill(null);
          }}
          bill={completedBill}
        />
      )}

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#28080E] text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center space-x-3 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-white">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-white/60 hover:text-white p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

    </div>
  );
};
