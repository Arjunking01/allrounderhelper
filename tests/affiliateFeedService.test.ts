import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchAffiliateFeed, parseFeed, FEED_URL } from '@/features/affiliate/feedService';

// These mock the network entirely — they test this app's consumer logic (parsing,
// validation, caching, fallback), not the live artistic.Aura endpoint itself. The live feed
// was fetched and inspected once, directly, outside this test suite, to confirm what real
// shape to validate against (see types.ts's header comment) — these tests don't re-hit it.

const validPayload = {
  schemaVersion: 1,
  source: 'artistic.Aura data/products.json (curated subset)',
  items: [
    { id: 1, name: 'Laptop Stand', category: 'laptop-accessories', description: 'desc', recommendedFor: 'Study desks', reviewSlug: 'laptop-stand', indiaLink: 'https://link.amazon/a', usaLink: 'https://amzn.to/b' },
  ],
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('parseFeed — validation against the real observed shape', () => {
  it('accepts a valid record', () => {
    expect(parseFeed(validPayload)).toHaveLength(1);
  });

  it('drops a record missing a required field (name)', () => {
    const bad = { items: [{ id: 2, category: 'drawing', indiaLink: 'x', usaLink: 'y' }] };
    expect(parseFeed(bad)).toHaveLength(0);
  });

  it('drops a record missing indiaLink', () => {
    const bad = { items: [{ id: 3, name: 'X', category: 'drawing', usaLink: 'y' }] };
    expect(parseFeed(bad)).toHaveLength(0);
  });

  it('drops a record missing usaLink', () => {
    const bad = { items: [{ id: 4, name: 'X', category: 'drawing', indiaLink: 'x' }] };
    expect(parseFeed(bad)).toHaveLength(0);
  });

  it('defaults missing optional fields (description, recommendedFor, reviewSlug) rather than dropping the record', () => {
    const minimal = { items: [{ id: 5, name: 'X', category: 'drawing', indiaLink: 'x', usaLink: 'y' }] };
    const result = parseFeed(minimal);
    expect(result).toHaveLength(1);
    expect(result[0].description).toBe('');
    expect(result[0].recommendedFor).toBe('');
    expect(result[0].reviewSlug).toBeUndefined();
  });

  it('returns empty for a non-object / missing items / malformed JSON shape', () => {
    expect(parseFeed(null)).toHaveLength(0);
    expect(parseFeed('a string')).toHaveLength(0);
    expect(parseFeed({ notItems: [] })).toHaveLength(0);
    expect(parseFeed({ items: 'not an array' })).toHaveLength(0);
  });

  it('a mixed batch keeps only the valid records, not all-or-nothing', () => {
    const mixed = { items: [validPayload.items[0], { id: 99, name: 'Bad' /* missing links */ }] };
    expect(parseFeed(mixed)).toHaveLength(1);
  });
});

describe('fetchAffiliateFeed — HTTP and network behavior', () => {
  it('a valid 200 response returns status "ready" with parsed items', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => validPayload });
    const result = await fetchAffiliateFeed({ forceRefresh: true });
    expect(result.status).toBe('ready');
    expect(result.items).toHaveLength(1);
    expect(result.fromCache).toBe(false);
  });

  it('an empty items array returns status "empty", not "error"', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => ({ items: [] }) });
    const result = await fetchAffiliateFeed({ forceRefresh: true });
    expect(result.status).toBe('empty');
  });

  it('a non-2xx HTTP status (e.g. 404, matching the previously-reported state) is reported as "error" when no cache exists', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) });
    const result = await fetchAffiliateFeed({ forceRefresh: true });
    expect(result.status).toBe('error');
    expect(result.errorReason).toContain('404');
  });

  it('invalid JSON (json() throws) is reported as "error" when no cache exists', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => { throw new SyntaxError('bad json'); } });
    const result = await fetchAffiliateFeed({ forceRefresh: true });
    expect(result.status).toBe('error');
  });

  it('a network rejection is reported as "error" when no cache exists', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const result = await fetchAffiliateFeed({ forceRefresh: true });
    expect(result.status).toBe('error');
  });

  it('a fresh cache entry is served without calling fetch again', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => validPayload });
    await fetchAffiliateFeed({ forceRefresh: true });
    expect(fetch).toHaveBeenCalledTimes(1);

    const second = await fetchAffiliateFeed(); // no forceRefresh — should hit cache
    expect(fetch).toHaveBeenCalledTimes(1); // still 1, not 2
    expect(second.fromCache).toBe(true);
    expect(second.items).toHaveLength(1);
  });

  it('on failure, a STALE cache (even expired) is served instead of a hard error', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => validPayload });
    await fetchAffiliateFeed({ forceRefresh: true });

    (fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const result = await fetchAffiliateFeed({ forceRefresh: true }); // force past the fresh-cache short-circuit, into the failing fetch path
    expect(result.status).toBe('ready'); // stale fallback, not "error"
    expect(result.fromCache).toBe(true);
    expect(result.items).toHaveLength(1);
  });

  it('calls the real documented FEED_URL, not a placeholder', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => validPayload });
    await fetchAffiliateFeed({ forceRefresh: true });
    expect(fetch).toHaveBeenCalledWith(FEED_URL, expect.anything());
    expect(FEED_URL).toBe('https://artisticaura001.vercel.app/data/recommendations.json');
  });
});
