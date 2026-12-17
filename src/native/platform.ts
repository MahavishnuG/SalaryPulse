import { Capacitor } from '@capacitor/core';

/** True when running inside the installed Android app (not a browser / PWA). */
export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}
