import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BudgetAllocation, SalaryRecord } from '../types/finance';
import {
  formatINR,
  formatMonthLabel,
  validateNonNegativeAmount,
  validatePositiveAmount,
} from '../utils/finance';

interface SalaryBudgetModalProps {
  isOpen: boolean;
  monthlySalary: number;
  salaryPaymentDay: number;
  budgetAllocation: BudgetAllocation;
  salaryRecords: SalaryRecord[];
  onClose: () => void;
  onSave: (payload: {
    monthlySalary: number;
    salaryPaymentDay: number;
    budgetAllocation: BudgetAllocation;
    note?: string;
  }) => void;
}

export const SalaryBudgetModal: React.FC<SalaryBudgetModalProps> = ({
  isOpen,
  monthlySalary,
  salaryPaymentDay,
  budgetAllocation,
  salaryRecords,
  onClose,
  onSave,
}) => {
  const [salaryInput, setSalaryInput] = useState(monthlySalary > 0 ? String(monthlySalary) : '');
  const [payDay, setPayDay] = useState(monthlySalary > 0 ? String(salaryPaymentDay) : '');
  const [savingsAlloc, setSavingsAlloc] = useState(budgetAllocation.savings > 0 ? String(budgetAllocation.savings) : '');
  const [billsAlloc, setBillsAlloc] = useState(budgetAllocation.bills > 0 ? String(budgetAllocation.bills) : '');
  const [dailyAlloc, setDailyAlloc] = useState(budgetAllocation.daily > 0 ? String(budgetAllocation.daily) : '');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSalaryInput(monthlySalary > 0 ? String(monthlySalary) : '');
    setPayDay(monthlySalary > 0 ? String(salaryPaymentDay) : '');
    setSavingsAlloc(budgetAllocation.savings > 0 ? String(budgetAllocation.savings) : '');
    setBillsAlloc(budgetAllocation.bills > 0 ? String(budgetAllocation.bills) : '');
    setDailyAlloc(budgetAllocation.daily > 0 ? String(budgetAllocation.daily) : '');
    setNote('');
    setError('');
  }, [isOpen, monthlySalary, salaryPaymentDay, budgetAllocation]);

  if (!isOpen) return null;

  const parsedSalary = Number(salaryInput) || 0;
  const parsedSavings = Number(savingsAlloc) || 0;
  const parsedBills = Number(billsAlloc) || 0;
  const parsedDaily = Number(dailyAlloc) || 0;
  const totalAllocated = parsedSavings + parsedBills + parsedDaily;
  const unallocated = parsedSalary - totalAllocated;

  const handleAutoBalanceDaily = () => {
    const remaining = Math.max(0, parsedSalary - parsedSavings - parsedBills);
    setDailyAlloc(remaining > 0 ? String(Math.round(remaining)) : '');
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const salCheck = validatePositiveAmount(salaryInput);
    if (!salCheck.valid) {
      setError(salCheck.error || 'Enter a valid monthly salary.');
      return;
    }
    const dayNum = Math.round(Number(payDay));
    if (!payDay.trim() || !Number.isFinite(dayNum) || dayNum < 1 || dayNum > 28) {
      setError('Salary payment day must be between 1 and 28.');
      return;
    }
    const savCheck = validateNonNegativeAmount(savingsAlloc.trim() === '' ? '0' : savingsAlloc);
    const billsCheck = validateNonNegativeAmount(billsAlloc.trim() === '' ? '0' : billsAlloc);
    const dailyCheck = validateNonNegativeAmount(dailyAlloc.trim() === '' ? '0' : dailyAlloc);
    if (!savCheck.valid || !billsCheck.valid || !dailyCheck.valid) {
      setError('Budget allocations cannot be negative or invalid.');
      return;
    }
    if (savCheck.value + billsCheck.value + dailyCheck.value > salCheck.value) {
      setError('Total allocated budget cannot exceed your monthly take-home salary.');
      return;
    }

    onSave({
      monthlySalary: salCheck.value,
      salaryPaymentDay: dayNum,
      budgetAllocation: {
        savings: savCheck.value,
        bills: billsCheck.value,
        daily: dailyCheck.value,
      },
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="salary-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-surface-dark shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-teal-800 rounded-full mx-auto mt-3" />
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100 dark:border-teal-900/50">
          <h2 id="salary-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
            Salary &amp; Monthly Budget Plan
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close salary and budget planner"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-teal-950"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 font-medium"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="salary-amount" className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-1.5">
                Monthly Take-Home Salary (₹)
              </label>
              <input
                id="salary-amount"
                type="number"
                min="1"
                step="100"
                value={salaryInput}
                onChange={(e) => {
                  setSalaryInput(e.target.value);
                  if (error) setError('');
                }}
                className="w-full h-11 rounded-xl sp-field px-3.5 text-base font-semibold font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>

            <div>
              <label htmlFor="salary-payday" className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-1.5">
                Salary Payment Date (Day 1–28)
              </label>
              <input
                id="salary-payday"
                type="number"
                min="1"
                max="28"
                value={payDay}
                onChange={(e) => setPayDay(e.target.value)}
                className="w-full h-11 rounded-xl sp-field px-3.5 text-base font-semibold font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-teal-900/50">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Divide Monthly Salary
              </h3>
              <button
                type="button"
                onClick={handleAutoBalanceDaily}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline min-h-[36px] px-2"
              >
                Auto-fill Daily Remainder
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="alloc-savings" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Savings (₹)
                </label>
                <input
                  id="alloc-savings"
                  type="number"
                  min="0"
                  value={savingsAlloc}
                  onChange={(e) => setSavingsAlloc(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3 text-sm font-semibold font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="alloc-bills" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Bills &amp; Fixed (₹)
                </label>
                <input
                  id="alloc-bills"
                  type="number"
                  min="0"
                  value={billsAlloc}
                  onChange={(e) => setBillsAlloc(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3 text-sm font-semibold font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="alloc-daily" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Daily Expenses (₹)
                </label>
                <input
                  id="alloc-daily"
                  type="number"
                  min="0"
                  value={dailyAlloc}
                  onChange={(e) => setDailyAlloc(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3 text-sm font-semibold font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-teal-200/80">
              <span>
                Allocated: <strong className="font-mono-num text-slate-900 dark:text-white">{formatINR(totalAllocated)}</strong> of{' '}
                <strong className="font-mono-num text-slate-900 dark:text-white">{formatINR(parsedSalary)}</strong>
              </span>
              <span className={`font-mono-num font-semibold ${unallocated < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                {unallocated < 0 ? `Over by ${formatINR(Math.abs(unallocated))}` : `Unallocated: ${formatINR(unallocated)}`}
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="salary-note" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
              Revision Note (Optional)
            </label>
            <input
              id="salary-note"
              type="text"
              placeholder="e.g. Annual increment or bonus adjustment"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full h-10 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
            />
          </div>

          {salaryRecords.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-teal-900/50">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-teal-300/70 mb-2">
                Previous Months&apos; Salary Records
              </h3>
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-teal-900/50">
                {salaryRecords.slice(0, 6).map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-white">{formatMonthLabel(rec.monthKey)}</span>
                      <span className="mx-2 text-slate-300 dark:text-teal-700">·</span>
                      <span className="text-xs text-slate-500 dark:text-teal-300/70">{rec.note || 'Monthly salary'}</span>
                    </div>
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-emerald-300">
                      {formatINR(rec.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-teal-800 text-sm font-medium text-slate-700 dark:text-teal-200 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 rounded-full bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.98] transition"
            >
              Save Plan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
