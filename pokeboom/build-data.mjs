// Build Poke'Boom v0.5.02 data files in the same schema as the guide's
// win-rules.json / win-targets.json so the existing solver can be rebuilt
// with Boom data via an esbuild alias (no guide site changes).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const guide = join(here, '..', '..', 'pokecatch-online-guide');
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

// ---------- Inline formes registered at runtime in browser-entry.js ----------
// Names for formes we synthesize here (used by the pokemon index below).
const inlineNames = {};
// 1) installUnovaNative(a, {...}) carries full dex entries for the seasonal
//    Deerling/Sawsbuck formes (serverUnovaContent gate, data shipped inline).
function extractBalanced(src, from, open, close) {
  const start = src.indexOf(open, from);
  if (start < 0) throw new Error(`balanced scan: ${open} not found`);
  let depth = 0, inStr = null, esc = false, end = -1;
  for (let j = start; j < src.length; j++) {
    const ch = src[j];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) { end = j; break; } }
  }
  if (end < 0) throw new Error('balanced scan: unterminated');
  return src.slice(start, end + 1);
}
const unovaCall = bundle.indexOf(')(a,{"forms":[{"id":58501');
if (unovaCall >= 0) {
  const unova = new Function('return (' + extractBalanced(bundle, unovaCall + 4, '{', '}') + ')')();
  for (const entry of unova.dex || []) {
    if (entry && entry.stats && entry.types) {
      stats[entry.id] = { base: entry.stats, types: entry.types, learn: entry.learn || [] };
      inlineNames[entry.id] = entry.name;
    }
  }
}
// 2) Pika'Squette (90025): a SPECIALS clone of Pikachu (stats/learn inherited
//    from base 25, only the id/name/flags change).
const specialsMatch = bundle.match(/\[\{id:90025,base:25,name:"([^"]+)"\}\]/);
if (specialsMatch && stats[25]) {
  stats[90025] = { base: stats[25].base, types: stats[25].types, learn: stats[25].learn };
  inlineNames[90025] = specialsMatch[1];
}
// 3) Holiday Pikachu (90125): holidayForm26 pushes a full entry (electric/ice,
//    own stats + learn list) at runtime.
const holidayIdx = bundle.indexOf('function holidayForm26');
if (holidayIdx >= 0) {
  const learnSrc = extractBalanced(bundle, bundle.indexOf('const learn=', holidayIdx), '[', ']');
  const learn = new Function('return (' + learnSrc + ')')();
  const statsKeyAt = bundle.indexOf('stats:{hp:', holidayIdx);
  const statsSrc = extractBalanced(bundle, statsKeyAt + 'stats:'.length, '{', '}');
  const holidayStats = new Function('return (' + statsSrc + ')')();
  const typesKeyAt = bundle.indexOf('types:[', holidayIdx);
  const typesSrc = extractBalanced(bundle, typesKeyAt + 'types:'.length, '[', ']');
  const holidayTypes = new Function('return (' + typesSrc + ')')();
  const nameMatch = bundle.slice(holidayIdx, holidayIdx + 800).match(/name:"([^"]+)"\s*,unique/);
  stats[90125] = { base: holidayStats, types: holidayTypes, learn };
  inlineNames[90125] = nameMatch ? nameMatch[1] : '圣诞皮卡丘';
}
// Inline forme names go into the pokemon index so recommendations can show
// them; unknown ids (Kalos species 651-721, megas 70000+species*10+n, region
// formes) stay server-side in Boom and are skipped by parseBox.

