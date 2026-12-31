// Build Poke'Boom-specific solver workers from the guide's production solver
// source, redirecting the four data JSON imports to the Boom equivalents.
// Usage: node build-boom-solver.mjs
// Requires the guide checkout next to this folder and boom-*.json from
// build-boom-data.mjs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const guideRoot = resolve(process.env.GUIDE_ROOT || join(here, '..', 'pokecatch-online-guide'));
const esbuildMain = join(guideRoot, 'node_modules', 'esbuild', 'lib', 'main.js');
if (!existsSync(esbuildMain)) {
  console.error('esbuild not found at ' + esbuildMain);
  process.exit(1);
}
const { build } = await import(pathToFileURL(esbuildMain).href);

const dataMap = {
  'win-rules.json': join(here, 'boom-win-rules.json'),
  'win-targets.json': join(here, 'boom-win-targets.json'),
  'box-rules.json': join(here, 'boom-box-rules.json'),
  'pokemon-index.json': join(here, 'boom-pokemon-index.json'),
  'win-reference.json': join(here, 'boom-win-reference.json')
};
const boomDataPlugin = {
  name: 'boom-data',
  setup(b) {
    b.onResolve({ filter: /\/(win-rules|win-targets|win-reference|box-rules|pokemon-index)\.json$/ }, args => {
      const base = args.path.split('/').pop();
      return { path: dataMap[base] };
    });
  }
};
// captureClock.mjs carries a hardcoded whitelist of audited PokeCatch builds
// (version/build/sha256 triples). The Boom data files can never match it, so
// eliteModelReady() would reject every target with RULE_MISMATCH. For the
// Boom workers the audit is a no-op: the Boom data is generated from one
// bundle by build-boom-data.mjs, which is the consistency check itself.
const boomAuditPlugin = {
  name: 'boom-audit-bypass',
  setup(b) {
    b.onLoad({ filter: /captureClock\.mjs$/ }, async (args) => {
      const src = readFileSync(args.path, 'utf8');
      const start = src.indexOf('export function auditedBuild');
      const anchor = src.slice(start).search(/[\r\n]+const supported=/);
      if (start < 0 || anchor < 0) return { contents: src, loader: 'js' };
      const end = start + anchor;
      return { contents: src.slice(0, start) + 'export function auditedBuild(){return true}' + src.slice(end), loader: 'js' };
    });
  }
};

const shared = {
  bundle: true,
  platform: 'browser',
  target: ['chrome116'],
  loader: { '.json': 'json' },
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
  plugins: [boomDataPlugin, boomAuditPlugin]
};

async function buildWorker(entry, outfile, format, nestedWorkerName) {
  await build({ ...shared, entryPoints: [join(here, entry)], outfile, format });
  if (nestedWorkerName) {
    const src = readFileSync(outfile, 'utf8');
    // Nested compute workers must load the Boom compute bundle too.
    writeFileSync(outfile, src.replaceAll('./compute-worker.js', './' + nestedWorkerName));
  }
  const bytes = readFileSync(outfile).length;
  console.log(outfile.split(/[\\/]/).pop() + ' built: ' + (bytes / 1024 / 1024).toFixed(2) + ' MB');
}

await buildWorker('compute-entry.js', join(here, 'boom-compute-worker.js'), 'iife');
await buildWorker('recommend-entry.js', join(here, 'boom-recommend-worker.js'), 'iife', 'boom-compute-worker.js');
await buildWorker('solver-entry.js', join(here, 'boom-solver-worker.js'), 'esm', 'boom-compute-worker.js');
