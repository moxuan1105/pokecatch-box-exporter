(function () {
  try {
    var raw = localStorage.getItem(PokeCatchBox.SAVE_KEY);
    if (!raw) return { ok: false, code: 'NO_SAVE' };
    return { ok: true, raw: raw };
  } catch (e) {
    return { ok: false, code: 'STORAGE_BLOCKED', message: String((e && e.message) || e) };
  }
})();
