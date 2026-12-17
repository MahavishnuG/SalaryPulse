import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMonthInsights } from './insights';
import { createEmptyState } from './seedData';
import type { AppState } from '../types/finance';

function stateWith(): AppState {
  const s = createEmptyState();
  s.settings.monthlySalary = 40000;
  s.settings.budgetAllocation = { savings: 10000, bills: 15000, daily: 15000 };
  s.salaryRecords = [{ id: 's', monthKey: '2026-12', amount: 40000, paymentDate: '2026-12-01' }];
  const e = (id: string, amount: number, date: string, category: any, paymentMethod: any) =>
    ({ id, amount, date, category, paymentMethod, description: id, createdAt: date } as any);
  s.expenses = [
    e('rent', 12000, '2026-12-05', 'Rent', 'Bank'),
    e('food1', 300, '2026-12-07', 'Food', 'UPI'),
    e('food2', 700, '2026-12-07', 'Food', 'Cash'),
    e('bus', 100, '2026-12-08', 'Transportation', 'UPI'),
    e('nov', 999, '2026-11-30', 'Food', 'UPI'),
  ];
  s.incomes = [{ id: 'i', amount: 2000, date: '2026-12-10', description: 'Bonus', source: 'bonus', paymentMethod: 'Bank', createdAt: '2026-12-10' }];
  s.savingsContributions = [{ id: 'c', monthKey: '2026-12', date: '2026-12-02', amount: 8000, note: '' }];
  return s;
}

test('month insights add up', () => {
  const r = computeMonthInsights(stateWith(), '2026-12', new Date(2026, 11, 10, 12));
  assert.equal(r.totalSpent, 13100);
  assert.equal(r.daysElapsed, 10);
  assert.equal(r.avgPerDay, 1310);
  assert.equal(r.transactions, 4);
  assert.deepEqual(r.biggestDay, { date: '2026-12-05', amount: 12000 });
  assert.equal(r.noSpendDays, 7);
  assert.equal(r.byPayment[0].method, 'Bank');
  assert.equal(r.byPayment.find((p) => p.method === 'UPI')!.amount, 400);
  assert.equal(r.bucket.bills.spent, 12000);
  assert.equal(r.bucket.daily.spent, 1100);
  assert.equal(r.income.total, 42000);
  assert.equal(r.income.bySource[0].source, 'salary');
  assert.equal(r.saved, 8000);
  assert.equal(r.left, 42000 - 13100 - 8000);
  assert.equal(r.topExpenses[0].id, 'rent');
});

test('weekday totals and averages', () => {
  const r = computeMonthInsights(stateWith(), '2026-12', new Date(2026, 11, 10, 12));
  // 7 Dec 2026 is a Monday
  const mon = r.byWeekday[0];
  assert.equal(mon.label, 'Mon');
  assert.equal(mon.amount, 1000);
  assert.equal(mon.avg, 1000); // only one Monday (7th) has passed by the 10th
});

test('past months count every day', () => {
  const r = computeMonthInsights(stateWith(), '2026-11', new Date(2026, 11, 10, 12));
  assert.equal(r.daysElapsed, 30);
  assert.equal(r.totalSpent, 999);
});
