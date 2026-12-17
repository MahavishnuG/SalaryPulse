import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  Bell,
  LayoutGrid,
  Moon,
  PiggyBank,
  Plus,
  ReceiptText,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import {
  AppState,
  BILL_CATEGORIES,
  BudgetAllocation,
  Expense,
  ExpenseCategory,
  IncomeEntry,
  NavTab,
  NotificationCategory,
  NotificationRecord,
  NotificationSettings,
  ParsedSmsTransaction,
  RecurringBill,
  SavingsGoal,
  SmsTrackerSettings,
  TransactionsSubTab,
  AiSettings,
  UserProfile,
} from './types/finance';
import {
  computeCycleMetrics,
  formatINR,
  generateDerivedAlerts,
  isUnusuallyHighExpense,
  toDateISO,
} from './utils/finance';
import { isDuplicateSmsTransaction, parseBankSms } from './utils/smsParser';
import { createSeedState } from './utils/seedData';
import { loadAppState, saveAppState } from './utils/storage';
import { HomeDashboard } from './components/HomeDashboard';
import { TransactionsView } from './components/TransactionsView';
import { SavingsView } from './components/SavingsView';
import { SettingsView } from './components/SettingsView';
import { ExpenseModal } from './components/ExpenseModal';
import { SalaryBudgetModal } from './components/SalaryBudgetModal';
import { PinLockScreen } from './components/PinLockScreen';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import {
  AppOverlay,
  AppRoute,
  INITIAL_ROUTE,
  canGoBackInApp,
  closeOverlayInStack,
  getCurrentRoute,
  getTabSlideDirection,
  navigateTabInStack,
  parseHashToRoute,
  popRoute,
  pushRoute,
  routeToHash,
} from './utils/navigation';
import {
  deliverDeviceNotification,
  enableSmartDevicePush,
  onNotificationTapped,
  syncBillReminders,
  triggerHapticAlert,
} from './utils/notifications';
import { App as CapacitorApp } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { isNativeAndroid } from './native/platform';
import { LaunchIntro } from './components/LaunchIntro';
import { ProfileSetup } from './components/ProfileSetup';
import { displayName, firstName, greetingFor, isBirthday } from './utils/profile';
import {
  SmsAccessState,
  configureNativeSms,
  getSmsAccess,
  loadSmsSyncState,
  nativeSmsSupported,
  onLiveBankSms,
  openNativeAppSettings,
  readBankSmsSince,
  requestSmsAccess,
  saveSmsSyncState,
  smsKey,
} from './native/smsTracker';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'savings', label: 'Savings', icon: PiggyBank },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [navStack, setNavStack] = useState<AppRoute[]>([INITIAL_ROUTE]);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const navStackRef = useRef<AppRoute[]>(navStack);
  navStackRef.current = navStack;
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const initial = loadAppState();
    return Boolean(initial.settings.pinEnabled && initial.settings.pinHash);
  });
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;
  const [toast, setToast] = useState<string | null>(null);
  const [pushBanner, setPushBanner] = useState<{
    id: string;
    title: string;
    body: string;
    actionTab?: NavTab;
    actionSubTab?: TransactionsSubTab;
  } | null>(null);

  const currentRoute = getCurrentRoute(navStack);
  const activeTab = currentRoute.tab;
  const transactionsSubTab = currentRoute.subTab;
  const isExpenseModalOpen = currentRoute.overlay === 'expense';
  const isSalaryModalOpen = currentRoute.overlay === 'salary';
  const isNotifDrawerOpen = currentRoute.overlay === 'notifications';
  const canGoBack = canGoBackInApp(navStack);

  // Persist every state change to local device storage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Keep HTML .dark class and theme-color meta synced
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    // Android status bar icons: dark icons on the light theme, light icons on the dark theme
    if (isNativeAndroid()) {
      void SystemBars.setStyle({
        style: state.settings.theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
      }).catch(() => undefined);
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', state.settings.theme === 'dark' ? '#0b0b0d' : '#f2f3f5');
    }
  }, [state.settings.theme]);

  const [toastAction, setToastAction] = useState<{ label: string; run: () => void } | null>(null);
  const showToast = (msg: string) => {
    setToastAction(null);
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => {
      setToast(null);
      setToastAction(null);
    }, toastAction ? 5000 : 3200);
    return () => window.clearTimeout(t);
  }, [toast, toastAction]);

  const metrics = useMemo(() => computeCycleMetrics(state, new Date()), [state]);
  const alerts = useMemo(() => generateDerivedAlerts(state, metrics, new Date()), [state, metrics]);

  const unreadNotifCount = useMemo(
    () => state.notificationLog.filter((n) => !n.read).length + alerts.length,
    [state.notificationLog, alerts]
  );

  const recentCycleExpenses = useMemo(
    () => [...metrics.cycleExpenses].sort((a, b) => b.date.localeCompare(a.date)),
    [metrics.cycleExpenses]
  );

  useEffect(() => {
    if (!pushBanner) return;
    const t = window.setTimeout(() => setPushBanner(null), 4200);
    return () => window.clearTimeout(t);
  }, [pushBanner]);

  // While importing SMS in bulk (or handling SMS that arrived in the background) we still log
  // notifications in-app, but skip status-bar pushes: the native layer already notified the user.
  const silentPushRef = useRef(false);

  // Local push + persistent notification log helper
  const dispatchLocalNotifications = (
    items: Array<{
      category: NotificationCategory;
      severity: 'info' | 'warning' | 'danger' | 'success';
      title: string;
      message: string;
      actionTab?: NavTab;
      actionSubTab?: TransactionsSubTab;
    }>,
    browserPushAllowed: boolean
  ): NotificationRecord[] => {
    const nowIso = new Date().toISOString();
    const created: NotificationRecord[] = items.map((item, idx) => ({
      id: `notif-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      ...item,
      timestamp: nowIso,
      read: false,
    }));

    if (browserPushAllowed && !silentPushRef.current && created.length > 0) {
      const lead = created[0];
      triggerHapticAlert();
      setPushBanner({
        id: lead.id,
        title: lead.title,
        body: lead.message,
        actionTab: lead.actionTab,
        actionSubTab: lead.actionSubTab,
      });
      void deliverDeviceNotification(lead.title, lead.message, lead.id, {
        tab: lead.actionTab,
        subTab: lead.actionSubTab,
      });
    }

    return created;
  };

  const evaluatePostExpenseAlerts = (
    prevState: AppState,
    nextState: AppState,
    addedAmount: number,
    addedDesc: string,
    addedCategory: ExpenseCategory,
    fromSms = false
  ): NotificationRecord[] => {
    const prefs = nextState.settings.notifications;
    const prevMetrics = computeCycleMetrics(prevState, new Date());
    const nextMetrics = computeCycleMetrics(nextState, new Date());
    const queued: Array<{
      category: NotificationCategory;
      severity: 'info' | 'warning' | 'danger' | 'success';
      title: string;
      message: string;
      actionTab?: NavTab;
      actionSubTab?: TransactionsSubTab;
    }> = [];

    if (!fromSms && prefs.expenseAdded) {
      queued.push({
        category: 'expense',
        severity: 'success',
        title: 'Expense Added',
        message: `${formatINR(addedAmount)} for ${addedDesc} (${addedCategory}) has been recorded.`,
        actionTab: 'transactions',
        actionSubTab: 'expenses',
      });
    }

    if (prefs.unusualSpending && isUnusuallyHighExpense(addedAmount, prevMetrics)) {
      queued.push({
        category: 'expense',
        severity: 'warning',
        title: 'High Spending Alert',
        message: `Unusually high expense of ${formatINR(addedAmount)} detected for ${addedDesc}.`,
        actionTab: 'transactions',
        actionSubTab: 'expenses',
      });
    }

    if (
      prefs.dailyLimitExceeded &&
      nextMetrics.dailyLimit.isExceeded &&
      (!prevMetrics.dailyLimit.isExceeded ||
        nextMetrics.dailyLimit.spentToday > prevMetrics.dailyLimit.spentToday)
    ) {
      queued.push({
        category: 'expense',
        severity: 'danger',
        title: 'Spending Alert',
        message: `You have exceeded today's spending limit of ${formatINR(nextMetrics.dailyLimit.todayLimit)} by ${formatINR(nextMetrics.dailyLimit.exceededBy)}.`,
        actionTab: 'home',
      });
    }

    const prevPct = Math.floor(prevMetrics.overallBudgetUtilizationPct);
    const nextPct = Math.floor(nextMetrics.overallBudgetUtilizationPct);
    if (prefs.monthlyBudgetExceeded && nextPct >= 100 && prevPct < 100) {
      queued.push({
        category: 'budget',
        severity: 'danger',
        title: 'Budget Alert',
        message: `Monthly budget exceeded — you have used ${nextPct}% of your planned expense budget.`,
        actionTab: 'home',
      });
    } else if (prefs.budgetThresholds && nextPct >= 90 && prevPct < 90) {
      queued.push({
        category: 'budget',
        severity: 'warning',
        title: 'Budget Alert',
        message: `You have used ${nextPct}% of your monthly budget.`,
        actionTab: 'home',
      });
    } else if (prefs.budgetThresholds && nextPct >= 75 && prevPct < 75) {
      queued.push({
        category: 'budget',
        severity: 'info',
        title: 'Budget Alert',
        message: `You have used ${nextPct}% of your monthly budget.`,
        actionTab: 'home',
      });
    }

    return dispatchLocalNotifications(queued, prefs.browserPushEnabled);
  };

  // Handlers
  const handleSaveExpense = (
    expenseData: Omit<Expense, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    setState((prev) => {
      if (existingId) {
        return {
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.id === existingId ? { ...e, ...expenseData } : e
          ),
        };
      }
      const nextExpense: Expense = {
        ...expenseData,
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: toDateISO(new Date()),
      };
      const nextState: AppState = {
        ...prev,
        expenses: [nextExpense, ...prev.expenses],
      };
      const newNotifs = evaluatePostExpenseAlerts(
        prev,
        nextState,
        expenseData.amount,
        expenseData.description,
        expenseData.category
      );
      return {
        ...nextState,
        notificationLog: [...newNotifs, ...prev.notificationLog].slice(0, 60),
      };
    });
    setEditingExpense(null);
    showToast(existingId ? 'Expense updated.' : 'Expense added.');
  };

  const handleDeleteExpense = (id: string) => {
    const removed = state.expenses.find((e) => e.id === id);
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    if (!removed) return;
    setToastAction({
      label: 'Undo',
      run: () => {
        setState((prev) =>
          prev.expenses.some((e) => e.id === removed.id)
            ? prev
            : { ...prev, expenses: [removed, ...prev.expenses] }
        );
        setToast('Expense restored.');
        setToastAction(null);
      },
    });
    setToast(`Deleted "${removed.description}".`);
  };

  const handleSaveSalaryPlan = (payload: {
    monthlySalary: number;
    salaryPaymentDay: number;
    budgetAllocation: BudgetAllocation;
    note?: string;
  }) => {
    const cycleKey = metrics.cycle.cycleKey;
    const todayISO = toDateISO(new Date());
    setState((prev) => {
      const existingIdx = prev.salaryRecords.findIndex((r) => r.monthKey === cycleKey);
      const nextRecords = [...prev.salaryRecords];
      if (existingIdx >= 0) {
        nextRecords[existingIdx] = {
          ...nextRecords[existingIdx],
          amount: payload.monthlySalary,
          note: payload.note ?? nextRecords[existingIdx].note,
        };
      } else {
        nextRecords.unshift({
          id: `sal-${Date.now()}`,
          monthKey: cycleKey,
          amount: payload.monthlySalary,
          paymentDate: todayISO,
          note: payload.note || 'Monthly take-home salary',
        });
      }

      const newNotifs = prev.settings.notifications.salaryReceived
        ? dispatchLocalNotifications(
            [
              {
                category: 'salary',
                severity: 'success',
                title: 'Salary Received',
                message: `Your monthly salary of ${formatINR(payload.monthlySalary)} has been recorded.`,
                actionTab: 'home',
              },
            ],
            prev.settings.notifications.browserPushEnabled
          )
        : [];

      return {
        ...prev,
        settings: {
          ...prev.settings,
          monthlySalary: payload.monthlySalary,
          salaryPaymentDay: payload.salaryPaymentDay,
          budgetAllocation: payload.budgetAllocation,
        },
        salaryRecords: nextRecords,
        notificationLog: [...newNotifs, ...prev.notificationLog].slice(0, 60),
      };
    });
    showToast('Salary and monthly budget plan saved.');
  };

  const handleAddBill = (billData: Omit<RecurringBill, 'id'>) => {
    setState((prev) => ({
      ...prev,
      recurringBills: [
        {
          ...billData,
          id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        },
        ...prev.recurringBills,
      ],
    }));
    showToast('Recurring bill added.');
  };

  const handlePayBill = (billId: string, logAsExpense: boolean) => {
    const cycleKey = metrics.cycle.cycleKey;
    const todayISO = toDateISO(new Date());
    setState((prev) => {
      const target = prev.recurringBills.find((b) => b.id === billId);
      if (!target || target.lastPaidMonthKey === cycleKey) {
        return prev;
      }

      const alreadyLogged = prev.expenses.some(
        (e) =>
          e.billId === billId &&
          e.date >= metrics.cycle.startDate &&
          e.date <= metrics.cycle.endDate
      );

      const nextExpenses =
        logAsExpense && !alreadyLogged
          ? [
              {
                id: `exp-bill-${Date.now()}`,
                amount: target.amount,
                category: target.category,
                date: todayISO,
                description: `${target.name} (Recurring Bill)`,
                paymentMethod: target.paymentMethod,
                bucket: 'bills' as const,
                billId: target.id,
                createdAt: todayISO,
              },
              ...prev.expenses,
            ]
          : prev.expenses;

      const confirmNotifs = prev.settings.notifications.upcomingBills
        ? dispatchLocalNotifications(
            [
              {
                category: 'bill',
                severity: 'success',
                title: 'Bill Payment Confirmed',
                message: `${target.name} of ${formatINR(target.amount)} marked paid via ${target.paymentMethod}.`,
                actionTab: 'transactions',
                actionSubTab: 'bills',
              },
            ],
            prev.settings.notifications.browserPushEnabled
          )
        : [];

      return {
        ...prev,
        expenses: nextExpenses,
        recurringBills: prev.recurringBills.map((b) =>
          b.id === billId ? { ...b, lastPaidMonthKey: cycleKey } : b
        ),
        notificationLog: [...confirmNotifs, ...prev.notificationLog].slice(0, 60),
      };
    });
    showToast(logAsExpense ? 'Bill marked paid and logged as expense.' : 'Bill marked paid.');
  };

  const handleDeleteBill = (billId: string) => {
    setState((prev) => ({
      ...prev,
      recurringBills: prev.recurringBills.filter((b) => b.id !== billId),
    }));
    showToast('Recurring bill removed.');
  };

  const handleCreateGoal = (goalData: Omit<SavingsGoal, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: [
        {
          ...goalData,
          id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: toDateISO(new Date()),
        },
        ...prev.savingsGoals,
      ],
    }));
    showToast(`Savings goal "${goalData.name}" created.`);
  };

  const handleDeleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== goalId),
    }));
    showToast('Savings goal deleted.');
  };

  const handleAddSavingsContribution = (payload: {
    amount: number;
    goalId?: string;
    note: string;
  }) => {
    const todayISO = toDateISO(new Date());
    const cycleKey = metrics.cycle.cycleKey;
    setState((prev) => {
      const nextState: AppState = {
        ...prev,
        savingsContributions: [
          {
            id: `sav-${Date.now()}`,
            monthKey: cycleKey,
            date: todayISO,
            amount: payload.amount,
            goalId: payload.goalId,
            note: payload.note,
          },
          ...prev.savingsContributions,
        ],
        savingsGoals: payload.goalId
          ? prev.savingsGoals.map((g) =>
              g.id === payload.goalId
                ? { ...g, savedAmount: g.savedAmount + payload.amount }
                : g
            )
          : prev.savingsGoals,
      };

      const nextMetrics = computeCycleMetrics(nextState, new Date());
      const savNotifs = prev.settings.notifications.savingsProgress
        ? dispatchLocalNotifications(
            [
              nextMetrics.buckets.savings.utilizationPct >= 100
                ? {
                    category: 'savings',
                    severity: 'success',
                    title: 'Savings Target Achieved',
                    message: `Monthly savings target reached! You have saved ${formatINR(nextMetrics.savingsContributions)} (${nextMetrics.savingsPercentage.toFixed(1)}% of salary).`,
                    actionTab: 'savings',
                  }
                : {
                    category: 'savings',
                    severity: 'info',
                    title: 'Savings Milestone',
                    message: `${formatINR(payload.amount)} saved — ${Math.round(nextMetrics.buckets.savings.utilizationPct)}% of your monthly savings target complete.`,
                    actionTab: 'savings',
                  },
            ],
            prev.settings.notifications.browserPushEnabled
          )
        : [];

      return {
        ...nextState,
        notificationLog: [...savNotifs, ...prev.notificationLog].slice(0, 60),
      };
    });
    showToast('Savings contribution recorded.');
  };

  // Smart Bank SMS Tracker handlers
  const handleUpdateSmsSettings = (smsTracker: SmsTrackerSettings) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, smsTracker },
    }));
  };

  const handleScanSms = (
    rawText: string,
    sender: string,
    options: { receivedAt?: Date; fromDevice?: boolean } = {}
  ): { ok: boolean; summary: string; kind?: string; pending?: boolean } => {
    const now = options.receivedAt ?? new Date();
    const parsed = parseBankSms(rawText, sender, now);
    const uid = () => `sms-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const prefs = state.settings.notifications;
    const tracker = state.settings.smsTracker;

    if (parsed.kind === 'ignored_security') {
      if (options.fromDevice) {
        return { ok: true, summary: 'Security message skipped.', kind: 'ignored_security' };
      }
      const secItem: ParsedSmsTransaction = {
        id: uid(),
        rawText: '[Security / OTP message hidden]',
        sender,
        receivedAt: now.toISOString(),
        date: parsed.date,
        kind: 'ignored_security',
        status: 'security_ignored',
        amount: 0,
        bankName: parsed.bankName,
        merchant: 'OTP / Security Code',
        category: 'Other',
        paymentMethod: 'Bank',
        fingerprint: parsed.fingerprint,
        note: parsed.reason,
      };
      setState((prev) => ({
        ...prev,
        smsTransactions: [secItem, ...prev.smsTransactions].slice(0, 100),
      }));
      return {
        ok: true,
        summary: 'OTP / security message ignored automatically for your privacy.',
      };
    }

    if (parsed.kind === 'unrecognized') {
      return {
        ok: false,
        summary: parsed.reason || 'Could not detect a valid bank transaction amount in this SMS.',
        kind: 'unrecognized',
      };
    }

    const isDup =
      tracker.ignoreDuplicates &&
      isDuplicateSmsTransaction(parsed, state.smsTransactions, state.expenses);

    if (isDup) {
      const dupItem: ParsedSmsTransaction = {
        id: uid(),
        rawText,
        sender,
        receivedAt: now.toISOString(),
        date: parsed.date,
        kind: parsed.kind,
        status: 'duplicate_ignored',
        amount: parsed.amount,
        bankName: parsed.bankName,
        accountLast4: parsed.accountLast4,
        merchant: parsed.merchant,
        category: parsed.category,
        paymentMethod: parsed.paymentMethod,
        referenceId: parsed.referenceId,
        fingerprint: parsed.fingerprint,
      };
      const dupNotifs = prefs.smsAlerts
        ? dispatchLocalNotifications(
            [
              {
                category: 'sms',
                severity: 'warning',
                title: 'Duplicate Transaction Ignored',
                message: `Duplicate ${parsed.bankName} transaction of ${formatINR(parsed.amount)} at ${parsed.merchant} was ignored.`,
                actionTab: 'transactions',
                actionSubTab: 'sms',
              },
            ],
            prefs.browserPushEnabled
          )
        : [];
      setState((prev) => ({
        ...prev,
        smsTransactions: [dupItem, ...prev.smsTransactions].slice(0, 100),
        notificationLog: [...dupNotifs, ...prev.notificationLog].slice(0, 60),
      }));
      showToast('Duplicate transaction ignored.');
      return {
        ok: true,
        summary: `Duplicate ${parsed.bankName} transaction of ${formatINR(parsed.amount)} ignored — no double-counting.`,
        kind: 'duplicate',
      };
    }

    // Money received (UPI / bank credit, refund, cashback): waits for approval, then becomes income
    if (parsed.kind === 'refund' || parsed.kind === 'credit') {
      if (parsed.kind === 'refund' && !tracker.detectRefunds) {
        return { ok: true, summary: 'Refund detection is turned off.', kind: 'refund' };
      }
      const creditItem: ParsedSmsTransaction = {
        id: uid(),
        rawText,
        sender,
        receivedAt: now.toISOString(),
        date: parsed.date,
        kind: parsed.kind,
        status: 'pending_approval',
        amount: parsed.amount,
        bankName: parsed.bankName,
        accountLast4: parsed.accountLast4,
        merchant: parsed.merchant,
        category: parsed.category,
        paymentMethod: parsed.paymentMethod,
        referenceId: parsed.referenceId,
        fingerprint: parsed.fingerprint,
      };
      const isRefund = parsed.kind === 'refund';
      const creditNotifs = prefs.smsAlerts
        ? dispatchLocalNotifications(
            [
              {
                category: 'sms',
                severity: 'success',
                title: isRefund ? 'Refund received' : 'Money received',
                message: `${formatINR(parsed.amount)} credited to your ${parsed.bankName} account${
                  parsed.merchant ? ` from ${parsed.merchant}` : ''
                }. Tap to add it to your income.`,
                actionTab: 'transactions',
                actionSubTab: 'sms',
              },
            ],
            prefs.browserPushEnabled
          )
        : [];
      setState((prev) => ({
        ...prev,
        smsTransactions: [creditItem, ...prev.smsTransactions].slice(0, 100),
        notificationLog: [...creditNotifs, ...prev.notificationLog].slice(0, 60),
      }));
      showToast(`${formatINR(parsed.amount)} received — waiting for your approval.`);
      return {
        ok: true,
        summary: `${isRefund ? 'Refund' : 'Credit'} of ${formatINR(parsed.amount)} from ${parsed.merchant}. Waiting for your approval below.`,
        kind: parsed.kind,
        pending: true,
      };
    }

    if (parsed.kind === 'salary_credit') {
      const salItem: ParsedSmsTransaction = {
        id: uid(),
        rawText,
        sender,
        receivedAt: now.toISOString(),
        date: parsed.date,
        kind: 'salary_credit',
        status: 'salary_logged',
        amount: parsed.amount,
        bankName: parsed.bankName,
        accountLast4: parsed.accountLast4,
        merchant: parsed.merchant,
        category: 'Other',
        paymentMethod: 'Bank',
        referenceId: parsed.referenceId,
        fingerprint: parsed.fingerprint,
      };
      const cycleKey = metrics.cycle.cycleKey;
      const salNotifs =
        prefs.salaryReceived && tracker.detectSalaryCredits
          ? dispatchLocalNotifications(
              [
                {
                  category: 'salary',
                  severity: 'success',
                  title: 'Salary Received',
                  message: `Your monthly salary of ${formatINR(parsed.amount)} has been recorded from ${parsed.bankName}.`,
                  actionTab: 'home',
                },
              ],
              prefs.browserPushEnabled
            )
          : [];
      setState((prev) => {
        const existingIdx = prev.salaryRecords.findIndex((r) => r.monthKey === cycleKey);
        const nextRecords = [...prev.salaryRecords];
        if (existingIdx >= 0) {
          nextRecords[existingIdx] = {
            ...nextRecords[existingIdx],
            amount: parsed.amount,
            note: `Detected from ${parsed.bankName} SMS`,
          };
        } else {
          nextRecords.unshift({
            id: `sal-${Date.now()}`,
            monthKey: cycleKey,
            amount: parsed.amount,
            paymentDate: parsed.date,
            note: `Detected from ${parsed.bankName} SMS`,
          });
        }
        return {
          ...prev,
          settings: { ...prev.settings, monthlySalary: parsed.amount },
          salaryRecords: nextRecords,
          smsTransactions: [salItem, ...prev.smsTransactions].slice(0, 100),
          notificationLog: [...salNotifs, ...prev.notificationLog].slice(0, 60),
        };
      });
      showToast(`Salary of ${formatINR(parsed.amount)} recorded from SMS.`);
      return {
        ok: true,
        summary: `Salary Received – ${formatINR(parsed.amount)} recorded from ${parsed.bankName}.`,
        kind: 'salary_credit',
      };
    }

    // Bank Debit SMS: either Auto-Approve or Pending Approval Queue
    const smsId = uid();

    if (tracker.autoApproveDebits) {
      const expId = `exp-sms-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const newExpense: Expense = {
        id: expId,
        amount: parsed.amount,
        category: parsed.category,
        date: parsed.date,
        description: `${parsed.merchant} (${parsed.bankName})`,
        paymentMethod: parsed.paymentMethod,
        bucket: BILL_CATEGORIES.includes(parsed.category) ? 'bills' : 'daily',
        smsId,
        createdAt: toDateISO(now),
      };
      const approvedItem: ParsedSmsTransaction = {
        id: smsId,
        rawText,
        sender,
        receivedAt: now.toISOString(),
        date: parsed.date,
        kind: 'debit',
        status: 'approved',
        amount: parsed.amount,
        bankName: parsed.bankName,
        accountLast4: parsed.accountLast4,
        merchant: parsed.merchant,
        category: parsed.category,
        paymentMethod: parsed.paymentMethod,
        referenceId: parsed.referenceId,
        fingerprint: parsed.fingerprint,
        linkedExpenseId: expId,
      };
      setState((prev) => {
        const nextState: AppState = {
          ...prev,
          expenses: [newExpense, ...prev.expenses],
          smsTransactions: [approvedItem, ...prev.smsTransactions].slice(0, 100),
        };
        const smsNotifs = prev.settings.notifications.smsAlerts
          ? dispatchLocalNotifications(
              [
                {
                  category: 'sms',
                  severity: 'info',
                  title: 'Bank Transaction',
                  message: `${formatINR(parsed.amount)} debited from your ${parsed.bankName} account.`,
                  actionTab: 'transactions',
                  actionSubTab: 'sms',
                },
                {
                  category: 'sms',
                  severity: 'success',
                  title: 'Transaction Added',
                  message: `${formatINR(parsed.amount)} at ${parsed.merchant} automatically added to ${parsed.category}.`,
                  actionTab: 'transactions',
                  actionSubTab: 'expenses',
                },
              ],
              prev.settings.notifications.browserPushEnabled
            )
          : [];
        const thresholdNotifs = evaluatePostExpenseAlerts(
          prev,
          nextState,
          parsed.amount,
          newExpense.description,
          parsed.category,
          true
        );
        return {
          ...nextState,
          notificationLog: [...smsNotifs, ...thresholdNotifs, ...prev.notificationLog].slice(0, 60),
        };
      });
      showToast(`Auto-added ${formatINR(parsed.amount)} from ${parsed.bankName} SMS.`);
      return {
        ok: true,
        summary: `Bank Transaction – ${formatINR(parsed.amount)} debited from ${parsed.bankName} and auto-added to ${parsed.category}.`,
        kind: 'debit',
      };
    }

    // Manual approval queue
    const pendingItem: ParsedSmsTransaction = {
      id: smsId,
      rawText,
      sender,
      receivedAt: now.toISOString(),
      date: parsed.date,
      kind: 'debit',
      status: 'pending_approval',
      amount: parsed.amount,
      bankName: parsed.bankName,
      accountLast4: parsed.accountLast4,
      merchant: parsed.merchant,
      category: parsed.category,
      paymentMethod: parsed.paymentMethod,
      referenceId: parsed.referenceId,
      fingerprint: parsed.fingerprint,
    };

    const pendingNotifs = prefs.smsAlerts
      ? dispatchLocalNotifications(
          [
            {
              category: 'sms',
              severity: 'info',
              title: 'Bank Transaction',
              message: `${formatINR(parsed.amount)} debited from your ${parsed.bankName} account.`,
              actionTab: 'transactions',
              actionSubTab: 'sms',
            },
            {
              category: 'sms',
              severity: 'warning',
              title: 'Transaction Approval',
              message: 'A new bank transaction is waiting for your confirmation.',
              actionTab: 'transactions',
              actionSubTab: 'sms',
            },
          ],
          prefs.browserPushEnabled
        )
      : [];

    setState((prev) => ({
      ...prev,
      smsTransactions: [pendingItem, ...prev.smsTransactions].slice(0, 100),
      notificationLog: [...pendingNotifs, ...prev.notificationLog].slice(0, 60),
    }));
    showToast(`Detected ${formatINR(parsed.amount)} from ${parsed.bankName} — waiting for approval.`);
    return {
      ok: true,
      summary: `Bank Transaction – ${formatINR(parsed.amount)} debited from your ${parsed.bankName} account. Waiting for your approval below.`,
      kind: 'debit',
      pending: true,
    };
  };

  /* ------------------------------ Income ------------------------------ */
  const handleAddIncome = (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => {
    const income: IncomeEntry = {
      ...entry,
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: toDateISO(new Date()),
    };
    setState((prev) => ({ ...prev, incomes: [income, ...prev.incomes] }));
    showToast(`Income of ${formatINR(income.amount)} added.`);
  };

  const handleDeleteIncome = (id: string) => {
    const removed = state.incomes.find((i) => i.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      incomes: prev.incomes.filter((i) => i.id !== id),
      // An SMS credit that is removed from income can be approved again later
      smsTransactions: prev.smsTransactions.map((sms) =>
        sms.linkedIncomeId === id ? { ...sms, status: 'pending_approval', linkedIncomeId: undefined } : sms
      ),
    }));
    setToastAction({
      label: 'Undo',
      run: () => {
        setState((prev) =>
          prev.incomes.some((i) => i.id === removed.id)
            ? prev
            : {
                ...prev,
                incomes: [removed, ...prev.incomes],
                smsTransactions: prev.smsTransactions.map((sms) =>
                  removed.smsId && sms.id === removed.smsId
                    ? { ...sms, status: 'income_added', linkedIncomeId: removed.id }
                    : sms
                ),
              }
        );
        setToast('Income restored.');
        setToastAction(null);
      },
    });
    setToast(`Deleted "${removed.description}".`);
  };

  const handleApproveSms = (smsId: string, chosenCategory: ExpenseCategory) => {
    const pendingCredit = state.smsTransactions.find(
      (s) => s.id === smsId && s.status === 'pending_approval' && (s.kind === 'credit' || s.kind === 'refund')
    );
    if (pendingCredit) {
      const incomeId = `inc-sms-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setState((prev) => {
        const target = prev.smsTransactions.find((s) => s.id === smsId);
        if (!target || target.status !== 'pending_approval') return prev;
        if (prev.incomes.some((i) => i.smsId === smsId)) return prev;
        const income: IncomeEntry = {
          id: incomeId,
          amount: target.amount,
          date: target.date,
          description: target.merchant,
          source: target.kind === 'refund' ? 'refund' : 'transfer',
          paymentMethod: target.paymentMethod,
          smsId: target.id,
          createdAt: toDateISO(new Date()),
        };
        return {
          ...prev,
          incomes: [income, ...prev.incomes],
          smsTransactions: prev.smsTransactions.map((s) =>
            s.id === smsId ? { ...s, status: 'income_added', linkedIncomeId: incomeId } : s
          ),
        };
      });
      showToast(`${formatINR(pendingCredit.amount)} added to income.`);
      return;
    }
    setState((prev) => {
      const target = prev.smsTransactions.find((s) => s.id === smsId);
      if (!target || target.status !== 'pending_approval') return prev;
      // Guard against double-counting if expense already linked
      if (prev.expenses.some((e) => e.smsId === smsId)) return prev;

      const expId = `exp-sms-${Date.now()}`;
      const newExpense: Expense = {
        id: expId,
        amount: target.amount,
        category: chosenCategory,
        date: target.date,
        description: `${target.merchant} (${target.bankName})`,
        paymentMethod: target.paymentMethod,
        bucket: BILL_CATEGORIES.includes(chosenCategory) ? 'bills' : 'daily',
        smsId: target.id,
        createdAt: toDateISO(new Date()),
      };

      const nextState: AppState = {
        ...prev,
        expenses: [newExpense, ...prev.expenses],
        smsTransactions: prev.smsTransactions.map((s) =>
          s.id === smsId
            ? { ...s, category: chosenCategory, status: 'approved', linkedExpenseId: expId }
            : s
        ),
      };

      const addedNotifs = prev.settings.notifications.smsAlerts
        ? dispatchLocalNotifications(
            [
              {
                category: 'sms',
                severity: 'success',
                title: 'Transaction Added',
                message: `${formatINR(target.amount)} at ${target.merchant} successfully added to ${chosenCategory}.`,
                actionTab: 'transactions',
                actionSubTab: 'expenses',
              },
            ],
            prev.settings.notifications.browserPushEnabled
          )
        : [];

      const thresholdNotifs = evaluatePostExpenseAlerts(
        prev,
        nextState,
        target.amount,
        newExpense.description,
        chosenCategory,
        true
      );

      return {
        ...nextState,
        notificationLog: [...addedNotifs, ...thresholdNotifs, ...prev.notificationLog].slice(0, 60),
      };
    });
    showToast('Bank transaction approved and added to expenses.');
  };

  const handleRejectSms = (smsId: string) => {
    setState((prev) => ({
      ...prev,
      smsTransactions: prev.smsTransactions.map((s) =>
        s.id === smsId ? { ...s, status: 'rejected' } : s
      ),
    }));
    showToast('Detected SMS transaction dismissed.');
  };

  const handleDeleteSms = (smsId: string) => {
    setState((prev) => ({
      ...prev,
      smsTransactions: prev.smsTransactions.filter((s) => s.id !== smsId),
    }));
  };

  const handleDismissAlert = (alertId: string) => {
    setState((prev) => ({
      ...prev,
      dismissedAlertIds: [...prev.dismissedAlertIds, alertId],
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notificationLog: prev.notificationLog.map((n) => ({ ...n, read: true })),
    }));
  };

  const handleClearNotifications = () => {
    setState((prev) => ({
      ...prev,
      notificationLog: [],
    }));
    showToast('Notification history cleared.');
  };

  const handleEnableDevicePush = async () => {
    const result = await enableSmartDevicePush();
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        notifications: { ...prev.settings.notifications, browserPushEnabled: result.enabled },
      },
    }));
    setPushBanner({
      id: `push-enable-${Date.now()}`,
      title: 'MoneyNest Alerts Active',
      body: 'Real-time alerts are enabled for salary, budgets, bills, savings & bank SMS.',
      actionTab: 'home',
    });
    showToast(result.message);
  };

  const handleThemeChange = (theme: 'light' | 'dark') => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme },
    }));
  };

  const handleUpdateNotifications = (notifications: NotificationSettings) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, notifications },
    }));
  };

  const handleUpdatePin = (
    pinEnabled: boolean,
    pinHash: string | null,
    biometricHintEnabled = true
  ) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, pinEnabled, pinHash, biometricHintEnabled },
    }));
  };

  const stepCounterRef = useRef(1);
  const routeByHashRef = useRef<Map<string, AppRoute[]>>(new Map());
  const lastWrittenHashRef = useRef<string>('');

  const applyNavStack = (nextStack: AppRoute[]) => {
    const prevTab = getCurrentRoute(navStackRef.current).tab;
    const nextTab = getCurrentRoute(nextStack).tab;
    if (prevTab !== nextTab) {
      setSlideDirection(getTabSlideDirection(prevTab, nextTab));
    }
    navStackRef.current = nextStack;
    setNavStack(nextStack);
    if (getCurrentRoute(nextStack).overlay !== 'expense') {
      setEditingExpense(null);
    }
  };

  const commitHash = (hash: string, stack: AppRoute[], replace = false) => {
    routeByHashRef.current.set(hash, stack);
    if (routeByHashRef.current.size > 120) {
      const oldestKey = routeByHashRef.current.keys().next().value;
      if (oldestKey) routeByHashRef.current.delete(oldestKey);
    }
    lastWrittenHashRef.current = hash;
    if (typeof window === 'undefined') return;
    if (replace && window.history) {
      window.history.replaceState(null, '', hash);
    } else if (window.location.hash !== hash) {
      // Real hash navigation guarantees Android Chrome PWA & WebView.canGoBack() see every step
      window.location.hash = hash;
    }
  };

  const handleNavigate = (tab: NavTab, subTab?: TransactionsSubTab) => {
    const prevStack = navStackRef.current;
    const prevTop = getCurrentRoute(prevStack);
    const nextStack = navigateTabInStack(prevStack, tab, subTab);
    const nextTop = getCurrentRoute(nextStack);

    if (
      prevTop.tab === nextTop.tab &&
      prevTop.subTab === nextTop.subTab &&
      prevTop.overlay === nextTop.overlay
    ) {
      return;
    }

    stepCounterRef.current += 1;
    const nextHash = routeToHash(nextTop, stepCounterRef.current);
    applyNavStack(nextStack);

    if (tab === 'home') {
      // Returning to Home via bottom tab keeps Home clean at the root
      commitHash('#/home', [INITIAL_ROUTE], prevStack.length > 1 ? false : true);
      return;
    }

    // Push a real history entry when moving deeper from Home (or into a deeper sub-tab);
    // replace when switching between sibling secondary tabs (e.g. Savings <-> Settings) so Back always returns to Home
    const shouldReplace = prevStack.length === nextStack.length && prevStack.length > 1;
    commitHash(nextHash, nextStack, shouldReplace);
  };

  const handleSubTabChange = (subTab: TransactionsSubTab) => {
    const prevStack = navStackRef.current;
    const nextStack = navigateTabInStack(prevStack, 'transactions', subTab);
    const nextTop = getCurrentRoute(nextStack);
    stepCounterRef.current += 1;
    const nextHash = routeToHash(nextTop, stepCounterRef.current);
    const shouldReplace = prevStack.length === nextStack.length && prevStack.length > 1;
    applyNavStack(nextStack);
    commitHash(nextHash, nextStack, shouldReplace);
  };

  /* ------------------------------------------------------------------ */
  /* Native Android: automatic bank SMS reading + real notifications     */
  /* ------------------------------------------------------------------ */
  const [smsAccess, setSmsAccess] = useState<SmsAccessState>(
    nativeSmsSupported() ? 'prompt' : 'unavailable'
  );
  const [smsSyncing, setSmsSyncing] = useState(false);
  const [smsLastSyncAt, setSmsLastSyncAt] = useState<number | null>(
    () => loadSmsSyncState()?.lastSyncAt ?? null
  );
  const smsSyncBusyRef = useRef(false);

  // Always call the latest versions from long-lived listeners
  const scanSmsRef = useRef(handleScanSms);
  scanSmsRef.current = handleScanSms;
  const navigateRef = useRef(handleNavigate);
  navigateRef.current = handleNavigate;
  const stateRef = useRef(state);
  stateRef.current = state;
  const cycleStartRef = useRef(metrics.cycle.startDate);
  cycleStartRef.current = metrics.cycle.startDate;

  /** Runs one SMS through the normal parser pipeline unless it was already processed. */
  const ingestDeviceSms = (
    address: string,
    body: string,
    date: number,
    silent: boolean
  ): { processed: boolean; pending: boolean; counted: boolean } => {
    const key = smsKey(address, body);
    const sync = loadSmsSyncState() ?? { lastSyncAt: 0, seen: [] };
    if (sync.seen.includes(key)) return { processed: false, pending: false, counted: false };

    silentPushRef.current = silent;
    let result: ReturnType<typeof handleScanSms>;
    try {
      result = scanSmsRef.current(body, address, { receivedAt: new Date(date), fromDevice: true });
    } finally {
      silentPushRef.current = false;
    }

    sync.seen.push(key);
    sync.lastSyncAt = Math.max(sync.lastSyncAt, date);
    saveSmsSyncState(sync);
    setSmsLastSyncAt(sync.lastSyncAt);
    const counted = Boolean(result.ok && result.kind && !['ignored_security', 'duplicate'].includes(result.kind));
    return { processed: true, pending: Boolean(result.pending), counted };
  };

  /** Reads bank SMS from the phone inbox that arrived since the last sync. */
  const syncSmsFromInbox = async (manual = false): Promise<void> => {
    if (!nativeSmsSupported() || smsSyncBusyRef.current) return;
    if (!stateRef.current.settings.smsTracker.enabled) {
      if (manual) showToast('Turn on the SMS tracker first.');
      return;
    }
    const access = await getSmsAccess();
    setSmsAccess(access);
    if (access !== 'granted') {
      if (manual) showToast('Allow SMS access to read bank messages automatically.');
      return;
    }

    smsSyncBusyRef.current = true;
    setSmsSyncing(true);
    try {
      const sync = loadSmsSyncState();
      // First run: import this salary cycle. Later runs: overlap 15 min to be safe (keys dedupe).
      const since = sync
        ? Math.max(0, sync.lastSyncAt - 15 * 60 * 1000)
        : new Date(`${cycleStartRef.current}T00:00:00`).getTime();
      if (!sync) saveSmsSyncState({ lastSyncAt: since, seen: [] });

      const messages = await readBankSmsSince(since, 300);
      let added = 0;
      let pending = 0;
      for (const m of messages) {
        const r = ingestDeviceSms(m.address, m.body, m.date, true);
        if (r.counted) added += 1;
        if (r.pending) pending += 1;
      }
      const now = Date.now();
      const after = loadSmsSyncState() ?? { lastSyncAt: now, seen: [] };
      // Nothing newer than `since` in the inbox: still move the marker forward
      if (messages.length === 0) {
        after.lastSyncAt = Math.max(after.lastSyncAt, now - 60 * 1000);
        saveSmsSyncState(after);
      }
      setSmsLastSyncAt(after.lastSyncAt);

      if (added > 0) {
        showToast(
          pending > 0
            ? `Found ${added} bank transaction${added === 1 ? '' : 's'} — ${pending} waiting for your approval.`
            : `Found ${added} bank transaction${added === 1 ? '' : 's'} from SMS.`
        );
      } else if (manual) {
        showToast('SMS synced — no new bank transactions.');
      }
    } catch (err) {
      if (manual) showToast(`Could not read SMS: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      smsSyncBusyRef.current = false;
      setSmsSyncing(false);
    }
  };
  const syncSmsRef = useRef(syncSmsFromInbox);
  syncSmsRef.current = syncSmsFromInbox;

  /** Shows the Android SMS permission dialog (after the in-app disclosure). */
  const handleConnectSmsAccess = async () => {
    let access = await requestSmsAccess();
    if (access === 'prompt') access = await getSmsAccess();
    setSmsAccess(access);
    if (access === 'granted') {
      if (!stateRef.current.settings.smsTracker.enabled) {
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, smsTracker: { ...prev.settings.smsTracker, enabled: true } },
        }));
      }
      // Bank alerts are most useful with notifications on: ask once here too
      if (!stateRef.current.settings.notifications.browserPushEnabled) {
        await handleEnableDevicePush();
      }
      showToast('SMS access allowed. Reading bank messages from this salary cycle…');
      window.setTimeout(() => void syncSmsRef.current(true), 300);
    } else {
      showToast('SMS access was not allowed. You can still paste SMS manually.');
    }
  };

  // Tell the native receiver whether it should act on incoming SMS
  useEffect(() => {
    if (!nativeSmsSupported()) return;
    void configureNativeSms(
      state.settings.smsTracker.enabled && smsAccess === 'granted',
      state.settings.notifications.smsAlerts
    );
  }, [state.settings.smsTracker.enabled, state.settings.notifications.smsAlerts, smsAccess]);

  // On launch and every time the app comes back to the foreground: catch up from the inbox
  useEffect(() => {
    if (!nativeSmsSupported()) return;
    void getSmsAccess().then(setSmsAccess);
    void syncSmsRef.current(false);
    let remove: (() => void) | undefined;
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void getSmsAccess().then(setSmsAccess);
        void syncSmsRef.current(false);
        void syncBillReminders(
          stateRef.current.recurringBills,
          stateRef.current.settings.notifications.upcomingBills &&
            stateRef.current.settings.notifications.browserPushEnabled
        );
      }
    }).then((h) => {
      remove = () => void h.remove();
    });
    return () => remove?.();
  }, []);

  // SMS that arrives while the app is running
  useEffect(() => {
    let off: (() => void) | undefined;
    void onLiveBankSms((sms) => {
      if (!stateRef.current.settings.smsTracker.enabled) return;
      // In the background the native side already posted a notification
      ingestDeviceSms(sms.address, sms.body, sms.date, !sms.foreground);
    }).then((fn) => {
      off = fn;
    });
    return () => off?.();
  }, []);

  // Tapping a system notification opens the right screen
  useEffect(() => {
    let off: (() => void) | undefined;
    void onNotificationTapped((target) => {
      if (target.tab) navigateRef.current(target.tab, target.subTab);
    }).then((fn) => {
      off = fn;
    });
    return () => off?.();
  }, []);

  // Bill reminders as real phone alarms (fire even when the app is closed)
  useEffect(() => {
    void syncBillReminders(
      state.recurringBills,
      state.settings.notifications.upcomingBills && state.settings.notifications.browserPushEnabled
    );
  }, [
    state.recurringBills,
    state.settings.notifications.upcomingBills,
    state.settings.notifications.browserPushEnabled,
  ]);

  const openOverlay = (overlay: AppOverlay) => {
    const current = getCurrentRoute(navStackRef.current);
    const updated = pushRoute(navStackRef.current, { ...current, overlay });
    if (updated === navStackRef.current) return;
    stepCounterRef.current += 1;
    const nextHash = routeToHash(getCurrentRoute(updated), stepCounterRef.current);
    applyNavStack(updated);
    commitHash(nextHash, updated, false);
  };

  const [showIntro, setShowIntro] = useState(true);
  const handleSaveProfile = (patch: Partial<UserProfile>, firstTime = false) => {
    setState((prev) => {
      const base: UserProfile = prev.settings.profile ?? { name: '', dob: '', createdAt: new Date().toISOString() };
      const next: UserProfile = { ...base, ...patch };
      (['photo', 'mobile', 'email'] as const).forEach((k) => {
        if (!next[k]) delete next[k];
      });
      return { ...prev, settings: { ...prev.settings, profile: next } };
    });
    if (firstTime) {
      showToast(`Welcome to MoneyNest, ${firstName({ name: patch.name ?? '', dob: '', createdAt: '' })}! 🎉`);
    } else if ('photo' in patch && Object.keys(patch).length === 1) {
      showToast(patch.photo ? 'Profile photo updated.' : 'Profile photo removed.');
    } else {
      showToast('Profile updated.');
    }
  };

  const handleUpdateAi = (ai: AiSettings) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ai } }));
    const was = state.settings.ai;
    if (ai.enabled && !was?.enabled) showToast(ai.apiKey ? 'AI analysis is on.' : 'AI is on — add your Gemini key to start.');
    else if (!ai.enabled && was?.enabled) showToast('AI analysis is off. Nothing is sent online.');
    else if (ai.apiKey && ai.apiKey !== was?.apiKey) showToast('Gemini key saved on this phone.');
  };

  const selfInitiatedBackRef = useRef(false);
  const closeOverlay = () => {
    const currentStack = navStackRef.current;
    const top = getCurrentRoute(currentStack);
    if (top.overlay === 'none') return;

    const closedStack = closeOverlayInStack(currentStack);
    applyNavStack(closedStack);

    if (typeof window !== 'undefined' && window.history) {
      const currentHashRoute = parseHashToRoute(window.location.hash);
      if (currentHashRoute && currentHashRoute.overlay !== 'none') {
        // Our own history step: the resulting hashchange must not trigger "back" feedback
        selfInitiatedBackRef.current = true;
        window.history.back();
      }
    }
  };

  const stepBackInApp = (): boolean => {
    if (isLockedRef.current) return true;
    const stepped = popRoute(navStackRef.current);
    applyNavStack(stepped.stack);
    stepCounterRef.current += 1;
    const nextTop = getCurrentRoute(stepped.stack);
    commitHash(
      nextTop.tab === 'home' && nextTop.overlay === 'none'
        ? '#/home'
        : routeToHash(nextTop, stepCounterRef.current),
      stepped.stack,
      false
    );
    return true;
  };

  // On-screen back arrow follows the app's own screen stack (same as the Android back key),
  // so Settings/Savings always go back to Home and Reports goes back to Expenses.
  const handleGoBack = () => {
    if (!canGoBackInApp(navStackRef.current)) return;
    if (getCurrentRoute(navStackRef.current).overlay !== 'none') {
      closeOverlay();
      return;
    }
    stepBackInApp();
  };

  // Sync Android hardware Back / WebView Back / Chrome PWA Back with hash-based navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const existingHash = window.location.hash;
    const parsedInitial = parseHashToRoute(existingHash);
    if (parsedInitial) {
      const restoredStack =
        parsedInitial.tab === 'home' && parsedInitial.overlay === 'none'
          ? [INITIAL_ROUTE]
          : navigateTabInStack([INITIAL_ROUTE], parsedInitial.tab, parsedInitial.subTab);
      routeByHashRef.current.set('#/home', [INITIAL_ROUTE]);
      routeByHashRef.current.set(existingHash, restoredStack);
      lastWrittenHashRef.current = existingHash;
      navStackRef.current = restoredStack;
      setNavStack(restoredStack);
    } else {
      routeByHashRef.current.set('#/home', [INITIAL_ROUTE]);
      lastWrittenHashRef.current = '#/home';
      window.location.hash = '#/home';
    }

    // Expose global Android WebView JS bridge hook if wrapped in a native WebView shell
    (window as Window & { handleAndroidBack?: () => boolean }).handleAndroidBack = () => {
      return stepBackInApp();
    };

    const syncFromLocationHash = () => {
      const currentHash = window.location.hash;
      if (currentHash === lastWrittenHashRef.current) return;
      lastWrittenHashRef.current = currentHash;
      selfInitiatedBackRef.current = false;

      if (isLockedRef.current) {
        stepCounterRef.current += 1;
        const lockedTop = getCurrentRoute(navStackRef.current);
        commitHash(routeToHash(lockedTop, stepCounterRef.current), navStackRef.current, false);
        return;
      }

      if (!currentHash || currentHash === '#' || currentHash === '#/root') {
        stepBackInApp();
        return;
      }

      const mapped = routeByHashRef.current.get(currentHash);
      if (mapped) {
        applyNavStack(mapped);
        return;
      }

      const parsed = parseHashToRoute(currentHash);
      if (parsed) {
        const nextStack =
          parsed.tab === 'home' && parsed.overlay === 'none'
            ? [INITIAL_ROUTE]
            : navigateTabInStack([INITIAL_ROUTE], parsed.tab, parsed.subTab);
        routeByHashRef.current.set(currentHash, nextStack);
        applyNavStack(nextStack);
        return;
      }

      stepBackInApp();
    };

    const handleHardwareBackButton = (event: Event) => {
      event.preventDefault();
      stepBackInApp();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isLockedRef.current) {
        const top = getCurrentRoute(navStackRef.current);
        if (top.overlay !== 'none') {
          closeOverlay();
        }
      }
    };

    window.addEventListener('popstate', syncFromLocationHash);
    window.addEventListener('hashchange', syncFromLocationHash);
    document.addEventListener('backbutton', handleHardwareBackButton);
    window.addEventListener('keydown', handleKeyDown, { capture: true });

    // Android hardware back (Capacitor): close sheet -> go back a screen -> press twice to exit
    let lastBackAt = 0;
    let removeNativeBack: (() => void) | undefined;
    if (isNativeAndroid()) {
      void CapacitorApp.addListener('backButton', () => {
        if (isLockedRef.current) {
          void CapacitorApp.minimizeApp();
          return;
        }
        const top = getCurrentRoute(navStackRef.current);
        if (top.overlay !== 'none') {
          closeOverlay();
          return;
        }
        if (canGoBackInApp(navStackRef.current)) {
          stepBackInApp();
          return;
        }
        const now = Date.now();
        if (now - lastBackAt < 2000) {
          void CapacitorApp.exitApp();
        } else {
          lastBackAt = now;
          setToast('Press back again to exit');
        }
      }).then((h) => {
        removeNativeBack = () => void h.remove();
      });
    }
    return () => {
      removeNativeBack?.();
      delete (window as Window & { handleAndroidBack?: () => boolean }).handleAndroidBack;
      window.removeEventListener('popstate', syncFromLocationHash);
      window.removeEventListener('hashchange', syncFromLocationHash);
      document.removeEventListener('backbutton', handleHardwareBackButton);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, []);

  const pageTitle =
    activeTab === 'home'
      ? 'Overview'
      : activeTab === 'transactions'
        ? 'Transactions'
        : activeTab === 'savings'
          ? 'Savings'
          : 'Settings';
  const userFirstName = firstName(state.settings.profile);
  const userFullName = displayName(state.settings.profile);
  const userPhoto = state.settings.profile?.photo;
  const birthdayToday = isBirthday(state.settings.profile?.dob);
  const greeting = birthdayToday ? 'Happy birthday 🎂' : `${greetingFor()} 👋`;

  return (
    <div className="min-h-screen bg-canvas dark:bg-canvas-dark text-slate-900 dark:text-slate-100 transition-colors">
      {/* PIN Lock Overlay */}
      {showIntro && (
        <LaunchIntro isDark={state.settings.theme === 'dark'} onDone={() => setShowIntro(false)} />
      )}

      {!showIntro && !isLocked && !state.settings.profile?.name && (
        <ProfileSetup onSave={(name, dob, photo) => handleSaveProfile({ name, dob, photo, createdAt: new Date().toISOString() }, true)} />
      )}

      {isLocked && state.settings.pinHash && (
        <PinLockScreen
          userName={userFirstName}
          expectedPinHash={state.settings.pinHash}
          biometricHintEnabled={state.settings.biometricHintEnabled}
          onUnlock={() => setIsLocked(false)}
        />
      )}

      <div className="lg:flex lg:min-h-screen">
        {/* Desktop Left Navigation Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-canvas-dark border-r border-slate-200/90 dark:border-teal-900/60 px-5 py-6 justify-between">
          <div>
            <div className="flex items-center gap-3 px-2 mb-8">
              <img src="/favicon.png" alt="" className="w-10 h-10 rounded-xl shrink-0" />
              <span className="min-w-0">
                <span className="block font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap leading-tight">
                  Money<span className="text-amber-500">Nest</span>
                </span>
                <span className="block text-[10px] font-semibold tracking-wide text-slate-500 dark:text-teal-400">
                  Plan · Save · Grow
                </span>
              </span>
            </div>

            <nav aria-label="Primary navigation" className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-semibold transition whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white dark:bg-emerald-600/20 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-teal-200/75 hover:bg-slate-100 dark:hover:bg-teal-950/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-teal-900/50">
              <PWAInstallButton />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-teal-900/50 flex items-center justify-between px-2">
            <span className="text-xs text-slate-500 dark:text-teal-300/70">Offline Local Storage</span>
            <button
              type="button"
              onClick={() =>
                handleThemeChange(state.settings.theme === 'dark' ? 'light' : 'dark')
              }
              aria-label={`Switch to ${state.settings.theme === 'dark' ? 'light' : 'dark'} theme`}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-teal-200 hover:bg-slate-100 dark:hover:bg-teal-950 transition"
            >
              {state.settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </aside>

        {/* Main Viewport Area */}
        <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
          {/* Compact Top Header (clears Android status bar on mobile, clean desktop header) */}
          <header className="sticky top-0 z-30 pt-safe-header bg-canvas/90 dark:bg-canvas-dark/90 backdrop-blur-xl px-4 sm:px-6 lg:px-8">
            <div className="min-h-16 lg:min-h-20 py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {canGoBack && (
                  <button
                    type="button"
                    onClick={handleGoBack}
                    aria-label="Go back"
                    data-testid="in-app-back-button"
                    className="sp-pressable min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-full text-slate-800 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                  >
                    <ArrowLeft className="w-[22px] h-[22px]" />
                  </button>
                )}
                {activeTab === 'home' && !canGoBack && (
                  userPhoto ? (
                    <button
                      type="button"
                      onClick={() => handleNavigate('settings')}
                      aria-label="Open profile"
                      className="sp-pressable lg:hidden w-11 h-11 rounded-full overflow-hidden shrink-0 ring-2 ring-emerald-500/70"
                    >
                      <img src={userPhoto} alt="" data-testid="header-avatar" className="w-full h-full object-cover" />
                    </button>
                  ) : (
                    <img
                      src="/favicon.png"
                      alt=""
                      aria-hidden="true"
                      className="lg:hidden w-10 h-10 rounded-xl shrink-0 shadow-[0_2px_8px_rgba(2,65,38,0.25)]"
                    />
                  )
                )}
                <div className="min-w-0">
                  {activeTab === 'home' && !canGoBack && (
                    <p className="text-xs font-medium text-slate-500 dark:text-teal-400 leading-none mb-1">
                      {greeting}
                    </p>
                  )}
                  <h1
                    className={`font-display font-bold text-slate-900 dark:text-white leading-tight ${
                      activeTab === 'home' && userFullName
                        ? 'text-[17px] lg:text-xl line-clamp-2 break-words'
                        : 'text-[22px] lg:text-2xl truncate'
                    }`}
                  >
                    {activeTab === 'home' ? (
                      userFullName ? (
                        <span data-testid="welcome-title">Welcome, {userFullName}</span>
                      ) : (
                        <>
                          Money<span className="text-amber-500 dark:text-amber-400">Nest</span>
                        </>
                      )
                    ) : (
                      pageTitle
                    )}
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleThemeChange(state.settings.theme === 'dark' ? 'light' : 'dark')
                  }
                  aria-label={`Switch to ${state.settings.theme === 'dark' ? 'light' : 'dark'} theme`}
                  className="sp-pressable lg:hidden w-11 h-11 flex items-center justify-center rounded-full bg-white dark:bg-surface-dark text-slate-700 dark:text-teal-200 shadow-[0_1px_3px_rgba(16,24,40,0.06)] dark:shadow-none"
                >
                  {state.settings.theme === 'dark' ? (
                    <Sun className="w-5 h-5" />
                  ) : (
                    <Moon className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => openOverlay('notifications')}
                  aria-label={`Open notifications (${unreadNotifCount} unread)`}
                  className="sp-pressable relative w-11 h-11 flex items-center justify-center rounded-full bg-white dark:bg-surface-dark text-slate-700 dark:text-teal-200 shadow-[0_1px_3px_rgba(16,24,40,0.06)] dark:shadow-none"
                >
                  <Bell className="w-5 h-5" />
                  {unreadNotifCount > 0 && (
                    <span
                      data-testid="notif-badge-count"
                      className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 ring-2 ring-canvas dark:ring-canvas-dark text-white text-[10px] font-bold font-mono-num flex items-center justify-center"
                    >
                      {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    openOverlay('expense');
                  }}
                  className="sp-pressable hidden lg:inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Expense</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Content Container with directional sliding tab transitions */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-32 lg:pb-10 overflow-x-hidden">
            <MotionConfig reducedMotion="user">
              <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
                <motion.div
                  key={activeTab}
                  custom={slideDirection}
                  initial={{ opacity: 0, x: slideDirection * 32 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: slideDirection * -32 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  {activeTab === 'home' && (
                    <HomeDashboard
                      state={state}
                      isDark={state.settings.theme === 'dark'}
                      metrics={metrics}
                      alerts={alerts}
                      recentExpenses={recentCycleExpenses}
                      onAddExpense={() => {
                        setEditingExpense(null);
                        openOverlay('expense');
                      }}
                      onEditExpense={(exp) => {
                        setEditingExpense(exp);
                        openOverlay('expense');
                      }}
                      onDeleteExpense={handleDeleteExpense}
                      onOpenSalaryModal={() => openOverlay('salary')}
                      onDismissAlert={handleDismissAlert}
                      onNavigate={handleNavigate}
                    />
                  )}

                  {activeTab === 'transactions' && (
                    <TransactionsView
                      onUpdateAi={handleUpdateAi}
                      state={state}
                      currentCycleKey={metrics.cycle.cycleKey}
                      activeSubTab={transactionsSubTab}
                      onSubTabChange={handleSubTabChange}
                      onAddExpense={() => {
                        setEditingExpense(null);
                        openOverlay('expense');
                      }}
                      onEditExpense={(exp) => {
                        setEditingExpense(exp);
                        openOverlay('expense');
                      }}
                      onDeleteExpense={handleDeleteExpense}
                      onAddBill={handleAddBill}
                      onPayBill={handlePayBill}
                      onDeleteBill={handleDeleteBill}
                      onUpdateSmsSettings={handleUpdateSmsSettings}
                      nativeSms={{
                        supported: nativeSmsSupported(),
                        access: smsAccess,
                        syncing: smsSyncing,
                        lastSyncAt: smsLastSyncAt,
                      }}
                      onConnectSms={handleConnectSmsAccess}
                      onSyncSmsNow={() => void syncSmsFromInbox(true)}
                      onOpenAppSettings={() => void openNativeAppSettings()}
                      onScanSms={handleScanSms}
                      onApproveSms={handleApproveSms}
                      onRejectSms={handleRejectSms}
                      onDeleteSms={handleDeleteSms}
                      onAddIncome={handleAddIncome}
                      onDeleteIncome={handleDeleteIncome}
                    />
                  )}

                  {activeTab === 'savings' && (
                    <SavingsView
                      state={state}
                      metrics={metrics}
                      onCreateGoal={handleCreateGoal}
                      onDeleteGoal={handleDeleteGoal}
                      onAddContribution={handleAddSavingsContribution}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <SettingsView
                      state={state}
                      onOpenSalaryModal={() => openOverlay('salary')}
                      onThemeChange={handleThemeChange}
                      onUpdateNotifications={handleUpdateNotifications}
                      onEnableDevicePush={handleEnableDevicePush}
                      onUpdatePin={handleUpdatePin}
                      onLockNow={() => setIsLocked(true)}
                      onRestoreState={(nextState) => {
                        setState(nextState);
                        setIsLocked(false);
                      }}
                      onResetDemoData={() => {
                        const fresh = createSeedState();
                        setState(fresh);
                        setIsLocked(false);
                        showToast('All local data cleared.');
                      }}
                      onNotify={showToast}
                      onUpdateProfile={(patch) => handleSaveProfile(patch)}
                      onUpdateAi={handleUpdateAi}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </MotionConfig>
          </main>
        </div>
      </div>

      {/* Floating add button (mobile) */}
      {!isLocked && (activeTab === 'home' || (activeTab === 'transactions' && transactionsSubTab !== 'income')) && (
        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            openOverlay('expense');
          }}
          aria-label="Add expense"
          data-testid="fab-add-expense"
          className="sp-pressable lg:hidden fixed right-5 z-40 w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-[0_10px_24px_-6px_rgba(0,162,102,0.6)]"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
        >
          <Plus className="w-7 h-7" strokeWidth={2.4} />
        </button>
      )}

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 dark:bg-[#141517]/92 backdrop-blur-xl border-t border-black/[0.04] dark:border-white/[0.06] pb-safe"
      >
        <div className="grid grid-cols-4 h-[68px] px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-teal-400'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    active ? 'bg-emerald-500/12 dark:bg-emerald-400/15' : ''
                  }`}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.9} />
                </span>
                <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <NotificationsDrawer
        isOpen={isNotifDrawerOpen}
        alerts={alerts}
        notificationLog={state.notificationLog}
        browserPushEnabled={state.settings.notifications.browserPushEnabled}
        onClose={closeOverlay}
        onDismissAlert={handleDismissAlert}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onClearHistory={handleClearNotifications}
        onEnableDevicePush={handleEnableDevicePush}
        onNavigate={handleNavigate}
      />

      <ExpenseModal
        isOpen={isExpenseModalOpen}
        editingExpense={editingExpense}
        onClose={closeOverlay}
        onSave={handleSaveExpense}
      />

      <SalaryBudgetModal
        isOpen={isSalaryModalOpen}
        monthlySalary={state.settings.monthlySalary}
        salaryPaymentDay={state.settings.salaryPaymentDay}
        budgetAllocation={state.settings.budgetAllocation}
        salaryRecords={state.salaryRecords}
        onClose={closeOverlay}
        onSave={handleSaveSalaryPlan}
      />

      {/* Heads-Up Push Notification Banner (works natively on Android PWA & WebView) */}
      <AnimatePresence>
        {pushBanner && (
          <motion.div
            key={pushBanner.id}
            initial={{ opacity: 0, y: -28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            aria-live="polite"
            data-testid="heads-up-push-banner"
            className="fixed top-0 left-0 right-0 z-50 pt-safe-header px-3 sm:px-4 pointer-events-none flex justify-center"
          >
            <div className="pointer-events-auto mt-2 w-full max-w-md rounded-[22px] bg-white/95 dark:bg-[#2a2b30]/95 backdrop-blur-xl text-slate-900 dark:text-white shadow-[0_12px_32px_-8px_rgba(16,24,40,0.25)] px-4 py-3 flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                <Bell className="w-4 h-4 text-white" />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (pushBanner.actionTab) {
                    handleNavigate(pushBanner.actionTab, pushBanner.actionSubTab);
                  }
                  setPushBanner(null);
                }}
                className="flex-1 min-w-0 text-left"
              >
                <p className="text-sm font-semibold leading-snug">{pushBanner.title}</p>
                <p className="text-xs text-slate-600 dark:text-teal-200 mt-0.5 leading-relaxed">{pushBanner.body}</p>
              </button>
              <button
                type="button"
                onClick={() => setPushBanner(null)}
                aria-label="Dismiss notification banner"
                className="min-h-[36px] min-w-[36px] -mr-1 flex items-center justify-center rounded-full text-slate-400 dark:text-teal-300 hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="toast"
          className="fixed left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2.5rem)] max-w-sm rounded-full bg-[#2a2b30]/95 dark:bg-white/95 backdrop-blur text-white dark:text-slate-900 pl-5 pr-2 py-2 min-h-[48px] text-[13px] font-medium shadow-xl flex items-center gap-3"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 156px)' }}
        >
          <span className={`flex-1 min-w-0 ${toastAction ? '' : 'text-center pr-3'}`}>{toast}</span>
          {toastAction && (
            <button
              type="button"
              onClick={toastAction.run}
              className="sp-pressable min-h-[36px] px-4 rounded-full text-emerald-400 dark:text-emerald-600 font-semibold"
            >
              {toastAction.label}
            </button>
          )}
        </div>
      )}

      <OfflineBanner />
    </div>
  );
}
