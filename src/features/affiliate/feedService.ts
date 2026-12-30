import type { AffiliateFeedPayload, AffiliateFeedResult, AffiliateProduct } from './types';

export const FEED_URL = 'https://artisticaura001.vercel.app/data/recommendations.json';
const CACHE_KEY = 'ar-affiliate-feed-cache';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — a product feed like this doesn't need to be fresher than that
const FETCH_TIMEOUT_MS = 8000;

interface CacheEntry {
  fetchedAt: number;
  payload: AffiliateFeedPayload;
}

function readCache(): CacheEntry | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEntry>;
    if (typeof parsed.fetchedAt !== 'number' || !parsed.payload || typeof parsed.payload !== 'object') return null;
    return parsed as CacheEntry;
  } catch {
    return null;
  }
}

function writeCache(payload: AffiliateFeedPayload) {
  try {
    const entry: CacheEntry = { fetchedAt: Date.now(), payload };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // best-effort — a quota failure here just means no cache, not a crash
  }
}

/**
 * Validates an unknown response body into a real AffiliateProduct[] — this feed has no
 * contract guarantee (see types.ts), so every field is checked rather than trusted. A record
 * missing any required field is dropped rather than included with a guessed/invented value.
 */
export function parseFeed(raw: unknown): AffiliateProduct[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as Record<string, unknown>).items)) return [];
  const items = (raw as { items: unknown[] }).items;
  const products: AffiliateProduct[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'number') continue;
    if (typeof r.name !== 'string' || !r.name.trim()) continue;
    if (typeof r.category !== 'string' || !r.category.trim()) continue;
    if (typeof r.indiaLink !== 'string' || !r.indiaLink.trim()) continue;
    if (typeof r.usaLink !== 'string' || !r.usaLink.trim()) continue;
    products.push({
      id: r.id,
      name: r.name,
      category: r.category,
      description: typeof r.description === 'string' ? r.description : '',
      recommendedFor: typeof r.recommendedFor === 'string' ? r.recommendedFor : '',
      reviewSlug: typeof r.reviewSlug === 'string' ? r.reviewSlug : undefined,
      indiaLink: r.indiaLink,
      usaLink: r.usaLink,
    });
  }
  return products;
}

function resultFrom(items: AffiliateProduct[], fromCache: boolean): AffiliateFeedResult {
  return { status: items.length > 0 ? 'ready' : 'empty', items, fromCache };
}

// Module-level, not component-level: every caller shares one in-flight request instead of
// each mounting component independently calling fetch (brief §7G). This is deliberate
// production behavior (one hung request means every caller waits on that same request, same
// as a real browser would dedupe), but it means a test that leaves a mocked fetch promise
// permanently unresolved will leak into later tests in the same file unless reset — hence
// the test-only escape hatch below.
let inFlight: Promise<AffiliateFeedResult> | null = null;

/** Test-only: resets the module-level in-flight dedup state. Never called from application
 *  code — only from tests/setup.ts's afterEach, so one test's still-pending mocked fetch
 *  can't leak into the next test's assertions. */
export function __resetAffiliateFeedInFlightForTests() {
  inFlight = null;
}

export async function fetchAffiliateFeed(options?: { forceRefresh?: boolean }): Promise<AffiliateFeedResult> {
  if (!options?.forceRefresh) {
    const cached = readCache();
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return resultFrom(cached.payload.items ?? [], true);
    }
  }

  if (inFlight) return inFlight;

  inFlight = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(FEED_URL, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw: unknown = await res.json();
      const items = parseFeed(raw);
      if (raw && typeof raw === 'object') writeCache(raw as AffiliateFeedPayload);
      return resultFrom(items, false);
    } catch (err) {
      // Stale-while-error: if we have ANY previously cached payload, even expired, prefer
      // serving it over a hard error — a feed outage shouldn't blank out recommendations
      // that were working five minutes ago.
      const stale = readCache();
      if (stale) return resultFrom(stale.payload.items ?? [], true);
      const reason = err instanceof Error ? err.message : 'unknown error';
      return { status: 'error', items: [], errorReason: reason, fromCache: false };
    } finally {
      clearTimeout(timeout);
    }
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}
