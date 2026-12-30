// Makes js/ from the files here:  npm install, then npm run build. The page itself needs no build.
import fs from 'node:fs';
import { build } from 'esbuild';

fs.rmSync('../js', { recursive: true, force: true });
await build({
  entryPoints: ['stage.js', 'islands.jsx'],
  outdir: '../js',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  // The components' styles are in ../board.css, in the page's own look.
  loader: { '.css': 'empty' },
});
fs.copyFileSync('react-bits/LICENSE.md', '../js/react-bits-LICENSE.md');
for (const f of fs.readdirSync('../js')) console.log(f, (fs.statSync(`../js/${f}`).size / 1024).toFixed(0), 'KB');
