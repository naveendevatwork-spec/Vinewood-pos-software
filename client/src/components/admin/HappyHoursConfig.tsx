import React, { useState, useEffect } from 'react';
import { Sparkles, Calendar, Plus, Clock, X } from 'lucide-react';
import { Service } from '../../types';

interface Props {
  services: Service[];
}

export const HappyHoursConfig: React.FC<Props> = ({ services }) => {
  const [happyHours, setHappyHours] = useState<any[]>([]);
  const [showAddHh, setShowAddHh] = useState(false);

  // Form state
  const [hhName, setHhName] = useState('');
  const [hhDesc, setHhDesc] = useState('');
  const [daysOfWeek, setDaysOfWeek] = useState('Mon,Tue,Wed,Thu,Fri');
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('17:00');
  const [serviceId, setServiceId] = useState<string>('');
  const [discountType, setDiscountType] = useState('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState(20);
  const [priority, setPriority] = useState(5);

  const fetchHappyHours = async () => {
    try {
      const res = await fetch('/api/services/happy-hours');
      const data = await res.json();
      if (data.success) {
        setHappyHours(data.rules);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchHappyHours();
  }, []);

  const handleCreateHappyHour = async () => {
    if (!hhName || !startTime || !endTime) return;
    try {
      await fetch('/api/services/happy-hours', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: hhName,
          description: hhDesc,
          days_of_week: daysOfWeek,
          start_time: startTime,
          end_time: endTime,
          service_id: serviceId ? Number(serviceId) : null,
          discount_type: discountType,
          discount_value: Number(discountValue),
          priority: Number(priority)
        })
      });
      setShowAddHh(false);
      setHhName('');
      setHhDesc('');
      fetchHappyHours();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 select-none">
      <div className="flex items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-base font-bold text-gray-900">Happy Hour &amp; Promotional Schedule Rules</h2>
          <p className="text-xs text-gray-500 mt-0.5">Configure automatic time-based pricing rules and off-peak rate schedules</p>
        </div>

        <button
          onClick={() => setShowAddHh(true)}
          className="px-3.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New Happy Hour Rule</span>
        </button>
      </div>

      {/* Rules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {happyHours.map(hh => (
          <div
            key={hh.id}
            className="p-4 rounded-xl bg-white border border-gray-200 space-y-3 shadow-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-sm font-bold text-gray-900 block leading-tight">{hh.name}</span>
                <span className="text-[10px] text-gray-500 font-mono">Priority: {hh.priority}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                {hh.discount_type === 'PERCENTAGE' ? `${hh.discount_value}% OFF` : `Special ₹${hh.discount_value}`}
              </span>
            </div>

            {hh.description && (
              <p className="text-xs text-gray-600 leading-relaxed">{hh.description}</p>
            )}

            <div className="space-y-1 text-xs text-gray-600 pt-2 border-t border-gray-100">
              <div className="flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                <span className="font-mono">{hh.start_time} - {hh.end_time}</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                <span>{hh.days_of_week}</span>
              </div>
              <div className="text-[11px] text-gray-500">
                Applies to: <strong className="text-gray-800">{hh.service_name || 'All Entertainment Services'}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Rule Dialog */}
      {showAddHh && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-sm text-gray-900">New Happy Hour Schedule</h3>
              <button onClick={() => setShowAddHh(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Rule Name</label>
                <input
                  type="text"
                  placeholder="e.g. Weekday Afternoon Gaming 20% Off"
                  value={hhName}
                  onChange={e => setHhName(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Valid 2 PM to 5 PM Monday to Friday"
                  value={hhDesc}
                  onChange={e => setHhDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Start Time</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={e => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">End Time</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={e => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={e => setDiscountType(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT">Flat Fixed Tariff</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Discount Value</label>
                  <input
                    type="number"
                    value={discountValue}
                    onChange={e => setDiscountValue(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Target Service</label>
                <select
                  value={serviceId}
                  onChange={e => setServiceId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                >
                  <option value="">All Entertainment Services</option>
                  {services.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Days of Week</label>
                <input
                  type="text"
                  value={daysOfWeek}
                  onChange={e => setDaysOfWeek(e.target.value)}
                  placeholder="Mon,Tue,Wed,Thu,Fri"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
              <button
                onClick={() => setShowAddHh(false)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateHappyHour}
                className="px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs"
              >
                Create Rule
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
