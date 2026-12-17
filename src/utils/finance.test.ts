import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAnalyticsReport,
  computeCycleMetrics,
  computeTotalAccumulatedSavings,
  generateDerivedAlerts,
  getBillDueStatus,
  getSalaryCycleWindow,
  validateNonNegativeAmount,
  validatePositiveAmount,
} from './finance';
import { createSeedState } from './seedData';

test('available balance and savings percentage follow exact formulas', () => {
  const ref = new Date(2026, 5, 11); // June 11, 2026
  const state = createSeedState();
  state.settings.monthlySalary = 25000;
  state.settings.salaryPaymentDay = 1;
  state.settings.budgetAllocation = { savings: 6000, bills: 9100, daily: 9900 };
  state.salaryRecords = [
    { id: 's1', monthKey: '2026-06', amount: 25000, paymentDate: '2026-06-01' },
  ];
  state.expenses = [
    {
      id: 'e1',
      amount: 6500,
      category: 'Rent',
      date: '2026-06-02',
      description: 'Rent',
      paymentMethod: 'Bank',
      bucket: 'bills',
      createdAt: '2026-06-02',
    },
    {
      id: 'e2',
      amount: 1900,
      category: 'Food',
      date: '2026-06-05',
      description: 'Groceries',
      paymentMethod: 'UPI',
      bucket: 'daily',
      createdAt: '2026-06-05',
    },
  ];
  state.savingsContributions = [
    {
      id: 'sc1',
      monthKey: '2026-06',
      date: '2026-06-03',
      amount: 6000,
      goalId: 'goal-emergency',
      note: 'SIP',
    },
  ];

  const metrics = computeCycleMetrics(state, ref);

  // Available balance = 25000 - (6500 + 1900) - 6000 = 10600
  assert.equal(metrics.totalExpenses, 8400);
  assert.equal(metrics.savingsContributions, 6000);
  assert.equal(metrics.availableBalance, 10600);

  // Savings percentage = (6000 / 25000) * 100 = 24%
  assert.equal(metrics.savingsPercentage, 24);

  // Budget remaining = allocated - spent
  assert.equal(metrics.buckets.bills.remaining, 9100 - 6500);
  assert.equal(metrics.buckets.daily.remaining, 9900 - 1900);
  assert.equal(metrics.buckets.savings.remaining, 0);
});

test('daily spending limit formula and exceeded warning trigger accurately', () => {
  // June 2026 has 30 days. On June 21 with paymentDay=1, next payday is July 1 => 10 days remaining.
  const ref = new Date(2026, 5, 21);
  const state = createSeedState();
  state.settings.monthlySalary = 25000;
  state.settings.salaryPaymentDay = 1;
  state.settings.budgetAllocation = { savings: 6000, bills: 9100, daily: 10000 };
  state.salaryRecords = [{ id: 's1', monthKey: '2026-06', amount: 25000, paymentDate: '2026-06-01' }];
  state.expenses = [
    {
      id: 'e1',
      amount: 5000,
      category: 'Food',
      date: '2026-06-10',
      description: 'Prior daily spend',
      paymentMethod: 'UPI',
      bucket: 'daily',
      createdAt: '2026-06-10',
    },
    {
      id: 'e2',
      amount: 650,
      category: 'Food',
      date: '2026-06-21',
      description: 'Today overspend',
      paymentMethod: 'UPI',
      bucket: 'daily',
      createdAt: '2026-06-21',
    },
  ];
  state.savingsContributions = [];

  const metrics = computeCycleMetrics(state, ref);
  assert.equal(metrics.cycle.remainingDays, 10);
  // Start-of-day remaining daily budget = 10000 - 5000 = 5000 => 5000 / 10 = 500/day
  assert.equal(metrics.dailyLimit.todayLimit, 500);
  assert.equal(metrics.dailyLimit.spentToday, 650);
  assert.equal(metrics.dailyLimit.remainingToday, -150);
  assert.equal(metrics.dailyLimit.isExceeded, true);
  assert.equal(metrics.dailyLimit.exceededBy, 150);

  const alerts = generateDerivedAlerts(state, metrics, ref);
  assert.ok(alerts.some((a) => a.type === 'daily_limit' && a.severity === 'danger'));
});

