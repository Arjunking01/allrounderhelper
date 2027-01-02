import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, GraduationCap, Sparkles, Wrench, LayoutDashboard } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clsx } from '@/lib/utils/clsx';
import { ThumbToolLauncher } from './ThumbToolLauncher';

interface DockItem {
  label: string;
  to: string;
  icon: typeof Home;
  matchPrefixes: string[];
  isCenterAi?: boolean;
}

const DOCK_ITEMS: DockItem[] = [
  {
    label: 'Home',
    to: '/',
    icon: Home,
    matchPrefixes: ['/'],
  },
  {
    label: 'Student',
    to: '/academic-tools',
    icon: GraduationCap,
    matchPrefixes: ['/academic-tools', '/productivity'],
  },
  {
    label: 'AI',
    to: '/ai-assistant',
    icon: Sparkles,
    matchPrefixes: ['/ai-assistant'],
    isCenterAi: true,
  },
  {
    label: 'Tools',
    to: '/document-tools',
    icon: Wrench,
    matchPrefixes: ['/document-tools', '/creator-tools'],
  },
  {
    label: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
    matchPrefixes: ['/dashboard', '/settings', '/analytics'],
  },
];

/** Hold duration on the center AI button to open the icon-only quick tool launcher. */
const HOLD_OPEN_MS = 1800;
/** Dragging straight up past this threshold after a short press also opens the launcher smoothly. */
const DRAG_UP_OPEN_PX = 34;

