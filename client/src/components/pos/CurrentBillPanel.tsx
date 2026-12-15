import React, { useState, useEffect } from 'react';
import {
  Receipt,
  User,
  UserPlus,
  Coffee,
  Gamepad2,
  Plus,
  Trash2,
  Sparkles,
  QrCode,
  CreditCard,
  Banknote,
  Split,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Award,
  X,
  Phone,
  Percent,
  RotateCcw,
  Minus,
  ShoppingBag,
  Pause,
  Play,
  Square,
  AlertTriangle,
  Clock,
  CheckCircle2,
  CircleDot,
  Car,
  Trophy,
  Headphones,
  Tag,
  Send,
  Hourglass,
  CookingPot,
  Bell
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { Customer, BillItem, CafeModifier } from '../../types';
import { AddCustomerModal } from './AddCustomerModal';
import { CompactCafePickerModal } from './CompactCafePickerModal';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';
import { CompactMerchandisePickerModal } from './CompactMerchandisePickerModal';
import { AddAccessoryModal } from './AddAccessoryModal';
import { AddCustomerBasketModal } from './AddCustomerBasketModal';
import { CheckoutModal } from './CheckoutModal';
import {
  KDSItem,
  getKDSItemId,
  sendItemToKDS,
  updateKDSItemStatus,
  formatDuration,
  getElapsedSeconds
} from '../../utils/kdsFirebase';
import { useKDS } from '../../context/KDSContext';
import { apiFetch } from '../../utils/api';

interface Props {
  onOpenReceiptModal?: (bill: any) => void;
  onOpenSplitCheckout?: () => void;
}

export const CurrentBillPanel: React.FC<Props> = ({
  onOpenReceiptModal,
  onOpenSplitCheckout
}) => {
  const {
    items,
    customer,
    setCustomer,
    addItem,
    removeItem,
    updateItemQty,
    clearCart,
    manualDiscount,
    setManualDiscount,
    subtotal,
    discountTotal,
    grandTotal,
    completePayment,
    orderNumber,
    isCustomOrder,
    setIsCustomOrder,
    setOrderNumber,
    customOrderAllowed,
    addAdditionalCharge,
    additionalChargesTotal,
    activeBill,
    openBills,
    loadOpenBill,
    refreshOpenBills
  } = useCart();

  const { sessions, stopSession, pauseSession, resumeSession, refreshSessions } = useLiveTimers();

  // Modals state
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isCafePickerOpen, setIsCafePickerOpen] = useState(false);
  const [targetBasketForCafe, setTargetBasketForCafe] = useState<any | null>(null);
  const [isMerchandisePickerOpen, setIsMerchandisePickerOpen] = useState(false);
  const [targetBasketForMerch, setTargetBasketForMerch] = useState<any | null>(null);
  const [isAccessoryModalOpen, setIsAccessoryModalOpen] = useState(false);
  const [targetBasketForAccessory, setTargetBasketForAccessory] = useState<any | null>(null);
  const [isAddBasketModalOpen, setIsAddBasketModalOpen] = useState(false);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [isFinalizingBasketId, setIsFinalizingBasketId] = useState<number | null>(null);

  // Unfinished activities dialog & guidance notification
  const [unfinishedActivitiesBasket, setUnfinishedActivitiesBasket] = useState<any | null>(null);
  const [isStoppingAll, setIsStoppingAll] = useState(false);
  const [basketGuidanceMessage, setBasketGuidanceMessage] = useState<string>('');

  // Expanded baskets in mini-menu
  const [expandedBasketIds, setExpandedBasketIds] = useState<Set<number>>(new Set());
  // Expanded cafe item detail keys
  const [expandedCafeItemKeys, setExpandedCafeItemKeys] = useState<Set<string>>(new Set());

  // Additional Charge state per basket
  const [activeChargeBasketId, setActiveChargeBasketId] = useState<number | null>(null);
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeReason, setChargeReason] = useState('');
  const [chargeError, setChargeError] = useState('');

  // Removal Confirmation Dialog State
  const [confirmRemoveItem, setConfirmRemoveItem] = useState<{
    basketId: number;
    item: any;
    isActivity?: boolean;
  } | null>(null);
  const [isRemovingItem, setIsRemovingItem] = useState<boolean>(false);

  // Per-basket discounts { [basketId]: { type: 'PERCENT' | 'FLAT', val: number } }
  const [basketDiscounts, setBasketDiscounts] = useState<Record<number, { type: 'PERCENT' | 'FLAT'; val: number }>>({});

  // Bill & Payment Controls
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('UPI');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [redeemPoints, setRedeemPoints] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showUpiModal, setShowUpiModal] = useState<boolean>(false);

  // Real-time KDS state map from single application-wide KDSProvider
  const { itemMap: kdsItemMap } = useKDS();
  const [currentKdsTime, setCurrentKdsTime] = useState<number>(Date.now());
  const [sendingKdsItemIds, setSendingKdsItemIds] = useState<Set<number>>(new Set());

  // Live timer tick every 1000ms
  useEffect(() => {
    const timer = setInterval(() => setCurrentKdsTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSendItemToKDS = async (basket: any, cItem: any) => {
    if (!cItem || !cItem.id) return;
    if (sendingKdsItemIds.has(cItem.id)) return;

    setSendingKdsItemIds(prev => new Set(prev).add(cItem.id));
    try {
      const mods = Array.isArray(cItem.modifiers)
        ? cItem.modifiers
        : (typeof cItem.modifiers_json === 'string' ? JSON.parse(cItem.modifiers_json || '[]') : []);

      const orderNumber = formatDisplayOrderNumber(basket.order_number || basket.invoice_number, basket.id);
      const customerName = basket.customer_name ? basket.customer_name.trim() : 'Walk-in';

      await sendItemToKDS({
        basketId: basket.id,
        orderNumber,
        customerName,
        tableOrStation: basket.table_id ? `Table #${basket.table_id}` : 'Counter / Register',
        itemId: cItem.id,
        itemName: cItem.name,
        quantity: Number(cItem.quantity) || 1,
        unitPrice: Number(cItem.unit_price) || 0,
        modifiers: mods,
        notes: cItem.notes || ''
      });

      // Refresh open bills to synchronize local SQLite state
      await refreshOpenBills();
    } catch (err: any) {
      console.error('Error sending to KDS:', err);
    } finally {
      setSendingKdsItemIds(prev => {
        const next = new Set(prev);
        next.delete(cItem.id);
        return next;
      });
    }
  };

  // Filter open customer baskets
  const openBaskets = (openBills || []).filter((b: any) =>
    b && (b.status === 'UNPAID' || b.status === 'PARTIALLY_PAID')
  );

  const toggleExpandBasket = (basketId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedBasketIds(prev => {
      const next = new Set(prev);
      if (next.has(basketId)) next.delete(basketId);
      else next.add(basketId);
      return next;
    });
  };

  // Update manual discount in context
  useEffect(() => {
    let calculated = 0;
    if (discountType === 'PERCENT') {
      calculated = Math.round((subtotal * (discountVal / 100)) * 100) / 100;
    } else {
      calculated = discountVal;
    }

    // Points discount
    if (redeemPoints && customer && (customer.loyalty_points_balance || customer.points_balance || 0) > 0) {
      const pts = customer.loyalty_points_balance || customer.points_balance || 0;
      const maxPts = Math.min(pts, Math.floor(subtotal * 0.5));
      calculated += maxPts;
    }

    setManualDiscount(calculated);
  }, [discountVal, discountType, redeemPoints, subtotal, customer]);

  // Safe values
  const safeSubtotal = Number(subtotal) || 0;
  const safeDiscountTotal = Number(discountTotal) || 0;
  const safeGrandTotal = Number(grandTotal) || 0;
  const safeItems = Array.isArray(items) ? items : [];

  // Cash change computation
  const cashGivenNum = parseFloat(cashTendered) || 0;
  const changeDue = Math.max(0, cashGivenNum - safeGrandTotal);

  // Check membership benefits
  const isMember = Boolean(customer && (customer.membership_name || customer.membership_tier));
  const memberDiscount = isMember ? Math.round(safeSubtotal * 0.10) : 0; // 10% member privilege

  const handleAddCafeItem = async (item: {
    productId: number;
    name: string;
    price: number;
    quantity: number;
    modifiers: CafeModifier[];
  }) => {
    if (targetBasketForCafe) {
      try {
        const res = await fetch(`/api/bills/${targetBasketForCafe.id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_type: 'CAFE',
            reference_id: item.productId,
            name: item.name,
            unit_price: item.price,
            quantity: item.quantity,
            modifiers: item.modifiers || [],
            tax_rate: 5.0
          })
        }).then(r => r.json());

        if (!res.success) {
          throw new Error(res.error || 'Failed to add item to customer basket.');
        }

        await refreshOpenBills();
        if (activeBill?.id === targetBasketForCafe.id) {
          await loadOpenBill(targetBasketForCafe.id);
        }
        const bName = targetBasketForCafe.customer_name ? targetBasketForCafe.customer_name.trim() : (targetBasketForCafe.order_number || `VW${targetBasketForCafe.id}`);
        setBasketGuidanceMessage(`Added ${item.name} (${item.quantity}x) to basket ${bName}!`);
        setTimeout(() => setBasketGuidanceMessage(''), 5000);
      } catch (err: any) {
        alert('Error adding cafe item: ' + err.message);
      }
      return;
    }

    addItem({
      item_type: 'CAFE',
      reference_id: item.productId,
      name: item.name,
      unit_price: item.price,
      quantity: item.quantity,
      modifiers: item.modifiers
    });
  };

  // Activity icon resolver based on activity / station name or service
  const getActivityIcon = (name: string = '', serviceName: string = '') => {
    const lower = `${name} ${serviceName}`.toLowerCase();
    if (lower.includes('billiard') || lower.includes('pool') || lower.includes('snooker') || lower.includes('bs #') || lower.includes('bs-') || lower.includes('bs0') || lower.includes('bs1')) {
      return CircleDot;
    }
    if (lower.includes('racing') || lower.includes('f1') || lower.includes('sim') || lower.includes('formula') || lower.includes('rc')) {
      return Car;
    }
    if (lower.includes('soccer') || lower.includes('football') || lower.includes('foosball') || lower.includes('st #') || lower.includes('st-')) {
      return Trophy;
    }
    if (lower.includes('vr') || lower.includes('headset')) {
      return Headphones;
    }
    return Gamepad2;
  };

  const handleAddAccessory = async (acc: { id?: number; name: string; price: number; quantity: number }) => {
    if (targetBasketForAccessory) {
      try {
        const res = await fetch(`/api/bills/${targetBasketForAccessory.id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_type: 'ADDON',
            reference_id: acc.id || null,
            name: acc.name,
            unit_price: acc.price,
            quantity: acc.quantity || 1,
            tax_rate: 18.0
          })
        }).then(r => r.json());

        if (!res.success) {
          throw new Error(res.error || 'Failed to add accessory to customer basket.');
        }

        await refreshOpenBills();
        if (activeBill?.id === targetBasketForAccessory.id) {
          await loadOpenBill(targetBasketForAccessory.id);
        }
        const bName = targetBasketForAccessory.customer_name ? targetBasketForAccessory.customer_name.trim() : (targetBasketForAccessory.order_number || `VW${targetBasketForAccessory.id}`);
        setBasketGuidanceMessage(`Added ${acc.name} (${acc.quantity || 1}x) to basket ${bName}!`);
        setTimeout(() => setBasketGuidanceMessage(''), 5000);
      } catch (err: any) {
        alert('Error adding accessory: ' + err.message);
      }
      return;
    }

    addItem({
      item_type: 'ADDON',
      reference_id: acc.id || Date.now(),
      name: acc.name,
      unit_price: acc.price,
      quantity: acc.quantity || 1
    });
  };

  const handleAddMerchandiseItem = async (item: {
    productId: number;
    name: string;
    price: number;
    quantity: number;
  }) => {
    if (targetBasketForMerch) {
      try {
        const res = await fetch(`/api/bills/${targetBasketForMerch.id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_type: 'MERCHANDISE',
            reference_id: item.productId,
            name: item.name,
            unit_price: item.price,
            quantity: item.quantity,
            tax_rate: 18.0
          })
        }).then(r => r.json());

        if (!res.success) {
          throw new Error(res.error || 'Failed to add merchandise to customer basket.');
        }

        await refreshOpenBills();
        if (activeBill?.id === targetBasketForMerch.id) {
          await loadOpenBill(targetBasketForMerch.id);
        }
        const bName = targetBasketForMerch.customer_name ? targetBasketForMerch.customer_name.trim() : (targetBasketForMerch.order_number || `VW${targetBasketForMerch.id}`);
        setBasketGuidanceMessage(`Added ${item.name} (${item.quantity}x) to basket ${bName}!`);
        setTimeout(() => setBasketGuidanceMessage(''), 5000);
      } catch (err: any) {
        alert('Error adding merchandise: ' + err.message);
      }
      return;
    }

    addItem({
      item_type: 'MERCHANDISE',
      reference_id: item.productId,
      name: item.name,
      unit_price: item.price,
      quantity: item.quantity
    });
  };

  const handleRemoveEmptyBasket = async (b: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const live = (sessions || []).filter(
      s => s && s.bill_id === b.id && (s.status === 'RUNNING' || s.status === 'PAUSED')
    );
    const completed = (b.items || []).filter((it: any) => it.item_type === 'ENTERTAINMENT');
    const otherItems = (b.items || []).filter((it: any) => it.item_type !== 'ENTERTAINMENT');
    if (live.length > 0 || completed.length > 0 || otherItems.length > 0) {
      alert('Cannot remove a customer basket that contains activities or items.');
      return;
    }

    if (!confirm(`Are you sure you want to remove empty basket ${b.order_number || ('VW' + b.id)}?`)) {
      return;
    }

    try {
      const res = await apiFetch(`/api/bills/${b.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Empty customer basket removed by staff' })
      }).then(r => r.json());

      if (!res.success) {
        throw new Error(res.error || 'Failed to remove basket.');
      }

      await refreshOpenBills();
      if (activeBill?.id === b.id) {
        clearCart();
      }
      setBasketGuidanceMessage(`Basket ${b.order_number || ('VW' + b.id)} removed.`);
      setTimeout(() => setBasketGuidanceMessage(''), 4000);
    } catch (err: any) {
      alert('Error removing basket: ' + err.message);
    }
  };

  // Remove Activity or Item Confirmation Handler
  const handleConfirmRemoveItem = async () => {
    if (!confirmRemoveItem) return;
    setIsRemovingItem(true);
    try {
      const res = await apiFetch(`/api/bills/${confirmRemoveItem.basketId}/items/${confirmRemoveItem.item.id}`, {
        method: 'DELETE'
      }).then(r => r.json());

      if (!res.success) {
        throw new Error(res.error || 'Failed to remove item from basket.');
      }

      // Synchronize KDS state if item was sent to kitchen
      if (confirmRemoveItem.item?.id) {
        const docId = getKDSItemId(confirmRemoveItem.basketId, confirmRemoveItem.item.id);
        const kdsItem = kdsItemMap[docId] || kdsItemMap[`item_${confirmRemoveItem.item.id}`];
        if (kdsItem && kdsItem.status !== 'CANCELLED') {
          updateKDSItemStatus(docId, 'CANCELLED', kdsItem).catch(() => {});
        }
      }

      await refreshOpenBills();
      if (activeBill?.id === confirmRemoveItem.basketId) {
        await loadOpenBill(confirmRemoveItem.basketId);
      }
      await refreshSessions();
      setBasketGuidanceMessage(`Removed "${confirmRemoveItem.item.name}" from basket.`);
      setTimeout(() => setBasketGuidanceMessage(''), 4000);
      setConfirmRemoveItem(null);
    } catch (err: any) {
      alert('Error removing item: ' + err.message);
    } finally {
      setIsRemovingItem(false);
    }
  };

  // Add Additional Charge to Specific Basket
  const handleAddBasketCharge = async (basketId: number) => {
    const amt = parseFloat(chargeAmount);
    if (isNaN(amt) || amt <= 0) {
      setChargeError('Please enter a valid amount greater than ₹0.');
      return;
    }
    if (!chargeReason.trim()) {
      setChargeError('Reason is mandatory.');
      return;
    }
    try {
      const res = await fetch(`/api/bills/${basketId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_type: 'ADDON',
          name: chargeReason.trim(),
          quantity: 1,
          unit_price: amt,
          total_amount: amt,
          is_additional_charge: 1,
          additional_charge_reason: chargeReason.trim()
        })
      }).then(r => r.json());

      if (!res.success) {
        throw new Error(res.error || 'Failed to add charge to basket.');
      }

      await refreshOpenBills();
      if (activeBill?.id === basketId) {
        await loadOpenBill(basketId);
      }
      setChargeAmount('');
      setChargeReason('');
      setChargeError('');
      setActiveChargeBasketId(null);
      setBasketGuidanceMessage(`Added charge of ₹${amt.toFixed(2)} to basket.`);
      setTimeout(() => setBasketGuidanceMessage(''), 4000);
    } catch (err: any) {
      alert('Error adding charge: ' + err.message);
    }
  };

  // Discount control per basket
  const handleBasketDiscountChange = async (basket: any, type: 'PERCENT' | 'FLAT', val: number) => {
    setBasketDiscounts(prev => ({ ...prev, [basket.id]: { type, val } }));

    const subtotal = Number(basket.subtotal || basket.items?.reduce((acc: number, it: any) => acc + (it.is_additional_charge ? 0 : Number(it.total_amount || (it.unit_price * it.quantity))), 0) || 0);
    let manualDiscount = 0;
    if (type === 'PERCENT') {
      manualDiscount = Math.round((subtotal * (val / 100)) * 100) / 100;
    } else {
      manualDiscount = Math.min(subtotal, val);
    }

    try {
      await fetch(`/api/bills/${basket.id}/recalculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manualDiscount })
      });
      await refreshOpenBills();
      if (activeBill?.id === basket.id) {
        await loadOpenBill(basket.id);
      }
    } catch (err) {
      console.error('Failed to update basket discount', err);
    }
  };

  const handleAddCharge = () => {
    const amt = parseFloat(chargeAmount);
    if (isNaN(amt) || amt <= 0) {
      setChargeError('Please enter a valid amount greater than ₹0.');
      return;
    }
    if (!chargeReason.trim()) {
      setChargeError('Reason is mandatory.');
      return;
    }
    addAdditionalCharge({ amount: amt, reason: chargeReason.trim() });
    setChargeAmount('');
    setChargeReason('');
    setChargeError('');
    setIsAddingCharge(false);
  };

  const handleCollectPayment = async () => {
    if (items.length === 0) {
      alert('Cannot process an empty bill. Add entertainment activities or cafe items first.');
      return;
    }

    if (paymentMode === 'SPLIT' && onOpenSplitCheckout) {
      onOpenSplitCheckout();
      return;
    }

    setIsSubmitting(true);
    try {
      const payments = [
        {
          payment_method: paymentMode,
          amount: grandTotal,
          reference_number: paymentMode === 'UPI' ? `UPI-${Date.now().toString().slice(-6)}` : null
        }
      ];

      const bill = await completePayment(payments, 'Settled directly via Customer Basket');
      if (bill) {
        if (onOpenReceiptModal) {
          onOpenReceiptModal(bill);
        }
        setCashTendered('');
        setDiscountVal(0);
        setRedeemPoints(false);
        await refreshOpenBills();
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to complete payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Activity controls
  const handlePauseActivity = async (sessionId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await pauseSession(sessionId, 'Staff paused');
      await refreshSessions();
    } catch (err: any) {
      alert('Failed to pause activity: ' + (err.message || 'Error'));
    }
  };

  const handleResumeActivity = async (sessionId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await resumeSession(sessionId);
      await refreshSessions();
    } catch (err: any) {
      alert('Failed to resume activity: ' + (err.message || 'Error'));
    }
  };

  const handleStopActivity = async (sessionId: number, billId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await stopSession(sessionId, { billId });
      await refreshSessions();
      await refreshOpenBills();
      if (activeBill?.id === billId) {
        await loadOpenBill(billId);
      }
    } catch (err: any) {
      alert('Failed to stop activity: ' + (err.message || 'Error'));
    }
  };

  // Add Another Activity Button Handler
  const handleAddActivityToBasket = async (b: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeBill?.id !== b.id) {
      await loadOpenBill(b.id);
    }
    const name = b.customer_name ? b.customer_name.trim() : (b.order_number || `VW${b.id}`);
    setBasketGuidanceMessage(`Basket ${name} selected! Click any available station in the grid to start a session.`);
    setTimeout(() => setBasketGuidanceMessage(''), 6000);
  };

  // Basket Checkout Click Handler - Step 1 Check for running activities
  const handleBasketCheckoutClick = async (b: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeBill?.id !== b.id) {
      await loadOpenBill(b.id);
    }

    const live = (sessions || []).filter(
      s => s && s.bill_id === b.id && (s.status === 'RUNNING' || s.status === 'PAUSED')
    );

    if (live.length > 0) {
      // Prompt modal with individual stop and stop all options
      setUnfinishedActivitiesBasket(b);
    } else {
      setIsCheckoutModalOpen(true);
    }
  };

  // Unfinished Activities Dialog Handlers
  const handleStopAllAndCheckout = async () => {
    if (!unfinishedActivitiesBasket) return;
    setIsStoppingAll(true);
    try {
      const live = (sessions || []).filter(
        s => s && s.bill_id === unfinishedActivitiesBasket.id && (s.status === 'RUNNING' || s.status === 'PAUSED')
      );
      for (const sess of live) {
        await stopSession(sess.id, { billId: unfinishedActivitiesBasket.id });
      }
      await refreshSessions();
      await refreshOpenBills();
      await loadOpenBill(unfinishedActivitiesBasket.id);
      setUnfinishedActivitiesBasket(null);
      setIsCheckoutModalOpen(true);
    } catch (err: any) {
      alert('Failed to stop all activities: ' + (err.message || 'Error'));
    } finally {
      setIsStoppingAll(false);
    }
  };

  const handleStopSingleFromDialog = async (sessionId: number) => {
    if (!unfinishedActivitiesBasket) return;
    try {
      await stopSession(sessionId, { billId: unfinishedActivitiesBasket.id });
      await refreshSessions();
      await refreshOpenBills();
      await loadOpenBill(unfinishedActivitiesBasket.id);

      const remainingLive = (sessions || []).filter(
        s => s && s.id !== sessionId && s.bill_id === unfinishedActivitiesBasket.id && (s.status === 'RUNNING' || s.status === 'PAUSED')
      );
      if (remainingLive.length === 0) {
        setUnfinishedActivitiesBasket(null);
        setIsCheckoutModalOpen(true);
      }
    } catch (err: any) {
      alert('Failed to stop activity: ' + (err.message || 'Error'));
    }
  };

  const formatDurationText = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) {
      return `${hrs}h ${mins}m ${secs}s`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="w-full xl:w-[480px] 2xl:w-[520px] shrink-0 h-full flex flex-col min-h-0 bg-[#FAF7F7] text-[#2E070F] rounded-[34px] p-4.5 md:p-5 shadow-2xl border border-white/60 relative select-none overflow-hidden">
      
      {/* Top Header: CUSTOMER BASKETS (X) and + Add Customer Basket button */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-200/80 shrink-0">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#84353F] text-white flex items-center justify-center shadow-xs shrink-0">
            <ShoppingBag className="w-3.5 h-3.5" />
          </div>
          <h3 className="font-black text-xs sm:text-sm tracking-tight text-[#2E070F] uppercase truncate">
            Customer Baskets ({openBaskets.length})
          </h3>
        </div>
        
        {/* Compact, well-spaced Add Customer Basket button */}
        <button
          type="button"
          onClick={() => setIsAddBasketModalOpen(true)}
          className="text-[11px] font-bold text-white bg-[#84353F] hover:bg-[#9C414B] px-2.5 py-1.5 rounded-xl flex items-center space-x-1 cursor-pointer transition-all shadow-xs shrink-0 active:scale-[0.98]"
        >
          <Plus className="w-3 h-3 text-white" />
          <span>Add Customer Basket</span>
        </button>
      </div>

      {/* Guidance Notification Toast */}
      {basketGuidanceMessage && (
        <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between animate-fadeIn shrink-0">
          <div className="flex items-center space-x-1.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{basketGuidanceMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBasketGuidanceMessage('')}
            className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Vertical list of Customer Baskets - independently scrollable */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 pt-3 custom-scroll">
        {openBaskets.length === 0 ? (
          <div className="py-12 px-4 rounded-2xl bg-white border border-gray-200/80 text-center space-y-2">
            <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto" />
            <p className="text-sm font-bold text-gray-700">No active customer baskets</p>
            <p className="text-xs text-gray-400 max-w-xs mx-auto">
              Click <span className="text-[#84353F] font-bold">+ Add Customer Basket</span> above when a customer arrives at the counter.
            </p>
          </div>
        ) : (
          openBaskets.map((b: any) => {
            const isSelected = activeBill?.id === b.id;
            const isExpanded = expandedBasketIds.has(b.id);

            // Active live running or paused sessions tied to this basket
            const liveActivities = (sessions || []).filter(
              s => s && s.bill_id === b.id && (s.status === 'RUNNING' || s.status === 'PAUSED')
            );

            // Completed entertainment activities on this basket's bill
            const completedActivities = (b.items || []).filter((it: any) => it.item_type === 'ENTERTAINMENT');

            // Cafe items on this basket's bill
            const cafeItems = (b.items || []).filter((it: any) => it.item_type === 'CAFE');

            // Merchandise / accessory items on this basket's bill
            const merchandiseItems = (b.items || []).filter((it: any) => it.item_type === 'MERCHANDISE' || (it.item_type === 'ADDON' && !it.is_additional_charge));

            // Additional charge items on this basket's bill
            const additionalCharges = (b.items || []).filter((it: any) => it.is_additional_charge || (it.item_type === 'ADDON' && it.is_additional_charge));

            const runningCount = liveActivities.filter(s => s.status === 'RUNNING').length;
            const pausedCount = liveActivities.filter(s => s.status === 'PAUSED').length;
            const completedCount = completedActivities.length;
            const totalActivitiesCount = liveActivities.length + completedCount;
            const isMemberBasket = Boolean(b.membership_name || b.membership_tier);

            // Financial breakdown calculations
            const liveEntTotal = liveActivities.reduce((acc, s) => acc + (Number(s.currentRunningAmount) || 0), 0);
            const completedEntTotal = completedActivities.reduce((acc, it) => acc + (Number(it.total_amount) || (Number(it.unit_price) * Number(it.quantity)) || 0), 0);
            const cafeTotal = cafeItems.reduce((acc, it) => acc + (Number(it.total_amount) || (Number(it.unit_price) * Number(it.quantity)) || 0), 0);
            const merchTotal = merchandiseItems.reduce((acc, it) => acc + (Number(it.total_amount) || (Number(it.unit_price) * Number(it.quantity)) || 0), 0);
            const addonsTotal = additionalCharges.reduce((acc, it) => acc + (Number(it.total_amount) || (Number(it.unit_price) * Number(it.quantity)) || 0), 0);

            const discountAmount = Number(b.discount_total) || 0;
            const billedTotal = Number(b.grand_total) || 0;
            const totalBasketCharge = Math.round(liveEntTotal + billedTotal);

            // Status determination
            let basketStatus = 'OPEN';
            if (runningCount > 0) {
              basketStatus = 'OPEN';
            } else if (pausedCount > 0) {
              basketStatus = 'PAUSED';
            } else if (completedCount > 0) {
              basketStatus = 'READY FOR BILLING';
            }

            // Customer identification logic:
            // If customer name available: Rahul Sharma, Order No: VW153
            // If customer name not available: VW153, Order No: VW153
            const hasName = Boolean(b.customer_name && b.customer_name.trim());
            const orderNo = formatDisplayOrderNumber(b.order_number, b.id);
            const primaryCustomerTitle = hasName ? b.customer_name.trim() : orderNo;

            const hasItemsOrActivities = totalActivitiesCount > 0 || (b.items && b.items.length > 0);

            return (
              <div
                key={b.id}
                onClick={() => loadOpenBill(b.id)}
                className={`rounded-2xl border transition-all cursor-pointer overflow-hidden ${
                  isSelected
                    ? 'bg-[#FAF3F4] border-2 border-[#84353F] shadow-sm ring-1 ring-[#84353F]/20'
                    : 'bg-[#FAF7F7] hover:bg-white border-gray-200 hover:border-[#84353F]/60'
                }`}
              >
                {/* Header (Always Visible) - Compact height */}
                <div className="px-3 py-2.5">
                  {/* Top Row: Name on Left, Running Total on Right */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-1.5 min-w-0">
                      <span className="font-extrabold text-xs text-[#2E070F] truncate">
                        {primaryCustomerTitle}
                      </span>
                      {isMemberBasket && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-0.5 shrink-0">
                          <Sparkles className="w-2.5 h-2.5 text-amber-700" />
                          <span>{b.membership_name || 'Member'}</span>
                        </span>
                      )}
                      {isSelected && (
                        <span className="px-1.5 py-0.2 rounded-md text-[9px] font-black uppercase tracking-wider bg-[#84353F] text-white shrink-0">
                          SELECTED
                        </span>
                      )}
                    </div>

                    <div className="font-mono font-black text-xs text-[#84353F] shrink-0">
                      ₹{totalBasketCharge}
                    </div>
                  </div>

                  {/* Second Row: Order Number and optional phone */}
                  <div className="flex items-center justify-between text-[11px] text-gray-500 font-mono mt-0.5">
                    <div>
                      Order No: <span className="font-bold text-[#84353F]">{orderNo}</span>
                      {b.customer_phone && b.customer_phone.trim() && (
                        <span className="ml-2 text-gray-400 font-sans">
                          • {b.customer_phone.trim()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Third Row: Activities Count & Cafe Items with minimalist icons | Status & Expand/Collapse Toggle */}
                  <div className="flex items-center justify-between mt-1 text-[11px]">
                    <div className="flex items-center space-x-1.5 font-mono text-gray-700 font-bold truncate">
                      <span className="inline-flex items-center gap-1 text-[#84353F]">
                        <Gamepad2 className="w-3.5 h-3.5" />
                        <span className="text-gray-800">{totalActivitiesCount}</span>
                        {runningCount > 0 && (
                          <span className="text-[9.5px] font-sans font-extrabold text-emerald-700 bg-emerald-100/90 px-1 py-0.2 rounded ml-0.5">
                            {runningCount} Live
                          </span>
                        )}
                      </span>
                      {cafeItems.length > 0 && (
                        <>
                          <span className="text-gray-400">•</span>
                          <span className="inline-flex items-center gap-1 text-[#84353F]">
                            <Coffee className="w-3.5 h-3.5" />
                            <span className="text-gray-800">{cafeItems.length}</span>
                          </span>
                        </>
                      )}
                      <span className="text-gray-300">|</span>
                      <span className={`text-[10px] uppercase font-black ${
                        basketStatus === 'READY FOR BILLING'
                          ? 'text-blue-700'
                          : basketStatus === 'PAUSED'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}>
                        {basketStatus}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => toggleExpandBasket(b.id, e)}
                      title={isExpanded ? 'Collapse Basket' : 'Expand Basket'}
                      className="p-1 rounded-lg hover:bg-black/5 text-gray-500 hover:text-black transition-colors cursor-pointer flex items-center space-x-0.5 shrink-0 ml-1"
                    >
                      <span className="text-[10px] font-bold text-gray-600">
                        {isExpanded ? 'Hide' : 'Expand'}
                      </span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Basket Content */}
                {isExpanded && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="px-3.5 pb-3.5 pt-2.5 border-t border-gray-200/80 bg-white/80 space-y-3 text-xs animate-fadeIn"
                  >
                    
                    {/* 1. ENTERTAINMENT ACTIVITIES SECTION */}
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-gray-500 pb-1 border-b border-gray-100 mb-2">
                        <span className="flex items-center gap-1">
                          <Gamepad2 className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>Entertainment Activities ({totalActivitiesCount})</span>
                        </span>
                        <span>Charge</span>
                      </div>

                      {/* Live Running & Paused Sessions */}
                      {liveActivities.map((act: any) => {
                        const isPaused = act.status === 'PAUSED';
                        const durationSecs = act.liveElapsedSeconds || 0;
                        const durationText = formatDurationText(durationSecs);
                        const charge = Number(act.currentRunningAmount || 0).toFixed(2);
                        const startTimeFormatted = act.start_time
                          ? new Date(act.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : null;

                        return (
                          <div
                            key={`live-${act.id}`}
                            className={`p-2.5 rounded-xl border mb-2 transition-all text-xs space-y-2 ${
                              isPaused
                                ? 'bg-amber-50/70 border-amber-200'
                                : 'bg-rose-50/70 border-rose-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              {/* Standardized Circular Activity Icon Badge (Always Gamepad2) */}
                              <div className="w-8 h-8 rounded-full bg-[#84353F]/10 text-[#84353F] flex items-center justify-center shrink-0 mt-0.5">
                                <Gamepad2 className="w-4 h-4" />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center space-x-1.5 flex-nowrap">
                                  <span className="font-extrabold text-[#2E070F] truncate">
                                    {act.service_name || 'Entertainment'} – Station {act.station_name}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 inline-flex items-center gap-1 ${
                                      isPaused ? 'bg-amber-200/90 text-amber-900' : 'bg-emerald-200/90 text-emerald-900'
                                    }`}
                                  >
                                    {!isPaused && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />}
                                    <span>{isPaused ? 'PAUSED' : 'RUNNING'}</span>
                                  </span>
                                </div>

                                <div className="text-[10px] text-gray-500 font-mono mt-0.5 whitespace-nowrap overflow-hidden text-ellipsis">
                                  {startTimeFormatted && <span>Start: {startTimeFormatted} • </span>}
                                  <span className="font-bold text-gray-700">
                                    Timer: {durationText}
                                  </span>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="font-mono font-black text-xs text-[#84353F]">
                                  ₹{charge}
                                </span>
                              </div>
                            </div>

                            {/* Activity Inline Controls */}
                            <div className="flex items-center justify-end space-x-1.5 pt-1.5 border-t border-black/5">
                              {isPaused ? (
                                <button
                                  type="button"
                                  onClick={(e) => handleResumeActivity(act.id, e)}
                                  title="Resume this activity"
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center space-x-1 shadow-2xs transition-all cursor-pointer"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Resume</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => handlePauseActivity(act.id, e)}
                                  title="Pause this activity"
                                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold flex items-center space-x-1 shadow-2xs transition-all cursor-pointer"
                                >
                                  <Pause className="w-3 h-3 fill-current" />
                                  <span>Pause</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => handleStopActivity(act.id, b.id, e)}
                                title="Stop & complete this activity"
                                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold flex items-center space-x-1 shadow-2xs transition-all cursor-pointer"
                              >
                                <Square className="w-3 h-3 fill-current" />
                                <span>Stop / Complete</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* Completed Entertainment Activities with Trash Can */}
                      {completedActivities.map((act: any, idx: number) => {
                        const durationMins = act.session_duration_mins || 0;
                        const durationText =
                          durationMins >= 60
                            ? `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`
                            : `${durationMins} mins`;
                        const charge = Number(act.total_amount || act.unit_price || 0).toFixed(2);
                        const startTimeFormatted = act.session_start
                          ? new Date(act.session_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : null;
                        const endTimeFormatted = act.session_end
                          ? new Date(act.session_end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : null;

                        return (
                          <div
                            key={`comp-${idx}`}
                            className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs flex items-center justify-between gap-2.5 mb-2 group/act"
                          >
                            {/* Standardized Circular Activity Icon Badge (Always Gamepad2) */}
                            <div className="w-8 h-8 rounded-full bg-[#84353F]/10 text-[#84353F] flex items-center justify-center shrink-0">
                              <Gamepad2 className="w-4 h-4" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center space-x-1.5 flex-nowrap">
                                <span className="font-extrabold text-[#2E070F] truncate">{act.name}</span>
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-blue-100 text-blue-800 uppercase shrink-0">
                                  COMPLETED
                                </span>
                              </div>
                              <div className="text-[10px] text-gray-500 font-mono mt-0.5 whitespace-nowrap overflow-hidden text-ellipsis">
                                {startTimeFormatted ? `${startTimeFormatted} – ${endTimeFormatted || 'End'} • ` : ''}Duration: {durationText}
                              </div>
                            </div>

                            <div className="flex items-center space-x-2 shrink-0">
                              <span className="font-mono font-black text-xs text-[#84353F]">
                                ₹{charge}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmRemoveItem({ basketId: b.id, item: act, isActivity: true });
                                }}
                                className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Remove activity from basket"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {totalActivitiesCount === 0 && (
                        <p className="text-[10.5px] text-gray-400 italic py-1 text-center">
                          No entertainment activities yet.
                        </p>
                      )}
                    </div>

                    {/* 2. CAFE & FOOD ITEMS SECTION */}
                    {cafeItems.length > 0 && (() => {
                      const unsent = cafeItems.filter((it: any) => {
                        const docId = getKDSItemId(b.id, it.id);
                        const rec = kdsItemMap[docId] || (it.id ? kdsItemMap[`item_${it.id}`] : null);
                        const st = (rec?.status || it.kitchen_status || 'NEW').toUpperCase();
                        return st === 'NEW' || st === 'NOT_SENT';
                      });

                      return (
                        <div className="space-y-2 pt-2 border-t border-gray-100">
                          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-gray-500 pb-0.5 border-b border-gray-100">
                            <span className="flex items-center gap-1.5 flex-wrap">
                              <Coffee className="w-3.5 h-3.5 text-[#84353F]" />
                              <span>Cafe Items ({cafeItems.length})</span>
                              {unsent.length > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    for (const itemToSend of unsent) {
                                      handleSendItemToKDS(b, itemToSend);
                                    }
                                  }}
                                  className="ml-1.5 px-2 py-0.5 rounded-md bg-[#84353F] hover:bg-[#6c2630] text-white text-[9px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer shadow-2xs lowercase first-letter:uppercase"
                                  title="Send all unsent cafe items to Kitchen Display System"
                                >
                                  <Send className="w-2.5 h-2.5" />
                                  <span>Send all to KDS ({unsent.length})</span>
                                </button>
                              )}
                            </span>
                            <span>Charge</span>
                          </div>

                        {cafeItems.map((cItem: any, cIdx: number) => {
                          const itemAmount = Number(cItem.total_amount || (cItem.quantity * cItem.unit_price) || 0).toFixed(2);
                          const mods = Array.isArray(cItem.modifiers)
                            ? cItem.modifiers
                            : (typeof cItem.modifiers_json === 'string' ? JSON.parse(cItem.modifiers_json || '[]') : []);
                          const cafeKey = `cafe-${b.id}-${cItem.id || cIdx}`;
                          const hasDetails = mods.length > 0 || Boolean(cItem.notes);
                          const isExpanded = expandedCafeItemKeys.has(cafeKey);

                          const docId = getKDSItemId(b.id, cItem.id);
                          const kdsRecord = kdsItemMap[docId] || (cItem.id ? kdsItemMap[`item_${cItem.id}`] : null);
                          const rawStatus = (kdsRecord?.status || cItem.kitchen_status || 'NEW').toUpperCase();
                          const isWaiting = rawStatus === 'WAITING';
                          const isPreparing = rawStatus === 'PREPARING';
                          const isReady = rawStatus === 'READY';
                          const isServed = rawStatus === 'SERVED';
                          const isCancelled = rawStatus === 'CANCELLED';
                          const isNotSent = !isWaiting && !isPreparing && !isReady && !isServed && !isCancelled;
                          const isSending = sendingKdsItemIds.has(cItem.id);

                          return (
                            <div
                              key={`cafe-${cIdx}`}
                              className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/80 text-xs transition-all space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="w-8 h-8 rounded-full bg-amber-100/90 text-[#84353F] flex items-center justify-center shrink-0">
                                  <Coffee className="w-4 h-4" />
                                </div>

                                {/* 1. Item name & details */}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center space-x-1.5 flex-nowrap">
                                    <span className="font-extrabold text-[#2E070F] truncate">{cItem.name}</span>
                                  </div>
                                  <div className="flex items-center space-x-2 text-[10px] text-gray-500 font-mono mt-0.5">
                                    <span>Qty: {cItem.quantity} × ₹{Number(cItem.unit_price).toFixed(2)}</span>
                                    {hasDetails && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setExpandedCafeItemKeys(prev => {
                                            const next = new Set(prev);
                                            if (next.has(cafeKey)) next.delete(cafeKey);
                                            else next.add(cafeKey);
                                            return next;
                                          });
                                        }}
                                        className="text-[9.5px] font-bold text-[#84353F] hover:underline flex items-center gap-0.5 cursor-pointer ml-1"
                                      >
                                        <span>{isExpanded ? 'Details ▴' : 'Details ▾'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* 2. Send to KDS button or Status Indicator (Positioned to the LEFT of price and delete) */}
                                <div className="shrink-0 flex items-center">
                                  {isNotSent && (
                                    <button
                                      type="button"
                                      disabled={isSending}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleSendItemToKDS(b, cItem);
                                      }}
                                      className={`px-2.5 py-1.5 rounded-lg bg-[#84353F] hover:bg-[#6c2630] text-white flex items-center justify-center shadow-xs transition-transform active:scale-95 ${
                                        isSending ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                                      }`}
                                      title="Send to KDS (Kitchen Display System)"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {isWaiting && (
                                    <div
                                      className="flex flex-col items-center justify-center px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 leading-tight select-none shadow-2xs"
                                      title="Waiting in kitchen"
                                    >
                                      <div className="flex items-center gap-1">
                                        <Hourglass className="w-3 h-3 text-amber-600 animate-spin-slow" />
                                        <span className="text-[8.5px] font-black uppercase tracking-tight">WAITING</span>
                                      </div>
                                      <span className="text-[9.5px] font-mono font-bold text-amber-900 mt-0.5">
                                        {formatDuration(
                                          getElapsedSeconds(
                                            kdsRecord?.sentToKDSAt || (cItem.sent_to_kds_at ? new Date(cItem.sent_to_kds_at).getTime() : currentKdsTime),
                                            null
                                          )
                                        )}
                                      </span>
                                    </div>
                                  )}

                                  {isPreparing && (
                                    <div
                                      className="flex flex-col items-center justify-center px-2 py-0.5 rounded-lg bg-blue-50 border border-blue-300 text-blue-800 leading-tight select-none shadow-2xs"
                                      title="Chef preparing"
                                    >
                                      <div className="flex items-center gap-1">
                                        <CookingPot className="w-3 h-3 text-blue-600" />
                                        <span className="text-[8.5px] font-black uppercase tracking-tight">PREPARING</span>
                                      </div>
                                      <span className="text-[9.5px] font-mono font-bold text-blue-900 mt-0.5">
                                        {formatDuration(
                                          getElapsedSeconds(
                                            kdsRecord?.preparingStartedAt || (cItem.preparing_started_at ? new Date(cItem.preparing_started_at).getTime() : currentKdsTime),
                                            null
                                          )
                                        )}
                                      </span>
                                    </div>
                                  )}

                                  {isReady && (
                                    <div
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 leading-tight select-none shadow-2xs"
                                      title="Food is ready"
                                    >
                                      <Bell className="w-3.5 h-3.5 text-emerald-600" />
                                      <span className="text-[9px] font-black uppercase tracking-wider">READY</span>
                                    </div>
                                  )}

                                  {isServed && (
                                    <div
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100/90 border border-emerald-400 text-emerald-900 leading-tight select-none shadow-2xs"
                                      title="Food has been prepared and served to customer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                      <span className="text-[9px] font-black uppercase tracking-wider">Served ✓</span>
                                    </div>
                                  )}
                                </div>

                                {/* 3. Price & 4. Delete button */}
                                <div className="flex items-center space-x-2 shrink-0">
                                  <span className="font-mono font-black text-xs text-[#84353F]">
                                    ₹{itemAmount}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmRemoveItem({ basketId: b.id, item: cItem, isActivity: false });
                                    }}
                                    className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                    title="Remove item from basket"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Expandable Customization Details */}
                              {hasDetails && isExpanded && (
                                <div className="pt-2 border-t border-amber-200/60 text-[10.5px] text-gray-700 bg-amber-100/50 rounded-lg p-2 space-y-1 animate-fadeIn">
                                  {mods.length > 0 && (
                                    <div>
                                      <span className="font-bold text-amber-950">Customizations: </span>
                                      <span className="text-[#84353F] font-semibold">{mods.map((m: any) => m.name).join(', ')}</span>
                                    </div>
                                  )}
                                  {cItem.notes && (
                                    <div>
                                      <span className="font-bold text-amber-950">Notes: </span>
                                      <span className="italic">{cItem.notes}</span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                    })()}

                    {/* 3. MERCHANDISE / ACCESSORIES SECTION */}
                    {merchandiseItems.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-gray-100">
                        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-gray-500 pb-0.5 border-b border-gray-100">
                          <span className="flex items-center gap-1">
                            <ShoppingBag className="w-3.5 h-3.5 text-purple-700" />
                            <span>Merchandise &amp; Accessories ({merchandiseItems.length})</span>
                          </span>
                          <span>Charge</span>
                        </div>

                        {merchandiseItems.map((mItem: any, mIdx: number) => {
                          const mAmount = Number(mItem.total_amount || (mItem.quantity * mItem.unit_price) || 0).toFixed(2);
                          return (
                            <div
                              key={`merch-${mIdx}`}
                              className="p-2.5 rounded-xl bg-purple-50/50 border border-purple-200/80 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center space-x-1.5 flex-wrap">
                                  <span className="font-extrabold text-[#2E070F] truncate">{mItem.name}</span>
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-purple-200/80 text-purple-900 uppercase">
                                    MERCH
                                  </span>
                                </div>
                                <div className="text-[10px] text-gray-500 font-mono mt-0.5">
                                  Qty: {mItem.quantity} × ₹{Number(mItem.unit_price).toFixed(2)}
                                </div>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0">
                                <span className="font-mono font-black text-xs text-[#84353F]">
                                  ₹{mAmount}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmRemoveItem({ basketId: b.id, item: mItem, isActivity: false });
                                  }}
                                  className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                  title="Remove merchandise from basket"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 4. ADDITIONAL CHARGES SECTION */}
                    {additionalCharges.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-gray-100">
                        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-gray-500 pb-0.5 border-b border-gray-100">
                          <span className="flex items-center gap-1">
                            <Plus className="w-3.5 h-3.5 text-amber-700" />
                            <span>Additional Charges ({additionalCharges.length})</span>
                          </span>
                          <span>Charge</span>
                        </div>

                        {additionalCharges.map((chg: any, cIdx: number) => {
                          const chgAmount = Number(chg.total_amount || chg.unit_price || 0).toFixed(2);
                          return (
                            <div
                              key={`chg-${cIdx}`}
                              className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-300 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-extrabold text-[#2E070F] truncate">
                                  {chg.additional_charge_reason || chg.name}
                                </div>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0">
                                <span className="font-mono font-black text-xs text-amber-900">
                                  +₹{chgAmount}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmRemoveItem({ basketId: b.id, item: chg, isActivity: false });
                                  }}
                                  className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                  title="Remove charge from basket"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 5. BASKET ACTIONS: 4 Maroon-Themed Action Buttons */}
                    <div className="pt-2 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        {/* 1. Add Cafe Items */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTargetBasketForCafe(b);
                            setIsCafePickerOpen(true);
                          }}
                          className="py-2 px-2 rounded-xl bg-white hover:bg-rose-50/80 text-[#84353F] border border-[#84353F]/30 hover:border-[#84353F] text-xs font-bold shadow-2xs flex items-center justify-center space-x-1.5 cursor-pointer transition-all active:scale-[0.99]"
                          title="Add food or beverage items"
                        >
                          <Coffee className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>+ Add Cafe Items</span>
                        </button>

                        {/* 2. Add Accessory */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTargetBasketForAccessory(b);
                            setIsAccessoryModalOpen(true);
                          }}
                          className="py-2 px-2 rounded-xl bg-white hover:bg-rose-50/80 text-[#84353F] border border-[#84353F]/30 hover:border-[#84353F] text-xs font-bold shadow-2xs flex items-center justify-center space-x-1.5 cursor-pointer transition-all active:scale-[0.99]"
                          title="Add rental accessories or extra controllers"
                        >
                          <Gamepad2 className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>+ Add Accessory</span>
                        </button>

                        {/* 3. Add Products */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTargetBasketForMerch(b);
                            setIsMerchandisePickerOpen(true);
                          }}
                          className="py-2 px-2 rounded-xl bg-white hover:bg-rose-50/80 text-[#84353F] border border-[#84353F]/30 hover:border-[#84353F] text-xs font-bold shadow-2xs flex items-center justify-center space-x-1.5 cursor-pointer transition-all active:scale-[0.99]"
                          title="Add merchandise products & collectibles"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>+ Add Products</span>
                        </button>

                        {/* 4. Add Amount / Additional Charge */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveChargeBasketId(b.id);
                            setChargeAmount('');
                            setChargeReason('');
                            setChargeError('');
                          }}
                          className="py-2 px-2 rounded-xl bg-white hover:bg-rose-50/80 text-[#84353F] border border-dashed border-[#84353F]/40 hover:border-[#84353F] text-xs font-bold shadow-2xs flex items-center justify-center space-x-1.5 cursor-pointer transition-all active:scale-[0.99]"
                          title="Add custom charge or packaging fee"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>Add Amount / Charge</span>
                        </button>
                      </div>

                      {/* Additional Charge Inline Form */}
                      {activeChargeBasketId === b.id && (
                        <div className="p-3 rounded-xl bg-rose-50/60 border border-[#84353F]/30 space-y-2 animate-fadeIn">
                          <div className="flex items-center justify-between text-xs font-bold text-[#84353F]">
                            <span className="flex items-center gap-1">
                              <Plus className="w-3.5 h-3.5" /> Add Amount / Additional Charge
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveChargeBasketId(null);
                                setChargeAmount('');
                                setChargeReason('');
                                setChargeError('');
                              }}
                              className="text-gray-400 hover:text-gray-700 p-0.5 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              min="1"
                              placeholder="Amount (₹) *"
                              value={chargeAmount}
                              onChange={(e) => { setChargeAmount(e.target.value); setChargeError(''); }}
                              className="px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                            />
                            <input
                              type="text"
                              placeholder="Reason *"
                              value={chargeReason}
                              onChange={(e) => { setChargeReason(e.target.value); setChargeError(''); }}
                              className="px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                            />
                          </div>
                          {chargeError && <p className="text-[10px] text-red-600 font-bold">{chargeError}</p>}
                          <div className="flex justify-end space-x-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveChargeBasketId(null)}
                              className="px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-200/60 rounded-lg font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddBasketCharge(b.id)}
                              className="px-3.5 py-1 bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
                            >
                              Add Charge
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Single Discount Control */}
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-200">
                        <span className="font-bold text-gray-600 flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-[#84353F]" />
                          <span>Discount:</span>
                        </span>
                        <div className="flex items-center space-x-1.5">
                          <div className="flex items-center space-x-0.5 bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => {
                                const current = basketDiscounts[b.id] || { type: 'PERCENT', val: 0 };
                                handleBasketDiscountChange(b, 'PERCENT', current.val);
                              }}
                              className={`px-2 py-0.5 rounded cursor-pointer ${
                                (basketDiscounts[b.id]?.type || 'PERCENT') === 'PERCENT' ? 'bg-[#84353F] text-white' : 'text-gray-600'
                              }`}
                            >
                              %
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const current = basketDiscounts[b.id] || { type: 'PERCENT', val: 0 };
                                handleBasketDiscountChange(b, 'FLAT', current.val);
                              }}
                              className={`px-2 py-0.5 rounded cursor-pointer ${
                                (basketDiscounts[b.id]?.type) === 'FLAT' ? 'bg-[#84353F] text-white' : 'text-gray-600'
                              }`}
                            >
                              ₹
                            </button>
                          </div>
                          <input
                            type="number"
                            min="0"
                            placeholder="0"
                            value={basketDiscounts[b.id]?.val ?? (Number(b.discount_total) > 0 ? Number(b.discount_total) : '')}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              const currentType = basketDiscounts[b.id]?.type || 'PERCENT';
                              handleBasketDiscountChange(b, currentType, val);
                            }}
                            className="w-16 px-2 py-1 bg-white border border-gray-300 rounded-lg text-[#2E070F] font-mono text-xs font-bold text-right"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 6. CONSOLIDATED BILLING BREAKDOWN */}
                    <div className="pt-2.5 border-t border-gray-200 space-y-1 text-xs">
                      {cafeTotal > 0 && (
                        <div className="flex items-center justify-between text-gray-600 font-medium text-[11px]">
                          <span className="flex items-center gap-1">
                            <Coffee className="w-3 h-3 text-[#84353F]" /> Cafe Items:
                          </span>
                          <span className="font-mono font-bold text-gray-800">₹{cafeTotal.toFixed(2)}</span>
                        </div>
                      )}
                      {merchTotal > 0 && (
                        <div className="flex items-center justify-between text-gray-600 font-medium text-[11px]">
                          <span className="flex items-center gap-1">
                            <ShoppingBag className="w-3 h-3 text-purple-700" /> Merchandise:
                          </span>
                          <span className="font-mono font-bold text-gray-800">₹{merchTotal.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-gray-600 font-medium text-[11px]">
                        <span className="flex items-center gap-1">
                          <Gamepad2 className="w-3 h-3 text-blue-600" /> Completed Entertainment:
                        </span>
                        <span className="font-mono font-bold text-gray-800">₹{completedEntTotal.toFixed(2)}</span>
                      </div>
                      {liveEntTotal > 0 && (
                        <div className="flex items-center justify-between text-emerald-800 font-medium text-[11px]">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-emerald-600" /> Active Entertainment:
                          </span>
                          <span className="font-mono font-bold text-emerald-700">₹{liveEntTotal.toFixed(2)} (Running)</span>
                        </div>
                      )}
                      {addonsTotal > 0 && (
                        <div className="flex items-center justify-between text-amber-900 font-medium text-[11px]">
                          <span>Additional Charges:</span>
                          <span className="font-mono font-bold">+₹{addonsTotal.toFixed(2)}</span>
                        </div>
                      )}
                      {discountAmount > 0 && (
                        <div className="flex items-center justify-between text-[#84353F] font-medium text-[11px]">
                          <span>Discount Applied:</span>
                          <span className="font-mono font-bold">-₹{discountAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1 border-t border-gray-200 text-xs font-black text-[#2E070F]">
                        <span className="uppercase">Current Total:</span>
                        <span className="font-mono font-black text-sm text-[#84353F]">
                          ₹{totalBasketCharge}
                        </span>
                      </div>
                    </div>

                    {/* 7. BOTTOM ACTION BUTTON: CHECKOUT OR REMOVE BASKET */}
                    <div className="pt-2">
                      {hasItemsOrActivities ? (
                        <button
                          type="button"
                          onClick={(e) => handleBasketCheckoutClick(b, e)}
                          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#84353F] via-[#9C414B] to-[#782834] hover:brightness-110 active:scale-[0.99] text-white text-xs font-black shadow-sm flex items-center justify-center space-x-1.5 cursor-pointer transition-all"
                          title="Proceed to final bill and payment"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Checkout</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => handleRemoveEmptyBasket(b, e)}
                          className="w-full py-2 px-3 rounded-xl bg-gray-100 hover:bg-red-50 text-gray-600 hover:text-red-700 border border-gray-200 hover:border-red-300 text-xs font-black shadow-2xs flex items-center justify-center space-x-1.5 cursor-pointer transition-all"
                          title="Remove empty customer basket"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-red-600" />
                          <span>Remove Basket</span>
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

      {/* Activity / Item Removal Confirmation Dialog */}
      {confirmRemoveItem && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fadeIn select-none">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-gray-200 p-6 space-y-4">
            <div className="flex items-center space-x-3 text-red-700">
              <div className="w-10 h-10 rounded-2xl bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-700" />
              </div>
              <div>
                <h3 className="font-black text-sm text-[#2E070F]">
                  {confirmRemoveItem.isActivity ? 'Remove Activity from Basket?' : 'Remove Item from Basket?'}
                </h3>
                <p className="text-[11px] text-gray-500 font-medium">
                  This action will remove the item and recalculate the bill total.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 text-xs space-y-1 text-[#2E070F]">
              <p className="font-extrabold text-[12.5px] text-[#84353F]">
                {confirmRemoveItem.item.name}
              </p>
              <p className="font-mono text-gray-600">
                Amount: <span className="font-bold text-[#84353F]">₹{Number(confirmRemoveItem.item.total_amount || confirmRemoveItem.item.unit_price || 0).toFixed(2)}</span>
              </p>
              {confirmRemoveItem.isActivity && (
                <p className="text-[10.5px] text-emerald-800 font-semibold pt-1 border-t border-rose-200/60">
                  ✓ The entertainment session record will be safely preserved in history.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveItem(null)}
                disabled={isRemovingItem}
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveItem}
                disabled={isRemovingItem}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-xs transition-all cursor-pointer flex items-center space-x-1"
              >
                {isRemovingItem ? <span>Removing...</span> : <span>Confirm Remove</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popups & Modals */}
      <AddCustomerBasketModal
        isOpen={isAddBasketModalOpen}
        onClose={() => setIsAddBasketModalOpen(false)}
      />

      <AddCustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        onSelectCustomer={(cust) => setCustomer(cust)}
      />

      <CompactCafePickerModal
        isOpen={isCafePickerOpen}
        onClose={() => {
          setIsCafePickerOpen(false);
          setTargetBasketForCafe(null);
        }}
        onAddCafeItem={handleAddCafeItem}
      />

      <CompactMerchandisePickerModal
        isOpen={isMerchandisePickerOpen}
        onClose={() => {
          setIsMerchandisePickerOpen(false);
          setTargetBasketForMerch(null);
        }}
        onAddMerchandiseItem={handleAddMerchandiseItem}
      />

      <AddAccessoryModal
        isOpen={isAccessoryModalOpen}
        onClose={() => {
          setIsAccessoryModalOpen(false);
          setTargetBasketForAccessory(null);
        }}
        onAddAccessory={handleAddAccessory}
      />

      <CheckoutModal
        isOpen={isCheckoutModalOpen}
        onClose={() => setIsCheckoutModalOpen(false)}
        onPaymentSuccess={async (bill) => {
          setIsCheckoutModalOpen(false);
          if (onOpenReceiptModal) {
            onOpenReceiptModal(bill);
          }
          await refreshOpenBills();
        }}
      />

      {/* UPI Dynamic QR Preview Modal */}
      {showUpiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-sm bg-[#FAF7F7] border border-gray-200 rounded-3xl p-6 text-center text-[#2E070F] space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-sm text-[#2E070F]">Scan to Pay via UPI</h4>
              <button onClick={() => setShowUpiModal(false)} className="p-1 text-gray-500 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white p-4 rounded-2xl inline-block mx-auto shadow-md border border-gray-200">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(`upi://pay?pa=vinewood@okhdfcbank&pn=VINEWOOD CLUB&am=${grandTotal}&cu=INR`)}`}
                alt="UPI QR Code"
                className="w-44 h-44 mx-auto"
              />
            </div>

            <div>
              <span className="text-xs text-gray-500">Exact Amount:</span>
              <div className="text-2xl font-black font-mono text-[#84353F]">₹{grandTotal.toFixed(2)}</div>
              <p className="text-[10px] text-gray-400 mt-1">Scan using Google Pay, PhonePe, Paytm, or BHIM</p>
            </div>

            <button
              onClick={() => setShowUpiModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
            >
              Done Scanning
            </button>
          </div>
        </div>
      )}

      {/* Step 1 Check: Unfinished Activities Modal */}
      {unfinishedActivitiesBasket && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fadeIn select-none">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-amber-600 via-[#84353F] to-[#5C1B28] text-white flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-white">
                  <AlertTriangle className="w-5 h-5 text-amber-200" />
                </div>
                <div>
                  <h3 className="font-black text-sm tracking-tight text-white leading-tight">
                    Active Activities In Progress
                  </h3>
                  <p className="text-[11px] text-amber-100 font-medium">
                    {unfinishedActivitiesBasket.customer_name ? unfinishedActivitiesBasket.customer_name.trim() : formatDisplayOrderNumber(unfinishedActivitiesBasket.order_number, unfinishedActivitiesBasket.id)} • Order No: <span className="font-mono font-bold">{formatDisplayOrderNumber(unfinishedActivitiesBasket.order_number, unfinishedActivitiesBasket.id)}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUnfinishedActivitiesBasket(null)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 overflow-y-auto custom-scroll">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed space-y-1">
                <p className="font-extrabold text-[12.5px] text-amber-950">
                  ⚠️ Active sessions must be completed before generating the final bill.
                </p>
                <p className="text-amber-800 text-[11px]">
                  This customer basket still has active entertainment activities running. You can stop individual stations or stop all sessions at once to finalize their bill.
                </p>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-gray-600 block">
                  Currently Active Sessions
                </span>

                {(() => {
                  const activeLive = (sessions || []).filter(
                    s => s && s.bill_id === unfinishedActivitiesBasket.id && (s.status === 'RUNNING' || s.status === 'PAUSED')
                  );

                  if (activeLive.length === 0) {
                    return (
                      <div className="p-4 text-center text-xs text-gray-500 bg-gray-50 rounded-xl">
                        All activities have been stopped. You can now proceed to checkout.
                      </div>
                    );
                  }

                  return activeLive.map(s => {
                    const isPaused = s.status === 'PAUSED';
                    const durationText = formatDurationText(s.liveElapsedSeconds || 0);
                    const charge = Number(s.currentRunningAmount || 0).toFixed(2);

                    return (
                      <div
                        key={s.id}
                        className="p-3 rounded-2xl bg-[#FAF7F7] border border-gray-200 flex items-center justify-between gap-3 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center space-x-2">
                            <span className="font-black text-xs text-[#2E070F]">
                              {s.service_name || 'Entertainment'} – Station {s.station_name}
                            </span>
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                              isPaused ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {isPaused ? 'PAUSED' : 'RUNNING'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-gray-500 font-mono mt-0.5">
                            Elapsed: <span className="font-bold text-gray-700">{durationText}</span> • Current: <span className="font-bold text-[#84353F]">₹{charge}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleStopSingleFromDialog(s.id)}
                          className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-2xs transition-all flex items-center space-x-1 cursor-pointer shrink-0"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Stop Activity</span>
                        </button>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setUnfinishedActivitiesBasket(null)}
                disabled={isStoppingAll}
                className="px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel &amp; Keep Playing
              </button>

              <button
                type="button"
                onClick={handleStopAllAndCheckout}
                disabled={isStoppingAll}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-black shadow-maroon transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                <span>{isStoppingAll ? 'Stopping All Activities...' : 'Stop All & Proceed to Final Bill'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
