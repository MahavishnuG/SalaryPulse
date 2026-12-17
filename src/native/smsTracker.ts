import { registerPlugin, type PermissionState, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroid } from './platform';

/**
 * Bridge to the native Android SmsTrackerPlugin
 * (android/app/src/main/java/com/salarypulse/app/sms/SmsTrackerPlugin.java).
 *
 * The native side only ever returns messages from business sender IDs that look like
 * bank / UPI / card alerts. Personal messages and OTPs are filtered out on the device
 * before they reach this code.
 */

export interface NativeBankSms {
  id?: number;
  address: string;
  body: string;
  date: number; // epoch millis
}

interface SmsTrackerNative {
  checkPermissions(): Promise<{ sms: PermissionState }>;
  requestPermissions(): Promise<{ sms: PermissionState }>;
  setConfig(options: { enabled?: boolean; notifyInBackground?: boolean }): Promise<void>;
  readInbox(options: { since: number; limit?: number }): Promise<{ messages: NativeBankSms[]; scanned: number }>;
  openAppSettings(): Promise<void>;
  addListener(
    eventName: 'smsReceived',
    listener: (sms: NativeBankSms & { foreground: boolean }) => void
  ): Promise<PluginListenerHandle>;
}

const SmsTracker = registerPlugin<SmsTrackerNative>('SmsTracker');

export type SmsAccessState = 'granted' | 'denied' | 'prompt' | 'unavailable';

export const nativeSmsSupported = (): boolean => isNativeAndroid();

function normalisePermission(p: PermissionState | undefined): SmsAccessState {
  if (p === 'granted') return 'granted';
  if (p === 'denied') return 'denied';
  return 'prompt';
}

export async function getSmsAccess(): Promise<SmsAccessState> {
  if (!nativeSmsSupported()) return 'unavailable';
  try {
    const res = await SmsTracker.checkPermissions();
    return normalisePermission(res.sms);
  } catch {
    return 'unavailable';
  }
}

export async function requestSmsAccess(): Promise<SmsAccessState> {
  if (!nativeSmsSupported()) return 'unavailable';
  try {
    const res = await SmsTracker.requestPermissions();
    return normalisePermission(res.sms);
  } catch {
    return 'denied';
  }
}

export async function configureNativeSms(enabled: boolean, notifyInBackground: boolean): Promise<void> {
  if (!nativeSmsSupported()) return;
  try {
    await SmsTracker.setConfig({ enabled, notifyInBackground });
  } catch {
    // Older builds without the plugin: ignore
  }
}

export async function readBankSmsSince(since: number, limit = 300): Promise<NativeBankSms[]> {
  if (!nativeSmsSupported()) return [];
  const res = await SmsTracker.readInbox({ since, limit });
  // Oldest first so salary / expenses are processed in the order they happened
  return [...(res.messages || [])].sort((a, b) => a.date - b.date);
}

export async function openNativeAppSettings(): Promise<void> {
  if (!nativeSmsSupported()) return;
  try {
    await SmsTracker.openAppSettings();
  } catch {
    // ignore
  }
}

export async function onLiveBankSms(
  cb: (sms: NativeBankSms & { foreground: boolean }) => void
): Promise<() => void> {
  if (!nativeSmsSupported()) return () => undefined;
  const handle = await SmsTracker.addListener('smsReceived', cb);
  return () => {
    void handle.remove();
  };
}

/* ------------------------------------------------------------------ */
/* Sync bookkeeping: which SMS have already been processed            */
/* ------------------------------------------------------------------ */

const SYNC_KEY = 'salarypulse_sms_sync_v1';
const MAX_SEEN = 1500;

export interface SmsSyncState {
  lastSyncAt: number; // epoch millis of the newest SMS processed
  seen: string[]; // keys of processed SMS (newest last)
}

export function loadSmsSyncState(): SmsSyncState | null {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SmsSyncState;
    if (typeof parsed.lastSyncAt !== 'number' || !Array.isArray(parsed.seen)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSmsSyncState(s: SmsSyncState): void {
  try {
    localStorage.setItem(
      SYNC_KEY,
      JSON.stringify({ lastSyncAt: s.lastSyncAt, seen: s.seen.slice(-MAX_SEEN) })
    );
  } catch {
    // storage full: ignore
  }
}

export function resetSmsSyncState(): void {
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {
    // ignore
  }
}

/** "VM-HDFCBK-S" and "HDFCBK" are the same sender. */
export function normaliseSender(address: string): string {
  const parts = address.trim().toUpperCase().split('-');
  return parts.find((p) => p.length >= 5) || address.trim().toUpperCase();
}

function hashText(text: string): string {
  // FNV-1a 32-bit: small, stable, good enough to identify a message
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Same SMS seen by the live receiver and later in the inbox gets the same key. */
export function smsKey(address: string, body: string): string {
  return `${normaliseSender(address)}|${hashText(body.replace(/\s+/g, ' ').trim())}`;
}
