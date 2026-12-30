# ALLROUNDER HELPER — PHASE 9 LEDGER

Runtime Readiness, Verification Preparation & Controlled Validation

## 2026-11-15 update — M1 integration certification, M2 same-session reliability

Scenario-by-scenario results, as the master brief for this round required:

| M1 scenario | Status | Evidence |
|---|---|---|
| 1. Reload and Retry | **Integration-tested at the `buildProviderMessages` boundary** | `attachmentRetryIntegration.test.ts`, test 1: reloaded image → no `images` field, honest notice, text preserved |
| 2. Reload and Edit+Regenerate | **Same boundary, same evidence as #1** | Edit+Regenerate calls the same `buildProviderMessages` rebuild as Retry (confirmed by reading `AiAssistantPage.tsx` line ~707) — not separately tested because it is, by inspection, the same code path with a different trigger, not a distinct implementation |
| 3. Reload and Continue | **Integration-tested** | `attachmentRetryIntegration.test.ts`, test 2: a two-message (user image + truncated assistant reply) conversation, reloaded, confirms the rebuilt payload still omits the image and preserves the partial assistant text |
| 4. Text-only attachment after reload | **Integration-tested** | `attachmentRetryIntegration.test.ts`, test 3: extracted text sent correctly, no false expired notice |
| 5. Multiple attachments (image + text + scanned PDF) | **Integration-tested** | `attachmentRetryIntegration.test.ts`, test 4: only text sent after reload, notice names both expired kinds without implicating the text |
| **Not done**: clicking the actual Retry/Edit/Continue buttons in a mounted `AiAssistantPage`; the UI's toast rendering itself; routing/fallback across providers | — | See "what was deliberately not attempted" below |

| M2 scenario | Status | Evidence |
|---|---|---|
| 1-4. Same-session retry/edit/continue, image still available | **Integration-tested (contrast case)** | `attachmentPersistence.test.ts` / `attachmentRetryIntegration.test.ts` M2 contrast test: no reload → image genuinely still sent, no false notice |
| 5-8. Switch conversations, confirm correct association | **Tested** | `attachmentPersistence.test.ts`, new test: two conversations' attachments never cross-contaminate |
| 9-14. Multiple attachments, removal, re-upload, stale FileReader/race conditions | **Component-tested directly against the real code** | `attachmentBarSameSession.test.tsx`, 5 tests: real file upload, real FileReader completion, concurrent uploads resolve to distinct correct bytes, removal doesn't affect siblings, removal-before-resolution doesn't resurrect, re-upload after removal gets a fresh id |

**What was deliberately not attempted, and why:** a full `render(<AiAssistantPage />)` test. That
component is 1,254 lines with providers, daily limits, speech-to-text, image generation, and
onboarding all wired together — convincingly mocking enough of it to click a real "Retry" button
and watch a real toast appear would be a large, separate effort, and a rushed version of it risks
passing for reasons unrelated to what it's meant to prove. The chosen alternative —
`buildProviderMessages`, confirmed by reading the actual call sites to be the real function all
four user actions rebuild from — is a deliberate, named trade-off per the brief's own permission
to "test the narrowest real component boundary that preserves the behavior being verified," not an
oversight.

## 2026-11-14 update — this session has real network, npm, and a real browser (unlike the session below)

Everything in the rest of this file was written under the environment constraints described
right below (no network, no `node_modules`, no browser). Those constraints no longer apply —
this session has working `npm ci`, a real Vitest run, and a real headless Chromium
(system-installed, not this project's own dependency). This does **not** mean M1–M7 are now
complete; it means some of what the file below calls "ENVIRONMENT BLOCKED" could actually be
attempted, and was, as far as scope allowed this round.

**M1 — real automated test coverage added (new, was zero):** `tests/attachmentPersistence.test.ts`,
12 tests. Covers `expiredAttachmentNotice`'s pure logic (image expired, scanned-doc expired via
`hadRasterizedPages`, mixed messages, text-only never expires) directly, AND the real
persist-then-reload cycle at the hook level: a real `useConversations()` instance appends a
message with a real image attachment, a **second, freshly-mounted** `useConversations()` instance
(same localStorage, no shared React state — this is what an actual page reload does) confirms the
image's `dataUrl`/`previewUrl` are gone but `name`/`type`/`hadRasterizedPages` survive, and that
`expiredAttachmentNotice` correctly flags it. This closes the specific gap Step 1 below identified
as SOURCE VERIFIED but not RUNTIME VERIFIED for the reload path. It does **not** cover the
browser-level M1 procedure in Step 3 below (actually clicking Retry/Edit+Regenerate/Continue in
the real `AiAssistantPage` UI with a real or mocked provider) — that remains undone; see "What was
deliberately NOT re-done this round" below.

