import { usePreferencesStore } from '@/lib/store/preferences';
import { useFirstVisitSeenStore } from '@/lib/store/firstVisitSeen';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface FirstVisitWelcomeState {
  /** True only for a genuinely first-ever visit — shown immediately, independent of the
   *  (now purely manual, see OnboardingTour.tsx) app tour. Permanently false afterwards —
   *  either because the visitor saved a name/skipped, or because the migration check in
   *  firstVisitSeen.ts found prior-use evidence. Mutually exclusive with WelcomeBackCard by
   *  construction: that only fires on a *return* visit 6+ hours after a previous one, which
   *  can't be true while this is still eligible. */
  show: boolean;
  displayName: string;
  reduceMotion: boolean;
  /** Called on Skip, or after Save — either way the welcome card is gone for good. */
  dismiss: () => void;
  saveName: (name: string) => void;
}

/**
 * Thin wrapper around the shared `useFirstVisitSeenStore` (see that file for the actual
 * first-visit/migration logic) plus the preferences and motion pieces the welcome hero needs.
 *
 * Backed by a Zustand store rather than local useState specifically so that every component
 * reading `show` — FirstVisitWelcomeCard on the homepage, FloatingAiButton globally (it hides
 * itself while the hero is active; see its own comment) — stays in sync. A plain per-instance
 * useState here previously left FloatingAiButton stuck showing/hiding based on its own stale
 * mount-time snapshot after FirstVisitWelcomeCard's instance had already dismissed the hero.
 */
export function useFirstVisitWelcome(): FirstVisitWelcomeState {
  const seen = useFirstVisitSeenStore((s) => s.seen);
  const persistSeen = useFirstVisitSeenStore((s) => s.persistSeen);
  const displayName = usePreferencesStore((s) => s.displayName);
  const setDisplayName = usePreferencesStore((s) => s.setDisplayName);
  const reduceMotion = useReducedMotion();

  return {
    show: !seen,
    displayName,
    reduceMotion,
    dismiss: persistSeen,
    saveName: (name: string) => {
      const trimmed = name.trim().slice(0, 40);
      if (trimmed) setDisplayName(trimmed);
      persistSeen();
    },
  };
}
