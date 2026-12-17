import * as XLSX from 'xlsx';
import { AppState } from '../types/finance';
import { createEmptyState } from './seedData';

const STORAGE_KEY = 'salarypulse_local_state_v1';

const LEGACY_SEED_SALARY_IDS = new Set(['sal-0', 'sal-1', 'sal-2', 'sal-3', 'sal-4', 'sal-5']);
const LEGACY_SEED_EXPENSE_RE = /^exp-[cpm]\d/;
const LEGACY_SEED_GOAL_IDS = new Set(['goal-emergency', 'goal-bike', 'goal-vacation', 'goal-mobile']);
const LEGACY_SEED_SAVINGS_IDS = new Set(['sav-c1', 'sav-c2', 'sav-p1', 'sav-m2', 'sav-m3', 'sav-m4', 'sav-m5']);
const LEGACY_SEED_BILL_IDS = new Set(['bill-rent', 'bill-electricity', 'bill-internet', 'bill-mobile', 'bill-emi']);
const LEGACY_SEED_SMS_IDS = new Set(['sms-seed-1']);
const LEGACY_SEED_NOTIF_IDS = new Set(['notif-seed-1', 'notif-seed-2', 'notif-seed-3']);

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const empty = createEmptyState();
      saveAppState(empty);
      return empty;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
      const empty = createEmptyState();
      saveAppState(empty);
      return empty;
    }
    const fallback = createEmptyState();

    // Migrate legacy v1/v2 sessions by stripping pre-populated demo/default items
    if ((parsed.version ?? 1) < 3) {
      const userSalaryRecords = (Array.isArray(parsed.salaryRecords) ? parsed.salaryRecords : []).filter(
        (r) => !LEGACY_SEED_SALARY_IDS.has(r.id)
      );
      const userExpenses = (Array.isArray(parsed.expenses) ? parsed.expenses : []).filter(
        (e) => !LEGACY_SEED_EXPENSE_RE.test(e.id)
      );
      const userGoals = (Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : []).filter(
        (g) => !LEGACY_SEED_GOAL_IDS.has(g.id)
      );
      const userSavings = (Array.isArray(parsed.savingsContributions) ? parsed.savingsContributions : []).filter(
        (s) => !LEGACY_SEED_SAVINGS_IDS.has(s.id)
      );
      const userBills = (Array.isArray(parsed.recurringBills) ? parsed.recurringBills : []).filter(
        (b) => !LEGACY_SEED_BILL_IDS.has(b.id)
      );
      const userSms = (Array.isArray(parsed.smsTransactions) ? parsed.smsTransactions : []).filter(
        (s) => !LEGACY_SEED_SMS_IDS.has(s.id)
      );
      const userNotifs = (Array.isArray(parsed.notificationLog) ? parsed.notificationLog : []).filter(
        (n) => !LEGACY_SEED_NOTIF_IDS.has(n.id)
      );

      const hasDefaultBudget =
        parsed.settings.monthlySalary === 25000 &&
        parsed.settings.budgetAllocation?.savings === 6000 &&
        parsed.settings.budgetAllocation?.bills === 9100 &&
        parsed.settings.budgetAllocation?.daily === 9900;

      const migrated: AppState = {
        version: 3,
        settings: {
          ...fallback.settings,
          ...parsed.settings,
          monthlySalary: hasDefaultBudget ? 0 : parsed.settings.monthlySalary ?? 0,
          budgetAllocation: hasDefaultBudget
            ? { savings: 0, bills: 0, daily: 0 }
            : {
                ...fallback.settings.budgetAllocation,
                ...(parsed.settings.budgetAllocation ?? {}),
              },
          notifications: {
            ...fallback.settings.notifications,
            ...(parsed.settings.notifications ?? {}),
          },
          smsTracker: {
            ...fallback.settings.smsTracker,
            ...(parsed.settings.smsTracker ?? {}),
          },
        },
        salaryRecords: userSalaryRecords,
        expenses: userExpenses,
        incomes: Array.isArray(parsed.incomes) ? parsed.incomes : [],
        savingsGoals: userGoals,
        savingsContributions: userSavings,
        recurringBills: userBills,
        smsTransactions: userSms,
        notificationLog: userNotifs,
        dismissedAlertIds: [],
      };
      saveAppState(migrated);
      return migrated;
    }

    return {
      version: 3,
      settings: {
        ...fallback.settings,
        ...parsed.settings,
        budgetAllocation: {
          ...fallback.settings.budgetAllocation,
          ...(parsed.settings.budgetAllocation ?? {}),
        },
        notifications: {
          ...fallback.settings.notifications,
          ...(parsed.settings.notifications ?? {}),
        },
        smsTracker: {
          ...fallback.settings.smsTracker,
          ...(parsed.settings.smsTracker ?? {}),
        },
      },
      salaryRecords: Array.isArray(parsed.salaryRecords) ? parsed.salaryRecords : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      incomes: Array.isArray(parsed.incomes) ? parsed.incomes : [],
      savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
      savingsContributions: Array.isArray(parsed.savingsContributions)
        ? parsed.savingsContributions
        : [],
      recurringBills: Array.isArray(parsed.recurringBills) ? parsed.recurringBills : [],
      smsTransactions: Array.isArray(parsed.smsTransactions) ? parsed.smsTransactions : [],
      notificationLog: Array.isArray(parsed.notificationLog) ? parsed.notificationLog : [],
      dismissedAlertIds: Array.isArray(parsed.dismissedAlertIds) ? parsed.dismissedAlertIds : [],
    };
  } catch {
    return createEmptyState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function hashPin(pin: string): Promise<string> {
  const salted = `salarypulse_pin_v1:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash when Web Crypto is unavailable
  let hash = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    hash ^= salted.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}`;
}

export function validateBackupPayload(data: unknown): { valid: boolean; state?: AppState; error?: string } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }
  const obj = data as Partial<AppState>;
  if (!obj.settings || typeof obj.settings.monthlySalary !== 'number' || obj.settings.monthlySalary < 0) {
    return { valid: false, error: 'Backup is missing valid salary settings.' };
  }
  if (!Array.isArray(obj.expenses) || !Array.isArray(obj.savingsGoals) || !Array.isArray(obj.recurringBills)) {
    return { valid: false, error: 'Backup is missing required financial tables.' };
  }
  const base = createEmptyState();
  const merged: AppState = {
    version: 3,
    settings: {
      ...base.settings,
      ...obj.settings,
      budgetAllocation: {
        ...base.settings.budgetAllocation,
        ...(obj.settings.budgetAllocation ?? {}),
      },
      notifications: {
        ...base.settings.notifications,
        ...(obj.settings.notifications ?? {}),
      },
      smsTracker: {
        ...base.settings.smsTracker,
        ...(obj.settings.smsTracker ?? {}),
      },
    },
    salaryRecords: Array.isArray(obj.salaryRecords) ? obj.salaryRecords : [],
    expenses: obj.expenses,
    incomes: Array.isArray(obj.incomes) ? obj.incomes : [],
    savingsGoals: obj.savingsGoals,
    savingsContributions: Array.isArray(obj.savingsContributions) ? obj.savingsContributions : [],
    recurringBills: obj.recurringBills,
    smsTransactions: Array.isArray(obj.smsTransactions) ? obj.smsTransactions : [],
    notificationLog: Array.isArray(obj.notificationLog) ? obj.notificationLog : [],
    dismissedAlertIds: Array.isArray(obj.dismissedAlertIds) ? obj.dismissedAlertIds : [],
  };
  return { valid: true, state: merged };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBackupJSON(state: AppState): void {
  // Never export raw PIN; keep only non-sensitive hash or clear lock on restore
  // The AI key stays on this phone; a backup file may be shared.
  const safe: AppState = state.settings.ai
    ? { ...state, settings: { ...state.settings, ai: { ...state.settings.ai, apiKey: '' } } }
    : state;
  const payload = JSON.stringify(safe, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `moneynest-backup-${dateTag}.json`);
}

