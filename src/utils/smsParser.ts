import {
  Expense,
  ExpenseCategory,
  ParsedSmsTransaction,
  PaymentMethod,
  SmsTransactionKind,
} from '../types/finance';
import { toDateISO } from './finance';

export interface SmsParseResult {
  kind: SmsTransactionKind;
  amount: number;
  bankName: string;
  accountLast4?: string;
  merchant: string;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  date: string;
  referenceId?: string;
  fingerprint: string;
  reason?: string;
}

const KNOWN_BANKS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /\b(SBI|State Bank|SBIPSG|SBIINB|SBIUPI)\b/i, name: 'SBI' },
  { pattern: /\b(HDFC|HDFCBK|HDFC Bank)\b/i, name: 'HDFC Bank' },
  { pattern: /\b(ICICI|ICICIB|ICICI Bank)\b/i, name: 'ICICI Bank' },
  { pattern: /\b(AXIS|AXISBK|Axis Bank)\b/i, name: 'Axis Bank' },
  { pattern: /\b(KOTAK|KOTAKB|Kotak Mahindra)\b/i, name: 'Kotak Bank' },
  { pattern: /\b(PNB|PNBSMS|Punjab National)\b/i, name: 'PNB' },
  { pattern: /\b(CANARA|CANBNK|Canara Bank)\b/i, name: 'Canara Bank' },
  { pattern: /\b(BOB|BARODA|Bank of Baroda)\b/i, name: 'Bank of Baroda' },
  { pattern: /\b(IDFC|IDFCFB|IDFC First)\b/i, name: 'IDFC First' },
  { pattern: /\b(YESB|Yes Bank)\b/i, name: 'Yes Bank' },
  { pattern: /\b(INDUS|IndusInd)\b/i, name: 'IndusInd Bank' },
  { pattern: /\b(FEDERAL|FedBank)\b/i, name: 'Federal Bank' },
  { pattern: /\b(PAYTM|PYTM)\b/i, name: 'Paytm Bank' },
];

const SECURITY_OTP_PATTERN =
  /\b(OTP|one[\s-]?time[\s-]?password|verification\s+code|do\s+not\s+share|secret\s+pin|UPI\s+PIN|MPIN|CVV)\b/i;

const REFUND_PATTERN =
  /\b(refund|reversed|reversal|cashback\s+credited|chargeback|returned\s+to\s+your)\b/i;

const SALARY_PATTERN =
  /\b(salary|payroll|monthly\s+sal|neft[\s/-]*sal|credited\s+towards\s+salary)\b/i;

const DEBIT_PATTERN =
  /\b(debited|spent|paid|withdrawn|deducted|purchase|dr\.?\s+from|sent\s+rs\.?|sent\s+inr|sent\s+₹|transferred\s+from)\b/i;

const CREDIT_PATTERN = /\b(credited|received|deposited|cr\.?\s+to)\b/i;

