import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, GraduationCap, Sparkles, Wrench, LayoutDashboard } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clsx } from '@/lib/utils/clsx';

interface DockItem {
  label: string;
  to: string;
  icon: typeof Home;
  matchPrefixes: string[];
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

function isDockItemActive(pathname: string, item: DockItem): boolean {
  if (item.to === '/') return pathname === '/';
  return item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * VisionOS / iOS-style floating frosted-glass pill navigation dock with shared-layout
 * sliding active pill glide (`layoutId="floating-dock-pill"`).
 *
 * Uses a full-width GPU-promoted fixed wrapper (`inset-x-0 bottom-0 translate3d(0,0,0)`)
 * instead of `left-1/2 -translate-x-1/2` on the blurred element itself, preventing the
 * mobile Chrome compositing bug where fixed bottom bars disappear when scrolling up.
 */
export function FloatingBottomNav() {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();

  // Hide bottom dock inside AI Chat so the mobile message composer has full unobstructed space.
  if (pathname.startsWith('/ai-assistant')) return null;

  return (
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
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'group relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium transition-colors duration-200',
                active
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
              <Icon
                size={19}
                strokeWidth={active ? 2.25 : 1.85}
                className={clsx(
                  'relative z-10 transition-transform duration-200 group-active:scale-90',
                  active && 'drop-shadow-[0_2px_8px_rgba(22,140,255,0.45)]'
                )}
              />
              <span className="relative z-10 max-w-full truncate px-0.5 leading-tight tracking-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
