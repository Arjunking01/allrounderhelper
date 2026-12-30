import { create } from 'zustand';

const SEEN_KEY = 'ar-home-welcome-seen';

function readBoolFlag(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

/**
 * True if there is any reliable evidence this browser has used the app before — independent
 * of the `ar-home-welcome-seen` key itself. This key is new in this phase, so an existing
 * user's browser will never have it set; without this check, `!seen` alone would read as
 * "never visited" for every existing user and incorrectly show them a first-visit welcome
 * (Phase 1.2 defect report, section 4). Checked once, synchronously, against real stored
 * signals — never guessed.
 */
function hasExistingUsageEvidence(): boolean {
  if (typeof window === 'undefined') return true; // fail toward "treat as existing" — never risk re-welcoming a real user
  try {
    if (window.localStorage.getItem('ar-last-visit')) return true;
    // Deliberately NOT ar-onboarding-seen here: as of Phase 1.8 the app tour is purely
    // manual (see OnboardingTour.tsx) and no longer gates the hero at all, but even before
    // that change this flag specifically was excluded from "existing user" evidence — it
    // used to get set on a genuinely brand-new visitor's very first tour dismissal, since
    // "Don't show this again" defaulted to checked. Treating it as existing-user evidence
    // here meant almost every real first-time visitor got silently migrated to "existing"
    // and never saw the welcome at all — caught by tests/tourDismissalIntegration.test.tsx,
    // not by either of the earlier Node-level simulations, which never exercised the two
    // features' interaction.
    if (readBoolFlag('ar-ai-onboarding-seen')) return true;

    const recentTools = window.localStorage.getItem('ar-recent-tools');
    if (recentTools && recentTools !== '[]' && recentTools !== 'null') return true;

    const usageCounts = window.localStorage.getItem('ar-tool-usage-counts');
    if (usageCounts && usageCounts !== '{}' && usageCounts !== 'null') return true;

    const prefsRaw = window.localStorage.getItem('ar-preferences');
    if (prefsRaw) {
      const parsed = JSON.parse(prefsRaw) as { displayName?: unknown };
      if (parsed && typeof parsed.displayName === 'string' && parsed.displayName.trim()) return true;
    }
    return false;
  } catch {
    return true; // storage unreadable — same fail-safe direction as above
  }
}

/**
 * Resolved once, synchronously, as the store's initial state below — never inside an effect.
 * An effect-based correction (render once as eligible, then immediately setState to hide it)
 * would still paint the welcome card for one frame on every existing user's browser before
 * disappearing (the exact race condition the defect report warned about). Computing this once,
 * at store creation (module init — see theme.ts for the same established pattern in this
 * codebase), means an existing user's browser never paints it at all, and every component
 * reading this store — FirstVisitWelcomeCard, FloatingAiButton — agrees on the same answer
 * from their very first render, with no extra work repeated per mounted instance. The
 * migration decision is also written back to storage immediately so it's stable across
 * reloads, not re-evaluated every time.
 */
function computeInitialSeen(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (window.localStorage.getItem(SEEN_KEY) === 'true') return true; // already resolved before (shown+dismissed, or already migrated)
    if (hasExistingUsageEvidence()) {
      window.localStorage.setItem(SEEN_KEY, 'true'); // migrate silently — this browser has prior-use evidence, never show it
      return true;
    }
    return false; // nothing on record anywhere — genuinely eligible for the welcome
  } catch {
    return true;
  }
}

interface FirstVisitSeenState {
  /** Permanently false->true within a session (and persisted). Never flips back to false. */
  seen: boolean;
  /** Called on Skip, or after Save — either way the welcome card is gone for good, everywhere
   *  it's read from. */
  persistSeen: () => void;
}

export const useFirstVisitSeenStore = create<FirstVisitSeenState>((set) => ({
  seen: computeInitialSeen(),
  persistSeen: () => {
    set({ seen: true });
    try {
      window.localStorage.setItem(SEEN_KEY, 'true');
    } catch {
      // best-effort only — in-memory `seen` is already true for this session either way
    }
  },
}));

/**
 * Re-derives `seen` from whatever is in localStorage right now and applies it to the store.
 *
 * Production code never calls this — `seen` only ever changes through `persistSeen()`, driven
 * by a real Skip/Save action, never by storage changing out from under the app. It exists for
 * tests: `computeInitialSeen()` now runs once at module load instead of once per component
 * mount (the old per-instance `useState(computeInitialSeen)` it replaced), so a test that
 * seeds localStorage — e.g. `ar-last-visit` — to exercise the migration check needs to call
 * this after seeding and before render(), the same way other tests set `usePreferencesStore`
 * state directly rather than relying on a fresh mount to re-read storage. Named with the same
 * `__...ForTests` convention as `__resetAffiliateFeedInFlightForTests` (feedService.ts) — an
 * existing, established pattern in this codebase for exactly this kind of test-only escape
 * hatch, not a new one introduced here. It cannot reset real user state: the worst it can do
 * is re-read the same storage the app itself already trusts.
 */
export function __recomputeFirstVisitSeenForTests() {
  useFirstVisitSeenStore.setState({ seen: computeInitialSeen() });
}
