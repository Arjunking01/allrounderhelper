# ALLROUNDER HELPER — test report

Run from the repository root (after `npm install`):

```
npm run typecheck   # tsc -b  — also typechecks tests/ via tsconfig.test.json
npm run build        # tsc -b && vite build
npm run lint          # oxlint
npm run test           # vitest run
```

(Note: `typecheck` isn't a separate script in package.json — it runs as the first half of
`npm run build`. Run `npx tsc -b` directly for a typecheck-only pass.)

## Current results (2026-11-15) — supersedes the counts further below

Since 2026-11-14: M1 integration-certified at the real `buildProviderMessages` boundary (5 new
tests, `attachmentRetryIntegration.test.ts`) and M2 component-tested against the real
`AttachmentBar.tsx` (5 new tests, `attachmentBarSameSession.test.tsx`, plus 1 cross-conversation
test added to `attachmentPersistence.test.ts`). Found and fixed another test-only jsdom gap
(`URL.createObjectURL` unimplemented) the same way as the earlier `Blob.arrayBuffer()` one. Full
suite re-run 3 times after these additions specifically to rule out flakiness in the new
`FileReader`-timing-dependent tests — clean all 3 times. Current Vitest count: **167/167** (was
156/156). See PHASE_9_LEDGER.md for the scenario-by-scenario M1/M2 results table and
KNOWN_ISSUES.md #32-33 for what remains genuinely unverified (the full-page UI click-through).

## Previous results (2026-11-12) — superseded above

Since 2026-11-10: added one regression test (unmount-during-processing for `UnlockPdfPage`,
closing Phase 3a certification item #16), empirically resolved the PHASE_STATUS.md/TEST_REPORT.md
contradiction about `UnlockPdfPage.tsx`'s TypeScript/Vitest/build coverage (see CHANGELOG.md —
proved with a deliberate-error injection, not inferred from config), ran `npm audit` and fixed the
critical DOMPurify XSS issue (non-breaking fix only), caught and fixed a real regression that same
fix introduced (`pdfjs-dist` bumped to an incompatible minor version, breaking real PDF export —
pinned back to the known-good exact version), and drove the real `/document-tools/unlock-pdf` page
in real Chromium with real encrypted fixtures for the first time (success, wrong password, and
owner-restriction refusal all confirmed). Current Vitest count: **144/144** (was 143/143).

