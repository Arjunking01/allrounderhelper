import { useCallback, useEffect, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { fetchAffiliateFeed } from './feedService';
import { rankForContext } from './ranking';
import type { AffiliateContext, AffiliateFeedStatus, AffiliateProduct } from './types';

const DISMISSED_KEY = 'ar-affiliate-dismissed';

export interface AffiliateRecommendationsState {
  status: AffiliateFeedStatus;
  /** Already ranked for `context` and filtered to exclude dismissed items, capped at `limit`. */
  items: AffiliateProduct[];
  dismiss: (id: number) => void;
}

/**
 * Fetches once via the shared, cached feedService (never a per-component fetch — brief §7G),
 * ranks for the given context, and removes anything the visitor has already dismissed.
 * Dismissal is global across contexts and persists across sessions: a product dismissed on
 * one page won't reappear elsewhere either, which is the simpler and less surprising behavior
 * for a small catalogue like this one.
 */
export function useAffiliateRecommendations(context: AffiliateContext, limit = 3): AffiliateRecommendationsState {
  const [status, setStatus] = useState<AffiliateFeedStatus>('loading');
  const [items, setItems] = useState<AffiliateProduct[]>([]);
  const [dismissedIds, setDismissedIds] = useLocalStorage<number[]>(DISMISSED_KEY, []);

  useEffect(() => {
    let cancelled = false;
    fetchAffiliateFeed().then((result) => {
      if (cancelled) return;
      setStatus(result.status);
      setItems(result.items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    },
    [setDismissedIds]
  );

  const visible = rankForContext(items, context)
    .filter((p) => !dismissedIds.includes(p.id))
    .slice(0, limit);

  return { status, items: visible, dismiss };
}
