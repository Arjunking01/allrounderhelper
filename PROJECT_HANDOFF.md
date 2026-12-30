# ALLROUNDER HELPER — PROJECT HANDOFF

**This is a complete current-state source snapshot, not a finished product.** Authoritative status is the
"CURRENT STATUS" section at the top of PHASE_STATUS.md (reconciled 2026-11-08); the older per-phase bullets below are
historical. Two numbering schemes exist (backlog phases 1–27 vs master-brief phases 1–4) — explained there.

## Project identity

- **Name:** ALLROUNDER HELPER — "The Student Operating System"
- **Production:** https://allrounderhelper.vercel.app
- **Repository:** https://github.com/Arjunking01/allrounderhelper
- **Framework:** Vite + React 19 + TypeScript, React Router
- **Package manager:** npm (package-lock.json included in this handoff)
- **Node version used to develop/verify this snapshot:** v22

## Current status (summary — see PHASE_STATUS.md for detail)

- **Phase 1 homepage mascot hero (2026-11-09 implemented; 2026-11-10 verified against the real app).**
  `FirstVisitWelcomeCard` is a first-screen mascot hero at the TOP of `HomePage`; `useMascotVoice` was reworked.
  2026-11-10: `npm ci`/`tsc -b`/`typecheck:api`/lint/build/Vitest all actually run (143/143 passing, up from a
  genuine 129/137 baseline); real Chromium against the actual built app found and fixed a real OnboardingTour
  conflict, a real Ask AI overlap, and a real PDF-filename bug. See CHANGELOG.md's 2026-11-10 entry,
  TEST_REPORT.md's current-results section, and KNOWN_ISSUES.md #16/#18/#19/#22/#25/#26. Real device audio and
  the full viewport matrix beyond four sizes remain unverified.
- **Phase 1 earlier status (before the hero redesign): CODE-COMPLETE / QA-INCOMPLETE.** Two
  real defects found and fixed via actual component tests this round (see PHASE_STATUS.md).
  Everything requiring a real browser (mascot sizing, 7 breakpoints, actual audio, full
  accessibility pass, full app click-through regression) remains UNVERIFIED — not failed, not
  skipped, genuinely never testable in the environment this work was done in.
- **Phase 2 (artistic.Aura affiliate feed): one real placement shipped.** The live feed is
  reachable and was integrated against its actual (not assumed) shape — see PHASE_STATUS.md
  and `ENGINEERING_DECISIONS.md` for what differs from the originally proposed schema.
- **Phase 3a (Unlock PDF): implemented 2026-11-08** — known-password only; see PHASE_STATUS.md/TEST_REPORT.md. **Phase 3b
  (add text/image/annotation editing): not started.**
- **Phase 4 / final certification: not started.**

## Architecture

- `src/pages/` — route-level pages (`HomePage.tsx` is the public homepage; `src/pages/dashboard/`
  holds the logged-in-style dashboard, settings, etc.)
- `src/features/` — feature modules: `ai/` (AI Assistant, 9 provider integrations, onboarding),
  `academic/`, `productivity/` (Daily Routine, Plan My Day, Focus Mode, Pomodoro, the
  `useWhatNext` suggestion engine), `document/` (PDF/OCR tools), `creator/`, `dashboard/`,
  `analytics/`
- `src/components/` — shared components, including the Phase 1 onboarding/mascot pieces:
  `OnboardingTour.tsx` (global app tour, mounted in `RootLayout`), `FirstVisitWelcomeCard.tsx`,
  `WelcomeBackCard.tsx`, `FloatingAiButton.tsx` (also hosts the homepage suggestion bubble).
  The first-visit hero's layout/typography lives in `src/index.css` (`.welcome-hero*`, plain CSS), not in utility classes
- `src/hooks/` — `useFirstVisitWelcome.ts`, `useMascotVoice.ts`,
  `useHomeCompanionSuggestion.ts`, `useRecentTools.ts`, `useReducedMotion.ts`, etc.
- `src/lib/store/preferences.ts` — the single Zustand preferences store (displayName, accent,
  reduceMotion, uiSound*, voiceEnabled). **Do not create a second preferences/identity store**
  — this has been a repeated, explicit constraint across every phase of this project.
- `src/lib/greeting.ts` — time-of-day/name-aware greeting text, used on the dashboard
- `src/features/affiliate/` — the artistic.Aura feed consumer (Phase 2): `feedService.ts`
  (shared fetch/cache), `ranking.ts` (contextual scoring), `useAffiliateRecommendations.ts`,
  `AffiliateRecommendationBar.tsx` (currently placed on the homepage only). See
  `types.ts`'s header comment for how the real feed shape differs from what was originally
  proposed, and `ENGINEERING_DECISIONS.md` for why — read that before touching this folder.
- `api/ai/*.ts` — serverless functions for each AI provider (see `.env.example` for the
  variable names each one needs)
