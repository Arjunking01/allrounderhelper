import { AnimatePresence, motion } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

/**
 * Branded bottom-anchored PWA install popup featuring the ALLROUNDER HELPER logo.
 * Stays available across visits until the user taps Install App.
 */
export function InstallBanner() {
  const { canInstall, promptInstall, dismiss } = useInstallPrompt();

  return (
    <AnimatePresence>
      {canInstall && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          data-floating-ui
          data-install-banner
          role="region"
          aria-label="Install app"
          className="fixed inset-x-3 z-[200] sm:inset-x-auto sm:left-4 sm:max-w-sm"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="glass-panel rounded-2xl border border-[#168cff]/35 p-3.5 shadow-[0_14px_36px_rgba(0,0,0,0.38)] flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="ALLROUNDER HELPER logo"
              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-md border border-white/15"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-navy-900 dark:text-ink-100 leading-tight">
                Install ALLROUNDER HELPER
              </p>
              <p className="text-[11px] text-navy-500 dark:text-ink-400 mt-0.5 leading-snug">
                Open PDFs ad-free &amp; study offline like a native app.
              </p>
            </div>
            <button
              type="button"
              onClick={promptInstall}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white text-xs font-semibold px-3.5 py-2 shadow-[0_6px_16px_rgba(8,120,237,0.35)] hover:brightness-110 active:scale-95 transition-all"
            >
              <Download size={13} />
              Install App
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install prompt for this session"
              className="shrink-0 rounded-lg p-1 text-navy-400 hover:text-navy-600 dark:text-ink-500 dark:hover:text-ink-300 transition-colors"
            >
              <X size={15} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
