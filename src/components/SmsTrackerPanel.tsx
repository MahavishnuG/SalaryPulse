import React, { useMemo, useState } from "react";
import {
  Check,
  Lock,
  MessageSquareText,
  RefreshCw,
  Smartphone,
  ScanText,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ParsedSmsTransaction,
  SmsTrackerSettings,
} from "../types/finance";
import { formatINR, formatShortDate } from "../utils/finance";

export interface NativeSmsStatus {
  supported: boolean;
  access: "granted" | "denied" | "prompt" | "unavailable";
  syncing: boolean;
  lastSyncAt: number | null;
}

interface SmsTrackerPanelProps {
  settings: SmsTrackerSettings;
  smsTransactions: ParsedSmsTransaction[];
  onUpdateSettings: (next: SmsTrackerSettings) => void;
  onScanSms: (
    rawText: string,
    sender: string,
  ) => { ok: boolean; summary: string };
  onApproveSms: (smsId: string, category: ExpenseCategory) => void;
  onRejectSms: (smsId: string) => void;
  onDeleteSms: (smsId: string) => void;
  nativeSms?: NativeSmsStatus;
  onConnectSms?: () => void;
  onSyncSmsNow?: () => void;
  onOpenAppSettings?: () => void;
}

export const SmsTrackerPanel: React.FC<SmsTrackerPanelProps> = ({
  settings,
  smsTransactions,
  onUpdateSettings,
  onScanSms,
  onApproveSms,
  onRejectSms,
  onDeleteSms,
  nativeSms,
  onConnectSms,
  onSyncSmsNow,
  onOpenAppSettings,
}) => {
  const [senderInput, setSenderInput] = useState("");
  const [smsBody, setSmsBody] = useState("");
  const [scanFeedback, setScanFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [categoryOverrides, setCategoryOverrides] = useState<
    Record<string, ExpenseCategory>
  >({});

  const pendingItems = useMemo(
    () => smsTransactions.filter((s) => s.status === "pending_approval"),
    [smsTransactions],
  );

  const historyItems = useMemo(
    () => smsTransactions.filter((s) => s.status !== "pending_approval"),
    [smsTransactions],
  );

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings.enabled) {
      setScanFeedback({
        ok: false,
        text: "Enable Smart Bank SMS Tracker above before scanning messages.",
      });
      return;
    }
    if (!smsBody.trim()) {
      setScanFeedback({
        ok: false,
        text: "Paste a bank transaction SMS above before scanning.",
      });
      return;
    }
    const result = onScanSms(smsBody.trim(), senderInput.trim() || "BANK-SMS");
    setScanFeedback({ ok: result.ok, text: result.summary });
    if (result.ok) {
      setSmsBody("");
    }
  };

  const statusMeta = (status: ParsedSmsTransaction["status"]) => {
    switch (status) {
      case "approved":
        return {
          label: "Added to expenses",
          cls: "text-emerald-700 dark:text-emerald-400",
        };
      case "refund_logged":
        return {
          label: "Refund detected",
          cls: "text-sky-600 dark:text-sky-300",
        };
      case "income_added":
        return {
          label: "Added to income",
          cls: "text-emerald-700 dark:text-emerald-400",
        };
      case "salary_logged":
        return {
          label: "Salary credited",
          cls: "text-emerald-700 dark:text-emerald-400",
        };
      case "duplicate_ignored":
        return {
          label: "Duplicate ignored",
          cls: "text-amber-600 dark:text-amber-400",
        };
      case "security_ignored":
        return {
          label: "OTP / security ignored",
          cls: "text-slate-500 dark:text-teal-300/70",
        };
      case "rejected":
        return {
          label: "Dismissed",
          cls: "text-slate-500 dark:text-slate-400",
        };
      default:
        return {
          label: "Waiting for approval",
          cls: "text-amber-600 dark:text-amber-400",
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Automatic SMS reading (Android app only) */}
      {nativeSms?.supported && (
        <section className="sp-card ring-1 ring-emerald-500/30 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 mt-0.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Read bank SMS automatically
              </h2>
              {nativeSms.access === "granted" ? (
                <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-1">
                  {nativeSms.syncing
                    ? "Reading new bank messages…"
                    : nativeSms.lastSyncAt
                      ? `On · last checked ${new Date(
                          nativeSms.lastSyncAt,
                        ).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}`
                      : "On · new bank SMS are picked up as they arrive."}
                </p>
              ) : (
                <p className="text-xs text-slate-600 dark:text-teal-200/80 mt-1 leading-relaxed">
                  MoneyNest can read SMS from bank and UPI sender IDs (like
                  VM-HDFCBK or AD-SBIUPI) to record your spending, salary and
                  refunds automatically. Messages are processed only on this
                  phone and are never uploaded. Messages from personal numbers
                  and OTP / PIN messages are ignored.
                </p>
              )}
            </div>
          </div>

          {nativeSms.access === "granted" ? (
            <button
              type="button"
              onClick={onSyncSmsNow}
              disabled={nativeSms.syncing}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold"
            >
              <RefreshCw
                className={`w-4 h-4 ${nativeSms.syncing ? "animate-spin" : ""}`}
              />
              <span>{nativeSms.syncing ? "Syncing…" : "Sync now"}</span>
            </button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onConnectSms}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
              >
                <Lock className="w-4 h-4" />
                <span>Allow SMS access</span>
              </button>
              {nativeSms.access === "denied" && (
                <button
                  type="button"
                  onClick={onOpenAppSettings}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-teal-800 text-slate-700 dark:text-teal-100 text-sm font-semibold"
                >
                  Open phone settings
                </button>
              )}
            </div>
          )}
          {nativeSms.access === "denied" && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              SMS access is blocked. In phone settings choose Permissions → SMS
              → Allow, then come back.
            </p>
          )}
        </section>
      )}
      {/* Tracker Mode & On-Device Privacy Card */}
      <section className="sp-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquareText className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Smart Bank SMS Tracker</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-1">
              Detects Indian bank debits, UPI payments, card spends, salary
              credits, and refunds locally — with automatic duplicate and OTP
              protection.
            </p>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white cursor-pointer shrink-0 min-h-[44px]">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) =>
                onUpdateSettings({ ...settings, enabled: e.target.checked })
              }
              className="sp-switch"
            />
            <span>
              {settings.enabled ? "Tracker Active" : "Tracker Paused"}
            </span>
          </label>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-teal-900/50 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
          <label className="flex flex-row-reverse items-center justify-between gap-3 text-[13px] text-slate-800 dark:text-teal-100 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={settings.autoApproveDebits}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  autoApproveDebits: e.target.checked,
                })
              }
              className="sp-switch shrink-0"
            />
            <span>Auto-add debits without approval</span>
          </label>
          <label className="flex flex-row-reverse items-center justify-between gap-3 text-[13px] text-slate-800 dark:text-teal-100 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={settings.ignoreDuplicates}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  ignoreDuplicates: e.target.checked,
                })
              }
              className="sp-switch shrink-0"
            />
            <span>Ignore duplicate SMS alerts</span>
          </label>
          <label className="flex flex-row-reverse items-center justify-between gap-3 text-[13px] text-slate-800 dark:text-teal-100 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={settings.detectRefunds}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  detectRefunds: e.target.checked,
                })
              }
              className="sp-switch shrink-0"
            />
            <span>Detect merchant refunds</span>
          </label>
          <label className="flex flex-row-reverse items-center justify-between gap-3 text-[13px] text-slate-800 dark:text-teal-100 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={settings.detectSalaryCredits}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  detectSalaryCredits: e.target.checked,
                })
              }
              className="sp-switch shrink-0"
            />
            <span>Detect salary credit SMS</span>
          </label>
        </div>

        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            100% offline on-device parsing · Never reads or stores OTPs, UPI
            PINs, or bank passwords.
          </span>
        </div>
      </section>

      {/* Scan / Import Bank SMS Form */}
      <form
        onSubmit={handleScanSubmit}
        noValidate
        className="sp-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Scan or Import Bank SMS
            </h3>
            <p className="text-xs text-slate-500 dark:text-teal-300/70">
              {nativeSms?.access === "granted"
                ? "Bank SMS are read automatically. You can also paste one here to add it by hand."
                : "Paste a bank alert SMS below to parse debits, salary credits, or refunds locally"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label
              htmlFor="sms-sender"
              className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1"
            >
              SMS Sender ID
            </label>
            <input
              id="sms-sender"
              type="text"
              value={senderInput}
              onChange={(e) => setSenderInput(e.target.value)}
              placeholder="e.g. JD-SBIUPI, AD-HDFCBK"
              className="w-full h-11 rounded-xl sp-field px-3.5 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
            />
          </div>

          <div className="sm:col-span-8">
            <label
              htmlFor="sms-body"
              className="block text-xs font-medium text-slate-600 dark:text-teal-200/80 mb-1"
            >
              Bank SMS Message
            </label>
            <textarea
              id="sms-body"
              rows={2}
              value={smsBody}
              onChange={(e) => {
                setSmsBody(e.target.value);
                if (scanFeedback) setScanFeedback(null);
              }}
              placeholder="Paste bank debit, UPI, card, salary, or refund SMS here..."
              className="w-full rounded-xl sp-field px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
            />
          </div>
        </div>

        {scanFeedback && (
          <div
            role="status"
            className={`rounded-xl px-4 py-2.5 text-xs font-medium border ${
              scanFeedback.ok
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200"
                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200"
            }`}
          >
            {scanFeedback.text}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 active:scale-[0.98] transition"
          >
            <ScanText className="w-4 h-4" />
            <span>Scan SMS</span>
          </button>
        </div>
      </form>

      {/* Pending Approval Queue */}
      <section
        aria-label="Transactions waiting for approval"
        className="sp-card p-5"
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-teal-900/50">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Waiting for Approval
            </h3>
            <p className="text-xs text-slate-500 dark:text-teal-300/70 mt-0.5">
              Check each bank SMS: debits go to expenses, credits go to income
            </p>
          </div>
          <span
            data-testid="sms-pending-count"
            className="text-xs font-mono-num font-semibold text-emerald-600 dark:text-emerald-400"
          >
            {pendingItems.length} pending
          </span>
        </div>

        {pendingItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-teal-200/70">
            No bank SMS waiting for approval.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
            {pendingItems.map((item) => {
              const selectedCategory =
                categoryOverrides[item.id] ?? item.category;
              const isCredit = item.kind === "credit" || item.kind === "refund";
              return (
                <div
                  key={item.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.merchant}
                      </span>
                      <span
                        className={`text-sm font-bold font-mono-num ${
                          isCredit
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {isCredit ? "+" : "-"}
                        {formatINR(item.amount)}
                      </span>
                      {isCredit && (
                        <span className="rounded-full bg-emerald-50 dark:bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {item.kind === "refund" ? "Refund" : "Money received"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-teal-300/70 flex flex-wrap items-center gap-x-1.5">
                      <span>
                        {item.bankName}
                        {item.accountLast4 ? ` XX${item.accountLast4}` : ""}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.paymentMethod}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatShortDate(item.date)}
                      </span>
                      {item.referenceId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            Ref {item.referenceId}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {item.rawText}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isCredit ? (
                      <button
                        type="button"
                        onClick={() => onApproveSms(item.id, selectedCategory)}
                        aria-label={`Add ${item.merchant} ${formatINR(item.amount)} to income`}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Add to Income</span>
                      </button>
                    ) : (
                      <>
                        <label htmlFor={`cat-${item.id}`} className="sr-only">
                          Category for {item.merchant}
                        </label>
                        <select
                          id={`cat-${item.id}`}
                          value={selectedCategory}
                          onChange={(e) =>
                            setCategoryOverrides((prev) => ({
                              ...prev,
                              [item.id]: e.target.value as ExpenseCategory,
                            }))
                          }
                          className="h-10 rounded-xl sp-field px-2.5 text-xs font-medium text-slate-900 dark:text-white"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            onApproveSms(item.id, selectedCategory)
                          }
                          aria-label={`Approve and add ${item.merchant} ${formatINR(item.amount)}`}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve &amp; Add</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onRejectSms(item.id)}
                      aria-label={`Dismiss SMS ${item.merchant}`}
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-teal-800 text-slate-500 hover:text-rose-600 dark:text-teal-200 dark:hover:text-rose-400 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Processed & Ignored SMS Activity Log */}
      <section aria-label="Processed SMS activity" className="sp-card p-5">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3">
          Processed &amp; Ignored SMS Log
        </h3>

        {historyItems.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-teal-200/70">
            Approved transactions, refunds, duplicates, and skipped OTP alerts
            will appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-teal-900/50">
            {historyItems.map((item) => {
              const meta = statusMeta(item.status);
              return (
                <div
                  key={item.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.merchant}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-teal-300/70 flex flex-wrap items-center gap-x-1.5">
                      <span>{item.bankName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatShortDate(item.date)}
                      </span>
                      {item.referenceId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            Ref {item.referenceId}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.amount > 0 && (
                      <span
                        className={`text-sm font-bold font-mono-num ${
                          item.kind === "refund" ||
                          item.kind === "salary_credit" ||
                          item.kind === "credit"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {item.kind === "refund" ||
                        item.kind === "salary_credit" ||
                        item.kind === "credit"
                          ? "+"
                          : "-"}
                        {formatINR(item.amount)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteSms(item.id)}
                      aria-label={`Delete SMS log ${item.merchant}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
