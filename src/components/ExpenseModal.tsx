import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BILL_CATEGORIES,
  Expense,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../types/finance';
import { toDateISO, validatePositiveAmount } from '../utils/finance';

interface ExpenseModalProps {
  isOpen: boolean;
  editingExpense: Expense | null;
  onClose: () => void;
  onSave: (expenseData: Omit<Expense, 'id' | 'createdAt'>, existingId?: string) => void;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  editingExpense,
  onClose,
  onSave,
}) => {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [date, setDate] = useState(toDateISO(new Date()));
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [bucket, setBucket] = useState<'daily' | 'bills'>('daily');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingExpense) {
      setAmount(String(editingExpense.amount));
      setCategory(editingExpense.category);
      setDate(editingExpense.date);
      setDescription(editingExpense.description);
      setPaymentMethod(editingExpense.paymentMethod);
      setBucket(
        editingExpense.bucket ?? (BILL_CATEGORIES.includes(editingExpense.category) ? 'bills' : 'daily')
      );
      setError('');
    } else {
      setAmount('');
      setCategory('Food');
      setDate(toDateISO(new Date()));
      setDescription('');
      setPaymentMethod('UPI');
      setBucket('daily');
      setError('');
    }
  }, [isOpen, editingExpense]);

  if (!isOpen) return null;

  const handleCategoryChange = (nextCat: ExpenseCategory) => {
    setCategory(nextCat);
    setBucket(BILL_CATEGORIES.includes(nextCat) ? 'bills' : 'daily');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCheck = validatePositiveAmount(amount);
    if (!amountCheck.valid) {
      setError(amountCheck.error || 'Enter a valid positive amount.');
      return;
    }
    if (!date) {
      setError('Select an expense date.');
      return;
    }
    const cleanDesc = description.trim();
    if (!cleanDesc) {
      setError('Add a short description for this expense.');
      return;
    }

    onSave(
      {
        amount: amountCheck.value,
        category,
        date,
        description: cleanDesc,
        paymentMethod,
        bucket,
        billId: editingExpense?.billId,
      },
      editingExpense?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-surface-dark shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-teal-800 rounded-full mx-auto mt-3" />
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100 dark:border-teal-900/50">
          <h2 id="expense-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
            {editingExpense ? 'Edit Expense' : 'Add Expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense form"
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

          <div>
            <label htmlFor="expense-amount" className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-1.5">
              Amount (₹)
            </label>
            <input
              id="expense-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="e.g. 450"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (error) setError('');
              }}
              className="w-full h-12 rounded-xl sp-field px-4 text-lg font-semibold font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="expense-category" className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-1.5">
                Category
              </label>
              <select
                id="expense-category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as ExpenseCategory)}
                className="w-full h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="expense-date" className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-1.5">
                Date
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 rounded-xl sp-field px-3.5 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="expense-description" className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-1.5">
              Description
            </label>
            <input
              id="expense-description"
              type="text"
              maxLength={120}
              placeholder="e.g. Lunch thali, Metro card, Electricity bill"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError('');
              }}
              className="w-full h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-2">
              Payment Method
            </span>
            <div className="grid grid-cols-4 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`min-h-[44px] rounded-xl text-sm font-medium transition border whitespace-nowrap ${
                    paymentMethod === pm
                      ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-600 dark:border-emerald-500'
                      : 'bg-slate-50 dark:bg-surface-2-dark text-slate-700 dark:text-teal-200 border-slate-200 dark:border-teal-900 hover:bg-slate-100 dark:hover:bg-teal-950'
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-teal-100 mb-2">
              Budget Bucket
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBucket('daily')}
                className={`min-h-[44px] rounded-xl text-sm font-medium transition border ${
                  bucket === 'daily'
                    ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-600 dark:border-emerald-500'
                    : 'bg-slate-50 dark:bg-surface-2-dark text-slate-700 dark:text-teal-200 border-slate-200 dark:border-teal-900'
                }`}
              >
                Daily Expenses
              </button>
              <button
                type="button"
                onClick={() => setBucket('bills')}
                className={`min-h-[44px] rounded-xl text-sm font-medium transition border ${
                  bucket === 'bills'
                    ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-600 dark:border-emerald-500'
                    : 'bg-slate-50 dark:bg-surface-2-dark text-slate-700 dark:text-teal-200 border-slate-200 dark:border-teal-900'
                }`}
              >
                Bills &amp; Fixed
              </button>
            </div>
          </div>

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
              {editingExpense ? 'Save Changes' : 'Add Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
