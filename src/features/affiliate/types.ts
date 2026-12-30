/**
 * Types for the artistic.Aura recommendation feed, matched against the ACTUAL live response
 * from https://artisticaura001.vercel.app/data/recommendations.json (fetched and inspected
 * directly, not assumed from the earlier proposed schema). Real differences from that earlier
 * proposal, worth knowing before touching this file:
 *
 * - The feed is an object `{ schemaVersion, source, items: [...] }`, not a bare array.
 * - `id` is a number, not a string.
 * - `recommendedFor` is a single string, not `string[]`.
 * - There is NO image field anywhere in the current payload. The UI (AffiliateRecommendationBar)
 *   is built text/icon-only for exactly this reason — adding an `imageUrl` field here would be
 *   inventing a contract the producer doesn't actually expose.
 *
 * Since this is an external, unversioned-feeling feed with no contract guarantee, everything
 * here is treated as possibly-wrong at runtime — see parseFeed() in feedService.ts, which
 * validates rather than trusts this shape.
 */

export interface AffiliateProduct {
  id: number;
  name: string;
  category: string;
  description: string;
  recommendedFor: string;
  reviewSlug?: string;
  indiaLink: string;
  usaLink: string;
}

export interface AffiliateFeedPayload {
  schemaVersion: number;
  source: string;
  items: AffiliateProduct[];
}

export type AffiliateFeedStatus = 'loading' | 'ready' | 'empty' | 'error';

export interface AffiliateFeedResult {
  status: AffiliateFeedStatus;
  items: AffiliateProduct[];
  /** Present only when status is 'error' — a short, non-sensitive description for logging/UI, never a raw error object. */
  errorReason?: string;
  /** True if this result came from cache rather than a fresh fetch. */
  fromCache: boolean;
}

/** The app-side contexts recommendations can be requested for — intentionally a small, closed
 * set rather than a free-text string, so a typo can't silently produce an empty/irrelevant
 * result. Extend this list deliberately when adding a new placement. */
export type AffiliateContext = 'drawing' | 'academic' | 'focus' | 'document' | 'ai-assistant' | 'home';
