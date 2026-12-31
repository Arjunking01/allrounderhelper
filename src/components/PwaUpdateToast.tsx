import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, X } from 'lucide-react';
import { FlameCharacter } from '@/components/FlameCharacter';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Non-intrusive frosted-glass PWA update pill.
 * Listens for a new Service Worker taking control (`controllerchange`) only when
 * a previous controller already existed — so first-time visitors never see it,
 * while returning students get a 1-tap refresh whenever a new Vercel build lands.
 */
export function PwaUpdateToast() {
  const [updateReady, setUpdateReady] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    if (!hadController) return;

    function handleControllerChange() {
      setUpdateReady(true);
    }

    function checkForUpdate() {
      if (document.visibilityState !== 'visible') return;
      navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {});
    }

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    document.addEventListener('visibilitychange', checkForUpdate);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', checkForUpdate);
    };
  }, []);

  return (
    <AnimatePresence>
      {updateReady && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={reduceMotion ? undefined : { opacity: 0, y: -12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -10, scale: 0.96 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed left-1/2 top-4 z-[240] -translate-x-1/2 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[#168cff]/30 bg-white/95 dark:bg-[#111728]/95 px-3.5 py-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.42)] backdrop-blur-xl"
          style={{ top: 'max(1rem, env(safe-area-inset-top, 0px))' }}
        >
          <div className="flex items-center gap-2.5">
            <FlameCharacter mood="celebrate" alt="" className="h-14 w-14 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-navy-900 dark:text-white leading-tight">
                New update ready
              </p>
              <p className="text-[11px] text-navy-500 dark:text-[#b7bfd3] truncate">
                Refresh to load the latest improvements.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all"
            >
              <RefreshCw size={12} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setUpdateReady(false)}
              aria-label="Dismiss update notification"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-navy-400 hover:bg-navy-100/70 hover:text-navy-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
