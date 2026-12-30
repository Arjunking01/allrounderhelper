import { useEffect, useRef, useState } from 'react';
import { clsx } from '@/lib/utils/clsx';

interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  label: string;
  holdingLabel?: string;
  className?: string;
}

/**
 * Tactile hold-to-confirm gesture for destructive actions (e.g., wiping local study data).
 * Prevents accidental single-tap data loss on mobile while giving smooth GPU-composited
 * progress fill feedback and optional haptic buzz on completion.
 */
export function HoldToConfirmButton({
  onConfirm,
  durationMs = 1200,
  label,
  holdingLabel = 'Keep holding…',
  className,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const confirmedRef = useRef(false);

  function cancelHold() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }

  function startHold() {
    if (confirmedRef.current) return;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / durationMs);
      setProgress(pct);
      if (pct >= 1) {
        confirmedRef.current = true;
        cancelHold();
        try {
          navigator.vibrate?.(35);
        } catch {
          // ignore
        }
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }

  useEffect(() => cancelHold, []);

  return (
    <button
      type="button"
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') cancelHold();
      }}
      aria-label={`${label} (press and hold to confirm)`}
      className={clsx(
        'relative overflow-hidden select-none rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-600 dark:text-red-400 transition-transform active:scale-[0.97]',
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-left bg-red-500/25 transition-none"
        style={{ transform: `scaleX(${progress})` }}
      />
      <span className="relative z-10">{holding ? holdingLabel : label}</span>
    </button>
  );
}
