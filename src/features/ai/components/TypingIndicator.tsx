import { useEffect, useState } from 'react';
import { FlameCharacter } from '@/components/FlameCharacter';

const STAGES = [
  { afterMs: 0, label: 'Thinking...' },
  { afterMs: 2200, label: 'Powering up your answer...' },
  { afterMs: 5800, label: 'Almost there...' },
];

export function TypingIndicator({ providerName }: { providerName?: string }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - start), 400);
    return () => clearInterval(timer);
  }, []);

  const stage = [...STAGES].reverse().find((s) => elapsed >= s.afterMs) ?? STAGES[0];
  const isPoweredUp = elapsed >= 2200;

  return (
    <div
      className="flex flex-col items-start w-full max-w-3xl"
      aria-live="polite"
      aria-label={`${stage.label}${providerName ? ` — ${providerName}` : ''}`}
    >
      <div className="mb-1.5 flex items-center gap-2 px-0.5">
        <FlameCharacter
          mood={isPoweredUp ? 'powerup' : 'think'}
          alt={isPoweredUp ? 'ALLROUNDER AI powering up response' : 'ALLROUNDER AI thinking'}
          className="h-14 w-14 shrink-0"
        />
        <span className="text-[11px] font-semibold tracking-tight text-navy-600 dark:text-[#b7bfd3]">
          ALLROUNDER AI
        </span>
      </div>

      <div
        className={`glass-card-premium rounded-2xl px-4 py-3 flex items-center gap-2.5 transition-colors duration-300 ${
          isPoweredUp ? 'border-orange-400/35 shadow-[0_6px_22px_rgba(251,146,60,0.14)]' : ''
        }`}
      >
        <span className="text-sm text-navy-500 dark:text-ink-400 transition-opacity">{stage.label}</span>
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`h-1.5 w-1.5 rounded-full animate-bounce ${
                isPoweredUp ? 'bg-orange-400' : 'bg-[#168cff]'
              }`}
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
