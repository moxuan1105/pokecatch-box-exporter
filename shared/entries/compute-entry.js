// Worker entry for one parallel compute slot of the local Underground solver.
// Built into compute-worker.js by build-solver.mjs.
import { createBlockComputer } from '../../../pokecatch-online-guide/docs/.vitepress/theme/utils/boxTeam/computeBlock.mjs';

const computeBlock = createBlockComputer();
self.onmessage = ({ data }) => computeBlock(data, message => self.postMessage(message));