- `src/features/ai/` — client-side provider routing/fallback logic;
  `src/features/ai/AI_PROVIDER_GUIDE.md` documents the provider architecture in more depth
- PWA: `vite-plugin-pwa`, service worker generated at build time
- `tests/` — Vitest + React Testing Library + jsdom test suite (new as of Phase 1.4); see
  `tests/README.md` for what it does and doesn't prove, and TEST_REPORT.md for current results

State management: Zustand stores plus a number of small `useLocalStorage`-backed hooks for
specific features (recent tools, conversations, task/goal/habit data, etc.) — there is no
single global app-state store, by design; preserve that pattern rather than consolidating it
without a specific reason to.

## Environment setup

```
node --version        # developed/verified against v22
npm install
npm run dev             # vite dev server
npm run build            # tsc -b && vite build
npm run lint               # oxlint
npm run test                 # vitest run
```

Copy `.env.example` to `.env` and fill in whichever AI provider keys you actually want enabled
locally — the app is designed to work with a subset of providers configured, not all nine.

## Testing

See TEST_REPORT.md for exact current results and `tests/README.md` for what the suite does and
doesn't cover. Short version: 18/18 real component tests pass, full build/typecheck/lint pass,
and everything requiring an actual rendered browser is honestly marked UNVERIFIED rather than
guessed at.

## Continuation instructions

**The exact next task**, in priority order:
1. If continuing Phase 1 QA: get this running in an actual browser (Claude Code, Cowork, or
   your own machine) and work through the UNVERIFIED list in PHASE_STATUS.md — mascot sizing
   at real breakpoints first, since that's the most visible open item.
2. If continuing Phase 2: add the remaining placements (document tools, Focus Mode, AI
   Assistant) by passing a different `AffiliateContext` to `AffiliateRecommendationBar` — the
   component and hook are already placement-agnostic, this is not a redesign.
3. If starting Phase 3: scope is resolved (known-password decryption only — see
   PHASE_STATUS.md); inspect existing `pdf-lib`/`pdfjs-dist` usage in
   `src/features/document/` before adding anything new.

**Files to inspect first**, depending on what you're touching: for anything onboarding/mascot
related, start at `src/hooks/useFirstVisitWelcome.ts` and `src/components/OnboardingTour.tsx`
— read their inline comments, which document two real bugs already found there and why the
fixes are shaped the way they are. For AI provider work, start with
`src/features/ai/AI_PROVIDER_GUIDE.md`.

**Decisions already made, and why — don't reverse these without new evidence:**
- The mascot's large-welcome gating depends on `isTourClear()` (session + permanent
  tour-dismissal flags), kept deliberately separate from `hasExistingUsageEvidence()` — these
  were conflated once already and it broke the feature for most visitors (see
  PHASE_STATUS.md). Keep that separation.
- `OnboardingTour`'s "don't show again" checkbox controls only future-session persistence, not
  whether the current dialog closes — `closedThisVisit` exists specifically so dismissing
  always works regardless of that checkbox.
- The mascot's voice/mute control navigates to `/settings#mascot-voice` rather than toggling
  in place, per an explicit product decision in an earlier phase.
- `useWhatNext()` is the one suggestion engine in this app — the homepage companion bubble
  wraps it (`useHomeCompanionSuggestion.ts`), it doesn't replace or duplicate it.
- The affiliate feed service validates every record at runtime (`parseFeed`) rather than
  trusting the TypeScript type — it's an external, unversioned feed. Don't relax that to a
  blind cast for convenience; a malformed record should degrade to "dropped", not a crash.
- Affiliate cards show both `indiaLink` and `usaLink` rather than guessing a region. Don't add
  region-guessing without an explicit decision to do so — a wrong guess sends real money-link
  clicks to the wrong store.

**Phase boundaries that should stay respected:** this handoff still treats Phase 2/3 as
genuinely not started, for the specific reasons in PHASE_STATUS.md — not because of a rigid
rule against ever doing them, but because real inputs (a real feed, a real scoping answer on
"unlock") are needed before they can be built honestly rather than guessed at.

This snapshot is self-contained: everything needed to pick this project back up — including
the two Phase 1.4/1.5 bug fixes and the new test suite — is in this ZIP, not dependent on
reading back through prior chat history.


## Source reconciliation (master-brief Priority 1) — 2026-11-08

**Result: BLOCKED for the GitHub comparison; ZIP verified.** The sandbox had no network (github.com,
registry.npmjs.org and artisticaura001.vercel.app all unreachable) and the ZIP has no `.git`, so neither
`main` (d24a7fed…) nor `v0/current-verified-checkpoint` (70c43ef3…) could be inspected. Verified: ZIP SHA-256
matches a73fca30…e3f8; 398 entries. **No source has been declared newer than the ZIP; nothing was overwritten.**
To finish on a networked machine (read-only; no force/reset):
```
git clone https://github.com/Arjunking01/allrounderhelper && cd allrounderhelper
git fetch origin && git log --oneline -5 origin/main origin/v0/current-verified-checkpoint
git diff --stat origin/main origin/v0/current-verified-checkpoint
unzip allrounder-helper-complete-source-handoff-*.zip -d /tmp/zip
diff -rq --exclude=.git --exclude=node_modules . /tmp/zip/allrounder-helper-complete-source-handoff-phase2
```
Merge only what is newer on either side, on a new working branch; do not push `main` without authorization.

