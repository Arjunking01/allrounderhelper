import { describe, it, expect } from 'vitest';
import { rankForContext } from '@/features/affiliate/ranking';
import type { AffiliateProduct } from '@/features/affiliate/types';

const laptopStand: AffiliateProduct = {
  id: 1, name: 'Laptop Stand', category: 'laptop-accessories', description: 'raises the screen',
  recommendedFor: 'Study desks', indiaLink: 'x', usaLink: 'y',
};
const tracingPad: AffiliateProduct = {
  id: 2, name: 'Tracing Pad', category: 'drawing-materials', description: 'for tracing drawings',
  recommendedFor: 'Tracing and clean line art', indiaLink: 'x', usaLink: 'y',
};
const notebook: AffiliateProduct = {
  id: 3, name: 'Notebook', category: 'stationery', description: 'blank notebook',
  recommendedFor: 'Sketching and note-taking', indiaLink: 'x', usaLink: 'y',
};

describe('rankForContext', () => {
  it('"drawing" context ranks drawing-related items first', () => {
    const ranked = rankForContext([laptopStand, tracingPad, notebook], 'drawing');
    expect(ranked[0].id).toBe(tracingPad.id);
  });

  it('"home" context (no keywords by design) returns the original order unchanged', () => {
    const input = [laptopStand, tracingPad, notebook];
    expect(rankForContext(input, 'home')).toEqual(input);
  });

  it('a context with no matches anywhere still returns every product, not an empty list', () => {
    const ranked = rankForContext([laptopStand], 'focus');
    expect(ranked).toHaveLength(1);
  });

  it('does not mutate the input array', () => {
    const input = [laptopStand, tracingPad];
    const original = [...input];
    rankForContext(input, 'drawing');
    expect(input).toEqual(original);
  });
});
