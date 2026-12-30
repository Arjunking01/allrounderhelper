import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * Crisp character-scramble decode effect for technical eyebrow labels.
 * Skips immediately when prefers-reduced-motion is active.
 */
export function TextScramble({ text, durationMs = 340 }: { text: string; durationMs?: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(text);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const pct = Math.min(1, (now - start) / durationMs);
      const revealed = Math.floor(pct * text.length);
      let next = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (i < revealed || ch === ' ') {
          next += ch;
        } else {
          next += GLYPHS[(i * 7 + Math.floor(now / 28)) % GLYPHS.length];
        }
      }
      setDisplay(next);
      if (pct < 1) raf = requestAnimationFrame(tick);
      else setDisplay(text);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, durationMs, reduceMotion]);

  return <>{display}</>;
}