// ---------- Native Kalos / mega / region-form data from local-start-worker.js ----------
// browser-entry.js only ships the 649-species core; the client's local battle
// worker (public static file, no login needed) carries the Kalos expansion:
// baseInputs() (species 650-721), megaInputs() (mega formes), regular/split/
// trim/pattern/weather/female forms, the `learned` extra-move table and
// definitions3 (Boom's Kalos move definitions). This is Boom's own data and
// takes precedence over the PokeCatch superset fallback below.
function loadBoomWorker() {
  const candidates = [
    join(guide, 'scripts', 'cache', 'pokeboom', '0.5.02', 'local-start-worker.js'),
    join(here, '..', '..', 'pokeboom-jsfile', 'local-start-worker.js')
  ];
  const file = candidates.find(p => existsSync(p));
  if (!file) return null;
  const sandbox = {
    self: { postMessage() {}, addEventListener() {}, location: { origin: 'https://pokeboom-online.club' } },
    console, URL, TextEncoder, TextDecoder, crypto, structuredClone,
    performance: { now: () => 0 }, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } }
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(readFileSync(file, 'utf8'), ctx, { timeout: 30000 });
  return { file, eval: expr => vm.runInContext(expr, ctx, { timeout: 15000 }) };
}
const boomWorker = loadBoomWorker();
let nativeStats = 0, nativeMoves = 0;
if (boomWorker) {
  // Same rule as the worker's mergeKalosLearn: the `learned` map adds extra
  // moves to a species; a conflicting level or duplicate throws there too.
  const learned = boomWorker.eval('learned');
  const mergeLearned = (id, existing) => {
    const result = existing.map(row => [...row]);
    for (const [level, key] of learned.get(id) || []) {
      const rows = result.filter(row => row[1] === key);
      if (rows.length > 1 || rows.some(row => row[0] !== level)) {
        throw new Error('learn level mismatch ' + id + ' ' + key);
      }
      if (!rows.length) result.push([level, key]);
    }
    return result.sort((a, b) => a[0] - b[0]);
  };
  const commonName = id => inlineNames[id] || (pcIndex[String(id)] && pcIndex[String(id)].nameZh) || ('#' + id);
  // 1) Kalos species 650-721 (familyInputs + specialInputs, contiguous).
  for (const { def } of boomWorker.eval('baseInputs()')) {
    if (stats[def.id] || !def.stats || !def.types) continue;
    stats[def.id] = { base: def.stats, types: def.types, learn: mergeLearned(def.id, def.learn || []) };
    inlineNames[def.id] = def.name;
    nativeStats++;
  }
  // 2) Mega formes: 70000 + base*10 + slot. Stats come as [hp,atk,def,spa,spd,spe],
  //    learn is the base learn list plus the mega's extra moves.
  for (const m of boomWorker.eval('megaInputs()')) {
    if (stats[m.id] || !Array.isArray(m.stats)) continue;
    const parent = stats[m.base];
    const s6 = m.stats;
    const learn = [...((parent && parent.learn) || []), ...(m.extra || [])]
      .map(row => [row[0], row[1]])
      .sort((a, b) => a[0] - b[0]);
    stats[m.id] = {
      base: { hp: s6[0], atk: s6[1], def: s6[2], spa: s6[3], spd: s6[4], spe: s6[5] },
      types: m.types,
      learn
    };
    inlineNames[m.id] = commonName(m.base) + '（超级）';
    nativeStats++;
  }
  // 3) Region / pattern / weather / split / female forms inherit the base
  //    species' stats & learn list unless the row supplies its own.
  const addForm = (id, base, opts = {}) => {
    if (stats[id] || id === base) return;
    const parent = stats[base];
    if (!parent) return;
    const learn = opts.learn ? opts.learn : mergeLearned(base, parent.learn);
    stats[id] = { base: opts.stats || parent.base, types: opts.types || parent.types, learn };
    inlineNames[id] = opts.name
      ? (opts.form ? opts.name + '（' + opts.form + '）' : opts.name)
      : commonName(base) + '（' + (opts.form || opts.slug || '形态') + '）';
    nativeStats++;
  };
  for (const r of boomWorker.eval('regularInputs()')) addForm(r.id, r.base, { stats: r.stats, form: r.form });
  for (const r of boomWorker.eval('splitForms()')) addForm(r.id, r.base, { stats: r.stats, form: r.form });
  for (const r of boomWorker.eval('trimForms()')) addForm(r.id, r.base, { form: r.form });
  for (const r of boomWorker.eval('patternForms()')) addForm(r.id, r.base, { form: r.form });
  for (const r of boomWorker.eval('weatherForms()')) {
    const fields = boomWorker.eval('weatherFields(' + r.id + ')') || {};
    addForm(r.id, r.base, {
      stats: r.stats, types: fields.types, learn: fields.learn,
      form: r.form, name: fields.name
    });
  }
  const spiky = boomWorker.eval('typeof spikyForm === "function" ? spikyForm() : null');
  if (spiky) addForm(spiky.id, spiky.base, { form: spiky.form });
  for (const [base, , zh] of boomWorker.eval('definitions')) {
    addForm(base * 100 + 1, base, { form: '雌性', name: zh });
  }
  // 4) Boom's own Kalos move definitions (type/power/acc/cat). Moves the
  //    PokeCatch superset already ships must match Boom's values; only the
  //    missing ones are added here.
  for (const [key, , type, power, acc, cat] of boomWorker.eval('definitions3')) {
    if (moves[key]) continue;
    moves[key] = { type, cat, power, accuracy: (Number(acc) || 100) / 100 };
    nativeMoves++;
  }
}

