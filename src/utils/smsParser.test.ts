import test from 'node:test';
import assert from 'node:assert/strict';
import { isDuplicateSmsTransaction, parseBankSms } from './smsParser';
import { Expense, ParsedSmsTransaction } from '../types/finance';

test('parses SBI UPI debit SMS with amount, bank, account, merchant, category, and ref', () => {
  const ref = new Date(2026, 11, 11);
  const res = parseBankSms(
    'Dear UPI user, Rs. 500 debited from your SBI A/c XX4821 on 11-Dec-26 at Swiggy Food via UPI Ref 434512349876.',
    'JD-SBIUPI',
    ref
  );

  assert.equal(res.kind, 'debit');
  assert.equal(res.amount, 500);
  assert.equal(res.bankName, 'SBI');
  assert.equal(res.accountLast4, '4821');
  assert.equal(res.paymentMethod, 'UPI');
  assert.equal(res.category, 'Food');
  assert.equal(res.referenceId, '434512349876');
  assert.equal(res.date, '2026-12-11');
});

test('parses HDFC credit card shopping debit SMS accurately', () => {
  const res = parseBankSms(
    'INR 1,299.50 spent on HDFC Bank Credit Card ending 7742 at Amazon India on 11-Dec-26. Ref No HDF9918273.',
    'AD-HDFCBK',
    new Date(2026, 11, 11)
  );

  assert.equal(res.kind, 'debit');
  assert.equal(res.amount, 1299.5);
  assert.equal(res.bankName, 'HDFC Bank');
  assert.equal(res.accountLast4, '7742');
  assert.equal(res.paymentMethod, 'Card');
  assert.equal(res.category, 'Shopping');
  assert.equal(res.referenceId, 'HDF9918273');
});

test('detects refund SMS and salary credit SMS separately from debits', () => {
  const refund = parseBankSms(
    'Refund of Rs. 450.00 credited to your ICICI Bank A/c XX3190 on 11-Dec-26 for Myntra reversal. UTR ICIC88271625.',
    'VM-ICICIB',
    new Date(2026, 11, 11)
  );
  assert.equal(refund.kind, 'refund');
  assert.equal(refund.amount, 450);
  assert.equal(refund.bankName, 'ICICI Bank');

  const salary = parseBankSms(
    'Your Axis Bank A/c XX9012 is credited with INR 25,000.00 towards Monthly Salary on 01-Dec-26. Ref SAL20261201.',
    'VM-AXISBK',
    new Date(2026, 11, 11)
  );
  assert.equal(salary.kind, 'salary_credit');
  assert.equal(salary.amount, 25000);
  assert.equal(salary.bankName, 'Axis Bank');
});

test('strictly ignores OTP and PIN security messages', () => {
  const otp = parseBankSms(
    '849201 is your OTP for SBI netbanking login. Do not share this OTP or UPI PIN with anyone.',
    'AD-SBIINB',
    new Date(2026, 11, 11)
  );
  assert.equal(otp.kind, 'ignored_security');
  assert.equal(otp.amount, 0);
});

test('duplicate detector catches matching reference IDs and matching expenses', () => {
  const parsed = parseBankSms(
    'Rs. 500 debited from your SBI A/c XX4821 on 11-Dec-26 at Swiggy via UPI Ref 434512349876.',
    'JD-SBIUPI',
    new Date(2026, 11, 11)
  );

  const existingSms: ParsedSmsTransaction[] = [
    {
      id: 'sms-1',
      rawText: 'prev',
      sender: 'JD-SBIUPI',
      receivedAt: '2026-12-11T08:00:00Z',
      date: '2026-12-11',
      kind: 'debit',
      status: 'approved',
      amount: 500,
      bankName: 'SBI',
      accountLast4: '4821',
      merchant: 'Swiggy',
      category: 'Food',
      paymentMethod: 'UPI',
      referenceId: '434512349876',
      fingerprint: parsed.fingerprint,
    },
  ];
  assert.equal(isDuplicateSmsTransaction(parsed, existingSms, []), true);

  const existingExpense: Expense[] = [
    {
      id: 'exp-1',
      amount: 500,
      category: 'Food',
      date: '2026-12-11',
      description: 'Swiggy dinner order',
      paymentMethod: 'UPI',
      bucket: 'daily',
      createdAt: '2026-12-11',
    },
  ];
  assert.equal(isDuplicateSmsTransaction(parsed, [], existingExpense), true);
  assert.equal(isDuplicateSmsTransaction(parsed, [], []), false);
});

