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
    return {
      ok: true, box: trimmed.box, skipped: trimmed.skipped,
      underground: typeof PokeCatchBox.undergroundStatus === 'function' ? PokeCatchBox.undergroundStatus(save) : null
    };
  } catch (e) {
    return { ok: false, code: 'EXTRACT_FAILED', message: String((e && e.message) || e) };
  }
})();
