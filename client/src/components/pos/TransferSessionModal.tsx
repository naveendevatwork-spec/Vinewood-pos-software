import React, { useState } from 'react';
import { X, ArrowRightLeft, Check, AlertCircle, Gamepad2, User, Clock, Zap } from 'lucide-react';
import { LiveSession, Station } from '../../types';
import { useLiveTimers } from '../../context/LiveTimerContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  session: LiveSession | null;
  stations: Station[];
  onTransferSuccess?: (fromName: string, toName: string) => void;
}

export const TransferSessionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  session,
  stations,
  onTransferSuccess
}) => {
  const { transferStation, refreshSessions } = useLiveTimers();
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [reason, setReason] = useState('Customer requested station move');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !session) return null;

  // Available target stations (excluding current station)
  const availableStations = (stations || []).filter(
    st => st.id !== session.station_id && st.status === 'AVAILABLE'
  );

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleConfirmTransfer = async () => {
    if (!selectedStationId) {
      setErrorMsg('Please select an available destination station.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const targetStation = stations.find(s => s.id === selectedStationId);
      const ok = await transferStation(session.id, selectedStationId);
      if (ok) {
        if (onTransferSuccess) {
          onTransferSuccess(session.station_name, targetStation?.name || 'New Station');
        }
        await refreshSessions();
        onClose();
      } else {
        setErrorMsg('Transfer failed on server. Station may no longer be available.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to transfer station.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const reasonPresets = [
    'Customer requested TV / screen move',
    'Controller or console issue',
    'Upgrading to premium station',
    'Merging with friends / group'
  ];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-[#FAF7F7] border border-white/60 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#380A12] to-[#50131E] text-white flex items-center justify-between border-b border-[#6E1C2B]">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-[#84353F] flex items-center justify-center text-white shadow-sm">
              <ArrowRightLeft className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight text-white">
                Transfer Live Session
              </h3>
              <p className="text-[11px] text-rose-200/80">
                Move timer seamlessly without reset or double charge
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-rose-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-5 overflow-y-auto custom-scroll text-[#2E070F]">
          
          {/* Active Session Info Card */}
          <div className="bg-[#F0ECEC] rounded-2xl p-4 border border-gray-300/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                Current Station
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-[#84353F] border border-[#84353F]/20">
                {session.station_code}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <h4 className="font-black text-lg text-[#2E070F]">
                {session.station_name}
              </h4>
              <span className="font-mono text-xs font-bold text-gray-700 bg-white px-2 py-1 rounded-lg border border-gray-200">
                {session.service_name}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-300/60 text-xs">
              <div>
                <span className="text-[10px] text-gray-400 block font-medium">Customer</span>
                <span className="font-extrabold text-[#2E070F] truncate block">
                  {session.customer_name || 'Guest Gamer'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 block font-medium">Elapsed</span>
                <span className="font-mono font-bold text-gray-800">
                  {formatTimer(session.liveElapsedSeconds || 0)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-gray-400 block font-medium">Running Total</span>
                <span className="font-mono font-black text-[#84353F]">
                  ₹{(session.currentRunningAmount || 0).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Select Target Station */}
          <div className="space-y-2">
            <label className="text-xs font-black text-[#380A12] block">
              Select Destination Station
            </label>

            {availableStations.length === 0 ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center space-x-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>No available stations at the moment. All other stations are currently occupied or in maintenance.</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 max-h-48 overflow-y-auto p-1 custom-scroll">
                {availableStations.map(st => {
                  const isSelected = selectedStationId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setSelectedStationId(st.id);
                        setErrorMsg(null);
                      }}
                      className={`p-3 rounded-2xl text-left transition-all cursor-pointer border flex flex-col justify-between ${
                        isSelected
                          ? 'bg-[#84353F] text-white border-[#84353F] shadow-maroon ring-2 ring-[#84353F]/40'
                          : 'bg-white hover:bg-[#F3EFEF] text-[#2E070F] border-gray-200 shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`font-mono text-[9px] font-black px-1.5 py-0.5 rounded ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {st.code}
                        </span>
                        <span className={`w-4 h-4 rounded-full flex items-center justify-center ${
                          isSelected ? 'bg-white text-[#84353F]' : 'border border-gray-300'
                        }`}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </div>

                      <div className="mt-2">
                        <h5 className="font-extrabold text-sm leading-tight">
                          {st.name}
                        </h5>
                        <span className={`text-[10px] block mt-0.5 ${
                          isSelected ? 'text-rose-100' : 'text-gray-500'
                        }`}>
                          Available
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Transfer Reason */}
          <div className="space-y-2">
            <label className="text-xs font-black text-[#380A12] block">
              Reason for Transfer
            </label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {reasonPresets.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer border ${
                    reason === preset
                      ? 'bg-[#50131E] text-white border-[#50131E]'
                      : 'bg-[#EDE8E8] hover:bg-white text-gray-700 border-gray-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Enter transfer reason..."
              className="w-full px-3.5 py-2 rounded-xl bg-white border border-gray-300 text-xs text-[#2E070F] focus:outline-none focus:border-[#84353F] shadow-xs"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#D9232E] text-xs font-bold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-200 bg-white flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirmTransfer}
            disabled={!selectedStationId || isSubmitting}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] hover:brightness-110 disabled:opacity-50 text-white text-xs font-black shadow-maroon transition-all flex items-center space-x-2 cursor-pointer border border-white/20"
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>{isSubmitting ? 'Transferring...' : 'Confirm Transfer'}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
