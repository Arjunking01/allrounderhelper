import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { usePreferencesStore } from '@/lib/store/preferences';
import { __recomputeFirstVisitSeenForTests } from '@/lib/store/firstVisitSeen';
import { useOnboardingTourStore } from '@/lib/store/onboardingTour';
import { __resetAffiliateFeedInFlightForTests } from '@/features/affiliate/feedService';

afterEach(() => {
  // Node-environment test files (e.g. pdfUnlock.test.ts, `@vitest-environment node`) have no DOM to reset.
  if (typeof window === 'undefined') return;
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  __resetAffiliateFeedInFlightForTests();
  // The preferences store is a module-level singleton (Zustand) — clearing localStorage
  // doesn't revert its already-hydrated in-memory state, so it's reset explicitly here to
  // the same defaults src/lib/store/preferences.ts ships, keeping tests independent.
  usePreferencesStore.setState({
    accent: 'electric',
    reduceMotion: false,
    displayName: '',
    uiSoundEnabled: true,
    uiSoundVolume: 0.5,
    voiceEnabled: true,
  });
  // Same reasoning as above, for the first-visit-seen store: recompute against the
  // localStorage just cleared two lines up, so the next test starts from a genuinely fresh
  // ("never visited") baseline rather than whatever the previous test last left in memory.
  // A test that needs a specific starting point (existing user, already-seen, etc.) seeds
  // localStorage in its own body and calls __recomputeFirstVisitSeenForTests() itself, same as
  // tests that call usePreferencesStore.setState() directly rather than relying on this reset.
  __recomputeFirstVisitSeenForTests();
  // Purely in-memory UI state (never persisted — see onboardingTour.ts) — reset directly.
  useOnboardingTourStore.setState({ isOpen: false });
});

// jsdom doesn't implement matchMedia at all — osPrefersReducedMotion() (useReducedMotion.ts)
// would throw without this. Defaults to "no preference"; individual tests override per-case.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

// jsdom doesn't implement scrollIntoView (SettingsPage's #mascot-voice hash handler calls it).
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

// jsdom has no SpeechSynthesis implementation at all. This is a minimal fake — enough to
// exercise useMascotVoice's own logic (voice selection, cancel-before-speak, event callbacks,
// enabled/disabled gating) under real React effects, but it is NOT real speech synthesis: no
// audio is produced or could be produced in this environment. Tests that rely on this call it
// out explicitly as testing useMascotVoice's logic, not actual audio.
class FakeSpeechSynthesisUtterance extends EventTarget {
  text: string;
  voice: unknown = null;
  rate = 1;
  pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    super();
    this.text = text;
  }
}

function makeFakeSpeechSynthesis() {
  let voices: { name: string; lang: string }[] = [];
  const listeners = new Set<() => void>();
  return {
    getVoices: () => voices,
    speak: vi.fn((utterance: FakeSpeechSynthesisUtterance) => {
      utterance.onstart?.();
    }),
    cancel: vi.fn(),
    addEventListener: (type: string, cb: () => void) => {
      if (type === 'voiceschanged') listeners.add(cb);
    },
    removeEventListener: (type: string, cb: () => void) => {
      if (type === 'voiceschanged') listeners.delete(cb);
    },
    // Test helper, not part of the real API — lets a test simulate the browser's async
    // voice-list population.
    __setVoices(next: { name: string; lang: string }[]) {
      voices = next;
      listeners.forEach((cb) => cb());
    },
  };
}

if (typeof window !== 'undefined' && !('speechSynthesis' in window)) {
  Object.defineProperty(window, 'speechSynthesis', {
    value: makeFakeSpeechSynthesis(),
    writable: true,
    configurable: true,
  });
  // @ts-expect-error — test-only global, not the real browser constructor
  window.SpeechSynthesisUtterance = FakeSpeechSynthesisUtterance;
}

// jsdom does not implement Element.prototype.scrollTo (or scrollIntoView) — both are real,
// standard DOM methods, just not ones jsdom renders anything for. Needed by any component that
// auto-scrolls a ref (e.g. AiAssistantPage's scroll-to-bottom-on-new-message effect); without
// this, merely rendering such a component throws. A no-op is the right behavior here, not a
// real implementation — jsdom has no layout engine, so there is no real scroll position to
// compute in the first place.
if (typeof Element !== 'undefined') {
  if (typeof Element.prototype.scrollTo !== 'function') Element.prototype.scrollTo = () => {};
  if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => {};
}

// jsdom 27 implements Blob (size, slice) and File but, as of this version, does not implement
// Blob.prototype.arrayBuffer()/.text()/.stream() — a long-standing, documented jsdom gap, not a
// missing feature in any real browser. UnlockPdfPage.tsx correctly calls the standard
// `file.arrayBuffer()`; this polyfill exists only so that call doesn't throw under jsdom.
//
// It is built on jsdom's own FileReader.readAsArrayBuffer (which IS implemented), rather than
// reaching into Blob's private internals, so empty blobs, non-empty blobs, File instances and
// the result of .slice() all go through the same byte-handling jsdom already tests itself.
//
// Test-only: this file is Vitest's `setupFiles` entry (see vitest.config.ts) and is never
// imported by vite.config.ts or any production source file, so this never reaches the app
// bundle or mutates a real browser's Blob.prototype.
if (typeof Blob !== 'undefined' && typeof Blob.prototype.arrayBuffer !== 'function') {
  Blob.prototype.arrayBuffer = function polyfilledArrayBuffer(this: Blob): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error ?? new Error('Blob.arrayBuffer polyfill: FileReader failed'));
      reader.readAsArrayBuffer(this);
    });
  };
}

// jsdom 27 does not implement URL.createObjectURL/revokeObjectURL at all (not a stub that
// throws — the methods are simply undefined) — another long-standing, documented jsdom gap,
// not a missing browser feature. AttachmentBar.tsx correctly calls the standard
// `URL.createObjectURL(file)` for an image's preview thumbnail; this exists only so that call
// doesn't throw under jsdom. A counter-based fake blob: URL is enough for tests that only need
// a stable, distinct string per call (no test needs the URL to actually resolve to real image
// bytes) — revokeObjectURL is a no-op, matching real behavior from the caller's perspective.
//
// Test-only, same scoping as the Blob polyfill above: never reaches the app bundle.
if (typeof URL !== 'undefined' && typeof URL.createObjectURL !== 'function') {
  let objectUrlCounter = 0;
  URL.createObjectURL = () => `blob:http://localhost/polyfilled-${++objectUrlCounter}`;
  URL.revokeObjectURL = () => {};
}
