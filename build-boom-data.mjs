// Build Poke'Boom v0.5.02 data files in the same schema as the guide's
// win-rules.json / win-targets.json so the existing solver can be rebuilt
// with Boom data via an esbuild alias (no guide site changes).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const guide = join(here, '..', 'pokecatch-online-guide');
const boomArchive = join(guide, 'scripts', 'cache', 'pokeboom', '0.5.02');
const pcData = join(guide, 'docs', '.vitepress', 'data');

const boom = JSON.parse(readFileSync(join(boomArchive, 'boom-data.json'), 'utf8')).namespaces;
const bundle = readFileSync(join(boomArchive, 'browser-entry.js'), 'utf8');
const pcRules = JSON.parse(readFileSync(join(pcData, 'win-rules.json'), 'utf8'));
const pcTargets = JSON.parse(readFileSync(join(pcData, 'win-targets.json'), 'utf8'));
const pcIndex = JSON.parse(readFileSync(join(pcData, 'pokemon-index.json'), 'utf8'));

const meta = {
  version: '0.5.02',
  build: '487adf5665339a50294c8a1b',
  sha256: createHash('sha256').update(bundle).digest('hex')
};

// ---------- Boom boss table (Pe=[...] in browser-entry.js) ----------
function extractBossTable() {
  const i = bundle.indexOf('Pe=[{id:145,weather:"storm"');
  if (i < 0) throw new Error('Boom boss table not found');
  const start = i + 3; // after 'Pe='
  let depth = 0, inStr = null, esc = false, end = -1;
  for (let j = start; j < bundle.length; j++) {
    const ch = bundle[j];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) { end = j; break; } }
  }
  const stub = () => ({});
  return new Function('Me', 'i', 'P', 'return (' + bundle.slice(start, end + 1) + ')')(stub, {}, {});
}
const boomBosses = extractBossTable();
const pcById = new Map(pcTargets.zones.map(z => [z.id, z]));
const zones = boomBosses.map(b => {
  const pc = pcById.get(b.id) || {};
  return {
    id: b.id, level: b.level || 100, hp: b.hp, power: b.power,
    weather: b.weather ?? null, region: b.region,
    ...(pc.adj ? { adj: pc.adj } : {}),
    ...(pc.tiers ? { tiers: pc.tiers } : {}),
    ...(pc.eliteId !== undefined ? { eliteId: pc.eliteId } : {}),
    ...(pc.chroma ? { chroma: pc.chroma } : {}),
    ...(b.burst ? { burst: b.burst } : {}),
    ...(b.when ? { when: b.when } : {}),
    ...(b.moon ? { moon: b.moon } : {}),
    ...(b.shinyOnly ? { shinyOnly: b.shinyOnly } : {}),
    ...(b.noElite ? { noElite: b.noElite } : {})
  };
});

