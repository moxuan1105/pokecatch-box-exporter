(function () {
  try {
    var raw = localStorage.getItem(PokeCatchBox.SAVE_KEY);
    if (!raw) return { ok: false, code: 'NO_SAVE' };
    var save;
    try {
      save = JSON.parse(raw);
    } catch (e) {
      return { ok: false, code: 'INVALID_SAVE' };
    }
    if (!save || !Array.isArray(save.mons)) return { ok: false, code: 'NOT_A_GAME_SAVE' };
    // Keep the guide importable: drop species the guide's dex does not know.
    var trimmed = PokeCatchBox.trimToKnown(PokeCatchBox.pickBox(save), PokeCatchBox.knownIds());
    trimmed.box.game = 'pokecatch';
    // Guide-bound box with today's Underground seed (bookmark v1.2.1 pipeline).
    // Only the official origin: the bookmark itself refuses other origins.
    var guideBox = null;
    if (location.origin === 'https://pokecatch-online.app' &&
      typeof PokeCatchSeed === 'object' && PokeCatchSeed && typeof PokeCatchSeed.attach === 'function') {
      try {
        guideBox = PokeCatchSeed.attach(save);
      } catch (e) {
        guideBox = null;
      }
    }
    return {
      ok: true, box: trimmed.box, skipped: trimmed.skipped,
      underground: typeof PokeCatchBox.undergroundStatus === 'function' ? PokeCatchBox.undergroundStatus(save) : null,
      guideBox: guideBox
    };
  } catch (e) {
    return { ok: false, code: 'EXTRACT_FAILED', message: String((e && e.message) || e) };
  }
})();
