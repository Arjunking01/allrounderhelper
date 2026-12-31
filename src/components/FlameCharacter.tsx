import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import flameOriginal from '@/assets/ai-character/allrounder-ai-avatar.png';
import flameCelebrateStatic from '@/assets/ai-character/flame-celebrate.png';
import flameCelebrateAnim from '@/assets/ai-character/flame-celebrate.webp';
import flameCodingStatic from '@/assets/ai-character/flame-coding.png';
import flameCodingAnim from '@/assets/ai-character/flame-coding.webp';
import flameCoolStatic from '@/assets/ai-character/flame-cool.png';
import flameCoolAnim from '@/assets/ai-character/flame-cool.webp';
import flameFocusStatic from '@/assets/ai-character/flame-focus.png';
import flameFocusAnim from '@/assets/ai-character/flame-focus.webp';
import flameIdeaStatic from '@/assets/ai-character/flame-idea.png';
import flameIdeaAnim from '@/assets/ai-character/flame-idea.webp';
import flameIdleAnim from '@/assets/ai-character/flame-idle.webp';
import flameNudgeAnim from '@/assets/ai-character/flame-nudge.webp';
import flamePowerupStatic from '@/assets/ai-character/flame-powerup.png';
import flamePowerupAnim from '@/assets/ai-character/flame-powerup.webp';
import flameSearchStatic from '@/assets/ai-character/flame-search.png';
import flameSearchAnim from '@/assets/ai-character/flame-search.webp';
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
  | 'focus'
  | 'powerup'
  | 'search'
  | 'coding'
  | 'idea'
  | 'cool';

const ANIMATED_MOOD_ASSETS: Record<FlameMood, string> = {
  idle: flameIdleAnim,
  study: flameStudyAnim,
  celebrate: flameCelebrateAnim,
  nudge: flameNudgeAnim,
  think: flameThinkAnim,
  'streak-risk': flameStreakRiskAnim,
  focus: flameFocusAnim,
  powerup: flamePowerupAnim,
  search: flameSearchAnim,
  coding: flameCodingAnim,
  idea: flameIdeaAnim,
  cool: flameCoolAnim,
};

const STATIC_MOOD_ASSETS: Record<FlameMood, string> = {
  idle: flameOriginal,
  study: flameStudyStatic,
  celebrate: flameCelebrateStatic,
  nudge: flameOriginal,
  think: flameThinkStatic,
  'streak-risk': flameStreakRiskStatic,
  focus: flameFocusStatic,
  powerup: flamePowerupStatic,
  search: flameSearchStatic,
  coding: flameCodingStatic,
  idea: flameIdeaStatic,
  cool: flameCoolStatic,
};

/** Moods backed by single-frame transparent sprites receive gentle GPU-composited floating choreography. */
const FLOATING_SPRITE_MOODS = new Set<FlameMood>(['powerup', 'search', 'coding', 'idea', 'cool']);

const MOOD_SHADOWS: Record<FlameMood, string> = {
  idle: 'drop-shadow-[0_10px_22px_rgba(255,138,0,0.40)]',
  study: 'drop-shadow-[0_10px_24px_rgba(22,140,255,0.44)]',
  celebrate: 'drop-shadow-[0_12px_28px_rgba(255,152,0,0.56)]',
  nudge: 'drop-shadow-[0_10px_22px_rgba(255,120,24,0.46)]',
  think: 'drop-shadow-[0_10px_24px_rgba(255,204,40,0.46)]',
  'streak-risk': 'drop-shadow-[0_10px_24px_rgba(255,100,48,0.52)]',
  focus: 'drop-shadow-[0_10px_24px_rgba(22,140,255,0.50)]',
  powerup: 'drop-shadow-[0_12px_30px_rgba(251,146,60,0.68)]',
  search: 'drop-shadow-[0_10px_22px_rgba(56,189,248,0.42)]',
  coding: 'drop-shadow-[0_10px_24px_rgba(99,102,241,0.44)]',
  idea: 'drop-shadow-[0_10px_26px_rgba(250,204,21,0.54)]',
  cool: 'drop-shadow-[0_10px_26px_rgba(16,185,129,0.46)]',
};

const SPARK_OFFSETS = [
  { x: -24, y: -26, color: '#FBBF24', size: 8, delay: 0 },
  { x: 24, y: -24, color: '#FB923C', size: 7, delay: 0.03 },
  { x: -28, y: 4, color: '#38BDF8', size: 6, delay: 0.05 },
  { x: 28, y: 6, color: '#F97316', size: 7, delay: 0.02 },
  { x: -10, y: -32, color: '#FDE047', size: 5, delay: 0.06 },
  { x: 12, y: -30, color: '#FDBA74', size: 6, delay: 0.04 },
];

