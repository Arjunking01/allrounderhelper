import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const SRC = '/home/claude/work/allrounder-helper-handoff-phase3a-hardening/src';
const S = '/home/claude/harness/ui/stubs';
const exact = {
  '@/components/DocumentToolLayout': `${S}/Layout.tsx`, 'lucide-react': `${S}/lucide.tsx`, 'framer-motion': `${S}/framer.tsx`,
  '@/data/documentToolsRegistry': `${S}/registry.ts`, '@/hooks/useToolHistory': `${S}/history.ts`,
};
await build({
  entryPoints: ['/home/claude/harness/ui/entry.tsx'], bundle: true, format: 'esm', outfile: '/tmp/bh/ui.js', jsx: 'automatic', logLevel: 'warning',
  nodePaths: ['/home/claude/.npm-global/lib/node_modules'], define: { 'process.env.NODE_ENV': '"development"' },
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      if (exact[a.path]) return { path: exact[a.path] };
      if (a.path.endsWith('/pdfjsSetup') ) return { path: `${S}/pdfjsSetup.ts` };
      if (a.path.startsWith('@/')) return b.resolve('./' + a.path.slice(2), { resolveDir: SRC, kind: a.kind });
    });
  } }],
});
console.log('built');
