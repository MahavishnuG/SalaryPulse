export type ExpenseCategory =
  | 'Food'
  | 'Transportation'
  | 'Shopping'
  | 'Rent'
  | 'Electricity'
  | 'Mobile recharge'
  | 'Internet'
  | 'EMI'
  | 'Medical'
  | 'Entertainment'
  | 'Other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Transportation',
  'Shopping',
  'Rent',
  'Electricity',
  'Mobile recharge',
  'Internet',
  'EMI',
  'Medical',
  'Entertainment',
  'Other',
];

export const BILL_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Electricity',
  'Mobile recharge',
  'Internet',
  'EMI',
];

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank';

export const PAYMENT_METHODS: PaymentMethod[] = ['UPI', 'Card', 'Cash', 'Bank'];

export type BudgetBucket = 'savings' | 'bills' | 'daily';

export type NavTab = 'home' | 'transactions' | 'savings' | 'settings';

export type TransactionsSubTab = 'expenses' | 'income' | 'bills' | 'sms' | 'analytics';

export interface BudgetAllocation {
  savings: number;
  bills: number;
  daily: number;
}

export interface SalaryRecord {
  id: string;
  monthKey: string; // YYYY-MM
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  note?: string;
}

export interface Expense {
  id: string;
  amount: number;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
  description: string;
  paymentMethod: PaymentMethod;
  bucket?: 'bills' | 'daily';
  billId?: string; // Links expense to a paid recurring bill to avoid double-counting
  smsId?: string; // Links expense to an approved bank SMS to avoid double-counting
  createdAt: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  deadline?: string; // YYYY-MM-DD
  icon: 'shield' | 'bike' | 'car' | 'plane' | 'smartphone' | 'target';
  createdAt: string;
}

export interface SavingsContribution {
  id: string;
  monthKey: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  amount: number;
  goalId?: string;
  note: string;
}

export interface RecurringBill {
  id: string;
  name: string;
  category: ExpenseCategory;
  amount: number;
  dueDay: number; // 1..31
  paymentMethod: PaymentMethod;
  reminderDaysBefore: number;
  lastPaidMonthKey?: string; // YYYY-MM
  active: boolean;
}

export type NotificationCategory =
  | 'salary'
  | 'expense'
  | 'budget'
  | 'savings'
  | 'bill'
  | 'sms';

export interface NotificationSettings {
  upcomingBills: boolean;
  dailyLimitExceeded: boolean;
  monthlyBudgetExceeded: boolean;
  salaryReceived: boolean;
  savingsProgress: boolean;
  expenseAdded: boolean;
  unusualSpending: boolean;
  budgetThresholds: boolean;
  smsAlerts: boolean;
  browserPushEnabled: boolean;
}

export interface SmsTrackerSettings {
  enabled: boolean;
  autoApproveDebits: boolean;
  detectSalaryCredits: boolean;
  detectRefunds: boolean;
  ignoreDuplicates: boolean;
}

export type SmsTransactionKind =
  | 'debit'
  | 'credit'
  | 'refund'
  | 'salary_credit'
  | 'ignored_security'
  | 'unrecognized';

export type SmsItemStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'duplicate_ignored'
  | 'refund_logged'
  | 'income_added'
  | 'salary_logged'
  | 'security_ignored';

export interface ParsedSmsTransaction {
  id: string;
  rawText: string;
  sender: string;
  receivedAt: string; // ISO timestamp
  date: string; // YYYY-MM-DD
  kind: SmsTransactionKind;
  status: SmsItemStatus;
  amount: number;
  bankName: string;
  accountLast4?: string;
  merchant: string;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  referenceId?: string;
  fingerprint: string;
  linkedExpenseId?: string;
  linkedIncomeId?: string;
  note?: string;
}

export interface NotificationRecord {
  id: string;
  category: NotificationCategory;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  timestamp: string; // ISO string
  read: boolean;
  actionTab?: NavTab;
  actionSubTab?: TransactionsSubTab;
}

export interface UserProfile {
  name: string;
  /** Date of birth, YYYY-MM-DD */
  dob: string;
  createdAt: string;
  /** Small square JPEG (data URL), optional */
  photo?: string;
  /** Optional, kept for future use; not shown in the app */
  mobile?: string;
  /** Optional, kept for future use; not shown in the app */
  email?: string;
}

/** AI analysis is off unless the user turns it on and adds their own Gemini API key. */
export interface AiSettings {
  enabled: boolean;
  apiKey: string;
}

export interface AppSettings {
  /** Asked once after install; used for the welcome greeting */
  profile?: UserProfile;
  ai?: AiSettings;
  theme: 'light' | 'dark';
  currencySymbol: string;
  monthlySalary: number;
  salaryPaymentDay: number; // 1..28
  budgetAllocation: BudgetAllocation;
  pinEnabled: boolean;
  pinHash: string | null;
  biometricHintEnabled: boolean;
  notifications: NotificationSettings;
  smsTracker: SmsTrackerSettings;
}

export interface DerivedAlert {
  id: string;
  type: 'bill' | 'daily_limit' | 'budget' | 'salary' | 'savings' | 'sms';
  category: NotificationCategory;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  date: string;
}

/** Money received other than the monthly salary (UPI/bank credits, refunds, cashback, bonus...). */
export type IncomeSource = 'transfer' | 'refund' | 'cashback' | 'bonus' | 'interest' | 'other';

export interface IncomeEntry {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  source: IncomeSource;
  paymentMethod: PaymentMethod;
  smsId?: string;
  createdAt: string;
}

export interface AppState {
  version: number;
  settings: AppSettings;
  salaryRecords: SalaryRecord[];
  expenses: Expense[];
  incomes: IncomeEntry[];
  savingsGoals: SavingsGoal[];
  savingsContributions: SavingsContribution[];
  recurringBills: RecurringBill[];
  smsTransactions: ParsedSmsTransaction[];
  notificationLog: NotificationRecord[];
  dismissedAlertIds: string[];
}
