import {
  AppState,
  BILL_CATEGORIES,
  BudgetAllocation,
  DerivedAlert,
  Expense,
  ExpenseCategory,
  IncomeEntry,
  RecurringBill,
  SavingsContribution,
} from '../types/finance';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNegative = safe < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(Math.abs(safe)));
  return `${isNegative ? '-' : ''}₹${formatted}`;
}

export function formatINRDecimal(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNegative = safe < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${isNegative ? '-' : ''}₹${formatted}`;
}

export function formatCompactINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return formatINR(safe);
}

export function toDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function formatShortDate(dateStr: string): string {
  const dt = parseDateISO(dateStr);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function validatePositiveAmount(raw: string | number): { valid: boolean; value: number; error?: string } {
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num)) {
    return { valid: false, value: 0, error: 'Enter a valid numeric amount.' };
  }
  if (num <= 0) {
    return { valid: false, value: 0, error: 'Amount must be greater than ₹0.' };
  }
  if (num > 100000000) {
    return { valid: false, value: 0, error: 'Amount exceeds supported limit.' };
  }
  return { valid: true, value: Math.round(num * 100) / 100 };
}

export function validateNonNegativeAmount(raw: string | number): { valid: boolean; value: number; error?: string } {
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num)) {
    return { valid: false, value: 0, error: 'Enter a valid numeric amount.' };
  }
  if (num < 0) {
    return { valid: false, value: 0, error: 'Amount cannot be negative.' };
  }
  if (num > 100000000) {
    return { valid: false, value: 0, error: 'Amount exceeds supported limit.' };
  }
  return { valid: true, value: Math.round(num * 100) / 100 };
}

export function getExpenseBucket(category: ExpenseCategory, explicitBucket?: 'bills' | 'daily'): 'bills' | 'daily' {
  if (explicitBucket) return explicitBucket;
  return BILL_CATEGORIES.includes(category) ? 'bills' : 'daily';
}

export interface SalaryCycleWindow {
  cycleKey: string; // YYYY-MM of cycle start
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive last day of cycle)
  nextPayday: string; // YYYY-MM-DD
  totalDays: number;
  elapsedDays: number;
  remainingDays: number; // Days remaining including today (>= 1)
  daysUntilNextSalary: number; // Whole days until next payday
}

function clampDay(year: number, monthIndex: number, day: number): Date {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(Math.max(1, day), lastDay));
}

export function getSalaryCycleWindow(referenceDate: Date, paymentDay: number): SalaryCycleWindow {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const safeDay = Math.min(28, Math.max(1, Math.round(paymentDay || 1)));

  let cycleStart: Date;
  let nextPayday: Date;

  if (today.getDate() >= safeDay) {
    cycleStart = clampDay(today.getFullYear(), today.getMonth(), safeDay);
    nextPayday = clampDay(today.getFullYear(), today.getMonth() + 1, safeDay);
  } else {
    cycleStart = clampDay(today.getFullYear(), today.getMonth() - 1, safeDay);
    nextPayday = clampDay(today.getFullYear(), today.getMonth(), safeDay);
  }

  const cycleEnd = new Date(nextPayday.getFullYear(), nextPayday.getMonth(), nextPayday.getDate() - 1);
  const msPerDay = 24 * 60 * 60 * 1000;
  const totalDays = Math.max(1, Math.round((nextPayday.getTime() - cycleStart.getTime()) / msPerDay));
  const daysUntilNextSalary = Math.max(0, Math.round((nextPayday.getTime() - today.getTime()) / msPerDay));
  const elapsedDays = Math.max(1, Math.round((today.getTime() - cycleStart.getTime()) / msPerDay) + 1);
  const remainingDays = Math.max(1, daysUntilNextSalary);

  return {
    cycleKey: toMonthKey(cycleStart),
    startDate: toDateISO(cycleStart),
    endDate: toDateISO(cycleEnd),
    nextPayday: toDateISO(nextPayday),
    totalDays,
    elapsedDays,
    remainingDays,
    daysUntilNextSalary,
  };
}

export function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}

export interface BucketSummary {
  bucket: 'savings' | 'bills' | 'daily';
  label: string;
  allocated: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  isExceeded: boolean;
}

export interface DailyLimitSummary {
  dailyBudgetAllocated: number;
  dailySpentInCycle: number;
  remainingDailyBudget: number;
  remainingDays: number;
  todayLimit: number;
  spentToday: number;
  remainingToday: number;
  isExceeded: boolean;
  exceededBy: number;
  utilizationPct: number;
}

export interface CycleMetrics {
  cycle: SalaryCycleWindow;
  monthlyIncome: number;
  /** Credits, refunds, bonus... received in this cycle (not the salary) */
  otherIncome: number;
  /** Salary + other income */
  totalIncome: number;
  totalExpenses: number;
  billsSpent: number;
  dailyExpensesSpent: number;
  savingsContributions: number;
  availableBalance: number;
  savingsPercentage: number;
  totalAllocatedBudget: number;
  overallBudgetUtilizationPct: number;
  buckets: {
    savings: BucketSummary;
    bills: BucketSummary;
    daily: BucketSummary;
  };
  dailyLimit: DailyLimitSummary;
  cycleExpenses: Expense[];
  cycleSavings: SavingsContribution[];
  cycleIncomes: IncomeEntry[];
}

export function getMonthlySalaryForKey(state: AppState, monthKey: string): number {
  const record = state.salaryRecords.find((r) => r.monthKey === monthKey);
  return record ? record.amount : state.settings.monthlySalary;
}

export function computeCycleMetrics(state: AppState, referenceDate: Date = new Date()): CycleMetrics {
  const cycle = getSalaryCycleWindow(referenceDate, state.settings.salaryPaymentDay);
  const todayISO = toDateISO(referenceDate);
  const monthlyIncome = getMonthlySalaryForKey(state, cycle.cycleKey);

  const cycleExpenses = state.expenses.filter((e) =>
    isDateInRange(e.date, cycle.startDate, cycle.endDate)
  );
  const cycleSavings = state.savingsContributions.filter(
    (s) => s.monthKey === cycle.cycleKey || isDateInRange(s.date, cycle.startDate, cycle.endDate)
  );

  // Deduplicate savings by id just in case
  const uniqueSavingsMap = new Map<string, SavingsContribution>();
  for (const s of cycleSavings) uniqueSavingsMap.set(s.id, s);
  const dedupedSavings = Array.from(uniqueSavingsMap.values());

  let totalExpenses = 0;
  let billsSpent = 0;
  let dailyExpensesSpent = 0;
  let spentTodayDaily = 0;
  let spentTodayTotal = 0;

  for (const exp of cycleExpenses) {
    totalExpenses += exp.amount;
    const bucket = getExpenseBucket(exp.category, exp.bucket);
    if (bucket === 'bills') {
      billsSpent += exp.amount;
    } else {
      dailyExpensesSpent += exp.amount;
      if (exp.date === todayISO) {
        spentTodayDaily += exp.amount;
      }
    }
    if (exp.date === todayISO) {
      spentTodayTotal += exp.amount;
    }
  }

  const savingsContributions = dedupedSavings.reduce((acc, item) => acc + item.amount, 0);

  const cycleIncomes = (state.incomes ?? []).filter((i) =>
    isDateInRange(i.date, cycle.startDate, cycle.endDate)
  );
  const otherIncome = cycleIncomes.reduce((acc, i) => acc + i.amount, 0);
  const totalIncome = monthlyIncome + otherIncome;

  // Formula 1: Available balance = Salary + other income - Total expenses - Savings contributions
  const availableBalance = totalIncome - totalExpenses - savingsContributions;

  // Formula 2: Savings percentage = (Total savings / Monthly income) * 100
  const savingsPercentage = monthlyIncome > 0 ? (savingsContributions / monthlyIncome) * 100 : 0;

  const alloc: BudgetAllocation = state.settings.budgetAllocation;
  const totalAllocatedBudget = alloc.savings + alloc.bills + alloc.daily;

  const makeBucket = (
    bucket: 'savings' | 'bills' | 'daily',
    label: string,
    allocated: number,
    spent: number
  ): BucketSummary => {
    const remaining = allocated - spent;
    const utilizationPct = allocated > 0 ? (spent / allocated) * 100 : 0;
    return {
      bucket,
      label,
      allocated,
      spent,
      remaining,
      utilizationPct,
      isExceeded: bucket !== 'savings' && spent > allocated,
    };
  };

  const buckets = {
    savings: makeBucket('savings', 'Savings', alloc.savings, savingsContributions),
    bills: makeBucket('bills', 'Bills & Fixed', alloc.bills, billsSpent),
    daily: makeBucket('daily', 'Daily Expenses', alloc.daily, dailyExpensesSpent),
  };

  const expenseBudgetTotal = alloc.bills + alloc.daily;
  const overallBudgetUtilizationPct =
    expenseBudgetTotal > 0 ? (totalExpenses / expenseBudgetTotal) * 100 : 0;

  // Formula 4: Daily spending limit = Remaining daily budget / Remaining days
  // Compute start-of-day remaining daily budget so today's limit stays stable throughout the day
  // while spentToday deducts cleanly from today's allowance (and equals Remaining / RemainingDays when spentToday === 0).
  const dailySpentBeforeToday = Math.max(0, dailyExpensesSpent - spentTodayDaily);
  const startOfDayRemainingDaily = Math.max(0, alloc.daily - dailySpentBeforeToday);
  const remainingDailyBudget = Math.max(0, alloc.daily - dailyExpensesSpent);
  const todayLimit = startOfDayRemainingDaily / Math.max(1, cycle.remainingDays);
  const remainingToday = todayLimit - spentTodayDaily;
  const isDailyExceeded = spentTodayDaily > todayLimit && spentTodayDaily > 0;
  const exceededBy = Math.max(0, spentTodayDaily - todayLimit);
  const dailyUtilPct = todayLimit > 0 ? (spentTodayDaily / todayLimit) * 100 : spentTodayDaily > 0 ? 100 : 0;

  const dailyLimit: DailyLimitSummary = {
    dailyBudgetAllocated: alloc.daily,
    dailySpentInCycle: dailyExpensesSpent,
    remainingDailyBudget,
    remainingDays: cycle.remainingDays,
    todayLimit,
    spentToday: spentTodayDaily,
    remainingToday,
    isExceeded: isDailyExceeded,
    exceededBy,
    utilizationPct: dailyUtilPct,
  };

  // Preserve spentTodayTotal unused warning check
  void spentTodayTotal;

  return {
    cycle,
    monthlyIncome,
    otherIncome,
    totalIncome,
    totalExpenses,
    billsSpent,
    dailyExpensesSpent,
    savingsContributions,
    availableBalance,
    savingsPercentage,
    totalAllocatedBudget,
    overallBudgetUtilizationPct,
    buckets,
    dailyLimit,
    cycleExpenses,
    cycleSavings: dedupedSavings,
    cycleIncomes,
  };
}

export function computeTotalAccumulatedSavings(state: AppState): number {
  const goalTotal = state.savingsGoals.reduce((acc, g) => acc + Math.max(0, g.savedAmount), 0);
  const unlinkedContributions = state.savingsContributions
    .filter((c) => !c.goalId)
    .reduce((acc, c) => acc + Math.max(0, c.amount), 0);
  return goalTotal + unlinkedContributions;
}

export function getBillDueStatus(bill: RecurringBill, referenceDate: Date, currentCycleKey: string): {
  isPaidThisCycle: boolean;
  dueDateISO: string;
  daysUntilDue: number;
  status: 'paid' | 'overdue' | 'due_soon' | 'upcoming';
} {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const dueDate = clampDay(today.getFullYear(), today.getMonth(), bill.dueDay);
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysUntilDue = Math.round((dueDate.getTime() - today.getTime()) / msPerDay);
  const isPaidThisCycle = bill.lastPaidMonthKey === currentCycleKey;

  let status: 'paid' | 'overdue' | 'due_soon' | 'upcoming' = 'upcoming';
  if (isPaidThisCycle) {
    status = 'paid';
  } else if (daysUntilDue < 0) {
    status = 'overdue';
  } else if (daysUntilDue <= bill.reminderDaysBefore) {
    status = 'due_soon';
  }

  return {
    isPaidThisCycle,
    dueDateISO: toDateISO(dueDate),
    daysUntilDue,
    status,
  };
}

export function isUnusuallyHighExpense(amount: number, metrics: CycleMetrics): boolean {
  const dailyThreshold = Math.max(metrics.dailyLimit.todayLimit * 2, 1500);
  const salaryThreshold = metrics.monthlyIncome > 0 ? metrics.monthlyIncome * 0.15 : 3000;
  return amount >= Math.min(dailyThreshold, salaryThreshold) && amount >= 1000;
}

export function generateDerivedAlerts(
  state: AppState,
  metrics: CycleMetrics,
  referenceDate: Date = new Date()
): DerivedAlert[] {
  const alerts: DerivedAlert[] = [];
  const todayISO = toDateISO(referenceDate);
  const prefs = state.settings.notifications;

  // 1. Daily limit exceeded
  if (prefs.dailyLimitExceeded && metrics.dailyLimit.isExceeded) {
    alerts.push({
      id: `daily-limit-${todayISO}`,
      type: 'daily_limit',
      category: 'expense',
      severity: 'danger',
      title: 'Spending Alert',
      message: `You have exceeded today's spending limit of ${formatINR(metrics.dailyLimit.todayLimit)} by ${formatINR(metrics.dailyLimit.exceededBy)}.`,
      date: todayISO,
    });
  }

  // 2. Budget threshold notifications (75%, 90%, 100%+)
  const utilPct = Math.round(metrics.overallBudgetUtilizationPct);
  if (prefs.monthlyBudgetExceeded && utilPct >= 100) {
    alerts.push({
      id: `budget-100-${metrics.cycle.cycleKey}`,
      type: 'budget',
      category: 'budget',
      severity: 'danger',
      title: 'Budget Alert',
      message: `Monthly expense budget exceeded — you have used ${utilPct}% (${formatINR(metrics.totalExpenses)}) of your planned expense budget.`,
      date: todayISO,
    });
  } else if (prefs.budgetThresholds && utilPct >= 90) {
    alerts.push({
      id: `budget-90-${metrics.cycle.cycleKey}`,
      type: 'budget',
      category: 'budget',
      severity: 'warning',
      title: 'Budget Alert',
      message: `You have used ${utilPct}% of your monthly budget. Keep remaining spending tight.`,
      date: todayISO,
    });
  } else if (prefs.budgetThresholds && utilPct >= 75) {
    alerts.push({
      id: `budget-75-${metrics.cycle.cycleKey}`,
      type: 'budget',
      category: 'budget',
      severity: 'info',
      title: 'Budget Alert',
      message: `You have used ${utilPct}% of your monthly budget with ${metrics.cycle.remainingDays} days remaining.`,
      date: todayISO,
    });
  }

  if (prefs.monthlyBudgetExceeded) {
    if (metrics.buckets.daily.isExceeded) {
      alerts.push({
        id: `budget-daily-${metrics.cycle.cycleKey}`,
        type: 'budget',
        category: 'expense',
        severity: 'warning',
        title: 'Daily Expense Budget Exceeded',
        message: `Daily expenses reached ${formatINR(metrics.buckets.daily.spent)} of your ${formatINR(metrics.buckets.daily.allocated)} allocation.`,
        date: todayISO,
      });
    }
    if (metrics.buckets.bills.isExceeded) {
      alerts.push({
        id: `budget-bills-${metrics.cycle.cycleKey}`,
        type: 'budget',
        category: 'budget',
        severity: 'warning',
        title: 'Bills Budget Exceeded',
        message: `Bills spending reached ${formatINR(metrics.buckets.bills.spent)} against ${formatINR(metrics.buckets.bills.allocated)} planned.`,
        date: todayISO,
      });
    }
    if (metrics.availableBalance < 0) {
      alerts.push({
        id: `budget-balance-${metrics.cycle.cycleKey}`,
        type: 'budget',
        category: 'budget',
        severity: 'danger',
        title: 'Available Balance Negative',
        message: `Combined expenses and savings exceed this month's take-home salary by ${formatINR(Math.abs(metrics.availableBalance))}.`,
        date: todayISO,
      });
    }
  }

  // 3. Pending Smart Bank SMS Approvals
  if (prefs.smsAlerts && state.settings.smsTracker.enabled) {
    const pendingCount = state.smsTransactions.filter((s) => s.status === 'pending_approval').length;
    if (pendingCount > 0) {
      alerts.push({
        id: `sms-pending-${pendingCount}`,
        type: 'sms',
        category: 'sms',
        severity: 'info',
        title: 'Transaction Approval',
        message:
          pendingCount === 1
            ? 'A new bank transaction is waiting for your confirmation.'
            : `${pendingCount} new bank transactions are waiting for your confirmation.`,
        date: todayISO,
      });
    }
  }

  // 4. Upcoming, Due Today, or Overdue bills
  if (prefs.upcomingBills) {
    for (const bill of state.recurringBills) {
      if (!bill.active) continue;
      const due = getBillDueStatus(bill, referenceDate, metrics.cycle.cycleKey);
      if (due.status === 'overdue') {
        alerts.push({
          id: `bill-overdue-${bill.id}-${metrics.cycle.cycleKey}`,
          type: 'bill',
          category: 'bill',
          severity: 'danger',
          title: 'Overdue Bill Reminder',
          message: `Your ${bill.name.toLowerCase()} of ${formatINR(bill.amount)} was due ${Math.abs(due.daysUntilDue)} day${Math.abs(due.daysUntilDue) === 1 ? '' : 's'} ago (${formatShortDate(due.dueDateISO)}).`,
          date: due.dueDateISO,
        });
      } else if (due.status === 'due_soon') {
        const timingLabel =
          due.daysUntilDue === 0
            ? 'due today'
            : due.daysUntilDue === 1
              ? 'due tomorrow'
              : `due in ${due.daysUntilDue} days (${formatShortDate(due.dueDateISO)})`;
        alerts.push({
          id: `bill-soon-${bill.id}-${metrics.cycle.cycleKey}`,
          type: 'bill',
          category: 'bill',
          severity: due.daysUntilDue === 0 ? 'danger' : 'warning',
          title: due.daysUntilDue === 0 ? 'Bill Due Today' : 'Bill Reminder',
          message: `Your ${bill.name.toLowerCase()} of ${formatINR(bill.amount)} is ${timingLabel}.`,
          date: due.dueDateISO,
        });
      }
    }
  }

  // 5. Salary received, upcoming salary date, & monthly cycle reminder
  if (prefs.salaryReceived && metrics.monthlyIncome > 0) {
    if (metrics.cycle.elapsedDays <= 2) {
      alerts.push({
        id: `salary-received-${metrics.cycle.cycleKey}`,
        type: 'salary',
        category: 'salary',
        severity: 'success',
        title: 'Salary Received',
        message: `Your monthly salary of ${formatINR(metrics.monthlyIncome)} has been recorded for ${formatMonthLabel(metrics.cycle.cycleKey)}.`,
        date: metrics.cycle.startDate,
      });
    } else if (metrics.cycle.daysUntilNextSalary <= 5) {
      alerts.push({
        id: `salary-soon-${metrics.cycle.cycleKey}`,
        type: 'salary',
        category: 'salary',
        severity: 'info',
        title: 'Upcoming Salary Date',
        message: `Your next monthly salary cycle starts in ${metrics.cycle.daysUntilNextSalary} day${metrics.cycle.daysUntilNextSalary === 1 ? '' : 's'} on ${formatShortDate(metrics.cycle.nextPayday)}.`,
        date: todayISO,
      });
    } else if (metrics.cycle.elapsedDays === Math.round(metrics.cycle.totalDays / 2)) {
      alerts.push({
        id: `salary-midcycle-${metrics.cycle.cycleKey}`,
        type: 'salary',
        category: 'salary',
        severity: 'info',
        title: 'Monthly Salary Cycle Reminder',
        message: `Halfway through ${formatMonthLabel(metrics.cycle.cycleKey)} with ${formatINR(metrics.availableBalance)} available balance.`,
        date: todayISO,
      });
    }
  }

  // 6. Savings target achieved, progress milestones, & contribution reminder
  if (prefs.savingsProgress && metrics.buckets.savings.allocated > 0) {
    const savPct = Math.round(metrics.buckets.savings.utilizationPct);
    if (savPct >= 100) {
      alerts.push({
        id: `savings-hit-${metrics.cycle.cycleKey}`,
        type: 'savings',
        category: 'savings',
        severity: 'success',
        title: 'Savings Target Achieved',
        message: `You saved ${formatINR(metrics.savingsContributions)} (${metrics.savingsPercentage.toFixed(1)}% of income) this cycle.`,
        date: todayISO,
      });
    } else if (savPct >= 75) {
      alerts.push({
        id: `savings-near-${metrics.cycle.cycleKey}`,
        type: 'savings',
        category: 'savings',
        severity: 'info',
        title: 'Savings Milestone',
        message: `${savPct}% of your monthly savings goal reached — ${formatINR(metrics.buckets.savings.remaining)} left to hit ${formatINR(metrics.buckets.savings.allocated)}.`,
        date: todayISO,
      });
    } else if (metrics.cycle.elapsedDays >= 10 && savPct < 50) {
      alerts.push({
        id: `savings-reminder-${metrics.cycle.cycleKey}`,
        type: 'savings',
        category: 'savings',
        severity: 'warning',
        title: 'Savings Contribution Reminder',
        message: `You have saved ${formatINR(metrics.savingsContributions)} so far — set aside ${formatINR(metrics.buckets.savings.remaining)} to stay on target.`,
        date: todayISO,
      });
    }
  }

  return alerts.filter((a) => !state.dismissedAlertIds.includes(a.id));
}

