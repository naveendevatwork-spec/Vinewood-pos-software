import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Users,
  Gamepad2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  ArrowLeft
} from 'lucide-react';

interface CustomerBookingProps {
  onBackToStaff?: () => void;
}

export const CustomerBookingView: React.FC<CustomerBookingProps> = ({ onBackToStaff }) => {
  const [services, setServices] = useState<any[]>([]);
  const [shop, setShop] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Form State
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [reservationDate, setReservationDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('16:00');
  const [durationMins, setDurationMins] = useState(60);
  const [sessionCount, setSessionCount] = useState(1); // MANDATORY
  const [guestCount, setGuestCount] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  // Status State
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await fetch('/api/public/booking-config');
        const json = await res.json();
        if (json.success) {
          setServices(json.services);
          setShop(json.shop);
          if (json.services.length > 0) {
            setSelectedServiceId(json.services[0].id);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedServiceId) {
      setErrorMessage('Please choose an entertainment service.');
      return;
    }
    if (!customerName || !phone) {
      setErrorMessage('Please provide your name and phone number.');
      return;
    }
    if (!sessionCount || sessionCount < 1) {
      setErrorMessage('Number of sessions is mandatory (minimum 1 session).');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/public/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          phone,
          service_id: selectedServiceId,
          reservation_date: reservationDate,
          start_time: startTime,
          duration_mins: durationMins,
          session_count: sessionCount,
          guest_count: guestCount,
          notes
        })
      });

      const json = await res.json();
      if (json.success) {
        setConfirmedBooking(json);
      } else {
        setErrorMessage(json.error || 'Unable to confirm booking. Please try another time or check capacity.');
      }
    } catch (err) {
      setErrorMessage('Network error communicating with VINEWOOD booking server.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedService = services.find(s => s.id === selectedServiceId);

  return (
    <div className="min-h-screen bg-[#F1EEEE] text-[#271D20] flex flex-col items-center justify-between p-4 sm:p-6 font-sans">
      
      {/* Brand Header */}
      <header className="w-full max-w-lg bg-white rounded-3xl p-5 border border-[#E3DFE0] shadow-card flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#4A1820] to-[#621F29] flex items-center justify-center text-white font-black text-lg shadow-maroon">
            V
          </div>
          <div>
            <h1 className="text-base font-black tracking-wider text-[#271D20]">VINEWOOD</h1>
            <p className="text-[11px] font-semibold text-[#806F73] uppercase tracking-wider">Online Advance Booking</p>
          </div>
        </div>

        <div className="text-right text-[11px] text-[#806F73]">
          <span className="block font-bold text-[#621F29]">Open Daily</span>
          <span>11:00 AM – 12:00 AM</span>
        </div>
      </header>

      {/* Main Booking Container */}
      <main className="w-full max-w-lg">
        {confirmedBooking ? (
          /* SUCCESS CONFIRMATION SCREEN */
          <div className="bg-white rounded-3xl p-8 border border-[#E3DFE0] shadow-hero text-center space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h2 className="text-2xl font-black text-[#271D20]">Booking Confirmed!</h2>
            <p className="text-xs text-[#806F73]">
              Your entertainment station reservation is locked in at VINEWOOD.
            </p>

            {/* Confirmation Ticket Card */}
            <div className="bg-[#F8F6F6] p-5 rounded-2xl border border-[#E3DFE0] text-left space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#E3DFE0] pb-2">
                <span className="text-xs font-bold text-[#806F73]">Confirmation Code</span>
                <span className="font-mono font-black text-sm text-[#621F29] bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                  {confirmedBooking.confirmationCode}
                </span>
              </div>

              <div className="flex justify-between text-xs">
                <span className="text-[#806F73]">Guest Name</span>
                <span className="font-bold text-[#271D20]">{customerName}</span>
              </div>

              <div className="flex justify-between text-xs">
                <span className="text-[#806F73]">Experience</span>
                <span className="font-bold text-[#271D20]">{selectedService?.name}</span>
              </div>

              <div className="flex justify-between text-xs">
                <span className="text-[#806F73]">Date &amp; Time</span>
                <span className="font-bold text-[#271D20]">{reservationDate} at {startTime}</span>
              </div>

              <div className="flex justify-between text-xs">
                <span className="text-[#806F73]">Sessions Booked</span>
                <span className="font-bold text-[#621F29]">{sessionCount} session(s) • {durationMins / 60} hr(s)</span>
              </div>
            </div>

            <p className="text-[11px] text-[#806F73]">
              Please arrive 5 minutes early. Show this screen or mention your phone number at the counter.
            </p>

            <button
              onClick={() => {
                setConfirmedBooking(null);
                setSessionCount(1);
                setNotes('');
              }}
              className="w-full py-3 rounded-2xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-bold shadow-maroon transition-all"
            >
              Book Another Session
            </button>
          </div>
        ) : (
          /* BOOKING FORM */
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-6 border border-[#E3DFE0] shadow-card space-y-5">
            
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-[#621F29] text-xs font-semibold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#621F29]" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* 1. Service Selection Cards */}
            <div>
              <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-2">
                1. Select Entertainment Experience
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {services.map((svc) => {
                  const isSelected = selectedServiceId === svc.id;
                  return (
                    <div
                      key={svc.id}
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer select-none text-left ${
                        isSelected
                          ? 'border-[#621F29] bg-[#621F29]/5 ring-2 ring-[#621F29]/20 shadow-xs'
                          : 'border-[#E3DFE0] bg-[#F8F6F6] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-white border border-[#E3DFE0] text-[#621F29]">
                          {svc.category}
                        </span>
                        <span className="text-xs font-black text-[#621F29]">₹{svc.base_price}</span>
                      </div>
                      <h4 className="font-extrabold text-xs text-[#271D20] mt-1">{svc.name}</h4>
                      <span className="text-[10px] text-[#806F73] block mt-0.5">
                        {svc.station_count} station{svc.station_count > 1 ? 's' : ''} available
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Date and Time Slot */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-1.5">
                  2. Date
                </label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().split('T')[0]}
                  value={reservationDate}
                  onChange={(e) => setReservationDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-1.5">
                  Time Slot
                </label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold"
                >
                  <option value="11:00">11:00 AM</option>
                  <option value="12:00">12:00 PM</option>
                  <option value="13:00">01:00 PM</option>
                  <option value="14:00">02:00 PM</option>
                  <option value="15:00">03:00 PM</option>
                  <option value="16:00">04:00 PM</option>
                  <option value="17:00">05:00 PM</option>
                  <option value="18:00">06:00 PM</option>
                  <option value="19:00">07:00 PM</option>
                  <option value="20:00">08:00 PM</option>
                  <option value="21:00">09:00 PM</option>
                  <option value="22:00">10:00 PM</option>
                  <option value="23:00">11:00 PM</option>
                </select>
              </div>
            </div>

            {/* 3. Mandatory Number of Sessions & Duration */}
            <div className="p-4 bg-[#F8F6F6] rounded-2xl border border-[#E3DFE0] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-black text-[#271D20] block">
                    Number of Sessions *
                  </span>
                  <span className="text-[10px] text-[#806F73]">
                    Mandatory: Concurrent stations or back-to-back blocks
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  {[1, 2, 3, 4].map((num) => (
                    <button
                      type="button"
                      key={num}
                      onClick={() => setSessionCount(num)}
                      className={`w-8 h-8 rounded-xl font-black text-xs transition-all cursor-pointer ${
                        sessionCount === num
                          ? 'bg-[#621F29] text-white shadow-xs'
                          : 'bg-white text-[#271D20] border border-[#E3DFE0]'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E3DFE0]/60">
                <span className="text-xs font-bold text-[#271D20]">Duration per session</span>
                <select
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                  className="px-3 py-1.5 text-xs font-bold bg-white rounded-xl border border-[#E3DFE0]"
                >
                  <option value="30">30 Minutes</option>
                  <option value="60">1 Hour</option>
                  <option value="90">1.5 Hours</option>
                  <option value="120">2 Hours</option>
                  <option value="180">3 Hours</option>
                </select>
              </div>
            </div>

            {/* 4. Customer Contact Details */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-1">
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Aryan Khan"
                  className="w-full px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-1">
                    Guests
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#271D20] uppercase tracking-wider mb-1">
                  Special Notes / Preferences
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Need 2 PS5 controllers / Birthday celebration"
                  className="w-full px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-2xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-black shadow-maroon transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center space-x-2"
            >
              {submitting ? (
                <span>Confirming availability...</span>
              ) : (
                <>
                  <span>Confirm Advance Booking</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </main>

      {/* Footer */}
      <footer className="w-full max-w-lg text-center py-4 text-[11px] font-medium text-[#806F73]">
        {shop?.legal_name || 'VINEWOOD Entertainment Club & Cafe'} • {shop?.phone || '+91 98765 43210'}
        {onBackToStaff && (
          <button
            onClick={onBackToStaff}
            className="block mx-auto mt-1 text-[10px] text-[#621F29] underline hover:text-[#4A1820]"
          >
            Staff Dashboard
          </button>
        )}
      </footer>

    </div>
  );
};
