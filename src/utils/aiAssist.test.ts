import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_ENDPOINT, AiError, askGemini, buildAiPrompt, buildAiSummary } from './aiAssist';
import { createEmptyState } from './seedData';
import type { AppState } from '../types/finance';

function sample(): AppState {
  const s = createEmptyState();
  s.settings.monthlySalary = 40000;
  s.settings.profile = { name: 'Maddy Secret', dob: '1998-05-20', createdAt: '', mobile: '9876543210', email: 'maddy@x.com', photo: 'data:image/jpeg;base64,AAAA' };
  s.settings.ai = { enabled: true, apiKey: 'KEY-123' };
  s.salaryRecords = [{ id: 's', monthKey: '2026-12', amount: 40000, paymentDate: '2026-12-01' }];
  s.expenses = [
    { id: 'a', amount: 12000.4, date: '2026-12-05', category: 'Rent', paymentMethod: 'Bank', description: 'flat 4B owner Ravi', createdAt: '' } as any,
    { id: 'b', amount: 500, date: '2026-12-07', category: 'Food', paymentMethod: 'UPI', description: 'dinner', createdAt: '' } as any,
    { id: 'c', amount: 900, date: '2026-11-07', category: 'Food', paymentMethod: 'UPI', description: 'nov', createdAt: '' } as any,
  ];
  s.smsTransactions = [{ id: 'sms', rawText: 'Your OTP 123456 A/c XX1234' } as any];
  return s;
}

test('AI summary has the month numbers', () => {
  const sum = buildAiSummary(sample(), '2026-12', new Date(2026, 11, 17));
  assert.equal(sum.spent.total, 12500);
  assert.equal(sum.spent.byCategory.Rent, 12000);
  assert.equal(sum.income.salary, 40000);
  assert.equal(sum.previousMonths[0].month, '2026-11');
  assert.equal(sum.previousMonths[0].spent, 900);
});

test('AI summary never includes personal details, notes, SMS or the key', () => {
  const text = buildAiPrompt(buildAiSummary(sample(), '2026-12', new Date(2026, 11, 17)), 'hi');
  for (const secret of ['Maddy', '1998-05-20', '9876543210', 'maddy@x.com', 'base64', 'Ravi', 'dinner', 'OTP', 'XX1234', 'KEY-123']) {
    assert.ok(!text.includes(secret), `leaked ${secret}`);
  }
});

const jsonRes = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('askGemini sends the key in the header and returns text', async () => {
  let seen: { url: string; init?: RequestInit } | null = null;
  const out = await askGemini(' KEY-123 ', 'question', {
    online: true,
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return jsonRes(200, { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '- Spend less on food' }] } }] });
    },
  });
  assert.equal(out, '- Spend less on food');
  assert.equal(seen!.url, AI_ENDPOINT);
  assert.ok(!seen!.url.includes('KEY'));
  assert.equal((seen!.init!.headers as Record<string, string>)['x-goog-api-key'], 'KEY-123');
});

test('askGemini gives friendly errors', async () => {
  await assert.rejects(askGemini('', 'q', { online: true }), /API key first/);
  await assert.rejects(askGemini('k', 'q', { online: false }), /No internet/);
  const fail = (status: number, message = '') => askGemini('k', 'q', { online: true, fetchImpl: async () => jsonRes(status, { error: { message } }) });
  await assert.rejects(fail(400, 'API key not valid. Please pass a valid API key.'), /not valid/);
  await assert.rejects(fail(429), /limit reached/);
  await assert.rejects(fail(503), /busy/);
  await assert.rejects(askGemini('k', 'q', { online: true, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), AiError);
});
