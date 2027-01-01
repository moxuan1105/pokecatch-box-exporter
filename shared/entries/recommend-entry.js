// Worker entry for the extension's local recommendation solver (bloc /
// candy / world challenges, plus the shared catalog). Built from the guide's
// production solver by build-solver.mjs.
import { createRecommendationSolver } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/boxTeam/recommendations.mjs';
import { createBlockComputer } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/boxTeam/computeBlock.mjs';
import { poolLimit } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/boxTeam/blockPool.mjs';
import { solveWorld } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/worldBossBox.mjs';
import data from '../../../pokecatch-online-guide/docs/.vitepress/data/win-targets.json' with { type: 'json' };
import pokedex from '../../../pokecatch-online-guide/docs/.vitepress/data/pokemon-index.json' with { type: 'json' };

const MAX_THREADS = 8;

function coreCount() {
  const cores = Number(typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 0);
  return Number.isFinite(cores) && cores >= 1 ? Math.floor(cores) : 4;
}

function threadLimit() {
  return Math.max(1, Math.min(MAX_THREADS, coreCount()));
}

function resolveThreads(value) {
  const fallback = Math.max(1, Math.min(4, threadLimit(), Math.floor(coreCount() / 2)));
  if (value === undefined || value === null || value === '' || value === 'auto') return fallback;
  const count = Math.floor(Number(value));
  if (!Number.isFinite(count) || count < 1) return fallback;
  return Math.max(1, Math.min(threadLimit(), count));
}

// This worker owns candidate generation, pilot battles and scheduling. It
// doubles as the first compute slot on small pools. With more than two slots
// keep the dispatcher responsive while its children run long battle blocks.
const page = new EventTarget();
let local, solver, solverMode;
// This bundle is a classic (IIFE) worker, where import.meta.url is empty.
// Resolve the nested compute worker against the worker script URL instead.
function computeWorkerUrl() {
  if (typeof self !== 'undefined' && self.location && self.location.href) {
    return new URL('./compute-worker.js', self.location.href);
  }
  return new URL('./compute-worker.js', 'file:///');
}
function workerFactory() {
  if (!local && poolLimit(workerFactory.limit, workerFactory.device) <= 2) return localSlot();
  return new Worker(computeWorkerUrl());
}
// Some browsers allow the owner but refuse nested Workers. In that case
// let the pool use the owner alone, even for a manually requested wide run.
workerFactory.fallback = localSlot;
function localSlot() {
  const computeBlock = createBlockComputer();
  // Yield the event loop between blocks so finished sibling messages and
  // visibility changes cannot starve behind a chain of microtasks.
  const { port1, port2 } = new MessageChannel();
  const slot = local = {
    terminate() { port1.close(); port2.close(); local = undefined; },
    postMessage(data) { port1.postMessage(data); }
  };
  port2.onmessage = ({ data }) => computeBlock(data, value => slot.onmessage({ data: value }));
  return local;
}

const TYPE_ZH = {
  normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰',
  fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力',
  bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精'
};

// Mega forme ids (7xxxx) used by zone mega bosses and chapter raids, mapped
// back to the base species for labels. Mirrors eliteBoxTarget.raidBase.
const RAID_BASE = {
  71501: 150, 71502: 150, 73801: 380, 73811: 381,
  73841: 384, 77191: 719, 73821: 382, 73831: 383
};
const REGION_ZH = {
  kanto: '关都', johto: '城都', hoenn: '芳缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯'
};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

