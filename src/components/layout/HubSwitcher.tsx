import { NavLink, useLocation } from 'react-router-dom';
import { clsx } from '@/lib/utils/clsx';

interface HubTab {
  label: string;
  to: string;
}

interface HubGroup {
  routes: string[];
  tabs: HubTab[];
}

const HUB_GROUPS: HubGroup[] = [
  {
    routes: ['/academic-tools', '/productivity', '/document-tools', '/creator-tools'],
    tabs: [
      { label: 'Documents & PDF', to: '/document-tools' },
      { label: 'Academic', to: '/academic-tools' },
      { label: 'Productivity', to: '/productivity' },
      { label: 'Creator', to: '/creator-tools' },
    ],
  },
  {
    routes: ['/settings', '/dashboard', '/analytics'],
    tabs: [
      { label: 'Profile & Settings', to: '/settings' },
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Analytics', to: '/analytics' },
    ],
  },
];

/**
 * Compact frosted-glass segmented switcher rendered on top-level hub pages so every
 * tool workspace (Documents & PDF, Academic, Productivity, Creator) is 1 tap away.
 */
export function HubSwitcher() {
  const { pathname } = useLocation();
  const activeGroup = HUB_GROUPS.find((g) => g.routes.includes(pathname));

  if (!activeGroup) return null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6">
      <div
        role="tablist"
        aria-label="Workspace sections"
        className="glass-card-premium inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {activeGroup.tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end
            role="tab"
            className={({ isActive }) =>
              clsx(
                'whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200',
                isActive
                  ? 'bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white shadow-[0_4px_14px_rgba(8,120,237,0.3)]'
                  : 'text-navy-600 hover:text-navy-900 dark:text-[#b7bfd3] dark:hover:text-white'
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
    </div>
  );
}
