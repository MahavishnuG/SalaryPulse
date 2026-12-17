import type { UserProfile } from '../types/finance';

export const NAME_MAX = 30;

export interface ProfileCheck {
  ok: boolean;
  nameError?: string;
  dobError?: string;
}

/** Name: 2–30 letters (any language), spaces, dots, apostrophes or hyphens. DOB: a real past date, age 10–110. */
export function validateProfile(name: string, dob: string, today: Date = new Date()): ProfileCheck {
  const out: ProfileCheck = { ok: true };
  const n = name.trim().replace(/\s+/g, ' ');
  if (n.length < 2) out.nameError = 'Please enter your name.';
  else if (n.length > NAME_MAX) out.nameError = `Use ${NAME_MAX} characters or fewer.`;
  else if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(n)) out.nameError = 'Use letters only.';

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) {
    out.dobError = 'Please choose your date of birth.';
  } else {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const date = new Date(y, mo - 1, d);
    const real = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
    const age = ageOn(dob, today);
    if (!real) out.dobError = 'That date does not exist.';
    else if (date.getTime() > today.getTime()) out.dobError = 'Date of birth cannot be in the future.';
    else if (age < 10 || age > 110) out.dobError = 'Please check the year.';
  }
  out.ok = !out.nameError && !out.dobError;
  return out;
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** "maddy k" -> "Maddy" — used in greetings */
export function firstName(profile?: UserProfile | null): string {
  const n = cleanName(profile?.name ?? '').split(' ')[0] ?? '';
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
}

export function ageOn(dob: string, today: Date = new Date()): number {
  const [y, m, d] = dob.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}

/** Birthdays on 29 Feb are celebrated on 28 Feb in non-leap years. */
export function isBirthday(dob: string | undefined, today: Date = new Date()): boolean {
  if (!dob) return false;
  const [, m, d] = dob.split('-').map(Number);
  const tm = today.getMonth() + 1;
  const td = today.getDate();
  if (m === 2 && d === 29) {
    const leap = new Date(today.getFullYear(), 1, 29).getDate() === 29;
    return tm === 2 && td === (leap ? 29 : 28);
  }
  return tm === m && td === d;
}

export function greetingFor(today: Date = new Date()): string {
  const h = today.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Optional Indian mobile number: 10 digits starting 6–9, with an optional +91 / 0 prefix. Empty is fine. */
export function validateMobile(raw: string): string | undefined {
  const v = raw.replace(/[\s-]/g, '');
  if (!v) return undefined;
  const m = v.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
  return m ? undefined : 'Enter a 10-digit mobile number.';
}

/** Store mobile numbers as the plain 10 digits. */
export function cleanMobile(raw: string): string {
  const v = raw.replace(/[\s-]/g, '');
  const m = v.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
  return m ? m[1] : '';
}

/** Optional email; empty is fine. */
export function validateEmail(raw: string): string | undefined {
  const v = raw.trim();
  if (!v) return undefined;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? undefined : 'Enter a valid email address.';
}

/** The full name as the user typed it (tidied), for the welcome line. */
export function displayName(profile?: { name?: string } | null): string {
  return profile?.name ? cleanName(profile.name) : '';
}
