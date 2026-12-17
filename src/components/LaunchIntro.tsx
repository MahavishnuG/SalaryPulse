import React, { useEffect, useState } from 'react';

interface LaunchIntroProps {
  isDark: boolean;
  /** How long the logo stays before fading out (ms) */
  duration?: number;
  onDone: () => void;
}

/**
 * Opening screen shown each time the app starts: the MoneyNest logo with
 * "Plan · Save · Grow". Android 12+ only shows the bare icon in its own splash,
 * so this screen follows it to show the full brand. Tap to skip.
 */
export const LaunchIntro: React.FC<LaunchIntroProps> = ({ isDark, duration = 1300, onDone }) => {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setLeaving(true), duration);
    const t2 = window.setTimeout(onDone, duration + 320);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [duration, onDone]);

  return (
    <div
      role="presentation"
      data-testid="launch-intro"
      onClick={() => {
        setLeaving(true);
        window.setTimeout(onDone, 200);
      }}
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center transition-opacity duration-300 ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ background: isDark ? '#0b0b0d' : '#f2f3f5' }}
    >
      <img
        src="/logo-full.png"
        alt="MoneyNest — Plan · Save · Grow"
        className="w-56 h-56 sm:w-64 sm:h-64 rounded-[3rem] shadow-[0_24px_60px_-18px_rgba(2,65,38,0.55)] mn-intro-logo"
      />
      <p className="mt-8 text-[11px] font-medium tracking-[0.2em] uppercase text-slate-400 dark:text-teal-500">
        Your money · on your phone
      </p>
    </div>
  );
};
