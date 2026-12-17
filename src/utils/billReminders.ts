import { RecurringBill } from '../types/finance';
import { formatINR, toMonthKey } from './finance';

export interface ScheduledReminder {
  id: number;
  billId: string;
  title: string;
  body: string;
  at: Date;
}

/** Notification ids 50000–50999 are reserved for bill reminders. */
export const BILL_REMINDER_ID_BASE = 50000;
const REMINDER_HOUR = 9; // 9:00 AM local time

function clampedDate(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(Math.max(day, 1), last));
}

/**
 * Works out the OS reminders to schedule for recurring bills: for this month and next,
 * remind `reminderDaysBefore` days before the due date at 9 AM — skipping bills already
 * paid for that month and reminder times already in the past.
 */
export function computeBillReminderSchedule(
  bills: RecurringBill[],
  now: Date = new Date(),
  monthsAhead = 2
): ScheduledReminder[] {
  const out: ScheduledReminder[] = [];
  const active = bills.filter((b) => b.active && b.amount > 0);

  active.forEach((bill, billIdx) => {
    for (let m = 0; m < monthsAhead; m++) {
      const due = clampedDate(now.getFullYear(), now.getMonth() + m, bill.dueDay);
      if (bill.lastPaidMonthKey && bill.lastPaidMonthKey === toMonthKey(due)) continue;

      const lead = Math.max(0, Math.floor(bill.reminderDaysBefore || 0));
      const at = new Date(due.getFullYear(), due.getMonth(), due.getDate() - lead, REMINDER_HOUR, 0, 0, 0);
      if (at.getTime() <= now.getTime()) continue;

      const dueLabel = due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      out.push({
        id: BILL_REMINDER_ID_BASE + billIdx * monthsAhead + m,
        billId: bill.id,
        title: lead === 0 ? `${bill.name} due today` : `${bill.name} due in ${lead} day${lead === 1 ? '' : 's'}`,
        body: `${formatINR(bill.amount)} due on ${dueLabel}. Tap to mark it paid.`,
        at,
      });
    }
  });

  return out;
}
