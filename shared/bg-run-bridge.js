(function () {
  'use strict';
  try {
    var path = location.pathname;
    if (!(path === '/' || path === '/index.html')) return;
  } catch (e) {
    return;
  }

  var last = null;
  var port = null;
  var bridgeReady = false;
  var retryTimer = null;

  function postToPage(data) {
    try {
      data.__pcieBgRun = true;
      window.postMessage(data, '*');
    } catch (e) { /* ignore */ }
  }

  function announceTransport() {
    postToPage({ type: 'transport', status: bridgeReady ? 'ready' : 'failed' });
  }

  function scheduleReconnect() {
    if (retryTimer) return;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      connectPort();
    }, 1000);
  }

  function connectPort() {
    if (port) return;
    try {
      port = chrome.runtime.connect({ name: 'pcie-bg-run' });
    } catch (e) {
      port = null;
      bridgeReady = false;
      announceTransport();
      scheduleReconnect();
      return;
    }
    port.onMessage.addListener(function (msg) {
      if (msg && msg.type === 'tick') postToPage({ type: 'tick', id: msg.id });
      else if (msg && msg.type === 'ready') {
        bridgeReady = true;
        announceTransport();
      }
    });
    port.onDisconnect.addListener(function () {
      port = null;
      bridgeReady = false;
      announceTransport();
      scheduleReconnect();
    });
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.__pcieBgRun !== true) return;
    if (data.type === 'connect') {
      connectPort();
    } else if (data.type === 'schedule' || data.type === 'clear') {
      if (!port) { connectPort(); return; }
      try { port.postMessage({ type: data.type, id: data.id, ms: data.ms, interval: data.interval }); }
      catch (e) { /* ignore */ }
    }
  });

  function apply(enabled) {
    var value = enabled ? '1' : '0';
    if (value === last) return;
    var write = function () {
      var el = document.documentElement;
      if (!el) return false;
      last = value;
      el.dataset.pcieBgRun = value;
      try {
        window.dispatchEvent(new Event('pcie-bg-run-state'));
      } catch (e) { /* ignore */ }
      return true;
    };
    if (!write()) {
      var retry = function () {
        if (!write()) setTimeout(retry, 10);
      };
      setTimeout(retry, 0);
    }
  }

  try {
    chrome.storage.local.get({ bgRun: false }, function (items) {
      apply(!!(items && items.bgRun));
    });
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'local' && changes && changes.bgRun) {
        apply(!!changes.bgRun.newValue);
      }
    });
  } catch (e) { /* extension context may be unavailable */ }
})();
