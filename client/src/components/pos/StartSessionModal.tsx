import React, { useState, useEffect } from 'react';
import { X, Play, User, Check, Gift, Gamepad2, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { Station, Service, ServiceAddon, Customer } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { useCart } from '../../context/CartContext';
import { formatDisplayOrderNumber } from '../../utils/orderNumber';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  station: Station | null;
  service: Service | null;
}

export const StartSessionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  station,
  service
}) => {
  const { startSession, refreshSessions } = useLiveTimers();
  const { activeBill, openBills, refreshOpenBills, loadOpenBill } = useCart();

  // Selected basket assignment: defaults to activeBill.id if selected
  const [selectedBasketId, setSelectedBasketId] = useState<number | null>(null);

  const [customerPhone, setCustomerPhone] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [useMembershipBenefit, setUseMembershipBenefit] = useState(false);
  const [selectedAddons, setSelectedAddons] = useState<Array<{ addonId: number; quantity: number }>>([]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Active open customer baskets
  const openBaskets = (openBills || []).filter((b: any) =>
    b && (b.status === 'UNPAID' || b.status === 'PARTIALLY_PAID')
  );

  useEffect(() => {
    if (isOpen) {
      setCustomerPhone('');
      setCustomer(null);
      setUseMembershipBenefit(false);
      setSelectedAddons([]);
      setNotes('');
      setErrorMsg('');

      // Pre-select currently active customer basket by default
      const defaultBasketId = activeBill ? activeBill.id : (openBaskets.length > 0 ? openBaskets[0].id : null);
      setSelectedBasketId(defaultBasketId);

      // Pre-load customer from basket if available
      const currentBasket = openBaskets.find((b: any) => b.id === defaultBasketId) || activeBill;
      if (currentBasket && currentBasket.customer_id) {
        fetch(`/api/customers/${currentBasket.customer_id}`)
          .then(r => r.json())
          .then(data => {
            if (data.success && data.customer) {
              setCustomer(data.customer);
              const matchBenefit = data.customer.complimentaryHours?.find(
                (b: any) => b.service_id === service?.id
              );
              if (matchBenefit && matchBenefit.hours_remaining > 0) {
                setUseMembershipBenefit(true);
              }
            }
          })
          .catch(e => console.error('Error loading basket customer', e));
      }
    }
  }, [isOpen, activeBill?.id, service?.id]);

  const handleBasketChange = (basketId: number | null) => {
    setSelectedBasketId(basketId);
    if (!basketId) {
      setCustomer(null);
      setUseMembershipBenefit(false);
      return;
    }
    const chosen = openBaskets.find((b: any) => b.id === basketId);
    if (chosen && chosen.customer_id) {
      fetch(`/api/customers/${chosen.customer_id}`)
        .then(r => r.json())
        .then(data => {
          if (data.success && data.customer) {
            setCustomer(data.customer);
            const matchBenefit = data.customer.complimentaryHours?.find(
              (b: any) => b.service_id === service?.id
            );
            if (matchBenefit && matchBenefit.hours_remaining > 0) {
              setUseMembershipBenefit(true);
            }
          }
        })
        .catch(e => console.error('Error loading basket customer', e));
    } else {
      setCustomer(null);
      setUseMembershipBenefit(false);
    }
  };

  const handlePhoneSearch = async () => {
    if (!customerPhone.trim()) return;
    setIsSearching(true);
    try {
      const res = await fetch(`/api/customers?query=${encodeURIComponent(customerPhone.trim())}`);
      const data = await res.json();
      if (data.success && data.customers.length > 0) {
        const fullRes = await fetch(`/api/customers/${data.customers[0].id}`);
        const fullData = await fullRes.json();
        if (fullData.success) {
          setCustomer(fullData.customer);
          const matchBenefit = fullData.customer.complimentaryHours?.find(
            (b: any) => b.service_id === service?.id
          );
          if (matchBenefit && matchBenefit.hours_remaining > 0) {
            setUseMembershipBenefit(true);
          }
        }
      } else {
        setCustomer(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleAddon = (addon: ServiceAddon) => {
    setSelectedAddons(prev => {
      const exists = prev.find(a => a.addonId === addon.id);
      if (exists) {
        return prev.filter(a => a.addonId !== addon.id);
      } else {
        return [...prev, { addonId: addon.id, quantity: addon.default_qty || 1 }];
      }
    });
  };

  const handleStart = async () => {
    if (!station || !service) return;
    setLoading(true);
    setErrorMsg('');

    try {
      const targetBasket = openBaskets.find((b: any) => b.id === selectedBasketId);
      const effectiveCustomerId = customer?.id || targetBasket?.customer_id || null;

      const result = await startSession({
        stationId: station.id,
        serviceId: service.id,
        customerId: effectiveCustomerId,
        billId: selectedBasketId || null,
        useMembershipBenefit,
        addons: selectedAddons,
        notes
      });

      if (result.success) {
        await refreshSessions();
        await refreshOpenBills();
        if (selectedBasketId) {
          await loadOpenBill(selectedBasketId);
        }
        onClose();
      } else {
        setErrorMsg(result.error || 'Failed to start session.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Network error.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !station || !service) return null;

  const currentSelectedBasket = openBaskets.find((b: any) => b.id === selectedBasketId) || (activeBill?.id === selectedBasketId ? activeBill : null);
  const basketDisplayName = currentSelectedBasket
    ? (currentSelectedBasket.customer_name ? currentSelectedBasket.customer_name.trim() : formatDisplayOrderNumber(currentSelectedBasket.order_number, currentSelectedBasket.id))
    : null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 select-none animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#4A1420] via-[#84353F] to-[#5C1B28] text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-white">
              <Gamepad2 className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight text-white leading-tight">
                Start Session: {station.name}
              </h3>
              <span className="text-[11px] text-rose-200/80">
                {service.name} • ₹{service.base_price}/hr
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 overflow-y-auto custom-scroll">
          
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-bold">
              {errorMsg}
            </div>
          )}

          {/* Customer Basket Assignment Section */}
          <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-[#84353F]/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#84353F] flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5" /> Customer Basket Assignment
              </span>
              {currentSelectedBasket && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-[#84353F] text-white uppercase tracking-wider">
                  Target Basket
                </span>
              )}
            </div>

            {openBaskets.length > 0 ? (
              <div className="space-y-1.5">
                <select
                  value={selectedBasketId || ''}
                  onChange={(e) => handleBasketChange(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-bold text-[#2E070F] focus:outline-none focus:border-[#84353F]"
                >
                  {openBaskets.map((b: any) => {
                    const formattedOrder = formatDisplayOrderNumber(b.order_number, b.id);
                    const name = b.customer_name ? b.customer_name.trim() : formattedOrder;
                    const isCurrent = activeBill?.id === b.id;
                    return (
                      <option key={b.id} value={b.id}>
                        {name} (Order: {formattedOrder}){isCurrent ? ' — Currently Selected' : ''}
                      </option>
                    );
                  })}
                  <option value="">Standalone / Unassigned (Create basket later)</option>
                </select>

                {currentSelectedBasket && (
                  <div className="text-[11px] text-[#2E070F] font-semibold flex items-center justify-between pt-0.5">
                    <span>Assigned to: <strong className="font-black text-[#84353F]">{basketDisplayName}</strong></span>
                    <span className="font-mono text-gray-500 text-[10px]">Order No: {formatDisplayOrderNumber(currentSelectedBasket.order_number, currentSelectedBasket.id)}</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-gray-600">
                No active customer basket detected. Session will run standalone or you can create a customer basket in the right panel.
              </p>
            )}
          </div>

          {/* Customer Identification Search */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-gray-700 uppercase">
                Customer / Member Profile
              </label>
              <span className="text-[10px] text-gray-400 font-semibold">Optional</span>
            </div>
            <div className="flex space-x-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customer by name or phone..."
                  value={customerPhone}
                  onChange={e => setCustomerPhone(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handlePhoneSearch()}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F] focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={handlePhoneSearch}
                disabled={isSearching}
                className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl border border-gray-200 transition-colors cursor-pointer"
              >
                {isSearching ? 'Finding...' : 'Find'}
              </button>
            </div>

            {/* Matched Customer Card */}
            {customer && (
              <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-between text-xs mt-2">
                <div>
                  <div className="flex items-center space-x-2">
                    <User className="w-3.5 h-3.5 text-gray-500" />
                    <span className="font-extrabold text-gray-900">{customer.name}</span>
                    <span className="text-gray-500 font-mono text-[10px]">({customer.phone || 'No phone'})</span>
                  </div>
                  <div className="text-[10px] text-gray-500 mt-0.5">
                    Loyalty Balance: <strong className="text-gray-800 font-mono">{customer.loyalty_points_balance || customer.points_balance || 0} pts</strong>
                  </div>
                </div>

                {customer.membership_name && (
                  <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-amber-700" />
                    <span>{customer.membership_name}</span>
                  </span>
                )}
              </div>
            )}

            {/* Complimentary hours toggle if member */}
            {customer?.membership_name && (
              <label className="flex items-center space-x-2 p-2.5 rounded-xl border border-amber-200 bg-amber-50/70 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={useMembershipBenefit}
                  onChange={e => setUseMembershipBenefit(e.target.checked)}
                  className="rounded text-[#84353F] focus:ring-[#84353F]"
                />
                <Gift className="w-4 h-4 text-amber-700" />
                <span className="text-gray-800 font-bold">
                  Apply complimentary membership playtime benefit
                </span>
              </label>
            )}
          </div>

          {/* Add-ons Checklist */}
          {service.addons && service.addons.length > 0 && (
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-gray-700 uppercase block">
                Accessories &amp; Optional Add-ons
              </label>
              <div className="grid grid-cols-2 gap-2">
                {service.addons.map(addon => {
                  const isChecked = selectedAddons.some(a => a.addonId === addon.id);
                  return (
                    <div
                      key={addon.id}
                      onClick={() => toggleAddon(addon)}
                      className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition-colors ${
                        isChecked
                          ? 'bg-rose-50 border-[#84353F] text-[#84353F] font-bold'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                          isChecked ? 'bg-[#84353F] border-[#84353F] text-white' : 'border-gray-300'
                        }`}>
                          {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                        <span>{addon.name}</span>
                      </div>
                      <span className="text-[11px] font-black font-mono">
                        +₹{addon.price}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Session Notes */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-700 uppercase block">
              Session Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. 2 guests, tournament match, preferred title..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F] focus:bg-white"
            />
          </div>

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleStart}
            className="px-5 py-2.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-maroon transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{loading ? 'Starting...' : 'Start Session'}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
