import type { AppState } from '../types/finance';
import { computeMonthInsights } from './insights';

/**
 * AI analysis (optional, off by default).
 * Only a numeric summary of one month is sent — never SMS text, expense notes,
 * the user's name, DOB, photo, mobile or email.
 */
export const AI_MODEL = 'gemini-flash-latest';
export const AI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${AI_MODEL}:generateContent`;
export const AI_KEY_URL = 'https://aistudio.google.com/apikey';

export interface AiMonthSummary {
  month: string;
  currency: 'INR';
  salaryPayDay: number;
  income: { salary: number; other: number; total: number; bySource: Record<string, number> };
  plan: { savings: number; bills: number; dailySpending: number };
  spent: {
    total: number;
    bills: number;
    daily: number;
    transactions: number;
    avgPerDay: number;
    daysElapsed: number;
    daysInMonth: number;
    noSpendDays: number;
    biggestDay: { date: string; amount: number } | null;
    byCategory: Record<string, number>;
    byPaymentMethod: Record<string, number>;
    byWeekday: Record<string, number>;
    top5: Array<{ date: string; category: string; amount: number }>;
  };
  saved: number;
  savingsRatePct: number;
  leftOver: number;
  previousMonths: Array<{ month: string; income: number; spent: number; saved: number }>;
  monthlyBills: Array<{ name: string; amount: number; dueDay: number }>;
  goals: Array<{ name: string; target: number; saved: number; deadline?: string }>;
}

const r = (n: number) => Math.round(n);

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function buildAiSummary(state: AppState, monthKey: string, today: Date = new Date()): AiMonthSummary {
  const ins = computeMonthInsights(state, monthKey, today);
  const byCategory: Record<string, number> = {};
  for (const e of state.expenses) {
    if (e.date.startsWith(monthKey)) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  }
  const previousMonths = [1, 2, 3]
    .map((i) => shiftMonth(monthKey, -i))
    .map((mk) => {
      const p = computeMonthInsights(state, mk, today);
      return { month: mk, income: r(p.income.total), spent: r(p.totalSpent), saved: r(p.saved) };
    })
    .filter((p) => p.income || p.spent || p.saved);

  return {
    month: monthKey,
    currency: 'INR',
    salaryPayDay: state.settings.salaryPaymentDay,
    income: {
      salary: r(ins.income.salary),
      other: r(ins.income.other),
      total: r(ins.income.total),
      bySource: Object.fromEntries(ins.income.bySource.map((s) => [s.source, r(s.amount)])),
    },
    plan: {
      savings: r(state.settings.budgetAllocation.savings),
      bills: r(state.settings.budgetAllocation.bills),
      dailySpending: r(state.settings.budgetAllocation.daily),
    },
    spent: {
      total: r(ins.totalSpent),
      bills: r(ins.bucket.bills.spent),
      daily: r(ins.bucket.daily.spent),
      transactions: ins.transactions,
      avgPerDay: r(ins.avgPerDay),
      daysElapsed: ins.daysElapsed,
      daysInMonth: ins.daysInMonth,
      noSpendDays: ins.noSpendDays,
      biggestDay: ins.biggestDay ? { date: ins.biggestDay.date, amount: r(ins.biggestDay.amount) } : null,
      byCategory: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, r(v)])),
      byPaymentMethod: Object.fromEntries(ins.byPayment.map((p) => [p.method, r(p.amount)])),
      byWeekday: Object.fromEntries(ins.byWeekday.map((w) => [w.label, r(w.amount)])),
      top5: ins.topExpenses.slice(0, 5).map((e) => ({ date: e.date, category: e.category, amount: r(e.amount) })),
    },
    saved: r(ins.saved),
    savingsRatePct: Math.round(ins.savingsRate),
    leftOver: r(ins.left),
    previousMonths,
    monthlyBills: state.recurringBills.map((b) => ({ name: b.name, amount: r(b.amount), dueDay: b.dueDay })),
    goals: state.savingsGoals.map((g) => ({
      name: g.name,
      target: r(g.targetAmount),
      saved: r(g.savedAmount),
      ...(g.deadline ? { deadline: g.deadline } : {}),
    })),
  };
}

export const AI_SYSTEM_PROMPT = [
  'You are MoneyNest, a friendly personal-finance helper for a salaried person in India.',
  'You get a JSON summary of one month of their money (amounts in Indian rupees) and a question.',
  'Answer in simple English using only the numbers given. Use ₹ and Indian digit grouping (₹1,20,000).',
  'Keep it short: at most 8 bullet points or 150 words. Start lines with "- " for bullets. No tables, no markdown headings.',
  'Give practical, specific tips (which category to cut, how much, a realistic daily limit).',
  'Do not recommend specific stocks, funds or insurance products; suggest talking to a licensed advisor for investments.',
  'If data is missing (for example salary is 0), say what to add in the app instead of guessing.',
].join(' ');

export const AI_QUICK_QUESTIONS = [
  'Analyse my month',
  'Where can I save more?',
  'Will my money last till salary day?',
  'Compare with previous months',
];

export function buildAiPrompt(summary: AiMonthSummary, question: string): string {
  return `Question: ${question.trim() || AI_QUICK_QUESTIONS[0]}\n\nMonth data (JSON):\n${JSON.stringify(summary)}`;
}

export class AiError extends Error {}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Call Gemini once. Throws AiError with a message that can be shown to the user. */
export async function askGemini(
  apiKey: string,
  prompt: string,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number; online?: boolean } = {}
): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new AiError('Add your Gemini API key first.');
  const online = opts.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine);
  if (!online) throw new AiError('No internet. AI needs internet — the rest of the app works offline.');
  const doFetch = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 45000);
  let res: Response;
  try {
    res = await doFetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }),
      signal: ctrl.signal,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw new AiError('AI took too long to answer. Please try again.');
    throw new AiError('Could not reach Google AI. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }

  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* ignore */
  }
  if (!res.ok) {
    const msg: string = body?.error?.message ?? '';
    if (res.status === 400 && /api key/i.test(msg)) throw new AiError('This API key is not valid. Check it in Settings.');
    if (res.status === 401 || res.status === 403) throw new AiError('This API key is not allowed to use Gemini. Check it in Settings.');
    if (res.status === 429) throw new AiError('Free AI limit reached for now. Try again in a little while.');
    if (res.status >= 500) throw new AiError('Google AI is busy right now. Try again in a minute.');
    throw new AiError(msg ? `AI error: ${msg}` : `AI error (${res.status}).`);
  }
  const text: string = (body?.candidates?.[0]?.content?.parts ?? [])
    .filter((p: any) => typeof p?.text === 'string' && !p.thought)
    .map((p: any) => p.text)
    .join('')
    .trim();
  if (!text) {
    const reason = body?.promptFeedback?.blockReason || body?.candidates?.[0]?.finishReason;
    throw new AiError(reason ? `AI gave no answer (${reason}). Try asking differently.` : 'AI gave an empty answer. Try again.');
  }
  return text;
}
