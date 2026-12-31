import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';
type ResolvedTheme = 'light' | 'dark';

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = localStorage.getItem('ar-theme') as Theme | null;
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // Private browsing or blocked storage — fall back to system.
  }
  return 'system';
}

function resolve(theme: Theme): ResolvedTheme {
  return theme === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : theme;
}

function applyResolved(resolved: ResolvedTheme) {
  const root = document.documentElement;
  if (!root) return;
  if (resolved === 'dark') root.classList.add('dark');
  else root.classList.remove('dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#0a0e1a' : '#f8fafc');
  }
}

interface ThemeState {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  toggle: () => void;
  setTheme: (t: Theme) => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: getInitialTheme(),
  resolvedTheme: resolve(getInitialTheme()),
  toggle: () => {
    // Cycles light -> dark -> system, matching the three explicit modes exposed in Settings.
    const order: Theme[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(get().theme) + 1) % order.length];
    get().setTheme(next);
  },
  setTheme: (t) => {
    const resolved = resolve(t);
    applyResolved(resolved);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('ar-theme', t);
      } catch {
        // Non-fatal in private browsing / full storage.
      }
    }
    set({ theme: t, resolvedTheme: resolved });
  },
}));

if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    const { theme } = useThemeStore.getState();
    if (theme !== 'system') return;
    const resolved: ResolvedTheme = e.matches ? 'dark' : 'light';
    applyResolved(resolved);
    useThemeStore.setState({ resolvedTheme: resolved });
  });
}