test('salary cycle window handles mid-month payment day cleanly', () => {
  // Payment day 10th. Reference date: June 5 -> cycle started May 10, next payday June 10 (5 days remaining)
  const w1 = getSalaryCycleWindow(new Date(2026, 5, 5), 10);
  assert.equal(w1.startDate, '2026-05-10');
  assert.equal(w1.endDate, '2026-06-09');
  assert.equal(w1.nextPayday, '2026-06-10');
  assert.equal(w1.daysUntilNextSalary, 5);

  // Reference date: June 15 -> cycle started June 10, next payday July 10 (25 days remaining)
  const w2 = getSalaryCycleWindow(new Date(2026, 5, 15), 10);
  assert.equal(w2.startDate, '2026-06-10');
  assert.equal(w2.endDate, '2026-07-09');
  assert.equal(w2.nextPayday, '2026-07-10');
  assert.equal(w2.daysUntilNextSalary, 25);
});

test('validation rejects negative, zero, and NaN amounts', () => {
  assert.equal(validatePositiveAmount(-100).valid, false);
  assert.equal(validatePositiveAmount(0).valid, false);
  assert.equal(validatePositiveAmount('abc').valid, false);
  assert.equal(validatePositiveAmount('450.5').valid, true);
  assert.equal(validatePositiveAmount('450.5').value, 450.5);

  assert.equal(validateNonNegativeAmount(-1).valid, false);
  assert.equal(validateNonNegativeAmount(0).valid, true);
});

test('accumulated savings avoids double-counting goal-linked contributions', () => {
  const state = createSeedState();
  state.savingsGoals = [
    { id: 'g1', name: 'Emergency', targetAmount: 50000, savedAmount: 10000, icon: 'shield', createdAt: '2026-01-01' },
  ];
  state.savingsContributions = [
    { id: 'c1', monthKey: '2026-06', date: '2026-06-02', amount: 3000, goalId: 'g1', note: 'Already in g1' },
    { id: 'c2', monthKey: '2026-06', date: '2026-06-03', amount: 2000, note: 'General unlinked savings' },
  ];
  // 10000 (goal) + 2000 (unlinked) = 12000 (not 15000!)
  assert.equal(computeTotalAccumulatedSavings(state), 12000);
});

test('recurring bill due status and analytics report calculate properly', () => {
  const ref = new Date(2026, 5, 10);
  const state = createSeedState();
  state.settings.monthlySalary = 25000;
  state.salaryRecords = [{ id: 's1', monthKey: '2026-06', amount: 25000, paymentDate: '2026-06-01' }];
  state.expenses = [
    {
      id: 'e1',
      amount: 1200,
      category: 'Food',
      date: '2026-06-05',
      description: 'Groceries',
      paymentMethod: 'UPI',
      bucket: 'daily',
      createdAt: '2026-06-05',
    },
  ];

  const dueSoon = getBillDueStatus(
    {
      id: 'b1',
      name: 'Electricity',
      category: 'Electricity',
      amount: 1200,
      dueDay: 12,
      paymentMethod: 'UPI',
      reminderDaysBefore: 5,
      lastPaidMonthKey: '2026-05',
      active: true,
    },
    ref,
    '2026-06'
  );
  assert.equal(dueSoon.status, 'due_soon');
  assert.equal(dueSoon.daysUntilDue, 2);

  const report = computeAnalyticsReport(state, 2026, 6);
  assert.equal(report.monthlySeries.length, 12);
  assert.equal(report.yearlySummary.totalIncome, 25000);
  assert.equal(report.categoryBreakdown.length, 1);
});

test('empty initial state has zero default values and computes cleanly without NaN', () => {
  const state = createSeedState();
  assert.equal(state.settings.monthlySalary, 0);
  assert.equal(state.expenses.length, 0);
  assert.equal(state.savingsGoals.length, 0);
  assert.equal(state.recurringBills.length, 0);
  assert.equal(state.smsTransactions.length, 0);
  assert.equal(state.notificationLog.length, 0);

  const metrics = computeCycleMetrics(state, new Date(2026, 11, 11));
  assert.equal(metrics.availableBalance, 0);
  assert.equal(metrics.savingsPercentage, 0);
  assert.equal(metrics.dailyLimit.todayLimit, 0);
  assert.equal(Number.isNaN(metrics.overallBudgetUtilizationPct), false);
});
