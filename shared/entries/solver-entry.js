// Worker entry for the extension's local Underground solver.
// Built from the guide's production solver by build-solver.mjs.
import { createUndergroundSolver } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/undergroundBoxSolver.mjs';
import { openRequest, recommendationReport } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/boxTeam/openMoves.mjs';
import { createBlockComputer } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/boxTeam/computeBlock.mjs';
import { freshDay, conditions } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/undergroundBoxPage.mjs';

// The guide's block pool never opens more than 8 slots. Keep the same cap here
// and let the user pick any supported count up to this computer's cores.
const MAX_THREADS = 8;

function coreCount() {
  const cores = Number(typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 0);
  return Number.isFinite(cores) && cores >= 1 ? Math.floor(cores) : 4;
}

function threadLimit() {
  return Math.max(1, Math.min(MAX_THREADS, coreCount()));
}

function resolveThreads(value) {
  // Conservative automatic default: every compute worker loads its own copy
  // of the solver bundle, so cap auto below the manual maximum to keep the
  // offscreen process memory in check on large Boxes.
  const fallback = Math.max(1, Math.min(4, threadLimit(), Math.floor(coreCount() / 2)));
  if (value === undefined || value === null || value === '' || value === 'auto') return fallback;
  const count = Math.floor(Number(value));
  if (!Number.isFinite(count) || count < 1) return fallback;
  return Math.max(1, Math.min(threadLimit(), count));
}

let threads = resolveThreads('auto');

// Real parallel compute workers. A nested worker is a classic (IIFE) bundle so
// it loads without extra module resolution inside the extension origin.
function computeSlot() {
  return new Worker(new URL('./compute-worker.js', import.meta.url));
}

// In-thread fallback used when nested workers cannot be created.
function localSlot() {
  const computeBlock = createBlockComputer();
  const { port1, port2 } = new MessageChannel();
  const slot = {
    terminate() { port1.close(); port2.close(); },
    postMessage(data) { port1.postMessage(data); }
  };
  port2.onmessage = ({ data }) => computeBlock(data, value => slot.onmessage({ data: value }));
  return slot;
}

function workerFactory() {
  return computeSlot();
}
workerFactory.fallback = localSlot;
// blockPool.mjs reads workerFactory.limit and workerFactory.device every run.
// Report a device that fits the requested thread count so poolLimit() returns
// exactly the selected amount instead of the guide's conservative auto default.
Object.defineProperty(workerFactory, 'limit', { get() { return threads; } });
workerFactory.device = {
  get hardwareConcurrency() { return Math.max(8, threads * 2); },
  deviceMemory: 16,
  mobile: false,
  userAgentData: { mobile: false },
  connection: { saveData: false }
};

const solver = createUndergroundSolver({
  workerFactory,
  events: typeof globalThis.addEventListener === 'function' ? globalThis : undefined
});

function prepare(request) {
  const box = { ...request.box };
  const themes = request.themes || ['', '', '', ''];
  // Full simulation plans every selected bay of a fresh day. Boom saves can
  // open 4 bays without setting `under.extra`, or carry `link.to = "unknown"`;
  // conditions()/requestContext() would then reject with MISSING_CONTEXT.
  // Align the bay count and clear an unknown link on the solve copy only.
  if (box.underground && themes.length && themes.every(Boolean)) {
    box.underground = {
      ...box.underground,
      slots: Math.max(1, themes.length),
      extra: Math.max(0, themes.length - 1)
    };
  }
  if (box.linkTo === undefined || box.linkTo === null || box.linkTo === 'unknown') box.linkTo = null;
  const form = {
    ...freshDay(box),
    simulation: true,
    themes: themes,
    returned: true,
    link: box.linkTo === undefined || box.linkTo === 'unknown' ? '' : box.linkTo === 'sinnoh' ? 'sinnoh' : 'other'
  };
  const state = conditions(form, box);
  if (!state.target) return { status: 'pending', reason: 'MISSING_CONTEXT' };
  return {
    ...request,
    box,
    mode: 'underground',
    target: state.target,
    context: { ...state.context, ...request.context },
    night: !!request.night,
    quality: request.quality || 'quick'
  };
}

self.onmessage = async ({ data }) => {
  const { id, request } = data;
  try {
    threads = resolveThreads(request && request.threads);
    const full = prepare(request);
    if (full.status === 'pending') {
      self.postMessage({ id, result: full });
      return;
    }
    delete full.threads;
    const input = openRequest(full);
    const job = solver.start(input, progress => self.postMessage({ id, progress }));
    const result = await job.result;
    self.postMessage({ id, result: recommendationReport(input, result) });
  } catch (e) {
    self.postMessage({ id, result: { status: 'error', reason: String((e && e.message) || e) } });
  }
};
