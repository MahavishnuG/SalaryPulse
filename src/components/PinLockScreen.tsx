import React, { useState } from 'react';
import { Delete, Fingerprint, Lock, ShieldCheck } from 'lucide-react';
import { hashPin } from '../utils/storage';

interface PinLockScreenProps {
  expectedPinHash: string;
  biometricHintEnabled: boolean;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedPinHash,
  biometricHintEnabled,
  onUnlock,
}) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const verify = async (code: string) => {
    setChecking(true);
    const hashed = await hashPin(code);
    setChecking(false);
    if (hashed === expectedPinHash) {
      setError('');
      setDigits('');
      onUnlock();
    } else {
      setError('Incorrect 4-digit PIN. Try again.');
      setDigits('');
    }
  };

  const handleDigit = (d: string) => {
    if (checking || digits.length >= 4) return;
    setError('');
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      void verify(next);
    }
  };

  const handleBackspace = () => {
    if (checking) return;
    setDigits((prev) => prev.slice(0, -1));
    setError('');
  };

  const handleBiometricUnlock = async () => {
    setError('');
    if (typeof window !== 'undefined' && window.PublicKeyCredential) {
      try {
        const available = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (available) {
          onUnlock();
          return;
        }
      } catch {
        // Fall through to helpful notice
      }
    }
    setError('Device biometric sensor unavailable in this browser. Enter your 4-digit PIN.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center text-white px-6 py-10"
      style={{
        background:
          'radial-gradient(120% 70% at 20% 0%, rgba(51,201,138,0.55) 0%, rgba(51,201,138,0) 60%), radial-gradient(90% 60% at 100% 100%, rgba(37,125,224,0.45) 0%, rgba(37,125,224,0) 60%), #0b0b0d',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-lock-title"
    >
      <div className="w-full max-w-[300px] flex flex-col items-center">
        <div className="w-12 h-12 rounded-full bg-white/15 backdrop-blur flex items-center justify-center mb-4">
          <Lock className="w-5 h-5 text-white" />
        </div>
        <h1 id="pin-lock-title" className="text-xl font-semibold tracking-tight text-white">
          Enter PIN
        </h1>
        <p className="mt-1 text-[13px] text-white/70 text-center">SalaryPulse is locked</p>

        <div className="flex items-center gap-5 my-8" aria-label={`Entered ${digits.length} of 4 digits`}>
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-3 h-3 rounded-full transition-all duration-150 ${
                idx < digits.length ? 'bg-white scale-110' : 'border-[1.5px] border-white/70'
              }`}
            />
          ))}
        </div>

        {error && (
          <p role="alert" className="-mt-4 mb-4 text-xs text-rose-300 text-center font-medium">
            {error}
          </p>
        )}

        <div className="grid grid-cols-3 gap-x-6 gap-y-4 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button key={num} type="button" onClick={() => handleDigit(num)} className="w-[72px] h-[72px] mx-auto rounded-full bg-white/12 hover:bg-white/20 active:bg-white/30 backdrop-blur text-[28px] font-light font-mono-num text-white flex items-center justify-center transition sp-pressable">
              {num}
            </button>
          ))}

          {biometricHintEnabled ? (
            <button
              type="button"
              onClick={handleBiometricUnlock}
              aria-label="Unlock with device biometrics"
              className="w-[72px] h-[72px] mx-auto rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:bg-white/20 transition sp-pressable"
            >
              <Fingerprint className="w-7 h-7" />
            </button>
          ) : (
            <div />
          )}

          <button type="button" onClick={() => handleDigit('0')} className="w-[72px] h-[72px] mx-auto rounded-full bg-white/12 hover:bg-white/20 active:bg-white/30 backdrop-blur text-[28px] font-light font-mono-num text-white flex items-center justify-center transition sp-pressable">
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="w-[72px] h-[72px] mx-auto rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:bg-white/20 transition sp-pressable"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>

        <div className="mt-8 flex items-center gap-2 text-[11px] text-white/55">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Your data stays on this phone</span>
        </div>
      </div>
    </div>
  );
};
