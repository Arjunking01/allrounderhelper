import { useEffect, useState } from 'react';
import { AiFlameAvatar } from './AiFlameAvatar';
import aiAvatar from '@/assets/ai-character/allrounder-ai-avatar.png';

const STAGES = [
  { afterMs: 0, label: 'Thinking...' },
  { afterMs: 2500, label: 'Still working on it...' },
  { afterMs: 6000, label: 'Almost there...' },
];

export function TypingIndicator({ providerName }: { providerName?: string }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - start), 400);
    return () => clearInterval(timer);
  }, []);

  const stage = [...STAGES].reverse().find((s) => elapsed >= s.afterMs) ?? STAGES[0];

  return (
    <div
      className="flex flex-col items-start w-full max-w-3xl"
      aria-live="polite"
      aria-label={`${stage.label}${providerName ? ` — ${providerName}` : ''}`}
    >
      <div className="mb-1.5 flex items-center gap-2 px-0.5">
        <AiFlameAvatar active idleSrc={aiAvatar} size={26} className="shrink-0" />
        <span className="text-[11px] font-semibold tracking-tight text-navy-600 dark:text-[#b7bfd3]">
          ALLROUNDER AI
        </span>
      </div>

      <div className="glass-card-premium rounded-2xl px-4 py-3 flex items-center gap-2.5">
        <span className="text-sm text-navy-500 dark:text-ink-400 transition-opacity">{stage.label}</span>
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-[#168cff] animate-bounce"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