const CATEGORY_RULES: Array<{ pattern: RegExp; category: ExpenseCategory }> = [
  {
    pattern:
      /\b(swiggy|zomato|blinkit|zepto|bigbasket|dmart|dominos|pizza|kfc|mcdonald|starbucks|cafe|coffee|restaurant|hotel|bakery|biryani|food|dining|mess|canteen|grocer)\b/i,
    category: 'Food',
  },
  {
    pattern:
      /\b(uber|ola|rapido|metro|irctc|redbus|petrol|diesel|fuel|hpcl|bpcl|iocl|indian\s?oil|fastag|toll|auto|cab|rail|flight|indigo)\b/i,
    category: 'Transportation',
  },
  {
    pattern:
      /\b(amazon|flipkart|myntra|ajio|meesho|nykaa|croma|reliance\s+digital|decathlon|zudio|westside|mall|mart|store|shop)\b/i,
    category: 'Shopping',
  },
  {
    pattern: /\b(rent|landlord|nobroker|magicbricks|housing|flat|pg\s+rent)\b/i,
    category: 'Rent',
  },
  {
    pattern: /\b(bescom|tneb|tangedco|mahadiscom|tata\s+power|adani\s+electricity|bses|electricity|eb\s+bill|power\s+bill)\b/i,
    category: 'Electricity',
  },
  {
    pattern: /\b(jio\s+prepaid|airtel\s+prepaid|vi\s+recharge|bsnl\s+recharge|mobile\s+recharge|prepaid\s+recharge|recharge)\b/i,
    category: 'Mobile recharge',
  },
  {
    pattern: /\b(act\s+fibernet|jiofiber|airtel\s+xstream|hathway|broadband|fiber|wifi|internet)\b/i,
    category: 'Internet',
  },
  {
    pattern: /\b(emi|bajaj\s+finserv|loan\s+repayment|installment|instalment|nach|ecs\s+debit)\b/i,
    category: 'EMI',
  },
  {
    pattern: /\b(apollo|medplus|1mg|pharmeasy|pharmacy|hospital|clinic|doctor|diagnostic|lab|medical|health)\b/i,
    category: 'Medical',
  },
  {
    pattern: /\b(bookmyshow|pvr|inox|netflix|spotify|prime\s+video|hotstar|disney|youtube\s+premium|cinema|movie|game|steam)\b/i,
    category: 'Entertainment',
  },
];

// Sender ID cores like "ICICIT", "HDFCBK", "SBIUPI", "AXISBK", "KOTAKB"
const SENDER_PREFIXES: Array<{ prefix: string; name: string }> = [
  { prefix: 'HDFC', name: 'HDFC Bank' },
  { prefix: 'ICICI', name: 'ICICI Bank' },
  { prefix: 'SBI', name: 'SBI' },
  { prefix: 'IDBI', name: 'IDBI Bank' },
  { prefix: 'UNION', name: 'Union Bank' },
  { prefix: 'IOB', name: 'Indian Overseas Bank' },
  { prefix: 'INDB', name: 'Indian Bank' },
  { prefix: 'CBOI', name: 'Central Bank' },
  { prefix: 'AUBANK', name: 'AU Bank' },
  { prefix: 'AXIS', name: 'Axis Bank' },
  { prefix: 'KOTAK', name: 'Kotak Bank' },
  { prefix: 'IDFC', name: 'IDFC First' },
  { prefix: 'YESB', name: 'Yes Bank' },
  { prefix: 'INDUS', name: 'IndusInd Bank' },
  { prefix: 'FEDB', name: 'Federal Bank' },
  { prefix: 'CANB', name: 'Canara Bank' },
  { prefix: 'PNB', name: 'PNB' },
  { prefix: 'BOB', name: 'Bank of Baroda' },
  { prefix: 'PAYTM', name: 'Paytm Bank' },
];

function senderCore(sender: string): string {
  const parts = sender.trim().toUpperCase().split('-');
  return parts.find((p) => p.length >= 5) || sender.trim().toUpperCase();
}

function detectBankName(text: string, sender: string): string {
  const core = senderCore(sender);
  for (const s of SENDER_PREFIXES) {
    if (core.startsWith(s.prefix)) return s.name;
  }
  const combined = `${sender} ${text}`;
  for (const bank of KNOWN_BANKS) {
    if (bank.pattern.test(combined)) return bank.name;
  }
  const cleanSender = senderCore(sender);
  if (cleanSender && cleanSender.length <= 18) return cleanSender;
  return 'Bank';
}

