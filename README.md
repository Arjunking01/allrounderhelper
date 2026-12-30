# ALLROUNDER HELPER

**The Student Operating System.** Calculators, planners, document tools, and a multi-provider
AI assistant students actually use, in one place.

- Production: https://allrounderhelper.vercel.app
- Repository: https://github.com/Arjunking01/allrounderhelper

## Project boundaries

This is a standalone project. It is kept strictly separate from two sibling projects,
**artistic.Aura** and **ALLROUNDER CALCULATOR** — their source code, deployments, and
configuration are never modified from here. The one intentional connection is that this app
*consumes* artistic.Aura's public product recommendation feed as a read-only client (see
`src/features/affiliate/`) — it never writes back to it or duplicates its product catalogue.

## Features

- **AI Assistant** — nine pluggable AI providers with fallback routing, attachments, retry,
  edit/regenerate, and persisted conversation history (`src/features/ai/`)
- **Academic calculators** — grade/GPA and related tools, each showing its formula, not just a
  result (`src/features/academic/`)
- **Productivity** — Daily Routine, Plan My Day, Focus Mode, Pomodoro, goals, habits, a
  deterministic "what should I do next" suggestion engine (`useWhatNext`,
  `src/features/productivity/`)
- **Document tools** — PDF utilities, OCR (`src/features/document/`)
- **Homepage mascot companion** — first-visit welcome, returning-visitor greeting, optional
  voice (browser `SpeechSynthesis`), contextual tool suggestions — see
  `src/hooks/useFirstVisitWelcome.ts` and `src/components/OnboardingTour.tsx` for the lifecycle
  this is built on, and their inline comments for two real bugs already found and fixed there
- **Affiliate recommendations** — a small, dismissible, clearly-labeled product bar consuming
  artistic.Aura's live feed (`src/features/affiliate/`)
- Installable PWA (`vite-plugin-pwa`)

## Architecture

- `src/pages/` — route-level pages; `src/pages/dashboard/` is the logged-in-style dashboard
  area (Settings, etc.)
- `src/features/*` — one folder per product area (see Features above); each is reasonably
  self-contained (its own `components/`, `logic/`, `hooks/` as needed)
- `src/components/` — shared, cross-feature components
- `src/hooks/` — shared hooks
- `src/lib/store/preferences.ts` — the single Zustand preferences store (display name, accent,
  reduce-motion, UI sound, mascot voice). There is deliberately no second
  preferences/identity store anywhere in the app — extend this one rather than adding another.
- `src/lib/` — other small shared utilities (greeting text, audio, markdown rendering)
- `api/ai/*.ts` — serverless functions, one per AI provider
- `tests/` — Vitest + React Testing Library + jsdom test suite (`tests/README.md` explains
  exactly what it does and doesn't prove)

State management is intentionally plural, not a single global store: a few small Zustand
stores for cross-cutting preferences, plus many feature-scoped `useLocalStorage`-backed hooks
(recent tools, conversations, tasks/goals/habits, etc.) for data that only one feature cares
about. Keep that pattern rather than consolidating it without a specific reason to.

## Requirements

- Node 22 (what this project is developed and verified against)
- npm (the single documented package manager — see `package-lock.json`; do not introduce a
  second lockfile for a different package manager)

## Setup

```bash
npm install
cp .env.example .env   # fill in whichever AI provider keys you want enabled locally
npm run dev
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc -b && vite build` — full typecheck + production build |
| `npm run lint` | `oxlint` |
| `npm run test` | `vitest run` — the real component test suite |
| `npm run preview` | Preview a production build locally |

## Environment variables

See `.env.example` for the full, current list of real variable names (no values). Server-side
AI provider keys live in `api/`; `VITE_*`-prefixed variables are client-side feature flags
(e.g. `VITE_OPENAI_ENABLED`), not secrets.

## Testing

`npm run test` runs real React component tests against jsdom — actual component mounts, real
effects, real `StrictMode` double-invoke behavior, real user interactions. It is **not** a
real browser: no real layout/paint, no real audio, no screenshots. See `tests/README.md` for
the full explanation, and `TEST_REPORT.md` for current results.

## Known limitations

See `PHASE_STATUS.md` for the current phase-by-phase status, and `TEST_REPORT.md` for exactly
what has and hasn't been verified. In short: Phase 1 (homepage/mascot) is code-complete but
several things need a real browser to finish verifying (visual sizing, all seven responsive
breakpoints, actual synthesized audio, a full accessibility pass). Phase 2 (affiliate feed) has
one real placement shipped against the real live feed. Known-password PDF unlocking now exists (`/document-tools/unlock-pdf`; never cracking or bypass). PDF text/image/annotation editing and a wider application-reliability pass are not yet started. Authoritative status: top of `PHASE_STATUS.md`.
