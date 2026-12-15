import React, { useState, useEffect } from 'react';
import { Gamepad2, Plus, Minus, X, Check, Headphones, Shield, Disc, Sparkles } from 'lucide-react';
import { ServiceAddon } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onAddAccessory: (accessory: { id?: number; name: string; price: number; quantity: number }) => void;
  serviceId?: number;
  sessionInfo?: {
    stationName?: string;
    stationCode?: string;
    customerName?: string;
    billId?: number;
  };
}

export const AddAccessoryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onAddAccessory,
  serviceId,
  sessionInfo
}) => {
  const [dbAddons, setDbAddons] = useState<ServiceAddon[]>([]);
  const [quantities, setQuantities] = useState<Record<number | string, number>>({});
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');

  // Fallback defaults if none fetched
  const fallbackAccessories = [
    { id: 101, name: 'Extra DualSense PS5 Controller', price: 50, description: 'Per session extra gamepad rental', default_qty: 1, max_qty: 4 },
    { id: 102, name: 'Thrustmaster T300 Force Wheel', price: 100, description: 'Sim racing force feedback wheel upgrade', default_qty: 1, max_qty: 2 },
    { id: 103, name: 'PlayStation VR2 Headset', price: 150, description: 'Includes VR sense controllers and cinematic immersion', default_qty: 1, max_qty: 2 },
    { id: 104, name: 'Predator Pro Pool Cue Stick', price: 50, description: 'Tournament carbon-composite cue stick', default_qty: 1, max_qty: 4 },
    { id: 105, name: 'F1 Racing Sim Gloves (Pair)', price: 30, description: 'Pro driver grip & comfort gloves', default_qty: 1, max_qty: 2 },
    { id: 106, name: 'Extra Player Seat Pass', price: 60, description: 'Multiplayer guest seat pass', default_qty: 1, max_qty: 4 },
  ];

  useEffect(() => {
    if (!isOpen) return;
    const fetchAddons = async () => {
      try {
        const url = serviceId ? `/api/services/addons?serviceId=${serviceId}` : '/api/services/addons';
        const res = await fetch(url).then(r => r.json());
        if (res.success && Array.isArray(res.addons) && res.addons.length > 0) {
          setDbAddons(res.addons);
        } else {
          setDbAddons(fallbackAccessories as any);
        }
      } catch (e) {
        setDbAddons(fallbackAccessories as any);
      }
    };
    fetchAddons();
  }, [isOpen, serviceId]);

  if (!isOpen) return null;

  const displayList = dbAddons.length > 0 ? dbAddons : (fallbackAccessories as any);
  const filtered = displayList.filter((a: any) =>
    a.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
    (a.description && a.description.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  const getQty = (id: number | string) => quantities[id] || 1;

  const adjustQty = (id: number | string, delta: number, max: number = 10) => {
    const cur = getQty(id);
    const nxt = Math.max(1, Math.min(max, cur + delta));
    setQuantities(prev => ({ ...prev, [id]: nxt }));
  };

  const handleAdd = (acc: any) => {
    const qty = getQty(acc.id);
    onAddAccessory({
      id: acc.id,
      name: acc.name,
      price: Number(acc.price),
      quantity: qty
    });
    const total = Number(acc.price) * qty;
    setAddedNotice(`✓ Added ${qty}x "${acc.name}" (+₹${total.toFixed(2)}) to session bill`);
    setTimeout(() => setAddedNotice(null), 2500);
  };

  const getIcon = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes('wheel') || lower.includes('steering')) return Disc;
    if (lower.includes('vr') || lower.includes('headset')) return Headphones;
    if (lower.includes('cue') || lower.includes('pool') || lower.includes('glove')) return Shield;
    return Gamepad2;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn select-none">
      <div className="w-full max-w-lg bg-[#3B1218] border border-[#64212D] rounded-[28px] shadow-2xl overflow-hidden text-white flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 bg-[#300C13] border-b border-[#521A24] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#84353F] flex items-center justify-center">
              <Gamepad2 className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm tracking-tight text-white">Add Gaming Accessory / Gear</h3>
              <p className="text-[11px] text-rose-200/70">
                {sessionInfo?.stationName ? (
                  <span>
                    Station: <strong className="text-white">{sessionInfo.stationName}</strong> ({sessionInfo.stationCode}) · Customer: <strong className="text-white">{sessionInfo.customerName || 'Guest'}</strong>
                  </span>
                ) : (
                  'Extra controllers, wheels, VR gear, and accessories'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-rose-200/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice Banner */}
        {addedNotice && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-bold text-center flex items-center justify-center space-x-1.5 animate-fadeIn">
            <Check className="w-3.5 h-3.5" />
            <span>{addedNotice}</span>
          </div>
        )}

        {/* Search Bar */}
        <div className="px-5 pt-3 pb-1">
          <input
            type="text"
            placeholder="Search accessories (e.g. controller, wheel, cue)..."
            value={searchFilter}
            onChange={e => setSearchFilter(e.target.value)}
            className="w-full px-3 py-1.5 bg-[#2B090F] border border-[#5A1C27] rounded-xl text-xs text-white placeholder-rose-200/40 focus:outline-none focus:border-[#84353F]"
          />
        </div>

        {/* List */}
        <div className="p-5 space-y-2.5 overflow-y-auto custom-scroll">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-rose-200/50 text-xs">
              No matching accessories found.
            </div>
          ) : (
            filtered.map((acc: any) => {
              const Icon = getIcon(acc.name);
              const qty = getQty(acc.id);
              const maxQ = acc.max_qty || 10;
              const unitPrice = Number(acc.price) || 0;
              const lineTotal = unitPrice * qty;

              return (
                <div
                  key={acc.id}
                  className="p-3.5 rounded-2xl bg-[#44141D] hover:bg-[#521A24] border border-[#5A1C27] hover:border-[#84353F] transition-all flex items-center justify-between group"
                >
                  <div className="flex items-center space-x-3 min-w-0 pr-2">
                    <div className="w-9 h-9 rounded-xl bg-[#300C13] shrink-0 flex items-center justify-center text-rose-300 group-hover:text-white group-hover:bg-[#84353F] transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-extrabold text-xs text-white group-hover:text-rose-100 truncate">
                        {acc.name}
                      </h5>
                      <p className="text-[10px] text-rose-200/60 truncate">
                        {acc.description || `${acc.pricing_type || 'Per session'} add-on`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    {/* Quantity Selector */}
                    <div className="flex items-center space-x-1 bg-[#300C13] rounded-lg p-0.5 border border-[#521A24]">
                      <button
                        type="button"
                        onClick={() => adjustQty(acc.id, -1, maxQ)}
                        disabled={qty <= 1}
                        className="p-1 text-rose-200/70 hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono font-bold text-xs px-1.5 text-white min-w-[18px] text-center">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQty(acc.id, 1, maxQ)}
                        disabled={qty >= maxQ}
                        className="p-1 text-rose-200/70 hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Price and Add button */}
                    <div className="text-right min-w-[55px]">
                      <span className="font-mono font-extrabold text-xs text-white block">
                        ₹{lineTotal.toFixed(2)}
                      </span>
                      {qty > 1 && (
                        <span className="font-mono text-[9px] text-rose-200/50 block">
                          @₹{unitPrice}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAdd(acc)}
                      className="p-2 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white hover:brightness-110 transition-all cursor-pointer shadow-sm flex items-center justify-center"
                      title="Add to session bill"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-[#300C13] border-t border-[#521A24] flex items-center justify-between">
          <span className="text-[11px] text-rose-200/50">
            Accessories are saved to the customer's open bill
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
