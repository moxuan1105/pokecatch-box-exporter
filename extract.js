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
    return { ok: true, box: PokeCatchBox.pickBox(save) };
  } catch (e) {
    return { ok: false, code: 'EXTRACT_FAILED', message: String((e && e.message) || e) };
  }
})();
