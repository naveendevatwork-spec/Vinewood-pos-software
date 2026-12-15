import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Edit2,
  Archive,
  RotateCcw,
  Check,
  X,
  Search,
  Filter,
  Gamepad2,
  DollarSign,
  Tag,
  AlertTriangle
} from 'lucide-react';
import { Service } from '../../types';

interface AccessoryItem {
  id: number;
  service_id: number | null;
  name: string;
  description: string | null;
  price: number;
  tax_rate: number;
  pricing_type: string;
  default_qty: number;
  max_qty: number;
  is_active: number;
  is_archived: number;
  created_at: string;
  service_name?: string | null;
  service_short_name?: string | null;
}

interface Props {
  services: Service[];
  onRefresh?: () => void;
}

export const AccessoriesManagement: React.FC<Props> = ({ services, onRefresh }) => {
  const [accessories, setAccessories] = useState<AccessoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [filterService, setFilterService] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<AccessoryItem | null>(null);
  const [formName, setFormName] = useState<string>('');
  const [formDesc, setFormDesc] = useState<string>('');
  const [formPrice, setFormPrice] = useState<number>(50);
  const [formServiceId, setFormServiceId] = useState<string>('UNIVERSAL');
  const [formPricingType, setFormPricingType] = useState<string>('PER_SESSION');
  const [formDefaultQty, setFormDefaultQty] = useState<number>(1);
  const [formMaxQty, setFormMaxQty] = useState<number>(5);
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [formError, setFormError] = useState<string>('');

  const fetchAccessories = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/services/addons?includeArchived=true`);
      const data = await res.json();
      if (data.success) {
        setAccessories(data.addons || []);
      }
    } catch (e) {
      console.error('Failed to load accessories', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAccessories();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormName('');
    setFormDesc('');
    setFormPrice(50);
    setFormServiceId('UNIVERSAL');
    setFormPricingType('PER_SESSION');
    setFormDefaultQty(1);
    setFormMaxQty(5);
    setFormIsActive(true);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: AccessoryItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormDesc(item.description || '');
    setFormPrice(item.price);
    setFormServiceId(item.service_id ? String(item.service_id) : 'UNIVERSAL');
    setFormPricingType(item.pricing_type || 'PER_SESSION');
    setFormDefaultQty(item.default_qty || 1);
    setFormMaxQty(item.max_qty || 5);
    setFormIsActive(Boolean(item.is_active));
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      setFormError('Accessory name is required.');
      return;
    }
    if (isNaN(formPrice) || formPrice < 0) {
      setFormError('Price must be a non-negative number.');
      return;
    }

    try {
      const payload = {
        name: formName.trim(),
        description: formDesc.trim(),
        price: Number(formPrice),
        service_id: formServiceId === 'UNIVERSAL' ? null : Number(formServiceId),
        pricing_type: formPricingType,
        default_qty: Number(formDefaultQty) || 1,
        max_qty: Number(formMaxQty) || 5,
        is_active: formIsActive ? 1 : 0,
        tax_rate: 18.0
      };

      let res;
      if (editingItem) {
        res = await fetch(`/api/services/addons/${editingItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        res = await fetch(`/api/services/addons`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      const data = await res.json();
      if (!data.success) {
        setFormError(data.error || 'Failed to save accessory');
        return;
      }

      setIsModalOpen(false);
      showToast(editingItem ? '✓ Accessory updated successfully' : '✓ Accessory created successfully');
      fetchAccessories();
      if (onRefresh) onRefresh();
    } catch (e: any) {
      setFormError(e.message || 'Network error');
    }
  };

  const handleToggleActive = async (item: AccessoryItem) => {
    try {
      const newActive = item.is_active ? 0 : 1;
      const res = await fetch(`/api/services/addons/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: newActive })
      });
      const data = await res.json();
      if (data.success) {
        showToast(newActive ? `✓ "${item.name}" enabled` : `✓ "${item.name}" disabled`);
        fetchAccessories();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchive = async (item: AccessoryItem) => {
    try {
      const res = await fetch(`/api/services/addons/${item.id}/archive`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        showToast(`✓ "${item.name}" archived`);
        fetchAccessories();
        if (onRefresh) onRefresh();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleRestore = async (item: AccessoryItem) => {
    try {
      const res = await fetch(`/api/services/addons/${item.id}/restore`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        showToast(`✓ "${item.name}" restored`);
        fetchAccessories();
        if (onRefresh) onRefresh();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const filteredItems = accessories.filter(item => {
    if (!showArchived && item.is_archived) return false;
    if (showArchived && !item.is_archived) return false;

    if (filterService !== 'ALL') {
      if (filterService === 'UNIVERSAL' && item.service_id !== null) return false;
      if (filterService !== 'UNIVERSAL' && String(item.service_id) !== filterService) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.name.toLowerCase().includes(q);
      const matchDesc = (item.description || '').toLowerCase().includes(q);
      if (!matchName && !matchDesc) return false;
    }

    return true;
  });

  return (
    <div className="space-y-6 select-none text-[#2E070F]">
      {/* Toast Notice */}
      {toastMessage && (
        <div className="bg-[#84353F] text-white px-4 py-2.5 rounded-2xl text-xs font-bold shadow-md flex items-center justify-between animate-fadeIn border border-white/20">
          <div className="flex items-center space-x-2">
            <Check className="w-4 h-4 text-emerald-300" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-[#84353F]/10 border border-[#84353F]/20 flex items-center justify-center text-[#84353F]">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-black text-[#2E070F] tracking-tight">Accessories & Peripherals</h1>
            <p className="text-xs text-gray-500 font-medium">
              Manage custom gaming hardware, cue sticks, racing wheels, VR gear, and attachable venue accessories.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowArchived(!showArchived)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
              showArchived
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            {showArchived ? 'Viewing Archived' : 'Show Archived'}
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 text-white text-xs font-bold transition-all flex items-center space-x-1.5 shadow-maroon cursor-pointer border border-white/20"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Accessory</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-gray-200 shadow-xs">
        <div className="flex items-center space-x-2 flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 ml-1" />
          <input
            type="text"
            placeholder="Search accessories by name or description..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full text-xs font-medium text-gray-800 placeholder-gray-400 bg-transparent focus:outline-none"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-gray-400 hover:text-gray-600 p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2 border-l border-gray-200 pl-3">
          <span className="text-xs text-gray-500 font-semibold flex items-center gap-1">
            <Filter className="w-3 h-3" /> Service:
          </span>
          <select
            value={filterService}
            onChange={e => setFilterService(e.target.value)}
            className="text-xs font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none"
          >
            <option value="ALL">All Services</option>
            <option value="UNIVERSAL">Universal (All Stations)</option>
            {services.map(s => (
              <option key={s.id} value={String(s.id)}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Accessories Grid */}
      {isLoading ? (
        <div className="py-16 text-center text-xs text-gray-400">Loading accessories...</div>
      ) : filteredItems.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-gray-200 p-8 shadow-xs">
          <Layers className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-gray-700">No accessories found</p>
          <p className="text-xs text-gray-400 mt-1">
            {searchQuery || filterService !== 'ALL' || showArchived
              ? 'Try adjusting your filters or search query.'
              : 'Click "Add Accessory" to configure custom gear for your gaming stations.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map(item => {
            const isUniversal = !item.service_id;
            const serviceName = item.service_name || (services.find(s => s.id === item.service_id)?.name);

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl p-4 border transition-all shadow-xs flex flex-col justify-between ${
                  item.is_archived
                    ? 'border-rose-200 bg-rose-50/20 opacity-75'
                    : item.is_active
                    ? 'border-gray-200 hover:border-[#84353F]/40 hover:shadow-md'
                    : 'border-gray-200 opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider ${
                          isUniversal
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}>
                          {isUniversal ? 'Universal' : serviceName || 'Service Bound'}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-bold">
                          {item.pricing_type === 'PER_HOUR' ? '/ Hour' : item.pricing_type === 'PER_UNIT' ? '/ Unit' : '/ Session'}
                        </span>
                      </div>
                      <h3 className="font-black text-sm text-[#2E070F] mt-1.5 leading-snug">
                        {item.name}
                      </h3>
                    </div>

                    <div className="text-right">
                      <span className="text-base font-black font-mono text-[#84353F]">
                        ₹{Number(item.price).toFixed(2)}
                      </span>
                      <span className="text-[9px] text-gray-400 block font-medium">+18% GST</span>
                    </div>
                  </div>

                  {item.description && (
                    <p className="text-xs text-gray-500 mt-2 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500 font-medium">
                    <span>Default: <strong>{item.default_qty || 1}</strong> (Max {item.max_qty || 5})</span>
                    <span className={`font-bold ${item.is_active ? 'text-emerald-700' : 'text-gray-400'}`}>
                      {item.is_archived ? 'Archived' : item.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <div className="flex items-center space-x-1.5">
                    {!item.is_archived && (
                      <button
                        onClick={() => handleToggleActive(item)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          item.is_active
                            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {item.is_active ? 'Disable' : 'Enable'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center space-x-1.5">
                    {!item.is_archived ? (
                      <>
                        <button
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                          title="Edit Accessory"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleArchive(item)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Archive Accessory"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => handleRestore(item)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#84353F]/10 text-[#84353F] flex items-center justify-center font-bold">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#2E070F]">
                    {editingItem ? `Edit Accessory: ${editingItem.name}` : 'New Venue Accessory'}
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">Define accessory details, pricing basis, and service bounds</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-3.5 text-xs font-medium">
              <div>
                <label className="block text-gray-700 mb-1 font-bold">Accessory Name *</label>
                <input
                  type="text"
                  placeholder="e.g. PlayStation VR2 Headset, Pro Pool Cue"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-bold">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Includes haptic controllers and immersion setup"
                  value={formDesc}
                  onChange={e => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-bold">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="5"
                    value={formPrice}
                    onChange={e => setFormPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-mono font-bold focus:outline-none focus:border-[#84353F]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-bold">Pricing Basis</label>
                  <select
                    value={formPricingType}
                    onChange={e => setFormPricingType(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F]"
                  >
                    <option value="PER_SESSION">Per Session (Flat charge)</option>
                    <option value="PER_HOUR">Per Hour (Scales with duration)</option>
                    <option value="PER_UNIT">Per Unit (Standalone sale)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-bold">Service Bound</label>
                  <select
                    value={formServiceId}
                    onChange={e => setFormServiceId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:border-[#84353F]"
                  >
                    <option value="UNIVERSAL">Universal (All)</option>
                    {services.map(s => (
                      <option key={s.id} value={String(s.id)}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-bold">Default Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={formDefaultQty}
                    onChange={e => setFormDefaultQty(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-mono focus:outline-none focus:border-[#84353F]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-bold">Max Allowed Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={formMaxQty}
                    onChange={e => setFormMaxQty(parseInt(e.target.value) || 5)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 font-mono focus:outline-none focus:border-[#84353F]"
                  />
                </div>
              </div>

              <div className="p-3 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="font-bold text-gray-800 block">Active Status</span>
                  <span className="text-[11px] text-gray-500">Available for live timer attachment in POS</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={e => setFormIsActive(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#84353F]"></div>
                </label>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-xl font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-5 py-2 bg-[#84353F] hover:bg-[#9C414B] text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                {editingItem ? 'Save Changes' : 'Create Accessory'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