export interface MonthlyChartPoint {
  monthKey: string;
  label: string;
  income: number;
  expenses: number;
  savings: number;
  balance: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amount: number;
  percentage: number;
  count: number;
}

export interface AnalyticsReport {
  selectedMonthKey: string;
  selectedYear: number;
  monthlySeries: MonthlyChartPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  monthExpensesTotal: number;
  monthIncomeTotal: number;
  monthSavingsTotal: number;
  prevMonthKey: string;
  prevMonthExpenses: number;
  prevMonthSavings: number;
  expenseChangePct: number;
  savingsChangePct: number;
  yearlySummary: {
    year: number;
    totalIncome: number;
    totalExpenses: number;
    totalSavings: number;
    netSurplus: number;
    averageSavingsRate: number;
    monthsTracked: number;
  };
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 2, 1);
  return toMonthKey(dt);
}

export function computeAnalyticsReport(
  state: AppState,
  selectedYear: number,
  selectedMonth: number // 1..12
): AnalyticsReport {
  const selectedMonthKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const prevMonthKey = getPreviousMonthKey(selectedMonthKey);

  // Build 12-month series for selected year
  const monthlySeries: MonthlyChartPoint[] = [];
  let yearIncome = 0;
  let yearExpenses = 0;
  let yearSavings = 0;
  let monthsTracked = 0;

  for (let m = 1; m <= 12; m++) {
    const mk = `${selectedYear}-${String(m).padStart(2, '0')}`;
    const salRec = state.salaryRecords.find((r) => r.monthKey === mk);
    const mExpenses = state.expenses
      .filter((e) => e.date.startsWith(mk))
      .reduce((acc, e) => acc + e.amount, 0);
    const mSavings = state.savingsContributions
      .filter((s) => s.monthKey === mk || s.date.startsWith(mk))
      .reduce((acc, s) => acc + s.amount, 0);
    const mOther = (state.incomes ?? [])
      .filter((i) => i.date.startsWith(mk))
      .reduce((acc, i) => acc + i.amount, 0);
    const mSalary = salRec ? salRec.amount : mExpenses > 0 || mSavings > 0 ? state.settings.monthlySalary : 0;
    const mIncome = mSalary + mOther;

    if (mIncome > 0 || mExpenses > 0 || mSavings > 0) {
      monthsTracked += 1;
      yearIncome += mIncome;
      yearExpenses += mExpenses;
      yearSavings += mSavings;
    }

    const label = new Date(selectedYear, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
    monthlySeries.push({
      monthKey: mk,
      label,
      income: mIncome,
      expenses: mExpenses,
      savings: mSavings,
      balance: Math.max(0, mIncome - mExpenses - mSavings),
    });
  }

  // Selected month expenses & category breakdown
  const monthExpenses = state.expenses.filter((e) => e.date.startsWith(selectedMonthKey));
  const monthExpensesTotal = monthExpenses.reduce((acc, e) => acc + e.amount, 0);
  const monthIncomeTotal =
    (state.salaryRecords.find((r) => r.monthKey === selectedMonthKey)?.amount ??
      state.settings.monthlySalary) +
    (state.incomes ?? [])
      .filter((i) => i.date.startsWith(selectedMonthKey))
      .reduce((acc, i) => acc + i.amount, 0);
  const monthSavingsTotal = state.savingsContributions
    .filter((s) => s.monthKey === selectedMonthKey)
    .reduce((acc, s) => acc + s.amount, 0);

  const catMap = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const e of monthExpenses) {
    const cur = catMap.get(e.category) || { amount: 0, count: 0 };
    cur.amount += e.amount;
    cur.count += 1;
    catMap.set(e.category, cur);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, info]) => ({
      category,
      amount: info.amount,
      count: info.count,
      percentage: monthExpensesTotal > 0 ? (info.amount / monthExpensesTotal) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const prevMonthExpenses = state.expenses
    .filter((e) => e.date.startsWith(prevMonthKey))
    .reduce((acc, e) => acc + e.amount, 0);
  const prevMonthSavings = state.savingsContributions
    .filter((s) => s.monthKey === prevMonthKey)
    .reduce((acc, s) => acc + s.amount, 0);

  const expenseChangePct =
    prevMonthExpenses > 0
      ? ((monthExpensesTotal - prevMonthExpenses) / prevMonthExpenses) * 100
      : 0;
  const savingsChangePct =
    prevMonthSavings > 0
      ? ((monthSavingsTotal - prevMonthSavings) / prevMonthSavings) * 100
      : 0;

  return {
    selectedMonthKey,
    selectedYear,
    monthlySeries,
    categoryBreakdown,
    monthExpensesTotal,
    monthIncomeTotal,
    monthSavingsTotal,
    prevMonthKey,
    prevMonthExpenses,
    prevMonthSavings,
    expenseChangePct,
    savingsChangePct,
    yearlySummary: {
      year: selectedYear,
      totalIncome: yearIncome,
      totalExpenses: yearExpenses,
      totalSavings: yearSavings,
      netSurplus: yearIncome - yearExpenses - yearSavings,
      averageSavingsRate: yearIncome > 0 ? (yearSavings / yearIncome) * 100 : 0,
      monthsTracked,
    },
  };
}
