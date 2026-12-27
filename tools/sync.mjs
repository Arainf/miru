// Copies Miru Focus and the code that runs it from the app into engine/, so the page reads exactly as Miru does.
// Run it after the model changes:  node tools/sync.mjs [folder of the app]
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const SITE = path.dirname(import.meta.dirname);
const APP = path.resolve(process.argv[2] ?? path.join(SITE, '../mlbb-hud-reader'));
const OUT = path.join(SITE, 'engine');
const from = createRequire(path.join(APP, 'package.json'));
const reader = createRequire(path.join(APP, 'packages/reader/package.json'));
const { build } = await import(pathToFileURL(from.resolve('esbuild')).href);

const ort = path.dirname(reader.resolve('onnxruntime-web/wasm'));
fs.copyFileSync(path.join(ort, 'ort.wasm.bundle.min.mjs'), path.join(OUT, 'ort.mjs'));
fs.copyFileSync(path.join(ort, 'ort-wasm-simd-threaded.wasm'), path.join(OUT, 'ort.wasm'));

await build({
  stdin: {
    contents: `export { openModel, MODEL_NAME } from './model';
      export { step, initialState } from './rules';`,
    resolveDir: path.join(APP, 'packages/reader/src'),
  },
  outfile: path.join(OUT, 'reader.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  plugins: [
    {
      name: 'runtime',
      setup(b) {
        b.onResolve({ filter: /^onnxruntime-web\/wasm$/ }, () => ({ path: './ort.mjs', external: true }));
        b.onResolve({ filter: /\.wasm\?url$/ }, () => ({ path: 'wasm', namespace: 'wasm' }));
        b.onLoad({ filter: /.*/, namespace: 'wasm' }, () => ({
          contents: `export default new URL('./ort.wasm', import.meta.url).href`,
        }));
      },
    },
  ],
});

const name = /MODEL_NAME = '([^']+)'/.exec(
  fs.readFileSync(path.join(APP, 'packages/reader/src/model.ts'), 'utf8'),
)[1];
fs.copyFileSync(path.join(APP, `apps/web/public/models/${name}.onnx`), path.join(OUT, 'model.onnx'));
for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1e6).toFixed(2), 'MB');
console.log('Model:', name);
