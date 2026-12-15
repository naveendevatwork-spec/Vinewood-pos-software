import React, { useState } from 'react';
import {
  Gamepad2, Plus, Edit2, Archive, Check, Copy, Trash2, Eye, EyeOff, X,
  RotateCcw, Sparkles, Tag, Clock, ShieldCheck
} from 'lucide-react';
import { Service, Station, ServiceAddon } from '../../types';

interface Props {
  services?: Service[];
  onRefresh: () => void;
}

export const EntertainmentConfig: React.FC<Props> = ({ services = [], onRefresh }) => {
  const safeServices = Array.isArray(services) ? services : [];
  const [selectedService, setSelectedService] = useState<Service | null>(safeServices[0] || null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [activeSection, setActiveSection] = useState<'SERVICES' | 'ACCESSORIES'>('SERVICES');

  // Accessories State
  const [accessories, setAccessories] = useState<ServiceAddon[]>([]);
  const [showArchivedAccessories, setShowArchivedAccessories] = useState(false);
  const [isAddonModalOpen, setIsAddonModalOpen] = useState(false);
  const [editingAddon, setEditingAddon] = useState<ServiceAddon | null>(null);
  const [addonForm, setAddonForm] = useState({
    name: '',
    price: 50,
    service_id: '' as string | number,
    description: '',
    pricing_type: 'PER_SESSION' as 'ONE_TIME' | 'PER_SESSION' | 'PER_HOUR' | 'PER_30_MIN' | 'PER_QTY',
    default_qty: 1,
    max_qty: 4
  });
  const [addonError, setAddonError] = useState('');

  const fetchAccessories = async () => {
    try {
      const url = showArchivedAccessories ? '/api/services/addons?includeArchived=true' : '/api/services/addons';
      const res = await fetch(url).then(r => r.json());
      if (res.success) {
        setAccessories(res.addons || []);
      }
    } catch (e) {
      console.error('Failed to fetch accessories', e);
    }
  };

  React.useEffect(() => {
    fetchAccessories();
  }, [showArchivedAccessories]);

  const handleOpenAddAddon = () => {
    setEditingAddon(null);
    setAddonForm({
      name: '',
      price: 50,
      service_id: '',
      description: '',
      pricing_type: 'PER_SESSION',
      default_qty: 1,
      max_qty: 4
    });
    setAddonError('');
    setIsAddonModalOpen(true);
  };

  const handleOpenEditAddon = (ad: ServiceAddon) => {
    setEditingAddon(ad);
    setAddonForm({
      name: ad.name,
      price: ad.price,
      service_id: ad.service_id || '',
      description: ad.description || '',
      pricing_type: ad.pricing_type || 'PER_SESSION',
      default_qty: ad.default_qty || 1,
      max_qty: ad.max_qty || 4
    });
    setAddonError('');
    setIsAddonModalOpen(true);
  };

  const handleSaveAddon = async () => {
    if (!addonForm.name.trim()) {
      setAddonError('Accessory name is required.');
      return;
    }
    const numPrice = Number(addonForm.price);
    if (isNaN(numPrice) || numPrice < 0) {
      setAddonError('Please specify a valid price (₹ >= 0).');
      return;
    }

    try {
      const payload = {
        name: addonForm.name.trim(),
        price: numPrice,
        service_id: addonForm.service_id ? Number(addonForm.service_id) : null,
        description: addonForm.description.trim(),
        pricing_type: addonForm.pricing_type,
        default_qty: Number(addonForm.default_qty) || 1,
        max_qty: Number(addonForm.max_qty) || 4
      };

      if (editingAddon) {
        const res = await fetch(`/api/services/addons/${editingAddon.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (!res.success) {
          setAddonError(res.error || 'Failed to update accessory.');
          return;
        }
      } else {
        const res = await fetch('/api/services/addons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (!res.success) {
          setAddonError(res.error || 'Failed to create accessory.');
          return;
        }
      }

      setIsAddonModalOpen(false);
      fetchAccessories();
      onRefresh();
    } catch (e: any) {
      setAddonError(e.message || 'Error occurred while saving.');
    }
  };

  const handleArchiveAddon = async (id: number) => {
    if (!confirm('Archive this accessory? It will be hidden from new session selections, but historical invoices will remain intact.')) return;
    try {
      await fetch(`/api/services/addons/${id}/archive`, { method: 'POST' });
      fetchAccessories();
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRestoreAddon = async (id: number) => {
    try {
      await fetch(`/api/services/addons/${id}/restore`, { method: 'POST' });
      fetchAccessories();
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  // Form State
  const [serviceForm, setServiceForm] = useState<Partial<Service>>({
    name: '',
    short_name: '',
    category: 'GAMING',
    description: '',
    icon: 'Gamepad2',
    color: '#D9232E',
    billing_model: 'HOURLY',
    base_price: 150,
    base_duration_mins: 60,
    billing_increment_mins: 15,
    min_charge: 0,
    min_charge_enabled: 0,
    min_duration_mins: 15,
    max_duration_mins: 480,
    grace_period_mins: 3,
    rounding_method: 'ROUND_UP',
    overtime_rate: 0,
    gst_rate: 18.0,
    display_order: 0,
    membership_discount_eligible: 1,
    membership_freetime_eligible: 1,
    loyalty_points_eligible: 1,
    happy_hour_eligible: 1,
    special_pricing_eligible: 1,
    is_active: 1
  });

  const [initialStationsCount, setInitialStationsCount] = useState(2);
  const [stationPrefix, setStationPrefix] = useState('');

  const handleOpenAddModal = () => {
    setIsEditing(false);
    setServiceForm({
      name: '',
      short_name: '',
      category: 'GAMING',
      description: '',
      icon: 'Gamepad2',
      color: '#D9232E',
      billing_model: 'HOURLY',
      pricing_mode: 'PROPORTIONAL',
      base_price: 150,
      base_duration_mins: 60,
      additional_block_duration_mins: 60,
      additional_block_price: 150,
      billing_increment_mins: 15,
      min_charge: 0,
      min_charge_enabled: 0,
      min_duration_mins: 15,
      max_duration_mins: 480,
      grace_period_mins: 3,
      rounding_method: 'ROUND_UP',
      overtime_rate: 0,
      gst_rate: 18.0,
      display_order: services.length + 1,
      membership_discount_eligible: 1,
      membership_freetime_eligible: 1,
      loyalty_points_eligible: 1,
      happy_hour_eligible: 1,
      special_pricing_eligible: 1,
      is_active: 1
    });
    setInitialStationsCount(2);
    setStationPrefix('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (svc: Service) => {
    setIsEditing(true);
    setSelectedService(svc);
    const pMode = (svc as any).pricing_mode || (svc.billing_model === 'FIXED_SESSION' ? 'FIXED_BLOCK' : 'PROPORTIONAL');
    setServiceForm({
      ...svc,
      pricing_mode: pMode,
      additional_block_duration_mins: (svc as any).additional_block_duration_mins ?? svc.base_duration_mins,
      additional_block_price: (svc as any).additional_block_price ?? svc.base_price,
      rounding_method: svc.rounding_method || 'ROUND_UP',
      min_charge: svc.min_charge !== undefined ? svc.min_charge : 0,
      min_charge_enabled: svc.min_charge_enabled ? 1 : 0
    });
    setIsModalOpen(true);
  };

  const handleSaveService = async () => {
    if (!serviceForm.name?.trim() || !serviceForm.short_name?.trim()) {
      alert('Service name and short name are mandatory.');
      return;
    }

    if (serviceForm.min_charge_enabled) {
      const minAmt = Number(serviceForm.min_charge);
      if (isNaN(minAmt) || minAmt < 0) {
        alert('Please specify a valid Minimum Amount (₹ >= 0) when Minimum Charge is enabled.');
        return;
      }
    }

    try {
      if (isEditing && selectedService) {
        // Update
        const res = await fetch(`/api/services/${selectedService.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(serviceForm)
        }).then(r => r.json());

        if (res.success) {
          setIsModalOpen(false);
          onRefresh();
        } else {
          alert(res.error || 'Failed to update service');
        }
      } else {
        // Create new service with stations
        const generatedStations: any[] = [];
        const prefix = (stationPrefix || serviceForm.short_name?.slice(0, 3) || 'STN').toUpperCase().replace(/[^A-Z0-9]/g, '');
        for (let i = 1; i <= initialStationsCount; i++) {
          generatedStations.push({
            name: `${serviceForm.short_name} #${i}`,
            code: `${prefix}-${String(i).padStart(2, '0')}`
          });
        }

        const res = await fetch('/api/services', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...serviceForm,
            stations: generatedStations
          })
        }).then(r => r.json());

        if (res.success) {
          setIsModalOpen(false);
          onRefresh();
        } else {
          alert(res.error || 'Failed to create service');
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDuplicate = async (serviceId: number) => {
    try {
      const res = await fetch(`/api/services/${serviceId}/duplicate`, { method: 'POST' }).then(r => r.json());
      if (res.success) {
        onRefresh();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchive = async (serviceId: number) => {
    if (!confirm('Archive this service? It will be hidden from the active POS register, but historical invoices will remain untouched.')) return;
    try {
      await fetch(`/api/services/${serviceId}/archive`, { method: 'POST' });
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRestore = async (serviceId: number) => {
    try {
      await fetch(`/api/services/${serviceId}/restore`, { method: 'POST' });
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (serviceId: number) => {
    if (!confirm('Permanently delete this service? If any historical sessions or bills exist, it will be safely archived instead.')) return;
    try {
      const res = await fetch(`/api/services/${serviceId}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        onRefresh();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const displayedServices = showArchived
    ? services
    : services.filter(s => !s.is_archived);

  return (
    <div className="space-y-6 select-none">
      {/* Top Section Navigation */}
      <div className="flex items-center space-x-2 border-b border-gray-200 pb-3">
        <button
          onClick={() => setActiveSection('SERVICES')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSection === 'SERVICES'
              ? 'bg-[#84353F] text-white shadow-xs'
              : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          Entertainment Services &amp; Tariffs
        </button>
        <button
          onClick={() => setActiveSection('ACCESSORIES')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            activeSection === 'ACCESSORIES'
              ? 'bg-[#84353F] text-white shadow-xs'
              : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <span>Accessories &amp; Gaming Gear</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
            activeSection === 'ACCESSORIES' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
          }`}>
            {accessories.length}
          </span>
        </button>
      </div>

      {/* ================= SECTION 1: SERVICES ================= */}
      {activeSection === 'SERVICES' && (
        <>
          {/* Header */}
          <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Entertainment Services &amp; Tariff Cards</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Add unlimited gaming activities, define billing models, rates, increments, grace periods, and station links
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowArchived(!showArchived)}
                className="px-3 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {showArchived ? 'Hide Archived' : 'Show Archived'}
              </button>

              <button
                onClick={handleOpenAddModal}
                className="px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Service</span>
              </button>
            </div>
          </div>

          {/* Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {displayedServices.map(s => {
          const isArchived = s.is_archived;
          const stationsCount = s.stations?.length || 0;
          return (
            <div
              key={s.id}
              className={`bg-white border rounded-xl p-5 flex flex-col justify-between shadow-xs transition-all relative ${
                isArchived ? 'border-dashed border-gray-300 opacity-60 bg-gray-50/50' : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shadow-xs"
                      style={{ backgroundColor: s.color || '#D9232E' }}
                    >
                      <Gamepad2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-gray-900 leading-tight">{s.name}</h3>
                      <span className="text-xs text-gray-500 font-mono font-medium">{s.short_name} · {s.category}</span>
                    </div>
                  </div>

                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isArchived
                      ? 'bg-gray-200 text-gray-600'
                      : s.is_active
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {isArchived ? 'ARCHIVED' : s.is_active ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>

                {s.description && (
                  <p className="text-xs text-gray-600 mt-3 line-clamp-2">{s.description}</p>
                )}

                {/* Tariff Details */}
                <div className="mt-4 pt-3 border-t border-gray-100 space-y-2 text-xs">
                  <div className="flex justify-between items-center text-gray-700">
                    <span>Base Tariff Rate:</span>
                    <span className="font-bold font-mono text-gray-900 text-sm">
                      ₹{s.base_price} <span className="text-[10px] font-normal text-gray-500">/ {s.base_duration_mins}m</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-gray-700">
                    <span>Pricing Mode / Model:</span>
                    <span className="font-mono text-xs">
                      {s.pricing_mode === 'FIXED_BLOCK' ? (
                        <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Fixed Block ({s.billing_model})
                        </span>
                      ) : (
                        <span className="text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          Proportional ({s.billing_model})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-gray-700">
                    <span>Min Charge Floor:</span>
                    {s.min_charge_enabled ? (
                      <span className="font-mono text-[#84353F] font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200/60">
                        ₹{s.min_charge} (ON)
                      </span>
                    ) : (
                      <span className="font-mono text-gray-400 bg-gray-100 px-2 py-0.5 rounded text-[11px]">
                        Disabled (OFF)
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between items-center text-gray-700">
                    <span>Grace Period:</span>
                    <span className="font-mono text-gray-600">{s.grace_period_mins}m grace</span>
                  </div>
                  <div className="flex justify-between items-center text-gray-700">
                    <span>GST Tax Slab:</span>
                    <span className="font-mono text-[#D9232E] font-bold">{s.gst_rate}%</span>
                  </div>
                  <div className="flex justify-between items-center text-gray-700">
                    <span>Stations Assigned:</span>
                    <span className="font-bold font-mono text-blue-700">{stationsCount} Stations</span>
                  </div>
                </div>

                {/* Eligibility Badges */}
                <div className="mt-3 flex flex-wrap gap-1.5 pt-2 border-t border-gray-100">
                  {s.min_charge_enabled ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-rose-50 text-[#84353F] font-bold border border-rose-200">
                      Min Floor ₹{s.min_charge}
                    </span>
                  ) : null}
                  {s.membership_discount_eligible ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                      Member Discount
                    </span>
                  ) : null}
                  {s.membership_freetime_eligible ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                      Free Hours
                    </span>
                  ) : null}
                  {s.loyalty_points_eligible ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                      Loyalty Points
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                <button
                  onClick={() => handleOpenEditModal(s)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 font-semibold shadow-xs flex items-center space-x-1 transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => handleDuplicate(s.id)}
                    className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                    title="Duplicate Service & Stations"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  {isArchived ? (
                    <button
                      onClick={() => handleRestore(s.id)}
                      className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                      title="Restore Service"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => handleArchive(s.id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-[#D9232E] hover:bg-red-50 transition-colors cursor-pointer"
                      title="Archive Service"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    onClick={() => handleDelete(s.id)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* CREATE / EDIT SERVICE MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  {isEditing ? `Edit Service: ${selectedService?.name}` : 'Add New Entertainment Service'}
                </h3>
                <p className="text-xs text-gray-500">
                  Configure tariffs, billing increments, and station links without modifying code
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Basic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-gray-700 mb-1 font-semibold">Service Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Virtual Reality Simulator"
                    value={serviceForm.name || ''}
                    onChange={e => setServiceForm({ ...serviceForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Short Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. VR Arena"
                    value={serviceForm.short_name || ''}
                    onChange={e => setServiceForm({ ...serviceForm, short_name: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Category</label>
                  <select
                    value={serviceForm.category || 'GAMING'}
                    onChange={e => setServiceForm({ ...serviceForm, category: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  >
                    <option value="GAMING">Gaming Lounges &amp; Consoles</option>
                    <option value="BILLIARDS">Billiards &amp; Cue Sports</option>
                    <option value="SIMULATOR">Racing &amp; Flight Simulators</option>
                    <option value="RC_TRACK">RC Racing &amp; Off-road Tracks</option>
                    <option value="VR">Virtual Reality</option>
                    <option value="OTHER">Other Custom Entertainment</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Brand Color</label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="color"
                      value={serviceForm.color || '#D9232E'}
                      onChange={e => setServiceForm({ ...serviceForm, color: e.target.value })}
                      className="w-10 h-8 rounded border border-gray-200 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={serviceForm.color || '#D9232E'}
                      onChange={e => setServiceForm({ ...serviceForm, color: e.target.value })}
                      className="w-full px-2 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Display Order</label>
                  <input
                    type="number"
                    value={serviceForm.display_order || 0}
                    onChange={e => setServiceForm({ ...serviceForm, display_order: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Description</label>
                <input
                  type="text"
                  placeholder="Activity description for counter staff"
                  value={serviceForm.description || ''}
                  onChange={e => setServiceForm({ ...serviceForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              {/* Tariff & Pricing Configuration */}
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                <h4 className="font-bold text-gray-900 flex items-center space-x-1.5">
                  <Tag className="w-4 h-4 text-[#D9232E]" />
                  <span>Tariff Model &amp; Rate Card</span>
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-gray-700 mb-1 font-bold">Pricing Mode</label>
                    <select
                      value={serviceForm.pricing_mode || 'PROPORTIONAL'}
                      onChange={e => setServiceForm({ ...serviceForm, pricing_mode: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-bold focus:border-[#621F29]"
                    >
                      <option value="PROPORTIONAL">Proportional (Per-second rate)</option>
                      <option value="FIXED_BLOCK">Fixed Block (e.g. ₹50 / 10m block)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-gray-700 mb-1 font-semibold">
                      {serviceForm.pricing_mode === 'FIXED_BLOCK' ? 'First Block Price (₹) *' : 'Base Price (₹) *'}
                    </label>
                    <input
                      type="number"
                      value={serviceForm.base_price || 0}
                      onChange={e => setServiceForm({ ...serviceForm, base_price: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono font-bold focus:border-[#621F29]"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 mb-1 font-semibold">
                      {serviceForm.pricing_mode === 'FIXED_BLOCK' ? 'First Block Duration (Mins)' : 'Base Duration (Mins)'}
                    </label>
                    <input
                      type="number"
                      value={serviceForm.base_duration_mins || 60}
                      onChange={e => setServiceForm({ ...serviceForm, base_duration_mins: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono focus:border-[#621F29]"
                    />
                  </div>

                  {serviceForm.pricing_mode === 'FIXED_BLOCK' ? (
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Add'l Block Duration (Mins)</label>
                      <input
                        type="number"
                        placeholder={String(serviceForm.base_duration_mins || 10)}
                        value={serviceForm.additional_block_duration_mins !== undefined && serviceForm.additional_block_duration_mins !== null ? serviceForm.additional_block_duration_mins : (serviceForm.base_duration_mins || 10)}
                        onChange={e => setServiceForm({ ...serviceForm, additional_block_duration_mins: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono focus:border-[#621F29]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Billing Step (Mins)</label>
                      <input
                        type="number"
                        value={serviceForm.billing_increment_mins || 15}
                        onChange={e => setServiceForm({ ...serviceForm, billing_increment_mins: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono focus:border-[#621F29]"
                      />
                    </div>
                  )}
                </div>

                {serviceForm.pricing_mode === 'FIXED_BLOCK' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Add'l Block Price (₹)</label>
                      <input
                        type="number"
                        placeholder={String(serviceForm.base_price || 50)}
                        value={serviceForm.additional_block_price !== undefined && serviceForm.additional_block_price !== null ? serviceForm.additional_block_price : (serviceForm.base_price || 50)}
                        onChange={e => setServiceForm({ ...serviceForm, additional_block_price: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono font-bold focus:border-[#621F29]"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Grace Period (Mins)</label>
                      <input
                        type="number"
                        value={serviceForm.grace_period_mins || 0}
                        onChange={e => setServiceForm({ ...serviceForm, grace_period_mins: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono focus:border-[#621F29]"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Precision Rounding</label>
                      <select
                        value={serviceForm.rounding_method || 'ROUND_UP'}
                        onChange={e => setServiceForm({ ...serviceForm, rounding_method: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-medium focus:border-[#621F29]"
                      >
                        <option value="ROUND_UP">Round Up (Next ₹1.00)</option>
                        <option value="ROUND_DOWN">Round Down (Floor ₹1.00)</option>
                        <option value="ROUND_NEAREST">Nearest ₹1.00</option>
                        <option value="NEAREST_HALF">Nearest ₹0.50</option>
                        <option value="EXACT">Exact (Decimals)</option>
                      </select>
                    </div>
                  </div>
                )}

                {serviceForm.pricing_mode !== 'FIXED_BLOCK' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Grace Period (Mins)</label>
                      <input
                        type="number"
                        value={serviceForm.grace_period_mins || 3}
                        onChange={e => setServiceForm({ ...serviceForm, grace_period_mins: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-mono focus:border-[#621F29]"
                      />
                    </div>

                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Precision Rounding</label>
                      <select
                        value={serviceForm.rounding_method || 'ROUND_UP'}
                        onChange={e => setServiceForm({ ...serviceForm, rounding_method: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E3DFE0] rounded-xl text-gray-900 font-medium focus:border-[#621F29]"
                      >
                        <option value="ROUND_UP">Round Up (Next ₹1.00)</option>
                        <option value="ROUND_DOWN">Round Down (Floor ₹1.00)</option>
                        <option value="ROUND_NEAREST">Nearest ₹1.00</option>
                        <option value="NEAREST_HALF">Nearest ₹0.50</option>
                        <option value="EXACT">Exact (Decimals)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">GST Tax Rate (%)</label>
                      <input
                        type="number"
                        value={serviceForm.gst_rate || 18.0}
                        onChange={e => setServiceForm({ ...serviceForm, gst_rate: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono font-bold focus:outline-none focus:border-[#D9232E]"
                      />
                    </div>
                  </div>
                )}

                {/* Beginner-Friendly Price Calculation Preview */}
                <div className="p-3 bg-white rounded-xl border border-gray-200 text-xs space-y-1.5">
                  <div className="font-bold text-gray-800 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#84353F]" />
                      Calculation Preview:
                    </span>
                    <span className="text-[10px] bg-rose-50 text-[#84353F] px-2 py-0.5 rounded-full font-bold border border-rose-200">
                      {serviceForm.pricing_mode === 'FIXED_BLOCK' ? 'Fixed Block Model' : 'Proportional Model'}
                    </span>
                  </div>

                  {serviceForm.pricing_mode === 'FIXED_BLOCK' ? (
                    <div className="space-y-1 font-mono text-gray-700 pt-1">
                      {(() => {
                        const b1Mins = Number(serviceForm.base_duration_mins || 10);
                        const b1Price = Number(serviceForm.base_price || 50);
                        const addlMins = Number(serviceForm.additional_block_duration_mins || b1Mins);
                        const addlPrice = Number(serviceForm.additional_block_price !== undefined && serviceForm.additional_block_price !== null ? serviceForm.additional_block_price : b1Price);
                        const grace = Number(serviceForm.grace_period_mins || 0);
                        return (
                          <>
                            <div className="flex justify-between py-0.5 border-b border-gray-100">
                              <span>0 – {b1Mins} billable minutes:</span>
                              <span className="font-bold text-gray-900">₹{b1Price} (Flat first block)</span>
                            </div>
                            <div className="flex justify-between py-0.5 border-b border-gray-100">
                              <span>More than {b1Mins} – {b1Mins + addlMins} mins:</span>
                              <span className="font-bold text-gray-900">₹{b1Price + addlPrice} (+1 block)</span>
                            </div>
                            <div className="flex justify-between py-0.5">
                              <span>More than {b1Mins + addlMins} – {b1Mins + (2 * addlMins)} mins:</span>
                              <span className="font-bold text-gray-900">₹{b1Price + (2 * addlPrice)} (+2 blocks)</span>
                            </div>
                            <div className="text-[11px] font-sans text-gray-500 italic pt-1">
                              Next charge occurs at: {b1Mins + grace}m {grace > 0 ? `(after ${grace}m grace period)` : ''}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="space-y-1 font-mono text-gray-700 pt-1">
                      {(() => {
                        const bMins = Number(serviceForm.base_duration_mins || 60);
                        const bPrice = Number(serviceForm.base_price || 60);
                        const ratePerMin = bPrice / bMins;
                        return (
                          <>
                            <div className="flex justify-between py-0.5 border-b border-gray-100">
                              <span>Hourly rate: ₹{bPrice} / {bMins}m</span>
                              <span className="font-bold text-gray-900">₹{ratePerMin.toFixed(2)} / minute</span>
                            </div>
                            <div className="flex justify-between py-0.5 border-b border-gray-100">
                              <span>10 minutes usage:</span>
                              <span className="font-bold text-gray-900">₹{(ratePerMin * 10).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between py-0.5">
                              <span>30 minutes usage:</span>
                              <span className="font-bold text-gray-900">₹{(ratePerMin * 30).toFixed(2)}</span>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Dedicated Minimum Charge Floor Configuration */}
                <div className="p-3.5 bg-white rounded-xl border border-gray-200 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-gray-900 text-xs">Minimum Charge (Billing Floor)</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          serviceForm.min_charge_enabled
                            ? 'bg-[#84353F]/10 text-[#84353F] border border-[#84353F]/30'
                            : 'bg-gray-100 text-gray-500'
                        }`}>
                          {serviceForm.min_charge_enabled ? 'ENABLED' : 'DISABLED'}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Ensures this service has a minimum bill amount even for short sessions.
                      </p>
                    </div>

                    {/* OFF / ON Toggle Buttons */}
                    <div className="flex items-center bg-[#F0ECEC] p-1 rounded-xl border border-gray-300/70 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => setServiceForm({ ...serviceForm, min_charge_enabled: 0 })}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          !serviceForm.min_charge_enabled
                            ? 'bg-white text-gray-800 shadow-xs border border-gray-200'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        OFF
                      </button>
                      <button
                        type="button"
                        onClick={() => setServiceForm({ ...serviceForm, min_charge_enabled: 1 })}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          serviceForm.min_charge_enabled
                            ? 'bg-[#84353F] text-white shadow-xs'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        ON
                      </button>
                    </div>
                  </div>

                  {/* Minimum Amount Input */}
                  {serviceForm.min_charge_enabled ? (
                    <div className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center space-x-2">
                        <label className="text-xs font-bold text-gray-700 whitespace-nowrap">
                          Minimum Amount:
                        </label>
                        <div className="relative w-36">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-bold text-xs">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            placeholder="30"
                            value={serviceForm.min_charge !== undefined ? serviceForm.min_charge : ''}
                            onChange={e => setServiceForm({ ...serviceForm, min_charge: e.target.value === '' ? ('' as any) : Number(e.target.value) })}
                            className="w-full pl-7 pr-3 py-1.5 bg-[#FAF7F7] border border-[#84353F]/40 focus:border-[#84353F] rounded-lg text-xs font-mono font-bold text-gray-900 focus:outline-none"
                          />
                        </div>
                      </div>
                      <span className="text-[11px] text-[#84353F] font-medium">
                        Floor: MAX(Actual usage charge, ₹{Number(serviceForm.min_charge || 0)})
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-gray-400 italic">
                      Standard proportional calculation applies with no minimum billing threshold.
                    </div>
                  )}
                </div>
              </div>

              {/* Initial Stations Generation (Only for new services) */}
              {!isEditing && (
                <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                  <h4 className="font-bold text-gray-900">Generate Initial Stations / Resources</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Number of Stations to Create</label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={initialStationsCount}
                        onChange={e => setInitialStationsCount(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-700 mb-1 font-semibold">Station Code Prefix (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. VR (auto-generates VR-01, VR-02...)"
                        value={stationPrefix}
                        onChange={e => setStationPrefix(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono uppercase focus:outline-none focus:border-[#D9232E]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Eligibility Checkboxes */}
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <h4 className="font-bold text-gray-900 mb-2">Benefit &amp; Discount Eligibility</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center space-x-2 text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(serviceForm.membership_discount_eligible)}
                      onChange={e => setServiceForm({ ...serviceForm, membership_discount_eligible: e.target.checked ? 1 : 0 })}
                      className="rounded border-gray-300 text-[#D9232E] focus:ring-[#D9232E]"
                    />
                    <span>Eligible for Member Discount (% off)</span>
                  </label>

                  <label className="flex items-center space-x-2 text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(serviceForm.membership_freetime_eligible)}
                      onChange={e => setServiceForm({ ...serviceForm, membership_freetime_eligible: e.target.checked ? 1 : 0 })}
                      className="rounded border-gray-300 text-[#D9232E] focus:ring-[#D9232E]"
                    />
                    <span>Eligible for Membership Complimentary Hours</span>
                  </label>

                  <label className="flex items-center space-x-2 text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(serviceForm.loyalty_points_eligible)}
                      onChange={e => setServiceForm({ ...serviceForm, loyalty_points_eligible: e.target.checked ? 1 : 0 })}
                      className="rounded border-gray-300 text-[#D9232E] focus:ring-[#D9232E]"
                    />
                    <span>Award Loyalty Points on this Service</span>
                  </label>

                  <label className="flex items-center space-x-2 text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(serviceForm.happy_hour_eligible)}
                      onChange={e => setServiceForm({ ...serviceForm, happy_hour_eligible: e.target.checked ? 1 : 0 })}
                      className="rounded border-gray-300 text-[#D9232E] focus:ring-[#D9232E]"
                    />
                    <span>Apply Happy Hour Promotions</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveService}
                className="px-5 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {isEditing ? 'Save Changes' : 'Create Service'}
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}

      {/* ================= SECTION 2: ACCESSORIES & GEAR ================= */}
      {activeSection === 'ACCESSORIES' && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Custom Accessories &amp; Gaming Gear</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Define add-on hardware, controllers, steering wheels, cues, and gear with independent pricing.
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowArchivedAccessories(!showArchivedAccessories)}
                className="px-3 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {showArchivedAccessories ? 'Hide Archived' : 'Show Archived'}
              </button>

              <button
                onClick={handleOpenAddAddon}
                className="px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Accessory</span>
              </button>
            </div>
          </div>

          {/* Accessories Table */}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Accessory / Gear Name</th>
                    <th className="py-3 px-4">Applicable Service</th>
                    <th className="py-3 px-4">Pricing Model</th>
                    <th className="py-3 px-4">Price (₹)</th>
                    <th className="py-3 px-4">Qty Limits</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {accessories.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-gray-400">
                        No accessories configured. Click "Add Accessory" to create controllers, wheels, headsets, or cue sticks.
                      </td>
                    </tr>
                  ) : (
                    accessories.map(ad => {
                      const isArchived = Boolean(ad.is_archived);
                      const svc = safeServices.find(s => s.id === ad.service_id);
                      return (
                        <tr key={ad.id} className="hover:bg-gray-50/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-gray-900 block">{ad.name}</span>
                            {ad.description && (
                              <span className="text-[11px] text-gray-500">{ad.description}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {svc ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-[#84353F] border border-rose-200">
                                {svc.short_name}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-100 text-gray-600">
                                All Services (Venue-Wide)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-medium text-gray-700">
                            {ad.pricing_type}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-gray-900 text-sm">
                            ₹{Number(ad.price).toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-gray-600">
                            Default: {ad.default_qty || 1} · Max: {ad.max_qty || 4}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {isArchived ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500">
                                ARCHIVED
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                ACTIVE
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5">
                            <button
                              onClick={() => handleOpenEditAddon(ad)}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                              title="Edit Accessory"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            {isArchived ? (
                              <button
                                onClick={() => handleRestoreAddon(ad.id)}
                                className="p-1.5 rounded-lg text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                                title="Restore Accessory"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleArchiveAddon(ad.id)}
                                className="p-1.5 rounded-lg text-gray-500 hover:text-[#D9232E] hover:bg-red-50 transition-colors cursor-pointer"
                                title="Archive Accessory"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ACCESSORY MODAL */}
      {isAddonModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  {editingAddon ? `Edit Accessory: ${editingAddon.name}` : 'Add New Accessory / Gear'}
                </h3>
                <p className="text-xs text-gray-500">Configure accessory name, price, and linked service</p>
              </div>
              <button
                onClick={() => setIsAddonModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addonError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#D9232E] font-medium">
                {addonError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Accessory / Gear Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Extra DualSense PS5 Controller"
                  value={addonForm.name}
                  onChange={e => setAddonForm({ ...addonForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="50"
                    value={addonForm.price}
                    onChange={e => setAddonForm({ ...addonForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono font-bold focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Assigned Service</label>
                  <select
                    value={addonForm.service_id}
                    onChange={e => setAddonForm({ ...addonForm, service_id: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  >
                    <option value="">All Services (Venue-Wide)</option>
                    {safeServices.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.short_name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Description / Note</label>
                <input
                  type="text"
                  placeholder="e.g. Per session rental / Tournament grade"
                  value={addonForm.description}
                  onChange={e => setAddonForm({ ...addonForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Pricing Model</label>
                  <select
                    value={addonForm.pricing_type}
                    onChange={e => setAddonForm({ ...addonForm, pricing_type: e.target.value as any })}
                    className="w-full px-2 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 text-xs focus:outline-none focus:border-[#D9232E]"
                  >
                    <option value="PER_SESSION">Per Session</option>
                    <option value="ONE_TIME">One Time</option>
                    <option value="PER_HOUR">Per Hour</option>
                    <option value="PER_QTY">Per Unit Qty</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Default Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={addonForm.default_qty}
                    onChange={e => setAddonForm({ ...addonForm, default_qty: parseInt(e.target.value) || 1 })}
                    className="w-full px-2 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Max Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={addonForm.max_qty}
                    onChange={e => setAddonForm({ ...addonForm, max_qty: parseInt(e.target.value) || 4 })}
                    className="w-full px-2 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsAddonModalOpen(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAddon}
                className="px-5 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {editingAddon ? 'Save Changes' : 'Create Accessory'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
