// Worker entry for the extension's local Underground solver.
// Built from the guide's production solver by build-solver.mjs.
import { createUndergroundSolver } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/undergroundBoxSolver.mjs';
import { openRequest, recommendationReport } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/boxTeam/openMoves.mjs';
import { createBlockComputer } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/boxTeam/computeBlock.mjs';
import { freshDay, conditions } from '../pokecatch-online-guide-main/docs/.vitepress/theme/utils/undergroundBoxPage.mjs';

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

const solver = createUndergroundSolver({
  workerFactory: localSlot,
  events: typeof globalThis.addEventListener === 'function' ? globalThis : undefined
});

function prepare(request) {
  const box = request.box;
  const form = {
    ...freshDay(box),
    simulation: true,
    themes: request.themes || ['', '', '', ''],
    returned: true,
    link: box.linkTo === undefined || box.linkTo === 'unknown' ? '' : box.linkTo === 'sinnoh' ? 'sinnoh' : 'other'
  };
  const state = conditions(form, box);
  if (!state.target) return { status: 'pending', reason: 'MISSING_CONTEXT' };
  return {
    ...request,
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
    const full = prepare(request);
    if (full.status === 'pending') {
      self.postMessage({ id, result: full });
      return;
    }
    const input = openRequest(full);
    const job = solver.start(input, progress => self.postMessage({ id, progress }));
    const result = await job.result;
    self.postMessage({ id, result: recommendationReport(input, result) });
  } catch (e) {
    self.postMessage({ id, result: { status: 'error', reason: String((e && e.message) || e) } });
  }
};
