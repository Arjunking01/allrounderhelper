import { useState } from 'react';
import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import { useFavoriteTools } from '@/hooks/useFavoriteTools';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clsx } from '@/lib/utils/clsx';

const BURST_ANGLES = [0, 60, 120, 180, 240, 300];

export function FavoriteToggle({ path }: { path: string }) {
  const { isFavorite, toggleFavorite } = useFavoriteTools();
  const reduceMotion = useReducedMotion();
  const favorite = isFavorite(path);
  const [burstKey, setBurstKey] = useState(0);

  function handleToggle() {
    const willFavorite = !favorite;
    toggleFavorite(path);
    if (willFavorite && !reduceMotion) {
      setBurstKey((k) => k + 1);
    }
  }

  return (
    <motion.button
      type="button"
      onClick={handleToggle}
      aria-pressed={favorite}
      aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
      whileTap={reduceMotion ? undefined : { scaleX: 1.18, scaleY: 0.84 }}
      transition={{ type: 'spring', stiffness: 520, damping: 24 }}
      className={clsx(
        'relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors shrink-0',
        favorite
          ? 'border-amber-400 bg-amber-400/12 text-amber-500'
          : 'border-navy-200 dark:border-white/10 text-navy-400 hover:border-amber-400 hover:text-amber-500'
      )}
    >
      {burstKey > 0 && !reduceMotion &&
        BURST_ANGLES.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <motion.span
              key={`${burstKey}-${deg}`}
              aria-hidden="true"
              initial={{ opacity: 1, x: 0, y: 0, scale: 0.9 }}
              animate={{
                opacity: 0,
                x: Math.cos(rad) * 18,
                y: Math.sin(rad) * 18,
                scale: 0.2,
              }}
              transition={{ duration: 0.42, ease: 'easeOut' }}
              className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-amber-400"
            />
          );
        })}
      <motion.span
        key={favorite ? 'fav' : 'unfav'}
        initial={reduceMotion ? undefined : { scale: favorite ? 0.65 : 1 }}
        animate={{ scale: favorite && !reduceMotion ? [0.65, 1.28, 0.95, 1] : 1 }}
        transition={{ duration: 0.32, ease: 'easeOut' }}
        className="flex items-center justify-center"
      >
        <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
      </motion.span>
    </motion.button>
  );
}
