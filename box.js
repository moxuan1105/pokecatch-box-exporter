(function (root) {
  'use strict';

  var SAVE_KEY = 'gachamon-save-v1';
  var BOX_FORMAT = 'pc-box-1';

  // Keep pickBox in sync with
  // pokecatch-online-guide/docs/.vitepress/theme/utils/box.mjs so exported
  // files stay importable by the guide's "My Box" importer.
  // Also runs inside the user's game tab as a bookmark. Keep it self-contained.
  // A game save never leaves that tab when using the bookmark.
  function pickBox(s, accept) {
    var mons = [], factoryIndices = [], indices = new Map();
    var run = s.candy && s.candy.run;
    var stats = ['atk', 'spa', 'def', 'spd', 'spe'];
    function add(m, source) {
      // Loan copies in an expedition never become owned when it returns.
      if (m.lent) return;
      if (accept && !accept(m, source)) return;
      if (source === 'box' && m.uid != null) indices.set(m.uid, mons.length);
      if (source === 'box' && run && m.uid != null && run.mons.some(entry => entry.src === m.uid)) factoryIndices.push(mons.length);
      var reg = m.reg === 'kanto2' ? 'johto' : m.reg || 'kanto';
      var up = {};
      for (var i = 0; i < stats.length; i++) {
        var k = stats[i];
        if (m.taste && m.taste.up && m.taste.up[k]) up[k] = Number(m.taste.up[k]);
      }
      mons.push({
        id: Number(m.id), level: Number(m.level), rank: Number(m.rank == null ? 0 : m.rank), shiny: !!m.shiny,
        source: source, away: reg === (s.link && s.link.to), up: up,
        h: m.taste && stats.includes(m.taste.h) ? m.taste.h : '',
        ban: (m.ban || []).filter(k => /^[a-z0-9-]+$/.test(k) && typeof k === 'string')
      });
    }
    for (var i = 0; i < s.mons.length; i++) add(s.mons[i], 'box');
    var slots = (s.under && s.under.slots) || [];
    for (var j = 0; j < slots.length; j++) {
      var slotMons = slots[j].mons || [];
      for (var k = 0; k < slotMons.length; k++) add(slotMons[k], 'under');
    }
    var pensionMons = (s.pension && s.pension.mons) || [];
    for (var p = 0; p < pensionMons.length; p++) add(pensionMons[p].mon, 'daycare');
    var shinyDex = Object.keys(s.dex || {}).filter(id => s.dex[id] && s.dex[id].shiny).map(Number);
    // Game.inDex also counts pending trades. They affect the picture only, never the roster.
    var dexDisplay;
    if (s.dex && s.seen) {
      var held = new Set(mons.map(m => m.id)), shinyHeld = new Set(mons.filter(m => m.shiny).map(m => m.id));
      var entries = [s.tradeOut, s.tradeIn].concat(s.worldOuts || [], s.mktOut || []);
      for (var e = 0; e < entries.length; e++) {
        var entry = entries[e];
        if (entry && entry.mon) held.add(Number(entry.mon.id));
        if (entry && entry.mon && entry.mon.shiny) shinyHeld.add(Number(entry.mon.id));
      }
      // The 17 plate forms of Arceus also satisfy ownership of a registered #493.
      [held, shinyHeld].forEach(ids => {
        ids.forEach(id => {
          if (id >= 49301 && id <= 49317) ids.add(493);
        });
      });
      var caught = [], seen = [];
      var allIds = new Set(Object.keys(s.dex).concat(Object.keys(s.seen)));
      allIds.forEach(function (id) {
        if (s.dex[id] && held.has(Number(id))) caught.push(Number(id));
        else if (s.dex[id] || s.seen[id]) seen.push(Number(id));
      });
      dexDisplay = { caught: caught, seen: seen };
      // Shiny history drives the bonus. Portraits use the current shiny owners
      // (including pending trades) and the separate shiny sightings instead.
      if (s.seenShiny) {
        var history = new Set(shinyDex.concat(Object.keys(s.seenShiny).filter(id => s.seenShiny[id]).map(Number)));
        dexDisplay.shiny = {
          caught: Array.from(shinyHeld),
          seen: Array.from(history).filter(id => !shinyHeld.has(id))
        };
      }
    }
    // Project temporary assignments to owned offsets only. Never export game IDs or the send log.
    var under = s.under;
    var underground = under && {
      extra: under.extra || 0,
      slots: Math.max(1 + (under.extra || 0), under.slots ? under.slots.length : 0),
      best: under.best || 0
    };
    if (underground && under.top !== undefined) underground.top = under.top;
    if (underground) {
      var own = team => Array.isArray(team) ? team.filter(uid => indices.has(uid)).map(uid => indices.get(uid)) : [];
      var road = own(s.road);
      var raid = Array.from(new Set(Object.entries(s.eventTeams || {}).flatMap(function (pair) {
        return pair[0].startsWith('raid:') ? own(pair[1]) : [];
      })));
      var drafts = Array.from({ length: underground.slots }, function (_, i) {
        return own(s.eventTeams && s.eventTeams['under:' + i]);
      });
      if (road.length || raid.length || drafts.some(team => team.length)) {
        underground.assignments = { road: road, raid: raid, drafts: drafts };
      }
    }
    // Keep the new ladder separate from legacy rewards. No timestamps, party
    // snapshots, game UIDs, or information about other players leave the game.
    var eliteProgress;
    if ('adv' in s || s.elite || s.eliteLeague) {
      var tiers = [1, 2, 3, 4, 5];
      var zones = {}, leagues = {};
      Object.entries(s.elite || {}).forEach(function (pair) {
        var id = pair[0], row = pair[1];
        if (!row || !Number.isInteger(Number(id))) return;
        var got = tiers.map(function (i) {
          return row.got && ['gem', 'item', 'frame', 'capture', 'shiny'].includes(row.got[i]) ? row.got[i] : '';
        });
        zones[id] = {
          best: row.r ? (row.r.t || 0) : (row.t || 0),
          got: got,
          captured: !!(row.mc && row.mc.caught) || got[0] === 'capture'
        };
      });
      Object.entries(s.eliteLeague || {}).forEach(function (pair) {
        var region = pair[0], row = pair[1];
        if (!row || !['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'].includes(region)) return;
        var gems = tiers.map(function (i) {
          if (row.gems && row.gems[i] === null) return null;
          return (row.gems && row.gems[i]) || '';
        });
        leagues[region] = { best: row.t || 0, gems: gems };
      });
      eliteProgress = { zones: zones, leagues: leagues };
      // 0.6.313 Game.regionDone uses the final league chapter index or its
      // champion badge. Project only the unlocks, never the adventure log.
      if ('adv' in s) {
        var badges = (s.adv && s.adv.badges) || [];
        var ends = [['kanto', 13, 'Maître'], ['johto', 29, 'Maître Johto'], ['hoenn', 47, 'Maître Hoenn'],
          ['sinnoh', 64, 'Maître Sinnoh'], ['unova', 82, 'Maître Unys'], ['kalos', 100, 'Maître Kalos']];
        var regions = ends.filter(function (end) {
          return (s.adv && s.adv.unlocked > end[1]) || badges.includes(end[2]);
        }).map(function (end) { return end[0]; });
        eliteProgress.access = {
          underground: badges.includes('Forêt'),
          regions: regions,
          forms: [386, 38601, 38602, 38603].every(id => !!(s.dex && s.dex[id]))
        };
      }
    }
    var box = {
      format: BOX_FORMAT, ownedOnly: true, mons: mons, shinyDex: shinyDex,
      autoSwitch: s.autoSwitch !== false, linkTo: s.link && s.link.to != null ? s.link.to : null
    };
    if (dexDisplay) box.dexDisplay = dexDisplay;
    if (eliteProgress) box.eliteProgress = eliteProgress;
    if (underground) box.underground = underground;
    if (run) box.factoryIndices = factoryIndices;
    return box;
  }

  // Members a new Underground expedition cannot use right now:
  //  - already away in an Underground bay (slot.team / slot.mons)
  //  - already dispatched to the Underground today (under.used), even if back
  //  - currently in a Legendary / Raid capture team (adv.event / adv.zone)
  // The game resets under.used lazily on the first underground action of its
  // Europe/Paris day, so only trust it while under.day is already today.
  function parisDayKey() {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      var out = {};
      parts.forEach(function (part) { out[part.type] = part.value; });
      return out.year + '-' + out.month + '-' + out.day;
    } catch (e) {
      return '';
    }
  }

  // The game allows 8 / 9 / 10 / 10 Underground trips per day for 1-4 open bays.
  var TRIP_LIMIT = [0, 8, 9, 10, 10];

  // Remaining Underground trips today, read from the save's own counters.
  // under.sent is reset lazily on the first Underground action of the Paris
  // day, so a stale day must be treated as zero dispatched trips.
  function undergroundStatus(s) {
    var under = s && s.under && typeof s.under === 'object' ? s.under : null;
    if (!under) return null;
    var slots = Math.max(1 + (under.extra || 0), Array.isArray(under.slots) ? under.slots.length : 0);
    slots = Math.max(1, Math.min(4, slots));
    var maxTrips = TRIP_LIMIT[slots] || 0;
    var day = parisDayKey();
    var sent = 0;
    if (day && under.day === day) {
      if (typeof under.sent === 'number' && isFinite(under.sent) && under.sent >= 0) {
        sent = Math.floor(under.sent);
      } else if (under.used && typeof under.used === 'object') {
        // Each dispatched trip records its three members in under.used.
        sent = Math.floor(Object.keys(under.used).length / 3);
      }
    }
    sent = Math.max(0, Math.min(maxTrips, sent));
    return { day: day, slots: slots, maxTrips: maxTrips, sent: sent, remaining: Math.max(0, maxTrips - sent) };
  }

  function undergroundBusy(s) {
    var busy = new Set();
    function add(uid) { if (uid != null) busy.add(String(uid)); }
    function addTeam(team) { if (Array.isArray(team)) team.forEach(add); }
    var under = s.under && typeof s.under === 'object' ? s.under : {};
    var slots = Array.isArray(under.slots) ? under.slots : [];
    slots.forEach(function (slot) {
      if (!slot || typeof slot !== 'object') return;
      addTeam(slot.team);
      if (Array.isArray(slot.mons)) slot.mons.forEach(function (m) { if (m) add(m.uid); });
    });
    var used = under.used && typeof under.used === 'object' ? under.used : {};
    if (under.day && under.day === parisDayKey()) {
      Object.keys(used).forEach(function (uid) { if (used[uid]) add(uid); });
    }
    var teams = s.eventTeams && typeof s.eventTeams === 'object' ? s.eventTeams : {};
    var adv = s.adv && typeof s.adv === 'object' ? s.adv : {};
    var event = adv.event && typeof adv.event === 'object' ? adv.event : null;
    var zone = adv.zone && typeof adv.zone === 'object' ? adv.zone : null;
    if (event) {
      if (event.raid && event.reg != null) {
        addTeam(teams['raid:' + event.reg]);
        addTeam(teams['fete15:' + event.reg]);
      }
      if (event.id != null) addTeam(teams[String(event.id)]);
      addTeam(s.road);
    }
    if (zone) {
      if (zone.id != null) addTeam(teams['zone:' + zone.id]);
      addTeam(zone.team);
      addTeam(s.road);
    }
    return busy;
  }

  // Box with only the members that can depart for a new Underground
  // expedition from the current save: still in the boxes (not away in an
  // Underground bay or the Pension), not dispatched today, not in a Legendary
  // capture team and not in a Candy Factory run.
  function undergroundBox(s) {
    var busy = undergroundBusy(s);
    var run = s.candy && s.candy.run;
    var factory = new Set();
    if (run && Array.isArray(run.mons)) {
      run.mons.forEach(function (entry) { if (entry && entry.src != null) factory.add(String(entry.src)); });
    }
    var box = pickBox(s, function (m, source) {
      if (source !== 'box') return false;
      if (m.uid == null) return true;
      var uid = String(m.uid);
      return !busy.has(uid) && !factory.has(uid);
    });
    // Local solving only needs the usable roster and progress; assignments can
    // reference excluded members or slots that no longer match.
    if (box.underground) delete box.underground.assignments;
    return box;
  }

  // The guide's importer rejects the whole file when it meets a species it does
  // not know. Drop those entries (and remap the indices that point at them) so
  // the export stays importable.
  function knownIds() {
    var dex = (typeof globalThis !== 'undefined' ? globalThis : {}).PokeCatchTeamDex;
    if (!dex || !dex.nums) return null;
    var set = new Set();
    Object.keys(dex.nums).forEach(function (id) { set.add(Number(id)); });
    return set;
  }

  function trimToKnown(box, known) {
    if (!box || !known || !known.size) return { box: box, skipped: 0 };
    var kept = [];
    var remap = new Map();
    var skipped = 0;
    box.mons.forEach(function (mon, index) {
      if (known.has(Number(mon.id))) {
        remap.set(index, kept.length);
        kept.push(mon);
      } else {
        skipped++;
      }
    });
    if (!skipped) return { box: box, skipped: 0 };
    var mapTeam = function (team) {
      if (!Array.isArray(team)) return [];
      var out = [];
      team.forEach(function (i) {
        if (remap.has(i)) out.push(remap.get(i));
      });
      return out.filter(function (value, i, arr) { return arr.indexOf(value) === i; });
    };
    box.mons = kept;
    if (box.underground && box.underground.assignments) {
      var assignments = box.underground.assignments;
      if (assignments.road) assignments.road = mapTeam(assignments.road);
      if (assignments.raid) assignments.raid = mapTeam(assignments.raid);
      if (assignments.drafts) assignments.drafts = assignments.drafts.map(mapTeam);
    }
    if (box.factoryIndices) {
      box.factoryIndices = box.factoryIndices
        .filter(function (i) { return remap.has(i); })
        .map(function (i) { return remap.get(i); });
    }
    var trimIds = function (ids) {
      if (!Array.isArray(ids)) return ids;
      return ids.filter(function (id) { return known.has(Number(id)); });
    };
    if (box.shinyDex) box.shinyDex = trimIds(box.shinyDex);
    if (box.dexDisplay) {
      if (box.dexDisplay.caught) box.dexDisplay.caught = trimIds(box.dexDisplay.caught);
      if (box.dexDisplay.seen) box.dexDisplay.seen = trimIds(box.dexDisplay.seen);
      if (box.dexDisplay.shiny) {
        if (box.dexDisplay.shiny.caught) box.dexDisplay.shiny.caught = trimIds(box.dexDisplay.shiny.caught);
        if (box.dexDisplay.shiny.seen) box.dexDisplay.shiny.seen = trimIds(box.dexDisplay.shiny.seen);
      }
    }
    return { box: box, skipped: skipped };
  }

  function summarize(box) {
    var mons = box && Array.isArray(box.mons) ? box.mons : [];
    var count = function (fn) { return mons.filter(fn).length; };
    var underground = box && box.underground;
    return {
      format: (box && box.format) || '',
      total: mons.length,
      shiny: count(function (m) { return m.shiny; }),
      inBox: count(function (m) { return m.source === 'box'; }),
      inUnderground: count(function (m) { return m.source === 'under'; }),
      inDaycare: count(function (m) { return m.source === 'daycare'; }),
      undergroundSlots: underground ? underground.slots : 0,
      undergroundBest: underground ? underground.best : 0
    };
  }

  var api = {
    SAVE_KEY: SAVE_KEY,
    BOX_FORMAT: BOX_FORMAT,
    pickBox: pickBox,
    undergroundBox: undergroundBox,
    undergroundStatus: undergroundStatus,
    summarize: summarize,
    knownIds: knownIds,
    trimToKnown: trimToKnown
  };
  root.PokeCatchBox = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
