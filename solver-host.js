// Offscreen document host: owns the local Underground solver Web Worker.
// MV3 service workers are terminated after 30s, so long computations live here.
(function () {
  'use strict';

  var worker = null;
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

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker('solver-worker.js', { type: 'module' });
    worker.onmessage = function (event) {
      var data = event.data;
      var entry = active.get(data.id);
      if (!entry) return;
      if (data.result) {
        active.delete(data.id);
        deliver({ type: 'pcie-solve-result', id: entry.clientId, result: data.result }, entry);
      } else {
        deliver({ type: 'pcie-solve-progress', id: entry.clientId, progress: data.progress }, entry);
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
      var entry = {
        clientId: msg.id,
        tabId: sender && sender.tab ? sender.tab.id : null,
        frameId: sender ? sender.frameId : undefined
      };
      active.set(id, entry);
      try {
        ensureWorker().postMessage({ id: id, request: msg.request });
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