| Check | Result |
|---|---|
| `npm ci` | PASS |
| `npx tsc -b` | PASS — including `UnlockPdfPage.tsx`, confirmed by deliberate-error injection |
| `npm run typecheck:api` | PASS |
| `npm test` (Vitest) | **144/144 PASS** (12 test files) |
| `npm run lint` (oxlint) | PASS — 0 errors, 9 pre-existing warnings |
| `npm run build` | PASS — `UnlockPdfPage` confirmed as its own real chunk in `dist/assets/` |
| `npm audit` | 21 → 11 vulnerabilities (critical DOMPurify XSS fixed; 11 remaining all require breaking changes, deliberately deferred — see KNOWN_ISSUES.md #28-29) |

## Previous results (2026-11-10)

All six commands actually executed in this environment (`npm ci`, `npx tsc -b`,
`npm run typecheck:api`, `npm test`, `npm run lint`, `npm run build`), not simulated or carried
forward from an earlier session:

| Check | Result |
|---|---|
| `npm ci` | PASS — 710 packages, clean install from the lockfile |
| `npx tsc -b` | PASS — no errors |
| `npm run typecheck:api` | PASS — no errors |
| `npm test` (Vitest) | **143/143 PASS** (12 test files) |
| `npm run lint` (oxlint) | PASS — 0 errors, 9 warnings, all pre-existing and unrelated (harness stub files, one intentional control-char regex in `src/lib/markdown.ts`) |
| `npm run build` | PASS — production build + PWA service worker (301 precache entries); manifest name confirmed exactly `"ALLROUNDER HELPER"` |

This run started from a genuine 129/137 baseline (7 failures traced to a jsdom gap —
`Blob.prototype.arrayBuffer()` not implemented in jsdom 27 — and 1 to a test-seed format bug),
fixed all 8, found and fixed one real production bug along the way (PDF unlock's downloaded
filename), then did further architectural work (decoupling the old OnboardingTour from the
mascot hero; fixing a real Ask AI floating-button overlap) that required rewriting 4 existing
test files and adding a new one (`firstVisitAskAiSync.test.tsx`, 6 tests). See CHANGELOG.md's
2026-11-10 entry for the full account of each defect and fix.

**Real Chromium verification** (system Playwright + Chromium against the actual built app via
`vite preview` — not the isolated `tools/welcome-hero-harness`): 320×568, 360×640, 390×844,
1280×800, light and dark themes. Confirmed: fresh-visitor hero appears immediately with no tour
blocking it; no Ask AI/CTA overlap at the smallest viewports; floating Ask AI correctly returns
after the hero is dismissed (both via "Let's get started" and "Skip for now"); Settings' "Show
app tour" opens the real tour, which closes via its Skip button or Escape. **Not verified**: the
full viewport matrix beyond these four sizes, real device audio (`Real audio: NOT VERIFIED`),
and anything requiring an actual production deployment.

## Results as of the 2026-11-09 handoff (historical — see above for current numbers)

| Check | Result | Evidence type |
|---|---|---|
| `tsc -b` | PASS | Static typecheck, whole project incl. tests |
| `npm run build` | PASS | Real production build + PWA service-worker generation |
| `oxlint` | PASS (1 pre-existing, unrelated warning in `src/lib/markdown.ts`, present before any of this phase's work) | Static lint |
| `npm run test` | **42/42 PASS** | Real React component tests + service/logic unit tests (Vitest + React Testing Library + jsdom) |

## What `npm run test` actually covers (42 tests, 7 files)

- `tests/firstVisitWelcome.test.tsx` (6) — tour-gating + existing-user migration logic, a real
  name-save interaction (typed input → real preferences store write →
  `AnimatePresence` exit transition actually awaited), and a `React.StrictMode` check that
  speech fires exactly once under real double-invoke.
- `tests/tourDismissalIntegration.test.tsx` (3) — `OnboardingTour` and `FirstVisitWelcomeCard`
  mounted together, real click interactions, both the "don't show again" checked and
  unchecked dismissal paths.
- `tests/aiOnboardingDialog.test.tsx` (3) — shows when no name is known, silently skips itself
  when one already is, Skip doesn't set a name.
- `tests/lifecycleScenarios.test.tsx` (6, new this phase) — a **real route change** (not a
  reasoned-about remount: an actual `<Link>` click navigating from a non-home route to `/`
  inside a `<Routes>` tree), a **real reload simulation** (full `unmount()` then a fresh
  `render()` against the same persisted storage, for both a migrated-existing visitor and a
  still-eligible new one), and **three genuinely-throwing storage mocks**
  (`localStorage.getItem`, `localStorage.setItem`, and a `sessionStorage`-only throw) —
  confirming the app doesn't crash and, for the OnboardingTour case, that the dialog still
  visually closes even when persisting that fact fails.

- `tests/lifecycleScenarios.test.tsx` (6, new in Phase 1.5) — a real `<Link>`-driven route
  change (not a reasoned-about remount), a real reload simulation (`unmount()` then a fresh
  `render()` against the same persisted storage), and three genuinely-throwing storage mocks.
- `tests/affiliateFeedService.test.ts` (15, new in Phase 2) — `parseFeed`'s validation against
  the real observed feed shape (drops records missing required fields, keeps valid ones from a
  mixed batch, defaults missing optional fields), and `fetchAffiliateFeed`'s HTTP/network
  behavior: 200/empty/404/invalid-JSON/network-rejection, cache-hit avoiding a second fetch,
  and stale-cache-on-error fallback. All against a mocked `fetch` — these test this app's
  consumer logic, not the live endpoint (which was fetched once, directly, outside the test
  suite, to confirm the real shape to validate against).
- `tests/affiliateRanking.test.ts` (4, new in Phase 2) — context-based ranking, including that
  "home" (no keywords by design) preserves original order and a context with zero catalogue
  matches still returns every product rather than nothing.
- `tests/AffiliateRecommendationBar.test.tsx` (5, new in Phase 2) — real component mount:
  renders nothing while loading/empty/on error, shows both regional links unmodified once
  ready, and dismissal actually removes the item and persists.

See `tests/README.md` for exactly what jsdom-based testing does and doesn't prove (no real
layout/paint, no real audio, no real cross-tab storage events).

## Known limitations (unchanged from Phase 1.4, re-confirmed, not re-tested this round)

No browser-automation tool is connected to this session (confirmed via `tool_search`, not
assumed), no CDN for Playwright's Chromium is reachable from this sandbox's network
allow-list, and no system Chromium package is installable (`chromium-browser` on this base
image is a snap stub with no real binary). Anything requiring an actual rendered browser —
screenshots, real audio playback, real touch/keyboard interaction — remains UNVERIFIED.


---

## Phase 3a — Unlock PDF (2026-11-08) — evidence, with verification levels kept separate

**Provenance caveat for the table at the top of this file:** the `tsc -b` / build / oxlint / "42/42" results above were recorded
in the earlier handoff session that had npm access. They were **not re-run** in the 2026-11-08 session: there is no network and
`vite`, `vitest`, `react-router-dom`, `zustand`, `oxlint`, `jsdom` and `@types/react` are not installed (only `react`, `pdf-lib`,
`pdfjs-dist`, `typescript`, `esbuild`, Playwright/Chromium were available offline). Treat those results as historical until re-run.
Test count after this phase should be 42 + 15 = 57 under Vitest — **unverified**.

| # | Objective | Method | Result | Evidence | Remaining limitation |
|---|---|---|---|---|---|
| 1 | Unprotected PDF is reported as nothing-to-unlock | Real Chromium 153 (Playwright), real pdf.js + pdf-lib, source bundled with esbuild | PASS | status `not-encrypted`, no file | — |
| 2 | Correct password unlocks AES-256, AES-128, RC4-128 fixtures (multipage, 3 pages) | same | PASS | status `unlocked`, 3 pages; output checked **independently** with `qpdf --check` ("File is not encrypted") and `pdfinfo` (Pages: 3) | fixtures made with qpdf; not every real-world producer/encryption variant tested |
| 3 | Wrong password rejected; missing password prompts | same | PASS | `wrong-password` / `password-required`, no bytes | single attempt only by design — no retry loop exists |
| 4 | Corrupt file rejected | same | PASS | `invalid` | — |
| 5 | Owner-restricted PDFs refused (empty-user and user-password variants) | same | PASS | `restricted`, no bytes; wrong password on restricted file still `wrong-password` | policy choice, see KNOWN_ISSUES.md |
| 6 | Export fidelity | pdftoppm @50dpi of unlocked page 1 vs original page 1 | PASS (same size 414×585; mean abs pixel diff 1.48/255; dark pixels 516 vs 513) | image diff | JPEG q=0.92 re-encode: not pixel-identical; text not selectable |
| 7 | pdf-lib `ignoreEncryption` is unusable for unlocking | Node probe + `pdftotext`/`qpdf` | CONFIRMED | pdftotext: "Unknown compression method in flate stream" ×3 on a file pdf-lib saved without error | why that route is forbidden in `pdfUnlock.ts` |
| 8 | Password never appears in results/messages | assertion over JSON of every result | PASS | `leaked:false` in browser run + test | storage/logging elsewhere in the page not runtime-verified |
| 9 | `tests/pdfUnlock.test.ts` (15 tests) | executed under Node through a minimal `vitest` shim (esbuild alias), real pdf.js decrypting, canvas rasteriser faked | PASS 15/15 | run log; **mutation control:** disabling the permission check made 2 tests FAIL, then source restored | **Not run under real Vitest.** Browser rasterising covered by #1–#6, not by this file |
| 10 | Strict typecheck of `pdfUnlock.ts` | `tsc` 6.0.3, strict, bundler resolution, pdf-lib types | PASS | exit 0 | `UnlockPdfPage.tsx`, registry/App edits **not typechecked** (no react types offline) |
| 11 | UI page behaviour (render, password form, a11y, mobile) | — | **UNVERIFIED** | — | needs real build + browser |

Verification levels reached for Phase 3a: unit-ish tested (shim), typechecked (logic file only), **real-browser verified for the
logic**, source-reviewed for the UI. Not reached: component-tested, build-verified, device-verified, production-verified.
2026-11-08 also: the sandbox's Playwright Chromium contradicts the older note below that no browser could be run here — a browser
exists now, but the *application* still cannot be built offline, so full-app browser testing remains BLOCKED.

**Caught during review (not by a test run):** `tests/setup.ts` used `window` unguarded, which would have crashed *every* node-environment
test at setup — including the new `pdfUnlock.test.ts` — under real Vitest, a failure the Node shim could not reveal. `setup.ts` now guards
its DOM-only parts with `typeof window/Element !== 'undefined'`. **This edit has not been executed under Vitest** (not installable here);
if `npm test` fails at setup, look here first. A second unverified assumption: `pdfjs-dist/legacy/build/pdf.mjs` loads under Vitest/Node
(it did under plain Node; it needs its optional `@napi-rs/canvas` dependency for the `DOMMatrix` polyfill).

## Handoff archive verification (2026-11-08, `allrounder-helper-complete-source-handoff-phase3a.zip`)
(Hash is reported in the delivery message, not here — a file cannot contain the hash of the archive that contains it.)
| Step | Result |
|---|---|
| `unzip -t` integrity | PASS (no errors) |
| Extract to fresh dir, `diff -r` against working tree | PASS (identical) |
| Credential-pattern scan (AIza…/sk-…/gsk_…) over extracted tree | PASS (no matches) — a pattern scan, not a full secret audit |
| `npm ci` | **BLOCKED** — no network (`npm` errored; registry unreachable) |
| `tsc -b` | **BLOCKED/NOT MEANINGFUL** — fails with 5× TS2688 (type packages such as `vite/client` absent because nothing could be installed) |
| `oxlint` | **BLOCKED** — not installed |
| `vite build` | **BLOCKED** — vite not installed |
| Tests | Only `pdfUnlock.test.ts` runnable (Node shim): 15/15 PASS on the extracted copy. The other 7 files / 42 tests: not run |
Not a final release: it is a handoff checkpoint.


## Phase 3a verification & hardening pass (2026-11-08, later session) — newly executed evidence

Environment: sandbox with NO network (GitHub and registry.npmjs.org unreachable) — `npm ci` timed out, so the project's own
toolchain (Vitest, vite, tsc -b, oxlint) could NOT be run. Used instead: globally installed pdf-lib 1.17.1, pdfjs-dist 6.2.108
(satisfies `^6.1.200`), TypeScript 6.0.3, tsx, qpdf 11.9.0, esbuild, Playwright Chromium. Levels are kept separate:

| Check | Level | Result |
|---|---|---|
| Archive SHA-256 / zip integrity / entries | Executed | `cb262490…5452` matches; integrity OK; 413 entries, 357 files |
| `pdfUnlock.ts` strict `tsc --noEmit` (isolated, bundler resolution, noUnused*) | Executed | PASS |
| `tests/pdfUnlock.test.ts` (30 cases) run through a **minimal Vitest-API stand-in under tsx** with REAL pdf.js decryption of REAL fixtures (only the canvas rasteriser faked) | Executed, **NOT real Vitest** | 30 passed, 0 failed |
| Mutation A (permission check always true) | Executed | 4 tests FAIL (policy is genuinely guarded) |
| Mutation B (restricted gate removed from flow) | Executed | 2 tests FAIL |
| Mutation C (hidden second password guess added) | Executed | 1 test FAILS (one-attempt guarantee is guarded) |
| Restored file byte-identical to pre-mutation; suite back to 30/30 | Executed | PASS |
| Headless Chromium, REAL `renderPageWithCanvas` + real pdf.js on all fixtures (harness bundled with esbuild; not the app UI) | Executed | see below |

Chromium results (output reopened WITHOUT a password in pdf.js, page 1 rendered, dark pixels counted, text layer inspected):
- aes128 / aes256 / rc4_128 (`userpw`) and owner_only (empty user pw): `unlocked`, 3 pages, reopen 3 pages, not encrypted, 1078 dark pixels on page 1 (non-blank, identical across encryptions), **0 text items** (confirms text is not selectable — documented limitation is real), ~68.6 KB.
- Wrong password -> `wrong-password`; none -> `password-required`; corrupt -> `invalid`; restricted_userpw + correct password -> `restricted`, no bytes; plain -> `not-encrypted`.
- 120-page AES-256: `unlocked`, 120 pages, scale auto-reduced to 1.579, reopened 120 pages, ~2.0 MB, ~2.5 s.
- 20000x20000 pt page: `too-large` / `page-size`, no bytes, nothing rendered.

NOT executed (still UNVERIFIED): real `npm ci`; `npx tsc -b`; `npm run typecheck:api`; real Vitest (all 72 expected tests = 42 + 30; the setup.ts node-guard is still unproven under Vitest);
`npm run lint`; `npm run build`; ANY render of `UnlockPdfPage` (drag/drop, keyboard, screen reader, mobile layout, double-submit, exception recovery);
Phase 9 M1–M7; real audio; GitHub reconciliation; Phase 3b; affiliate placements; security/a11y audits.
The UI fixes in `UnlockPdfPage.tsx` were made from code review of the `attempt()` defect (an exception from `getPdfjs()`/pdf.js escaped a try/finally with no catch,
leaving the page in `processing` forever) and are **unproven until the page is rendered**.


## Phase 3a certification pass (2026-11-08, third session) — numbered evidence

Environment unchanged: NO network (second single attempt: GitHub unresolvable; npm registry no response). Therefore `npm ci`, `npx tsc -b`,
`npm run typecheck:api`, real Vitest, `npm run lint` and `npm run build` were **BLOCKED** (not run). Everything below was run with global pdf-lib 1.17.1,
pdfjs-dist 6.2.108, TypeScript 6.0.3, tsx, esbuild, qpdf 11.9.0 and headless Chromium (Playwright). Historical results above remain historical.

### Source provenance
| ID | Check | Result | Status |
|---|---|---|---|
| S1 | `allrounder-helper-handoff-phase3a-hardening.zip` SHA-256 | `a78192a0…59ec` matches the directive | PASS |
| S2 | ZIP integrity; clean extraction; 359 files; no `.git`, `node_modules`, `.env*`, no key-pattern matches (grep for sk-/AIza/private keys) | all clean | PASS |
| S3 | Delivered ZIP vs working tree | `diff -r` identical at hand-off time | PASS |
| S4 | GitHub branch comparison (`main`, `v0/current-verified-checkpoint`) | `Could not resolve host: github.com` | BLOCKED |
| S5 | `pnpm-lock.yaml` | absent; only `package-lock.json` + inert `pnpm-workspace.yaml` (npm is the package manager) | PASS (documented) |

### Engine tests — `tests/pdfUnlock.test.ts` (41 cases) under a Vitest-API stand-in (tsx), real pdf.js, real fixtures, canvas faked
| ID | Feature | Procedure -> Expected | Actual | Status |
|---|---|---|---|---|
| E1 | Decryption (AES-128, AES-256, RC4-128, empty-user-pw) | unlock with `userpw`; reopen without password; 3 pages | as expected | PASS (stand-in) |
| E2 | Wrong / missing / corrupt / plain | correct status, no bytes | as expected | PASS (stand-in) |
| E3 | Owner policy negative control | break permission check / remove gate / add hidden guess -> tests must fail | 4 / 2 / 1 failures respectively; restored = all pass | PASS |
| E4 | Boundaries, real constants | 300 pages unlock, 301 rejected pre-render (real 300/301-page AES-256 fixtures); 50 MiB input at limit not refused for size, +1 byte refused | as expected, 0 renders for rejects | PASS (stand-in) |
| E5 | Boundaries, overridden | size-1 / size / size+1; pages 2/3/4; page-pixels 0.9999x / 1.0001x; total-pixels 0.9999x / 1.0001x; output S-1 / S | rejects below, accepts at/above, `limit` kind correct | PASS (stand-in) |
| E6 | Failure stages | renderer throws / undecodable image / `save()` rejects / pdf.js throws synchronously | `failed` with stage render / render / export / (failed); no bytes, never throws | PASS (stand-in) |
| E7 | Cancellation | pre-aborted; abort at page 5 of 120; task destroyed after success, wrong-password, failure | `cancelled`, 0 / 5 renders, no bytes, `destroy()` called once each | PASS (stand-in) |
| E8 | Constants table | 300 / 16 Mpx / 160 Mpx / 100 MiB / 50 MiB | match | PASS |
| E9 | `pdfUnlock.ts` strict `tsc --noEmit` (isolated) | no errors | PASS |
Result: 41 passed, 0 failed. **This is not a Vitest run** and `tests/setup.ts` was not exercised.

### Real-browser UI checks — real `UnlockPdfPage` + real engine + real canvas in headless Chromium (`tools/offline-ui-harness/`), shell/icons/history stubbed, Tailwind NOT compiled
| ID | Feature | Status |
|---|---|---|
| U1-U4 | Render, labelled dropzone, fidelity/restriction notice BEFORE processing, size hint, no page errors | PASS |
| U5-U9 | Protected file -> password form, auto-focus, role=alert, Unlock disabled when empty, empty Enter does nothing | PASS |
| U10-U13 | Show/hide toggle (aria-pressed, label flips); wrong password clears + re-hides + refocuses; exactly 1 manual attempt, no auto-retry | PASS |
| U14-U17 | Success message (limits + page count); real download opens WITHOUT password, 3 pages, name `aes256-unlocked.pdf`; history once; password absent from storage/DOM/console | PASS |
| U18-U20 | Start over; same-file reselection; no page errors | PASS |
| U21-U23 | While processing: no file input (file cannot be replaced), Cancel shown; 3 rapid submits = one run; reduced-resolution disclosure on 120 pages | PASS |
| U24-U26 | Cancel mid-processing -> clean idle, usable afterwards | PASS |
| U27-U29 | Unexpected exception -> error state (not stuck) and recovery; history-write failure does not lose the unlock | PASS |
| U30-U36 | plain / corrupt / restricted+correct pw (no download) / non-PDF / >50 MB (0 pdf.js opens) / zero-byte | PASS |
| U37 | Drag-and-drop | PASS |
| U38-U43 | Keyboard: Tab to dropzone, Enter opens chooser, Tab order in form, aria snapshot, aria-describedby, Choose another file | PASS |
| U44 | 375 px: no horizontal overflow — **unstyled**, not a layout certification | PASS (limited) |
Result: 44 passed, 0 failed. Negative control: the ORIGINAL Phase 3a page, given a pdf.js initialisation failure, stays on "Unlocking..." with an unhandled page error and no way out; the fixed page recovers (U27). The original page also printed the literal text `\u2014 you\u2019ll` in the dropzone hint (JSX attribute strings do not process escapes) — fixed; no other occurrences in `src/`.

### Written but NOT executed
`tests/unlockPdfPage.test.tsx` (10 RTL cases mirroring the behaviours above). Never run under real Vitest — treat as UNVERIFIED until `npm test` has run.
Expected inventory under real discovery is roughly 42 + 41 + 10, but that number is NOT a success criterion.

### Still BLOCKED / UNVERIFIED
Toolchain (`npm ci`, `tsc -b` — only `pdfUnlock.ts` strict-typechecked, `UnlockPdfPage.tsx`/`FileDropzone.tsx` esbuild-compiled but not type-checked, `typecheck:api`, real Vitest incl. `tests/setup.ts`, lint, build);
real mobile-device/Tailwind layout; screen-reader (assistive technology) output (only the aria tree was checked); Phase 9 M1–M7; real audio; GitHub reconciliation; Phase 3b; affiliate placements; security/a11y audit beyond Unlock PDF.

## Homepage mascot welcome hero (2026-11-09) — evidence, labels kept separate

Source ZIP in: `allrounder-helper-handoff-phase3a-certification.zip`, SHA-256 `1aa47266507a2df5e91e1e4759b9c29fcf9974f28afbfa92e8f677ce69b399ff`
(re-verified; `unzip -t` clean; 372 files extracted to a fresh directory). GitHub not reachable from the sandbox (no `.git`, no network):
`main` / `v0/current-verified-checkpoint` NOT compared.

| Check | Result | Level |
|---|---|---|
| `npm ci`, `npx tsc -b`, `npm run test` (Vitest), `npm run lint`, `npm run build` | **NOT RUN** — no network, no `node_modules`, no package installs possible | ENVIRONMENT BLOCKED |
| Strict `tsc` on `FirstVisitWelcomeCard.tsx`, `useMascotVoice.ts`, new/updated tests with real `lib.dom` + ambient `any` stubs for react/framer/zustand/vitest/RTL | No errors attributable to the changed code (remaining noise = stub artifacts) | STATIC, PARTIAL — not a substitute for `tsc -b` |
| `tests/mascotVoice.test.tsx` (18) + `tests/welcomeHero.test.tsx` (26) + modified StrictMode case | Written, **not executed** | NOT VERIFIED |
| Real `FirstVisitWelcomeCard` + hooks + store in headless Chromium (`tools/welcome-hero-harness`, `behave.cjs`) | **39/39 PASS**: new visitor; tour gating (before/after dismissal event); existing-user migration; voice on (exactly one greeting, also under StrictMode; picks a "Natural" English voice over a Hindi and a default voice; text says "Allrounder Helper"; rate .95 / pitch 1); voice off (no speech, switch off, Replay disabled); toggle on (speaks once, no stacked auto-greeting) / off (cancels); SpeechSynthesis absent (no crash, no voice controls); autoplay blocked (status hint, no retry, Replay works, `interrupted` not treated as blocked); Skip (cancels, persists, reload stays gone, focus -> `#main-content`); name save via Enter / empty CTA; reload before dismissing (no repeat speech); keyboard order; role/label/no dialog/one h2/alt text | BROWSER (harness; shimmed deps; speechSynthesis is a recording stub) |
| Layout at 320, 360, 375, 390, 412, 430, 700, 768, 1024, 1280, 1366 (+ landscape 667x375, 844x390), dark at 360/390/1280/844 (`shots.cjs`, `checks.cjs`) | No horizontal overflow; title never overflows; bubble never overlaps mascot; mascot always visible, square, inside its box; CTA inside the first screen at every viewport; nothing interactive under the Ask-AI button once scrolled to the end — also at 150% root font size and with a 40-character name. 18 screenshots in `tools/welcome-hero-harness/screenshots/` | BROWSER (harness) |
| Entrance animation, `prefers-reduced-motion` in a real browser | NOT exercised (framer-motion shimmed). Reduced-motion logic covered only by the unexecuted Vitest cases | NOT VERIFIED |
| Real Tailwind output, real Header, PWA, route navigation in the real app | NOT exercised | NOT VERIFIED |
| Real audio / voice quality, Android Chrome, iOS Safari, real safe-area insets, real browser zoom | NOT exercised | NOT VERIFIED (no device) |
| PDF unlock files (`pdfUnlock.ts`, `UnlockPdfPage.tsx`, route, tests) | Not touched | unchanged |

Defects found by this pass in its own work (fixed before delivery): a `container-query` clip that rendered the mascot 0px wide when
its grid row sat exactly at its minimum (caught by a screenshot, then a "mascot visible + square" assertion was added to `checks.cjs`);
a duplicate-greeting race when Voice/Replay was tapped inside the first 600ms; a `drop-shadow` that the clip cut into a visible edge.
