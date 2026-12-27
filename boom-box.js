(function (root) {
  'use strict';

  // Poke'Boom keeps its save in IndexedDB (pokeboom-local-first-v1) instead of
  // localStorage, so the Box export has to read the database and rebuild a
  // PokeCatch-shaped save before reusing the shared pickBox() helper.
  var DB_NAME = 'pokeboom-local-first-v1';

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req;
      try { req = indexedDB.open(DB_NAME); } catch (e) { reject(e); return; }
      req.onerror = function () { reject(req.error || new Error('IDB_OPEN')); };
      req.onsuccess = function () { resolve(req.result); };
    });
  }

  function readGame() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var done = false;
        function finish(value, err) {
          if (done) return;
          done = true;
          try { db.close(); } catch (e) { /* ignore */ }
          if (err) reject(err); else resolve(value);
        }
        try {
          var tx = db.transaction('records', 'readonly');
          var req = tx.objectStore('records').openCursor();
          req.onerror = function () { finish(null, req.error || new Error('IDB_CURSOR')); };
          req.onsuccess = function () {
            var cursor = req.result;
            if (!cursor) { finish(null); return; }
            var key = String(cursor.key || '');
            var value = cursor.value;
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
      });
    });
  }

  function buildSave(game) {
    var mons = [];
    (game.mons || []).forEach(function (mon) {
      if (!mon || mon.uid == null || mon.id == null) return;
      if (mon.egg) return;
      mons.push(mon);
    });
    var save = {
      v: game.v,
      money: game.money,
      mons: mons,
      team: Array.isArray(game.team) ? game.team.slice() : [],
      eventTeams: game.eventTeams || {},
      dex: game.dex || {},
      seen: game.seen || {},
      seenShiny: game.seenShiny || {},
      buffs: game.buffs || {},
      items: game.items || {},
      buddy: game.buddy || null,
      pension: game.pension || null,
      trades: game.trades || [],
      lastTick: game.lastTick,
      stats: game.stats || {},
      trainer: game.trainer || null,
      muted: game.muted,
      adv: game.adv || null,
      tips: game.tips || null,
      tower: game.tower || null,
      candy: game.candy || null,
      under: game.under || null,
      road: game.road || null,
      casino: game.casino || null,
      elite: game.elite || null,
      eliteLeague: game.eliteLeague || null,
      link: game.link || null,
      autoSwitch: game.autoSwitch,
      keepDup: game.keepDup || {}
    };
    if (game.tradeOut) save.tradeOut = game.tradeOut;
    if (game.tradeIn) save.tradeIn = game.tradeIn;
    if (game.worldOuts) save.worldOuts = game.worldOuts;
    if (game.mktOut) save.mktOut = game.mktOut;
    return save;
  }

  async function readBox() {
    try {
      var game = await readGame();
      if (!game) return { ok: false, code: 'NO_SAVE' };
      var helper = root.PokeCatchBox;
      if (!helper || typeof helper.pickBox !== 'function') return { ok: false, code: 'NO_HELPER' };
      // The guide rejects the whole file when it meets an unknown species, so
      // drop those entries before handing the box over.
      var trimmed = helper.trimToKnown(helper.pickBox(buildSave(game)), helper.knownIds());
      trimmed.box.game = 'pokeboom';
      return { ok: true, box: trimmed.box, skipped: trimmed.skipped };
    } catch (e) {
      return { ok: false, code: 'EXTRACT_FAILED', message: String((e && e.message) || e) };
    }
  }

  async function readSave() {
    try {
      var game = await readGame();
      if (!game) return { ok: false, code: 'NO_SAVE' };
      return { ok: true, raw: JSON.stringify(game) };
    } catch (e) {
      return { ok: false, code: 'EXTRACT_FAILED', message: String((e && e.message) || e) };
    }
  }

  root.PokeBoomBox = { readBox: readBox, readSave: readSave, readGame: readGame, buildSave: buildSave };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PokeBoomBox;
})(typeof globalThis !== 'undefined' ? globalThis : this);
