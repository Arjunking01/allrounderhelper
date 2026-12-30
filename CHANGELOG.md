# Changelog (master-brief work on top of backlog Phase 27; earlier history lives in PROJECT_BACKLOG.md)

## 2026-11-15 — Phase 9/Master Phase 4: M1 integration certification, M2 same-session reliability
**Scope:** M1 is the primary objective this round; M2 is the secondary one, attempted because
time/environment allowed it. M3, M5, M6, M7, the rest of M4, and Master Phase 3b were not
attempted — see PHASE_9_LEDGER.md and PHASE_STATUS.md.

**M1 — closed the integration gap the 2026-11-14 round left open.** That round's tests proved
the persistence *mechanism* (`useConversations`'s strip-on-persist) worked at the hook level, but
not that the real Retry/Edit+Regenerate/Continue code paths actually produce a correct outgoing
request afterward. A full `render(<AiAssistantPage />)` test was considered and deliberately not
attempted — that component is 1,254 lines with roughly 15 interdependent hooks (daily message
limits, speech-to-text, image generation, first-visit onboarding, multi-provider routing), and
mocking all of it convincingly would risk a test that passes for the wrong reasons. Instead,
traced the real code (`AiAssistantPage.tsx`'s `retryLast()`, lines ~579-589) and confirmed
`buildProviderMessages()` — the actual function that turns conversation history into the literal
payload sent to a provider — is the real convergence point all four actions (Send, Retry,
Edit+Regenerate, Continue) rebuild from. Added `tests/attachmentRetryIntegration.test.ts` (5
tests) exercising that real function against a real post-reload conversation (via the same
two-hook-instances-sharing-localStorage pattern as the existing persistence tests): confirms a
reloaded image is never resent (no `images` field at all, not even empty), a reloaded scanned
PDF's pages are likewise never resent, extracted text always survives and is sent correctly
regardless of what else expired, a mixed message's notice names exactly what expired without
implicating the text attachment that didn't, and — the M2 contrast case — a same-session (no
reload) image genuinely is still sent. This is real, narrow-boundary proof, not a substitute for
clicking the actual buttons in a mounted page — that full-page gap is named honestly in
KNOWN_ISSUES.md, not glossed over.

**M2 — real component tests for `AttachmentBar.tsx` (the actual file-handling code, not a
reimplementation).** Added `tests/attachmentBarSameSession.test.tsx` (5 tests): an uploaded image
progresses from `reading` to `ready` with a real dataUrl from a real `FileReader`; two images
uploaded together each resolve to their own distinct bytes (never swapped); removing one
attachment leaves a sibling's data completely untouched; removing an attachment *before* its
`FileReader` resolves correctly prevents the stale resolution from resurrecting it (the
functional-update pattern in the source — `current.map(...)` — naturally no-ops when the id is
gone, confirmed directly rather than assumed); and a new upload after a removal gets a fresh id,
never a stale one. Also added one more case to `tests/attachmentPersistence.test.ts`: two
conversations' attachments never cross-contaminate, same session, no reload.

**Found another real jsdom gap while writing these tests:** jsdom 27 does not implement
`URL.createObjectURL`/`revokeObjectURL` at all (undefined, not a throwing stub) — the same class
of gap as the `Blob.arrayBuffer()` one found 2026-11-10. Fixed with a test-only polyfill in
`tests/setup.ts`, same scoping and reasoning as that earlier one.

Vitest: 156 → **167/167**. Re-ran the full suite 3 times after these additions specifically to
check the new `FileReader`-timing-dependent tests weren't themselves flaky — clean all 3 times.
Full toolchain re-confirmed: `tsc -b`, API typecheck, lint (0 errors/9 pre-existing warnings),
build, all clean.

**Git status:** this working tree is not a Git repository (`git status` → "fatal: not a git
repository") — same finding as every prior round. Nothing to reconcile; preserved as-is.

## 2026-11-14 — Phase 9/Master Phase 4: M1 real test coverage, M4 security spot-check (partial)
**Scope of this round, stated plainly:** this is a deliberately partial pass at the M1–M7
reliability workstream, not a completion of it. M2, M3, M5, M6, and M7, plus the rest of M4
(fallback chains, timeouts, rate limits — anything needing a real configured provider, which this
checkpoint has none of), were **not attempted**. See PHASE_9_LEDGER.md's 2026-11-14 entry and
PHASE_STATUS.md for exactly what was and wasn't done and why.

**M1 (attachment persistence) — closed a real, previously-zero test-coverage gap.** The underlying
logic (`expiredAttachmentNotice`, `stripUnpersistableAttachmentData` in `useConversations.ts`) was
already well-implemented with careful reasoning in its own comments, but had no test of any kind —
not even a plain unit test — despite PHASE_9_LEDGER.md explicitly flagging this as unverified.
Added `tests/attachmentPersistence.test.ts` (12 tests): direct coverage of the pure expiry logic,
plus — more importantly — a real test of the actual persist-then-reload cycle, using two
independently-mounted `useConversations()` hook instances sharing the same real localStorage (the
closest thing to an actual page reload a test can do without a real browser navigation). Confirms
image bytes are stripped but metadata (including the `hadRasterizedPages` flag that lets a
reloaded scanned-PDF attachment be told apart from one that never had images) survives, and that
malformed stored attachments are dropped safely rather than crashing the conversation list. Vitest:
144 → **156/156**.

**M4 (AI provider routing) — security subset checked, not the full matrix.** Confirmed every
currently-registered provider (`Cerebras`, `Mistral`, `OpenAI`, `OpenRouter`, `VercelGateway`,
`Xai`, `Zai`, `Gemini`, `Cloudflare`) routes through a same-origin `/api/ai/*` proxy — no provider
API key is ever embedded client-side. The architecture also supports a `'direct'` bring-your-own-
key mode, but nothing registered uses it, and it's designed to only ever use a key the user typed
in themselves, never a build-time secret. Grepped the real production `dist/` build for key-shaped
strings and leaked env-var values: none found. Drove the real `/ai-assistant` page in real
Chromium — sent a message with no backend reachable (`vite preview` doesn't run the `/api/*`
serverless functions) and confirmed the failure was handled honestly: the user's message was
preserved and saved to real conversation history, with a clear error and Retry action, not a
silent drop or a stuck spinner.

Full toolchain re-run after this round's changes: `tsc -b` clean, **156/156 Vitest**, lint 0
errors/9 pre-existing warnings, production build clean.

## 2026-11-12 — Documentation reconciliation, Phase 3a real-browser certification, dependency security fix
**Scope of this round:** resolved the PHASE_STATUS.md/TEST_REPORT.md contradiction about whether
`UnlockPdfPage.tsx` is actually typechecked/rendered/built; deepened Phase 3a verification with
real Chromium against real encrypted fixtures; ran `npm audit`, fixed what was safely fixable, and
caught (then fixed) a regression that fix itself introduced. Phase 9 (M1–M7), Phase 3b (PDF
editing — a new, unbuilt feature), the remaining artistic.Aura placements, and the full 12-viewport
accessibility/responsive audit were **not** attempted this round — see KNOWN_ISSUES.md and
PHASE_STATUS.md for why each is scoped out rather than claimed done.

**Documentation contradiction, resolved with direct evidence, not inference:**
- Does `tsc -b` typecheck `UnlockPdfPage.tsx`? **Yes** — proved by injecting a deliberate type
  error into the file and confirming `tsc -b` caught it (TS2322/TS6133), then reverting and
  confirming clean again.
- Does Vitest render it for real? **Yes** — `tests/unlockPdfPage.test.tsx` imports the real
  component from its real path and calls real `render(<UnlockPdfPage />)`, not a mock.
- Does the production build compile it? **Yes** — it's a registered lazy route
  (`/document-tools/unlock-pdf` in `App.tsx`) and produces its own real chunk in `dist/assets/`
  (confirmed by listing the actual build output).
- Was it opened in real Chromium with real encrypted fixtures before this round? **No** — this was
  the one genuinely missing piece, now done (see below).

**Phase 3a real-browser certification (new this round):** drove the actual built app
(`vite preview`, real Chromium, not jsdom or the logic-layer tests) through
`/document-tools/unlock-pdf` with the real `tests/fixtures/aes256.pdf`: uploaded it, entered its
real password, and confirmed a correct result — "Unlocked... 3 pages", downloadable as
**`aes256-unlocked.pdf`** (confirming the 2026-11-10 filename fix holds in a real browser, not
just jsdom). Also confirmed in real Chromium: a wrong password produces "That password did not
open this PDF. Check it and try again." with no file produced, and `fixtures/restricted.pdf`
(owner-restricted, no open-password needed) is correctly refused with "This PDF opens, but its
owner has restricted printing, copying or editing. This tool will not remove those restrictions."
— the security-critical policy holds end-to-end in a real browser, not just in the logic tests.

**New regression test:** `tests/unlockPdfPage.test.tsx` gained a test for navigating away
mid-unlock (component unmounts while the unlock call is still pending) — the component already
guarded this with `mountedRef`, but nothing previously exercised it. Suite is now 144/144 (was
143/143).

**Dependency security fix, with a regression caught and corrected in the same pass:** `npm audit`
reported 21 vulnerabilities, including a **critical** DOMPurify (3.4.12) XSS issue — DOMPurify is
pulled in by `mermaid`, which is a real, shipped `dependencies` entry used in
`MarkdownRenderer.tsx`/`MermaidDiagram.tsx` for rendering AI-assistant output, so this was a
genuine user-facing concern, not abstract CVE noise. Ran `npm audit fix` (non-force, no breaking
changes accepted): DOMPurify → 3.4.17, 21 → 11 remaining vulnerabilities, all now requiring
`--force` (breaking changes to vitest/vite-plugin-pwa/mermaid — deliberately not taken this round).
**This fix itself broke something**: it incidentally bumped `pdfjs-dist` from 6.1.200 to 6.5.438
(not itself a flagged vulnerability — just recalculated as part of the same dependency resolution,
within the `^6.1.200` range already in package.json), which broke real PDF export — 21 tests in
`tests/pdfUnlock.test.ts` started failing with `failedStage: "export"`. Found via `diff` of
package-lock.json before/after, confirmed in isolation with a standalone repro script. Pinned
`pdfjs-dist` to an exact `6.1.200` in package.json (was `^6.1.200`) specifically because minor-
version instability in this dependency has now demonstrably broken real behavior once — re-ran the
complete toolchain (tsc, 144/144 Vitest, lint, build) and re-confirmed the real-Chromium unlock
flow afterward, both clean.

**Remaining known vulnerabilities (documented, not fixed this round):** 11, requiring `--force`
(breaking changes to `vite-plugin-pwa`→1.1.0, `mermaid`→12.x, `vitest`→5.x). Each is a real
upgrade decision requiring its own dedicated testing pass, not a drive-by dependency bump —
deliberately deferred rather than rushed.

## 2026-11-10 — First-visit/tour decoupling, Ask AI responsive fix, real-app verification (Phase 1.6–1.8)
**Why:** the 2026-11-09 hero was unit-tested and checked in an isolated browser harness, but never run through
the real `npm ci` → Vitest → real Chromium pipeline. Doing that surfaced three genuine defects the harness
could not have caught, plus two pre-existing real production bugs.

**Defects found via real toolchain/Chromium testing (not harness, not unit tests):**
1. **jsdom 27 doesn't implement `Blob.prototype.arrayBuffer()`** — 7 of `tests/unlockPdfPage.test.tsx`'s tests
   failed because of this test-environment gap, not an app bug (`file.arrayBuffer()` in `UnlockPdfPage.tsx` is
   correct, standard browser code). Fixed with a test-only polyfill in `tests/setup.ts`, built on jsdom's own
   `FileReader.readAsArrayBuffer` (which *is* implemented) rather than reimplementing byte handling.
2. **`welcomeHero.test.tsx` test-data bug**: seeded `ar-last-visit` as a raw string; `useLocalStorage`'s
   `readValue()` always `JSON.parse()`s, so the raw string threw and silently fell back to "never visited".
   Fixed the test's seed to `JSON.stringify()` the value, matching the app's own write contract.
3. **Real production bug in `UnlockPdfPage.tsx`**: the downloaded filename was built from the `fileName` React
   state inside `attempt()`, called in the same tick as `setFileName()` — before React re-rendered — so every
   completed unlock downloaded as `-unlocked.pdf` instead of `<name>-unlocked.pdf`. Fixed with a `fileNameRef`,
   the same stale-closure-avoidance pattern already used elsewhere in the file (`bytesRef`, `busyRef`).
   Regression test: `tests/unlockPdfPage.test.tsx` asserts `statement.pdf` → `statement-unlocked.pdf`.
4. **OnboardingTour vs mascot hero conflict**: on a genuinely first-ever visit (real Chromium, empty storage),
   the old `OnboardingTour` modal (mounted globally in `RootLayout`, auto-launching whenever
   `ar-onboarding-seen` was unset) covered the new mascot hero (`FirstVisitWelcomeCard`, HomePage-only, which
   also independently waited for the tour to clear). `tools/welcome-hero-harness` never caught this because it
   hard-coded `ar-onboarding-seen: true` into every scenario it opened. **Fix (architectural, not CSS):** the
   tour no longer launches itself at all. `src/lib/store/onboardingTour.ts` (new, in-memory-only Zustand store)
   now gates it; it opens only via Settings' new "Show app tour" control. The "Don't show this again" checkbox
   was removed (nothing automatic is left for it to suppress). `useFirstVisitWelcome.ts`'s tour-clear
   coordination code (the `TOUR_SEEN_KEY`/`TOUR_DISMISSED_EVENT` machinery) was removed — the hero shows
   immediately on a genuine first visit, independent of tour state in either direction.
5. **Ask AI floating-button overlap**: real screenshots at 320×568 and 360×640 showed the fixed Ask AI button
   overlapping the hero's CTA/status text. The existing CSS comment claiming bottom padding "clears" it was
   based on a misunderstanding — padding after content can't move content at the *current* scroll position out
   from under a `position: fixed` element. **Fix:** `FloatingAiButton` now hides itself while the hero is
   active on `/` (pure routing+state check, see its own comment); `FirstVisitWelcomeCard` gained its own
   in-flow "Ask AI" chip in its secondary row instead, so the feature stays reachable without floating over
   anything. Confirmed with real Chromium screenshots, both before and after the fix.
6. **Cross-component stale-state regression (found while fixing #5)**: making `FloatingAiButton` read
   `useFirstVisitWelcome()` exposed that hook's state was a plain per-instance `useState`, so
   `FirstVisitWelcomeCard` dismissing the hero never updated `FloatingAiButton`'s own independent copy — the
   floating button simply never came back after Skip. Fixed by moving the `seen` flag into a new shared store,
   `src/lib/store/firstVisitSeen.ts`; `useFirstVisitWelcome.ts` is now a thin wrapper over it. Added
   `__recomputeFirstVisitSeenForTests()` (same `__...ForTests` convention as
   `__resetAffiliateFeedInFlightForTests`) since the store now initializes once at module load rather than once
   per component mount, which tests that seed localStorage before rendering need to force a fresh read.

**New/changed files:** `src/lib/store/onboardingTour.ts` (new), `src/lib/store/firstVisitSeen.ts` (new),
`src/hooks/useFirstVisitWelcome.ts` (simplified to a thin wrapper), `src/components/OnboardingTour.tsx`
(manual-only, checkbox removed), `src/components/FloatingAiButton.tsx` (hero-aware hide),
`src/components/FirstVisitWelcomeCard.tsx` (in-flow Ask AI chip), `src/pages/dashboard/SettingsPage.tsx` (new
"Help" card with "Show app tour"), `src/features/document/pages/UnlockPdfPage.tsx` (filename ref fix),
`tests/setup.ts` (jsdom polyfill, store resets). Four existing test files rewritten for the new architecture
(`tourDismissalIntegration.test.tsx`, `firstVisitWelcome.test.tsx`, `lifecycleScenarios.test.tsx`, one test in
`welcomeHero.test.tsx`); one new test file added (`firstVisitAskAiSync.test.tsx`, 6 tests covering the
cross-component sync regression directly).

**Verified for real this round:** `npm ci` (710 packages), `tsc -b`, `typecheck:api`, `npm run lint` (0 errors,
9 pre-existing warnings), `npm run build`, and the actual Vitest suite — **143/143 passing** (up from a genuine
129/137 baseline). Real Chromium (system Playwright + Chromium, not the harness) against the actual built app
(`vite preview`) at 320×568, 360×640, 390×844, 1280×800, light and dark: fresh-visitor hero visible
immediately, no tour blocking it, no Ask AI overlap, floating button correctly restored after dismissal,
Settings' "Show app tour" opens the real tour and closes via Skip or Escape. GitHub reconciliation: cloned
`github.com/Arjunking01/allrounderhelper`; neither `main` nor `v0/current-verified-checkpoint` contains any
PDF-unlock code at all — that feature, the mascot hero, and this round's fixes are all local-only work, not
yet pushed. **Not verified:** real device audio (`Real audio: NOT VERIFIED`), the full responsive matrix
beyond the four viewports above, and anything requiring deployment.

## 2026-11-09 — Homepage mascot welcome hero + natural voice
**Why:** the Phase 1 welcome never produced the intended experience. Source inspection found: (1) `HomePage` rendered
`FirstVisitWelcomeCard` *below* the regular hero, i.e. off the first screen on a phone; (2) it was a content-height glass card
with a 160px mascot (`h-40 w-40`), no speech bubble; (3) the voice hook ranked voices by a list of "male" first names, spoke at
rate 1.05 / pitch 1.1, marked ANY utterance error (including the `interrupted` fired by its own `cancel()`) as "blocked", never
cancelled on unmount/navigation, picked a non-English voice if no English one existed, and the greeting could replay on every
return to "/" before dismissal; (4) the speaker icon was a link to Settings, not a control.
- `FirstVisitWelcomeCard.tsx` rewritten as a mascot-led hero: first thing on the page, ~first-screen height (`100svh - 4rem`,
  `100vh` fallback, safe-area aware), speech bubble with a real tail, bold greeting, short message + supporting line, primary
  "Let's get started", "Skip for now", optional name field (skipped when a name is known), `Voice` on/off switch + `Replay`/`Stop`,
  "browser blocked the audio" status hint. Portrait column on phones/tablets; two columns (mascot left, bubble + actions right) on
  desktop and short landscape phones. Non-modal `region` (no dialog, no focus trap). Focus moves to `#main-content` on dismissal.
- Hero CSS added to `src/index.css` (`@layer components`, `.welcome-hero*`). Mascot shown whole (square frame, `object-fit: contain`);
  two detached stray specks inside `allrounder-ai-profile.png` are masked with `clip-path` (artwork file NOT modified); `drop-shadow`
  filter replaced by a gradient ground shadow.
- `HomePage.tsx`: `<FirstVisitWelcomeCard />` moved to the top of the page (above the regular hero). Nothing else on the page changed.
- `useMascotVoice.ts`: new `pickVoice`/`scoreVoice` (English only, prefers natural/neural/online/enhanced/premium and the visitor's
  own English variant; no gender claims; platform default when nothing fits), voices re-read at speak time, rate 0.95 / pitch 1,
  stale-event guard, only `not-allowed`-type errors mean blocked (`interrupted`/`canceled` do not), cancels on unmount only if it
  started the speech, `speak(text, { assumeEnabled })`, `toggleEnabled()` returns the new value. Same store, same `voiceEnabled` key.
- Greeting is deferred 600ms (timer, StrictMode-safe) and attempted at most once per tab session (`ar-welcome-voice-played` in
  sessionStorage); Voice/Replay clicks also count as "attempted" so the automatic one never stacks on top. Spoken form is
  "Allrounder Helper" (capitals can be spelled out by engines); visible text unchanged.
- `SettingsPage.tsx`: fixed a stale-closure defect — switching Mascot voice ON never played the sample (`speak` still saw the old value).
- Tests: `tests/mascotVoice.test.tsx` (18, new), `tests/welcomeHero.test.tsx` (26, new), StrictMode case in
  `tests/firstVisitWelcome.test.tsx` updated for the deferred greeting. **Written, NOT executed under Vitest (no network / no node_modules).**
- Added `tools/welcome-hero-harness/` (real-Chromium stop-gap harness + 18 screenshots). Unchanged: `useFirstVisitWelcome`,
  `useWelcomeBack`, `WelcomeBackCard`, `OnboardingTour`, preferences store, storage keys, PDF unlock files, affiliate code, routes.

## 2026-11-08 (third session) — Phase 3a certification
- Cancellation: `unlockPdfWithPassword(..., signal?)` stops at the next page boundary, returns `cancelled` (new status), destroys the pdf.js task; UI gets a Cancel button; leaving the page aborts in-flight work.
- Fixed: literal `\u2014 you\u2019ll` shown in the dropzone hint (escape inside a JSX attribute string).
- Tests: `pdfUnlock.test.ts` 30 -> 41 (boundaries at the real constants, cancellation, destroy-after-every-outcome); fixtures `pages300_aes256.pdf`, `pages301_aes256.pdf`; new `tests/unlockPdfPage.test.tsx` (10 RTL cases, NOT yet executed).
- Added `tools/offline-ui-harness/` (stop-gap real-Chromium harness used for checks U1-U44; delete once `npm ci` works).
- Verified (not changed): archive hash/integrity/secrets; real-browser Unlock PDF flow. See TEST_REPORT.md.

## 2026-11-08 (later) — Phase 3a verification & hardening pass
- `pdfUnlock.ts`: added resource budgets (input 50 MB, 300 pages, 16 Mpx/page = iOS canvas ceiling, 160 Mpx total, 100 MB accumulated output), a two-pass design (measure all pages first, then render sequentially), uniform scale with a 1.0 floor, reported `scaleUsed`, `limit`/`failedStage` result fields, zero/NaN page-size rejection, per-page `cleanup()`, canvas released on failure, unexpected exceptions converted to `failed`. Public API stays backward compatible (new optional 6th parameter).
- `UnlockPdfPage.tsx`: fixed stuck-"processing" bug (unexpected exceptions escaped `attempt()`); drops during processing ignored; document bytes dropped on every terminal state and on unmount; password cleared on every path; history-write failure can no longer discard a finished unlock; file-size pre-check before reading; show/hide password toggle; fidelity/restriction notice shown BEFORE processing; success message states page count and any resolution reduction.
- `FileDropzone.tsx` (shared): input value cleared after selection so the same file can be chosen again.
- Registry description now says pages are re-created as images.
- Tests: `tests/pdfUnlock.test.ts` 15 -> 30 cases (limits, failure stages, one-attempt password, policy negative control). New fixtures `large_120p_aes256.pdf`, `hugepage_aes256.pdf`.
- NOT done: `npm ci`/`tsc -b`/Vitest/lint/build (no network). See TEST_REPORT.md for exactly what was and was not executed.

## 2026-11-08 — Phase 3a: Unlock PDF + documentation reconciliation
- Added `src/features/document/logic/pdfUnlock.ts` (known-password unlock; verified output; owner-restriction policy; password never retained).
- Added `src/features/document/pages/UnlockPdfPage.tsx`, registry entry `unlock-pdf`, route `/document-tools/unlock-pdf`, sitemap entry.
- Encrypted-PDF error text in `PdfPageWorkspace` and `MergePdfPage` now points to Unlock PDF.
- Added `tests/pdfUnlock.test.ts` (15 tests) and `tests/fixtures/` (8 small PDFs; password `userpw`).
- Rewrote status docs: PHASE_STATUS.md (single authoritative status), PROJECT_HANDOFF.md (reconciliation + decisions), README.md, TEST_REPORT.md; added KNOWN_ISSUES.md.
- No change to AI, productivity, affiliate, or other-project code.

## 2026-09-27 and earlier
See PROJECT_BACKLOG.md (Phases 1–27, 8, 9) and FINAL_RELEASE.md.
