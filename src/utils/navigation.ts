import { NavTab, TransactionsSubTab } from '../types/finance';

export type AppOverlay = 'none' | 'expense' | 'salary' | 'notifications';

export interface AppRoute {
  tab: NavTab;
  subTab: TransactionsSubTab;
  overlay: AppOverlay;
}

export interface HistoryNavPayload {
  app: 'salarypulse';
  sentinel: boolean;
  stack: AppRoute[];
}

export const INITIAL_ROUTE: AppRoute = {
  tab: 'home',
  subTab: 'expenses',
  overlay: 'none',
};

const MAX_STACK_DEPTH = 50;

export function routeEquals(a: AppRoute, b: AppRoute): boolean {
  return a.tab === b.tab && a.subTab === b.subTab && a.overlay === b.overlay;
}

export function getCurrentRoute(stack: AppRoute[]): AppRoute {
  return stack.length > 0 ? stack[stack.length - 1] : INITIAL_ROUTE;
}

export function canGoBackInApp(stack: AppRoute[]): boolean {
  if (stack.length > 1) return true;
  const current = getCurrentRoute(stack);
  return current.overlay !== 'none' || current.tab !== 'home';
}

export function pushRoute(stack: AppRoute[], next: AppRoute): AppRoute[] {
  const base = stack.length > 0 ? stack : [INITIAL_ROUTE];
  const current = base[base.length - 1];
  if (routeEquals(current, next)) {
    return base;
  }
  const updated = [...base, next];
  if (updated.length > MAX_STACK_DEPTH) {
    return [INITIAL_ROUTE, ...updated.slice(updated.length - (MAX_STACK_DEPTH - 1))];
  }
  return updated;
}

export function replaceTopRoute(stack: AppRoute[], next: AppRoute): AppRoute[] {
  const base = stack.length > 0 ? stack : [INITIAL_ROUTE];
  const withoutTop = base.slice(0, -1);
  const prev = withoutTop[withoutTop.length - 1];
  if (prev && routeEquals(prev, next)) {
    return withoutTop;
  }
  return [...withoutTop, next];
}

export function closeOverlayInStack(stack: AppRoute[]): AppRoute[] {
  const base = stack.length > 0 ? stack : [INITIAL_ROUTE];
  const current = base[base.length - 1];
  if (current.overlay === 'none') {
    return base;
  }
  if (base.length > 1 && base[base.length - 2].overlay === 'none') {
    return base.slice(0, -1);
  }
  return [...base.slice(0, -1), { ...current, overlay: 'none' }];
}

export function navigateTabInStack(
  stack: AppRoute[],
  tab: NavTab,
  subTab?: TransactionsSubTab
): AppRoute[] {
  const base = stack.length > 0 ? stack : [INITIAL_ROUTE];
  const current = base[base.length - 1];
  const resolvedSubTab = subTab ?? (tab === 'transactions' ? 'expenses' : current.subTab);

  if (tab === 'home') {
    return [INITIAL_ROUTE];
  }

  if (tab === 'transactions') {
    const expRoute: AppRoute = { tab: 'transactions', subTab: 'expenses', overlay: 'none' };
    if (resolvedSubTab === 'expenses') {
      return [INITIAL_ROUTE, expRoute];
    }
    return [INITIAL_ROUTE, expRoute, { tab: 'transactions', subTab: resolvedSubTab, overlay: 'none' }];
  }

  // Secondary top-level tabs (Savings, Settings) always sit directly above Home so Back goes to Home Dashboard
  return [INITIAL_ROUTE, { tab, subTab: current.subTab, overlay: 'none' }];
}

export function popRoute(stack: AppRoute[]): {
  stack: AppRoute[];
  didStepBack: boolean;
  atRoot: boolean;
} {
  const base = stack.length > 0 ? stack : [INITIAL_ROUTE];
  if (base.length > 1) {
    return {
      stack: base.slice(0, -1),
      didStepBack: true,
      atRoot: false,
    };
  }
  const current = base[0];
  if (current.overlay !== 'none') {
    return {
      stack: [{ ...current, overlay: 'none' }],
      didStepBack: true,
      atRoot: false,
    };
  }
  if (current.tab !== 'home') {
    return {
      stack: [INITIAL_ROUTE],
      didStepBack: true,
      atRoot: false,
    };
  }
  return {
    stack: [INITIAL_ROUTE],
    didStepBack: false,
    atRoot: true,
  };
}

export const TAB_ORDER: Record<NavTab, number> = {
  home: 0,
  transactions: 1,
  savings: 2,
  settings: 3,
};

export const SUBTAB_ORDER: Record<TransactionsSubTab, number> = {
  expenses: 0,
  income: 1,
  bills: 2,
  sms: 3,
  analytics: 4,
};

export function getTabSlideDirection(fromTab: NavTab, toTab: NavTab): 1 | -1 {
  return TAB_ORDER[toTab] >= TAB_ORDER[fromTab] ? 1 : -1;
}

export function getSubTabSlideDirection(
  fromSubTab: TransactionsSubTab,
  toSubTab: TransactionsSubTab
): 1 | -1 {
  return SUBTAB_ORDER[toSubTab] >= SUBTAB_ORDER[fromSubTab] ? 1 : -1;
}

export function routeToHash(route: AppRoute, step = 1): string {
  const base =
    route.tab === 'transactions'
      ? `#/transactions/${route.subTab}`
      : `#/${route.tab}`;
  const withOverlay = route.overlay !== 'none' ? `${base}/${route.overlay}` : base;
  return step > 1 ? `${withOverlay}?s=${step}` : withOverlay;
}

export function parseHashToRoute(hash: string): AppRoute | null {
  if (!hash || hash === '#' || hash === '#/root') return null;
  const clean = hash.replace(/^#\/?/, '').split('?')[0];
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  const validTabs: NavTab[] = ['home', 'transactions', 'savings', 'settings'];
  const validSubTabs: TransactionsSubTab[] = ['expenses', 'income', 'bills', 'sms', 'analytics'];
  const validOverlays: AppOverlay[] = ['expense', 'salary', 'notifications'];

  const tab = parts[0] as NavTab;
  if (!validTabs.includes(tab)) return null;

  let subTab: TransactionsSubTab = 'expenses';
  let overlay: AppOverlay = 'none';

  if (tab === 'transactions') {
    if (parts[1] && validSubTabs.includes(parts[1] as TransactionsSubTab)) {
      subTab = parts[1] as TransactionsSubTab;
    }
    if (parts[2] && validOverlays.includes(parts[2] as AppOverlay)) {
      overlay = parts[2] as AppOverlay;
    }
  } else if (parts[1] && validOverlays.includes(parts[1] as AppOverlay)) {
    overlay = parts[1] as AppOverlay;
  }

  return { tab, subTab, overlay };
}

export function isHistoryNavPayload(value: unknown): value is HistoryNavPayload {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<HistoryNavPayload>;
  return (
    v.app === 'salarypulse' &&
    typeof v.sentinel === 'boolean' &&
    Array.isArray(v.stack) &&
    v.stack.length > 0
  );
}
