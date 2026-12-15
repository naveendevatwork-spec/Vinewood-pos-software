import React, { useState } from 'react';
import {
  X,
  Play,
  Pause,
  ArrowRightLeft,
  Clock,
  User,
  Gamepad2,
  StopCircle
} from 'lucide-react';
import { LiveSession, Station } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  session: LiveSession | null;
  stations?: Station[];
  onOpenStopModal?: (session: LiveSession) => void;
}

export const SessionDetailModal: React.FC<Props> = ({
  isOpen,
  onClose,
  session,
  stations = [],
  onOpenStopModal
}) => {
  const { pauseSession, resumeSession, transferStation } = useLiveTimers();
  const [transferTargetId, setTransferTargetId] = useState<number | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [pauseReason, setPauseReason] = useState('');
  const [showPauseInput, setShowPauseInput] = useState(false);

  if (!isOpen || !session) return null;

  const safeStations = Array.isArray(stations) ? stations : [];
  const availableStations = safeStations.filter(s => s && s.status === 'AVAILABLE' && s.id !== session.station_id);

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleTransfer = async () => {
    if (!transferTargetId) return;
    const ok = await transferStation(session.id, transferTargetId);
    if (ok) {
      setShowTransfer(false);
      onClose();
    }
  };

  const handlePauseSubmit = async () => {
    await pauseSession(session.id, pauseReason || 'Cashier pause');
    setShowPauseInput(false);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-red-50 text-[#D9232E]">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 leading-tight">
                Station Controls: {session.station_name}
              </h3>
              <span className="text-xs text-gray-500">
                {session.service_name} • Session #{session.id}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 bg-gray-50 rounded-lg border border-gray-200">
              <span className="text-[11px] font-medium text-gray-500 block mb-1">
                Total Elapsed
              </span>
              <div className="text-2xl font-bold font-mono text-gray-900">
                {formatTimer(session.liveElapsedSeconds)}
              </div>
              <span className="text-[11px] text-gray-500 block mt-1">
                Billable: {session.liveBillableMins}m • Paused: {session.livePausedMins}m
              </span>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-lg border border-gray-200">
              <span className="text-[11px] font-medium text-gray-500 block mb-1">
                Current Billable Total
              </span>
              <div className="text-2xl font-bold font-mono text-[#D9232E]">
                ₹{(session.currentRunningAmount || 0).toFixed(2)}
              </div>
              <span className="text-[11px] text-gray-500 block mt-1">
                Incl. GST &amp; Add-ons
              </span>
            </div>
          </div>

          {/* Customer & Start Info */}
          <div className="p-3 rounded-lg bg-gray-50 border border-gray-200 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500">Customer:</span>
              <span className="font-semibold text-gray-800">{session.customer_name || 'Walk-in Guest'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Started:</span>
              <span className="text-gray-700">{new Date(session.start_time).toLocaleTimeString()}</span>
            </div>
            {session.notes && (
              <div className="flex justify-between">
                <span className="text-gray-500">Notes:</span>
                <span className="text-gray-700">{session.notes}</span>
              </div>
            )}
          </div>

          {/* Pause / Resume Controls */}
          {session.status === 'RUNNING' ? (
            <div>
              {showPauseInput ? (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 space-y-2">
                  <label className="text-xs font-bold text-amber-800 block">
                    Reason for Pausing (Audited)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Hardware adjustment, customer phone call..."
                    value={pauseReason}
                    onChange={e => setPauseReason(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex justify-end space-x-2">
                    <button
                      onClick={() => setShowPauseInput(false)}
                      className="px-3 py-1 text-xs text-gray-600 hover:text-gray-800 font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handlePauseSubmit}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs"
                    >
                      Confirm Pause
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowPauseInput(true)}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause Timer</span>
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={() => resumeSession(session.id)}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Resume Timer</span>
            </button>
          )}

          {/* Transfer Station Control */}
          <div>
            {showTransfer ? (
              <div className="p-3 rounded-lg border border-gray-200 bg-gray-50 space-y-2">
                <label className="text-xs font-bold text-gray-700 block">
                  Select Target Available Station
                </label>
                <select
                  value={transferTargetId || ''}
                  onChange={e => setTransferTargetId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg"
                >
                  <option value="">-- Choose station --</option>
                  {availableStations.map(st => (
                    <option key={st.id} value={st.id}>{st.name}</option>
                  ))}
                </select>
                <div className="flex justify-end space-x-2">
                  <button
                    onClick={() => setShowTransfer(false)}
                    className="px-3 py-1 text-xs text-gray-600 hover:text-gray-800 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={!transferTargetId}
                    onClick={handleTransfer}
                    className="px-3 py-1 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-lg shadow-xs"
                  >
                    Confirm Transfer
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowTransfer(true)}
                className="w-full py-2.5 px-4 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold border border-gray-200 flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>Transfer to Another Station</span>
              </button>
            )}
          </div>

        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-gray-200 bg-white flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold transition-colors"
          >
            Close
          </button>

          <button
            onClick={() => {
              onClose();
              onOpenStopModal(session);
            }}
            className="px-5 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <StopCircle className="w-4 h-4" />
            <span>End Session</span>
          </button>
        </div>

      </div>
    </div>
  );
};