function escapeCsvCell(val: string | number): string {
  const str = String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportExpensesCSV(state: AppState): void {
  const headers = ['Date', 'Category', 'Description', 'Payment Method', 'Bucket', 'Amount (INR)'];
  const rows = [...state.expenses]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => [
      e.date,
      e.category,
      e.description,
      e.paymentMethod,
      e.bucket ?? 'daily',
      e.amount,
    ]);
  const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `moneynest-expenses-${dateTag}.csv`);
}

export function exportWorkbookExcel(state: AppState): void {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    { Metric: 'Monthly Take-Home Salary (INR)', Value: state.settings.monthlySalary },
    { Metric: 'Salary Payment Day', Value: state.settings.salaryPaymentDay },
    { Metric: 'Savings Budget Allocation (INR)', Value: state.settings.budgetAllocation.savings },
    { Metric: 'Bills Budget Allocation (INR)', Value: state.settings.budgetAllocation.bills },
    { Metric: 'Daily Expense Budget Allocation (INR)', Value: state.settings.budgetAllocation.daily },
    { Metric: 'Total Expenses Logged', Value: state.expenses.length },
    { Metric: 'Other Income Entries', Value: (state.incomes ?? []).length },
    { Metric: 'Total Savings Goals', Value: state.savingsGoals.length },
    { Metric: 'Active Recurring Bills', Value: state.recurringBills.filter((b) => b.active).length },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  const expenseRows = [...state.expenses]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => ({
      Date: e.date,
      Category: e.category,
      Description: e.description,
      'Payment Method': e.paymentMethod,
      Bucket: e.bucket ?? 'daily',
      'Amount (INR)': e.amount,
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expenseRows), 'Expenses');

  const salaryRows = [...state.salaryRecords]
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    .map((r) => ({
      Month: r.monthKey,
      'Payment Date': r.paymentDate,
      'Amount (INR)': r.amount,
      Note: r.note ?? '',
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salaryRows), 'Salary History');

  const incomeRows = [...(state.incomes ?? [])]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((i) => ({
      Date: i.date,
      'From / Note': i.description,
      Type: i.source,
      'Received Via': i.paymentMethod,
      'From SMS': i.smsId ? 'Yes' : 'No',
      'Amount (INR)': i.amount,
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(incomeRows.length ? incomeRows : [{ Date: '', 'From / Note': 'No other income yet' }]),
    'Other Income'
  );

  const goalRows = state.savingsGoals.map((g) => ({
    Goal: g.name,
    'Saved (INR)': g.savedAmount,
    'Target (INR)': g.targetAmount,
    'Progress (%)': g.targetAmount > 0 ? Math.round((g.savedAmount / g.targetAmount) * 100) : 0,
    Deadline: g.deadline ?? '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(goalRows), 'Savings Goals');

  const billRows = state.recurringBills.map((b) => ({
    Bill: b.name,
    Category: b.category,
    'Amount (INR)': b.amount,
    'Due Day': b.dueDay,
    'Payment Method': b.paymentMethod,
    'Last Paid Month': b.lastPaidMonthKey ?? 'Unpaid',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(billRows), 'Recurring Bills');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `moneynest-report-${dateTag}.xlsx`);
}
