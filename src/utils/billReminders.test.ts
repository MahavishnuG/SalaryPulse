import test from 'node:test';
import assert from 'node:assert/strict';
import { BILL_REMINDER_ID_BASE, computeBillReminderSchedule } from './billReminders';
import type { RecurringBill } from '../types/finance';

const bill = (over: Partial<RecurringBill>): RecurringBill => ({
  id: 'b1',
  name: 'Bike EMI',
  category: 'EMI',
  amount: 3200,
  dueDay: 20,
  paymentMethod: 'Bank',
  reminderDaysBefore: 3,
  active: true,
  ...over,
});

test('reminder is scheduled N days before due date at 9 AM', () => {
  const now = new Date(2026, 11, 10, 12, 0); // 10 Dec 2026
  const [first, second] = computeBillReminderSchedule([bill({})], now);
  assert.equal(first.at.getTime(), new Date(2026, 11, 17, 9, 0).getTime());
  assert.equal(second.at.getTime(), new Date(2027, 0, 17, 9, 0).getTime());
  assert.equal(first.id, BILL_REMINDER_ID_BASE);
  assert.match(first.title, /due in 3 days/);
});

test('bills already paid this month only get next month reminder', () => {
  const now = new Date(2026, 11, 10, 12, 0);
  const out = computeBillReminderSchedule([bill({ lastPaidMonthKey: '2026-12' })], now);
  assert.equal(out.length, 1);
  assert.equal(out[0].at.getMonth(), 0);
});

test('past reminder times and inactive bills are skipped', () => {
  const now = new Date(2026, 11, 19, 12, 0); // reminder for 20 Dec was 17 Dec
  const out = computeBillReminderSchedule([bill({}), bill({ id: 'b2', active: false })], now);
  assert.equal(out.length, 1);
  assert.equal(out[0].billId, 'b1');
});

test('due day 31 is clamped to short months', () => {
  const now = new Date(2027, 1, 1, 8, 0); // 1 Feb 2027
  const out = computeBillReminderSchedule([bill({ dueDay: 31, reminderDaysBefore: 0 })], now);
  assert.equal(out[0].at.getTime(), new Date(2027, 1, 28, 9, 0).getTime());
});
