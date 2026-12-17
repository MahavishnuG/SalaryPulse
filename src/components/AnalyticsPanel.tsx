import React, { useMemo, useState } from 'react';
import { AiAnalysisCard } from './AiAssistant';
import type { AiSettings } from '../types/finance';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  Banknote,
  CalendarDays,
  CreditCard,
  Gift,
  Landmark,
  PiggyBank,
  Receipt,
  RotateCcw,
  Smartphone,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { AppState, IncomeSource, PaymentMethod } from '../types/finance';
import { computeAnalyticsReport, formatCompactINR, formatINR, formatMonthLabel, formatShortDate } from '../utils/finance';
import { computeMonthInsights } from '../utils/insights';
import { CATEGORY_ICONS, CATEGORY_TINT, OTHER_COLOR, SERIES, bucketColors, chartChrome } from '../theme/chartTheme';

interface AnalyticsPanelProps {
  state: AppState;
  onUpdateAi?: (ai: AiSettings) => void;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PAYMENT_ICON: Record<PaymentMethod, React.ComponentType<{ className?: string }>> = {
  UPI: Smartphone,
  Card: CreditCard,
  Cash: Banknote,
  Bank: Landmark,
};

const SOURCE_META: Record<IncomeSource | 'salary', { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  salary: { label: 'Salary', icon: Wallet },
  transfer: { label: 'Money received', icon: ArrowDownLeft },
  refund: { label: 'Refunds', icon: RotateCcw },
  cashback: { label: 'Cashback / rewards', icon: Gift },
  bonus: { label: 'Bonus / incentive', icon: Sparkles },
  interest: { label: 'Interest', icon: Landmark },
  other: { label: 'Other income', icon: Banknote },
};

/* ------------------------------------------------------------------ */

const Card: React.FC<{
  title: string;
  subtitle?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
  testId?: string;
}> = ({ title, subtitle, className = '', children, testId }) => (
  <section className={`sp-card p-5 ${className}`} aria-label={title} data-testid={testId}>
    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{title}</h3>
    {subtitle && <p className="text-xs text-slate-500 dark:text-teal-400 mt-0.5">{subtitle}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const Kpi: React.FC<{
  label: string;
  value: string;
  sub?: React.ReactNode;
  tone?: 'default' | 'good' | 'bad' | 'blue';
  icon: React.ComponentType<{ className?: string }>;
  testId?: string;
}> = ({ label, value, sub, tone = 'default', icon: Icon, testId }) => {
  const valueCls =
    tone === 'good'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'bad'
        ? 'text-rose-600 dark:text-rose-400'
        : tone === 'blue'
          ? 'text-[#257de0] dark:text-[#338ced]'
          : 'text-slate-900 dark:text-white';
  return (
    <div className="sp-card p-4">
      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-teal-400">
        <Icon className="w-3.5 h-3.5" />
        {label}
      </div>
      <p data-testid={testId} className={`mt-1.5 text-xl font-bold font-mono-num leading-tight ${valueCls}`}>
        {value}
      </p>
      {sub && <div className="mt-1 text-[11px] text-slate-500 dark:text-teal-400 leading-snug">{sub}</div>}
    </div>
  );
};

/* ------------------------------------------------------------------ */

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ state, onUpdateAi }) => {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);

