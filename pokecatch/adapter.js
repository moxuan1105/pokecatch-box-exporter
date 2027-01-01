// PokeCatch page-side adapter. Mirrors the GameAdapter interface used by
// shared/content.js; PokeCatch is the primary game for this extension.
(function (root) {
  'use strict';

  const SAVE_KEY = 'gachamon-save-v1';
  const rootOverride = new Map();
  let saveCacheRaw = null;
  let saveCache = null;

  function readSaveCached() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
    if (raw === saveCacheRaw && saveCache) return saveCache;
    saveCacheRaw = raw;
    saveCache = null;
    if (!raw) return null;
    try {
      const save = JSON.parse(raw);
      if (save && Array.isArray(save.mons)) saveCache = { save: save };
    } catch (e) { /* ignore */ }
    return saveCache;
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { error: 'NO_SAVE' };
      const save = JSON.parse(raw);
      if (!save || !Array.isArray(save.mons)) return { error: 'BAD_SAVE' };
      return { save: save };
    } catch (e) {
      return { error: 'BAD_SAVE' };
    }
  }

  root.GameAdapter = {
    game: 'pokecatch',
    readGame: function () {
      const read = readSave();
      return Promise.resolve(read.save || null);
    },
    normalizeSave: function (save) { return save; },
    refreshSave: function () { return Promise.resolve(null); },
    getCache: function () { return null; },
    getError: function () { return null; },
    getRefreshing: function () { return null; },
    isFresh: function () { return false; },
    readSave: readSave,
    readSaveCached: readSaveCached,
    readUgSave: function () {
      const cached = readSaveCached();
      const save = cached && cached.save;
      if (!save) throw new Error('未找到本机存档，请先进入游戏并进入可游玩状态。');
      return Promise.resolve(save);
    },
    rootOverride: rootOverride,
    timing: {
      waitTeam: 900,
      waitCell: 550,
      waitEventTeam: 950,
      waitEventCell: 450,
      afterActionMs: 0
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