// ---------- win-rules-boom.json ----------
const overrides = boom.CONFIG.MOVE_POWER_OVERRIDES || {};
const statusEffects = boom.STATUS.MOVES || {};
// Superset: start from the PokeCatch move table (its keys cover every ban
// entry the save can carry) and override with Boom's own move data, so
// parseBox accepts banned moves while Boom mons fight with Boom values.
const moves = {};
for (const [key, move] of Object.entries(pcRules.moves)) {
  const boomMove = boom.MOVES[key];
  const out = {
    type: move.type,
    cat: move.cat,
    power: move.power,
    accuracy: move.accuracy
  };
  if (move.effect !== undefined) out.effect = move.effect;
  if (move.chance !== undefined) out.chance = move.chance;
  if (boomMove) {
    out.type = boomMove.type;
    out.cat = boomMove.cat;
    out.power = Object.hasOwn(overrides, key) ? overrides[key] : boomMove.power;
    out.accuracy = (Number(boomMove.acc) || 100) / 100;
    const fx = statusEffects[key];
    if (fx) { out.effect = fx[0]; out.chance = fx[1] / 100; }
    else { delete out.effect; delete out.chance; }
  }
  moves[key] = out;
}
for (const [key, move] of Object.entries(boom.MOVES)) {
  if (moves[key]) continue;
  const out = {
    type: move.type,
    cat: move.cat,
    power: Object.hasOwn(overrides, key) ? overrides[key] : move.power,
    accuracy: (Number(move.acc) || 100) / 100
  };
  const fx = statusEffects[key];
  if (fx) { out.effect = fx[0]; out.chance = fx[1] / 100; }
  moves[key] = out;
}
const stats = {};
for (const row of boom.POKEDEX) {
  if (!row || !row.stats || !row.types) continue;
  stats[row.id] = { base: row.stats, types: row.types, learn: row.learn || [] };
}
// Formes are not separate POKEDEX rows in Boom v0.5.02: the game resolves
// them through FORMS.LIST (types may change, stats stay at the base
// species' values). Add them so parseBox accepts box entries with forme ids
// (Unown letters, Pika'Squette, Castform/Deoxys/Giratina/Kyurem/... formes).
const byId = new Map(boom.POKEDEX.map(r => [r.id, r]));
for (const form of (boom.FORMS && boom.FORMS.LIST) || []) {
  const base = byId.get(form.base);
  if (!base) continue;
  stats[form.id] = { base: base.stats, types: form.types || base.types, learn: base.learn || [] };
}
const unown = byId.get(201);
for (let letter = 1; letter <= 26; letter++) {
  stats[20100 + letter] = { base: unown.stats, types: unown.types, learn: unown.learn || [] };
}
const rules = {
  ...pcRules,
  ...meta,
  battle: { scopedNight: false, jointSwitch: true, trainerChance: 0 },
  signature: boom.CONFIG.SIGNATURE_POWER || pcRules.signature,
  stats,
  moves,
  immunity: pcRules.immunity,
  levelGap: boom.CONFIG.LEVEL_GAP,
  enemyDamage: boom.CONFIG.ENEMY_DAMAGE,
  statusFx: boom.CONFIG.STATUS_FX,
  bossStatus: { ...pcRules.bossStatus, ...boom.CONFIG.BOSS_STATUS },
  stall: boom.CONFIG.STALL_ROUNDS,
  rounds: boom.CONFIG.MAX_ROUNDS,
  statusChance: boom.CONFIG.STATUS_MOVE_CHANCE,
  fullPara: boom.CONFIG.FULL_PARA_CHANCE,
  thaw: boom.CONFIG.THAW_CHANCE,
  confusion: boom.CONFIG.CONFUSION_SELF_HIT,
  crit: boom.CONFIG.CRIT_CHANCE,
  critMult: boom.CONFIG.CRIT_MULT,
  levelScale: boom.CONFIG.HP_LEVEL_SCALE,
  maxHpScale: boom.CONFIG.HP_LEVEL_MAX,
  hpBoost: boom.CONFIG.HP_BOOST,
  chart: boom.TYPE_CHART,
  rage: boom.CONFIG.LEGEND_ZONE.RAGE,
  burst: boom.CONFIG.LEGEND_ZONE.BURST
};
writeFileSync(join(here, 'boom-win-rules.json'), JSON.stringify(rules));

// ---------- win-targets-boom.json ----------
const boomRegions = (boom.STORY.REGIONS || []).map(r => r.key).filter(Boolean);
const undergroundThemes = (boom.CONFIG.UNDERGROUND.THEMES || []).map(t => t.key);
// Build underground theme objects in the guide's schema (id/key + types).
const ugThemes = undergroundThemes.map((key, i) => ({
  ...(pcTargets.underground.themes.find(t => t.key === key) || { key, id: i, types: [] })
}));
const targets = {
  ...pcTargets,
  ...meta,
  zones,
  regions: boomRegions,
  shinyTargets: (pcTargets.shinyTargets || []).filter(id => stats[id]),
  leagues: (pcTargets.leagues || []).filter(l => boomRegions.includes(l.region)),
  events: (pcTargets.events || []).filter(e => e && (!e.id || stats[e.id])),
  underground: { ...pcTargets.underground, themes: ugThemes },
  // Boom v0.5.02 has no Kalos, no mega chapter raids, no public chapter raids.
  extraZones: (pcTargets.extraZones || []).filter(z => boomRegions.includes(z.region)),
  chapterRaids: [],
  leagueTiers: boom.CONFIG.ELITE.TIERS,
  elite: boom.CONFIG.ELITE,
  legendZone: boom.CONFIG.LEGEND_ZONE,
  bloc: { ...pcTargets.bloc, bosses: boom.CONFIG.BLOC_BOSS.BOSSES },
  types: pcTargets.types
};
writeFileSync(join(here, 'boom-win-targets.json'), JSON.stringify(targets));

// ---------- pokemon-index-boom.json ----------
const index = {};
for (const [id, row] of Object.entries(pcIndex)) {
  if (Number.isInteger(Number(id)) && stats[id]) index[id] = row;
}writeFileSync(join(here, 'boom-pokemon-index.json'), JSON.stringify(index));

// ---------- box-rules-boom.json ----------
const boxRules = JSON.parse(readFileSync(join(pcData, 'box-rules.json'), 'utf8'));
writeFileSync(join(here, 'boom-box-rules.json'), JSON.stringify({
  ...boxRules,
  version: meta.version,
  build: meta.build
}));

// ---------- win-reference-boom.json ----------
const winRef = JSON.parse(readFileSync(join(pcData, 'win-reference.json'), 'utf8'));
writeFileSync(join(here, 'boom-win-reference.json'), JSON.stringify({
  ...winRef,
  ...meta
}));

console.log('Boom data written:');
console.log('  rules: stats', Object.keys(stats).length, 'moves', Object.keys(moves).length);
console.log('  targets: zones', zones.length, 'regions', boomRegions.join(','), 'ug themes', undergroundThemes.join(','));
console.log('  index:', Object.keys(index).length);
