import React, { useState, useEffect } from 'react';
import {
  Package,
  Search,
  Plus,
  Minus,
  Trash2,
  User,
  Phone,
  CreditCard,
  QrCode,
  Banknote,
  Receipt,
  Sparkles,
  ShoppingBag,
  Award,
  X,
  RefreshCw,
  Layers,
  ArrowRight,
  FolderOpen,
  Bookmark,
  Clock
} from 'lucide-react';
import { AddCustomerModal } from './AddCustomerModal';
import { ReceiptModal } from './ReceiptModal';

interface MerchandiseProduct {
  id: number;
  category_id: number | null;
  category_name?: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  price: number;
  cost_price: number;
  tax_rate: number;
  track_inventory: number;
  current_stock: number;
  low_stock_threshold: number;
  is_active: number;
}

interface CartItem {
  product: MerchandiseProduct;
  quantity: number;
}

export const MerchandisePOSView: React.FC = () => {
  const [products, setProducts] = useState<MerchandiseProduct[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Cart State
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<any | null>(null);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState<boolean>(false);
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [discountType, setDiscountType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('CASH');
  const [cashTendered, setCashTendered] = useState<string>('');

  // Order Number
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [isCustomOrder, setIsCustomOrder] = useState<boolean>(false);
  const [customOrderAllowed, setCustomOrderAllowed] = useState<boolean>(true);

  // Checkout State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [completedBill, setCompletedBill] = useState<any | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, cRes, oRes] = await Promise.all([
        fetch('/api/merchandise/products').then(r => r.json()),
        fetch('/api/merchandise/categories').then(r => r.json()),
        fetch('/api/bills/order-number/next').then(r => r.json()).catch(() => null)
      ]);
      if (pRes.success) setProducts((pRes.products || []).filter((p: MerchandiseProduct) => p.is_active));
      if (cRes.success) setCategories(cRes.categories || []);
      if (oRes && oRes.success) {
        if (!isCustomOrder) setOrderNumber(oRes.nextOrderNumber || '');
        setCustomOrderAllowed(Boolean(oRes.customAllowed));
      }
    } catch (e) {
      console.error('Failed to load merchandise data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddToCart = (product: MerchandiseProduct) => {
    if (product.track_inventory && product.current_stock <= 0) {
      alert(`"${product.name}" is currently out of stock.`);
      return;
    }

    setCartItems(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        if (product.track_inventory && existing.quantity >= product.current_stock) {
          alert(`Cannot add more. Only ${product.current_stock} available in stock.`);
          return prev;
        }
        return prev.map(item =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (productId: number, delta: number) => {
    setCartItems(prev => {
      return prev
        .map(item => {
          if (item.product.id === productId) {
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            if (item.product.track_inventory && nextQty > item.product.current_stock) {
              alert(`Maximum stock available is ${item.product.current_stock}`);
              return item;
            }
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const handleRemoveFromCart = (productId: number) => {
    setCartItems(prev => prev.filter(item => item.product.id !== productId));
  };

  // Calculations
  const subtotal = cartItems.reduce(
    (sum, item) => sum + (Number(item.product.price) || 0) * item.quantity,
    0
  );

  let discountAmount = 0;
  if (discountType === 'PERCENT') {
    discountAmount = Math.round((subtotal * (discountVal / 100)) * 100) / 100;
  } else {
    discountAmount = Math.min(discountVal, subtotal);
  }

  // Member discount if active plan
  const isMember = Boolean(customer && (customer.membership_name || customer.membership_tier));
  let memberDiscountAmount = 0;
  if (isMember) {
    memberDiscountAmount = Math.round((subtotal * 0.05) * 100) / 100;
  }

  const totalDiscount = Math.min(discountAmount + memberDiscountAmount, subtotal);
  const grandTotal = Math.max(0, Math.round(subtotal - totalDiscount));

  // Checkout
  const handleCheckout = async () => {
    if (cartItems.length === 0) {
      alert('Cart is empty. Add merchandise products to proceed.');
      return;
    }

    setIsProcessing(true);
    try {
      // 1. Open merchandise bill
      const openRes = await fetch('/api/bills/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer?.id || null,
          billType: 'MERCHANDISE',
          orderNumber: orderNumber ? orderNumber.trim() : undefined,
          notes: 'Settled via Dedicated Merchandise POS'
        })
      }).then(r => r.json());

      if (!openRes.success) throw new Error(openRes.error || 'Failed to open merchandise bill.');
      const billId = openRes.bill.id;

      // 2. Add each item
      for (const item of cartItems) {
        await fetch(`/api/bills/${billId}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_type: 'MERCHANDISE',
            reference_id: item.product.id,
            name: item.product.name,
            quantity: item.quantity,
            unit_price: Number(item.product.price),
            tax_rate: Number(item.product.tax_rate) || 0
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
              method: paymentMode,
              amount: grandTotal,
              receivedAmount: paymentMode === 'CASH' && cashTendered ? Number(cashTendered) : grandTotal,
              reference: paymentMode === 'UPI' ? `UPI-MERCH-${Date.now().toString().slice(-6)}` : null
            }
          ],
          customerId: customer?.id || null,
          notes: 'Merchandise POS checkout',
          orderNumber: orderNumber ? orderNumber.trim() : undefined
        })
      }).then(r => r.json());

      if (!payRes.success) throw new Error(payRes.error || 'Payment failed.');

      setCompletedBill(payRes.bill);
      setIsReceiptOpen(true);
      setCartItems([]);
      setCustomer(null);
      setDiscountVal(0);
      setCashTendered('');
      loadData();
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error processing merchandise checkout.');
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesCategory =
      activeCategory === 'ALL' || String(p.category_id) === activeCategory;
    const matchesSearch =
      !searchTerm ||
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="w-full h-[calc(100vh-5.5rem)] flex flex-col xl:flex-row gap-6 items-stretch select-none overflow-hidden animate-fadeIn">
      
      {/* LEFT AREA: CATALOG & SELECTION */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden space-y-3.5 w-full">
        
        {/* Merchandise POS Header - Matching Cafe POS Design Reference */}
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-r from-[#29070F] via-[#350A13] to-[#20050A] border border-[#521622] px-5 py-4 md:px-6 md:py-4.5 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          {/* Left section: Icon + Divider + Two-Line Heading & Subtitle */}
          <div className="flex items-center shrink-0 z-10">
            {/* ShoppingBag Icon in soft pink rounded box */}
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-[20px] bg-[#C26D75] flex items-center justify-center text-white shadow-md shrink-0">
              <ShoppingBag className="w-7 h-7 md:w-8 md:h-8 text-white stroke-[2.2]" />
            </div>

            {/* Vertical Divider */}
            <div className="h-10 md:h-12 w-[1px] bg-white/20 mx-3.5 md:mx-4 shrink-0 hidden sm:block" />

            {/* Title Section */}
            <div className="shrink-0">
              <h1 className="text-xl sm:text-[22px] md:text-2xl font-black text-white tracking-tight leading-[1.1]">
                <span className="block whitespace-nowrap">Merchandise</span>
                <span className="block whitespace-nowrap">POS</span>
              </h1>
              <p className="text-[11px] md:text-xs text-rose-200/80 mt-1 font-medium whitespace-nowrap">
                Physical merchandise, die-cast models, apparel &amp; collectibles
              </p>
            </div>
          </div>

          {/* Right section: Search bar */}
          <div className="flex items-center space-x-3 w-full sm:w-auto shrink-0 z-10">
            <div className="relative w-full sm:w-[210px] md:w-[230px] shrink-0">
              <Search className="w-4 h-4 text-white/50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search products, SKU..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white/10 hover:bg-white/15 focus:bg-white/20 border border-white/20 focus:border-[#C26D75] rounded-full text-xs font-semibold text-white placeholder-white/40 focus:outline-none transition-all shadow-inner"
              />
            </div>
          </div>

          {/* Decorative subtle wavy lines at bottom */}
          <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
            <svg className="absolute -bottom-6 left-0 right-0 w-full h-24 text-rose-950" viewBox="0 0 1200 120" preserveAspectRatio="none" fill="currentColor">
              <path d="M0,0 C150,90 350,-40 500,45 C650,130 900,10 1200,30 L1200,120 L0,120 Z"></path>
            </svg>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 custom-scroll shrink-0">
          <button
            onClick={() => setActiveCategory('ALL')}
            className={`px-4 py-2 rounded-2xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-xs ${
              activeCategory === 'ALL'
                ? 'bg-white text-[#2E070F] shadow-md scale-102'
                : 'bg-white/10 text-white/80 hover:bg-white/20'
            }`}
          >
            All Merchandise ({products.length})
          </button>

          {categories.map(c => (
            <button
              key={c.id}
              onClick={() => setActiveCategory(String(c.id))}
              className={`px-4 py-2 rounded-2xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shadow-xs ${
                activeCategory === String(c.id)
                  ? 'bg-white text-[#2E070F] shadow-md scale-102'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Products Grid Container - independently scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll pr-1 pb-4">
          {loading ? (
            <div className="py-24 text-center">
              <RefreshCw className="w-8 h-8 mx-auto text-rose-300 animate-spin mb-3" />
              <p className="text-xs font-bold text-rose-200">Loading merchandise catalog...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-3xl p-12 text-center border border-white/40 space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center">
                <Package className="w-6 h-6 stroke-[1.8]" />
              </div>
              <h3 className="text-base font-black text-[#2E070F]">Merchandise Catalog is Empty</h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                No physical products have been created yet. Add products in Management → Merchandise to start selling.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-[#FAF7F7] text-[#2E070F] rounded-3xl p-12 text-center text-xs text-stone-400 border border-white/40">
              No products found matching your search or filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredProducts.map(p => {
                const isTracked = Boolean(p.track_inventory);
                const isOutOfStock = isTracked && p.current_stock <= 0;
                const inCart = cartItems.find(item => item.product.id === p.id);

                return (
                  <div
                    key={p.id}
                    onClick={() => !isOutOfStock && handleAddToCart(p)}
                    className={`p-4 rounded-3xl bg-[#FAF7F7] text-[#2E070F] border transition-all flex flex-col justify-between shadow-md relative group ${
                      isOutOfStock
                        ? 'opacity-60 cursor-not-allowed border-stone-200'
                        : 'hover:scale-102 hover:shadow-xl cursor-pointer border-white/60 hover:border-[#84353F]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1 pb-1">
                        <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                          {p.category_name || 'Merchandise'}
                        </span>
                        {inCart && (
                          <span className="w-5 h-5 rounded-full bg-[#84353F] text-white text-[10px] font-mono font-black flex items-center justify-center shrink-0">
                            {inCart.quantity}
                          </span>
                        )}
                      </div>

                      <h3 className="font-black text-sm text-[#2E070F] leading-snug line-clamp-2">
                        {p.name}
                      </h3>

                      {p.sku && (
                        <span className="font-mono text-[10px] text-stone-400 block mt-0.5">
                          {p.sku}
                        </span>
                      )}
                    </div>

                    <div className="pt-3 border-t border-stone-200/60 mt-3 flex items-center justify-between">
                      <div className="font-mono font-black text-sm text-[#84353F]">
                        ₹{Number(p.price).toFixed(2)}
                      </div>

                      {isTracked ? (
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                            isOutOfStock
                              ? 'bg-rose-100 text-rose-800'
                              : p.current_stock <= p.low_stock_threshold
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {isOutOfStock ? 'Out of Stock' : `${p.current_stock} left`}
                        </span>
                      ) : (
                        <span className="text-[10px] text-stone-400 font-semibold">Available</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT AREA: CART & CHECKOUT PANEL */}
      <div className="w-full xl:w-[420px] 2xl:w-[450px] shrink-0 h-full flex flex-col min-h-0 bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-4.5 md:p-5 shadow-2xl border border-white/60 relative overflow-hidden">
        
        {/* Top Fixed Header & Customer Info */}
        <div className="shrink-0 pb-3 border-b border-stone-200">
          {/* Header: Cart & Order Number */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#84353F] text-white flex items-center justify-center font-black shadow-xs">
                <Receipt className="w-4 h-4 text-white" />
              </div>
              <div>
                <h2 className="font-black text-sm uppercase tracking-tight text-[#2E070F]">
                  Merchandise Bill
                </h2>
                <span className="text-[10px] font-bold text-stone-400">Order: {orderNumber || 'Auto'}</span>
              </div>
            </div>

            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={() => setCartItems([])}
                className="text-[11px] text-stone-400 hover:text-red-700 font-bold transition-colors cursor-pointer"
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Customer Section */}
          <div className="mt-3 p-2.5 bg-white rounded-2xl border border-stone-200 shadow-2xs">
            {!customer ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <User className="w-4 h-4 text-stone-400" />
                  <span className="text-xs font-bold text-stone-700">Walk-in Customer</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCustomerModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#84353F] text-xs font-bold transition-colors cursor-pointer"
                >
                  + Link Member
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-black text-xs text-[#2E070F]">{customer.name}</span>
                    {isMember && (
                      <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-[#84353F] text-white">
                        {customer.membership_name || 'Member'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-3 text-[10.5px] text-stone-500 font-semibold mt-0.5">
                    <span className="flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3 text-stone-400" /> {customer.phone}
                    </span>
                    <span className="flex items-center gap-1 font-mono font-bold text-amber-700">
                      <Sparkles className="w-3 h-3" /> {customer.loyalty_points_balance || 0} pts
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomer(null)}
                  className="p-1 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
                  title="Remove customer link"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Center: Cart items, discount, summary, payment method */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-1 py-2.5 custom-scroll">
          {/* Cart Items List */}
          <div className="space-y-2">
            {cartItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-400 bg-white/60 rounded-2xl border border-dashed border-stone-200">
                Select products from the catalog to add them to this order.
              </div>
            ) : (
              cartItems.map(item => (
                <div
                  key={item.product.id}
                  className="p-3 rounded-2xl bg-white border border-stone-200 shadow-2xs flex items-center justify-between"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <h4 className="font-bold text-xs text-[#2E070F] truncate">
                      {item.product.name}
                    </h4>
                    <span className="font-mono text-[11px] text-[#84353F] font-black">
                      ₹{Number(item.product.price).toFixed(2)} each
                    </span>
                  </div>

                  <div className="flex items-center space-x-3">
                    {/* Quantity Controls */}
                    <div className="flex items-center space-x-1.5 bg-stone-100 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => handleUpdateQuantity(item.product.id, -1)}
                        className="w-5 h-5 rounded-lg bg-white hover:bg-stone-200 text-stone-700 flex items-center justify-center font-bold text-xs cursor-pointer shadow-2xs"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono font-black text-xs text-[#2E070F]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQuantity(item.product.id, 1)}
                        className="w-5 h-5 rounded-lg bg-white hover:bg-stone-200 text-stone-700 flex items-center justify-center font-bold text-xs cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Line Total */}
                    <span className="font-mono font-black text-xs text-stone-900 w-16 text-right">
                      ₹{(Number(item.product.price) * item.quantity).toFixed(2)}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleRemoveFromCart(item.product.id)}
                      className="text-stone-300 hover:text-red-600 p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discounts & Totals */}
          <div className="p-4 bg-white rounded-2xl border border-stone-200 shadow-2xs space-y-2.5 text-xs">
            <div className="flex justify-between font-bold text-stone-600">
              <span>Subtotal</span>
              <span className="font-mono text-stone-900">₹{subtotal.toFixed(2)}</span>
            </div>

            {/* Discount inputs */}
            <div className="flex items-center justify-between pt-1">
              <span className="font-bold text-stone-600">Manual Discount</span>
              <div className="flex items-center space-x-1">
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={discountVal || ''}
                  onChange={e => setDiscountVal(Number(e.target.value) || 0)}
                  className="w-16 px-2 py-0.5 bg-stone-50 border border-stone-200 rounded-lg text-right font-mono font-bold text-xs"
                />
                <button
                  type="button"
                  onClick={() => setDiscountType(discountType === 'FLAT' ? 'PERCENT' : 'FLAT')}
                  className="px-1.5 py-0.5 bg-stone-100 rounded text-[10px] font-bold text-stone-700 hover:bg-stone-200 cursor-pointer"
                >
                  {discountType === 'FLAT' ? '₹' : '%'}
                </button>
              </div>
            </div>

            {isMember && memberDiscountAmount > 0 && (
              <div className="flex justify-between font-bold text-emerald-700">
                <span>Member Benefit (5%)</span>
                <span className="font-mono">-₹{memberDiscountAmount.toFixed(2)}</span>
              </div>
            )}

            {totalDiscount > 0 && (
              <div className="flex justify-between font-bold text-[#84353F]">
                <span>Total Discount</span>
                <span className="font-mono">-₹{totalDiscount.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between items-baseline pt-2 border-t border-stone-200">
              <span className="font-black text-sm uppercase text-[#2E070F]">Grand Total</span>
              <span className="font-mono font-black text-xl text-[#84353F]">
                ₹{grandTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
              Payment Method
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'CASH', label: 'Cash', icon: Banknote },
                { id: 'UPI', label: 'UPI / QR', icon: QrCode },
                { id: 'CARD', label: 'Card', icon: CreditCard },
                { id: 'SPLIT', label: 'Split', icon: Layers }
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id as any)}
                  className={`py-2 px-1 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    paymentMode === m.id
                      ? 'bg-[#84353F] text-white shadow-xs'
                      : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <m.icon className="w-3.5 h-3.5" />
                  <span className="text-[10px]">{m.label}</span>
                </button>
              ))}
            </div>

            {paymentMode === 'CASH' && (
              <div className="pt-2">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-stone-600">Cash Received:</span>
                  <input
                    type="number"
                    placeholder={`₹${grandTotal}`}
                    value={cashTendered}
                    onChange={e => setCashTendered(e.target.value)}
                    className="flex-1 px-3 py-1 bg-white border border-stone-200 rounded-xl font-mono font-bold text-xs"
                  />
                </div>
                {cashTendered && Number(cashTendered) > grandTotal && (
                  <div className="text-[11px] font-bold text-emerald-800 text-right mt-1">
                    Change Due: ₹{(Number(cashTendered) - grandTotal).toFixed(2)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Button: Complete Sale */}
        <div className="shrink-0 pt-3 border-t border-stone-200">
          <button
            type="button"
            onClick={handleCheckout}
            disabled={isProcessing || cartItems.length === 0}
            className="w-full py-3.5 rounded-2xl bg-[#84353F] hover:bg-[#6e2c34] text-white font-black text-sm shadow-xl flex items-center justify-center space-x-2 transition-all disabled:opacity-50 cursor-pointer"
          >
            <span>{isProcessing ? 'Processing Sale...' : `Complete Sale • ₹${grandTotal.toFixed(2)}`}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CUSTOMER SEARCH MODAL */}
      <AddCustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        onSelectCustomer={cust => {
          setCustomer(cust);
          setIsCustomerModalOpen(false);
        }}
      />

      {/* RECEIPT MODAL */}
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

    </div>
  );
};
