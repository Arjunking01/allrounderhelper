import { create } from 'zustand';

/**
 * Whether the guided OnboardingTour overlay is currently open.
 *
 * Phase 1.8: the tour used to open itself automatically for anyone without `ar-onboarding-seen`
 * set, mounted globally in RootLayout. That ran independently of FirstVisitWelcomeCard's own
 * first-visit check (HomePage-only), and on a genuinely first-ever visit both became eligible
 * at once — the tour, mounted higher/earlier, covered the mascot hero entirely. Real Chromium
 * testing with truly empty storage is what caught it; the isolated harness never saw it because
 * it always pre-seeded `ar-onboarding-seen: true`.
 *
 * The fix is architectural, not a z-index change: the tour no longer decides for itself when to
 * appear. It is purely manual now, opened only via this store (see the "Show app tour" control in
 * Settings) — there is no automatic first-visit path left to race against the mascot hero.
 *
 * Deliberately NOT persisted (no localStorage/useLocalStorage here): this is transient "is the
 * overlay on screen right now" UI state, not a preference or a migration flag. It always starts
 * closed on a fresh load.
 */
interface OnboardingTourState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

export const useOnboardingTourStore = create<OnboardingTourState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));
