import React, { useMemo, useState } from 'react';
import {
  Bike,
  Car,
  Plane,
  Plus,
  Shield,
  Smartphone,
  Target,
  Trash2,
} from 'lucide-react';
import { AppState, SavingsGoal } from '../types/finance';
import {
  computeTotalAccumulatedSavings,
  CycleMetrics,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  validateNonNegativeAmount,
  validatePositiveAmount,
} from '../utils/finance';

interface SavingsViewProps {
  state: AppState;
  metrics: CycleMetrics;
  onCreateGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>) => void;
  onDeleteGoal: (goalId: string) => void;
  onAddContribution: (payload: { amount: number; goalId?: string; note: string }) => void;
}

const GOAL_ICON_MAP = {
  shield: Shield,
  bike: Bike,
  car: Car,
  plane: Plane,
  smartphone: Smartphone,
  target: Target,
};

const GOAL_PRESETS: Array<{ name: string; icon: SavingsGoal['icon'] }> = [
  { name: 'Emergency fund', icon: 'shield' },
  { name: 'Bike purchase', icon: 'bike' },
  { name: 'Car purchase', icon: 'car' },
  { name: 'Vacation', icon: 'plane' },
  { name: 'Mobile purchase', icon: 'smartphone' },
];

export const SavingsView: React.FC<SavingsViewProps> = ({
  state,
  metrics,
  onCreateGoal,
  onDeleteGoal,
  onAddContribution,
}) => {
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalSaved, setGoalSaved] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalIcon, setGoalIcon] = useState<SavingsGoal['icon']>('target');
  const [goalError, setGoalError] = useState('');

  // Quick contribute form
  const [contribGoalId, setContribGoalId] = useState<string>(state.savingsGoals[0]?.id ?? '');
  const [contribAmount, setContribAmount] = useState('');
  const [contribNote, setContribNote] = useState('');
  const [contribError, setContribError] = useState('');

  const totalAccumulated = useMemo(() => computeTotalAccumulatedSavings(state), [state]);

  // Monthly savings history grouped by monthKey
  const monthlyHistory = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of state.savingsContributions) {
      map.set(c.monthKey, (map.get(c.monthKey) || 0) + c.amount);
    }
    return Array.from(map.entries())
      .map(([monthKey, total]) => ({ monthKey, total }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [state.savingsContributions]);

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = goalName.trim();
    if (!cleanName) {
      setGoalError('Enter a goal name.');
      return;
    }
    const targetCheck = validatePositiveAmount(goalTarget);
    if (!targetCheck.valid) {
      setGoalError(targetCheck.error || 'Enter a valid target amount.');
      return;
    }
    const savedCheck = validateNonNegativeAmount(goalSaved.trim() === '' ? '0' : goalSaved);
    if (!savedCheck.valid) {
      setGoalError(savedCheck.error || 'Initial saved amount cannot be negative.');
      return;
    }

    onCreateGoal({
      name: cleanName,
      targetAmount: targetCheck.value,
      savedAmount: savedCheck.value,
      deadline: goalDeadline || undefined,
      icon: goalIcon,
    });
    setGoalName('');
    setGoalTarget('');
    setGoalSaved('');
    setGoalDeadline('');
    setGoalError('');
    setShowGoalForm(false);
  };

  const handleContribSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amtCheck = validatePositiveAmount(contribAmount);
    if (!amtCheck.valid) {
      setContribError(amtCheck.error || 'Enter a valid contribution amount.');
      return;
    }
    onAddContribution({
      amount: amtCheck.value,
      goalId: contribGoalId || undefined,
      note: contribNote.trim() || 'Monthly savings deposit',
    });
    setContribAmount('');
    setContribNote('');
    setContribError('');
  };

  const monthlyTarget = metrics.buckets.savings.allocated;
  const actualThisMonth = metrics.savingsContributions;
  const targetPct = monthlyTarget > 0 ? (actualThisMonth / monthlyTarget) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Top Savings Overview Hero + Quick Contribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 sp-hero sp-hero-blue p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-white/80">
              Total Accumulated Savings
            </p>
            <p data-testid="accumulated-savings-value" className="mt-1.5 text-[40px] font-bold leading-none font-mono-num tracking-tight">
              {formatINR(totalAccumulated)}
            </p>
            <p className="mt-1.5 text-xs text-white/80">
              Across {state.savingsGoals.length} active savings {state.savingsGoals.length === 1 ? 'goal' : 'goals'} · Stored locally
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-white/20 grid grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-white/80">Monthly Target</p>
              <p className="mt-1 text-lg font-bold font-mono-num">{formatINR(monthlyTarget)}</p>
            </div>
            <div>
              <p className="text-xs text-white/80">Actual This Cycle</p>
              <p data-testid="cycle-savings-value" className="mt-1 text-lg font-bold font-mono-num text-white">
                {formatINR(actualThisMonth)}
              </p>
            </div>
            <div>
              <p className="text-xs text-white/80">Savings Rate</p>
              <p className="mt-1 text-lg font-bold font-mono-num text-white">
                {metrics.savingsPercentage.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-white/80">Monthly Savings Target Progress</span>
              <span className="font-mono-num font-semibold text-white">{Math.round(targetPct)}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, targetPct))}%` }}
              />
            </div>
          </div>
        </section>

        {/* Quick Deposit into Savings */}
        <form
          onSubmit={handleContribSubmit}
          noValidate
          className="lg:col-span-5 sp-card p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Add Savings Contribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-0.5">
                Updates your monthly savings and deducts cleanly from available balance
              </p>
            </div>

            {contribError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {contribError}
              </p>
            )}

            <div>
              <label htmlFor="contrib-goal" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                Target Goal
              </label>
              <select
                id="contrib-goal"
                value={contribGoalId}
                onChange={(e) => setContribGoalId(e.target.value)}
                className="w-full h-11 rounded-xl sp-field px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
              >
                <option value="">General Savings (Unallocated)</option>
                {state.savingsGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="contrib-amount" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Amount (₹)
                </label>
                <input
                  id="contrib-amount"
                  type="number"
                  min="1"
                  placeholder="e.g. 2000"
                  value={contribAmount}
                  onChange={(e) => {
                    setContribAmount(e.target.value);
                    if (contribError) setContribError('');
                  }}
                  className="w-full h-11 rounded-xl sp-field px-3.5 text-sm font-mono-num font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>
              <div>
                <label htmlFor="contrib-note" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Note
                </label>
                <input
                  id="contrib-note"
                  type="text"
                  placeholder="e.g. Monthly SIP"
                  value={contribNote}
                  onChange={(e) => setContribNote(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-full bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.98] transition"
          >
            Record Savings
          </button>
        </form>
      </div>

      {/* Savings Goals Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Savings Goals</h2>
            <p className="text-xs text-slate-500 dark:text-teal-300/70">
              Track progress toward milestones like Emergency Fund, Bike, Car, Vacation, or Mobile
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGoalForm((v) => !v)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-emerald-600 dark:bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showGoalForm ? 'Close Form' : 'New Goal'}</span>
          </button>
        </div>

        {showGoalForm && (
          <form
            onSubmit={handleGoalSubmit}
            noValidate
            className="sp-card p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Create Savings Goal</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {GOAL_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      setGoalName(p.name);
                      setGoalIcon(p.icon);
                      setGoalError('');
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-teal-800 text-xs font-medium text-slate-700 dark:text-teal-200 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {goalError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {goalError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="goal-name" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Goal Name
                </label>
                <input
                  id="goal-name"
                  type="text"
                  placeholder="e.g. Car purchase"
                  value={goalName}
                  onChange={(e) => {
                    setGoalName(e.target.value);
                    if (goalError) setGoalError('');
                  }}
                  className="w-full h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="goal-target" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Target Amount (₹)
                </label>
                <input
                  id="goal-target"
                  type="number"
                  min="1"
                  placeholder="e.g. 60000"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3.5 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="goal-saved" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Already Saved (₹)
                </label>
                <input
                  id="goal-saved"
                  type="number"
                  min="0"
                  value={goalSaved}
                  onChange={(e) => setGoalSaved(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3.5 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="goal-deadline" className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1">
                  Target Date (Optional)
                </label>
                <input
                  id="goal-deadline"
                  type="date"
                  value={goalDeadline}
                  onChange={(e) => setGoalDeadline(e.target.value)}
                  className="w-full h-11 rounded-xl sp-field px-3 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowGoalForm(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-teal-800 text-sm font-medium text-slate-700 dark:text-teal-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-full bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition"
              >
                Create Goal
              </button>
            </div>
          </form>
        )}

        {state.savingsGoals.length === 0 ? (
          <div className="sp-card p-10 text-center">
            <p className="text-sm text-slate-500 dark:text-teal-200/70">
              No savings goals created yet. Add a goal to start tracking progress.
            </p>
            <button
              type="button"
              onClick={() => setShowGoalForm(true)}
              className="mt-4 min-h-[44px] px-5 rounded-full bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition"
            >
              Create First Goal
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.savingsGoals.map((goal) => {
              const Icon = GOAL_ICON_MAP[goal.icon] || Target;
              const pct = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;
              const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
              return (
                <div
                  key={goal.id}
                  className="sp-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-500/15 text-[#257de0] dark:text-[#338ced] dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {goal.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-teal-300/70">
                          {goal.deadline ? `Target ${formatShortDate(goal.deadline)}` : 'Flexible timeline'}
                          <span className="mx-1.5">·</span>
                          <span className="font-mono-num">{Math.min(100, Math.round(pct))}% reached</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={`Delete savings goal ${goal.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between text-xs mb-2">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white text-sm">
                        {formatINR(goal.savedAmount)}
                      </span>
                      <span className="font-mono-num text-slate-500 dark:text-teal-300/70">
                        of {formatINR(goal.targetAmount)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-teal-950 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#257de0] dark:bg-[#338ced] transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-teal-300/70 font-mono-num">
                        {remaining === 0 ? 'Goal completed' : `${formatINR(remaining)} to go`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setContribGoalId(goal.id);
                          setContribAmount('');
                        }}
                        className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline min-h-[32px] px-1"
                      >
                        + Select for deposit
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Monthly Savings History */}
      <section className="sp-card p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          Monthly Savings History
        </h2>
        {monthlyHistory.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-teal-200/70">No savings contributions recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
            {monthlyHistory.map((item) => (
              <div key={item.monthKey} className="flex items-center justify-between py-3 text-sm">
                <span className="font-medium text-slate-900 dark:text-white">
                  {formatMonthLabel(item.monthKey)}
                </span>
                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  +{formatINR(item.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
