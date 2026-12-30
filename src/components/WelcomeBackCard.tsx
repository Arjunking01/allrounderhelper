import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { X, ArrowRight, Volume2, VolumeX, Sparkles } from 'lucide-react';
import aiAvatar from '@/assets/ai-character/allrounder-ai-avatar.png';
import { useWelcomeBack } from '@/hooks/useWelcomeBack';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { getDailyQuote } from '@/data/flameCompanionData';

/**
 * Full-screen frosted-glass daily / return check-in overlay featuring the Flame character
 * and a cloud-style speech bubble. Always starts MUTED so students studying in quiet rooms
 * or libraries are never interrupted — one tap on the audio pill unmutes Flame's natural
 * male voice to read the message and daily quote aloud.
 */
export function WelcomeBackCard() {
  const { show, message, actionLabel, actionHref, reduceMotion, dismiss } = useWelcomeBack();
  const { speak, stop, status, supported: voiceSupported } = useMascotVoice();
  const [unmutedHere, setUnmutedHere] = useState(false);
  const dailyQuote = getDailyQuote();

  function handleVoiceToggle() {
    if (status === 'speaking' || unmutedHere) {
      stop();
      setUnmutedHere(false);
      return;
    }
    setUnmutedHere(true);
    speak(`${message} ${dailyQuote}`, { assumeEnabled: true });
  }

  function handleDismiss() {
    stop();
    setUnmutedHere(false);
    dismiss();
  }

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-label="Daily Flame Check-in"
          className="fixed inset-0 z-[180] flex flex-col items-center justify-center bg-navy-950/75 px-5 py-8 backdrop-blur-xl"
        >
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close welcome screen"
            className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
            style={{ top: 'max(1.25rem, env(safe-area-inset-top, 0px))' }}
          >
            <X size={18} />
          </button>

          <motion.div
            initial={reduceMotion ? undefined : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex w-full max-w-md flex-col items-center text-center"
          >
            {/* Cloud-style speech bubble */}
            <div className="relative mb-6 w-full rounded-[30px] border border-white/20 bg-white/95 px-6 py-5 text-navy-900 shadow-[0_24px_60px_rgba(0,0,0,0.45)] dark:bg-[#111728]/95 dark:text-white">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/12 px-2.5 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  <Sparkles size={12} />
                  Flame Check-In
                </span>
                {voiceSupported && (
                  <button
                    type="button"
                    onClick={handleVoiceToggle}
                    aria-label={status === 'speaking' ? 'Mute Flame voice' : 'Unmute and listen to Flame'}
                    className="inline-flex items-center gap-1.5 rounded-full border border-navy-200/80 bg-navy-50 px-3 py-1 text-[11px] font-semibold text-navy-700 transition-colors hover:border-[#168cff] hover:text-[#168cff] dark:border-white/15 dark:bg-white/8 dark:text-white/90"
                  >
                    {status === 'speaking' ? (
                      <>
                        <Volume2 size={13} className="text-[#168cff] animate-pulse" />
                        Mute
                      </>
                    ) : (
                      <>
                        <VolumeX size={13} />
                        Unmute Voice
                      </>
                    )}
                  </button>
                )}
              </div>

              <p role="status" className="text-base font-semibold leading-snug sm:text-lg">
                {message}
              </p>

              <p className="mt-3 rounded-2xl bg-navy-50/90 px-3.5 py-2.5 text-xs italic leading-relaxed text-navy-600 dark:bg-white/6 dark:text-[#b7bfd3]">
                “{dailyQuote}”
              </p>

              {/* Soft cloud bubble tail */}
              <div
                aria-hidden="true"
                className="absolute -bottom-3 left-1/2 h-6 w-6 -translate-x-1/2 rotate-45 rounded-br-md border-r border-b border-white/20 bg-white/95 dark:bg-[#111728]/95"
              />
            </div>

            {/* Expressive animated Flame character */}
            <div className="relative my-2 flex items-center justify-center">
              <motion.div
                aria-hidden="true"
                animate={reduceMotion ? undefined : { scale: [1, 1.12, 1], opacity: [0.55, 0.85, 0.55] }}
                transition={reduceMotion ? undefined : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute h-40 w-40 rounded-full bg-gradient-to-tr from-orange-500/40 via-amber-400/35 to-[#168cff]/30 blur-2xl"
              />
              <motion.img
                src={aiAvatar}
                alt="ALLROUNDER Flame companion"
                animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
                transition={reduceMotion ? undefined : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                className="relative z-10 h-36 w-36 object-contain drop-shadow-[0_14px_30px_rgba(255,138,0,0.48)] sm:h-44 sm:w-44"
              />
            </div>

            {/* Primary & secondary actions */}
            <div className="mt-5 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
              {actionHref && actionLabel ? (
                <Link
                  to={actionHref}
                  onClick={handleDismiss}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(8,120,237,0.42)] transition-all hover:brightness-110 active:scale-[0.98]"
                >
                  {actionLabel}
                  <ArrowRight size={15} />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(8,120,237,0.42)] transition-all hover:brightness-110 active:scale-[0.98]"
                >
                  Start Studying
                  <ArrowRight size={15} />
                </button>
              )}
              {actionHref && actionLabel && (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="inline-flex items-center justify-center rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-medium text-white/90 transition-colors hover:bg-white/15"
                >
                  Go to Home
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
