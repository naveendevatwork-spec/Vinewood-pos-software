import React, { useState, useEffect } from 'react';
import { Calendar, UserPlus, Clock, Check, X, Users, AlertCircle, Plus } from 'lucide-react';
import { Service, Station } from '../../types';

interface Props {
  services?: Service[];
  stations?: Station[];
}

export const ReservationsView: React.FC<Props> = ({ services = [], stations = [] }) => {
  const safeServices = Array.isArray(services) ? services : [];
  const safeStations = Array.isArray(stations) ? stations : [];

  const [activeSubTab, setActiveSubTab] = useState<'RESERVATIONS' | 'WAITLIST'>('RESERVATIONS');
  const [reservations, setReservations] = useState<any[]>([]);
  const [waitlist, setWaitlist] = useState<any[]>([]);
  const [showAddResModal, setShowAddResModal] = useState(false);
  const [showAddWaitModal, setShowAddWaitModal] = useState(false);

  // New Reservation form
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resServiceId, setResServiceId] = useState<number>(safeServices[0]?.id || 1);
  const [resStationId, setResStationId] = useState<string>('');
  const [resDate, setResDate] = useState(new Date().toISOString().split('T')[0]);
  const [resTime, setResTime] = useState('18:00');
  const [resDuration, setResDuration] = useState(60);

  // New Waitlist form
  const [waitName, setWaitName] = useState('');
  const [waitPhone, setWaitPhone] = useState('');
  const [waitServiceId, setWaitServiceId] = useState<number>(safeServices[0]?.id || 1);
  const [waitMins, setWaitMins] = useState(15);

  const fetchAll = async () => {
    try {
      const [rRes, wRes] = await Promise.all([
        fetch('/api/reservations').then(r => r.json()),
        fetch('/api/reservations/waitlist').then(r => r.json())
      ]);
      if (rRes.success) setReservations(rRes.reservations);
      if (wRes.success) setWaitlist(wRes.waitlist);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleCreateReservation = async () => {
    if (!resName || !resPhone) return;
    try {
      await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: resName,
          phone: resPhone,
          service_id: resServiceId,
          station_id: resStationId ? Number(resStationId) : null,
          reservation_date: resDate,
          start_time: resTime,
          duration_mins: resDuration
        })
      });
      setShowAddResModal(false);
      setResName('');
      setResPhone('');
      fetchAll();
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateWaitlist = async () => {
    if (!waitName) return;
    try {
      await fetch('/api/reservations/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: waitName,
          phone: waitPhone,
          service_id: waitServiceId,
          estimated_wait_mins: waitMins
        })
      });
      setShowAddWaitModal(false);
      setWaitName('');
      setWaitPhone('');
      fetchAll();
    } catch (e) {
      console.error(e);
    }
  };

  const handleStatusChange = async (resId: number, status: string) => {
    await fetch(`/api/reservations/${resId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchAll();
  };

  const handleWaitlistStatus = async (waitId: number, status: string) => {
    await fetch(`/api/reservations/waitlist/${waitId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchAll();
  };

  return (
    <div className="space-y-6 select-none">
      
      {/* Subtab Toggle & Add Action */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-gray-200">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setActiveSubTab('RESERVATIONS')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-2 ${
              activeSubTab === 'RESERVATIONS'
                ? 'bg-[#D9232E] text-white shadow-xs'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Advance Bookings ({reservations.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('WAITLIST')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-2 ${
              activeSubTab === 'WAITLIST'
                ? 'bg-[#D9232E] text-white shadow-xs'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Live Waitlist ({waitlist.length})</span>
          </button>
        </div>

        {activeSubTab === 'RESERVATIONS' ? (
          <button
            onClick={() => setShowAddResModal(true)}
            className="px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Reservation</span>
          </button>
        ) : (
          <button
            onClick={() => setShowAddWaitModal(true)}
            className="px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add to Waitlist</span>
          </button>
        )}
      </div>

      {/* 1. RESERVATIONS TABLE */}
      {activeSubTab === 'RESERVATIONS' && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 uppercase font-semibold border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Service &amp; Station</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {reservations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                      No active bookings found.
                    </td>
                  </tr>
                ) : (
                  reservations.map(r => (
                    <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3.5">
                        <span className="font-bold text-gray-900 block">{r.customer_name}</span>
                        <span className="text-[10px] text-gray-400 font-mono">{r.phone}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-gray-800">{r.service_name}</span>
                        <span className="text-[10px] text-gray-400 block">{r.station_name || 'Any station'}</span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-gray-700">{r.reservation_date}</td>
                      <td className="px-4 py-3.5 font-mono text-gray-700">{r.start_time}</td>
                      <td className="px-4 py-3.5 font-mono text-gray-700">{r.duration_mins}m</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          r.status === 'CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : r.status === 'SEATED'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-gray-100 text-gray-600'
                        }`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-1.5">
                        {r.status === 'CONFIRMED' && (
                          <>
                            <button
                              onClick={() => handleStatusChange(r.id, 'SEATED')}
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded font-semibold text-[11px]"
                            >
                              Seat Guest
                            </button>
                            <button
                              onClick={() => handleStatusChange(r.id, 'CANCELLED')}
                              className="px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded font-semibold text-[11px]"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. WAITLIST TABLE */}
      {activeSubTab === 'WAITLIST' && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 uppercase font-semibold border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3">Queue #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Requested Service</th>
                  <th className="px-4 py-3">Est. Wait</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {waitlist.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-gray-400">
                      No guests waiting in queue.
                    </td>
                  </tr>
                ) : (
                  waitlist.map((w, idx) => (
                    <tr key={w.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3.5 font-bold font-mono text-[#D9232E]">
                        #{idx + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-bold text-gray-900 block">{w.customer_name}</span>
                        <span className="text-[10px] text-gray-400 font-mono">{w.phone}</span>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-gray-800">
                        {w.service_name}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-gray-700">
                        {w.estimated_wait_mins} mins
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          w.status === 'WAITING'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          {w.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-1.5">
                        {w.status === 'WAITING' && (
                          <>
                            <button
                              onClick={() => handleWaitlistStatus(w.id, 'NOTIFIED')}
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded font-semibold text-[11px]"
                            >
                              Notify
                            </button>
                            <button
                              onClick={() => handleWaitlistStatus(w.id, 'SEATED')}
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded font-semibold text-[11px]"
                            >
                              Seat
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Reservation Dialog */}
      {showAddResModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-sm text-gray-900">New Advance Booking</h3>
              <button onClick={() => setShowAddResModal(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Customer Name</label>
                <input
                  type="text"
                  value={resName}
                  onChange={e => setResName(e.target.value)}
                  placeholder="e.g. Vikram Verma"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Phone Number</label>
                <input
                  type="text"
                  value={resPhone}
                  onChange={e => setResPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Service</label>
                  <select
                    value={resServiceId}
                    onChange={e => setResServiceId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  >
                    {services.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Date</label>
                  <input
                    type="date"
                    value={resDate}
                    onChange={e => setResDate(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Time</label>
                  <input
                    type="time"
                    value={resTime}
                    onChange={e => setResTime(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Duration (Mins)</label>
                  <input
                    type="number"
                    value={resDuration}
                    onChange={e => setResDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
              <button
                onClick={() => setShowAddResModal(false)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateReservation}
                className="px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs"
              >
                Save Reservation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Waitlist Dialog */}
      {showAddWaitModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-sm shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-sm text-gray-900">Add to Waitlist</h3>
              <button onClick={() => setShowAddWaitModal(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Customer Name</label>
                <input
                  type="text"
                  value={waitName}
                  onChange={e => setWaitName(e.target.value)}
                  placeholder="e.g. Ananya Rao"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Phone Number</label>
                <input
                  type="text"
                  value={waitPhone}
                  onChange={e => setWaitPhone(e.target.value)}
                  placeholder="e.g. 9845012345"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Requested Service</label>
                <select
                  value={waitServiceId}
                  onChange={e => setWaitServiceId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                >
                  {services.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Est. Wait Time (Mins)</label>
                <input
                  type="number"
                  value={waitMins}
                  onChange={e => setWaitMins(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
              <button
                onClick={() => setShowAddWaitModal(false)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateWaitlist}
                className="px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs"
              >
                Add to Queue
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
