import { usePreferencesStore } from '@/lib/store/preferences';

/** Reads the OS-level `prefers-reduced-motion` media query directly (not reactive to a live
 *  OS-setting change mid-session — matches the existing one-shot checks this was factored out
 *  of in useWelcomeBack.ts and AiFlameAvatar.tsx). */
export function osPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Combines the app's own `reduceMotion` preference (Settings) with the OS-level setting —
 *  either one asking for reduced motion means reduced motion. Shared by anything that
 *  animates the AI/mascot character so the rule lives in one place. */
export function useReducedMotion(): boolean {
  const reduceMotionPref = usePreferencesStore((s) => s.reduceMotion);
  return reduceMotionPref || osPrefersReducedMotion();
}
