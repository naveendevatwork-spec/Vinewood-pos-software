import React, { useState, useEffect } from 'react';
import {
  Gamepad2, Plus, Edit2, Copy, Trash2, RotateCcw, AlertTriangle,
  CheckCircle2, X, Filter, MapPin, Wrench, Ban, Power
} from 'lucide-react';
import { Service, Station } from '../../types';

interface Props {
  services?: Service[];
  onRefresh: () => void;
}

export const StationsConfig: React.FC<Props> = ({ services = [], onRefresh }) => {
  const safeServices = Array.isArray(services) ? services : [];
  const [stations, setStations] = useState<Station[]>([]);
  const [selectedServiceFilter, setSelectedServiceFilter] = useState<number | 'ALL'>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStation, setEditingStation] = useState<Station | null>(null);
  const [stationName, setStationName] = useState('');
  const [stationCode, setStationCode] = useState('');
  const [stationServiceId, setStationServiceId] = useState<number>(safeServices[0]?.id || 1);
  const [stationLocation, setStationLocation] = useState('');
  const [stationDisplayOrder, setStationDisplayOrder] = useState(0);
  const [stationStatus, setStationStatus] = useState<'AVAILABLE' | 'MAINTENANCE' | 'DISABLED'>('AVAILABLE');
  const [stationAccessoriesEnabled, setStationAccessoriesEnabled] = useState(true);
  const [modalError, setModalError] = useState('');

  const fetchStations = async () => {
    try {
      const url = showArchived ? '/api/services/stations?includeArchived=true' : '/api/services/stations';
      const res = await fetch(url).then(r => r.json());
      if (res.success) {
        setStations(res.stations);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchStations();
  }, [showArchived]);

  const handleOpenAddModal = () => {
    setEditingStation(null);
    const defaultSvc = safeServices[0];
    setStationServiceId(defaultSvc ? defaultSvc.id : 1);
    const prefix = defaultSvc ? defaultSvc.short_name.slice(0, 3).toUpperCase() : 'STN';
    const nextNum = stations.filter(s => s.service_id === defaultSvc?.id).length + 1;
    setStationName(`${defaultSvc?.short_name || 'Station'} #${nextNum}`);
    setStationCode(`${prefix}-${String(nextNum).padStart(2, '0')}`);
    setStationLocation('');
    setStationDisplayOrder(nextNum);
    setStationStatus('AVAILABLE');
    setStationAccessoriesEnabled(true);
    setModalError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (st: Station) => {
    setEditingStation(st);
    setStationName(st.name);
    setStationCode(st.code);
    setStationServiceId(st.service_id);
    setStationLocation(st.location_area || '');
    setStationDisplayOrder(st.display_order || 0);
    setStationStatus(st.status === 'RUNNING' || st.status === 'PAUSED' ? 'AVAILABLE' : (st.status as any) || 'AVAILABLE');
    setStationAccessoriesEnabled(st.accessories_enabled !== undefined ? (Number(st.accessories_enabled) === 1 || st.accessories_enabled === true) : true);
    setModalError('');
    setIsModalOpen(true);
  };

  const handleSaveStation = async () => {
    if (!stationName.trim() || !stationCode.trim()) {
      setModalError('Station name and station code are required.');
      return;
    }

    try {
      if (editingStation) {
        // Update
        const res = await fetch(`/api/services/stations/${editingStation.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            service_id: stationServiceId,
            name: stationName.trim(),
            code: stationCode.trim().toUpperCase(),
            location_area: stationLocation.trim(),
            display_order: Number(stationDisplayOrder),
            status: stationStatus,
            accessories_enabled: stationAccessoriesEnabled ? 1 : 0
          })
        }).then(r => r.json());

        if (res.success) {
          setIsModalOpen(false);
          fetchStations();
          onRefresh();
        } else {
          setModalError(res.error || 'Failed to update station.');
        }
      } else {
        // Create
        const res = await fetch('/api/services/stations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            service_id: stationServiceId,
            name: stationName.trim(),
            code: stationCode.trim().toUpperCase(),
            location_area: stationLocation.trim(),
            display_order: Number(stationDisplayOrder),
            accessories_enabled: stationAccessoriesEnabled ? 1 : 0
          })
        }).then(r => r.json());

        if (res.success) {
          setIsModalOpen(false);
          fetchStations();
          onRefresh();
        } else {
          setModalError(res.error || 'Failed to add station.');
        }
      }
    } catch (e: any) {
      setModalError(e.message || 'Error occurred.');
    }
  };

  const handleDuplicate = async (stationId: number) => {
    try {
      const res = await fetch(`/api/services/stations/${stationId}/duplicate`, { method: 'POST' }).then(r => r.json());
      if (res.success) {
        fetchStations();
        onRefresh();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleStatus = async (stationId: number, currentStatus: string) => {
    let nextStatus = 'AVAILABLE';
    if (currentStatus === 'AVAILABLE') nextStatus = 'MAINTENANCE';
    else if (currentStatus === 'MAINTENANCE') nextStatus = 'DISABLED';
    else if (currentStatus === 'DISABLED') nextStatus = 'AVAILABLE';

    try {
      await fetch(`/api/services/stations/${stationId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, reason: 'Status toggle from settings' })
      });
      fetchStations();
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchive = async (stationId: number) => {
    if (!confirm('Archive this station? It will be removed from live billing, but historical session timers will remain intact.')) return;
    try {
      await fetch(`/api/services/stations/${stationId}/archive`, { method: 'POST' });
      fetchStations();
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRestore = async (stationId: number) => {
    try {
      await fetch(`/api/services/stations/${stationId}/restore`, { method: 'POST' });
      fetchStations();
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const filteredStations = stations.filter(st => {
    const matchesService = selectedServiceFilter === 'ALL' || st.service_id === selectedServiceFilter;
    const matchesStatus = selectedStatusFilter === 'ALL' || st.status === selectedStatusFilter;
    return matchesService && matchesStatus;
  });

  return (
    <div className="space-y-6 select-none">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Gaming Stations &amp; Venue Resources</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Add unlimited stations, manage codes (PS5-01, Pool-01), link to entertainment activities, and set statuses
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
            <span>Add Station</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-1">
        {/* Service Pills */}
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedServiceFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedServiceFilter === 'ALL'
                ? 'bg-[#D9232E] text-white shadow-xs'
                : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'
            }`}
          >
            All Services ({stations.length})
          </button>
          {services.map(svc => (
            <button
              key={svc.id}
              onClick={() => setSelectedServiceFilter(svc.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedServiceFilter === svc.id
                  ? 'bg-[#D9232E] text-white shadow-xs'
                  : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'
              }`}
            >
              {svc.short_name} ({stations.filter(s => s.service_id === svc.id).length})
            </button>
          ))}
        </div>

        {/* Status Pills */}
        <div className="flex items-center space-x-1.5">
          {['ALL', 'AVAILABLE', 'RUNNING', 'MAINTENANCE', 'DISABLED'].map(st => (
            <button
              key={st}
              onClick={() => setSelectedStatusFilter(st)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                selectedStatusFilter === st
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Stations Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Station Code</th>
                <th className="py-3 px-4">Station Name</th>
                <th className="py-3 px-4">Assigned Service</th>
                <th className="py-3 px-4">Area / Location</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Accessories</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-gray-400">
                    No stations match your selection. Click "Add Station" to create one.
                  </td>
                </tr>
              ) : (
                filteredStations.map(st => {
                  const isArchived = st.is_archived;
                  const accsOn = st.accessories_enabled === undefined || Number(st.accessories_enabled) === 1 || st.accessories_enabled === true;
                  return (
                    <tr key={st.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-gray-900">
                        {st.code}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-gray-800">
                        {st.name}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-red-50 text-[#D9232E] border border-red-100">
                          {st.service_name || 'Service'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-gray-500 font-medium">
                        {st.location_area || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          st.status === 'AVAILABLE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : st.status === 'RUNNING' || st.status === 'PAUSED'
                            ? 'bg-red-50 text-[#D9232E] border border-red-200'
                            : st.status === 'MAINTENANCE'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-gray-100 text-gray-500'
                        }`}>
                          {st.status === 'RUNNING' ? 'IN USE' : st.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {accsOn ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            ENABLED
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 border border-gray-200">
                            DISABLED
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5">
                        <button
                          onClick={() => handleToggleStatus(st.id, st.status)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                          title="Toggle Status (Available / Maintenance / Disabled)"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDuplicate(st.id)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                          title="Duplicate Station"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenEditModal(st)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                          title="Edit Station"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {isArchived ? (
                          <button
                            onClick={() => handleRestore(st.id)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                            title="Restore Station"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleArchive(st.id)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-[#D9232E] hover:bg-red-50 transition-colors cursor-pointer"
                            title="Archive Station"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* ADD / EDIT STATION MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  {editingStation ? `Edit Station: ${editingStation.code}` : 'Add New Station / Resource'}
                </h3>
                <p className="text-xs text-gray-500">Configure station code, name, and service assignment</p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#D9232E] font-medium">
                {modalError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Assigned Service *</label>
                <select
                  value={stationServiceId}
                  onChange={e => setStationServiceId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                >
                  {services.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.short_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Station Code *</label>
                  <input
                    type="text"
                    placeholder="e.g. PS5-01"
                    value={stationCode}
                    onChange={e => setStationCode(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono font-bold uppercase focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Station Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. PS5 Station #1"
                    value={stationName}
                    onChange={e => setStationName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Location / Venue Zone</label>
                <input
                  type="text"
                  placeholder="e.g. Main Gaming Lounge, Pool Hall, Track A"
                  value={stationLocation}
                  onChange={e => setStationLocation(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Initial Status</label>
                  <select
                    value={stationStatus}
                    onChange={e => setStationStatus(e.target.value as any)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="DISABLED">Disabled / Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Display Order</label>
                  <input
                    type="number"
                    value={stationDisplayOrder}
                    onChange={e => setStationDisplayOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              {/* Station Accessories Enabled Toggle */}
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                <label className="flex items-center space-x-2.5 text-xs font-bold text-gray-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stationAccessoriesEnabled}
                    onChange={e => setStationAccessoriesEnabled(e.target.checked)}
                    className="w-4 h-4 rounded text-[#D9232E] focus:ring-[#D9232E] cursor-pointer"
                  />
                  <span>Station Accessories Enabled</span>
                </label>
                <p className="text-[11px] text-gray-500 pl-6 leading-relaxed">
                  When enabled, staff can attach extra controllers, wheels, VR headsets, and gear while a session timer is running. When disabled, all accessory controls for this station are hidden.
                </p>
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
                onClick={handleSaveStation}
                className="px-5 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {editingStation ? 'Save Station' : 'Add Station'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
