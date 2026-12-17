import type React from 'react';
import {
  Bike,
  Car,
  Clapperboard,
  Ellipsis,
  Home,
  Landmark,
  type LucideIcon,
  Pill,
  Plane,
  Shield,
  ShoppingBag,
  Smartphone,
  Target,
  TrainFront,
  UtensilsCrossed,
  Wifi,
  Zap,
} from 'lucide-react';
import type { ExpenseCategory, SavingsGoal } from '../types/finance';

/**
 * Chart colours. Categorical slots are a validated colour-blind-safe set,
 * always assigned in this fixed order (never cycled); >7 series fold to "Other".
 */
export const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef'],
};
export const OTHER_COLOR = { light: '#a3a9b3', dark: '#6b727d' };

/** Budget buckets always use the same three slots so colour = identity everywhere. */
export function bucketColors(isDark: boolean) {
  const s = isDark ? SERIES.dark : SERIES.light;
  return { savings: s[0], bills: s[1], daily: s[2] };
}

export const ACCENT = { light: '#00a266', dark: '#33c98a' };

export function chartChrome(isDark: boolean) {
  return {
    grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(16,24,40,0.06)',
    axis: isDark ? '#8a919c' : '#8a919c',
    surface: isDark ? '#1b1c1f' : '#ffffff',
    track: isDark ? '#2a2b30' : '#eef0f3',
    tooltip: {
      backgroundColor: isDark ? '#2a2b30' : '#ffffff',
      border: 'none',
      borderRadius: 14,
      boxShadow: '0 8px 24px -6px rgba(16,24,40,0.18)',
      color: isDark ? '#f5f6f8' : '#111827',
      fontSize: 12,
      padding: '8px 12px',
    } as React.CSSProperties,
  };
}

export const CATEGORY_ICONS: Record<ExpenseCategory, LucideIcon> = {
  Food: UtensilsCrossed,
  Transportation: TrainFront,
  Shopping: ShoppingBag,
  Rent: Home,
  Electricity: Zap,
  'Mobile recharge': Smartphone,
  Internet: Wifi,
  EMI: Landmark,
  Medical: Pill,
  Entertainment: Clapperboard,
  Other: Ellipsis,
};

/** Soft icon-chip tints per category (UI decoration, not data encoding). */
export const CATEGORY_TINT: Record<ExpenseCategory, string> = {
  Food: 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300',
  Transportation: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
  Shopping: 'bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300',
  Rent: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  Electricity: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  'Mobile recharge': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
  Internet: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  EMI: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
  Medical: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  Entertainment: 'bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300',
  Other: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-teal-200',
};

export const GOAL_ICONS: Record<SavingsGoal['icon'], LucideIcon> = {
  shield: Shield,
  bike: Bike,
  car: Car,
  plane: Plane,
  smartphone: Smartphone,
  target: Target,
};
