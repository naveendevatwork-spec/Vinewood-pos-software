import React, { useState, useEffect } from 'react';
import {
  Timer,
  Coffee,
  Sparkles,
  Gamepad2,
  CheckCircle,
  AlertCircle,
  Clock,
  ShieldAlert,
  HelpCircle,
  Radio
} from 'lucide-react';

interface StationLiveProps {
  stationCode: string;
  onBackToStaff?: () => void;
}

export const CustomerLiveStationView: React.FC<StationLiveProps> = ({ stationCode, onBackToStaff }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`/api/public/station/${stationCode}`);
      const json = await res.json();
      if (json.success) {
        setData(json);
        if (json.session) {
          setElapsedSec(json.session.elapsedSeconds);
        }
      } else {
        setError(json.error || 'Station not found');
      }
    } catch (err) {
      setError('Could not connect to VINEWOOD venue server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const pollInterval = setInterval(fetchStatus, 4000);
    return () => clearInterval(pollInterval);
  }, [stationCode]);

  // Live client-side seconds tick when session is running
  useEffect(() => {
    if (!data?.session || data.session.status !== 'RUNNING') return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [data?.session?.status]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#4A1820] text-white flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 rounded-2xl bg-[#621F29] border border-rose-300/30 flex items-center justify-center animate-pulse mb-4">
          <Gamepad2 className="w-6 h-6 text-rose-200" />
        </div>
        <h2 className="text-lg font-black tracking-wider uppercase">Loading Station...</h2>
        <p className="text-xs text-rose-200/70 mt-1">Connecting to VINEWOOD Live Station {stationCode}</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#4A1820] text-white flex flex-col items-center justify-center p-6 text-center">
        <ShieldAlert className="w-12 h-12 text-rose-400 mb-3" />
        <h2 className="text-xl font-black">Station Unavailable</h2>
        <p className="text-sm text-rose-200/80 mt-1 max-w-sm">{error || 'Station code is not registered.'}</p>
        {onBackToStaff && (
          <button
            onClick={onBackToStaff}
            className="mt-6 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-all"
          >
            Exit to Staff Dashboard
          </button>
        )}
      </div>
    );
  }

  const { station, shop, session } = data;
  const isRunning = session && (session.status === 'RUNNING' || session.status === 'PAUSED');

  // Format Elapsed Time: HH:MM:SS
  const formatTime = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Approximate live running charge for display
  const billableSec = Math.max(0, elapsedSec - (session?.pausedSeconds || 0));
  let runningBaseCharge = 0;
  if (session) {
    if (session.pricingMode === 'FIXED_BLOCK') {
      const blockSec = (session.baseDurationMins || 60) * 60;
      const blocks = Math.max(1, Math.ceil(billableSec / blockSec));
      runningBaseCharge = blocks * session.basePrice;
    } else {
      const ratePerSec = session.basePrice / ((session.baseDurationMins || 60) * 60);
      runningBaseCharge = Math.round(billableSec * ratePerSec * 100) / 100;
    }
  }

  const addonsTotal = session?.addons?.reduce((acc: number, a: any) => acc + (a.total_amount || 0), 0) || 0;
  const snacksTotal = session?.snacks?.reduce((acc: number, s: any) => acc + (s.total_amount || 0), 0) || 0;
  const grandTotalEstimate = Math.round((runningBaseCharge + addonsTotal + snacksTotal) * 100) / 100;

  return (
    <div className="min-h-screen bg-[#F1EEEE] text-[#271D20] flex flex-col items-center justify-between p-4 sm:p-6 font-sans">
      
      {/* Top Branding & Station Header */}
      <header className="w-full max-w-md bg-white rounded-3xl p-5 border border-[#E3DFE0] shadow-card flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#4A1820] to-[#621F29] flex items-center justify-center text-white font-black text-lg shadow-maroon">
            V
          </div>
          <div>
            <h1 className="text-base font-black tracking-wider text-[#271D20]">VINEWOOD</h1>
            <p className="text-[11px] font-semibold text-[#806F73] uppercase tracking-wider">Entertainment Live View</p>
          </div>
        </div>

        <div className="text-right">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-[#621F29]/10 text-[#621F29]">
            {station.code}
          </span>
          <span className="block text-[10px] font-bold text-[#806F73] mt-1">{station.serviceName}</span>
        </div>
      </header>

      {/* Center Live Session Display */}
      <main className="w-full max-w-md my-4 space-y-4">
        {isRunning ? (
          <div className="bg-gradient-to-br from-[#4A1820] via-[#5C1D26] to-[#7A2E38] rounded-3xl p-6 text-white shadow-hero border border-white/15 relative overflow-hidden">
            
            {/* Background Ambient Glow */}
            <div className="absolute -right-12 -top-12 w-40 h-40 bg-[#8F3B46]/40 rounded-full blur-3xl pointer-events-none"></div>

            {/* Status & Gamer Info */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <span className={`w-2.5 h-2.5 rounded-full ${session.status === 'RUNNING' ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`}></span>
                <span className="text-xs font-black tracking-wider uppercase text-rose-200">
                  {session.status === 'RUNNING' ? 'Live Session Active' : 'Session Paused'}
                </span>
              </div>
              <span className="text-xs font-bold text-white/90 bg-white/15 px-3 py-0.5 rounded-full backdrop-blur-xs">
                {session.customerName}
              </span>
            </div>

            {/* Main Timer Display */}
            <div className="text-center py-4">
              <span className="text-xs font-semibold text-rose-200/80 block uppercase tracking-widest mb-1">
                Elapsed Play Time
              </span>
              <div className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-white drop-shadow-md">
                {formatTime(elapsedSec)}
              </div>
              {session.pausedSeconds > 0 && (
                <span className="text-[11px] font-mono text-amber-200/90 mt-1 block">
                  Free paused time: {Math.floor(session.pausedSeconds / 60)}m {session.pausedSeconds % 60}s
                </span>
              )}
            </div>

            {/* Running Bill Card */}
            <div className="mt-4 pt-4 border-t border-white/15 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-semibold text-rose-200/80 uppercase tracking-wider block">
                  Current Session Bill
                </span>
                <div className="text-2xl font-black font-mono text-white">
                  ₹{grandTotalEstimate.toFixed(2)}
                </div>
              </div>
              <div className="text-right text-[11px] text-rose-100/90">
                <span className="block">Rate: ₹{station.basePrice} / {station.baseDurationMins}m</span>
                <span className="text-[10px] text-rose-200/70">Exact usage billing</span>
              </div>
            </div>

            {/* Attached Items (Accessories & Snacks) */}
            {(session.addons?.length > 0 || session.snacks?.length > 0) && (
              <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                <span className="text-[10px] font-bold text-rose-200 uppercase tracking-wider block">
                  Included Extras &amp; Snacks
                </span>
                {session.addons?.map((a: any, i: number) => (
                  <div key={i} className="flex items-center justify-between text-xs text-rose-100 bg-white/5 px-2.5 py-1 rounded-lg">
                    <span>{a.quantity}x {a.name}</span>
                    <span className="font-mono font-bold">₹{a.total_amount}</span>
                  </div>
                ))}
                {session.snacks?.map((s: any, i: number) => (
                  <div key={i} className="flex items-center justify-between text-xs text-rose-100 bg-white/5 px-2.5 py-1 rounded-lg">
                    <span>{s.quantity}x {s.name}</span>
                    <span className="font-mono font-bold">₹{s.total_amount}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Idle Station State */
          <div className="bg-white rounded-3xl p-8 border border-[#E3DFE0] shadow-card text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-extrabold text-[#271D20]">
              {station.status === 'RESERVED' ? 'Station Reserved' : 'Station Available'}
            </h2>
            <p className="text-xs text-[#806F73] max-w-xs mx-auto">
              {station.status === 'RESERVED'
                ? 'This station has an upcoming advance reservation. Please contact counter staff.'
                : 'Ready for play! Approach the front desk or scan to book this entertainment station.'}
            </p>

            <div className="pt-4 border-t border-[#E3DFE0] flex items-center justify-center space-x-6 text-xs text-[#271D20] font-bold">
              <div>
                <span className="text-[10px] text-[#806F73] block">Base Rate</span>
                <span>₹{station.basePrice} / {station.baseDurationMins}m</span>
              </div>
              <div className="w-px h-6 bg-[#E3DFE0]"></div>
              <div>
                <span className="text-[10px] text-[#806F73] block">Experience</span>
                <span>{station.serviceName}</span>
              </div>
            </div>
          </div>
        )}

        {/* Club Details & Help Banner */}
        <div className="bg-white rounded-2xl p-4 border border-[#E3DFE0] shadow-card flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2.5">
            <Radio className="w-4 h-4 text-[#621F29]" />
            <div>
              <span className="font-bold text-[#271D20] block">Need assistance or snacks?</span>
              <span className="text-[11px] text-[#806F73]">Signal an arena marshal or order at the cafe counter</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-md text-center py-2 text-[11px] font-semibold text-[#806F73]">
        {shop.legal_name || 'VINEWOOD Entertainment'} • {shop.phone || '+91 98765 43210'}
        {onBackToStaff && (
          <button
            onClick={onBackToStaff}
            className="block mx-auto mt-2 text-[10px] text-[#621F29] underline hover:text-[#4A1820]"
          >
            Staff Exit
          </button>
        )}
      </footer>

    </div>
  );
};
