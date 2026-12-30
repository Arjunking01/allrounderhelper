import { NavLink, useLocation } from 'react-router-dom';
import { Home, GraduationCap, Sparkles, Wrench, UserCircle2 } from 'lucide-react';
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
    label: 'Profile',
    to: '/settings',
    icon: UserCircle2,
    matchPrefixes: ['/settings', '/dashboard', '/analytics'],
  },
];

function isDockItemActive(pathname: string, item: DockItem): boolean {
  if (item.to === '/') return pathname === '/';
  return item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * VisionOS / iOS-style floating frosted-glass pill navigation dock.
 *
 * - Always reachable with one thumb on mobile/tablet and gracefully centered on desktop.
 * - Marked with `data-floating-ui` so it hides automatically during immersive PDF reading.
 */
export function FloatingBottomNav() {
  const { pathname } = useLocation();

  // Hide bottom dock inside AI Chat so the mobile message composer has full unobstructed space.
  if (pathname.startsWith('/ai-assistant')) return null;

  return (
    <nav
      data-floating-ui
      aria-label="Primary dock navigation"
      className="glass-dock fixed left-1/2 z-[60] grid -translate-x-1/2 grid-cols-5 items-center gap-1 rounded-full px-2.5 py-1.5"
      style={{
        width: 'min(540px, calc(100% - 26px))',
        bottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
      }}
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
              'group relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium transition-all duration-200',
              active
                ? 'bg-[#168cff]/12 text-[#0878ed] dark:bg-white/10 dark:text-[#3ba0ff]'
                : 'text-navy-500 hover:text-navy-900 dark:text-[#b7bcc8] dark:hover:text-white'
            )}
          >
            <Icon
              size={21}
              strokeWidth={active ? 2.25 : 1.85}
              className={clsx(
                'transition-transform duration-200 group-active:scale-90',
                active && 'drop-shadow-[0_2px_8px_rgba(22,140,255,0.45)]'
              )}
            />
            <span className="truncate leading-tight tracking-tight">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
