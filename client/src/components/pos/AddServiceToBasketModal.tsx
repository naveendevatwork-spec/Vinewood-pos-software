import React, { useState, useEffect } from 'react';
import { X, Play, Gamepad2, Gift, Check, Clock } from 'lucide-react';
import { Station, Service, ServiceAddon } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';
import { useCart } from '../../context/CartContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  basket: any | null;
  stations: Station[];
  services: Service[];
  onServiceStarted?: () => void;
}

export const AddServiceToBasketModal: React.FC<Props> = ({
  isOpen,
  onClose,
  basket,
  stations,
  services,
  onServiceStarted
}) => {
  const { startSession } = useLiveTimers();
  const { refreshOpenBills } = useCart();

  const safeServices = Array.isArray(services) ? services.filter(s => s && s.is_active) : [];
  const safeStations = Array.isArray(stations) ? stations : [];

  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [useMembershipBenefit, setUseMembershipBenefit] = useState(false);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Default selection when opened
  useEffect(() => {
    if (isOpen) {
      if (safeServices.length > 0) {
        setSelectedServiceId(safeServices[0].id);
      }
      setSelectedStationId(null);
      setUseMembershipBenefit(false);
      setNotes('');
      setErrorMsg('');
    }
  }, [isOpen, services]);

  // When selected service changes, find available stations for that service
  const availableStationsForService = safeStations.filter(st =>
    st &&
    st.service_id === selectedServiceId &&
    st.status === 'AVAILABLE'
  );

  useEffect(() => {
    if (availableStationsForService.length > 0) {
      setSelectedStationId(availableStationsForService[0].id);
    } else {
      setSelectedStationId(null);
    }
  }, [selectedServiceId, stations]);

  if (!isOpen || !basket) return null;

  const currentService = safeServices.find(s => s.id === selectedServiceId);
  const customerName = basket.customer_name || 'Walk-in Guest';
  const orderRef = basket.order_number || `Basket #${basket.id}`;

  const handleStart = async () => {
    if (!selectedServiceId) {
      setErrorMsg('Please select an entertainment service.');
      return;
    }
    if (!selectedStationId) {
      setErrorMsg('No available physical station selected for this service.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const result = await startSession({
        stationId: selectedStationId,
        serviceId: selectedServiceId,
        customerId: basket.customer_id || null,
        billId: basket.id,
        useMembershipBenefit,
        notes: notes ? `${notes} (Basket ${orderRef})` : `Basket ${orderRef}`
      });

      if (result && result.success) {
        await refreshOpenBills();
        if (onServiceStarted) {
          onServiceStarted();
        }
        onClose();
      } else {
        setErrorMsg(result?.error || 'Failed to start service.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 select-none animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200">
        
        {/* Header */}
        <div className="px-6 py-4 bg-[#84353F] text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
              <Gamepad2 className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight">+ Add Service to Basket</h3>
              <p className="text-[11px] text-rose-200/80">
                {customerName} • <span className="font-mono font-bold text-white">{orderRef}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          
          {/* Step 1: Select Service */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1.5">
              1. Select Entertainment Service *
            </label>
            <div className="grid grid-cols-2 gap-2">
              {safeServices.map(svc => {
                const isSelected = selectedServiceId === svc.id;
                const availCount = safeStations.filter(st => st.service_id === svc.id && st.status === 'AVAILABLE').length;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setSelectedServiceId(svc.id)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-rose-50 border-[#84353F] text-[#84353F] shadow-xs'
                        : 'bg-white border-gray-200 hover:border-gray-300 text-gray-800'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="font-black text-xs">{svc.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#84353F]" />}
                    </div>
                    <div className="flex items-center justify-between w-full text-[10px] text-gray-500">
                      <span>Rate: ₹{svc.hourly_rate || svc.base_price}/hr</span>
                      <span className={`font-bold ${availCount > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {availCount} Available
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Assign Available Physical Station */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1.5">
              2. Assign Physical Station *
            </label>
            {availableStationsForService.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                ⚠️ All stations for {currentService?.name || 'this service'} are currently in use or unavailable.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {availableStationsForService.map(st => {
                  const isSelected = selectedStationId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStationId(st.id)}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#84353F] text-white border-[#84353F] font-black shadow-xs'
                          : 'bg-gray-50 border-gray-200 hover:border-gray-300 text-gray-800 font-bold'
                      }`}
                    >
                      <span className="text-xs block">{st.name}</span>
                      <span className={`text-[9px] font-mono block ${isSelected ? 'text-rose-200' : 'text-gray-400'}`}>
                        {st.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 3: Membership Benefit (if applicable) */}
          {basket.customer_id && (
            <div className="p-3 rounded-2xl bg-amber-50/60 border border-amber-200 flex items-center justify-between">
              <label className="flex items-center space-x-2 text-xs font-bold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useMembershipBenefit}
                  onChange={(e) => setUseMembershipBenefit(e.target.checked)}
                  className="rounded border-amber-400 text-[#84353F] focus:ring-0"
                />
                <span className="flex items-center gap-1">
                  <Gift className="w-3.5 h-3.5 text-amber-700" />
                  Redeem Complimentary Member Hours (if available)
                </span>
              </label>
            </div>
          )}

          {/* Step 4: Notes */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
              Session Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. 2 Players, Extra Controller, VIP Guest"
              className="w-full px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:bg-white focus:border-[#84353F] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-red-600 font-bold">{errorMsg}</p>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleStart}
              disabled={loading || !selectedStationId}
              className="px-5 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-maroon flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>{loading ? 'Starting Service...' : 'Start Service'}</span>
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