## Source reconciliation, completed — 2026-11-10

**Result: done, read-only, nothing merged or pushed.** This session had network access to
github.com; ran exactly the read-only commands above (`git ls-remote`, `git clone`,
`git log`, a tree diff) against `https://github.com/Arjunking01/allrounderhelper`.

- `main` — single commit `d24a7fe` ("Deploy ALLROUNDER HELPER logo polish"), 302 files, last
  touched 2026-09-20.
- `v0/current-verified-checkpoint` — two commits ahead of `main` (`8575fd5`, `70c43ef`), 320
  files, last touched 2026-09-27. A plain fast-forward of `main`, not a divergent history.
- **Neither branch contains any PDF-unlock code at all** (`find ... -iname "*unlock*"`
  returns nothing on either). The current working tree is `v0/current-verified-checkpoint`
  plus the entire PDF-unlock feature (`src/features/document/logic/pdfUnlock.ts`,
  `pages/UnlockPdfPage.tsx`, their tests), the mascot welcome hero, the onboarding/Ask AI
  work from this round, and updated docs — all of it **local-only, not yet pushed anywhere**.
- Confirmed by direct tree diff (`diff -rq`) against `origin/v0/current-verified-checkpoint`:
  the working tree is a strict superset (every difference is an addition from the work
  described in CHANGELOG.md), not a divergent rewrite.

**Conclusion:** the remote repository is **not** the complete source of truth for this
checkpoint and must not be treated as one — it understates what actually exists. Nothing was
merged, cherry-picked, force-pushed, or reset; `main` was not pushed to. The working tree was
preserved exactly as the authoritative current state, per this round's explicit instructions.

## Package manager decision
npm is authoritative (`package-lock.json`; a stale `pnpm-lock.yaml` was removed in an earlier phase). The remaining
`pnpm-workspace.yaml` holds only `pmOnFail: ignore` and `minimumReleaseAgeExclude` entries for `next`/`@next/*`; it has no
`packages:` key and the project has no `next` dependency, so it is an inert leftover from the v0/Next scaffold that npm
ignores (as are root `components.json`, `components/ui/button.tsx`, `lib/utils.ts`, which reference `app/globals.css`).
**Kept, not deleted** (brief: no blind deletion); recommended for removal with the owner's OK. Do not run pnpm here.

## Phase 3a design facts (don't reverse without new evidence)
- pdf-lib cannot decrypt; `ignoreEncryption: true` yields a file that parses but whose pages are corrupt ("Unknown
  compression method in flate stream" — reproduced). It must never be used to "unlock".
- The unlocked copy is rebuilt from pdf.js-rendered pages (images): layout kept, text not selectable. Output is verified
  (reopens without encryption, same page count) before being offered.
- Owner-restricted PDFs (print/copy/modify/assemble denied) are refused even with the right open-password — a policy
  decision recorded in KNOWN_ISSUES.md for the owner to confirm or relax.

## Phase 3a resource-limit design facts (added 2026-11-08, later session)
- Budgets live in `pdfUnlock.ts` (`DEFAULT_UNLOCK_LIMITS`): input 50 MB; 300 pages; 16 Mpx per page (iOS Safari canvas ceiling — above it canvases render blank, which would yield a "successful" empty copy); 160 Mpx total (bounds WORK, not memory, because pages render one at a time); 100 MB accumulated output (this is the real peak-memory bound).
- Two passes: measure all pages (cheap) -> pick ONE uniform scale (<= 2, floor 1.0) -> render sequentially. Below the floor the file is REJECTED, never silently degraded or truncated. Result carries `scaleUsed`, `limit`, `failedStage`.
- UI invariants (don't regress): every exit of `attempt()` lands in a user-actionable phase; the password state is cleared on every path; document bytes are dropped on done/error/reset/unmount and kept only while a password may still be needed; drops/submits while busy are ignored.
- Mobile thresholds above are reasoned, not measured on devices — adjust after real-phone testing.
- Cancellation (added third session): pass an `AbortSignal` as the 7th argument; work stops between pages and the pdf.js task is destroyed. The UI aborts on Cancel and on unmount.
- Verification harness: `tools/offline-ui-harness/` (see its README) is a stop-gap for environments without `npm ci`. First action with network: `npm ci && npx tsc -b && npm test && npm run lint && npm run build`, then run `tests/unlockPdfPage.test.tsx` and fix any harness-level mismatch.
