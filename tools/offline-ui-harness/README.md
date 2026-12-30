# Offline UnlockPdfPage browser harness (stop-gap)

Created 2026-11-08 when `npm ci` was impossible (no network). It bundles the REAL `UnlockPdfPage.tsx`, the REAL unlock
logic and the REAL canvas renderer with esbuild, stubbing ONLY: the layout shell, lucide icons, framer-motion, the tool
registry, tool-history storage and `pdfjsSetup` (to inject faults and count pdf.js opens). It then drives the page in
headless Chromium with Playwright (`run-ui.cjs`, checks U1-U44 — see TEST_REPORT.md).

What it does NOT cover: Tailwind styling/layout (not compiled), the real DocumentToolLayout, SEO, routing, service worker.
Paths inside the scripts are absolute to the 2026-11-08 sandbox; edit them before reuse. Once `npm ci` works, prefer
`tests/unlockPdfPage.test.tsx` (Vitest + RTL) and a Playwright run against `npm run dev` / `vite preview`; then delete this folder.
