// Offscreen document host: owns the local Underground solver Web Worker.
// MV3 service workers are terminated after 30s, so long computations live here.
(function () {
  'use strict';

  var worker = null;
  var serial = 0;
  var active = new Map();

  function send(msg) {
    try { chrome.runtime.sendMessage(msg); } catch (e) { /* receiver closed */ }
  }

  function failAll(reason) {
    active.forEach(function (entry) {
      send({ type: 'pcie-solve-result', id: entry.clientId, result: { status: 'error', reason: reason } });
    });
    active.clear();
  }

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker('solver-worker.js', { type: 'module' });
    worker.onmessage = function (event) {
      var data = event.data;
      var entry = active.get(data.id);
      if (!entry) return;
      if (data.result) {
        active.delete(data.id);
        send({ type: 'pcie-solve-result', id: entry.clientId, result: data.result });
      } else {
        send({ type: 'pcie-solve-progress', id: entry.clientId, progress: data.progress });
      }
    };
    worker.onerror = function (event) {
      failAll((event && event.message) || 'WORKER_ERROR');
      if (worker) worker.terminate();
      worker = null;
    };
    return worker;
  }

  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
    failAll('CANCELLED');
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || !msg.type) return;
    if (msg.type === 'pcie-solve') {
      var id = ++serial;
      active.set(id, { clientId: msg.id });
      try {
        ensureWorker().postMessage({ id: id, request: msg.request });
        sendResponse({ ok: true });
      } catch (e) {
        active.delete(id);
        var error = String((e && e.message) || e);
        send({ type: 'pcie-solve-result', id: msg.id, result: { status: 'error', reason: error } });
        sendResponse({ ok: false, error: error });
      }
    } else if (msg.type === 'pcie-solve-cancel') {
      stopWorker();
      sendResponse({ ok: true });
    }
  });
})();
