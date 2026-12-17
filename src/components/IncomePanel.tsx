import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  Banknote,
  Gift,
  Landmark,
  MessageSquareText,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  AppState,
  IncomeEntry,
  IncomeSource,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../types/finance';
import {
  computeCycleMetrics,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  toDateISO,
  validatePositiveAmount,
} from '../utils/finance';

interface IncomePanelProps {
  state: AppState;
  onAddIncome: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => void;
  onDeleteIncome: (id: string) => void;
  onOpenSms: () => void;
}

export const INCOME_SOURCES: Array<{ id: IncomeSource; label: string }> = [
  { id: 'transfer', label: 'Money received (UPI / bank)' },
  { id: 'refund', label: 'Refund' },
  { id: 'cashback', label: 'Cashback / reward' },
  { id: 'bonus', label: 'Bonus / incentive' },
  { id: 'interest', label: 'Interest' },
  { id: 'other', label: 'Other income' },
];

const SOURCE_ICON: Record<IncomeSource, React.ComponentType<{ className?: string }>> = {
  transfer: ArrowDownLeft,
  refund: RotateCcw,
  cashback: Gift,
  bonus: Sparkles,
  interest: Landmark,
  other: Banknote,
};

const sourceLabel = (s: IncomeSource) => INCOME_SOURCES.find((x) => x.id === s)?.label ?? 'Other income';

export const IncomePanel: React.FC<IncomePanelProps> = ({ state, onAddIncome, onDeleteIncome, onOpenSms }) => {
  const metrics = useMemo(() => computeCycleMetrics(state), [state]);
  const pendingCredits = state.smsTransactions.filter(
    (s) => s.status === 'pending_approval' && (s.kind === 'credit' || s.kind === 'refund')
  ).length;

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toDateISO(new Date()));
  const [description, setDescription] = useState('');
  const [source, setSource] = useState<IncomeSource>('transfer');
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [error, setError] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...state.incomes].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date))),
    [state.incomes]
  );
  const cycleIds = new Set(metrics.cycleIncomes.map((i) => i.id));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePositiveAmount(amount);
    if (!check.valid) {
      setError(check.error ?? 'Enter a valid amount.');
      return;
    }
    if (!date) {
      setError('Choose a date.');
      return;
    }
    onAddIncome({
      amount: check.value,
      date,
      description: description.trim() || sourceLabel(source),
      source,
      paymentMethod: method,
    });
    setAmount('');
    setDescription('');
    setError(null);
  };

  return (
    <div className="space-y-4">
      {/* Summary */}
      <section aria-label="Income this cycle" className="sp-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Income this cycle</h2>
            <p className="text-xs text-slate-500 dark:text-teal-400 mt-0.5">{formatMonthLabel(metrics.cycle.cycleKey)}</p>
          </div>
          <span className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-400/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Wallet className="w-5 h-5" />
          </span>
        </div>
        <p data-testid="total-income-value" className="mt-3 text-3xl font-bold font-mono-num text-slate-900 dark:text-white">
          {formatINR(metrics.totalIncome)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-slate-50 dark:bg-white/5 px-3 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-teal-400">Salary</p>
            <p className="text-[15px] font-semibold font-mono-num text-slate-900 dark:text-white">{formatINR(metrics.monthlyIncome)}</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-400/10 px-3 py-2.5">
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Other income</p>
            <p data-testid="other-income-value" className="text-[15px] font-semibold font-mono-num text-emerald-700 dark:text-emerald-300">
              +{formatINR(metrics.otherIncome)}
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-teal-400 leading-relaxed">
          Money you receive is added to your available balance. Bank credit SMS appear in the SMS tab — tap “Add to
          Income” there, or add income by hand below.
        </p>
        {pendingCredits > 0 && (
          <button
            type="button"
            onClick={onOpenSms}
            className="sp-pressable mt-3 w-full min-h-[44px] rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <MessageSquareText className="w-4 h-4" />
            {pendingCredits} bank credit{pendingCredits === 1 ? '' : 's'} waiting — review
          </button>
        )}
      </section>

      {/* Add income */}
      <section aria-label="Add income" className="sp-card p-5">
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white mb-3">Add income</h2>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="income-amount" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
                Amount (₹)
              </label>
              <input
                id="income-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 2000"
                className="w-full h-11 rounded-xl sp-field px-3.5 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
            <div>
              <label htmlFor="income-date" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
                Date
              </label>
              <input
                id="income-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 rounded-xl sp-field px-3 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
          </div>
          <div>
            <label htmlFor="income-source" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
              Type
            </label>
            <select
              id="income-source"
              value={source}
              onChange={(e) => setSource(e.target.value as IncomeSource)}
              className="w-full h-11 rounded-xl sp-field px-3 text-sm text-slate-900 dark:text-white focus:outline-none"
            >
              {INCOME_SOURCES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <label htmlFor="income-description" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
                From / note
              </label>
              <input
                id="income-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Friend returned money"
                maxLength={60}
                className="w-full h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
            <div>
              <label htmlFor="income-method" className="block text-xs font-medium text-slate-600 dark:text-teal-200 mb-1">
                Via
              </label>
              <select
                id="income-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="h-11 rounded-xl sp-field px-3 text-sm text-slate-900 dark:text-white focus:outline-none"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="sp-pressable w-full min-h-[46px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Income
          </button>
        </form>
      </section>

      {/* List */}
      <section aria-label="Income history" className="sp-card p-5">
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Money received</h2>
        <p className="text-xs text-slate-500 dark:text-teal-400 mt-0.5 mb-3">Other income (salary is set in Edit Salary &amp; Plan)</p>
        {sorted.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-teal-400">No income added yet.</p>
        ) : (
          <ul className="-mx-2">
            {sorted.map((inc) => {
              const Icon = SOURCE_ICON[inc.source] ?? Banknote;
              return (
                <li key={inc.id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
                  <span className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-400/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{inc.description}</p>
                    <p className="text-[11px] text-slate-500 dark:text-teal-400 truncate">
                      {sourceLabel(inc.source)} · {inc.paymentMethod} · {formatShortDate(inc.date)}
                      {inc.smsId ? ' · from SMS' : ''}
                      {!cycleIds.has(inc.id) ? ' · earlier cycle' : ''}
                    </p>
                  </div>
                  <span className="text-sm font-semibold font-mono-num text-emerald-600 dark:text-emerald-400 shrink-0">
                    +{formatINR(inc.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteIncome(inc.id)}
                    aria-label={`Delete income ${inc.description}`}
                    className="sp-pressable w-9 h-9 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
