import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Bill, BillItem, Customer } from '../types';
import { formatDisplayOrderNumber } from '../utils/orderNumber';

interface CartContextType {
  activeBill: Bill | null;
  items: BillItem[];
  customer: Customer | null;
  tableId: number | null;
  couponCode: string;
  manualDiscount: number;
  isCheckoutOpen: boolean;
  isReceiptOpen: boolean;
  completedBill: Bill | null;
  orderNumber: string;
  isCustomOrder: boolean;
  autoOrderEnabled: boolean;
  customOrderAllowed: boolean;
  nextAutoOrderNumber: string;
  setCustomer: (c: Customer | null) => void;
  setTableId: (tid: number | null) => void;
  setCouponCode: (code: string) => void;
  setManualDiscount: (amt: number) => void;
  setIsCheckoutOpen: (open: boolean) => void;
  setIsReceiptOpen: (open: boolean) => void;
  setOrderNumber: (val: string) => void;
  setIsCustomOrder: (custom: boolean) => void;
  refreshOrderNumber: () => Promise<void>;
  addItem: (item: Partial<BillItem>) => void;
  removeItem: (index: number) => void;
  updateItemQty: (index: number, qty: number) => void;
  addAdditionalCharge: (charge: { amount: number; reason: string }) => void;
  clearCart: () => void;
  loadOpenBill: (billId: number) => Promise<void>;
  saveAsOpenBill: () => Promise<Bill | null>;
  completePayment: (payments: any[], notes?: string) => Promise<Bill | null>;
  subtotal: number;
  discountTotal: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  grandTotal: number;
  openBills: any[];
  refreshOpenBills: () => Promise<void>;
  additionalChargesTotal: number;
  activeBusinessDayId: number | null;
  fetchAllOpenBills: () => Promise<any[]>;
  isGstEnabled: boolean;
  gstSettings: any;
  refreshSettings: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeBill, setActiveBill] = useState<Bill | null>(null);
  const [items, setItems] = useState<BillItem[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);

  const handleSetCustomer = useCallback((cust: Customer | null) => {
    setCustomer(cust);
    if (activeBill?.id) {
      fetch(`/api/bills/${activeBill.id}/customer`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId: cust ? cust.id : null })
      }).catch(e => console.error('Error linking customer to active bill', e));
      setActiveBill(prev => prev ? { ...prev, customer_id: cust ? cust.id : undefined } : null);
    }
  }, [activeBill?.id]);
  const [tableId, setTableId] = useState<number | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [manualDiscount, setManualDiscount] = useState(0);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [completedBill, setCompletedBill] = useState<Bill | null>(null);

  // Order Number State
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [isCustomOrder, setIsCustomOrder] = useState<boolean>(false);
  const [autoOrderEnabled, setAutoOrderEnabled] = useState<boolean>(true);
  const [customOrderAllowed, setCustomOrderAllowed] = useState<boolean>(true);
  const [nextAutoOrderNumber, setNextAutoOrderNumber] = useState<string>('');

  const [gstSettings, setGstSettings] = useState<any>(null);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data && data.success && data.gstSettings) {
        setGstSettings(data.gstSettings);
      }
    } catch (e) {
      console.error('Failed to load settings in CartContext', e);
    }
  }, []);

  useEffect(() => {
    refreshSettings();

    const handleGstUpdate = (e: any) => {
      if (e?.detail?.gst_enabled !== undefined) {
        setGstSettings((prev: any) => prev ? { ...prev, gst_enabled: e.detail.gst_enabled } : { gst_enabled: e.detail.gst_enabled });
      }
      refreshSettings();
    };

    window.addEventListener('gst-settings-updated', handleGstUpdate);
    return () => window.removeEventListener('gst-settings-updated', handleGstUpdate);
  }, [refreshSettings]);

  const refreshOrderNumber = useCallback(async () => {
    try {
      const res = await fetch('/api/bills/order-number/next');
      const data = await res.json();
      if (data.success) {
        const formatted = formatDisplayOrderNumber(data.nextOrderNumber);
        setNextAutoOrderNumber(formatted);
        setAutoOrderEnabled(Boolean(data.autoEnabled));
        setCustomOrderAllowed(Boolean(data.customAllowed));
        if (!isCustomOrder) {
          setOrderNumber(formatted);
        }
      }
    } catch (e) {
      console.error('Failed to fetch next order number', e);
    }
  }, [isCustomOrder]);

  useEffect(() => {
    refreshOrderNumber();
  }, [refreshOrderNumber]);

  useEffect(() => {
    if (!isCustomOrder && nextAutoOrderNumber) {
      setOrderNumber(nextAutoOrderNumber);
    }
  }, [isCustomOrder, nextAutoOrderNumber]);

  // Open Bills State
  const [openBills, setOpenBills] = useState<any[]>([]);
  const [activeBusinessDayId, setActiveBusinessDayId] = useState<number | null>(null);

  const refreshOpenBills = useCallback(async () => {
    try {
      const res = await fetch('/api/bills/open-sessions');
      const data = await res.json();
      if (data && data.success && Array.isArray(data.openBills)) {
        setOpenBills(data.openBills);
        if (data.activeBusinessDayId !== undefined) {
          setActiveBusinessDayId(data.activeBusinessDayId);
        }
      }
    } catch (e) {
      console.error('Failed to load open bills', e);
    }
  }, []);

  const fetchAllOpenBills = useCallback(async () => {
    try {
      const res = await fetch('/api/bills/open-sessions?allDays=true');
      const data = await res.json();
      if (data && data.success && Array.isArray(data.openBills)) {
        return data.openBills;
      }
      return [];
    } catch (e) {
      console.error('Failed to load all open bills', e);
      return [];
    }
  }, []);

  useEffect(() => {
    refreshOpenBills();
    const timer = setInterval(refreshOpenBills, 3000);
    return () => clearInterval(timer);
  }, [refreshOpenBills]);

  // Totals calculation
  const safeItems = Array.isArray(items) ? items : [];
  const subtotal = safeItems.reduce((acc, it) => acc + ((Number(it.unit_price) || 0) * (Number(it.quantity) || 1)), 0);
  const additionalChargesTotal = safeItems
    .filter(it => it.is_additional_charge)
    .reduce((acc, it) => acc + ((Number(it.unit_price) || 0) * (Number(it.quantity) || 1)), 0);

  let discountTotal = Number(manualDiscount) || 0;

  const safeCoupon = (couponCode || '').toUpperCase();
  if (safeCoupon === 'VINEWOOD10') {
    discountTotal += (subtotal * 0.1);
  } else if (safeCoupon === 'FLAT50') {
    discountTotal += 50;
  }

  // Member discount if customer has active plan
  if (customer && (customer.membership_name || customer.membership_tier)) {
    discountTotal += (subtotal * 0.05); // 5% default cafe member benefit
  }

  discountTotal = Math.min(discountTotal, subtotal);

  // Check GST enabled: prioritize active bill's stored gst_enabled if present,
  // then check gstSettings, defaulting to true (Indian statutory compliance default).
  const isGstEnabled = Boolean(
    activeBill && activeBill.gst_enabled !== undefined && activeBill.gst_enabled !== null
      ? Number(activeBill.gst_enabled) === 1
      : (gstSettings ? Number(gstSettings.gst_enabled) === 1 : true)
  );

  // Exact Item-based GST calculation matching backend billing engine
  let calculatedCgst = 0;
  let calculatedSgst = 0;
  let rawTaxable = 0;

  safeItems.forEach(it => {
    const q = Number(it.quantity) || 1;
    const uPrice = Number(it.unit_price) || 0;
    const lineTotal = q * uPrice;
    const defaultTax = it.item_type === 'ENTERTAINMENT' ? 18.0 : 5.0;
    const taxRate = it.is_additional_charge ? 0 : (it.tax_rate !== undefined ? Number(it.tax_rate) : defaultTax);
    const itemTaxable = Math.max(0, lineTotal - (Number(it.discount_amount) || 0));
    rawTaxable += itemTaxable;
    if (isGstEnabled) {
      const itGst = Math.round(((itemTaxable * taxRate) / 100) * 100) / 100;
      calculatedCgst += Math.round((itGst / 2) * 100) / 100;
      calculatedSgst += Math.round((itGst / 2) * 100) / 100;
    }
  });

  if (isGstEnabled && discountTotal > 0 && rawTaxable > 0) {
    const scale = Math.max(0, 1 - (discountTotal / rawTaxable));
    calculatedCgst = Math.round((calculatedCgst * scale) * 100) / 100;
    calculatedSgst = Math.round((calculatedSgst * scale) * 100) / 100;
  }

  const taxableAmount = Math.max(0, rawTaxable - discountTotal);
  const cgstAmount = isGstEnabled ? Math.round(calculatedCgst * 100) / 100 : 0;
  const sgstAmount = isGstEnabled ? Math.round(calculatedSgst * 100) / 100 : 0;
  const rawGrand = isGstEnabled
    ? (taxableAmount + cgstAmount + sgstAmount)
    : taxableAmount;
  const grandTotal = Math.max(0, Math.round(rawGrand) || 0);

  // Authoritative Database Alignment:
  // When activeBill is loaded and all basket items are saved on the server (i.e. have an id),
  // the database's calculated financial totals (stored on activeBill) are the authoritative source of truth.
  const hasUnsavedItems = safeItems.some(it => !it.id);
  const isAuthoritative = Boolean(
    activeBill &&
    activeBill.id &&
    !hasUnsavedItems &&
    activeBill.grand_total !== undefined &&
    activeBill.grand_total !== null
  );

  const finalSubtotal = isAuthoritative && activeBill.subtotal !== undefined
    ? Number(activeBill.subtotal)
    : subtotal;

  const finalDiscountTotal = isAuthoritative && activeBill.discount_total !== undefined
    ? Number(activeBill.discount_total)
    : discountTotal;

  const finalTaxableAmount = isAuthoritative && activeBill.taxable_amount !== undefined
    ? Number(activeBill.taxable_amount)
    : taxableAmount;

  const finalCgstAmount = isAuthoritative && activeBill.cgst_amount !== undefined
    ? Number(activeBill.cgst_amount)
    : cgstAmount;

  const finalSgstAmount = isAuthoritative && activeBill.sgst_amount !== undefined
    ? Number(activeBill.sgst_amount)
    : sgstAmount;

  const finalGrandTotal = isAuthoritative && activeBill.grand_total !== undefined
    ? Number(activeBill.grand_total)
    : grandTotal;

  const finalAdditionalChargesTotal = isAuthoritative && activeBill.additional_charges_total !== undefined
    ? Number(activeBill.additional_charges_total)
    : additionalChargesTotal;

  const addItem = (item: Partial<BillItem>) => {
    setItems(prev => {
      const price = item.unit_price ?? (item as any).unitPrice ?? 0;
      const itType = item.item_type ?? (item as any).itemType ?? 'CAFE';
      const refId = item.reference_id ?? (item as any).referenceId ?? (item as any).productId;
      const defaultTax = itType === 'ENTERTAINMENT' ? 18.0 : 5.0;
      const taxRate = item.tax_rate ?? (item as any).taxRate ?? defaultTax;
      const qty = item.quantity || 1;
      const cgst = Math.round((price * (taxRate / 200)) * 100) / 100;
      const sgst = Math.round((price * (taxRate / 200)) * 100) / 100;

      // Check if identical cafe item already exists without custom modifiers (and not an additional charge)
      const existingIdx = prev.findIndex(i =>
        !i.is_additional_charge &&
        !item.is_additional_charge &&
        i.reference_id === refId &&
        i.item_type === itType &&
        (!item.modifiers || item.modifiers.length === 0) &&
        (!i.modifiers || i.modifiers.length === 0)
      );

      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx].quantity += qty;
        updated[existingIdx].total_amount = updated[existingIdx].quantity * updated[existingIdx].unit_price;
        return updated;
      }

      const newItem: BillItem = {
        item_type: itType,
        reference_id: refId,
        name: item.name || 'Item',
        quantity: qty,
        unit_price: price,
        taxable_amount: price * qty,
        tax_rate: taxRate,
        cgst_amount: cgst,
        sgst_amount: sgst,
        total_amount: price * qty,
        raw_charge: item.raw_charge ?? (item as any).rawCharge,
        min_charge: item.min_charge ?? (item as any).minCharge,
        min_charge_applied: item.min_charge_applied ?? (item as any).minChargeApplied,
        modifiers: item.modifiers || [],
        addons: item.addons || [],
        session_duration_mins: item.session_duration_mins ?? (item as any).sessionDurationMins,
        is_additional_charge: item.is_additional_charge ? 1 : 0,
        additional_charge_reason: item.additional_charge_reason
      };
      return [...prev, newItem];
    });
  };

  const addAdditionalCharge = (charge: { amount: number; reason: string }) => {
    const amt = Math.max(0, Number(charge.amount) || 0);
    const rsn = (charge.reason || '').trim();
    if (amt <= 0 || !rsn) return;

    addItem({
      item_type: 'ADDON',
      reference_id: Date.now(),
      name: `Additional Charge: ${rsn}`,
      quantity: 1,
      unit_price: amt,
      tax_rate: 0,
      is_additional_charge: 1,
      additional_charge_reason: rsn
    });
  };

  const removeItem = async (index: number) => {
    const itemToRemove = items[index];
    if (itemToRemove && itemToRemove.id && activeBill?.id) {
      try {
        await fetch(`/api/bills/${activeBill.id}/items/${itemToRemove.id}`, { method: 'DELETE' });
        refreshOpenBills();
        const res = await fetch(`/api/bills/${activeBill.id}`).then(r => r.json());
        if (res.success && res.bill) {
          setActiveBill(res.bill);
        }
      } catch (e) {
        console.error('Failed to remove item on server', e);
      }
    }
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const updateItemQty = async (index: number, qty: number) => {
    if (qty <= 0) {
      await removeItem(index);
      return;
    }
    const itemToUpdate = items[index];
    if (itemToUpdate && itemToUpdate.id && activeBill?.id) {
      try {
        await fetch(`/api/bills/${activeBill.id}/items/${itemToUpdate.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: qty })
        });
        refreshOpenBills();
        const res = await fetch(`/api/bills/${activeBill.id}`).then(r => r.json());
        if (res.success && res.bill) {
          setActiveBill(res.bill);
        }
      } catch (e) {
        console.error('Failed to update quantity on server', e);
      }
    }
    setItems(prev => {
      const updated = [...prev];
      if (updated[index]) {
        updated[index] = {
          ...updated[index],
          quantity: qty,
          total_amount: qty * updated[index].unit_price
        };
      }
      return updated;
    });
  };

  const clearCart = () => {
    setActiveBill(null);
    setItems([]);
    setCustomer(null);
    setTableId(null);
    setCouponCode('');
    setManualDiscount(0);
    setIsCustomOrder(false);
    refreshOrderNumber();
  };

  const loadOpenBill = async (billId: number) => {
    try {
      const res = await fetch(`/api/bills/${billId}`);
      const data = await res.json();
      if (data.success && data.bill) {
        setActiveBill(data.bill);
        setItems(data.bill.items || []);
        if (data.bill.customer_id) {
          setCustomer({
            id: data.bill.customer_id,
            name: data.bill.customer_name || 'Customer',
            phone: data.bill.customer_phone,
            membership_name: data.bill.membership_name || undefined,
            membership_tier: data.bill.membership_tier || undefined,
            loyalty_points_balance: data.bill.loyalty_points_balance || 0,
            total_visits: 0,
            lifetime_spend: 0
          });
        } else {
          setCustomer(null);
        }
        setTableId(data.bill.table_id || null);
        if (data.bill.order_number) {
          setOrderNumber(data.bill.order_number);
          setIsCustomOrder(true);
        } else {
          setIsCustomOrder(false);
        }
        setManualDiscount(Number(data.bill.discount_total) || 0);
      }
    } catch (e) {
      console.error('Failed to load bill', e);
    }
  };

  const saveAsOpenBill = async (): Promise<Bill | null> => {
    try {
      let billId = activeBill?.id;
      if (!billId) {
        const res = await fetch('/api/bills/open', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerId: customer?.id || null,
            tableId: tableId || null,
            billType: 'UNIFIED',
            orderNumber: orderNumber ? orderNumber.trim() : undefined
          })
        });
        const d = await res.json();
        if (d.success) {
          billId = d.bill.id;
          setActiveBill(d.bill);
          if (d.bill.order_number) {
            setOrderNumber(d.bill.order_number);
          }
        } else {
          throw new Error(d.error || 'Failed to open bill');
        }
      } else {
        // Sync customer attachment on existing open bill
        if (customer?.id !== activeBill.customer_id) {
          try {
            await fetch(`/api/bills/${billId}/customer`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ customerId: customer?.id || null })
            });
          } catch (e) {
            console.error('Failed to sync bill customer', e);
          }
        }
        // Update order number on existing open bill
        if (orderNumber && orderNumber !== activeBill.order_number) {
          const patchRes = await fetch(`/api/bills/${billId}/order-number`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderNumber: orderNumber.trim() })
          }).then(r => r.json());
          if (!patchRes.success) {
            throw new Error(patchRes.error || 'Failed to update order number');
          }
        }
      }

      // Sync items
      for (const it of items) {
        if (!it.id) {
          await fetch(`/api/bills/${billId}/items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...it,
              itemType: it.item_type,
              referenceId: it.reference_id,
              unitPrice: it.unit_price,
              quantity: it.quantity,
              name: it.name,
              sessionDurationMins: it.session_duration_mins,
              rawCharge: it.raw_charge,
              minCharge: it.min_charge,
              minChargeApplied: it.min_charge_applied,
              isAdditionalCharge: it.is_additional_charge ? 1 : 0,
              reason: it.additional_charge_reason || it.name
            })
          });
        }
      }

      // Sync discounts if any
      if (manualDiscount > 0 || couponCode) {
        await fetch(`/api/bills/${billId}/recalculate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ manualDiscount, couponCode })
        });
      }

      const updated = await fetch(`/api/bills/${billId}`).then(r => r.json());
      if (updated.success) {
        setActiveBill(updated.bill);
        refreshOpenBills();
        return updated.bill;
      }
      return null;
    } catch (e: any) {
      console.error('Failed to save open bill', e);
      throw e;
    }
  };

  const completePayment = async (payments: any[], notes = ''): Promise<Bill | null> => {
    try {
      const saved = await saveAsOpenBill();
      if (!saved) return null;

      const res = await fetch(`/api/bills/${saved.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payments: payments.map(p => ({
            method: p.payment_method || p.paymentMethod || p.method || 'CASH',
            amount: p.amount,
            receivedAmount: p.amountTendered || p.receivedAmount || p.received_amount || p.amount,
            reference: p.reference_number || p.upiRef || p.reference || null
          })),
          notes,
          orderNumber: orderNumber ? formatDisplayOrderNumber(orderNumber.trim()) : undefined,
          customerId: customer?.id || null,
          manualDiscount: finalDiscountTotal,
          discountTotal: finalDiscountTotal
        })
      });
      const data = await res.json();

      if (data.success) {
        setCompletedBill(data.bill);
        clearCart();
        refreshOpenBills();
        setIsCheckoutOpen(false);
        setIsReceiptOpen(true);
        refreshOrderNumber();
        return data.bill;
      }
      throw new Error(data.error || 'Payment failed');
    } catch (e: any) {
      console.error('Payment failed', e);
      throw e;
    }
  };

  return (
    <CartContext.Provider value={{
      activeBill,
      items,
      customer,
      tableId,
      couponCode,
      manualDiscount,
      isCheckoutOpen,
      isReceiptOpen,
      completedBill,
      orderNumber,
      isCustomOrder,
      autoOrderEnabled,
      customOrderAllowed,
      nextAutoOrderNumber,
      setCustomer: handleSetCustomer,
      setTableId,
      setCouponCode,
      setManualDiscount,
      setIsCheckoutOpen,
      setIsReceiptOpen,
      setOrderNumber,
      setIsCustomOrder,
      refreshOrderNumber,
      addItem,
      removeItem,
      updateItemQty,
      addAdditionalCharge,
      clearCart,
      loadOpenBill,
      saveAsOpenBill,
      completePayment,
      subtotal: finalSubtotal,
      discountTotal: finalDiscountTotal,
      taxableAmount: finalTaxableAmount,
      cgstAmount: finalCgstAmount,
      sgstAmount: finalSgstAmount,
      grandTotal: finalGrandTotal,
      openBills,
      refreshOpenBills,
      additionalChargesTotal: finalAdditionalChargesTotal,
      activeBusinessDayId,
      fetchAllOpenBills,
      isGstEnabled,
      gstSettings,
      refreshSettings
    }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
};
