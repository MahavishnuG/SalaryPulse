import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ROUTE,
  canGoBackInApp,
  closeOverlayInStack,
  getCurrentRoute,
  getTabSlideDirection,
  isHistoryNavPayload,
  navigateTabInStack,
  parseHashToRoute,
  popRoute,
  pushRoute,
  replaceTopRoute,
  routeToHash,
} from './navigation.ts';

describe('in-app navigation stack', () => {
  it('steps back one screen at a time across tabs, sub-tabs, and overlays', () => {
    let stack = [INITIAL_ROUTE];
    assert.equal(canGoBackInApp(stack), false);

    // Home -> Transactions (Expenses)
    stack = pushRoute(stack, { tab: 'transactions', subTab: 'expenses', overlay: 'none' });
    // Transactions (Expenses) -> Transactions (SMS Tracker)
    stack = pushRoute(stack, { tab: 'transactions', subTab: 'sms', overlay: 'none' });
    // Transactions (SMS Tracker) -> Open Add Expense modal
    stack = pushRoute(stack, { tab: 'transactions', subTab: 'sms', overlay: 'expense' });

    assert.equal(stack.length, 4);
    assert.equal(canGoBackInApp(stack), true);

    // Back 1: closes Add Expense modal, returns to SMS Tracker
    let res = popRoute(stack);
    assert.equal(res.didStepBack, true);
    assert.equal(res.atRoot, false);
    assert.deepEqual(getCurrentRoute(res.stack), {
      tab: 'transactions',
      subTab: 'sms',
      overlay: 'none',
    });

    // Back 2: returns from SMS Tracker to Expenses
    res = popRoute(res.stack);
    assert.equal(res.didStepBack, true);
    assert.deepEqual(getCurrentRoute(res.stack), {
      tab: 'transactions',
      subTab: 'expenses',
      overlay: 'none',
    });

    // Back 3: returns from Transactions to Home
    res = popRoute(res.stack);
    assert.equal(res.didStepBack, true);
    assert.deepEqual(getCurrentRoute(res.stack), INITIAL_ROUTE);

    // Back 4 on Home root: stays on Home (atRoot = true) instead of exiting
    res = popRoute(res.stack);
    assert.equal(res.didStepBack, false);
    assert.equal(res.atRoot, true);
    assert.deepEqual(getCurrentRoute(res.stack), INITIAL_ROUTE);
  });

  it('ignores consecutive duplicate pushes', () => {
    let stack = [INITIAL_ROUTE];
    stack = pushRoute(stack, INITIAL_ROUTE);
    assert.equal(stack.length, 1);

    const savings = { tab: 'savings' as const, subTab: 'expenses' as const, overlay: 'none' as const };
    stack = pushRoute(stack, savings);
    stack = pushRoute(stack, savings);
    assert.equal(stack.length, 2);
  });

  it('replaces overlay cleanly when navigating from Notifications drawer to a target tab', () => {
    let stack = [INITIAL_ROUTE];
    stack = pushRoute(stack, { tab: 'home', subTab: 'expenses', overlay: 'notifications' });
    // User taps an SMS alert link inside Notifications drawer
    stack = replaceTopRoute(stack, { tab: 'transactions', subTab: 'sms', overlay: 'none' });
    assert.equal(stack.length, 2);
    assert.deepEqual(getCurrentRoute(stack), {
      tab: 'transactions',
      subTab: 'sms',
      overlay: 'none',
    });

    // Pressing Back goes straight to Home, skipping the closed Notifications drawer
    const res = popRoute(stack);
    assert.deepEqual(getCurrentRoute(res.stack), INITIAL_ROUTE);
  });

  it('closeOverlayInStack removes the overlay step without losing the underlying screen', () => {
    let stack = [INITIAL_ROUTE];
    stack = pushRoute(stack, { tab: 'settings', subTab: 'expenses', overlay: 'none' });
    stack = pushRoute(stack, { tab: 'settings', subTab: 'expenses', overlay: 'salary' });
    const closed = closeOverlayInStack(stack);
    assert.equal(closed.length, 2);
    assert.deepEqual(getCurrentRoute(closed), {
      tab: 'settings',
      subTab: 'expenses',
      overlay: 'none',
    });
  });

  it('validates history nav payloads accurately', () => {
    assert.equal(
      isHistoryNavPayload({ app: 'salarypulse', sentinel: false, stack: [INITIAL_ROUTE] }),
      true
    );
    assert.equal(isHistoryNavPayload({ app: 'other', sentinel: false, stack: [INITIAL_ROUTE] }), false);
    assert.equal(isHistoryNavPayload(null), false);
  });

  it('generates and parses distinct hash URLs for each tab, sub-tab, overlay, and step', () => {
    assert.equal(routeToHash(INITIAL_ROUTE, 1), '#/home');
    assert.equal(
      routeToHash({ tab: 'transactions', subTab: 'sms', overlay: 'none' }, 3),
      '#/transactions/sms?s=3'
    );
    assert.equal(
      routeToHash({ tab: 'settings', subTab: 'expenses', overlay: 'expense' }, 4),
      '#/settings/expense?s=4'
    );
    assert.deepEqual(parseHashToRoute('#/transactions/sms?s=3'), {
      tab: 'transactions',
      subTab: 'sms',
      overlay: 'none',
    });
    assert.deepEqual(parseHashToRoute('#/settings/expense?s=4'), {
      tab: 'settings',
      subTab: 'expenses',
      overlay: 'expense',
    });
    assert.equal(parseHashToRoute('#/root'), null);
    assert.equal(parseHashToRoute(''), null);
  });

  it('computes directional slide direction between Home and Transactions accurately', () => {
    assert.equal(getTabSlideDirection('home', 'transactions'), 1);
    assert.equal(getTabSlideDirection('transactions', 'home'), -1);
    assert.equal(getTabSlideDirection('settings', 'home'), -1);
    assert.equal(getTabSlideDirection('transactions', 'savings'), 1);
  });

  it('keeps Home as the direct Back destination from Savings and Settings tabs', () => {
    let stack = [INITIAL_ROUTE];
    stack = navigateTabInStack(stack, 'transactions', 'sms');
    assert.equal(stack.length, 3);
    // Switching from Transactions -> Savings anchors Savings directly above Home
    stack = navigateTabInStack(stack, 'savings');
    assert.equal(stack.length, 2);
    assert.equal(getCurrentRoute(stack).tab, 'savings');
    // Pressing Back from Savings goes straight to Home Dashboard
    const backFromSavings = popRoute(stack);
    assert.equal(backFromSavings.didStepBack, true);
    assert.deepEqual(getCurrentRoute(backFromSavings.stack), INITIAL_ROUTE);
  });
});
