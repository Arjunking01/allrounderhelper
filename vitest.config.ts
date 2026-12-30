import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

// Deliberately separate from vite.config.ts rather than merging into it: this repo has no
// existing test setup, and keeping it isolated means it can't affect the production build in
// any way. jsdom is a JS-only DOM implementation — it gives real component mounts, real React
// effects, and real StrictMode double-invoke behavior, but NOT real layout/paint, not a real
// SpeechSynthesis implementation, and no screenshots. See tests/README.md for exactly what
// this does and doesn't prove.
export default defineConfig({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the repo's top-level
  // `vite` (v8) and vitest's own nested `vite` dependency are two separate installed copies
  // whose Plugin types are structurally incompatible at the type level only — a known
  // category of duplicate-package type mismatch, not a real runtime problem (the suite runs
  // correctly; this is test tooling config, not application code). A cast to the other
  // package's exact type isn't straightforward to name from here, so `any` is the pragmatic
  // escape hatch, scoped to this one line.
  plugins: [react() as any],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
  },
});
