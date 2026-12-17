import type { AppState, Expense, IncomeSource, PaymentMethod } from '../types/finance';
import { PAYMENT_METHODS } from '../types/finance';
import { getExpenseBucket, toDateISO } from './finance';

export interface MonthInsights {
  monthKey: string;
  daysInMonth: number;
  /** Days of the month that have passed (all days for past months) */
  daysElapsed: number;
  daily: Array<{ day: number; date: string; label: string; spent: number }>;
  totalSpent: number;
  avgPerDay: number;
  biggestDay: { date: string; amount: number } | null;
  noSpendDays: number;
  transactions: number;
  avgTransaction: number;
  byPayment: Array<{ method: PaymentMethod; amount: number; count: number; pct: number }>;
  byWeekday: Array<{ label: string; amount: number; avg: number }>;
  topExpenses: Expense[];
  bucket: {
    bills: { spent: number; budget: number };
    daily: { spent: number; budget: number };
  };
  income: {
    salary: number;
    other: number;
    total: number;
    bySource: Array<{ source: IncomeSource | 'salary'; amount: number }>;
  };
  saved: number;
  savingsRate: number;
  /** Income left after spending and saving (can be negative) */
  left: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function computeMonthInsights(state: AppState, monthKey: string, today: Date = new Date()): MonthInsights {
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const todayKey = toDateISO(today).slice(0, 7);
  const daysElapsed =
    monthKey < todayKey ? daysInMonth : monthKey === todayKey ? Math.min(daysInMonth, today.getDate()) : 0;

  const expenses = state.expenses.filter((e) => e.date.startsWith(monthKey));
  const totalSpent = expenses.reduce((s, e) => s + e.amount, 0);

  // Daily totals
  const byDate = new Map<string, number>();
  for (const e of expenses) byDate.set(e.date, (byDate.get(e.date) || 0) + e.amount);
  const daily = Array.from({ length: daysInMonth }, (_, i) => {
    const date = `${monthKey}-${String(i + 1).padStart(2, '0')}`;
    return { day: i + 1, date, label: String(i + 1), spent: byDate.get(date) || 0 };
  });
  let biggestDay: MonthInsights['biggestDay'] = null;
  for (const d of daily) if (d.spent > 0 && (!biggestDay || d.spent > biggestDay.amount)) biggestDay = { date: d.date, amount: d.spent };
  const noSpendDays = daily.slice(0, daysElapsed).filter((d) => d.spent === 0).length;

  // Payment methods
  const pm = new Map<PaymentMethod, { amount: number; count: number }>();
  for (const e of expenses) {
    const cur = pm.get(e.paymentMethod) || { amount: 0, count: 0 };
    cur.amount += e.amount;
    cur.count += 1;
    pm.set(e.paymentMethod, cur);
  }
  const byPayment = PAYMENT_METHODS.map((method) => {
    const v = pm.get(method) || { amount: 0, count: 0 };
    return { method, ...v, pct: totalSpent > 0 ? (v.amount / totalSpent) * 100 : 0 };
  }).sort((a, b) => b.amount - a.amount);

  // Weekday pattern (Mon first). Average = total / number of that weekday that have passed.
  const wkTotals = new Array(7).fill(0);
  const wkCounts = new Array(7).fill(0);
  for (let d = 1; d <= daysElapsed; d++) wkCounts[(new Date(y, m - 1, d).getDay() + 6) % 7] += 1;
  for (const e of expenses) {
    const dt = new Date(Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)) - 1, Number(e.date.slice(8, 10)));
    wkTotals[(dt.getDay() + 6) % 7] += e.amount;
  }
  const byWeekday = WEEKDAYS.map((label, i) => ({
    label,
    amount: wkTotals[i],
    avg: wkCounts[i] > 0 ? wkTotals[i] / wkCounts[i] : 0,
  }));

  const topExpenses = [...expenses].sort((a, b) => b.amount - a.amount).slice(0, 5);

  // Budget buckets
  let billsSpent = 0;
  let dailySpent = 0;
  for (const e of expenses) {
    if (getExpenseBucket(e.category, e.bucket) === 'bills') billsSpent += e.amount;
    else dailySpent += e.amount;
  }

  // Income
  const salaryRec = state.salaryRecords.find((r) => r.monthKey === monthKey);
  const salary = salaryRec ? salaryRec.amount : expenses.length > 0 || monthKey === todayKey ? state.settings.monthlySalary : 0;
  const incomes = (state.incomes ?? []).filter((i) => i.date.startsWith(monthKey));
  const srcMap = new Map<IncomeSource, number>();
  for (const i of incomes) srcMap.set(i.source, (srcMap.get(i.source) || 0) + i.amount);
  const other = incomes.reduce((s, i) => s + i.amount, 0);
  const bySource: MonthInsights['income']['bySource'] = [
    ...(salary > 0 ? [{ source: 'salary' as const, amount: salary }] : []),
    ...Array.from(srcMap.entries())
      .map(([source, amount]) => ({ source, amount }))
      .sort((a, b) => b.amount - a.amount),
  ];
  const totalIncome = salary + other;

  const saved = state.savingsContributions
    .filter((s) => s.monthKey === monthKey || s.date.startsWith(monthKey))
    .reduce((acc, s, idx, arr) => (arr.findIndex((x) => x.id === s.id) === idx ? acc + s.amount : acc), 0);

  return {
    monthKey,
    daysInMonth,
    daysElapsed,
    daily,
    totalSpent,
    avgPerDay: daysElapsed > 0 ? totalSpent / daysElapsed : 0,
    biggestDay,
    noSpendDays,
    transactions: expenses.length,
    avgTransaction: expenses.length > 0 ? totalSpent / expenses.length : 0,
    byPayment,
    byWeekday,
    topExpenses,
    bucket: {
      bills: { spent: billsSpent, budget: state.settings.budgetAllocation.bills },
      daily: { spent: dailySpent, budget: state.settings.budgetAllocation.daily },
    },
    income: { salary, other, total: totalIncome, bySource },
    saved,
    savingsRate: totalIncome > 0 ? (saved / totalIncome) * 100 : 0,
    left: totalIncome - totalSpent - saved,
  };
}
