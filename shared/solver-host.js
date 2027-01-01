// Offscreen document host: owns the local Underground solver Web Worker and
// the local recommendation solver Worker (elite / bloc / candy / world).
// Poke'Boom uses its own data-built pair of workers in pokeboom/workers/,
// msg.boom. MV3 service workers are terminated after 30s, so long
// computations live here.
(function () {
  'use strict';

  var solverWorker = null;
  var recoWorker = null;
  var boomSolverWorker = null;
  var boomRecoWorker = null;
  var serial = 0;
  var active = new Map();

  // Offscreen documents lack chrome.tabs, and chrome.runtime.sendMessage does
  // not reach content scripts. Attach the originating tab so background.js can
  // relay the message with chrome.tabs.sendMessage; popup/extension pages still
  // receive the runtime broadcast because they never set a target tab.
  function deliver(msg, entry) {
    var payload = msg;
    if (entry && entry.tabId !== undefined && entry.tabId !== null) {
      payload = Object.assign({}, msg, { targetTabId: entry.tabId, targetFrameId: entry.frameId });
    }
    try {
      chrome.runtime.sendMessage(payload, function () { void chrome.runtime.lastError; });
    } catch (e) { /* receiver closed */ }
  }

  function failAll(reason) {
    active.forEach(function (entry) {
      deliver({ type: 'pcie-solve-result', id: entry.clientId, result: { status: 'error', reason: reason } }, entry);
    });
    active.clear();
  }

  function forget(worker) {
    if (solverWorker === worker) solverWorker = null;
    if (recoWorker === worker) recoWorker = null;
    if (boomSolverWorker === worker) boomSolverWorker = null;
    if (boomRecoWorker === worker) boomRecoWorker = null;
  }

  function attachWorker(worker) {
    worker.onmessage = function (event) {
      var data = event.data;
      var entry = active.get(data.id);
      if (!entry) return;
      if (data.catalog) {
        active.delete(data.id);
        deliver({ type: 'pcie-catalog-result', id: entry.clientId, catalog: data.catalog }, entry);
        return;
      }
      if (data.result) {
        active.delete(data.id);
        deliver({ type: 'pcie-solve-result', id: entry.clientId, result: data.result }, entry);
      } else {
        deliver({ type: 'pcie-solve-progress', id: entry.clientId, progress: data.progress }, entry);
      }
    };
    worker.onerror = function (event) {
      failAll((event && event.message) || 'WORKER_ERROR');
      forget(worker);
      worker.terminate();
    };
    return worker;
  }

  function ensureSolverWorker(boom) {
    if (boom) {
      if (!boomSolverWorker) boomSolverWorker = attachWorker(new Worker('../pokeboom/workers/solver-worker.js', { type: 'module' }));
      return boomSolverWorker;
    }
    if (!solverWorker) solverWorker = attachWorker(new Worker('../pokecatch/workers/solver-worker.js', { type: 'module' }));
    return solverWorker;
  }

  function ensureRecoWorker(boom) {
    if (boom) {
      if (!boomRecoWorker) boomRecoWorker = attachWorker(new Worker('../pokeboom/workers/recommend-worker.js'));
      return boomRecoWorker;
    }
    if (!recoWorker) recoWorker = attachWorker(new Worker('../pokecatch/workers/recommend-worker.js'));
    return recoWorker;
  }

  function stopWorker() {
    [solverWorker, recoWorker, boomSolverWorker, boomRecoWorker].forEach(function (worker) {
      if (worker) worker.terminate();
    });
    solverWorker = recoWorker = boomSolverWorker = boomRecoWorker = null;
    failAll('CANCELLED');
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || !msg.type) return;
    if (msg.type === 'pcie-catalog') {
      var catId = ++serial;
      var catEntry = {
        clientId: msg.id,
        tabId: sender && sender.tab ? sender.tab.id : null,
        frameId: sender ? sender.frameId : undefined
      };
      active.set(catId, catEntry);
      try {
        ensureRecoWorker(msg.boom === true).postMessage({ id: catId, type: 'catalog' });
        sendResponse({ ok: true });
      } catch (e) {
        active.delete(catId);
        var catError = String((e && e.message) || e);
        deliver({ type: 'pcie-catalog-result', id: msg.id, error: catError }, catEntry);
        sendResponse({ ok: false, error: catError });
      }
    } else if (msg.type === 'pcie-solve') {
      var id = ++serial;
      var boom = msg.boom === true || !!(msg.request && msg.request.boom);
      var entry = {
        clientId: msg.id,
        tabId: sender && sender.tab ? sender.tab.id : null,
        frameId: sender ? sender.frameId : undefined
      };
      active.set(id, entry);
      try {
        var worker = msg.request && msg.request.mode && msg.request.mode !== 'underground'
          ? ensureRecoWorker(boom)
          : ensureSolverWorker(boom);
        var request = Object.assign({}, msg.request);
        delete request.boom;
        worker.postMessage({ id: id, request: request });
        sendResponse({ ok: true });
      } catch (e) {
        active.delete(id);
        var error = String((e && e.message) || e);
        deliver({ type: 'pcie-solve-result', id: msg.id, result: { status: 'error', reason: error } }, entry);
        sendResponse({ ok: false, error: error });
      }
    } else if (msg.type === 'pcie-solve-cancel') {
      stopWorker();
      sendResponse({ ok: true });
    }
  });
})();
