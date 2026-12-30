// Generates index.html: the hero CSS is extracted VERBATIM from src/index.css (the
// `@layer components { ... }` block), wrapped in a minimal stand-in for the app shell
// (4rem sticky header, #main-content focus target, fixed "Ask AI" button, light/dark via
// `?dark`). Tailwind itself is NOT compiled here; the hero's CSS is plain CSS by design.
import { readFileSync, writeFileSync } from 'node:fs';
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('@layer components {'));
const inner = block.slice('@layer components {'.length, block.lastIndexOf('}'));
const shell = `
:root{--color-navy-950:#05070f;--color-navy-900:#0a0e1a;--color-navy-800:#10152a;--color-navy-700:#171d38;--color-navy-600:#232a4d;--color-navy-500:#323a63;--color-navy-400:#7b82a8;--color-navy-300:#b8bfd9;--color-navy-200:#dbdfee;--color-navy-100:#eef0f8;--color-ink-100:#eceefa;--color-ink-200:#d2d5ea;--color-ink-300:#b7bcda;--color-electric-400:#5b8dff;--color-electric-500:#3b6dfb;--color-electric-600:#2c53d6;--color-emerald-500:#17cf8f;--accent-from:#3b6dfb;--accent-to:#8b3ffb}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,ui-sans-serif,system-ui,sans-serif;background:#fff;color:#0a0e1a;-webkit-font-smoothing:antialiased}
:root.dark body{background:#05070f;color:#eceefa}
h1,h2,h3{font-family:Georgia,serif}
:focus-visible{outline:2px solid var(--color-electric-500);outline-offset:2px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
header.h{position:sticky;top:0;z-index:50;height:4rem;border-bottom:1px solid #0001;display:flex;align-items:center;padding:0 1rem;font-weight:600;background:#fffc}
:root.dark header.h{background:#0a0e1acc;border-color:#fff2}
#main-content{outline:none}
.fab{position:fixed;right:1.25rem;bottom:calc(1.25rem + env(safe-area-inset-bottom,0px));z-index:40;border-radius:999px;background:linear-gradient(135deg,#3b6dfb,#8b3ffb);color:#fff;padding:.5rem 1rem;font-size:14px;font-weight:600;height:44px;display:flex;align-items:center}
.below{padding:2rem 1rem;text-align:center}`;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${shell}\n${inner}</style></head><body><header class="h">ALLROUNDER HELPER (header 4rem)</header><div id="main-content" tabindex="-1"><div id="slot"></div><div class="below" id="below"><h1>Calculate. Plan. Study smarter.</h1><p>(regular homepage hero + rest of page continues here)</p></div></div><div class="fab">Ask AI</div><script>if(location.search.includes("dark"))document.documentElement.classList.add("dark")</script><script src="bundle.js"></script></body></html>`;
writeFileSync(new URL('./index.html', import.meta.url), html);
console.log('index.html written');
