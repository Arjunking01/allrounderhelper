# Welcome-hero browser harness (stop-gap)

Created 2026-11-09 when `npm ci` was impossible (no network). It bundles the REAL `src/components/FirstVisitWelcomeCard.tsx`,
the REAL `useFirstVisitWelcome` / `useMascotVoice` / `useReducedMotion` hooks and the REAL preferences store with esbuild
(real React 19), and renders them in headless Chromium. The hero CSS is extracted VERBATIM from `src/index.css`
(`make-page.mjs`).

Replaced by thin shims (`shims/`): `framer-motion` (plain elements, so **animation is not exercised**), `lucide-react`
(simple SVGs) and `zustand` (a ~10-line store). The app shell is a stand-in (4rem sticky header, `#main-content`, a fixed
"Ask AI" pill). Tailwind is NOT compiled (the hero's CSS is plain CSS on purpose). `speechSynthesis` is a recording stub
in `behave.cjs`, so **no audio is produced or heard**.

- `build.sh`   bundle + generate `index.html` (env `ESBUILD`, `REACT_DIR`)
- `shots.cjs`  screenshots at 13 viewports (light, and dark at 4) -> `screenshots/` + `metrics.json`
- `checks.cjs` 3 variants (normal, 150% root font size, 40-char name) x 13 viewports: horizontal overflow, title overflow,
  bubble/mascot overlap, mascot visible + square + inside its box, nothing interactive under the fixed Ask-AI button once scrolled to the end
- `behave.cjs` 39 behaviour checks (first visit, existing user, tour gating, voice on/off/unsupported/blocked, replay,
  StrictMode, skip/save-name, reload, keyboard order, a11y structure)

Run: `ESBUILD=... REACT_DIR=<dir with react,react-dom> ./build.sh`, serve this folder (`python3 -m http.server 8777`), then
`PLAYWRIGHT_DIR=<playwright path> PORT=8777 node behave.cjs` (same for `checks.cjs`, `shots.cjs screenshots`).

Once `npm ci` works, prefer `tests/welcomeHero.test.tsx` + `tests/mascotVoice.test.tsx` (Vitest) and a Playwright run
against `npm run dev` / `vite preview` on real devices; then delete this folder.
