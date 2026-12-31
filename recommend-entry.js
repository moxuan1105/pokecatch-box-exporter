// Worker entry for the extension's local recommendation solver (elite /
// bloc / candy / world challenges). Built from the guide's production solver
// by build-solver.mjs.
import { createRecommendationSolver } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/boxTeam/recommendations.mjs';
import { createBlockComputer } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/boxTeam/computeBlock.mjs';
import { poolLimit } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/boxTeam/blockPool.mjs';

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

self.onmessage = async ({ data }) => {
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
