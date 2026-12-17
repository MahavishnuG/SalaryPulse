import React, { useState } from 'react';
import { ArrowRight, CalendarDays, Lock, User } from 'lucide-react';
import { toDateISO } from '../utils/finance';
import { NAME_MAX, cleanName, validateProfile } from '../utils/profile';
import { AvatarPicker } from './AvatarPicker';

interface ProfileSetupProps {
  onSave: (name: string, dob: string, photo?: string) => void;
}

/** First-run screen after installing: asks for name and date of birth. */
export const ProfileSetup: React.FC<ProfileSetupProps> = ({ onSave }) => {
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const [errors, setErrors] = useState<{ nameError?: string; dobError?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfile(name, dob);
    setErrors(check);
    if (check.ok) onSave(cleanName(name), dob, photo);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-setup-title"
      className="fixed inset-0 z-[60] overflow-y-auto bg-canvas dark:bg-canvas-dark"
    >
      <div className="min-h-full flex flex-col items-center justify-center px-6 py-10">
        <img src="/favicon.png" alt="" className="w-20 h-20 rounded-[1.4rem] shadow-[0_12px_32px_-10px_rgba(2,65,38,0.55)]" />
        <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Money<span className="text-amber-500 dark:text-amber-400">Nest</span>
        </p>
        <p className="mt-1 text-sm font-semibold tracking-wide text-emerald-700 dark:text-emerald-400">
          Plan · Save · Grow
        </p>

        <form onSubmit={submit} noValidate className="mt-8 w-full max-w-sm sp-card p-6 space-y-4">
          <div>
            <h1 id="profile-setup-title" className="text-lg font-bold text-slate-900 dark:text-white">
              Let's get to know you
            </h1>
            <p className="text-xs text-slate-500 dark:text-teal-400 mt-0.5">
              We'll use your name to welcome you. Everything stays only on this phone.
            </p>
          </div>

          <AvatarPicker photo={photo} name={name} onChange={setPhoto} idPrefix="setup-avatar" />

          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
              Your name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="profile-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((er) => ({ ...er, nameError: undefined }));
                }}
                maxLength={NAME_MAX}
                autoComplete="given-name"
                autoCapitalize="words"
                placeholder="e.g. Maddy"
                aria-invalid={Boolean(errors.nameError)}
                className="w-full h-12 rounded-xl sp-field pl-10 pr-3.5 text-[15px] text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
            {errors.nameError && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.nameError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="profile-dob" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
              Date of birth
            </label>
            <div className="relative">
              <CalendarDays className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="profile-dob"
                type="date"
                value={dob}
                max={toDateISO(new Date())}
                min="1916-01-01"
                onChange={(e) => {
                  setDob(e.target.value);
                  setErrors((er) => ({ ...er, dobError: undefined }));
                }}
                aria-invalid={Boolean(errors.dobError)}
                className="w-full h-12 rounded-xl sp-field pl-10 pr-3 text-[15px] font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
            {errors.dobError && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.dobError}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="sp-pressable w-full min-h-[48px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2"
          >
            Get started
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 dark:text-teal-500">
            <Lock className="w-3 h-3" /> Saved on this phone only · change it anytime in Settings
          </p>
        </form>
      </div>
    </div>
  );
};
