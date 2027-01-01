// Poke'Boom page-side adapter. All Boom-specific save access and timing lives
// here; shared/content.js only talks to the GameAdapter interface.
(function (root) {
  'use strict';

  const DB_NAME = 'pokeboom-local-first-v1';
  let cache = null;
  let cacheAt = 0;
  let refreshing = null;
  let error = null;
  const rootOverride = new Map();

  function readGame() {
    return new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open(DB_NAME); } catch (e) { reject(e); return; }
      req.onerror = () => reject(req.error || new Error('IDB_OPEN'));
      req.onsuccess = () => {
        const db = req.result;
        let done = false;
        const finish = (value, err) => {
          if (done) return;
          done = true;
          try { db.close(); } catch (e) { /* ignore */ }
          if (err) reject(err); else resolve(value);
        };
        try {
          const tx = db.transaction('records', 'readonly');
          const cursorReq = tx.objectStore('records').openCursor();
          cursorReq.onerror = () => finish(null, cursorReq.error || new Error('IDB_CURSOR'));
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) { finish(null); return; }
            const key = String(cursor.key || '');
            const value = cursor.value;
            if (key.indexOf('adventure:') === 0 && value && value.state &&
              value.state.game && Array.isArray(value.state.game.mons)) {
              finish(value.state.game);
              return;
            }
            try { cursor.continue(); } catch (e) { finish(null, e); }
          };
        } catch (e) {
          finish(null, e);
        }
      };
    });
  }

  function normalizeSave(game) {
    const mons = [];
    const seen = new Set();
    (game.mons || []).forEach(raw => {
      if (!raw || raw.uid == null || raw.id == null || raw.egg) return;
      const uid = String(raw.uid);
      if (seen.has(uid)) return;
      seen.add(uid);
      mons.push({
        uid: uid,
        id: Number(raw.id),
        level: Number(raw.level) || 0,
        rank: Number(raw.rank) || 0,
        shiny: !!raw.shiny,
        fav: !!(raw.favorite || raw.fav),
        caughtAt: Number(raw.caughtAt) || 0,
        reg: raw.reg || '',
        lent: !!raw.lent
      });
    });
    return {
      mons: mons,
      team: Array.isArray(game.team) ? game.team.map(String) : [],
      keepDup: game.keepDup && typeof game.keepDup === 'object' ? game.keepDup : {},
      // Underground members are stored outside game.mons; carrying them over
      // keeps the team importer from offering mons that are away.
      under: game.under && typeof game.under === 'object' ? game.under : null,
      pension: null,
      trades: null,
      link: null
    };
  }

  function refreshSave(force) {
    if (!force && cache && Date.now() - cacheAt < 800) return Promise.resolve(cache);
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const game = await readGame();
        if (game && Array.isArray(game.mons)) {
          cache = normalizeSave(game);
          cacheAt = Date.now();
          error = null;
        } else {
          error = 'NO_SAVE';
        }
      } catch (e) {
        error = 'BAD_SAVE';
      } finally {
        refreshing = null;
      }
      return cache;
    })();
    return refreshing;
  }

  root.GameAdapter = {
    game: 'pokeboom',
    readGame: readGame,
    normalizeSave: normalizeSave,
    refreshSave: refreshSave,
    getCache: function () { return cache; },
    getError: function () { return error; },
    getRefreshing: function () { return refreshing; },
    isFresh: function () { return !!(cache && Date.now() - cacheAt <= 800); },
    readSave: function () {
      if (cache) return { save: cache };
      return { error: error === 'BAD_SAVE' ? 'BAD_SAVE' : 'NO_SAVE' };
    },
    readSaveCached: function () { return cache ? { save: cache } : null; },
    readUgSave: async function () {
      const helper = root.PokeBoomBox;
      if (!helper || !helper.readGame || !helper.buildSave) {
        throw new Error('扩展存档解析模块未加载，请刷新游戏页后重试。');
      }
      const game = await helper.readGame();
      if (!game) throw new Error('未找到本机存档，请先进入游戏并进入可游玩状态。');
      return helper.buildSave(game);
    },
    rootOverride: rootOverride,
    timing: {
      waitTeam: 1600,
      waitCell: 800,
      waitEventTeam: 1800,
      waitEventCell: 700,
      afterActionMs: 70
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
