# Test suite — what this is and isn't

Run with `npm run test` (or `npx vitest run`).

## What these are

Real React component tests, using Vitest + React Testing Library + jsdom. They import and
mount the **actual shipped components** (`FirstVisitWelcomeCard`, `OnboardingTour`,
`AiOnboardingDialog`) — not copies of their logic. Real `useState`/`useEffect` run, real
`React.StrictMode` double-invoke behavior is exercised, real user interactions are simulated
(`@testing-library/user-event`), and real `AnimatePresence` exit transitions are waited for
rather than asserted around.

## What these are NOT

jsdom is a JavaScript implementation of DOM APIs, not a browser. These tests do **not**
exercise:
- Real layout, paint, or visual appearance — no screenshots are possible from this suite.
- Real audio. `tests/setup.ts` installs a minimal fake `SpeechSynthesis` so
  `useMascotVoice`'s own call sequence (voice selection, cancel-before-speak, event
  callbacks) can run without crashing — this proves the hook's logic, not actual sound.
- Real multi-tab/multi-window `sessionStorage` isolation, or the real `storage` event (which
  only fires in other tabs, not the one that made the change) — the one place this matters
  (`isTourClear`'s session flag) is tested via sequential renders standing in for navigation,
  not literal separate browser contexts.
- Real network conditions, real PWA/service-worker behavior, or real device safe-area insets.

## Relationship to the Node scripts in this repo's root

`test-first-visit-migration.mjs` and `test-phase1-3-fixes.mjs` (shipped in earlier phases)
copy logic verbatim from the source files and simulate it in plain Node, with no React or DOM
involved at all. They're cheaper and faster, but they cannot catch a bug that only shows up
from two real components interacting at runtime — which is exactly what happened in Phase 1.4
(see CHANGES.md "Defects found"). This suite is the upgrade those files' own comments said was
still missing. Both kinds of test still have value: the Node scripts are a quick sanity check
on pure logic, this suite is the one that actually exercises React.

## pdfUnlock.test.ts (added 2026-11-08)
Runs in the `node` environment (`// @vitest-environment node`). Real pdf.js decrypts real encrypted fixtures in `tests/fixtures/`;
only canvas rasterising is faked, because Node has no canvas. The browser rasteriser (`renderPageWithCanvas`) was verified
separately in headless Chromium (see TEST_REPORT.md Phase 3a), not by this file.

## mascotVoice.test.tsx / welcomeHero.test.tsx (added 2026-11-09)
Logic + component tests for `useMascotVoice` (voice ranking, gating, stale events, unmount cancel) and the first-visit hero
(content, personalisation, skip/save, mutual exclusion with WelcomeBackCard, voice on/off/replay/blocked/unsupported, StrictMode,
no repeat greeting after navigation, reduced motion). They use `tests/setup.ts`'s fake SpeechSynthesis — no audio. Written in a
sandbox without `node_modules`, so **never executed under Vitest yet**; real-Chromium evidence lives in `tools/welcome-hero-harness/`.
