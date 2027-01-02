import { Link, NavLink } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { motion } from 'framer-motion';
import { Logo } from '@/components/ui/Logo';
import { ThemeToggle } from './ThemeToggle';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { ActiveFocusPill } from '@/components/ActiveFocusPill';
import { useCommandPaletteStore } from '@/lib/store/commandPalette';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { clsx } from '@/lib/utils/clsx';

const DESKTOP_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Student', href: '/academic-tools' },
  { label: 'Productivity', href: '/productivity' },
  { label: 'PDF & Docs', href: '/document-tools' },
  { label: 'AI Assistant', href: '/ai-assistant' },
  { label: 'Dashboard', href: '/dashboard' },
];

/**
 * Slim frosted top utility bar paired with the FloatingBottomNav dock.
 * Keeps mobile/tablet completely free of redundant hamburger drawers while giving
 * instant access to brand home, Search (⌘K), offline status, and Theme toggle.
 */
export function Header() {
  const openCommandPalette = useCommandPaletteStore((s) => s.open);
  const { canInstall, promptInstall } = useInstallPrompt();

  return (
    <header className="sticky top-0 z-50 border-b border-navy-200/60 bg-white/70 backdrop-blur-xl dark:border-white/8 dark:bg-[#050608]/75">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
        <Link to="/" className="flex min-w-0 shrink items-center gap-2 font-sans text-[14px] sm:text-[15px] font-semibold tracking-tight">
          <Logo size={34} className="shrink-0" />
          <span className="truncate text-navy-900 dark:text-[#f5f6fa]">
            ALLROUNDER<span className="text-[#168cff]"> HELPER</span>
          </span>
        </Link>

        <nav className="hidden xl:flex items-center gap-1" aria-label="Desktop navigation">
          {DESKTOP_LINKS.map((link) => (
            <NavLink
              key={link.href}
              to={link.href}
              end={link.href === '/'}
              className={({ isActive }) =>
                clsx(
                  'relative whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'text-[#0878ed] dark:text-[#3ba0ff]'
                    : 'text-navy-600 hover:text-navy-900 dark:text-[#b7bfd3] dark:hover:text-white'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="header-nav-active"
                      className="absolute inset-0 rounded-full bg-[#168cff]/12"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
                  <span className="relative">{link.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ActiveFocusPill />
          <OfflineIndicator />
          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-[0_4px_14px_rgba(8,120,237,0.35)] hover:brightness-110 active:scale-95 transition-all"
              aria-label="Install ALLROUNDER HELPER app"
            >
              <Download size={12} />
              <span className="hidden min-[400px]:inline">Install</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden sm:flex items-center gap-2 rounded-full border border-navy-200/80 bg-white/60 px-3 py-1.5 text-xs text-navy-500 transition-colors hover:border-[#168cff]/60 hover:text-[#0878ed] dark:border-white/12 dark:bg-white/6 dark:text-[#b7bfd3] dark:hover:text-white"
            aria-label="Open search (Ctrl+K)"
          >
            <Search size={13} />
            <span>Search</span>
            <kbd className="rounded border border-navy-200/80 px-1 text-[10px] font-medium dark:border-white/15">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={openCommandPalette}
            className="sm:hidden inline-flex h-9 items-center gap-1.5 rounded-full border border-navy-200/80 bg-white/75 px-3 text-[11.5px] font-medium text-navy-700 hover:border-[#168cff]/50 active:scale-95 transition-all dark:border-white/12 dark:bg-white/8 dark:text-[#d5d8e2]"
            aria-label="Open all 40+ tools search"
          >
            <Search size={13} className="text-[#168cff]" />
            <span>Tools</span>
          </button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
