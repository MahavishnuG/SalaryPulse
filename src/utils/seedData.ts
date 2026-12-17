import { AppState } from '../types/finance';

export function createEmptyState(): AppState {
  return {
    version: 3,
    settings: {
      theme: 'light',
      currencySymbol: '₹',
      monthlySalary: 0,
      salaryPaymentDay: 1,
      budgetAllocation: {
        savings: 0,
        bills: 0,
        daily: 0,
      },
      pinEnabled: false,
      pinHash: null,
      biometricHintEnabled: true,
      notifications: {
        upcomingBills: true,
        dailyLimitExceeded: true,
        monthlyBudgetExceeded: true,
        salaryReceived: true,
        savingsProgress: true,
        expenseAdded: true,
        unusualSpending: true,
        budgetThresholds: true,
        smsAlerts: true,
        browserPushEnabled: false,
      },
      smsTracker: {
        enabled: true,
        autoApproveDebits: false,
        detectSalaryCredits: true,
        detectRefunds: true,
        ignoreDuplicates: true,
      },
    },
    salaryRecords: [],
    expenses: [],
    savingsGoals: [],
    savingsContributions: [],
    recurringBills: [],
    incomes: [],
    smsTransactions: [],
    notificationLog: [],
    dismissedAlertIds: [],
  };
}

// Keep alias exported so any existing imports continue working cleanly with empty state
export const createSeedState = createEmptyState;
