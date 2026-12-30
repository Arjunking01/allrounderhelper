#!/usr/bin/env bash
# Bundles the REAL src/components/FirstVisitWelcomeCard.tsx + real hooks + real preferences store
# with esbuild. Only framer-motion, lucide-react and zustand are replaced by thin shims
# (shims/), because they were not installable offline; animation is therefore NOT exercised.
# Env: ESBUILD (path to esbuild), REACT_DIR (dir holding react + react-dom).
set -euo pipefail
cd "$(dirname "$0")"
ESBUILD="${ESBUILD:-esbuild}"; REACT_DIR="${REACT_DIR:-../../node_modules}"
"$ESBUILD" entry.tsx --bundle --outfile=bundle.js --jsx=automatic --loader:.png=dataurl \
  --define:process.env.NODE_ENV='"development"' --log-level=error \
  --alias:@=../../src --alias:framer-motion=./shims/framer-motion.tsx \
  --alias:lucide-react=./shims/lucide-react.tsx --alias:zustand=./shims/zustand.ts \
  --alias:react="$REACT_DIR/react" --alias:react-dom="$REACT_DIR/react-dom"
node make-page.mjs
