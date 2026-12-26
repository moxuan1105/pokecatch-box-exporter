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
})();
