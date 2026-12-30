import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Timer } from 'lucide-react';
import type { FocusRuntimeState } from '@/features/productivity/logic/focusModeTypes';

interface ActiveTimerInfo {
  remaining: number;
  to: string;
  label: string;
}

function readActiveTimer(): ActiveTimerInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawFocus = localStorage.getItem('ar-focus-runtime');
    if (rawFocus) {
      const runtime = JSON.parse(rawFocus) as Partial<FocusRuntimeState>;
      if (runtime.status === 'running' && typeof runtime.targetEnd === 'number') {
        const rem = Math.ceil((runtime.targetEnd - Date.now()) / 1000);
        if (rem > 0) return { remaining: rem, to: '/productivity/focus-mode', label: 'Focus' };
      }
    }
  } catch {
    // ignore
  }
  try {
    const rawPomo = localStorage.getItem('ar-pomodoro-runtime');
    if (rawPomo) {
      const runtime = JSON.parse(rawPomo) as { status?: string; targetEnd?: number | null };
      if (runtime.status === 'running' && typeof runtime.targetEnd === 'number') {
        const rem = Math.ceil((runtime.targetEnd - Date.now()) / 1000);
        if (rem > 0) return { remaining: rem, to: '/productivity/pomodoro-timer', label: 'Pomodoro' };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function formatCompact(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Live top-bar timer pill shown whenever a Focus Mode or Pomodoro session is running
 * in the background while the student studies in PDF Reader, Notes, or Home.
 */
export function ActiveFocusPill() {
  const { pathname } = useLocation();
  const [timer, setTimer] = useState<ActiveTimerInfo | null>(() => readActiveTimer());

  useEffect(() => {
    const refresh = () => setTimer(readActiveTimer());
    refresh();
    const id = window.setInterval(refresh, 1000);
    window.addEventListener('storage', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('storage', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pathname]);

  if (!timer || pathname === timer.to) return null;

  return (
    <Link
      to={timer.to}
      aria-label={`${timer.label} running: ${formatCompact(timer.remaining)} remaining`}
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
    >
      <Timer size={12} className="animate-pulse shrink-0" />
      <span>{formatCompact(timer.remaining)}</span>
    </Link>
  );
}
