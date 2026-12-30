import { X, ExternalLink, ShoppingBag } from 'lucide-react';
import { useAffiliateRecommendations } from './useAffiliateRecommendations';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { AffiliateContext } from './types';

/**
 * Compact, text/icon-only recommendation row (the live feed has no image field — see
 * types.ts — so this deliberately isn't a photo-card layout, which would require inventing
 * images the producer doesn't provide). Renders nothing while loading, on error, or when
 * empty — a broken or still-loading affiliate feed should never be visually alarming or leave
 * a half-built card on screen; silently showing nothing is the safest degrade (brief §7G).
 *
 * Both regional links are shown rather than guessed at: this app has no existing
 * region-detection mechanism, and guessing one risks sending a visitor to the wrong store —
 * showing both and letting them pick is honest about what's actually known.
 */
export function AffiliateRecommendationBar({ context }: { context: AffiliateContext }) {
  const { status, items, dismiss } = useAffiliateRecommendations(context);
  const reduceMotion = useReducedMotion();

  if (status !== 'ready' || items.length === 0) return null;

  return (
    <section aria-label="Affiliate recommendations" className="mx-auto max-w-6xl px-4 sm:px-6 pb-8">
      <div className="flex items-center gap-1.5 mb-2 text-[11px] font-medium text-navy-400 dark:text-ink-500">
        <ShoppingBag size={12} aria-hidden="true" />
        <span>Affiliate recommendations — we may earn a commission</span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: 'thin' }}>
        {items.map((product) => (
          <div
            key={product.id}
            className={`relative shrink-0 w-64 rounded-2xl glass-panel p-3.5 ${reduceMotion ? '' : 'transition-transform hover:-translate-y-0.5'}`}
          >
            <button
              onClick={() => dismiss(product.id)}
              aria-label={`Dismiss ${product.name} recommendation`}
              className="absolute top-2 right-2 rounded-lg p-1 text-navy-400 hover:text-navy-600 dark:text-ink-500 dark:hover:text-ink-300"
            >
              <X size={13} />
            </button>
            <p className="text-sm font-semibold text-navy-900 dark:text-ink-100 pr-5 truncate">{product.name}</p>
            {product.recommendedFor && (
              <p className="mt-0.5 text-[11px] text-navy-500 dark:text-ink-400 line-clamp-2">{product.recommendedFor}</p>
            )}
            <div className="mt-2.5 flex gap-2">
              <a
                href={product.indiaLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="inline-flex items-center gap-1 text-xs font-semibold text-electric-600 dark:text-electric-400 hover:underline"
              >
                India <ExternalLink size={11} />
              </a>
              <a
                href={product.usaLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="inline-flex items-center gap-1 text-xs font-semibold text-electric-600 dark:text-electric-400 hover:underline"
              >
                US <ExternalLink size={11} />
              </a>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