  const availableYears = useMemo(() => {
    const years = new Set<number>([now.getFullYear(), now.getFullYear() - 1]);
    const add = (key: string) => {
      const y = Number(key.slice(0, 4));
      if (Number.isFinite(y) && y > 2000) years.add(y);
    };
    state.expenses.forEach((e) => add(e.date));
    state.salaryRecords.forEach((r) => add(r.monthKey));
    (state.incomes ?? []).forEach((i) => add(i.date));
    return Array.from(years).sort((a, b) => b - a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.expenses, state.salaryRecords, state.incomes]);

  const report = useMemo(() => computeAnalyticsReport(state, selectedYear, selectedMonth), [state, selectedYear, selectedMonth]);
  const monthKey = report.selectedMonthKey;
  const ins = useMemo(() => computeMonthInsights(state, monthKey), [state, monthKey]);

  const isDark = state.settings.theme === 'dark';
  const chrome = chartChrome(isDark);
  const series = isDark ? SERIES.dark : SERIES.light;
  const gray = isDark ? OTHER_COLOR.dark : OTHER_COLOR.light;
  const spentColor = series[1];
  const savingsColor = bucketColors(isDark).savings;

  const barSeries = useMemo(() => {
    const first = report.monthlySeries.findIndex((m) => m.income > 0 || m.expenses > 0 || m.savings > 0);
    return first < 0 ? report.monthlySeries : report.monthlySeries.slice(first);
  }, [report.monthlySeries]);
  const maxCategory = report.categoryBreakdown.reduce((m, c) => Math.max(m, c.amount), 0);
  const maxPayment = ins.byPayment.reduce((m, p) => Math.max(m, p.amount), 0);

  // Income split: spent / saved / left
  const flowBase = Math.max(ins.income.total, ins.totalSpent + ins.saved, 1);
  const flow = [
    { key: 'Spent', amount: ins.totalSpent, color: spentColor },
    { key: 'Saved', amount: ins.saved, color: savingsColor },
    { key: 'Left', amount: Math.max(0, ins.left), color: gray },
  ];

  const changeUp = report.expenseChangePct > 0;
  const monthName = formatMonthLabel(monthKey);
  const hasMonthData = ins.transactions > 0 || ins.income.total > 0 || ins.saved > 0;

  const tooltipINR = (value: unknown) => formatINR(Number(value) || 0);

  return (
    <div className="space-y-4">
      {/* ---------------- Filters ---------------- */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Reports</h2>
          <p className="text-xs text-slate-500 dark:text-teal-400 mt-0.5">
            {monthName} · {selectedYear} overview
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="analytics-month" className="sr-only">
            Filter month
          </label>
          <select
            id="analytics-month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="h-10 rounded-full sp-field px-3.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <label htmlFor="analytics-year" className="sr-only">
            Filter year
          </label>
          <select
            id="analytics-year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="h-10 rounded-full sp-field px-3.5 text-sm font-mono-num font-medium text-slate-900 dark:text-white focus:outline-none"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ---------------- KPIs ---------------- */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3" data-testid="report-kpis">
        <Kpi
          icon={Wallet}
          label="Income"
          value={formatINR(ins.income.total)}
          sub={ins.income.other > 0 ? `Salary + ${formatCompactINR(ins.income.other)} other` : 'Salary'}
          testId="kpi-income"
        />
        <Kpi
          icon={Receipt}
          label="Spent"
          value={formatINR(ins.totalSpent)}
          tone={ins.totalSpent > ins.income.total && ins.income.total > 0 ? 'bad' : 'default'}
          testId="kpi-spent"
          sub={
            report.prevMonthExpenses > 0 ? (
              <span className={`inline-flex items-center gap-1 font-medium ${changeUp ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {changeUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {changeUp ? '+' : ''}
                {report.expenseChangePct.toFixed(0)}% vs last month
              </span>
            ) : (
              'No data for last month'
            )
          }
        />
        <Kpi
          icon={PiggyBank}
          label="Saved"
          value={formatINR(ins.saved)}
          tone="blue"
          sub={`${ins.savingsRate.toFixed(1)}% of income`}
          testId="kpi-saved"
        />
        <Kpi
          icon={Banknote}
          label={ins.left >= 0 ? 'Left over' : 'Overspent'}
          value={formatINR(Math.abs(ins.left))}
          tone={ins.left >= 0 ? 'good' : 'bad'}
          sub={ins.left >= 0 ? 'Income not yet spent or saved' : 'Spent + saved is more than income'}
          testId="kpi-left"
        />
        <Kpi
          icon={CalendarDays}
          label="Average per day"
          value={formatINR(Math.round(ins.avgPerDay))}
          sub={`${ins.transactions} transactions · avg ${formatCompactINR(Math.round(ins.avgTransaction))}`}
          testId="kpi-avg-day"
        />
        <Kpi
          icon={TrendingUp}
          label="Biggest day"
          value={ins.biggestDay ? formatINR(ins.biggestDay.amount) : '—'}
          sub={
            ins.biggestDay
              ? `${formatShortDate(ins.biggestDay.date)} · ${ins.noSpendDays} no-spend day${ins.noSpendDays === 1 ? '' : 's'}`
              : 'No spending yet'
          }
        />
      </div>

      {!hasMonthData && (
        <div className="sp-card p-5 text-center text-sm text-slate-500 dark:text-teal-400">
          No records for {monthName} yet. Pick another month above, or add expenses and income.
        </div>
      )}

      {onUpdateAi && <AiAnalysisCard state={state} monthKey={monthKey} monthName={monthName} onUpdateAi={onUpdateAi} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* ---------------- Income split ---------------- */}
        <Card title="Where your income went" subtitle={`${formatINR(ins.income.total)} income in ${monthName}`} testId="income-split">
          <div className="flex h-4 w-full rounded-full overflow-hidden gap-[2px]" style={{ background: chrome.track }} role="img"
            aria-label={`Spent ${formatINR(ins.totalSpent)}, saved ${formatINR(ins.saved)}, left ${formatINR(Math.max(0, ins.left))}`}>
            {flow.map((f) =>
              f.amount > 0 ? (
                <div key={f.key} style={{ width: `${(f.amount / flowBase) * 100}%`, background: f.color }} className="h-full first:rounded-l-full last:rounded-r-full" />
              ) : null
            )}
          </div>
          <ul className="mt-4 grid grid-cols-3 gap-2">
            {flow.map((f) => (
              <li key={f.key} className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-teal-400">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: f.color }} />
                  {f.key}
                </div>
                <p className="text-sm font-semibold font-mono-num text-slate-900 dark:text-white truncate">{formatINR(f.amount)}</p>
                <p className="text-[11px] font-mono-num text-slate-400 dark:text-teal-500">
                  {ins.income.total > 0 ? `${Math.round((f.amount / ins.income.total) * 100)}%` : '—'}
                </p>
              </li>
            ))}
          </ul>
          {ins.left < 0 && (
            <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
              You spent and saved {formatINR(-ins.left)} more than you earned this month.
            </p>
          )}
        </Card>

        {/* ---------------- Budget vs actual ---------------- */}
        <Card title="Budget vs actual" subtitle="How this month compares with your plan">
          <div className="space-y-4">
            {(
              [
                { key: 'Bills & Fixed', ...ins.bucket.bills, color: bucketColors(isDark).bills },
                { key: 'Daily Expenses', ...ins.bucket.daily, color: bucketColors(isDark).daily },
                { key: 'Savings', spent: ins.saved, budget: state.settings.budgetAllocation.savings, color: savingsColor },
              ] as const
            ).map((b) => {
              const pct = b.budget > 0 ? (b.spent / b.budget) * 100 : 0;
              const over = b.key !== 'Savings' && b.spent > b.budget && b.budget > 0;
              return (
                <div key={b.key}>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-teal-50">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: b.color }} />
                      {b.key}
                    </span>
                    <span className={`font-mono-num font-semibold ${over ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                      {formatINR(b.spent)}
                      <span className="text-slate-400 dark:text-teal-500 font-medium"> / {formatINR(b.budget)}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full overflow-hidden" style={{ background: chrome.track }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: over ? '#ef4444' : b.color }} />
                  </div>
                  <p className={`mt-1 text-[11px] ${over ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-teal-400'}`}>
                    {b.budget <= 0
                      ? 'No budget set'
                      : b.key === 'Savings'
                        ? b.spent >= b.budget
                          ? 'Savings target met'
                          : `${formatINR(b.budget - b.spent)} short of target`
                        : over
                          ? `Over budget by ${formatINR(b.spent - b.budget)}`
                          : `${formatINR(b.budget - b.spent)} left · ${Math.round(pct)}% used`}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* ---------------- Daily spending ---------------- */}
      <Card
        title="Daily spending"
        subtitle={`${monthName} · average ${formatINR(Math.round(ins.avgPerDay))} per day`}
        testId="daily-spending-chart"
      >
        <div className="flex items-center gap-4 text-[11px] text-slate-600 dark:text-teal-200 mb-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: spentColor }} /> Spent that day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: chrome.axis }} /> Daily average
          </span>
        </div>
        <div className="h-48 -ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ins.daily} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap="18%">
              <CartesianGrid stroke={chrome.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 10 }} axisLine={false} tickLine={false} interval={4} />
              <YAxis tick={{ fill: chrome.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => formatCompactINR(v)} />
              <Tooltip
                contentStyle={chrome.tooltip}
                cursor={{ fill: chrome.grid }}
                labelFormatter={(l) => `${l} ${monthName}`}
                formatter={(v) => [formatINR(Number(v ?? 0)), 'Spent']}
              />
              {ins.avgPerDay > 0 && <ReferenceLine y={ins.avgPerDay} stroke={chrome.axis} strokeDasharray="4 4" strokeWidth={1.5} />}
              <Bar dataKey="spent" fill={spentColor} radius={[3, 3, 0, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* ---------------- Categories ---------------- */}
        <Card
          title="Spending by category"
          subtitle={report.monthExpensesTotal > 0 ? `${formatINR(report.monthExpensesTotal)} in ${monthName}` : 'No spending this month'}
        >
          {report.categoryBreakdown.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-teal-400">Nothing to show yet.</p>
          ) : (
            <ul className="space-y-3.5" data-testid="category-breakdown">
              {report.categoryBreakdown.map((item) => {
                const Icon = CATEGORY_ICONS[item.category] ?? CATEGORY_ICONS.Other;
                return (
                  <li key={item.category} className="flex items-center gap-3">
                    <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${CATEGORY_TINT[item.category] ?? CATEGORY_TINT.Other}`}>
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="font-medium text-slate-800 dark:text-teal-50 truncate">
                          {item.category}
                          <span className="ml-1.5 text-[11px] text-slate-400 dark:text-teal-500">×{item.count}</span>
                        </span>
                        <span className="font-semibold font-mono-num text-slate-900 dark:text-white shrink-0">
                          {formatINR(item.amount)}
                          <span className="ml-1.5 text-[11px] font-medium text-slate-400 dark:text-teal-500">{item.percentage.toFixed(0)}%</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: chrome.track }}>
                        <div className="h-full rounded-full" style={{ width: `${maxCategory ? (item.amount / maxCategory) * 100 : 0}%`, background: spentColor }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          {/* ---------------- Payment methods ---------------- */}
          <Card title="How you paid" subtitle="Share of spending by payment method" testId="payment-methods">
            {ins.totalSpent === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500 dark:text-teal-400">No spending this month.</p>
            ) : (
              <ul className="space-y-3">
                {ins.byPayment.map((p) => {
                  const Icon = PAYMENT_ICON[p.method];
                  return (
                    <li key={p.method} className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-teal-200 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-medium text-slate-800 dark:text-teal-50">
                            {p.method}
                            <span className="ml-1.5 text-[11px] text-slate-400 dark:text-teal-500">×{p.count}</span>
                          </span>
                          <span className="font-semibold font-mono-num text-slate-900 dark:text-white">
                            {formatINR(p.amount)}
                            <span className="ml-1.5 text-[11px] font-medium text-slate-400 dark:text-teal-500">{Math.round(p.pct)}%</span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: chrome.track }}>
                          <div className="h-full rounded-full bg-slate-500 dark:bg-teal-300" style={{ width: `${maxPayment ? (p.amount / maxPayment) * 100 : 0}%` }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* ---------------- Weekday ---------------- */}
          <Card title="Spending by weekday" subtitle="Average spent on each day of the week" testId="weekday-chart">
            <div className="h-40 -ml-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ins.byWeekday} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid stroke={chrome.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: chrome.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => formatCompactINR(v)} />
                  <Tooltip
                    contentStyle={chrome.tooltip}
                    cursor={{ fill: chrome.grid }}
                    formatter={(v, _n, item) => [
                      `${formatINR(Math.round(Number(v ?? 0)))} avg · ${formatINR((item?.payload as { amount: number })?.amount ?? 0)} total`,
                      'Spent',
                    ]}
                  />
                  <Bar dataKey="avg" fill={spentColor} radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* ---------------- Top expenses ---------------- */}
        <Card title="Top 5 expenses" subtitle={monthName} testId="top-expenses">
          {ins.topExpenses.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500 dark:text-teal-400">No expenses this month.</p>
          ) : (
            <ol className="space-y-2.5">
              {ins.topExpenses.map((e, i) => {
                const Icon = CATEGORY_ICONS[e.category] ?? CATEGORY_ICONS.Other;
                return (
                  <li key={e.id} className="flex items-center gap-3">
                    <span className="w-5 text-xs font-bold font-mono-num text-slate-400 dark:text-teal-500 text-right">{i + 1}</span>
                    <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${CATEGORY_TINT[e.category] ?? CATEGORY_TINT.Other}`}>
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium text-slate-900 dark:text-white truncate">{e.description}</p>
                      <p className="text-[11px] text-slate-500 dark:text-teal-400">
                        {e.category} · {formatShortDate(e.date)}
                      </p>
                    </div>
                    <span className="text-[13px] font-semibold font-mono-num text-slate-900 dark:text-white">{formatINR(e.amount)}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        {/* ---------------- Income sources ---------------- */}
        <Card title="Income sources" subtitle={`${formatINR(ins.income.total)} in ${monthName}`} testId="income-sources">
          {ins.income.bySource.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500 dark:text-teal-400">No income recorded this month.</p>
          ) : (
            <ul className="space-y-3">
              {ins.income.bySource.map((s) => {
                const meta = SOURCE_META[s.source];
                const Icon = meta.icon;
                const pct = ins.income.total > 0 ? (s.amount / ins.income.total) * 100 : 0;
                return (
                  <li key={s.source} className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-400/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-slate-800 dark:text-teal-50">{meta.label}</span>
                        <span className="font-semibold font-mono-num text-emerald-600 dark:text-emerald-400">
                          +{formatINR(s.amount)}
                          <span className="ml-1.5 text-[11px] font-medium text-slate-400 dark:text-teal-500">{Math.round(pct)}%</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: chrome.track }}>
                        <div className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* ---------------- Year view ---------------- */}
      <Card
        title={`Income vs spending · ${selectedYear}`}
        subtitle="Each bar is what you spent plus what you saved; the dashed line is your income"
      >
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-teal-200 mb-2">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: spentColor }} /> Spent</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: savingsColor }} /> Saved</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: gray }} /> Income</span>
        </div>
        <div className="h-60 -ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={barSeries} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
              <CartesianGrid stroke={chrome.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fill: chrome.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
              <Tooltip contentStyle={chrome.tooltip} cursor={{ fill: chrome.grid }} formatter={tooltipINR} />
              <Bar dataKey="expenses" name="Spent" stackId="used" fill={spentColor} stroke={chrome.surface} strokeWidth={1} maxBarSize={26} />
              <Bar dataKey="savings" name="Saved" stackId="used" fill={savingsColor} stroke={chrome.surface} strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={26} />
              <Line type="linear" dataKey="income" name="Income" stroke={gray} strokeWidth={2} strokeDasharray="5 4"
                dot={{ r: 3, fill: gray, stroke: chrome.surface, strokeWidth: 2 }} activeDot={{ r: 4 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title={`Savings trend · ${selectedYear}`} subtitle="Money moved to savings each month">
          <div className="h-48 -ml-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.monthlySeries} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="savingsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={savingsColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={savingsColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chrome.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 10 }} axisLine={false} tickLine={false} interval={1} />
                <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fill: chrome.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip contentStyle={chrome.tooltip} formatter={tooltipINR} />
                <Area type="monotone" dataKey="savings" name="Saved" stroke={savingsColor} strokeWidth={2}
                  activeDot={{ r: 4, stroke: chrome.surface, strokeWidth: 2 }} fill="url(#savingsFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* ---------------- Year summary ---------------- */}
        <Card title={`${selectedYear} summary`} subtitle={`${report.yearlySummary.monthsTracked} month${report.yearlySummary.monthsTracked === 1 ? '' : 's'} tracked`}>
          <dl className="grid grid-cols-2 gap-3">
            {[
              { label: 'Total income', value: formatINR(report.yearlySummary.totalIncome), cls: 'text-slate-900 dark:text-white' },
              { label: 'Total spent', value: formatINR(report.yearlySummary.totalExpenses), cls: 'text-slate-900 dark:text-white' },
              { label: 'Total saved', value: formatINR(report.yearlySummary.totalSavings), cls: 'text-[#257de0] dark:text-[#338ced]' },
              { label: 'Avg savings rate', value: `${report.yearlySummary.averageSavingsRate.toFixed(1)}%`, cls: 'text-[#257de0] dark:text-[#338ced]' },
              {
                label: report.yearlySummary.netSurplus >= 0 ? 'Unspent surplus' : 'Deficit',
                value: formatINR(Math.abs(report.yearlySummary.netSurplus)),
                cls: report.yearlySummary.netSurplus >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
              },
              {
                label: 'Avg spent / month',
                value: formatINR(report.yearlySummary.monthsTracked > 0 ? Math.round(report.yearlySummary.totalExpenses / report.yearlySummary.monthsTracked) : 0),
                cls: 'text-slate-900 dark:text-white',
              },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-slate-50 dark:bg-white/5 px-3 py-2.5">
                <dt className="text-[11px] text-slate-500 dark:text-teal-400">{s.label}</dt>
                <dd className={`text-[15px] font-semibold font-mono-num ${s.cls}`}>{s.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  );
};