function isDockItemActive(pathname: string, item: DockItem): boolean {
  if (item.to === '/') return pathname === '/';
  return item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * VisionOS / iOS-style floating frosted-glass pill navigation dock with shared-layout
 * sliding active pill glide (`layoutId="floating-dock-pill"`), plus a mobile-first
 * hold-or-drag-up thumb launcher anchored to the center AI button for 1-gesture access
 * to every tool section-wise.
 */
export function FloatingBottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [holdingAi, setHoldingAi] = useState(false);
  const [hoveredToolPath, setHoveredToolPath] = useState<string | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownAtRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const launcherOpenRef = useRef(false);
  const hoveredPathRef = useRef<string | null>(null);

  useEffect(() => {
    launcherOpenRef.current = launcherOpen;
  }, [launcherOpen]);

  useEffect(() => {
    hoveredPathRef.current = hoveredToolPath;
  }, [hoveredToolPath]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const triggerOpenLauncher = useCallback(() => {
    clearHoldTimer();
    setHoldingAi(false);
    suppressNextClickRef.current = true;
    setLauncherOpen(true);
    try {
      navigator.vibrate?.(18);
    } catch {
      // ignore unsupported vibration API
    }
  }, [clearHoldTimer]);

  const closeLauncher = useCallback(() => {
    setLauncherOpen(false);
    setHoveredToolPath(null);
    setHoldingAi(false);
    clearHoldTimer();
  }, [clearHoldTimer]);

  const selectTool = useCallback(
    (path: string) => {
      closeLauncher();
      navigate(path);
    },
    [closeLauncher, navigate]
  );

  // Close launcher if route changes externally
  useEffect(() => {
    closeLauncher();
  }, [pathname, closeLauncher]);

  // Global pointermove / pointerup listeners while holding or dragging from the center AI button
  useEffect(() => {
    if (!holdingAi && !launcherOpen) return;

    function onWindowPointerMove(e: PointerEvent) {
      // 1. If still holding before open, check if user intentionally dragged upward
      if (!launcherOpenRef.current && pointerDownPosRef.current) {
        const dy = pointerDownPosRef.current.y - e.clientY;
        const elapsed = Date.now() - pointerDownAtRef.current;
        if (dy >= DRAG_UP_OPEN_PX && elapsed >= 180) {
          triggerOpenLauncher();
        }
        return;
      }

      // 2. Once launcher is open and thumb is dragging, highlight icon directly under thumb
      if (launcherOpenRef.current && (e.buttons > 0 || e.pointerType === 'touch') && (activePointerIdRef.current === null || e.pointerId === activePointerIdRef.current)) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const btn = el?.closest<HTMLElement>('[data-thumb-tool-path]');
        const nextPath = btn?.dataset.thumbToolPath ?? null;
        if (nextPath !== hoveredPathRef.current) {
          setHoveredToolPath(nextPath);
          if (nextPath) {
            try {
              navigator.vibrate?.(6);
            } catch {
              // ignore
            }
          }
        }
      }
    }

    function onWindowPointerUp() {
      clearHoldTimer();
      setHoldingAi(false);
      pointerDownPosRef.current = null;
      activePointerIdRef.current = null;

      // If user released their thumb directly over a tool icon during a drag gesture, open it immediately!
      if (launcherOpenRef.current && hoveredPathRef.current) {
        const target = hoveredPathRef.current;
        setLauncherOpen(false);
        setHoveredToolPath(null);
        navigate(target);
      }
    }

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
    };
  }, [holdingAi, launcherOpen, clearHoldTimer, triggerOpenLauncher, navigate]);

  // Hide bottom dock inside AI Chat so the mobile message composer has full unobstructed space.
  if (pathname.startsWith('/ai-assistant')) return null;

  function handleAiPointerDown(e: React.PointerEvent) {
    suppressNextClickRef.current = false;
    activePointerIdRef.current = e.pointerId;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    pointerDownAtRef.current = Date.now();
    setHoldingAi(true);
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      triggerOpenLauncher();
    }, HOLD_OPEN_MS);
  }

  function handleAiClick(e: React.MouseEvent) {
    if (suppressNextClickRef.current || launcherOpen) {
      e.preventDefault();
      suppressNextClickRef.current = false;
    }
  }

  return (
    <>
      <ThumbToolLauncher
        open={launcherOpen}
        hoveredPath={hoveredToolPath}
        onSelect={selectTool}
        onHoverPath={setHoveredToolPath}
        onClose={closeLauncher}
      />

      <div
        data-floating-ui
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center px-2 sm:px-3"
        style={{
          paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))',
          transform: 'translate3d(0, 0, 0)',
          WebkitTransform: 'translate3d(0, 0, 0)',
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
          willChange: 'transform',
        }}
      >
        <nav
          aria-label="Primary dock navigation"
          className="glass-dock pointer-events-auto grid w-full max-w-[540px] grid-cols-5 items-center gap-0.5 sm:gap-1 rounded-full px-1.5 sm:px-2.5 py-1.5"
        >
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isDockItemActive(pathname, item);
            const isAi = Boolean(item.isCenterAi);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                onPointerDown={isAi ? handleAiPointerDown : undefined}
                onClick={isAi ? handleAiClick : undefined}
                onContextMenu={isAi ? (e) => e.preventDefault() : undefined}
                title={isAi ? 'Tap for AI · Hold 2s or drag up for all tools' : undefined}
                className={clsx(
                  'group relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium transition-colors duration-200',
                  isAi && 'touch-none select-none',
                  active || (isAi && launcherOpen)
                    ? 'text-[#0878ed] dark:text-[#3ba0ff]'
                    : 'text-navy-500 hover:text-navy-900 dark:text-[#b7bcc8] dark:hover:text-white'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="floating-dock-pill"
                    aria-hidden="true"
                    transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 34 }}
                    className="pointer-events-none absolute inset-0 rounded-full bg-[#168cff]/12 dark:bg-white/10"
                  />
                )}
                {/* Subtle drag-up handle cue on the center AI button */}
                {isAi && !launcherOpen && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0.5 h-[2.5px] w-4 rounded-full bg-[#168cff]/55"
                  />
                )}
                {/* Smooth circular hold-progress ring on the center AI button */}
                {isAi && holdingAi && !launcherOpen && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 40 40"
                    className="pointer-events-none absolute h-10 w-10 -rotate-90"
                  >
                    <circle
                      cx="20"
                      cy="20"
                      r="17"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeDasharray="107"
                      className="text-[#168cff]"
                      style={{
                        strokeDashoffset: 107,
                        animation: `thumbHoldRing ${HOLD_OPEN_MS}ms linear forwards`,
                      }}
                    />
                  </svg>
                )}
                <Icon
                  size={19}
                  strokeWidth={active || (isAi && launcherOpen) ? 2.25 : 1.85}
                  className={clsx(
                    'relative z-10 transition-transform duration-200 group-active:scale-90',
                    (active || (isAi && holdingAi)) && 'drop-shadow-[0_2px_8px_rgba(22,140,255,0.45)]'
                  )}
                />
                <span className="relative z-10 max-w-full truncate px-0.5 leading-tight tracking-tight">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </>
  );
}
