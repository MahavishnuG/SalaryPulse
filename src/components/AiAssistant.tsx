import React, { useState } from 'react';
import { ExternalLink, Eye, EyeOff, KeyRound, Loader2, Send, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import type { AiSettings, AppState } from '../types/finance';
import { AI_KEY_URL, AI_QUICK_QUESTIONS, askGemini, buildAiPrompt, buildAiSummary } from '../utils/aiAssist';

const OFF: AiSettings = { enabled: false, apiKey: '' };

/** Privacy line shown wherever AI can be turned on. */
const PrivacyNote: React.FC = () => (
  <p className="flex gap-1.5 text-[11px] leading-snug text-slate-500 dark:text-teal-400">
    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px text-emerald-600" />
    Only month totals (income, spending by category, savings) go to Google Gemini when you ask. Your name, DOB,
    mobile, email, photo, notes and SMS text never leave the phone.
  </p>
);

/** API key input with show/hide and a link to get a free key. */
export const AiKeyForm: React.FC<{ initialKey?: string; onSave: (key: string) => void; idPrefix: string }> = ({
  initialKey = '',
  onSave,
  idPrefix,
}) => {
  const [key, setKey] = useState(initialKey);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const save = () => {
    const k = key.trim();
    if (k.length < 20 || /\s/.test(k)) {
      setError('That does not look like a Gemini API key. Copy it again from Google AI Studio.');
      return;
    }
    setError('');
    onSave(k);
  };
  return (
    <div className="space-y-2">
      <label htmlFor={`${idPrefix}-key`} className="block text-xs font-medium text-slate-600 dark:text-teal-200">
        Your Gemini API key
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id={`${idPrefix}-key`}
            type={show ? 'text' : 'password'}
            value={key}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste your key"
            className="w-full h-11 rounded-xl sp-field pl-9 pr-10 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide key' : 'Show key'}
            className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-slate-400"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <button
          type="button"
          onClick={save}
          className="sp-pressable h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
        >
          Save key
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
      <a
        href={AI_KEY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
      >
        Get a free key from Google AI Studio <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  );
};

/** Render the AI's answer: "- " lines become bullets, **bold** becomes bold. No HTML is injected. */
const AnswerText: React.FC<{ text: string }> = ({ text }) => {
  const inline = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>
    );
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-800 dark:text-teal-50" data-testid="ai-answer">
      {lines.map((l, i) => {
        const bullet = l.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
        const clean = l.replace(/^#+\s*/, '');
        return bullet ? (
          <div key={i} className="flex gap-2">
            <span className="mt-[9px] w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <p>{inline(bullet[1])}</p>
          </div>
        ) : (
          <p key={i}>{inline(clean)}</p>
        );
      })}
    </div>
  );
};

/** Reports tab: AI analysis for the selected month, with an on/off switch. */
export const AiAnalysisCard: React.FC<{
  state: AppState;
  monthKey: string;
  monthName: string;
  onUpdateAi: (ai: AiSettings) => void;
}> = ({ state, monthKey, monthName, onUpdateAi }) => {
  const ai = state.settings.ai ?? OFF;
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<{ q: string; text: string; month: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const ready = ai.enabled && Boolean(ai.apiKey);

  const ask = async (q: string) => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const text = await askGemini(ai.apiKey, buildAiPrompt(buildAiSummary(state, monthKey), q));
      setAnswer({ q, text, month: monthKey });
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-label="AI analysis" data-testid="ai-card" className="sp-card p-5 space-y-4">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-emerald-500 text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">AI analysis</h3>
          <p className="text-xs text-slate-500 dark:text-teal-400">
            {ai.enabled ? `Ask about ${monthName} · needs internet` : 'Off · the app works fully offline'}
          </p>
        </div>
        <input
          type="checkbox"
          role="switch"
          aria-label="AI analysis"
          checked={ai.enabled}
          onChange={() => onUpdateAi({ ...ai, enabled: !ai.enabled })}
          className="sp-switch shrink-0"
        />
      </div>

      {ai.enabled && !ai.apiKey && (
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-teal-200">
            AI uses Google Gemini with your own free key. Open the link below, sign in with Google, tap{' '}
            <strong>Create API key</strong>, copy it and paste it here.
          </p>
          <AiKeyForm idPrefix="ai-card" onSave={(apiKey) => onUpdateAi({ enabled: true, apiKey })} />
          <PrivacyNote />
        </div>
      )}

      {ready && (
        <>
          <div className="flex flex-wrap gap-2">
            {AI_QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => ask(q)}
                className="sp-pressable min-h-[36px] px-3.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) ask(question);
            }}
            className="flex gap-2"
          >
            <label htmlFor="ai-question" className="sr-only">
              Ask a question
            </label>
            <input
              id="ai-question"
              value={question}
              maxLength={300}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask anything about ${monthName}…`}
              className="flex-1 min-w-0 h-11 rounded-xl sp-field px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
            />
            <button
              type="submit"
              aria-label="Ask AI"
              disabled={loading || !question.trim()}
              className="sp-pressable w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {loading && (
            <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-teal-400" aria-live="polite">
              <Loader2 className="w-4 h-4 animate-spin" /> Thinking about your {monthName} numbers…
            </p>
          )}
          {error && !loading && (
            <p role="alert" className="flex gap-2 text-sm font-medium text-rose-600 dark:text-rose-400">
              {/internet/i.test(error) && <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />}
              {error}
            </p>
          )}
          {answer && !loading && answer.month === monthKey && (
            <div className="rounded-2xl bg-slate-50 dark:bg-white/5 p-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-300">{answer.q}</p>
              <AnswerText text={answer.text} />
              <p className="pt-1 text-[10px] text-slate-400">AI can make mistakes — check important numbers.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
};

/** Settings: AI switch + key management. */
export const AiSettingsCard: React.FC<{ ai?: AiSettings; onUpdateAi: (ai: AiSettings) => void }> = ({ ai = OFF, onUpdateAi }) => {
  const [editing, setEditing] = useState(false);
  return (
    <section aria-label="AI assistant" className="sp-card p-5 space-y-4">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-emerald-500 text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">AI assistant</h2>
          <p className="text-xs text-slate-500 dark:text-teal-400">
            {ai.enabled ? (ai.apiKey ? 'On · ask questions in Reports' : 'On · add your key below') : 'Off · turn on when you want AI analysis'}
          </p>
        </div>
        <input
          type="checkbox"
          role="switch"
          aria-label="Use AI assistant"
          checked={ai.enabled}
          onChange={() => onUpdateAi({ ...ai, enabled: !ai.enabled })}
          className="sp-switch shrink-0"
        />
      </div>
      {ai.enabled && (!ai.apiKey || editing) && (
        <AiKeyForm
          idPrefix="settings-ai"
          initialKey={ai.apiKey}
          onSave={(apiKey) => {
            onUpdateAi({ ...ai, apiKey });
            setEditing(false);
          }}
        />
      )}
      {ai.apiKey && !editing && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-mono text-slate-600 dark:text-teal-200">Key saved ••••{ai.apiKey.slice(-4)}</span>
          <span className="flex gap-3 text-xs font-semibold">
            <button type="button" onClick={() => setEditing(true)} className="text-emerald-700 dark:text-emerald-400">
              Change
            </button>
            <button type="button" onClick={() => onUpdateAi({ enabled: false, apiKey: '' })} className="text-rose-600 dark:text-rose-400">
              Remove key
            </button>
          </span>
        </div>
      )}
      <PrivacyNote />
    </section>
  );
};
