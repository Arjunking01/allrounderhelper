import { useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';
import { getAllSearchableItems, type SearchableItem } from '@/data/allToolsRegistry';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clsx } from '@/lib/utils/clsx';

export interface ThumbToolLauncherProps {
  open: boolean;
  hoveredPath: string | null;
  onSelect: (path: string) => void;
  onHoverPath: (path: string | null) => void;
  onClose: () => void;
}

const SECTION_META: Array<{
  section: Exclude<SearchableItem['section'], 'Pages'>;
  label: string;
  accentBg: string;
  accentText: string;
  dot: string;
}> = [
  {
    section: 'Document Tools',
    label: 'PDF & Docs',
    accentBg: 'bg-[#168cff]/14 border-[#168cff]/30 hover:bg-[#168cff]/25',
    accentText: 'text-[#0878ed] dark:text-[#4fb0ff]',
    dot: 'bg-[#168cff]',
  },
  {
    section: 'Academic Tools',
    label: 'Academic',
    accentBg: 'bg-violet-500/14 border-violet-500/30 hover:bg-violet-500/25',
    accentText: 'text-violet-600 dark:text-violet-300',
    dot: 'bg-violet-500',
  },
  {
    section: 'Productivity',
    label: 'Productivity',
    accentBg: 'bg-emerald-500/14 border-emerald-500/30 hover:bg-emerald-500/25',
    accentText: 'text-emerald-600 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  {
    section: 'Creator Tools',
    label: 'Creator',
    accentBg: 'bg-amber-500/14 border-amber-500/30 hover:bg-amber-500/25',
    accentText: 'text-amber-600 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
];

const FLUID_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Mobile-first compact icon-only section-wise tool launcher.
 * Triggered by holding or dragging up from the center AI button in FloatingBottomNav.
 * Blooms smoothly from the dock with GPU-composited spring physics so the user can
 * scrub with their thumb and release directly onto any tool without text clutter.
 */
export function ThumbToolLauncher({
  open,
  hoveredPath,
  onSelect,
  onHoverPath,
  onClose,
}: ThumbToolLauncherProps) {
  const reduceMotion = useReducedMotion();

  const grouped = useMemo(() => {
    const all = getAllSearchableItems().filter((i) => i.section !== 'Pages');
    return SECTION_META.map((meta) => ({
      ...meta,
      items: all.filter((i) => i.section === meta.section),
    }));
  }, []);

  const hoveredItem = useMemo(() => {
    if (!hoveredPath) return null;
    for (const g of grouped) {
      const found = g.items.find((i) => i.path === hoveredPath);
      if (found) return { item: found, sectionLabel: g.label };
    }
    return null;
  }, [grouped, hoveredPath]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[85] flex flex-col justify-end px-2.5 pb-[78px] sm:items-center sm:px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick thumb tool launcher"
        >
          {/* Smooth GPU-composited frosted backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: FLUID_EASE }}
            onClick={onClose}
            style={{ willChange: 'opacity' }}
            className="fixed inset-0 bg-navy-950/50 backdrop-blur-md"
          />

          {/* Compact floating glass sheet blooming smoothly from the center AI button */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 36, scale: 0.88 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.92 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 320, damping: 29, mass: 0.85 }
            }
            style={{
              transformOrigin: '50% 100%',
              willChange: 'transform, opacity',
            }}
            className="relative z-10 w-full max-w-[540px] max-h-[78dvh] overflow-y-auto rounded-[26px] border border-white/28 bg-white/94 p-3 shadow-[0_24px_64px_rgba(0,0,0,0.42)] backdrop-blur-xl dark:border-white/15 dark:bg-[#0c111f]/95"
          >
            {/* Floating active-tool pill (shows name ONLY for the currently hovered/scrubbed icon) */}
            <div className="mb-2.5 flex items-center justify-between gap-2 px-1 min-h-[28px]">
              <div className="flex min-w-0 items-center gap-1.5">
                <Sparkles size={13} className="shrink-0 text-[#168cff]" />
                {hoveredItem ? (
                  <motion.span
                    key={hoveredItem.item.path}
                    initial={reduceMotion ? false : { opacity: 0, y: 4, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: reduceMotion ? 0 : 0.14, ease: FLUID_EASE }}
                    className="truncate rounded-full bg-[#0878ed] px-2.5 py-0.5 text-[11.5px] font-semibold text-white shadow-[0_4px_12px_rgba(8,120,237,0.35)]"
                  >
                    {hoveredItem.item.title}
                    <span className="ml-1.5 font-normal opacity-80">· {hoveredItem.sectionLabel}</span>
                  </motion.span>
                ) : (
                  <span className="truncate text-[11.5px] font-medium text-navy-500 dark:text-[#98a6c8]">
                    Slide or tap any icon to open
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick tool launcher"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-navy-200/80 bg-white/80 text-navy-600 transition-transform duration-150 active:scale-90 hover:text-navy-900 dark:border-white/12 dark:bg-white/8 dark:text-[#b7bfd3]"
              >
                <X size={14} />
              </button>
            </div>

            {/* Section-wise compact icon-only grids with silky staggered entrance */}
            <div className="space-y-2.5">
              {grouped.map((group, idx) => (
                <motion.div
                  key={group.section}
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: 0.22, delay: idx * 0.032, ease: FLUID_EASE }
                  }
                >
                  <div className="mb-1.5 flex items-center gap-1.5 px-1">
                    <span className={clsx('h-1.5 w-1.5 rounded-full', group.dot)} aria-hidden="true" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-navy-500 dark:text-[#98a6c8]">
                      {group.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isHovered = hoveredPath === item.path;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-thumb-tool-path={item.path}
                          aria-label={item.title}
                          title={item.title}
                          onPointerEnter={() => onHoverPath(item.path)}
                          onPointerLeave={() => onHoverPath(null)}
                          onClick={() => onSelect(item.path)}
                          style={{ willChange: 'transform' }}
                          className={clsx(
                            'flex h-10 w-full items-center justify-center rounded-[12px] border select-none touch-none transition-[transform,background-color,box-shadow,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95',
                            group.accentBg,
                            group.accentText,
                            isHovered &&
                              'scale-[1.24] -translate-y-0.5 z-20 ring-2 ring-[#168cff] bg-[#0878ed] text-white shadow-[0_8px_20px_rgba(8,120,237,0.45)]'
                          )}
                        >
                          <Icon size={17} strokeWidth={2.1} className="pointer-events-none" />
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