// ---------- PokeCatch superset fallback ----------
// Boom v0.5.02 gates its Kalos species (651-721), mega formes
// (70000 + species*10 + n) and gender/pattern formes behind the server and
// ships no dex rows for them in the client bundle. The same developer's
// PokeCatch 0.6.401 rules ship complete entries (stats/types/learn) for those
// very ids, so fill every id Boom does not define from the PokeCatch superset
// — the same superset strategy already used for the move table.
let pcFallbackCount = 0;
for (const [id, row] of Object.entries(pcRules.stats)) {
  if (stats[id] || !row || !row.types) continue;
  const base = row.base || row.stats;
  if (!base) continue;
  stats[id] = { base, types: row.types, learn: row.learn || [] };
  pcFallbackCount++;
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
writeFileSync(join(here, 'data', 'win-rules.json'), JSON.stringify(rules));

// ---------- win-targets-boom.json ----------
const boomRegions = (boom.STORY.REGIONS || []).map(r => r.key).filter(Boolean);
const undergroundThemes = (boom.CONFIG.UNDERGROUND.THEMES || []).map(t => t.key);
// Build underground theme objects in the guide's schema (id/key + types).
// CONFIG.UNDERGROUND.THEMES only lists 6 base themes, while the game UI's
// themeLabels offers 12 (lush/industrial/frozen/bones/nest/meteor appear on
// later floors or server-side events). Fall back to the matching PokeCatch
// theme rows for those extra keys so the local solver accepts every cave the
// game lets the player pick (bones≈ossuary, nest≈hideout).
const extraThemeKeys = ['lush', 'industrial', 'frozen', 'ossuary', 'hideout', 'meteor', 'bones', 'nest'];
const ugThemes = [
  ...undergroundThemes.map((key, i) => ({
    ...(pcTargets.underground.themes.find(t => t.key === key) || { key, id: i, types: [] })
  })),
  ...extraThemeKeys.map(key => {
    const pcKey = key === 'bones' ? 'ossuary' : key === 'nest' ? 'hideout' : key;
    return { ...(pcTargets.underground.themes.find(t => t.key === pcKey) || { types: [] }), key };
  })
];
// Boom's client bundle only ships the 5 base regions' boss table; its Kalos
// region bosses (716 Xerneas … 721 Volcanion, incl. 72001) and Kalos mega
// raids are server-side content. Fall back to the PokeCatch 0.6.401 rows so
// the 神兽挑战/精英 catalog exposes them (PC rows include hp/power/tiers/adj,
// which is the best available tuning until Boom's own numbers surface).
const boomZoneIds = new Set(zones.map(z => z.id));
const fallbackZones = pcTargets.zones.filter(z => !boomZoneIds.has(z.id) && !boomRegions.includes(z.region));
const allZones = [...zones, ...fallbackZones];
const targets = {
  ...pcTargets,
  ...meta,
  zones: allZones,
  // Keep the PokeCatch region/league tables unfiltered: Boom saves can carry
  // eliteProgress.access.regions entries (e.g. "kalos") that parseBox
  // validates against targets.leagues, and the stats/pools are PokeCatch
  // supersets anyway. Boom's own zone catalogue stays the bundle's boss table.
  regions: pcTargets.regions,
  shinyTargets: (pcTargets.shinyTargets || []).filter(id => stats[id]),
  leagues: pcTargets.leagues,
  events: (pcTargets.events || []).filter(e => e && (!e.id || stats[e.id])),
  underground: { ...pcTargets.underground, themes: ugThemes },
  // All PokeCatch extraZones: the 8 roam bosses plus 8 Kalos mega encounters
  // (71501/71502/73801/73811/73821/73831/73841/77191) that Boom gates behind
  // the server. Merge any extra entries Boom itself defines (none today).
  extraZones: pcTargets.extraZones,
  // Boom v0.5.02 ships no chapter-raid rows in the client bundle; reuse the
  // PokeCatch 0.6.401 chapter-raid entries as fallback (the catalog target
  // only carries id/encounter/shinyFoe; solver reads hp/power from this row).
  chapterRaids: pcTargets.chapterRaids,
  leagueTiers: boom.CONFIG.ELITE.TIERS,
  elite: boom.CONFIG.ELITE,
  legendZone: boom.CONFIG.LEGEND_ZONE,
  bloc: { ...pcTargets.bloc, bosses: boom.CONFIG.BLOC_BOSS.BOSSES },
  types: pcTargets.types
};
writeFileSync(join(here, 'data', 'win-targets.json'), JSON.stringify(targets));

// ---------- pokemon-index-boom.json ----------
const index = {};
for (const [id, row] of Object.entries(pcIndex)) {
  if (Number.isInteger(Number(id)) && stats[id]) index[id] = row;
}
// Inline formes (seasonal Deerling/Sawsbuck, Pika'Squette, holiday Pikachu)
// have no PokeCatch index row; build rows in the same shape as pcIndex.
for (const [id, name] of Object.entries(inlineNames)) {
  if (index[id]) continue;
  const st = stats[id];
  if (!st) continue;
  const nid = Number(id);
  const row = {
    id: nid,
    num: null,
    nameZh: null,
    nameEn: name,
    baseNameZh: null,
    baseNameEn: name,
    formZh: null,
    formEn: null,
    types: st.types,
    typesZh: null,
    bst: Object.values(st.base).reduce((a, b) => a + b, 0),
    legendary: false,
    mythical: false
  };
  // Inherit the base species' display data (num / Chinese names) when known.
  const baseId = nid === 90025 || nid === 90125 ? 25 : null;
  const baseRow = baseId ? pcIndex[String(baseId)] : null;
  if (baseRow) {
    row.num = baseRow.num;
    row.nameZh = nid === 90125 ? name : null;
    row.baseNameZh = baseRow.nameZh;
    row.baseNameEn = baseRow.nameEn;
    row.typesZh = null;
  } else {
    // Seasonal formes: 585xx/586xx → base species 585/586.
    const m = String(id).match(/^(\d{3})0\d$/);
    const baseNum = m ? Number(m[1]) : null;
    const baseRow2 = baseNum ? pcIndex[String(baseNum)] : null;
    if (baseRow2) {
      row.num = baseNum;
      row.baseNameZh = baseRow2.nameZh;
      row.baseNameEn = baseRow2.nameEn;
      row.formEn = name.replace(/^.*\((.*)\)$/, '$1');
    }
  }
  index[id] = row;
}
writeFileSync(join(here, 'data', 'pokemon-index.json'), JSON.stringify(index));

// ---------- box-rules-boom.json ----------
const boxRules = JSON.parse(readFileSync(join(pcData, 'box-rules.json'), 'utf8'));
writeFileSync(join(here, 'data', 'box-rules.json'), JSON.stringify({
  ...boxRules,
  ...meta
}));

// ---------- win-reference-boom.json ----------
const winRef = JSON.parse(readFileSync(join(pcData, 'win-reference.json'), 'utf8'));
writeFileSync(join(here, 'data', 'win-reference.json'), JSON.stringify({
  ...winRef,
  ...meta
}));

console.log('Boom data written:');
console.log('  rules: stats', Object.keys(stats).length, '(native worker +' + nativeStats + ', PokeCatch superset +' + pcFallbackCount + ', moves +' + nativeMoves + ')');
console.log('  targets: zones', allZones.length, '(+' + fallbackZones.length + ' PokeCatch Kalos fallback)', 'extraZones', targets.extraZones.length, 'leagues', targets.leagues.length, 'ug themes', ugThemes.length);
console.log('  index:', Object.keys(index).length);
