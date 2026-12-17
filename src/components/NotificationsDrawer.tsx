import React, { useMemo, useState } from 'react';
import { Bell, BellRing, CheckCheck, Trash2, X } from 'lucide-react';
import {
  DerivedAlert,
  NavTab,
  NotificationCategory,
  NotificationRecord,
  TransactionsSubTab,
} from '../types/finance';

interface NotificationsDrawerProps {
  isOpen: boolean;
  alerts: DerivedAlert[];
  notificationLog: NotificationRecord[];
  browserPushEnabled: boolean;
  onClose: () => void;
  onDismissAlert: (id: string) => void;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
  onEnableDevicePush: () => void;
  onNavigate: (tab: NavTab, subTab?: TransactionsSubTab) => void;
}

const CATEGORY_FILTERS: Array<{ id: 'all' | NotificationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'sms', label: 'SMS' },
  { id: 'expense', label: 'Expenses' },
  { id: 'budget', label: 'Budget' },
  { id: 'bill', label: 'Bills' },
  { id: 'savings', label: 'Savings' },
  { id: 'salary', label: 'Salary' },
];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  alerts,
  notificationLog,
  browserPushEnabled,
  onClose,
  onDismissAlert,
  onMarkAllRead,
  onClearHistory,
  onEnableDevicePush,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'all' | NotificationCategory>('all');

  const filteredAlerts = useMemo(
    () => (filter === 'all' ? alerts : alerts.filter((a) => a.category === filter)),
    [alerts, filter]
  );

  const filteredLog = useMemo(
    () =>
      filter === 'all'
        ? notificationLog
        : notificationLog.filter((n) => n.category === filter),
    [notificationLog, filter]
  );

  if (!isOpen) return null;

  const severityColor = (sev: 'info' | 'warning' | 'danger' | 'success') => {
    if (sev === 'danger') return 'text-rose-600 dark:text-rose-400';
    if (sev === 'warning') return 'text-amber-600 dark:text-amber-400';
    if (sev === 'success') return 'text-emerald-700 dark:text-emerald-400';
    return 'text-sky-600 dark:text-sky-300';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-center-title"
    >
      <div className="w-full sm:max-w-md h-full pt-safe-header bg-white dark:bg-canvas-dark border-l border-slate-200 dark:border-teal-900/60 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-teal-900/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 id="notif-center-title" className="text-base font-bold text-slate-900 dark:text-white truncate">
              Notifications &amp; Smart Alerts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications panel"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-teal-200 dark:hover:bg-teal-950 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Filters & Actions */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-teal-900/50 space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_FILTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  filter === c.id
                    ? 'bg-emerald-600 text-white dark:bg-emerald-600'
                    : 'bg-slate-100 dark:bg-surface-dark text-slate-600 dark:text-teal-200/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={onEnableDevicePush}
              className="min-h-[36px] inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>{browserPushEnabled ? 'Device Push Active' : 'Enable Device Push'}</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-teal-200/80 hover:text-slate-900 dark:hover:text-white"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark read</span>
              </button>
              {notificationLog.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Active Smart Alerts */}
          {filteredAlerts.length > 0 && (
            <section aria-label="Active reminders">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-teal-300/70 mb-2">
                Active Smart Reminders
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
                {filteredAlerts.map((alert) => (
                  <div key={alert.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold ${severityColor(alert.severity)}`}>
                        {alert.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {alert.message}
                      </p>
                      {alert.type === 'sms' && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate('transactions', 'sms');
                            onClose();
                          }}
                          className="mt-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Review in SMS Tracker →
                        </button>
                      )}
                      {alert.type === 'bill' && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate('transactions', 'bills');
                            onClose();
                          }}
                          className="mt-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Open Recurring Bills →
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDismissAlert(alert.id)}
                      aria-label={`Dismiss ${alert.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-teal-200 hover:bg-slate-100 dark:hover:bg-teal-950 shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Notification Activity Log */}
          <section aria-label="Recent notification log">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-teal-300/70 mb-2">
              Recent Activity Alerts
            </h3>
            {filteredLog.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-teal-200/70">
                No notifications in this category yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
                {filteredLog.map((item) => (
                  <div
                    key={item.id}
                    className={`py-3 transition ${
                      item.read ? 'opacity-80' : ''
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={`text-sm font-semibold ${severityColor(item.severity)}`}>
                        {item.title}
                      </p>
                      <span className="text-[11px] font-mono-num text-slate-400 dark:text-teal-300/60 shrink-0">
                        {formatRelativeTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {item.message}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-teal-300/60">
                      <span className="capitalize">
                        {item.category}
                        {!item.read ? ' · Unread' : ''}
                      </span>
                      {item.actionTab && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate(item.actionTab!, item.actionSubTab);
                            onClose();
                          }}
                          className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          Open →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
