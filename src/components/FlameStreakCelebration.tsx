import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, Flame, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import flameCelebrateStatic from '@/assets/ai-character/flame-celebrate.png';
import flameCelebrateAnim from '@/assets/ai-character/flame-celebrate.webp';
import { getDailyQuote, getStreakFlameTier } from '@/data/flameCompanionData';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface StreakCelebrationData {
  habitName: string;
  streak: number;
  isNewBest: boolean;
}

interface Props {
  data: StreakCelebrationData | null;
  onClose: () => void;
}

/**
 * Interactive Flame Level-Up celebration shown when a student checks off today's habit.
 * Uses the cheering Flame animation (`flame-celebrate.webp`) with rising ember sparks
 * as the streak tier climbs (Spark -> Blaze -> Inferno -> Supernova).
 */
export function FlameStreakCelebration({ data, onClose }: Props) {
  const reduceMotion = useReducedMotion();
  const { speak, stop, status, supported: voiceSupported } = useMascotVoice();
  const [unmuted, setUnmuted] = useState(false);

  const tier = data ? getStreakFlameTier(data.streak) : null;
  const quote = getDailyQuote();

  function handleVoiceToggle() {
    if (!data || !tier) return;
    if (status === 'speaking' || unmuted) {
      stop();
      setUnmuted(false);
      return;
    }
    setUnmuted(true);
    const spoken = `${tier.headline} ${data.streak} day streak on ${data.habitName}.${data.isNewBest ? ' That is a new personal best!' : ''} ${quote}`;
    speak(spoken, { assumeEnabled: true });
  }

  function handleClose() {
    stop();
    setUnmuted(false);
    onClose();
  }

  return (
    <AnimatePresence>
      {data && tier && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Habit streak celebration"
          className="fixed inset-0 z-[190] flex items-center justify-center bg-navy-950/75 px-5 py-8 backdrop-blur-xl"
          onClick={handleClose}
        >
          <motion.div
            initial={reduceMotion ? undefined : { opacity: 0, scale: 0.9, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-[28px] border border-orange-400/30 bg-white/95 p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.5)] dark:bg-[#111728]/95"
          >
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close celebration"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-navy-100/80 text-navy-500 hover:text-navy-900 dark:bg-white/10 dark:text-white/70 dark:hover:text-white"
            >
              <X size={15} />
            </button>

            <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
              <span className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r ${tier.ringClass} px-3 py-1 text-[11px] font-bold text-white shadow-sm`}>
                <Flame size={12} />
                {tier.label}
              </span>
              {data.isNewBest && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-600 dark:text-amber-300">
                  <Trophy size={12} />
                  New Best!
                </span>
              )}
            </div>

            {/* Animated cheering Flame character + rising ember sparks */}
            <div className="relative mx-auto my-3 flex h-48 w-48 items-center justify-center">
              <motion.div
                aria-hidden="true"
                animate={
                  reduceMotion
                    ? undefined
                    : { scale: [0.95, 1.18, 0.95], opacity: [0.55, 0.9, 0.55] }
                }
                transition={reduceMotion ? undefined : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute h-36 w-36 rounded-full blur-2xl"
                style={{ background: tier.glowColor }}
              />
              {!reduceMotion &&
                Array.from({ length: tier.emberCount }).map((_, idx) => {
                  const angle = (idx / tier.emberCount) * Math.PI * 2;
                  const x = Math.cos(angle) * 52;
                  return (
                    <motion.span
                      key={idx}
                      aria-hidden="true"
                      initial={{ opacity: 0, y: 12, x: x * 0.4, scale: 0.6 }}
                      animate={{ opacity: [0, 1, 0], y: [-6, -54], x: [x * 0.5, x], scale: [0.7, 1.2, 0.4] }}
                      transition={{
                        duration: 1.4 + (idx % 3) * 0.35,
                        repeat: Infinity,
                        delay: idx * 0.14,
                        ease: 'easeOut',
                      }}
                      className="pointer-events-none absolute h-2 w-2 rounded-full bg-gradient-to-t from-orange-500 to-yellow-300 shadow-[0_0_8px_rgba(255,165,0,0.8)]"
                    />
                  );
                })}
              <motion.img
                src={reduceMotion ? flameCelebrateStatic : flameCelebrateAnim}
                onError={(e) => { e.currentTarget.src = flameCelebrateStatic; }}
                alt="Cheering Flame mascot"
                initial={reduceMotion ? undefined : { scale: 0.78 }}
                animate={{ scale: reduceMotion ? 1 : tier.scale }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="relative z-10 h-44 w-44 object-contain drop-shadow-[0_12px_28px_rgba(255,132,0,0.55)]"
              />
            </div>

            <h2 className="text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
              {data.streak}-Day Streak!
            </h2>
            <p className="mt-1 text-sm font-medium text-navy-600 dark:text-[#b7bfd3]">
              {tier.headline} Keep <span className="text-orange-500 dark:text-orange-400">{data.habitName}</span> burning.
            </p>

            {/* Cloud quote box */}
            <div className="mt-4 rounded-2xl border border-navy-100 bg-navy-50/90 px-4 py-3 text-xs italic leading-relaxed text-navy-600 dark:border-white/10 dark:bg-white/6 dark:text-[#b7bfd3]">
              “{quote}”
              {voiceSupported && (
                <div className="mt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={handleVoiceToggle}
                    className="inline-flex items-center gap-1.5 rounded-full border border-navy-200/80 bg-white px-3 py-1 text-[11px] font-semibold not-italic text-navy-700 hover:border-[#168cff] hover:text-[#168cff] dark:border-white/15 dark:bg-white/10 dark:text-white/90"
                  >
                    {status === 'speaking' ? (
                      <>
                        <Volume2 size={12} className="text-[#168cff] animate-pulse" />
                        Mute Flame
                      </>
                    ) : (
                      <>
                        <VolumeX size={12} />
                        Hear Flame Celebrate
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <Link
                to="/productivity/focus-mode"
                onClick={handleClose}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(8,120,237,0.35)] hover:brightness-110 transition-all"
              >
                Pair with a 25-Min Focus Sprint
                <ArrowRight size={13} />
              </Link>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-navy-200/80 px-4 py-2 text-xs font-medium text-navy-600 hover:bg-navy-50 dark:border-white/12 dark:text-[#b7bfd3] dark:hover:bg-white/8"
              >
                Keep Tracking
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
