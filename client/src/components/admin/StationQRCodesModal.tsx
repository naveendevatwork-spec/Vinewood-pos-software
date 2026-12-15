import React, { useState } from 'react';
import {
  QrCode,
  Printer,
  ExternalLink,
  X,
  Sparkles,
  Download,
  CalendarDays,
  Gamepad2,
  Copy,
  Check
} from 'lucide-react';
import { Station } from '../../types';

interface StationQRCodesModalProps {
  isOpen: boolean;
  onClose: () => void;
  stations?: Station[];
  onOpenLiveStationView?: (code: string) => void;
  onOpenCustomerBookingView?: () => void;
}

export const StationQRCodesModal: React.FC<StationQRCodesModalProps> = ({
  isOpen,
  onClose,
  stations = [],
  onOpenLiveStationView,
  onOpenCustomerBookingView
}) => {
  const safeStations = Array.isArray(stations) ? stations : [];
  const [selectedStation, setSelectedStation] = useState<Station | null>(safeStations[0] || null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const getStationQRUrl = (code: string) => {
    const targetUrl = `${currentOrigin}/#/live/${code}`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(targetUrl)}&color=62-31-41`;
  };

  const getBookingQRUrl = () => {
    const targetUrl = `${currentOrigin}/#/booking`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(targetUrl)}&color=62-31-41`;
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl border border-[#E3DFE0] shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 animate-in fade-in zoom-in-95">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3DFE0] pb-4 mb-6">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#4A1820] to-[#621F29] flex items-center justify-center text-white shadow-maroon">
              <QrCode className="w-5 h-5 text-rose-200" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#271D20]">VINEWOOD Permanent QR Codes Hub</h2>
              <p className="text-xs text-[#806F73]">
                Display permanent QR codes at each station for live player dashboards and counter standees for advance bookings
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-xl bg-[#F1EEEE] hover:bg-[#E3DFE0] text-[#271D20] text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#621F29]" />
              <span>Print Standee</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#806F73] hover:text-[#271D20]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Tabs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Left Column: Station Selector List */}
          <div className="md:col-span-5 space-y-2 border-r border-[#E3DFE0] pr-4">
            
            {/* Advance Booking Standee Option */}
            <div
              onClick={() => setSelectedStation(null)}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                selectedStation === null
                  ? 'border-[#621F29] bg-[#621F29]/5 ring-2 ring-[#621F29]/20'
                  : 'border-[#E3DFE0] bg-[#F8F6F6] hover:bg-white'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#621F29] text-white flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs text-[#271D20]">Counter Booking Standee</h4>
                  <span className="text-[10px] text-[#806F73]">Scan to book sessions online</span>
                </div>
              </div>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#621F29] text-white">
                Booking
              </span>
            </div>

            <div className="pt-2 pb-1 text-[11px] font-extrabold text-[#806F73] uppercase tracking-wider">
              Physical Station Live Codes ({safeStations.length})
            </div>

            <div className="space-y-1.5 max-h-72 overflow-y-auto custom-scroll pr-1">
              {safeStations.map((st) => {
                const isSelected = selectedStation?.id === st.id;
                return (
                  <div
                    key={st.id}
                    onClick={() => setSelectedStation(st)}
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'border-[#621F29] bg-[#621F29]/10 ring-1 ring-[#621F29]/30'
                        : 'border-[#E3DFE0] bg-white hover:bg-[#F8F6F6]'
                    }`}
                  >
                    <div className="flex items-center space-x-2 min-w-0">
                      <Gamepad2 className="w-4 h-4 text-[#621F29] shrink-0" />
                      <div className="truncate">
                        <span className="font-extrabold text-xs text-[#271D20] block truncate">{st.name}</span>
                        <span className="text-[10px] font-mono text-[#806F73]">{st.code}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#F1EEEE] text-[#271D20]">
                      {st.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Printable Standee Preview Card */}
          <div className="md:col-span-7 flex flex-col items-center justify-center">
            
            {/* Standee Container (Will print cleanly) */}
            <div className="print-area bg-gradient-to-b from-white to-[#F8F6F6] rounded-3xl p-6 border-2 border-[#621F29] shadow-card text-center max-w-sm w-full space-y-4">
              
              {/* VINEWOOD Header */}
              <div>
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-[#621F29]/10 text-[#621F29] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="text-[11px] font-black uppercase tracking-widest">VINEWOOD CLUB</span>
                </div>
                <h3 className="text-xl font-black text-[#271D20] tracking-tight">
                  {selectedStation ? selectedStation.name : 'Advance Booking Standee'}
                </h3>
                <p className="text-xs font-semibold text-[#806F73]">
                  {selectedStation
                    ? `Live Player Screen • Code: ${selectedStation.code}`
                    : 'Scan with any smartphone camera to book sessions'}
                </p>
              </div>

              {/* QR Image Box */}
              <div className="w-48 h-48 mx-auto bg-white p-3 rounded-2xl border-2 border-[#E3DFE0] shadow-sm flex items-center justify-center">
                <img
                  src={selectedStation ? getStationQRUrl(selectedStation.code) : getBookingQRUrl()}
                  alt="VINEWOOD QR Code"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="space-y-1">
                <span className="text-xs font-black text-[#621F29] uppercase tracking-wider block">
                  {selectedStation ? 'Scan for Live Station Timer & Bill' : 'Instant Online Reservation'}
                </span>
                <span className="text-[11px] text-[#806F73] block">
                  {selectedStation
                    ? 'Check your live running time, extra accessories, and cafe snacks on your phone.'
                    : 'Select your game, date, and mandatory session count in 30 seconds.'}
                </span>
              </div>

              {/* URL & Action buttons */}
              <div className="pt-3 border-t border-[#E3DFE0] flex items-center justify-center space-x-3">
                {selectedStation ? (
                  <button
                    onClick={() => {
                      onOpenLiveStationView(selectedStation.code);
                      onClose();
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-bold flex items-center space-x-1.5 shadow-maroon transition-all cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Live View</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      onOpenCustomerBookingView();
                      onClose();
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-bold flex items-center space-x-1.5 shadow-maroon transition-all cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Booking View</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    const url = selectedStation
                      ? `${currentOrigin}/#/live/${selectedStation.code}`
                      : `${currentOrigin}/#/booking`;
                    handleCopy(url, selectedStation ? selectedStation.code : 'booking');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-[#E3DFE0] bg-white hover:bg-gray-50 text-[#271D20] text-xs font-bold flex items-center space-x-1 transition-all cursor-pointer"
                >
                  {copiedCode === (selectedStation ? selectedStation.code : 'booking') ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#806F73]" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>

            </div>

          </div>

        </div>

      </div>
    </div>
  );
};
