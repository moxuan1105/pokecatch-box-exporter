// Rebuild solver-worker.js from the guide's production Underground solver.
// Usage: node build-solver.mjs
// Requires the guide checkout next to this folder (or GUIDE_ROOT=...).
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const guideRoot = resolve(process.env.GUIDE_ROOT || join(here, '..', 'pokecatch-online-guide-main'));
const esbuildMain = join(guideRoot, 'node_modules', 'esbuild', 'lib', 'main.js');
if (!existsSync(esbuildMain)) {
  console.error('esbuild not found at ' + esbuildMain + '\nRun `npm ci` in the guide checkout first, or set GUIDE_ROOT.');
  process.exit(1);
}
const { build } = await import(pathToFileURL(esbuildMain).href);

const result = await build({
  entryPoints: [join(here, 'solver-entry.js')],
  outfile: join(here, 'solver-worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome116'],
  loader: { '.json': 'json' },
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
  metafile: true
});
const bytes = result.metafile.outputs[Object.keys(result.metafile.outputs)[0]].bytes;
console.log('solver-worker.js built: ' + (bytes / 1024 / 1024).toFixed(2) + ' MB');
