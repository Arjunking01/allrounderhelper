import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, X } from 'lucide-react';
import {
  dismissNotificationPrompt,
  requestNotificationPermission,
  sendTestNotification,
  shouldShowNotificationPrompt,
} from '@/services/notificationService';

/**
 * Pinterest-style non-intrusive floating notification opt-in card.
 *
 * - Never renders a persistent top bar or name strip that eats vertical reading space.
 * - Suppressed automatically inside immersive views (PDF Reader, Focus Mode).
 * - Waits briefly before appearing, respects a 7-day cooldown on dismissal, and triggers
 *   native OS/browser notification permission + a real system-tray confirmation alert.
 */
export function NotificationOptInCard() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const isSuppressedRoute =
    location.pathname.startsWith('/document-tools/pdf-reader') ||
    location.pathname.startsWith('/productivity/focus-mode');

  useEffect(() => {
    if (isSuppressedRoute) {
      setVisible(false);
      return;
    }
    if (!shouldShowNotificationPrompt()) return;

    const timer = window.setTimeout(() => {
      if (shouldShowNotificationPrompt()) {
        setVisible(true);
      }
    }, 4500);

    return () => window.clearTimeout(timer);
  }, [isSuppressedRoute]);

  async function handleEnable() {
    setRequesting(true);
    try {
      const result = await requestNotificationPermission();
      setVisible(false);
      if (result === 'granted') {
        void sendTestNotification();
      }
    } finally {
      setRequesting(false);
    }
  }

  function handleDismiss() {
    dismissNotificationPrompt();
    setVisible(false);
  }

  return (
    <AnimatePresence>
      {visible && !isSuppressedRoute && (
        <motion.aside
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          data-floating-ui
          data-optin-card
          aria-label="Enable notifications"
          className="fixed right-4 z-[90] w-[calc(100vw-2rem)] max-w-xs sm:max-w-sm"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="glass-panel rounded-2xl border border-navy-200/70 dark:border-white/15 p-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl gradient-brand text-white shadow-md">
                <Bell size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-navy-900 dark:text-ink-100">
                    Get study &amp; exam alerts
                  </p>
                  <button
                    onClick={handleDismiss}
                    aria-label="Dismiss notification prompt"
                    className="rounded-lg p-1 text-navy-400 hover:text-navy-600 dark:text-ink-500 dark:hover:text-ink-300"
                  >
                    <X size={15} />
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-navy-500 dark:text-ink-400">
                  Receive native alerts in your notification tray for upcoming exams, calendar events, and completed focus sessions.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => void handleEnable()}
                    disabled={requesting}
                    className="rounded-xl gradient-brand px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all disabled:opacity-60"
                  >
                    {requesting ? 'Enabling…' : 'Allow notifications'}
                  </button>
                  <button
                    onClick={handleDismiss}
                    className="rounded-xl px-3 py-2 text-xs font-medium text-navy-500 hover:bg-navy-100 dark:text-ink-400 dark:hover:bg-white/10 transition-colors"
                  >
                    Not now
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
