// Build seed-box.js from the guide's bookmark v1.2.1 pipeline so the
// extension's guide-bound Box always matches the guide's pickBox output
// (the Underground seed "used" indices depend on that exact roster order).
// Usage: node build-seed.mjs
// Requires the guide checkout next to this folder (or GUIDE_ROOT=...).
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const guideRoot = resolve(process.env.GUIDE_ROOT || join(here, '..', '..', 'pokecatch-online-guide'));
const esbuildMain = join(guideRoot, 'node_modules', 'esbuild', 'lib', 'main.js');
if (!existsSync(esbuildMain)) {
  console.error('esbuild not found at ' + esbuildMain + '\nRun `npm ci` in the guide checkout first, or set GUIDE_ROOT.');
  process.exit(1);
}
const { build } = await import(pathToFileURL(esbuildMain).href);

const seed = await build({
  entryPoints: [join(here, '..', 'shared', 'entries', 'seed-entry.js')],
  outfile: join(here, 'seed-box.js'),
  bundle: true,
  platform: 'browser',
  target: ['chrome116'],
  format: 'iife',
  loader: { '.json': 'json' },
  alias: { '@guide': join(guideRoot, 'docs', '.vitepress', 'theme', 'utils') },
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
  metafile: true
});

const key = Object.keys(seed.metafile.outputs)[0];
console.log('seed-box.js built: ' + (seed.metafile.outputs[key].bytes / 1024 / 1024).toFixed(2) + ' MB');
