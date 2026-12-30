import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun, Monitor } from 'lucide-react';
import { useThemeStore } from '@/lib/store/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const LABEL: Record<string, string> = {
  light: 'Light theme active — switch to dark',
  dark: 'Dark theme active — switch to system',
  system: 'Following system theme — switch to light',
};

export function ThemeToggle() {
  const { theme, toggle } = useThemeStore();
  const reduceMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      onClick={toggle}
      aria-label={LABEL[theme]}
      whileHover={reduceMotion ? undefined : { scale: 1.06 }}
      whileTap={reduceMotion ? undefined : { scaleX: 1.18, scaleY: 0.84 }}
      transition={{ type: 'spring', stiffness: 520, damping: 24 }}
      className="relative flex h-9 w-9 items-center justify-center rounded-full border border-navy-200 dark:border-white/10 text-navy-600 dark:text-ink-300 hover:border-electric-500 hover:text-electric-500 transition-colors overflow-hidden"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={reduceMotion ? undefined : { opacity: 0, rotate: -45, scale: 0.7 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0, rotate: 45, scale: 0.7 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="flex items-center justify-center"
        >
          {theme === 'dark' ? <Moon size={16} /> : theme === 'light' ? <Sun size={16} /> : <Monitor size={16} />}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
