// Smoke test: run the built seed-box.js in a stubbed browser context with the
// same fixture save the guide's ug-seed-export.test.mjs uses, then accept the
// result with the guide's parseBox (restoreSeed + attachReserve).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const guideRoot = new URL('../pokecatch-online-guide-main/', import.meta.url);
const { parseBox } = await import(new URL('docs/.vitepress/theme/utils/box.mjs', guideRoot).href);
const { seedRules } = await import(new URL('docs/.vitepress/theme/utils/ugSeedExport.mjs', guideRoot).href);

const time = Date.parse('2026-12-30T07:00:00Z');

function fixtureSave() {
  const s = {
    v: 2, trainer: { id: 'unit-private', since: 15 }, mega: { r0: 1 },
    travel: { to: ['johto', 'hoenn', 'sinnoh', 'unova', 'kalos'] },
    adv: { badges: ['Forêt'], chapter: 101, unlocked: 102 }, autoSwitch: false,
    dex: Object.fromEntries([25, 564, 566, 696, 698].map((id) => [id, { shiny: id === 25 }])),
    seen: { 493: true },
    mons: [25, 130, 49301].map((id, i) => ({ uid: 'private-' + i, id, shiny: i === 0, rank: 3, level: 90, ban: ['thunderbolt'], reg: 'kanto' })),
    under: {
      n: 104, sent: 8, day: '2026-12-30', slots: [], extra: 3, best: 15, top: 175, rec: 1,
      used: Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['private-' + (i + 1), 1])),
      plates: { dragon: 1 }, next: ['industrial', 'crystal', 'flooded', 'volcanic']
    }
  };
  s.fmt = 2;
  s.mz = {
    dx: 1, s: [493], w: [], r: ['kanto'],
    m: s.mons.map(({ uid, id, level, reg, ...rest }) => [uid, id, level, 0, 0, null, 0, rest])
  };
  s.dex = Object.fromEntries(Object.entries(s.dex).map(([id, d]) => [id, [1, 2, 0, d.shiny]]));
  delete s.mons;
  delete s.seen;
  return s;
}

function runAttach(bundleSrc, save, { build = seedRules.build, script = seedRules.script, screen = true } = {}) {
  const origin = 'https://pokecatch-online.app';
  const documentStub = {
    documentElement: { getAttribute: () => build },
    scripts: [{ src: origin + script }],
    querySelector() {
      if (!screen) return null;
      return {
        querySelector(css) {
          const i = Number(css.match(/data-bay="(\d)"/)?.[1]);
          return {
            querySelector: (key) => key === '.ug-scene.t-' + (save.under?.next?.[i] ?? '')
          };
        }
      };
    }
  };
  const win = {}; win.top = win;
  const context = {
    location: { origin },
    window: win,
    document: documentStub,
    Date: class extends Date { static now() { return time; } },
    btoa, atob, URL, Blob,
    localStorage: { getItem: () => null },
    setTimeout() {}
  };
  context.globalThis = context;
  runInNewContext(bundleSrc, context);
  assert.equal(typeof context.PokeCatchSeed.attach, 'function');
  return context.PokeCatchSeed.attach(save);
}

const bundle = fs.readFileSync(new URL('./seed-box.js', import.meta.url), 'utf8');

test('attach produces the bookmark v1.2.1 seed and the guide accepts it', () => {
  const box = runAttach(bundle, fixtureSave());
  assert.equal(box.bookmarkVersion, '1.2.1');
  assert.equal(box.undergroundSeedIssue, undefined);
  assert.equal(box.undergroundSeed.shown.length, 4);
  assert.equal(JSON.stringify(box.undergroundSeed.shown), JSON.stringify(['industrial', 'crystal', 'flooded', 'volcanic']));
  assert.equal(box.undergroundSeed.sent, 8);
  assert.equal(box.undergroundSeed.rows.length, 2);
  // The reserve is intentionally omitted to stay inside the guide's quota.
  assert.equal('undergroundReserve' in box, false);
  const parsed = parseBox(JSON.stringify(box));
  assert.equal(parsed.undergroundSeedIssue, undefined);
  assert.equal(parsed.undergroundSeed.shown.length, 4);
});

test('off-screen export keeps SCREEN issue and the guide offers manual fill', () => {
  const box = runAttach(bundle, fixtureSave(), { screen: false });
  assert.equal(box.undergroundSeedIssue, 'SCREEN');
  assert.equal(box.undergroundSeed.shown.length, 0);
  const parsed = parseBox(JSON.stringify(box));
  assert.equal(parsed.undergroundSeedIssue, 'SCREEN');
});

test('unknown build is reported as VERSION', () => {
  const box = runAttach(bundle, fixtureSave(), { build: '0000000000', script: '/bundle/app.0000000000.js' });
  assert.equal(box.undergroundSeedIssue, 'VERSION');
  assert.equal('undergroundSeed' in box, false);
  const parsed = parseBox(JSON.stringify(box));
  assert.equal(parsed.undergroundSeedIssue, 'VERSION');
});

test('busy state (teams still out) is reported as BUSY', () => {
  const save = fixtureSave();
  save.under.slots = [{ mons: [{ uid: 'private-0', id: 25, level: 90 }] }];
  const box = runAttach(bundle, save);
  assert.equal(box.undergroundSeedIssue, 'BUSY');
  const parsed = parseBox(JSON.stringify(box));
  assert.equal(parsed.undergroundSeedIssue, 'BUSY');
});