// Elite challenge targets follow the guide's challenge picker semantics
// (winModes.challengeStage): stage 0 is the plain zone / roam / mega
// encounter, stages 1-5 are elite tiers (only for bosses that carry tier
// multipliers), stage 6 is the chroma battle; chapter raids carry an
// explicit shiny flag because their validator requires one.
function eliteCatalogTargets() {
  const zones = data.zones || [];
  const extraZones = data.extraZones || [];
  const shinyTargets = data.shinyTargets || [];
  const targets = [];
  const push = (label, group, target) => targets.push({ label, group, target });
  zones.forEach(zone => {
    if (zone.mega) return;
    push(name(zone.id) + ' · 区域首领', '区域首领（普通捕获）', { id: zone.id, encounter: 'zone', tier: 0 });
  });
  extraZones.filter(zone => zone.roam).forEach(zone => {
    push(name(zone.id) + ' · 游走首领', '游走首领', { id: zone.id, encounter: 'roam', tier: 0 });
  });
  zones.filter(zone => shinyTargets.includes(zone.id)).forEach(zone => {
    push(name(zone.id) + '★ · 异色捕获', '异色捕获', { id: zone.id, encounter: 'chroma', tier: 0 });
  });
  extraZones.filter(zone => zone.mega).forEach(zone => {
    const base = RAID_BASE[zone.id] || zone.id;
    push(name(base) + ' · 超级团体战', '超级团体战', { id: zone.id, encounter: 'mega', tier: 0 });
  });
  (data.chapterRaids || []).forEach(raid => {
    const base = RAID_BASE[raid.id] || raid.id;
    const shinyOnly = raid.shinyOnly === true;
    push(name(base) + ' · 章节团体战' + (shinyOnly ? '（异色）' : ''), '章节团体战',
      { id: raid.id, encounter: 'chapterRaid', tier: 0, shinyFoe: shinyOnly });
  });
  zones.filter(zone => !zone.mega && zone.tiers).forEach(zone => {
    for (let tier = 1; tier <= 5; tier++) {
      push(name(zone.id) + ' · 精英 ' + ROMAN[tier], '精英挑战', { id: zone.id, tier });
    }
  });
  (data.leagues || []).forEach(league => {
    const region = REGION_ZH[league.region] || league.region || league.id;
    for (let tier = 1; tier <= 5; tier++) {
      push(region + '联盟 · ' + ROMAN[tier], '联盟连战',
        { id: league.region || league.id, encounter: 'league', tier });
    }
  });
  return targets;
}

function parisDay() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const out = {};
    parts.forEach(part => { out[part.type] = part.value; });
    return out.year + '-' + out.month + '-' + out.day;
  } catch (e) {
    return new Date().toISOString().slice(0, 10);
  }
}

// Same shape the solver API's /catalog endpoint returned, built locally.
const name = id => (pokedex[id] && pokedex[id].nameZh) || '#' + id;

function buildCatalog() {
  return {
    modes: [
      {
        id: 'elite',
        targets: eliteCatalogTargets()
      },
      {
        id: 'bloc',
        targets: data.bloc.bosses.map(id => ({
          label: name(id) + ' · 宝可方块首领',
          group: '宝可方块首领',
          target: { id }
        }))
      },
      {
        id: 'candy',
        targets: data.types.map(type => ({
          label: '糖果工厂 · ' + (TYPE_ZH[type] || type),
          group: '糖果工厂',
          target: { date: parisDay(), fromFloor: 1, type }
        }))
      },
      {
        id: 'world',
        targets: [
          { label: '阿尔宙斯 · 世界首领护盾队', group: '世界首领', target: { phase: 'shield', boost: 1 } },
          { label: '阿尔宙斯 · 世界首领捕获队', group: '世界首领', target: { phase: 'capture' } }
        ]
      }
    ],
    flavors: [
      { value: 'all', label: '全部口味' },
      { value: 'atk', label: '辣（物攻）' },
      { value: 'def', label: '酸（物防）' },
      { value: 'spa', label: '涩（特攻）' },
      { value: 'spd', label: '苦（特防）' },
      { value: 'spe', label: '甜（速度）' }
    ],
    gameVersion: data.version,
    build: data.build
  };
}

self.onmessage = async ({ data }) => {
  if (data.type === 'catalog') {
    let catalog;
    try { catalog = buildCatalog(); } catch (e) { catalog = { error: String((e && e.message) || e) }; }
    self.postMessage({ id: data.id, catalog });
    return;
  }
  page.hidden = data.hidden;
  if (data.type === 'visibility') return page.dispatchEvent(new Event('visibilitychange'));
  const { id, request } = data;
  Object.assign(workerFactory, {
    page,
    device: data.device || navigator,
    limit: resolveThreads(request && request.threads)
  });
  const progress = value => self.postMessage({ id, progress: value });
  try {
    const clean = { ...request };
    delete clean.threads;
    if (clean.mode === 'world') {
      // solveWorld is a standalone synchronous planner, not part of the
      // createRecommendationSolver family.
      const target = clean.target || {};
      const capture = target.phase === 'capture';
      const result = solveWorld({
        box: clean.box, revision: clean.revision, bossId: 493,
        phase: capture ? 'capture' : 'shield',
        ...(capture ? { quality: clean.quality || 'quick' } : { boost: target.boost || 1 })
      });
      self.postMessage({ id, result });
      return;
    }
    if (!solver || solverMode !== clean.mode) {
      if (solver) solver.dispose();
      solver = createRecommendationSolver(clean.mode, { workerFactory });
      solverMode = clean.mode;
    }
    const result = await solver.start(clean, progress).result;
    self.postMessage({ id, result });
  } catch (e) {
    if (solver) { solver.dispose(); solver = undefined; }
    self.postMessage({ id, result: { status: 'error', reason: String((e && e.message) || e) || 'COMPUTE_FAILED' } });
  }
};