function extractAmount(text: string): number {
  const patterns = [
    /(?:INR|Rs\.?|₹)\s*([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)(?![0-9])/i,
    /([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)(?![0-9])\s*(?:INR|Rs\.?|rupees)/i,
    // No currency word, e.g. SBI UPI: "A/C X1234 debited by 350.0"
    /\b(?:debited|credited)\s+(?:by|for|with)\s+([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)(?![0-9])/i,
  ];
  for (const regex of patterns) {
    const match = text.match(regex);
    if (match && match[1]) {
      const cleaned = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(cleaned) && cleaned > 0) {
        return Math.round(cleaned * 100) / 100;
      }
    }
  }
  return 0;
}

function extractAccountLast4(text: string): string | undefined {
  const match = text.match(/(?:A\/c|Acct|Account|Card)\s*(?:No\.?)?\s*(?:ending\s+(?:with\s+)?)?(?:[X*•]+)?(\d{4})\b/i);
  return match ? match[1] : undefined;
}

function extractReferenceId(text: string): string | undefined {
  const match = text.match(/(?:UPI\s*Ref(?:\s*No\.?)?|Ref(?:\s*No\.?)?|UTR|Txn\s*ID|IMPS\s*Ref)[:\s#-]*([A-Z0-9]{6,22})\b/i);
  return match ? match[1].toUpperCase() : undefined;
}

function detectPaymentMethod(text: string): PaymentMethod {
  if (/\b(UPI|VPA|GPay|PhonePe|Paytm|BHIM|@ok|@ybl|@ibl|@axl)\b/i.test(text)) return 'UPI';
  if (/\b(Credit\s+Card|Debit\s+Card|Card\s+XX|Card\s+ending|POS|VISA|Mastercard|RuPay)\b/i.test(text)) return 'Card';
  if (/\b(ATM|cash\s+withdrawal)\b/i.test(text)) return 'Cash';
  return 'Bank';
}

const STOP_WORDS = /^(your|the|account|a\/c|ac|card|bank|sbi|hdfc|icici|axis|idbi|you)$/i;
const NAME_END =
  '(?=\\s*(?:on\\b|via\\b|UPI\\b|Ref\\b|RRN\\b|UTR\\b|IMPS\\b|NEFT\\b|Avl\\b|Bal\\b|to\\b|in\\b|dated\\b|[.(|]|$))';

function tidyName(raw: string): string {
  return raw
    .replace(/@[a-z0-9]+$/i, '')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/** Who sent the money: "from K R MAMATHA", "by mamatha@ybl", "from VPA abc@okaxis". */
function extractCreditSource(text: string): string | null {
  const patterns = [
    /(?:from|by)\s+(?:VPA\s+)?([A-Za-z0-9._\-]+@[A-Za-z0-9]+)/i,
    new RegExp(`(?:from|by)\\s+(?:VPA\\s+)?([A-Za-z0-9&'.@\\-\\s]{2,40}?)${NAME_END}`, 'i'),
    /(?:VPA|UPI\/P2A\/|UPI\/)([A-Za-z0-9._\-@]{3,32})/i,
  ];
  for (const regex of patterns) {
    const match = text.match(regex);
    if (match && match[1]) {
      const name = tidyName(match[1]);
      if (
        name.length >= 2 &&
        !STOP_WORDS.test(name) &&
        !/^(a\/?c\b|x+\d+|\+?\d+$|rs\.?\s*\d|inr\b|your\b)/i.test(name)
      ) {
        return name;
      }
    }
  }
  return null;
}

function extractMerchant(text: string, kind: SmsTransactionKind, bankName: string): string {
  if (kind === 'credit' || kind === 'refund') {
    const source = extractCreditSource(text);
    if (source) return source;
  }
  // Common Indian SMS merchant patterns: "at Swiggy", "to Zomato", "Info: UPI/Amazon", "VPA swiggy@axis"
  const patterns = [
    /(?:at|to|towards|for|merchant)\s+([A-Za-z0-9&'.\-\s]{2,34}?)(?=\s*(?:on\b|via\b|UPI\b|Ref\b|UTR\b|Avl\b|Bal\b|from\b|dated\b|\.|\(|\||$))/i,
    /(?:VPA|UPI\/P2M\/|UPI\/P2A\/|UPI\/)([A-Za-z0-9._\-@]{3,32})/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match && match[1]) {
      const candidate = match[1]
        .replace(/@[a-z0-9]+$/i, '')
        .replace(/[._-]+/g, ' ')
        .trim();
      if (
        candidate.length >= 2 &&
        !/^(your|the|account|a\/c|card|bank|sbi|hdfc|icici|axis)$/i.test(candidate) &&
        !/^your\b/i.test(candidate)
      ) {
        return candidate.replace(/\b\w/g, (ch) => ch.toUpperCase());
      }
    }
  }

  if (kind === 'salary_credit') return `${bankName} Salary Credit`;
  if (kind === 'refund') return `${bankName} Merchant Refund`;
  if (kind === 'credit') return `${bankName} Credit`;
  return `${bankName} Transaction`;
}

function detectCategory(text: string, merchant: string): ExpenseCategory {
  const combined = `${merchant} ${text}`;
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(combined)) return rule.category;
  }
  return 'Other';
}

function extractDateISO(text: string, fallbackDate: Date): string {
  // Matches 11-Dec-26, 11-12-2026, 11/12/26, 2026-12-11
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmyAlpha = text.match(/\b(\d{1,2})[-/\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/\s](\d{2,4})\b/i);
  if (dmyAlpha) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const d = Number(dmyAlpha[1]);
    const mIdx = months.indexOf(dmyAlpha[2].slice(0, 3).toLowerCase());
    let y = Number(dmyAlpha[3]);
    if (y < 100) y += 2000;
    if (mIdx >= 0 && d >= 1 && d <= 31) {
      return `${y}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmyNum = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (dmyNum) {
    const d = Number(dmyNum[1]);
    const m = Number(dmyNum[2]);
    let y = Number(dmyNum[3]);
    if (y < 100) y += 2000;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return toDateISO(fallbackDate);
}

export function buildSmsFingerprint(params: {
  kind: SmsTransactionKind;
  amount: number;
  date: string;
  bankName: string;
  merchant: string;
  referenceId?: string;
}): string {
  if (params.referenceId) {
    return `ref:${params.kind}:${params.referenceId}:${Math.round(params.amount * 100)}`;
  }
  const normMerchant = params.merchant.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  const normBank = params.bankName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `tx:${params.kind}:${params.date}:${Math.round(params.amount * 100)}:${normBank}:${normMerchant}`;
}

export function parseBankSms(
  rawText: string,
  sender = 'BANK-SMS',
  referenceDate: Date = new Date()
): SmsParseResult {
  const cleanText = rawText.trim();
  const bankName = detectBankName(cleanText, sender);
  const date = extractDateISO(cleanText, referenceDate);

  // Security guard: strictly ignore OTP, PIN, or verification SMS messages
  if (SECURITY_OTP_PATTERN.test(cleanText) && !DEBIT_PATTERN.test(cleanText)) {
    return {
      kind: 'ignored_security',
      amount: 0,
      bankName,
      merchant: 'Security Message',
      category: 'Other',
      paymentMethod: 'Bank',
      date,
      fingerprint: `sec:${date}:${cleanText.length}`,
      reason: 'OTP or security code SMS ignored for privacy.',
    };
  }

  const amount = extractAmount(cleanText);
  if (amount <= 0) {
    return {
      kind: 'unrecognized',
      amount: 0,
      bankName,
      merchant: bankName,
      category: 'Other',
      paymentMethod: 'Bank',
      date,
      fingerprint: `unk:${date}:${cleanText.length}`,
      reason: 'No valid transaction amount found in SMS.',
    };
  }

  let kind: SmsTransactionKind = 'unrecognized';
  if (REFUND_PATTERN.test(cleanText)) {
    kind = 'refund';
  } else if (SALARY_PATTERN.test(cleanText) && CREDIT_PATTERN.test(cleanText)) {
    kind = 'salary_credit';
  } else if (DEBIT_PATTERN.test(cleanText)) {
    kind = 'debit';
  } else if (CREDIT_PATTERN.test(cleanText)) {
    // Money received: UPI/IMPS/NEFT from a person or company, interest, cashback...
    kind = 'credit';
  }

  const accountLast4 = extractAccountLast4(cleanText);
  const referenceId = extractReferenceId(cleanText);
  const paymentMethod = detectPaymentMethod(cleanText);
  const merchant = extractMerchant(cleanText, kind, bankName);
  const category = detectCategory(cleanText, merchant);
  const fingerprint = buildSmsFingerprint({
    kind,
    amount,
    date,
    bankName,
    merchant,
    referenceId,
  });

  return {
    kind,
    amount,
    bankName,
    accountLast4,
    merchant,
    category,
    paymentMethod,
    date,
    referenceId,
    fingerprint,
  };
}

export function isDuplicateSmsTransaction(
  parsed: SmsParseResult,
  existingSms: ParsedSmsTransaction[],
  existingExpenses: Expense[]
): boolean {
  if (parsed.kind === 'ignored_security' || parsed.kind === 'unrecognized') {
    return false;
  }

  // Check against already tracked SMS items (excluding rejected ones only if user explicitly re-scans? No, also check refId/fingerprint)
  const smsMatch = existingSms.some((item) => {
    if (item.status === 'security_ignored') return false;
    if (parsed.referenceId && item.referenceId && parsed.referenceId === item.referenceId) {
      return true;
    }
    return item.fingerprint === parsed.fingerprint;
  });

  if (smsMatch) return true;

  // For debit SMS, also check against existing expenses (same date + exact amount + matching merchant/bank keyword)
  if (parsed.kind === 'debit') {
    const merchantWord = parsed.merchant.toLowerCase().split(/\s+/)[0];
    return existingExpenses.some((exp) => {
      if (exp.date !== parsed.date) return false;
      if (Math.abs(exp.amount - parsed.amount) > 0.01) return false;
      const desc = exp.description.toLowerCase();
      return (
        (merchantWord.length >= 3 && desc.includes(merchantWord)) ||
        (parsed.referenceId ? desc.includes(parsed.referenceId.toLowerCase()) : false)
      );
    });
  }

  return false;
}

export interface SampleBankSms {
  id: string;
  label: string;
  sender: string;
  body: string;
}

export function getSampleBankSmsMessages(referenceDate: Date = new Date()): SampleBankSms[] {
  const day = String(referenceDate.getDate()).padStart(2, '0');
  const monthShort = referenceDate.toLocaleDateString('en-US', { month: 'short' });
  const yr = String(referenceDate.getFullYear()).slice(-2);
  const dateTag = `${day}-${monthShort}-${yr}`;

  return [
    {
      id: 'sample-sbi-debit',
      label: 'SBI Debit ₹500',
      sender: 'JD-SBIUPI',
      body: `Dear UPI user, Rs. 500 debited from your SBI A/c XX4821 on ${dateTag} at Swiggy Food via UPI Ref 434512349876. Avl Bal Rs. 14,220.`,
    },
    {
      id: 'sample-hdfc-card',
      label: 'HDFC Card ₹1,299',
      sender: 'AD-HDFCBK',
      body: `Alert: INR 1,299.00 spent on HDFC Bank Credit Card ending 7742 at Amazon India on ${dateTag}. Ref No HDF9918273.`,
    },
    {
      id: 'sample-icici-refund',
      label: 'ICICI Refund ₹450',
      sender: 'VM-ICICIB',
      body: `Refund of Rs. 450.00 credited to your ICICI Bank A/c XX3190 on ${dateTag} for Myntra order reversal. UTR ICIC88271625.`,
    },
    {
      id: 'sample-axis-salary',
      label: 'Axis Salary ₹25,000',
      sender: 'VM-AXISBK',
      body: `Your Axis Bank A/c XX9012 is credited with INR 25,000.00 towards Monthly Salary on ${dateTag}. Ref SAL20261201.`,
    },
    {
      id: 'sample-otp-skip',
      label: 'OTP SMS (Security Skip)',
      sender: 'AD-SBIINB',
      body: `849201 is your OTP for SBI netbanking login. Do not share this OTP or UPI PIN with anyone.`,
    },
  ];
}
