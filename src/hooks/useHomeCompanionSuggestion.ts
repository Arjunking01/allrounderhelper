import { useEffect, useState } from 'react';
import { useWhatNext } from '@/features/productivity/logic/whatNext';

const DISMISS_KEY = 'ar-companion-suggestion-dismissed';
const COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours
const SHOW_DELAY_MS = 2500; // let the page settle before anything floats up

interface DismissRecord {
  key: string;
  dismissedAt: string;
}

function readDismissRecord(): DismissRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DismissRecord>;
    if (typeof parsed.key === 'string' && typeof parsed.dismissedAt === 'string') return parsed as DismissRecord;
    return null;
  } catch {
    return null;
  }
}

function writeDismissRecord(key: string) {
  try {
    window.localStorage.setItem(DISMISS_KEY, JSON.stringify({ key, dismissedAt: new Date().toISOString() }));
  } catch {
    // best-effort
  }
}

/**
 * Surfaces the app's existing, real `useWhatNext()` engine as a small dismissible suggestion
 * for the homepage companion bubble — deliberately not a new recommendation system (see
 * whatNext.ts for the deterministic, data-backed priority order this reuses as-is).
 *
 * The "You're clear for now" fallback (`kind: 'plan'`) is intentionally never surfaced here —
 * it's a fine thing to show on the page itself, but not interesting enough to proactively
 * pop up as a suggestion bubble.
 *
 * A given suggestion (identified by kind+title, since the same kind can point at different
 * items over time) won't reappear for 12 hours once dismissed, so dismissing "Finish Biology
 * homework" doesn't also suppress an unrelated "Chemistry essay due today" that shows up
 * later the same day.
 */
export function useHomeCompanionSuggestion() {
  const action = useWhatNext();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    const record = readDismissRecord();
    if (record && Date.now() - new Date(record.dismissedAt).getTime() < COOLDOWN_MS) {
      setDismissedKey(record.key);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDelayElapsed(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(t);
  }, []);

  const actionKey = `${action.kind}:${action.title}`;
  const isDismissed = dismissedKey === actionKey;
  const hasRealSuggestion = action.kind !== 'plan';

  function dismiss() {
    writeDismissRecord(actionKey);
    setDismissedKey(actionKey);
  }

  return {
    show: delayElapsed && hasRealSuggestion && !isDismissed,
    action,
    dismiss,
  };
}
