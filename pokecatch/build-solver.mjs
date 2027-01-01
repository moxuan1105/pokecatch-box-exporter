// Rebuild solver-worker.js and compute-worker.js from the guide's production
// Underground solver.
// Usage: node build-solver.mjs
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

const shared = {
  bundle: true,
  platform: 'browser',
  target: ['chrome116'],
  loader: { '.json': 'json' },
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
  metafile: true
};

const solver = await build({
  ...shared,
  entryPoints: [join(here, '..', 'shared', 'entries', 'solver-entry.js')],
  outfile: join(here, 'workers', 'solver-worker.js'),
  format: 'esm'
});
const compute = await build({
  ...shared,
  entryPoints: [join(here, '..', 'shared', 'entries', 'compute-entry.js')],
  outfile: join(here, 'workers', 'compute-worker.js'),
  // Classic worker so the solver worker can spawn nested slots directly.
  format: 'iife'
});
const recommend = await build({
  ...shared,
  entryPoints: [join(here, '..', 'shared', 'entries', 'recommend-entry.js')],
  outfile: join(here, 'workers', 'recommend-worker.js'),
  // Classic worker spawned by solver-host for elite / bloc / candy / world.
  format: 'iife'
});

function report(meta, label) {
  const key = Object.keys(meta.metafile.outputs)[0];
  const bytes = meta.metafile.outputs[key].bytes;
  console.log(label + ' built: ' + (bytes / 1024 / 1024).toFixed(2) + ' MB');
}
report(solver, 'solver-worker.js');
report(compute, 'compute-worker.js');
report(recommend, 'recommend-worker.js');
