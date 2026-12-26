(function () {
  'use strict';
  try {
    var path = location.pathname;
    if (!(path === '/' || path === '/index.html')) return;
  } catch (e) {
    return;
  }

  var last = null;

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
