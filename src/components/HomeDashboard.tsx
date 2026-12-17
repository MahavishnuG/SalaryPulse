import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Info,
  MessageSquareText,
  PiggyBank,
  Plus,
  ReceiptText,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppState,
  DerivedAlert,
  Expense,
  ExpenseCategory,
  NavTab,
  TransactionsSubTab,
} from '../types/finance';
import {
  CycleMetrics,
  formatCompactINR,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getBillDueStatus,
  parseDateISO,
  toDateISO,
} from '../utils/finance';
import {
  ACCENT,
  CATEGORY_ICONS,
  CATEGORY_TINT,
  GOAL_ICONS,
  bucketColors,
  chartChrome,
} from '../theme/chartTheme';

interface HomeDashboardProps {
  state: AppState;
  isDark: boolean;
  metrics: CycleMetrics;
  alerts: DerivedAlert[];
  recentExpenses: Expense[];
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  onOpenSalaryModal: () => void;
  onDismissAlert: (id: string) => void;
  onNavigate: (tab: NavTab, subTab?: TransactionsSubTab) => void;
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: { label: string; onClick: () => void };
}> = ({ title, subtitle, action }) => (
  <div className="flex items-start justify-between gap-3 mb-4">
    <div className="min-w-0">
      <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">{title}</h2>
      {subtitle && <p className="text-xs text-slate-500 dark:text-teal-400 mt-0.5">{subtitle}</p>}
    </div>
    {action && (
      <button
        type="button"
        onClick={action.onClick}
        className="sp-pressable -mr-2 -mt-1 min-h-[36px] px-2 inline-flex items-center gap-0.5 rounded-full text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap"
      >
        {action.label}
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

/** Three concentric progress rings (ColorOS activity-ring style). */
const BudgetRings: React.FC<{
  rings: Array<{ key: string; pct: number; color: string }>;
  track: string;
  size?: number;
}> = ({ rings, track, size = 128 }) => {
  const stroke = 11;
  const gap = 4;
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Budget usage rings">
      {rings.map((r, i) => {
        const radius = c - stroke / 2 - i * (stroke + gap);
        const circ = 2 * Math.PI * radius;
        const pct = Math.max(0, Math.min(100, r.pct));
        return (
          <g key={r.key} transform={`rotate(-90 ${c} ${c})`}>
            <circle cx={c} cy={c} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
            {pct > 0 && (
              <circle
                cx={c}
                cy={c}
                r={radius}
                fill="none"
                stroke={r.color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${(pct / 100) * circ} ${circ}`}
                style={{ transition: 'stroke-dasharray 0.6s ease' }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
};

/** Half-circle gauge for today's spending vs today's limit. */
const Gauge: React.FC<{ pct: number; color: string; track: string }> = ({ pct, color, track }) => {
  const w = 168;
  const r = 70;
  const cx = w / 2;
  const cy = 80;
  const len = Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return (
    <svg width={w} height={92} viewBox={`0 0 ${w} 92`} aria-hidden="true">
      <path d={d} fill="none" stroke={track} strokeWidth={14} strokeLinecap="round" />
      {clamped > 0 && (
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * len} ${len}`}
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      )}
    </svg>
  );
};

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  state,
  isDark,
  metrics,
  alerts,
  recentExpenses,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onOpenSalaryModal,
  onDismissAlert,
  onNavigate,
}) => {
  const { cycle, dailyLimit, buckets } = metrics;
  const chrome = chartChrome(isDark);
  const colors = bucketColors(isDark);
  const accent = isDark ? ACCENT.dark : ACCENT.light;
  const hasSalary = metrics.monthlyIncome > 0;
  const spendBudget = buckets.bills.allocated + buckets.daily.allocated;
  const pendingSms = state.smsTransactions.filter((s) => s.status === 'pending_approval').length;

  /* Cumulative spending through the cycle vs. an even pace through the budget */
  const trend = useMemo(() => {
    const start = parseDateISO(cycle.startDate);
    const byDay = new Map<string, number>();
    for (const e of metrics.cycleExpenses) {
      byDay.set(e.date, (byDay.get(e.date) || 0) + e.amount);
    }
    const rows: Array<{ day: string; label: string; spent: number | null; pace: number }> = [];
    let running = 0;
    for (let i = 0; i < cycle.totalDays; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = toDateISO(d);
      running += byDay.get(iso) || 0;
      rows.push({
        day: iso,
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        spent: i < cycle.elapsedDays ? running : null,
        pace: Math.round((spendBudget * (i + 1)) / cycle.totalDays),
      });
    }
    return rows;
  }, [metrics.cycleExpenses, cycle.startDate, cycle.totalDays, cycle.elapsedDays, spendBudget]);

  const todayPace = trend[Math.max(0, cycle.elapsedDays - 1)]?.pace ?? 0;
  const aheadOfPace = metrics.totalExpenses - todayPace;

  /* Category totals (top 5 + Other) */
  const categories = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>();
    for (const e of metrics.cycleExpenses) totals.set(e.category, (totals.get(e.category) || 0) + e.amount);
    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
    const rows = top.map(([category, amount]) => ({ category, amount }));
    if (rest > 0) rows.push({ category: 'Other' as ExpenseCategory, amount: rest });
    const max = rows.reduce((m, r) => Math.max(m, r.amount), 0);
    return { rows, max, total: metrics.totalExpenses };
  }, [metrics.cycleExpenses, metrics.totalExpenses]);

  /* Upcoming unpaid bills */
  const upcomingBills = useMemo(() => {
    const now = new Date();
    return state.recurringBills
      .filter((b) => b.active)
      .map((b) => ({ bill: b, due: getBillDueStatus(b, now, cycle.cycleKey) }))
      .filter((x) => !x.due.isPaidThisCycle)
      .sort((a, b) => a.due.daysUntilDue - b.due.daysUntilDue)
      .slice(0, 3);
  }, [state.recurringBills, cycle.cycleKey]);

  const goals = useMemo(
    () =>
      [...state.savingsGoals]
        .sort((a, b) => b.savedAmount / (b.targetAmount || 1) - a.savedAmount / (a.targetAmount || 1))
        .slice(0, 3),
    [state.savingsGoals]
  );

  /* Recent activity: expenses and money received, newest first */
  const recentActivity = useMemo(() => {
    const items: Array<
      | { type: 'expense'; date: string; key: string; expense: Expense }
      | { type: 'income'; date: string; key: string; income: AppState['incomes'][number] }
    > = [
      ...recentExpenses.map((e) => ({ type: 'expense' as const, date: e.date, key: e.createdAt + e.id, expense: e })),
      ...metrics.cycleIncomes.map((i) => ({ type: 'income' as const, date: i.date, key: i.createdAt + i.id, income: i })),
    ];
    return items.sort((a, b) => (a.date === b.date ? b.key.localeCompare(a.key) : b.date.localeCompare(a.date))).slice(0, 6);
  }, [recentExpenses, metrics.cycleIncomes]);

  const todayPct = dailyLimit.todayLimit > 0 ? (dailyLimit.spentToday / dailyLimit.todayLimit) * 100 : 0;
  const gaugeColor = dailyLimit.isExceeded ? '#ef4444' : todayPct >= 80 ? '#f2a600' : accent;

  const quickActions: Array<{
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    badge?: number;
    testId: string;
  }> = [
    { label: 'Add expense', icon: Plus, onClick: onAddExpense, testId: 'qa-add-expense' },
    { label: 'Add income', icon: ArrowDownLeft, onClick: () => onNavigate('transactions', 'income'), testId: 'qa-income' },
    { label: 'Bank SMS', icon: MessageSquareText, onClick: () => onNavigate('transactions', 'sms'), badge: pendingSms, testId: 'qa-sms' },
    { label: 'Bills', icon: CalendarClock, onClick: () => onNavigate('transactions', 'bills'), testId: 'qa-bills' },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
        {/* ---------------- Hero balance card ---------------- */}
        <section aria-label="Salary cycle overview" className="lg:col-span-7 sp-hero p-5 sm:p-6 overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[11px] font-semibold">
              <Wallet className="w-3.5 h-3.5" />
              {formatMonthLabel(cycle.cycleKey)}
            </span>
            <button
              type="button"
              onClick={onOpenSalaryModal}
              className="sp-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-white/18 hover:bg-white/25 px-3 text-xs font-semibold"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{hasSalary ? 'Edit Salary & Plan' : 'Set up salary'}</span>
            </button>
          </div>

          <p className="mt-5 text-[13px] font-medium text-white/80">Available balance</p>
          <p
            data-testid="available-balance-value"
            className={`mt-1 text-[40px] sm:text-5xl font-bold tracking-tight font-mono-num leading-none ${
              metrics.availableBalance < 0 ? 'text-rose-100' : 'text-white'
            }`}
          >
            {formatINR(metrics.availableBalance)}
          </p>

          {hasSalary ? (
            <>
              <div className="mt-5">
                <div className="flex items-center justify-between text-xs text-white/85 mb-1.5">
                  <span>
                    Spent <strong className="font-semibold text-white font-mono-num">{formatINR(metrics.totalExpenses)}</strong> of{' '}
                    <span className="font-mono-num">{formatINR(spendBudget)}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-white">
                    {Math.round(metrics.overallBudgetUtilizationPct)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      metrics.overallBudgetUtilizationPct > 100 ? 'bg-rose-200' : 'bg-white'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, metrics.overallBudgetUtilizationPct))}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {[
                  { label: metrics.otherIncome > 0 ? 'Income' : 'Salary', value: metrics.totalIncome, id: 'monthly-salary-value' },
                  { label: 'Spent', value: metrics.totalExpenses, id: 'total-expenses-value' },
                  { label: 'Saved', value: metrics.savingsContributions, id: 'total-savings-value' },
                ].map((k) => (
                  <div key={k.label} className="rounded-2xl bg-white/14 px-3 py-2.5">
                    <p className="text-[11px] text-white/75">{k.label}</p>
                    <p data-testid={k.id} className="mt-0.5 text-[15px] font-bold font-mono-num text-white truncate">
                      {formatINR(k.value)}
                    </p>
                  </div>
                ))}
              </div>

              {metrics.otherIncome > 0 && (
                <p className="mt-3 text-xs text-white/85">
                  Includes <span className="font-semibold font-mono-num text-white">+{formatINR(metrics.otherIncome)}</span> other
                  income this cycle
                </p>
              )}
              <p className="mt-4 text-xs text-white/80">
                Next salary {cycle.daysUntilNextSalary === 0 ? 'today' : `in ${cycle.daysUntilNextSalary} ${cycle.daysUntilNextSalary === 1 ? 'day' : 'days'}`} ·{' '}
                {formatShortDate(cycle.nextPayday)}
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm text-white/90 leading-relaxed max-w-sm">
              Add your monthly salary and split it into savings, bills and daily spending to see your
              balance, daily limit and charts.
            </p>
          )}
        </section>

        {/* ---------------- Quick actions + Today ---------------- */}
        <div className="lg:col-span-5 flex flex-col gap-4 lg:gap-5">
          <section aria-label="Quick actions" className="sp-card px-3 py-4">
            <div className="grid grid-cols-4">
              {quickActions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={a.onClick}
                  data-testid={a.testId}
                  className="sp-pressable flex flex-col items-center gap-2 min-h-[44px]"
                >
                  <span className="relative w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-400/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <a.icon className="w-[22px] h-[22px]" />
                    {a.badge ? (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-surface-dark">
                        {a.badge > 9 ? '9+' : a.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-[11px] font-medium text-slate-700 dark:text-teal-100 text-center leading-tight">
                    {a.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Daily spending limit" className="sp-card p-5 flex-1">
            <CardHeader
              title="Today's spending limit"
              subtitle={`${formatINR(dailyLimit.remainingDailyBudget)} daily budget left · ${dailyLimit.remainingDays} days`}
            />
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <Gauge pct={todayPct} color={gaugeColor} track={chrome.track} />
                <div className="absolute inset-x-0 bottom-0 text-center">
                  <p data-testid="today-limit-value" className="text-xl font-bold font-mono-num text-slate-900 dark:text-white leading-none">
                    {formatINR(dailyLimit.todayLimit)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-teal-400 mt-1">today's limit</p>
                </div>
              </div>
              <div className="min-w-0 space-y-3">
                <div>
                  <p className="text-xs text-slate-500 dark:text-teal-400">Spent today</p>
                  <p data-testid="spent-today-value" className="text-base font-semibold font-mono-num text-slate-900 dark:text-white">
                    {formatINR(dailyLimit.spentToday)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-teal-400">
                    {dailyLimit.isExceeded ? 'Over by' : 'Left today'}
                  </p>
                  <p
                    data-testid="remaining-today-value"
                    className={`text-base font-semibold font-mono-num ${
                      dailyLimit.isExceeded ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatINR(dailyLimit.isExceeded ? dailyLimit.exceededBy : dailyLimit.remainingToday)}
                  </p>
                </div>
              </div>
            </div>
            <p
              className={`mt-3 inline-flex items-center gap-1.5 text-xs font-medium ${
                dailyLimit.isExceeded
                  ? 'text-rose-600 dark:text-rose-400'
                  : todayPct >= 80
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {dailyLimit.isExceeded ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              {!hasSalary
                ? 'Set your daily budget in Edit Salary & Plan.'
                : dailyLimit.isExceeded
                  ? "You've crossed today's limit — tomorrow's limit adjusts automatically."
                  : todayPct >= 80
                    ? 'Close to today’s limit.'
                    : 'On track for your daily budget.'}
            </p>
          </section>
        </div>
      </div>

      {/* ---------------- Alerts ---------------- */}
      {alerts.length > 0 && (
        <section aria-label="Smart alerts" className="sp-card p-2">
          {alerts.slice(0, 3).map((alert) => {
            const tone =
              alert.severity === 'danger'
                ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                : alert.severity === 'warning'
                  ? 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300'
                  : alert.severity === 'success'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300';
            const Icon =
              alert.severity === 'danger' || alert.severity === 'warning'
                ? AlertTriangle
                : alert.severity === 'success'
                  ? CheckCircle2
                  : Info;
            const target: TransactionsSubTab | null =
              alert.type === 'sms' ? 'sms' : alert.type === 'bill' ? 'bills' : null;
            return (
              <div key={alert.id} className="flex items-start gap-3 rounded-2xl p-3">
                <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${tone}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onNavigate('transactions', target)}
                  className="flex-1 min-w-0 text-left"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{alert.title}</p>
                  <p className="text-xs text-slate-600 dark:text-teal-200 mt-0.5 leading-relaxed">{alert.message}</p>
                  {target && (
                    <span className="mt-1 inline-block text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {target === 'sms' ? 'Review SMS' : 'Open Recurring Bills'} →
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDismissAlert(alert.id)}
                  aria-label={`Dismiss alert ${alert.title}`}
                  className="sp-pressable w-9 h-9 flex items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* ---------------- Budget rings ---------------- */}
        <section aria-label="Monthly budget planning" className="lg:col-span-5 sp-card p-5">
          <CardHeader
            title="Monthly Budget Split"
            subtitle={`Allocated ${formatINR(metrics.totalAllocatedBudget)} of ${formatINR(metrics.monthlyIncome)}`}
            action={{ label: 'Adjust Split', onClick: onOpenSalaryModal }}
          />
          <div className="flex items-center gap-5">
            <BudgetRings
              track={chrome.track}
              rings={[
                { key: 'savings', pct: buckets.savings.utilizationPct, color: colors.savings },
                { key: 'bills', pct: buckets.bills.utilizationPct, color: colors.bills },
                { key: 'daily', pct: buckets.daily.utilizationPct, color: colors.daily },
              ]}
            />
            <div className="flex-1 min-w-0 space-y-3">
              {[buckets.savings, buckets.bills, buckets.daily].map((b) => (
                <div key={b.bucket} className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colors[b.bucket] }} />
                    <span className="text-[13px] font-medium text-slate-800 dark:text-teal-50 truncate">{b.label}</span>
                    <span
                      className={`ml-auto text-xs font-semibold font-mono-num ${
                        b.bucket !== 'savings' && b.isExceeded
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {Math.round(b.utilizationPct)}%
                    </span>
                  </div>
                  <p className="pl-[18px] text-[11px] text-slate-500 dark:text-teal-400 font-mono-num">
                    {formatCompactINR(b.spent)} of {formatCompactINR(b.allocated)}
                  </p>
                  <p
                    className={`pl-[18px] text-[11px] font-medium ${
                      b.bucket !== 'savings' && b.isExceeded
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400 dark:text-teal-500'
                    }`}
                  >
                    {b.bucket === 'savings'
                      ? b.allocated > 0 && b.spent >= b.allocated
                        ? 'Target met'
                        : `${formatCompactINR(Math.max(0, b.allocated - b.spent))} to go`
                      : b.isExceeded
                        ? `Over by ${formatCompactINR(b.spent - b.allocated)}`
                        : `${formatCompactINR(b.remaining)} left`}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-teal-400">Savings rate this cycle</span>
            <span className="font-semibold font-mono-num text-emerald-600 dark:text-emerald-400">
              {metrics.savingsPercentage.toFixed(1)}% of salary
            </span>
          </div>
        </section>

        {/* ---------------- Spending trend ---------------- */}
        <section aria-label="Spending trend" className="lg:col-span-7 sp-card p-5">
          <CardHeader
            title="Spending this cycle"
            subtitle={
              hasSalary && spendBudget > 0
                ? aheadOfPace > 0
                  ? `${formatINR(aheadOfPace)} above an even pace`
                  : `${formatINR(-aheadOfPace)} below an even pace`
                : 'Cumulative spending by day'
            }
          />
          <div className="flex items-center gap-4 text-[11px] text-slate-600 dark:text-teal-200 mb-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-[3px] rounded-full" style={{ background: accent }} /> Spent
            </span>
            {spendBudget > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-dashed" style={{ borderColor: chrome.axis }} /> Even pace
              </span>
            )}
          </div>
          <div className="h-48 -ml-3" data-testid="spending-trend-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="spentFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accent} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={accent} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chrome.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: chrome.axis, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={28}
                />
                <YAxis
                  tick={{ fill: chrome.axis, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(v: number) => formatCompactINR(v)}
                />
                <Tooltip
                  contentStyle={chrome.tooltip}
                  cursor={{ stroke: chrome.axis, strokeDasharray: '3 3' }}
                  formatter={(value, name) => [
                    formatINR(Number(value ?? 0)),
                    name === 'spent' ? 'Spent so far' : 'Even pace',
                  ]}
                />
                {spendBudget > 0 && (
                  <Line
                    type="linear"
                    dataKey="pace"
                    stroke={chrome.axis}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="spent"
                  stroke={accent}
                  strokeWidth={2}
                  fill="url(#spentFill)"
                  connectNulls={false}
                  dot={false}
                  activeDot={{ r: 4, stroke: chrome.surface, strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* ---------------- Top categories ---------------- */}
        <section aria-label="Top spending categories" className="lg:col-span-5 sp-card p-5">
          <CardHeader
            title="Where your money went"
            subtitle={categories.total > 0 ? `${formatINR(categories.total)} across ${categories.rows.length} categories` : undefined}
            action={{ label: 'Reports', onClick: () => onNavigate('transactions', 'analytics') }}
          />
          {categories.rows.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-teal-400 py-6 text-center">No spending recorded this cycle yet.</p>
          ) : (
            <ul className="space-y-3.5">
              {categories.rows.map((row) => {
                const Icon = CATEGORY_ICONS[row.category];
                const share = categories.total > 0 ? (row.amount / categories.total) * 100 : 0;
                return (
                  <li key={row.category} className="flex items-center gap-3">
                    <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${CATEGORY_TINT[row.category]}`}>
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="font-medium text-slate-800 dark:text-teal-50 truncate">{row.category}</span>
                        <span className="font-semibold font-mono-num text-slate-900 dark:text-white shrink-0">
                          {formatINR(row.amount)}
                          <span className="ml-1.5 text-[11px] font-medium text-slate-400 dark:text-teal-500">{Math.round(share)}%</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: chrome.track }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${categories.max ? (row.amount / categories.max) * 100 : 0}%`, background: accent }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ---------------- Bills + goals ---------------- */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-5">
          <section aria-label="Upcoming bills" className="sp-card p-5">
            <CardHeader title="Upcoming bills" action={{ label: 'All', onClick: () => onNavigate('transactions', 'bills') }} />
            {upcomingBills.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-teal-400 py-4">
                {state.recurringBills.length === 0 ? 'No recurring bills added yet.' : 'All bills are paid for this cycle. 🎉'}
              </p>
            ) : (
              <ul className="space-y-3">
                {upcomingBills.map(({ bill, due }) => {
                  const Icon = CATEGORY_ICONS[bill.category];
                  const overdue = due.daysUntilDue < 0;
                  return (
                    <li key={bill.id} className="flex items-center gap-3">
                      <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${CATEGORY_TINT[bill.category]}`}>
                        <Icon className="w-[18px] h-[18px]" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-slate-800 dark:text-teal-50 truncate">{bill.name}</p>
                        <p
                          className={`text-[11px] font-medium ${
                            overdue
                              ? 'text-rose-600 dark:text-rose-400'
                              : due.status === 'due_soon'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-teal-400'
                          }`}
                        >
                          {overdue
                            ? `Overdue by ${Math.abs(due.daysUntilDue)}d`
                            : due.daysUntilDue === 0
                              ? 'Due today'
                              : `Due in ${due.daysUntilDue}d · ${formatShortDate(due.dueDateISO)}`}
                        </p>
                      </div>
                      <span className="text-[13px] font-semibold font-mono-num text-slate-900 dark:text-white">
                        {formatINR(bill.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-label="Savings goals" className="sp-card p-5">
            <CardHeader title="Savings goals" action={{ label: 'All', onClick: () => onNavigate('savings') }} />
            {goals.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('savings')}
                className="sp-pressable w-full py-4 flex items-center gap-3 text-left"
              >
                <span className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-400/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <PiggyBank className="w-[18px] h-[18px]" />
                </span>
                <span className="text-sm text-slate-600 dark:text-teal-200">Create your first goal</span>
              </button>
            ) : (
              <ul className="space-y-3.5">
                {goals.map((g) => {
                  const Icon = GOAL_ICONS[g.icon] || PiggyBank;
                  const pct = g.targetAmount > 0 ? Math.min(100, (g.savedAmount / g.targetAmount) * 100) : 0;
                  return (
                    <li key={g.id}>
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-[13px] font-medium text-slate-800 dark:text-teal-50 truncate">{g.name}</span>
                        <span className="ml-auto text-xs font-semibold font-mono-num text-slate-900 dark:text-white">
                          {Math.round(pct)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: chrome.track }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: colors.savings }} />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-teal-400 font-mono-num">
                        {formatCompactINR(g.savedAmount)} of {formatCompactINR(g.targetAmount)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* ---------------- Recent transactions ---------------- */}
      <section aria-label="Recent transactions" className="sp-card p-5">
        <CardHeader
          title="Recent Transactions"
          subtitle="Latest spending and money received this cycle"
          action={{ label: 'View All', onClick: () => onNavigate('transactions', 'expenses') }}
        />
        {recentActivity.length === 0 ? (
          <div className="py-8 text-center">
            <span className="mx-auto w-12 h-12 rounded-full bg-slate-100 dark:bg-white/5 text-slate-400 flex items-center justify-center">
              <ReceiptText className="w-6 h-6" />
            </span>
            <p className="mt-3 text-sm text-slate-500 dark:text-teal-400">No expenses yet this cycle.</p>
            <button
              type="button"
              onClick={onAddExpense}
              className="sp-pressable mt-3 min-h-[40px] px-5 rounded-full bg-emerald-600 text-white text-sm font-semibold"
            >
              Add your first expense
            </button>
          </div>
        ) : (
          <ul className="-mx-2">
            {recentActivity.map((item) => {
              if (item.type === 'income') {
                const inc = item.income;
                return (
                  <li key={`inc-${inc.id}`} className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('transactions', 'income')}
                      aria-label={`Open income ${inc.description}`}
                      className="flex flex-1 min-w-0 items-center gap-3 text-left"
                    >
                      <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-emerald-50 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400">
                        <ArrowDownLeft className="w-5 h-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900 dark:text-white truncate">{inc.description}</span>
                        <span className="block text-[11px] text-slate-500 dark:text-teal-400 truncate">
                          Income · {inc.paymentMethod} · {formatShortDate(inc.date)}
                        </span>
                      </span>
                      <span className="text-sm font-semibold font-mono-num text-emerald-600 dark:text-emerald-400 shrink-0">
                        +{formatINR(inc.amount)}
                      </span>
                    </button>
                    <span className="w-9 shrink-0" aria-hidden="true" />
                  </li>
                );
              }
              const exp = item.expense;
              const Icon = CATEGORY_ICONS[exp.category];
              return (
                <li key={exp.id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
                  <button
                    type="button"
                    onClick={() => onEditExpense(exp)}
                    aria-label={`Edit expense ${exp.description}`}
                    className="flex flex-1 min-w-0 items-center gap-3 text-left"
                  >
                    <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${CATEGORY_TINT[exp.category]}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900 dark:text-white truncate">
                        {exp.description}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-teal-400 truncate">
                        {exp.category} · {exp.paymentMethod} · {formatShortDate(exp.date)}
                      </span>
                    </span>
                    <span className="text-sm font-semibold font-mono-num text-slate-900 dark:text-white shrink-0">
                      −{formatINR(exp.amount)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(exp.id)}
                    aria-label={`Delete expense ${exp.description}`}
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
