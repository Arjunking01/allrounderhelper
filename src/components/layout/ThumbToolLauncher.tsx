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

/**
 * Mobile-first compact icon-only section-wise tool launcher.
 * Triggered by holding or dragging up from the center AI button in FloatingBottomNav.
 * Displays all 40+ tools as small icon-only tiles grouped by section so the user can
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
          className="fixed inset-0 z-[85] flex flex-col justify-end px-2.5 pb-[76px] sm:items-center sm:px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick thumb tool launcher"
        >
          {/* Dimmed frosted backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-navy-950/55 backdrop-blur-md"
          />

          {/* Compact floating glass sheet */}
          <motion.div
            initial={reduceMotion ? undefined : { opacity: 0, y: 28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="relative z-10 w-full max-w-[540px] max-h-[78dvh] overflow-y-auto rounded-[24px] border border-white/25 bg-white/92 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.4)] backdrop-blur-2xl dark:border-white/14 dark:bg-[#0c111f]/94"
          >
            {/* Floating active-tool pill (shows name ONLY for the currently hovered/scrubbed icon) */}
            <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <Sparkles size={13} className="shrink-0 text-[#168cff]" />
                {hoveredItem ? (
                  <span className="truncate rounded-full bg-[#0878ed] px-2.5 py-0.5 text-[11.5px] font-semibold text-white shadow-sm">
                    {hoveredItem.item.title}
                    <span className="ml-1.5 font-normal opacity-80">· {hoveredItem.sectionLabel}</span>
                  </span>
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
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-navy-200/80 bg-white/80 text-navy-600 hover:text-navy-900 dark:border-white/12 dark:bg-white/8 dark:text-[#b7bfd3]"
              >
                <X size={14} />
              </button>
            </div>

            {/* Section-wise compact icon-only grids */}
            <div className="space-y-2.5">
              {grouped.map((group) => (
                <div key={group.section}>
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
                          className={clsx(
                            'flex h-10 w-full items-center justify-center rounded-[12px] border transition-transform duration-150 select-none touch-none',
                            group.accentBg,
                            group.accentText,
                            isHovered && 'scale-125 z-20 ring-2 ring-[#168cff] bg-[#0878ed] text-white shadow-[0_6px_18px_rgba(8,120,237,0.45)]'
                          )}
                        >
                          <Icon size={17} strokeWidth={2.1} className="pointer-events-none" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
