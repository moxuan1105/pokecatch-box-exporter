// PokeCatch popup adapter (primary game).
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

  root.PopupGameAdapters = root.PopupGameAdapters || {};
  root.PopupGameAdapters.pokecatch = {
    game: 'pokecatch',
    exportPrefix: 'pokecatch-box',
    backupPrefix: 'pokecatch-save-backup',
    catalogFlag: false,
    bgRunHint: '',
    matches: function (url) {
      try {
        var u = new URL(url);
        return (u.protocol === 'https:' && u.hostname === 'pokecatch-online.app') ||
          ((u.protocol === 'http:' || u.protocol === 'https:') &&
            (u.hostname === '127.0.0.1' || u.hostname === 'localhost'));
      } catch (e) { return false; }
    },
    refresh: async function (tab) {
      // Snapshot the page's BUILD id (main world) for the seed export.
      if (/^https:\/\/pokecatch-online\.app\//.test(tab.url || '')) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: 'MAIN',
            func: function () {
              document.documentElement.setAttribute('data-pcie-build', String(globalThis.BUILD || ''));
            }
          });
        } catch (e) { /* seed falls back to VERSION/UNAVAILABLE */ }
      }
      return await runInTab(tab.id, ['shared/box.js', 'pokecatch/seed-box.js', 'pokecatch/extract.js']);
    },
    readSave: function (tabId) {
      return runInTab(tabId, ['shared/box.js', 'pokecatch/raw.js']);
    },
    readGameInTab: function (tabId) {
      return runInTab(tabId, ['shared/box.js', 'pokecatch/raw.js']).then(function (result) {
        if (!result || !result.ok) return null;
        return JSON.parse(result.raw);
      });
    },
    boxFiles: ['shared/box.js']
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