**M4 — partial, security-focused, not the full routing/failover matrix:** confirmed every
currently-registered provider (`Cerebras`, `Mistral`, `OpenAI`, `OpenRouter`, `VercelGateway`,
`Xai`, `Zai`, `Gemini`, `Cloudflare`) uses `mode: 'proxy'` — requests go to a same-origin
`/api/ai/*` path, never directly to the provider with an embedded key. The architecture does
support a `'direct'` (bring-your-own-key) mode, but nothing registered uses it, and its own type
comment specifically forbids deriving the key from `import.meta.env`/`VITE_*` (build-time-baked
secrets) — it's designed to only ever use a key the user typed into their own browser's state.
Grepped the actual production `dist/` output for OpenAI/Gemini/etc. key-shaped strings and for the
literal env var names appearing as leaked values: no matches. Also drove the real
`/ai-assistant` page in real Chromium: sent a message with no backend running (`vite preview`
serves static files only — it does not run the `/api/*` serverless functions, so no real provider
was ever reached). Confirmed real, honest failure handling: the user's message was preserved (not
silently dropped), saved to real conversation history, and a clear "The AI couldn't process this
request... Retry" error appeared — matching M4's "a failed provider must not silently destroy the
user's submitted message" requirement, under a real (if deliberately backend-less) condition.
**Not done:** the actual multi-provider fallback chain, rate-limit/timeout/malformed-response
handling, or anything requiring a real configured provider credential (none exist in this
checkpoint).

**M2, M3, M5, M6, M7 — not attempted this round**, for the same reason stated honestly rather than
guessed at: this was already an very large session (Phase 1.8 finalization, Phase 3a real-browser
certification, a dependency security fix) before M1/M4 were even started. Each of M2/M3/M5/M6/M7
is its own substantial workstream — attempting all of them in the remaining scope of this same
response would have meant shallow, unverified passes, which is exactly what this project's own
`Do not mark a feature complete merely because its component exists` rule (see every phase
document in this repo) exists to prevent.

## Environment status (as of the session below — superseded above for this session's own work)

Identical to Phase 8, independently re-verified:

- `curl` to `registry.npmjs.org` → **403 Forbidden**. Network egress remains disabled.
- `node_modules` → absent. Cannot be installed offline.
- `.env` / server provider credentials → none present anywhere in the checkpoint.
  Every real provider's `isConfigured()` would return false; the app would run on the
  `none` provider.
- `git status` → `fatal: not a git repository`. No commit history in this checkpoint.
- Browser/DOM runtime → unavailable (no headless browser tool in this environment).
- Android device → unavailable.

Consequence, stated plainly per Rule D: `npm run build`, `tsc -b`, `npm run typecheck:api`,
`oxlint`, any live provider call, and any browser/Android interaction are **ENVIRONMENT
BLOCKED** this session — not attempted repeatedly, not faked.

What this session *could* actually do, and did: (1) read the real source and trace real
call sites (SOURCE VERIFIED / STATIC VERIFIED), and (2) extract pure, dependency-free
logic verbatim and execute it under plain Node (RUNTIME VERIFIED — genuine execution,
not simulation).

## Step 1 — Phase 8 fix spot-check (SOURCE VERIFIED)

Traced all four usages of `expiredAttachmentNotice` in the actual checkpoint source
(`grep -rn`, not memory):

- **Defined** in `src/features/ai/logic/attachmentTypes.ts:214`. Logic confirmed: returns
  `null` when the original message never had an image/scanned page, and — critically —
  also returns `null` when `hasImageAttachment()` finds the bytes still present
  (`attachmentsWithImages` filters on `a.dataUrl` / `a.pageImages` actually being set,
  not just `a.type` metadata), so a same-session attachment is correctly never flagged
  as expired.
- **Continue** (`AiAssistantPage.tsx:496`) — calls it on `originUser?.attachments`,
  shows `showToast(expiredNotice, 'info')` when non-null. Unchanged from Phase 8,
  re-confirmed present.
