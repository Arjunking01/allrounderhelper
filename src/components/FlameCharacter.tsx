import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import flameOriginal from '@/assets/ai-character/allrounder-ai-avatar.png';
import flameCelebrateStatic from '@/assets/ai-character/flame-celebrate.png';
import flameCelebrateAnim from '@/assets/ai-character/flame-celebrate.webp';
import flameFocusStatic from '@/assets/ai-character/flame-focus.png';
import flameFocusAnim from '@/assets/ai-character/flame-focus.webp';
import flameIdleAnim from '@/assets/ai-character/flame-idle.webp';
import flameNudgeAnim from '@/assets/ai-character/flame-nudge.webp';
import flameStreakRiskStatic from '@/assets/ai-character/flame-streak-risk.png';
import flameStreakRiskAnim from '@/assets/ai-character/flame-streak-risk.webp';
import flameStudyStatic from '@/assets/ai-character/flame-study.png';
import flameStudyAnim from '@/assets/ai-character/flame-study.webp';
import flameThinkStatic from '@/assets/ai-character/flame-think.png';
import flameThinkAnim from '@/assets/ai-character/flame-think.webp';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clsx } from '@/lib/utils/clsx';

export type FlameMood =
  | 'idle'
  | 'study'
  | 'celebrate'
  | 'nudge'
  | 'think'
  | 'streak-risk'
  | 'focus';

const ANIMATED_MOOD_ASSETS: Record<FlameMood, string> = {
  idle: flameIdleAnim,
  study: flameStudyAnim,
  celebrate: flameCelebrateAnim,
  nudge: flameNudgeAnim,
  think: flameThinkAnim,
  'streak-risk': flameStreakRiskAnim,
  focus: flameFocusAnim,
};

const STATIC_MOOD_ASSETS: Record<FlameMood, string> = {
  idle: flameOriginal,
  study: flameStudyStatic,
  celebrate: flameCelebrateStatic,
  nudge: flameOriginal,
  think: flameThinkStatic,
  'streak-risk': flameStreakRiskStatic,
  focus: flameFocusStatic,
};

const MOOD_SHADOWS: Record<FlameMood, string> = {
  idle: 'drop-shadow-[0_10px_24px_rgba(255,138,0,0.42)]',
  study: 'drop-shadow-[0_10px_26px_rgba(22,140,255,0.45)]',
  celebrate: 'drop-shadow-[0_12px_30px_rgba(255,152,0,0.58)]',
  nudge: 'drop-shadow-[0_10px_24px_rgba(255,120,24,0.48)]',
  think: 'drop-shadow-[0_10px_26px_rgba(255,204,40,0.48)]',
  'streak-risk': 'drop-shadow-[0_10px_24px_rgba(255,100,48,0.52)]',
  focus: 'drop-shadow-[0_10px_26px_rgba(22,140,255,0.52)]',
};

const SPARK_OFFSETS = [
  { x: -22, y: -24, color: '#FBBF24' },
  { x: 22, y: -22, color: '#FB923C' },
  { x: -26, y: 6, color: '#38BDF8' },
  { x: 26, y: 8, color: '#F97316' },
];

interface FlameCharacterProps {
  mood?: FlameMood;
  className?: string;
  alt?: string;
  interactive?: boolean;
  onClick?: () => void;
}

/**
 * Situational animated ALLROUNDER Flame companion across all 7 character-locked
 * moods (idle, study, celebrate, nudge, think, streak-risk, focus) with smooth
 * transparent animated WebP loops, interactive tap spark-burst power-up, and
 * automatic 2-tier static PNG fallback.
 */
export function FlameCharacter({
  mood = 'idle',
  className = 'h-24 w-24',
  alt = 'ALLROUNDER Flame companion',
  interactive = false,
  onClick,
}: FlameCharacterProps) {
  const reduceMotion = useReducedMotion();
  const [fallbackLevel, setFallbackLevel] = useState<0 | 1 | 2>(0);
  const [sparkBurstId, setSparkBurstId] = useState<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  const primarySrc = reduceMotion ? STATIC_MOOD_ASSETS[mood] : ANIMATED_MOOD_ASSETS[mood];
  const src =
    fallbackLevel === 0
      ? primarySrc
      : fallbackLevel === 1
        ? STATIC_MOOD_ASSETS[mood]
        : flameOriginal;

  function handleTap() {
    if (interactive && !reduceMotion) {
      setSparkBurstId(Date.now());
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
      burstTimerRef.current = window.setTimeout(() => setSparkBurstId(null), 650);
    }
    onClick?.();
  }

  return (
    <span className={clsx('relative inline-flex items-center justify-center shrink-0', className)}>
      <motion.img
        key={`${mood}-${fallbackLevel}`}
        src={src}
        alt={alt}
        loading="eager"
        decoding="async"
        onClick={interactive || onClick ? handleTap : undefined}
        onError={() => {
          setFallbackLevel((lvl) => (lvl < 2 ? ((lvl + 1) as 1 | 2) : 2));
        }}
        animate={
          sparkBurstId && !reduceMotion
            ? { y: [0, -7, 0], scale: [1, 1.09, 1] }
            : undefined
        }
        transition={{ duration: 0.42, ease: 'easeOut' }}
        whileHover={interactive && !reduceMotion ? { scale: 1.08, rotate: 2 } : undefined}
        whileTap={interactive && !reduceMotion ? { scale: 0.9, rotate: -5 } : undefined}
        className={clsx(
          'h-full w-full object-contain select-none',
          sparkBurstId ? MOOD_SHADOWS.celebrate : MOOD_SHADOWS[mood],
          interactive && 'cursor-pointer'
        )}
      />
      <AnimatePresence>
        {sparkBurstId && !reduceMotion && (
          <span
            key={sparkBurstId}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
          >
            {SPARK_OFFSETS.map((s, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: 0.95, scale: 0.5, x: 0, y: 0 }}
                animate={{ opacity: 0, scale: 1.2, x: s.x, y: s.y }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="absolute h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color, boxShadow: `0 0 8px ${s.color}` }}
              />
            ))}
          </span>
        )}
      </AnimatePresence>
    </span>
  );
}
