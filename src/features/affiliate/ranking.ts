import type { AffiliateContext, AffiliateProduct } from './types';

// Deliberately small and explicit rather than inferred from whatever categories happen to be
// in the feed today — a context's relevance should be a reviewed decision (brief §7E), not
// something that silently drifts if the producer renames a category.
const CONTEXT_KEYWORDS: Record<AffiliateContext, string[]> = {
  drawing: ['drawing', 'art', 'sketch', 'tracing', 'pencil', 'shading'],
  academic: ['academic', 'calculator', 'stationery', 'study', 'notebook'],
  focus: ['focus', 'study desk', 'desk', 'study'],
  document: ['document', 'notebook', 'paper', 'stationery'],
  'ai-assistant': ['productivity', 'desk', 'laptop'],
  home: [],
};

function score(product: AffiliateProduct, keywords: string[]): number {
  if (keywords.length === 0) return 0;
  const haystack = `${product.category} ${product.description} ${product.recommendedFor}`.toLowerCase();
  let hits = 0;
  for (const kw of keywords) if (haystack.includes(kw)) hits++;
  return hits;
}

/**
 * Ranks products for a given context. A context with no keyword matches anywhere in the
 * catalogue still returns the full list rather than nothing — with a small, real catalogue,
 * showing zero recommendations is worse than showing an unranked general one — but anything
 * that *does* match is always sorted ahead of what doesn't, so relevance is never ignored
 * when it exists. "home" has no keywords by design (brief §7E lists it as a general area, not
 * tied to one tool) and returns the catalogue in its original order.
 */
export function rankForContext(products: AffiliateProduct[], context: AffiliateContext): AffiliateProduct[] {
  const keywords = CONTEXT_KEYWORDS[context];
  if (keywords.length === 0) return products;
  return [...products].sort((a, b) => score(b, keywords) - score(a, keywords));
}