test('SBI UPI debit without a currency word is parsed', () => {
  const r = parseBankSms(
    'Dear UPI user A/C X1234 debited by 350.0 on date 16Dec26 trf to ZOMATO Refno 432112345678. If not u? call 1800111109. -SBI',
    'AD-SBIUPI-S',
    new Date('2026-12-16T12:00:00+05:30')
  );
  assert.equal(r.kind, 'debit');
  assert.equal(r.amount, 350);
  assert.equal(r.bankName, 'SBI');
});

test('bank name comes from DLT sender ID like JD-ICICIT', () => {
  const r = parseBankSms(
    'INR 45,000.00 credited to Acct XX221 on 01-Dec-26 towards SALARY. Avl Bal INR 52,310.',
    'JD-ICICIT',
    new Date('2026-12-16T12:00:00+05:30')
  );
  assert.equal(r.kind, 'salary_credit');
  assert.equal(r.amount, 45000);
  assert.equal(r.bankName, 'ICICI Bank');
});

test('amounts without commas keep every digit (IDBI "Sent Rs.1120.00")', () => {
  const now = new Date('2026-12-16T12:00:00+05:30');
  const cases: Array<[string, number]> = [
    ['Sent Rs.1120.00 from A/c +5575 on 14-12-26 to STATE TRANSPORT CORPORATION.RRN 634512987654', 1120],
    ['Sent Rs.1000.00 from A/c +5575 on 14-12-26 to STATE TRANSPORT CORPORATION.RRN 634512987655', 1000],
    ['Sent Rs.5000 from A/c +5575 on 14-12-26 to K R MAMATHA.RRN 634512987656', 5000],
    ['Rs 1,12,500.50 debited from A/c XX4521 on 16-12-26 to VPA shop@okhdfc', 112500.5],
    ['INR 45000.00 debited from A/c XX4521 on 16-12-26 to VPA rent@okicici', 45000],
  ];
  for (const [body, amount] of cases) {
    const r = parseBankSms(body, 'JK-IDBIBK', now);
    assert.equal(r.amount, amount, body);
  }
});

test('money received is a credit with the sender name', () => {
  const now = new Date('2026-12-17T12:00:00+05:30');
  const a = parseBankSms(
    'Your A/c XX5575 is credited with Rs.500.00 on 15-12-26 from K R MAMATHA. RRN 634512987657. Avl Bal Rs.4,210.00',
    'JK-INDBNK',
    now
  );
  assert.equal(a.kind, 'credit');
  assert.equal(a.amount, 500);
  assert.equal(a.merchant, 'K R MAMATHA');
  assert.equal(a.bankName, 'Indian Bank');

  const b = parseBankSms(
    'Rs.2,000.00 credited to A/c XX4521 on 16-12-26 by mamatha.kr@okaxis (UPI Ref No 600011112223). -HDFC Bank',
    'VM-HDFCBK',
    now
  );
  assert.equal(b.kind, 'credit');
  assert.equal(b.amount, 2000);
  assert.equal(b.merchant, 'Mamatha Kr');
});

test('salary credit and refund are not plain credits', () => {
  const now = new Date('2026-12-17T12:00:00+05:30');
  assert.equal(
    parseBankSms('INR 35,000.00 credited to Acct XX221 on 01-Dec-26 towards SALARY.', 'JD-ICICIT', now).kind,
    'salary_credit'
  );
  assert.equal(parseBankSms('Refund of Rs. 899 has been processed to your card', 'BZ-AMAZON', now).kind, 'refund');
});
