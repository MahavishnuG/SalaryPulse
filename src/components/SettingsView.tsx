import React, { useRef, useState } from 'react';
import {
  Bell,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Moon,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Upload,
} from 'lucide-react';
import { ageOn, cleanMobile, cleanName, NAME_MAX, validateEmail, validateMobile, validateProfile } from '../utils/profile';
import { AvatarPicker } from './AvatarPicker';
import { AiSettingsCard } from './AiAssistant';
import type { AiSettings, AppState, NotificationSettings, UserProfile } from '../types/finance';
import { formatINR, formatMonthLabel } from '../utils/finance';
import {
  exportBackupJSON,
  exportExpensesCSV,
  exportWorkbookExcel,
  hashPin,
  validateBackupPayload,
} from '../utils/storage';

interface SettingsViewProps {
  state: AppState;
  onOpenSalaryModal: () => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onUpdateNotifications: (prefs: NotificationSettings) => void;
  onEnableDevicePush: () => void;
  onUpdatePin: (enabled: boolean, pinHash: string | null, biometricHintEnabled?: boolean) => void;
  onLockNow: () => void;
  onRestoreState: (nextState: AppState) => void;
  onResetDemoData: () => void;
  onNotify: (message: string) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateAi: (ai: AiSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onOpenSalaryModal,
  onThemeChange,
  onUpdateNotifications,
  onEnableDevicePush,
  onUpdatePin,
  onLockNow,
  onRestoreState,
  onResetDemoData,
  onNotify,
  onUpdateProfile,
  onUpdateAi,
}) => {
  const profile = state.settings.profile;
  const [profileName, setProfileName] = useState(profile?.name ?? '');
  const [profileDob, setProfileDob] = useState(profile?.dob ?? '');
  const [profileMobile, setProfileMobile] = useState(profile?.mobile ?? '');
  const [profileEmail, setProfileEmail] = useState(profile?.email ?? '');
  const [profileErrors, setProfileErrors] = useState<{
    nameError?: string;
    dobError?: string;
    mobileError?: string;
    emailError?: string;
  }>({});
  const profileDirty =
    cleanName(profileName) !== (profile?.name ?? '') ||
    profileDob !== (profile?.dob ?? '') ||
    profileMobile.trim() !== (profile?.mobile ?? '') ||
    profileEmail.trim() !== (profile?.email ?? '');
  const saveProfile = () => {
    const check = validateProfile(profileName, profileDob);
    const mobileError = validateMobile(profileMobile);
    const emailError = validateEmail(profileEmail);
    setProfileErrors({ nameError: check.nameError, dobError: check.dobError, mobileError, emailError });
    if (!check.ok || mobileError || emailError) return;
    const mobile = cleanMobile(profileMobile);
    const email = profileEmail.trim().toLowerCase();
    setProfileMobile(mobile);
    setProfileEmail(email);
    onUpdateProfile({ name: cleanName(profileName), dob: profileDob, mobile, email });
  };
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) {
      setPinError('PIN must be exactly 4 numeric digits.');
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError('PINs do not match.');
      return;
    }
    const hashed = await hashPin(pinInput);
    onUpdatePin(true, hashed, state.settings.biometricHintEnabled);
    setPinInput('');
    setPinConfirm('');
    setPinError('');
    onNotify('4-digit local App Lock PIN enabled.');
  };

  const handleDisablePin = () => {
    onUpdatePin(false, null, state.settings.biometricHintEnabled);
    onNotify('App Lock PIN disabled.');
  };

  const handleToggleNotif = (key: keyof NotificationSettings) => {
    onUpdateNotifications({
      ...state.settings.notifications,
      [key]: !state.settings.notifications[key],
    });
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const check = validateBackupPayload(parsed);
        if (!check.valid || !check.state) {
          setRestoreError(check.error || 'Invalid backup file.');
          return;
        }
        onRestoreState(check.state);
        onNotify('Backup restored successfully.');
      } catch {
        setRestoreError('Could not read backup file. Ensure it is a valid MoneyNest (or SalaryPulse) JSON backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Profile */}
      <section className="sp-card p-5" aria-label="Your profile">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div className="sm:w-40 shrink-0 flex flex-col items-center">
            <AvatarPicker
              photo={profile?.photo}
              name={profile?.name}
              idPrefix="settings-avatar"
              onChange={(photo) => onUpdateProfile({ photo })}
            />
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white text-center break-words max-w-full">
              {profile?.name ?? 'Your profile'}
            </p>
            {profile?.dob && <p className="text-xs text-slate-500 dark:text-teal-400">{ageOn(profile.dob)} years</p>}
          </div>
          <div className="flex-1 min-w-0 space-y-3">
            {(
              [
                ['settings-profile-name', 'Name', profileName, setProfileName, 'text', profileErrors.nameError, { maxLength: NAME_MAX, autoCapitalize: 'words' }],
                ['settings-profile-dob', 'Date of birth', profileDob, setProfileDob, 'date', profileErrors.dobError, {}],
                ['settings-profile-mobile', 'Mobile number (optional)', profileMobile, setProfileMobile, 'tel', profileErrors.mobileError, { inputMode: 'tel', maxLength: 16, placeholder: '10-digit mobile' }],
                ['settings-profile-email', 'Email (optional)', profileEmail, setProfileEmail, 'email', profileErrors.emailError, { inputMode: 'email', maxLength: 80, placeholder: 'you@example.com', autoCapitalize: 'none' }],
              ] as Array<[string, string, string, (v: string) => void, string, string | undefined, Record<string, unknown>]>
            ).map(([id, label, value, set, type, err, extra]) => (
              <div key={id}>
                <label htmlFor={id} className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
                  {label}
                </label>
                <input
                  id={id}
                  type={type}
                  value={value}
                  onChange={(e) => {
                    set(e.target.value);
                    if (err) setProfileErrors({});
                  }}
                  {...extra}
                  className="w-full h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
                {err && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {err}
                  </p>
                )}
              </div>
            ))}
            <p className="text-[11px] text-slate-400 dark:text-teal-500">
              Mobile and email are kept only on this phone for later use. They are not shown anywhere in the app.
            </p>
            {profileDirty && (
              <button
                type="button"
                onClick={saveProfile}
                className="sp-pressable min-h-[42px] px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Save profile
              </button>
            )}
          </div>
        </div>
      </section>

      <AiSettingsCard ai={state.settings.ai} onUpdateAi={onUpdateAi} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Salary & Appearance */}
        <section className="lg:col-span-6 sp-card p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Salary &amp; Cycle Configuration
              </h2>
              <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-0.5">
                Current take-home salary and monthly budget plan
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSalaryModal}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-emerald-600 dark:bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 transition whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Configure</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-teal-900/50 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-teal-300/70">Monthly Salary</p>
              <p className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5">
                {formatINR(state.settings.monthlySalary)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-teal-300/70">Salary Payment Day</p>
              <p className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5">
                {state.settings.monthlySalary > 0
                  ? `Day ${state.settings.salaryPaymentDay} of month`
                  : 'Not set'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-teal-300/70">Savings / Bills / Daily</p>
              <p className="font-mono-num text-xs font-semibold text-slate-800 dark:text-teal-100 mt-1">
                {formatINR(state.settings.budgetAllocation.savings)} · {formatINR(state.settings.budgetAllocation.bills)} ·{' '}
                {formatINR(state.settings.budgetAllocation.daily)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-teal-300/70">Salary History</p>
              <p className="font-mono-num text-xs font-semibold text-slate-800 dark:text-teal-100 mt-1">
                {state.salaryRecords.length} recorded months
              </p>
            </div>
          </div>

          {/* Theme Switcher */}
          <div className="pt-4 border-t border-slate-100 dark:border-teal-900/50">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2.5">
              Appearance Theme
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onThemeChange('light')}
                aria-pressed={state.settings.theme === 'light'}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition ${
                  state.settings.theme === 'light'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 dark:bg-surface-2-dark text-slate-700 dark:text-teal-200 border-slate-200 dark:border-teal-800'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Light Theme</span>
              </button>
              <button
                type="button"
                onClick={() => onThemeChange('dark')}
                aria-pressed={state.settings.theme === 'dark'}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition ${
                  state.settings.theme === 'dark'
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-slate-50 dark:bg-surface-2-dark text-slate-700 dark:text-teal-200 border-slate-200 dark:border-teal-800'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark Theme</span>
              </button>
            </div>
          </div>
        </section>

        {/* Security & PIN App Lock */}
        <section className="lg:col-span-6 sp-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                App Lock &amp; Device Privacy
              </h2>
              <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-0.5">
                Protect offline records with a 4-digit PIN. Never stores bank passwords, UPI PINs, or OTPs.
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          {state.settings.pinEnabled && state.settings.pinHash ? (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 px-4 py-3">
                <div className="text-xs">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-300">App PIN Lock is Active</p>
                  <p className="text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                    Stored as a one-way SHA-256 hash locally on this device.
                  </p>
                </div>
                <Lock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onLockNow}
                  className="min-h-[44px] px-4 rounded-full bg-emerald-600 dark:bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 dark:hover:bg-emerald-700 transition"
                >
                  Lock App Now
                </button>
                <button
                  type="button"
                  onClick={handleDisablePin}
                  className="min-h-[44px] px-4 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                >
                  Disable PIN
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSavePin} noValidate className="space-y-3 pt-1">
              {pinError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {pinError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pin-new" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                    4-Digit PIN
                  </label>
                  <input
                    id="pin-new"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      if (pinError) setPinError('');
                    }}
                    className="w-full h-11 rounded-xl sp-field px-3.5 text-base font-mono-num tracking-widest text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                  />
                </div>
                <div>
                  <label htmlFor="pin-confirm" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                    Confirm PIN
                  </label>
                  <input
                    id="pin-confirm"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    value={pinConfirm}
                    onChange={(e) => {
                      setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4));
                      if (pinError) setPinError('');
                    }}
                    className="w-full h-11 rounded-xl sp-field px-3.5 text-base font-mono-num tracking-widest text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-full bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition"
              >
                Enable 4-Digit PIN Lock
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Local Notifications + Export/Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 sp-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-48">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Notifications &amp; Alerts
              </h2>
              <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-0.5">
                Phone notifications for budgets, bills, salary and bank SMS
              </p>
            </div>
            <button
              type="button"
              onClick={onEnableDevicePush}
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                state.settings.notifications.browserPushEnabled
                  ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-teal-800 text-slate-700 dark:text-teal-200 hover:bg-slate-100 dark:hover:bg-teal-950'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {state.settings.notifications.browserPushEnabled
                  ? 'Push Alerts Active'
                  : 'Enable Device Push'}
              </span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
            {(
              [
                ['salaryReceived', 'Salary received, payday & cycle reminders'],
                ['dailyLimitExceeded', 'Daily spending limit exceeded warning'],
                ['unusualSpending', 'Unusually high spending alerts'],
                ['expenseAdded', 'New expense added confirmations'],
                ['budgetThresholds', 'Budget utilization alerts (75% & 90%)'],
                ['monthlyBudgetExceeded', 'Monthly budget 100% exceeded alert'],
                ['savingsProgress', 'Savings target, milestones & reminders'],
                ['upcomingBills', 'Upcoming, due today & overdue bill alerts'],
                ['smsAlerts', 'Smart Bank SMS debit, approval & refund alerts'],
              ] as Array<[keyof NotificationSettings, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-4 py-2.5 cursor-pointer text-sm text-slate-800 dark:text-teal-100"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(state.settings.notifications[key])}
                  onChange={() => handleToggleNotif(key)}
                  className="sp-switch shrink-0"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Data Export, Backup & Restore */}
        <section className="lg:col-span-6 sp-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Local Backup, Restore &amp; Export
            </h2>
            <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-0.5">
              Zero cloud database — export spreadsheets or keep portable local JSON snapshots
            </p>
          </div>

          {restoreError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {restoreError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                exportExpensesCSV(state);
                onNotify('Expenses exported as CSV.');
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl sp-field px-4 text-sm font-semibold text-slate-800 dark:text-teal-100 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
            >
              <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportWorkbookExcel(state);
                onNotify('Full workbook exported as Excel (.xlsx).');
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl sp-field px-4 text-sm font-semibold text-slate-800 dark:text-teal-100 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Export Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportBackupJSON(state);
                onNotify('Local JSON backup downloaded.');
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl sp-field px-4 text-sm font-semibold text-slate-800 dark:text-teal-100 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
            >
              <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl sp-field px-4 text-sm font-semibold text-slate-800 dark:text-teal-100 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
            >
              <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Restore Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileRestore}
              className="hidden"
              aria-label="Upload JSON backup file"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-teal-900/50 flex flex-wrap items-center justify-between gap-3">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear All Local Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">Clear all local records?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoData();
                    setConfirmReset(false);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-teal-800 text-xs font-medium text-slate-600 dark:text-teal-200"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Salary History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-12 sp-card p-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">
            Previous Months&apos; Salary Records
          </h2>
          {state.salaryRecords.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 dark:text-teal-200/70">
              No salary records yet. Tap Configure above to enter your monthly salary.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
              {state.salaryRecords.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{formatMonthLabel(rec.monthKey)}</span>
                    <span className="mx-2 text-slate-300 dark:text-teal-700">·</span>
                    <span className="text-xs text-slate-500 dark:text-teal-300/70">{rec.note || 'Monthly salary'}</span>
                  </div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-emerald-300">
                    {formatINR(rec.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