- **Retry** (`AiAssistantPage.tsx:595`) — calls it on `lastUserMessage?.attachments`,
  same toast pattern. Present and wired correctly.
- **Edit + Regenerate** (`AiAssistantPage.tsx:709`) — calls it on
  `editedMessage.attachments`, inside the `else` branch that only runs when neither the
  "no vision provider" nor "format mismatch" pre-send checks already fired — i.e. it
  correctly catches exactly the case those two checks can't (attachment bytes gone, not
  a provider capability problem). Present and wired correctly.

**Finding: no regression.** All three action paths still call the shared helper; the
same-session vs. reload-expired distinction is still made on actual byte presence, not
on metadata. No source change was needed or made.

## Step 2 — Deterministic regressions re-executed (RUNTIME VERIFIED)

Both re-run verbatim under plain Node this session, not merely cited from Phase 8:

- `expiredAttachmentNotice()` + `hasImageAttachment()` + `attachmentsWithImages()`
  against 9 cases (no attachment, text-only doc, live image, live scanned PDF, expired
  image, expired scanned PDF, mixed expired-image+live-doc, mixed both-expired,
  uploading-status image not counted as live) — **9/9 pass**.
- `isRecommendationQuery()` (ArtisticAura purchase-intent detection) against the 8
  purchase-intent + 11 non-purchase cases from the Phase 9 brief (a superset of Phase
  8's 14) — **19/19 pass**, including the "explain how headphones work" and "how do
  headphones work internally" false-positive guards.

## Step 3 — Manual validation matrix (for Android/browser execution — NOT run this session)

This is the exact procedure someone with a browser/Android device and (optionally)
configured provider credentials should follow. Nothing below has been executed in this
environment; it is written to be followed without guessing.

### M1 — Reload → Retry/Edit/Continue (the Phase 8 fix itself — highest priority)

1. Open the AI Assistant.
2. Attach one image.
3. Ask a question that requires reading the image (e.g. "what color is the object in
   this photo?").
4. Send — confirm the reply actually references the image content.
5. Reload the browser tab (hard reload).
6. Reopen the same conversation.
7. Tap **Retry** on that answer.
   - Expected: an info toast reading "The image ... is no longer available in this
     session — continuing with text only." appears, and the regenerated answer does
     not pretend to still see the image.
8. Edit the original question's text slightly and tap **Edit + Regenerate**.
   - Expected: same toast, same honest text-only behavior.
9. If the answer was long enough to truncate, tap **Continue**.
   - Expected: same toast (this path already existed pre-Phase-8; confirm no
     regression).
10. Record PASS/FAIL for each of Retry / Edit+Regenerate / Continue individually.

### M2 — Same-session control (must NOT show the expiry toast)

Repeat steps 1–4 above but do **not** reload. Immediately: Retry, Edit + Regenerate,
Continue (as applicable). Expected: no expiry toast on any of them — the image is still
in memory and should be used normally. This guards against the helper becoming an
over-broad false positive.

### M3 — Attachment type coverage

| Test | Steps | Expected |
|---|---|---|
| Image | Attach a photo, ask a question only answerable by looking at it | Answer reflects actual image content |
| Normal PDF | Attach a small PDF with known text, ask a question answered by that text | Answer uses the extracted text |
| DOCX | Same, with a `.docx` | Answer uses extracted text |
| TXT / MD | Same, with `.txt` and `.md` | Answer uses extracted text |
| Scanned/image-only PDF | Attach a PDF with no text layer (photographed pages) | Rasterization occurs; a vision-capable provider is used; if none is configured, the user sees the explicit "no vision-capable provider" message — never a silent text-only guess |
| Unsupported file type | Attach e.g. a `.zip` | Clean rejection before any provider call |
| Oversized file | Attach a file over the app's size limit | Rejected client-side before send |

### M4 — Capability routing / failover (requires at least one configured provider)

- Text-only question → routes to any text-capable provider.
- Image question with only text-capable providers configured → user sees the
  "no vision-capable provider connected" message, never a silent downgrade.
- Image in a format a configured vision provider doesn't support (e.g. WebP to xAI) →
  user sees the "format the provider doesn't support" message.
- Force the first provider in the chain to fail (e.g. temporarily invalid key) with a
  second valid one configured → confirm failover actually occurs and the user gets a
  real answer, not a generic error.
- Remove all provider credentials → confirm the failure message is honest
  ("no provider configured / no compatible provider"), not a stuck spinner.

### M5 — Focus Mode / Pomodoro audio

For each of Focus Mode and Pomodoro: tap Start, let it run to alarm (or use the
shortest practical duration setting), confirm an actually audible sound plays. Repeat
after Pause → Resume, and after Reset → Start again. `primeAlarmAudio()` being present
in source is not evidence of this — only hearing the alarm counts as ANDROID/BROWSER
VERIFIED.

### M6 — Daily Routine / Plan My Day

- `/productivity/daily-routine`: create an item, mark it complete, reload, confirm the
  completion persisted and current/next/later sections still make sense.
- Plan My Day: confirm it opens, reflects Daily Routine data, and state persists across
  reload.
- Dashboard "What Next": confirm it stays consistent with the above after changes.

### M7 — Production regression (once the checkpoint is deployed)

Visit `https://allrounderhelper.vercel.app` and check: homepage loads, AI Assistant
loads and responds, Daily Routine and Plan My Day load, Focus Mode and Pomodoro pages
load, one calculator tool works, one static/legal page loads, no fatal console error on
any of these. This is a smoke pass, not a full visual audit.

## What was deliberately NOT re-done

Per Rule B / the brief's repeated instruction: no broad animation audit, no mobile
overflow audit, no full security audit, no full sitemap/routing audit, no PWA
branding audit. Nothing in this session touched those areas, so nothing needed
re-verifying in them.

## Files changed this session

- `PHASE_9_LEDGER.md` (this file, new).
- `PROJECT_BACKLOG.md` (Phase 9 entry appended).

No application source file was modified — the Step 1 spot-check found no regression,
so per Rule A/Rule 21 there was nothing to fix. No checkpoint ZIP was produced (Rule E:
documentation-only changes, no source changes, so no ZIP was created).

## Verification table

| Area | Result | Level | Evidence |
|---|---|---|---|
| Phase 8 expiry fix present & wired (Continue/Retry/Edit) | Confirmed, no regression | SOURCE VERIFIED | Direct grep + read of all 4 usages |
| Same-session vs. expired distinction logic | Correct | SOURCE VERIFIED + RUNTIME VERIFIED | 9/9 Node cases |
| Affiliate/purchase-intent detection | Correct, incl. false-positive guard | RUNTIME VERIFIED | 19/19 Node cases |
| Reload → Retry with expired image | Not executed | ENVIRONMENT BLOCKED | No browser available |
| Reload → Edit + Regenerate with expired image | Not executed | ENVIRONMENT BLOCKED | No browser available |
| Reload → Continue with expired image | Not executed | ENVIRONMENT BLOCKED | No browser available |
| Same-session control (M2) | Not executed | ENVIRONMENT BLOCKED | No browser available |
| PDF/DOCX/TXT/MD extraction in real use | Not executed | ENVIRONMENT BLOCKED | No browser available |
| Scanned PDF rasterization + vision routing | Not executed | ENVIRONMENT BLOCKED | No browser, no provider creds |
| Capability routing / failover | Not executed | ENVIRONMENT BLOCKED | No network, no provider creds |
| Live provider calls (any) | Not executed | ENVIRONMENT BLOCKED | No network, no credentials |
| Focus Mode / Pomodoro audible alarm | Not executed | ENVIRONMENT BLOCKED | No browser/device |
| Daily Routine / Plan My Day interaction | Not executed | ENVIRONMENT BLOCKED | No browser |
| Build / typecheck / oxlint | Not executed | ENVIRONMENT BLOCKED | No node_modules, no network |
| Production regression | Not executed | ENVIRONMENT BLOCKED | web_fetch not attempted this pass — see Next Step |

## Defects found

None this session.

## Fixes made

None — no defect to fix.

## Remaining manual tests (exact list, unchanged in kind from Phase 8's debt)

Everything in the M1–M7 matrix above, on real Android/browser hardware, ideally with
at least one real provider credential configured for M4.

## Next step

One concrete action: run **M1** (the reload → Retry/Edit/Continue sequence) on a real
device first — it's the highest-value test because it directly exercises the one real
defect this project's AI runtime work has found and fixed. Everything else in the
matrix is lower-risk polish-and-confirm work by comparison.
