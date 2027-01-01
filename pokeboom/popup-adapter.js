// Poke'Boom popup adapter. Boom reads IndexedDB via pokeboom/box.js; whenever
// Boom has no own data, the shared builders fall back to PokeCatch rules.
(function (root) {
  'use strict';

  function lastResult(results) {
    if (!Array.isArray(results) || !results.length) return null;
    var last = results[results.length - 1];
    return last ? last.result : null;
  }

  function runInTab(tabId, files) {
    return chrome.scripting.executeScript({ target: { tabId: tabId }, files: files }).then(lastResult);
  }

  function runBoomHelper(tabId, method) {
    return chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: async function (name) {
        if (!globalThis.PokeBoomBox || typeof globalThis.PokeBoomBox[name] !== 'function') {
          return { ok: false, code: 'NOT_READY' };
        }
        return await globalThis.PokeBoomBox[name]();
      },
      args: [method]
    }).then(lastResult);
  }

  function callBoom(tabId, method) {
    return runBoomHelper(tabId, method).then(function (result) {
      if (result && result.code === 'NOT_READY') {
        return runInTab(tabId, ['shared/box.js', 'pokeboom/box.js']).then(function () {
          return runBoomHelper(tabId, method);
        });
      }
      return result;
    });
  }

  root.PopupGameAdapters = root.PopupGameAdapters || {};
  root.PopupGameAdapters.pokeboom = {
    game: 'pokeboom',
    exportPrefix: 'pokeboom-box',
    backupPrefix: 'pokeboom-save-backup',
    catalogFlag: true,
    bgRunHint: 'Poke\'Boom 暂不支持后台推进，此开关仅对 PokeCatch 生效。',
    matches: function (url) {
      try { return new URL(url).hostname === 'pokeboom-online.club'; }
      catch (e) { return false; }
    },
    refresh: function (tab) {
      return callBoom(tab.id, 'readBox');
    },
    readSave: function (tabId) {
      return callBoom(tabId, 'readSave');
    },
    readGameInTab: function (tabId) {
      return runInTab(tabId, ['shared/box.js', 'pokeboom/box.js']).then(function () {
        return chrome.scripting.executeScript({
          target: { tabId: tabId },
          func: async function () {
            if (!globalThis.PokeBoomBox || typeof globalThis.PokeBoomBox.readGame !== 'function') return null;
            var game = await globalThis.PokeBoomBox.readGame();
            return game ? globalThis.PokeBoomBox.buildSave(game) : null;
          }
        });
      }).then(lastResult);
    },
    boxFiles: ['shared/box.js', 'pokeboom/box.js']
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
