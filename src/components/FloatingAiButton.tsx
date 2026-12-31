import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';
import aiAvatar from '@/assets/ai-character/allrounder-ai-avatar.png';
import { FlameCharacter } from '@/components/FlameCharacter';
import { useHomeCompanionSuggestion } from '@/hooks/useHomeCompanionSuggestion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useFirstVisitWelcome } from '@/hooks/useFirstVisitWelcome';
import { useRecentToolsStore } from '@/hooks/useRecentTools';
import { getContextualFlameSuggestion } from '@/data/flameCompanionData';

/** Human-readable label for the current section, used to give the AI assistant page context. */
function contextLabelFor(pathname: string): string | null {
  if (pathname === '/' || pathname.startsWith('/ai-assistant')) return null;
  const segments = pathname.split('/').filter(Boolean);
  const label = segments[segments.length - 1]
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return label;
}

export function FloatingAiButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const { show: hasHomeSuggestion, action: homeAction, dismiss: dismissHome } = useHomeCompanionSuggestion();
  const [recentTools] = useRecentToolsStore();
  const reduceMotion = useReducedMotion();
  const { show: heroActive } = useFirstVisitWelcome();
  const [dismissedPaths, setDismissedPaths] = useState<Record<string, boolean>>({});
  const [routeNudgeReady, setRouteNudgeReady] = useState(false);

  // Brief settle delay on tool pages so Flame suggests a smart next tool after the student
  // lands, rather than flashing immediately on route transition.
  useEffect(() => {
    setRouteNudgeReady(false);
    if (location.pathname === '/' || location.pathname.startsWith('/ai-assistant')) return;
    const timer = window.setTimeout(() => setRouteNudgeReady(true), 4500);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  if (location.pathname.startsWith('/ai-assistant')) return null;
  if (location.pathname === '/' && heroActive) return null;

  const context = contextLabelFor(location.pathname);
  const contextualSuggestion = getContextualFlameSuggestion(
    location.pathname,
    recentTools.map((t) => t.path)
  );

  const isHome = location.pathname === '/';
  const showHomeNudge = isHome && hasHomeSuggestion;
  const showToolNudge =
    !isHome &&
    routeNudgeReady &&
    Boolean(contextualSuggestion) &&
    !dismissedPaths[location.pathname];

  const activeNudge = showHomeNudge
    ? {
        title: homeAction.title,
        subtitle: homeAction.subtitle,
        path: homeAction.path,
        badge: 'Flame Tip',
        onDismiss: dismissHome,
      }
    : showToolNudge && contextualSuggestion
      ? {
          title: contextualSuggestion.title,
          subtitle: contextualSuggestion.subtitle,
          path: contextualSuggestion.path,
          badge: contextualSuggestion.badge,
          onDismiss: () => setDismissedPaths((prev) => ({ ...prev, [location.pathname]: true })),
        }
      : null;

  function open() {
    navigate('/ai-assistant', { state: context ? { pageContext: context, fromPath: location.pathname } : undefined });
  }

  return (
    <>
      <AnimatePresence>
        {activeNudge && (
          <motion.div
            data-floating-ui
            data-ai-suggestion
            role="status"
            initial={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed right-3 sm:right-4 z-40 w-[min(268px,calc(100vw-1.5rem))] rounded-2xl glass-panel border border-orange-400/25 p-3.5 shadow-xl"
            style={{ bottom: 'calc(8.75rem + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-start gap-2.5">
              <FlameCharacter
                showGroundShadow={false}
                mood={activeNudge.subtitle.toLowerCase().includes('overdue') ? 'streak-risk' : 'nudge'}
                alt=""
                className="h-14 w-14 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-orange-500 dark:text-orange-400">
                  <Sparkles size={10} />
                  {activeNudge.badge}
                </span>
                <p className="mt-0.5 text-xs font-semibold text-navy-900 dark:text-ink-100 truncate">
                  {activeNudge.title}
                </p>
                <p className="mt-0.5 text-[11px] text-navy-500 dark:text-ink-400 leading-snug line-clamp-2">
                  {activeNudge.subtitle}
                </p>
                <Link
                  to={activeNudge.path}
                  onClick={activeNudge.onDismiss}
                  className="mt-2 inline-block text-xs font-semibold text-[#168cff] hover:underline"
                >
                  Try it now →
                </Link>
              </div>
              <button
                type="button"
                onClick={activeNudge.onDismiss}
                aria-label="Dismiss suggestion"
                className="flex h-8 w-8 -mr-1.5 -mt-1.5 shrink-0 items-center justify-center rounded-lg text-navy-400 hover:bg-navy-100/70 hover:text-navy-600 dark:hover:bg-white/10 dark:hover:text-ink-200 transition-colors"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        data-floating-ui
        onClick={open}
        className="fixed right-3 sm:right-4 z-40 flex items-center gap-2 rounded-full gradient-brand text-white pl-2 pr-2 min-[360px]:pr-3.5 py-2 text-xs sm:text-sm font-semibold shadow-xl shadow-electric-500/25 hover:brightness-110 active:scale-95 transition-all"
        style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))' }}
        aria-label="Ask ALLROUNDER HELPER AI"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 p-1">
          <img src={aiAvatar} alt="" className="h-full w-full object-contain" />
        </span>
        <span className="hidden sm:inline">Ask ALLROUNDER HELPER AI</span>
        <span className="hidden min-[360px]:inline sm:hidden">Ask AI</span>
      </button>
    </>
  );
}
