import React, { useState } from 'react';
import { CheckCircle2, ChevronRight, Gamepad2, Coffee, DollarSign, Printer, ShieldCheck } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onComplete: () => void;
}

export const SetupWizard: React.FC<Props> = ({ isOpen, onComplete }) => {
  const [step, setStep] = useState(1);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 select-none">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden flex flex-col">
        
        {/* Wizard Header */}
        <div className="p-6 border-b border-gray-100 bg-gray-50/70">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-mono font-bold text-[#D9232E] uppercase tracking-wider">
                Setup Wizard · Step {step} of 4
              </span>
              <h2 className="text-lg font-bold text-gray-900 mt-1">
                Welcome to VINEWOOD POS &amp; Management System
              </h2>
            </div>
            <button
              onClick={onComplete}
              className="text-xs text-gray-400 hover:text-gray-600 font-semibold"
            >
              Skip Setup
            </button>
          </div>

          {/* Stepper Progress Bar */}
          <div className="grid grid-cols-4 gap-2.5 mt-5">
            {['Venue Info', 'GST Rates', 'Entertainment', 'Ready'].map((name, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className={`h-1.5 rounded-full transition-colors ${
                  step > idx + 1 ? 'bg-emerald-600' : step === idx + 1 ? 'bg-[#D9232E]' : 'bg-gray-200'
                }`} />
                <span className="text-[11px] text-gray-500 block font-medium">{name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Wizard Body Steps */}
        <div className="p-6 space-y-4">
          {step === 1 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Step 1: Venue &amp; Brand Details</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                VINEWOOD comes pre-configured with default venue settings. You can review or personalize your venue branding at any time.
              </p>
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs font-mono space-y-2 text-gray-700">
                <div>Venue Name: <strong className="text-gray-900">VINEWOOD Entertainment &amp; Café</strong></div>
                <div>Default Currency: <strong className="text-emerald-700">INR (₹)</strong></div>
                <div>Timezone: <strong className="text-[#D9232E]">Asia/Kolkata (IST)</strong></div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Step 2: Indian GST &amp; Tax Configuration</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                The billing engine supports dual GST splits (CGST + SGST for intra-state or IGST for inter-state) with configurable tax rates.
              </p>
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs font-mono space-y-2 text-gray-700">
                <div>Standard Entertainment GST: <strong className="text-gray-900">18% (9% CGST + 9% SGST)</strong></div>
                <div>Café Menu GST: <strong className="text-gray-900">5% (2.5% CGST + 2.5% SGST)</strong></div>
                <div>Default State: <strong className="text-gray-900">Karnataka (State Code 29)</strong></div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Step 3: Entertainment Stations &amp; Pricing</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Default gaming lounges, billiards tables, and RC tracks are already loaded and ready to start live sessions.
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <span className="text-blue-700 font-bold block">PS5 Gaming Lounge</span>
                  <span className="text-gray-500 text-[11px] font-mono">₹150/hr · 2 Stations</span>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <span className="text-emerald-700 font-bold block">Championship Billiards</span>
                  <span className="text-gray-500 text-[11px] font-mono">₹300/hr · 2 Tables</span>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <span className="text-amber-700 font-bold block">Racing Simulator</span>
                  <span className="text-gray-500 text-[11px] font-mono">₹250/30m · 1 Rig</span>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <span className="text-[#D9232E] font-bold block">F1 &amp; Off-road RC</span>
                  <span className="text-gray-500 text-[11px] font-mono">From ₹99 · 4 Cars</span>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="text-center py-6 space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-gray-900">Setup Completed &amp; POS Ready!</h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
                Staff can now open the front-desk POS, start gaming timers with 1-click, bill artisan cafe snacks, and collect payments.
              </p>
            </div>
          )}
        </div>

        {/* Wizard Footer */}
        <div className="p-5 border-t border-gray-100 bg-gray-50/70 flex justify-between items-center">
          {step > 1 ? (
            <button
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-lg text-xs font-semibold transition-colors"
            >
              Back
            </button>
          ) : <div />}

          {step < 4 ? (
            <button
              onClick={() => setStep(step + 1)}
              className="px-5 py-2.5 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs flex items-center space-x-1.5 transition-colors"
            >
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onComplete}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-xs transition-colors"
            >
              LAUNCH POS COUNTER
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