interface FlameCharacterProps {
  mood?: FlameMood;
  className?: string;
  alt?: string;
  interactive?: boolean;
  showGroundShadow?: boolean;
  onClick?: () => void;
}

/**
 * Situational ALLROUNDER Flame companion across 12 character-locked moods with
 * dual-layer optical shadow grounding, GPU-composited breathing & power-up
 * aura choreography, interactive 6-ember spring hop, and automatic 2-tier
 * static PNG fallback.
 */
export function FlameCharacter({
  mood = 'idle',
  className = 'h-24 w-24',
  alt = 'ALLROUNDER Flame companion',
  interactive = false,
  showGroundShadow = true,
  onClick,
}: FlameCharacterProps) {
  const reduceMotion = useReducedMotion();
  const [fallbackLevel, setFallbackLevel] = useState<0 | 1 | 2>(0);
  const [sparkBurstId, setSparkBurstId] = useState<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);

  // Reset fallback tier whenever the requested mood changes
  useEffect(() => {
    setFallbackLevel(0);
  }, [mood]);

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

  const isPowerup = mood === 'powerup';
  const shouldFloat = !reduceMotion && FLOATING_SPRITE_MOODS.has(mood);

  function handleTap() {
    if (interactive && !reduceMotion) {
      setSparkBurstId(Date.now());
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
      burstTimerRef.current = window.setTimeout(() => setSparkBurstId(null), 680);
    }
    onClick?.();
  }

  const imgAnimate =
    sparkBurstId && !reduceMotion
      ? { y: [0, -8, 0], scale: [1, 1.1, 1] }
      : isPowerup && !reduceMotion
        ? { y: [0, -5, 0], scale: [1, 1.035, 1] }
        : shouldFloat
          ? { y: [0, -3.5, 0] }
          : undefined;

  const imgTransition =
    sparkBurstId && !reduceMotion
      ? { duration: 0.44, ease: [0.22, 1, 0.36, 1] as const }
      : isPowerup && !reduceMotion
        ? { duration: 1.8, ease: 'easeInOut' as const, repeat: Infinity }
        : shouldFloat
          ? { duration: 3.1, ease: 'easeInOut' as const, repeat: Infinity }
          : { duration: 0.28, ease: 'easeOut' as const };

  return (
    <span className={clsx('relative inline-flex items-center justify-center shrink-0', className)}>
      {isPowerup && !reduceMotion && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.88, 1.12, 0.88], opacity: [0.32, 0.65, 0.32] }}
          transition={{ duration: 1.6, ease: 'easeInOut', repeat: Infinity }}
          className="pointer-events-none absolute inset-1 rounded-full bg-gradient-to-tr from-orange-500/35 via-amber-400/30 to-yellow-300/20 blur-md"
        />
      )}

      {showGroundShadow && (
        <motion.span
          aria-hidden="true"
          animate={
            sparkBurstId && !reduceMotion
              ? { scaleX: [1, 0.72, 1], opacity: [0.38, 0.18, 0.38] }
              : shouldFloat
                ? { scaleX: [1, 0.86, 1], opacity: [0.36, 0.22, 0.36] }
                : undefined
          }
          transition={
            sparkBurstId && !reduceMotion
              ? { duration: 0.44, ease: 'easeOut' }
              : shouldFloat
                ? { duration: isPowerup ? 1.8 : 3.1, ease: 'easeInOut', repeat: Infinity }
                : undefined
          }
          className="pointer-events-none absolute -bottom-0.5 h-[10%] w-[58%] rounded-full bg-navy-950/35 dark:bg-black/55 blur-[4px]"
        />
      )}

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
        animate={imgAnimate}
        transition={imgTransition}
        whileHover={interactive && !reduceMotion ? { scale: 1.07, rotate: 2 } : undefined}
        whileTap={interactive && !reduceMotion ? { scale: 0.91, rotate: -4 } : undefined}
        className={clsx(
          'relative z-10 h-full w-full object-contain select-none',
          sparkBurstId ? MOOD_SHADOWS.powerup : MOOD_SHADOWS[mood],
          interactive && 'cursor-pointer'
        )}
      />

      <AnimatePresence>
        {sparkBurstId && !reduceMotion && (
          <span
            key={sparkBurstId}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-visible"
          >
            {SPARK_OFFSETS.map((s, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: 0.95, scale: 0.45, x: 0, y: 0 }}
                animate={{ opacity: 0, scale: 1.15, x: s.x, y: s.y }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.56, delay: s.delay, ease: [0.16, 1, 0.3, 1] }}
                className="absolute rounded-full"
                style={{
                  width: s.size,
                  height: s.size,
                  backgroundColor: s.color,
                  boxShadow: `0 0 10px ${s.color}`,
                }}
              />
            ))}
          </span>
        )}
      </AnimatePresence>
    </span>
  );
}
