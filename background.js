(function () {
  'use strict';

  // Extension service workers are not throttled by tab visibility, and they are
  // exempt from the game page's CSP (worker-src 'self' blocks blob:/data: workers).
  chrome.runtime.onConnect.addListener(function (port) {
    if (!port || port.name !== 'pcie-bg-run') return;
    var timers = new Map();

    function clearOne(id) {
      var entry = timers.get(id);
      if (!entry) return;
      timers.delete(id);
      if (entry.interval) clearInterval(entry.handle);
      else clearTimeout(entry.handle);
    }

    function tick(id) {
      try { port.postMessage({ type: 'tick', id: id }); } catch (e) { /* disconnected */ }
    }

    port.onMessage.addListener(function (msg) {
      if (!msg) return;
      if (msg.type === 'schedule') {
        if (timers.has(msg.id)) return;
        var ms = Number(msg.ms);
        if (!isFinite(ms) || ms < 0) ms = 0;
        if (ms > 2147483647) ms = 2147483647;
        var id = msg.id;
        var interval = !!msg.interval;
        var handle;
        if (interval) {
          handle = setInterval(function () { tick(id); }, Math.max(1, ms));
        } else {
          handle = setTimeout(function () { timers.delete(id); tick(id); }, ms);
        }
        timers.set(id, { interval: interval, handle: handle });
      } else if (msg.type === 'clear') {
        clearOne(msg.id);
      }
    });

    port.onDisconnect.addListener(function () {
      timers.forEach(function (entry, id) {
        if (entry.interval) clearInterval(entry.handle);
        else clearTimeout(entry.handle);
      });
      timers.clear();
    });

    try { port.postMessage({ type: 'ready' }); } catch (e) { /* ignore */ }
  });

  // Content scripts cannot create offscreen documents themselves; do it here
  // so the Underground page can run the local solver without opening the popup.
  async function ensureOffscreenDocument() {
    if (!chrome.offscreen) throw new Error('当前浏览器不支持后台计算');
    if (await chrome.offscreen.hasDocument()) return;
    try {
      await chrome.offscreen.createDocument({
        url: 'solver.html',
        reasons: ['WORKERS'],
        justification: 'Run the local Underground team solver in a Web Worker'
      });
    } catch (e) {
      if (!(await chrome.offscreen.hasDocument())) throw e;
    }
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.type !== 'pcie-ensure-offscreen') return;
    ensureOffscreenDocument().then(function () {
      sendResponse({ ok: true });
    }).catch(function (err) {
      sendResponse({ ok: false, error: String((err && err.message) || err) });
    });
    return true;
  });

  // Content scripts live in the game page and are subject to its CSP/CORS.
  // Proxy server API calls through the extension worker so host_permissions apply.
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.type !== 'pcie-server-fetch') return;
    fetch(msg.url, {
      method: msg.method || 'GET',
      headers: msg.headers || {},
      body: msg.body,
      cache: 'no-store'
    }).then(async function (res) {
      var text = await res.text();
      sendResponse({ ok: true, status: res.status, text: text });
    }).catch(function (err) {
      sendResponse({ ok: false, error: String((err && err.message) || err) });
    });
    return true;
  });
})();
