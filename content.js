(function () {
  'use strict';

  const core = globalThis.PokeCatchTeamCore;
  if (!core) return;
  const SAVE_KEY = 'gachamon-save-v1';
  const HOST_ID = 'pcie-root';
  const STYLE_ID = 'pcie-page-style';
  const IS_BOOM = /(^|\.)pokeboom-online\.club$/i.test(location.hostname);
  const BOOM_DB = 'pokeboom-local-first-v1';
  let pointerSeq = 42000;

  let rootHost = null;
  let shadow = null;
  let ui = null;
  let dialog = null;
  let toastTimer = 0;
  let previewTimer = 0;
  let plusOne = false;
  let plusAll = true;
  let plusOneBusy = false;
  let closeLoops = false;
  let loopsBusy = false;
  let saveCacheRaw = null;
  let saveCache = null;
  let dexInfoCache = null;
  let pbSaveCache = null;
  let pbSaveAt = 0;
  let pbSaveRefreshing = null;
  let pbSaveError = null;
  let pbRootOverride = new Map();

  const SHADOW_CSS = `
    :host {
      --pcie-panel: #1a2236;
      --pcie-panel2: #222d47;
      --pcie-line: #364561;
      --pcie-ink: #eef4ff;
      --pcie-muted: #a6b8d2;
      --pcie-input: #0f1627;
      --pcie-accent: #ffcf4a;
      --pcie-accent-ink: #1c2433;
      --pcie-accent-shadow: #b78a1d;
      --pcie-ok: #66e3aa;
      --pcie-err: #ff8a8a;
      --pcie-warn: #ffc56e;
      --pcie-overlay: rgba(4, 8, 18, .64);
      --pcie-shadow: 0 24px 70px rgba(0, 0, 0, .58);
      font-family: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    :host-context(html[data-theme="light"]) {
      --pcie-panel: #ffffff;
      --pcie-panel2: #eef4fa;
      --pcie-line: #c9d8e8;
      --pcie-ink: #17324a;
      --pcie-muted: #5c738b;
      --pcie-input: #ffffff;
      --pcie-accent: #ffca2c;
      --pcie-accent-ink: #1b2a3c;
      --pcie-accent-shadow: #c39110;
      --pcie-ok: #0d7a55;
      --pcie-err: #c0352b;
      --pcie-warn: #9a5a00;
      --pcie-overlay: rgba(15, 35, 60, .42);
      --pcie-shadow: 0 24px 70px rgba(20, 45, 75, .3);
    }
    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .pcie-overlay {
      position: absolute; inset: 0; z-index: 1; display: flex; align-items: center; justify-content: center;
      padding: 16px; background: var(--pcie-overlay); pointer-events: auto;
    }
    .pcie-panel {
      width: 560px; max-width: 100%; max-height: min(86vh, 740px); display: flex; flex-direction: column;
      background: var(--pcie-panel); color: var(--pcie-ink); border: 1px solid var(--pcie-line);
      border-radius: 16px; box-shadow: var(--pcie-shadow); overflow: hidden; outline: none;
    }
    .pcie-head {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      padding: 16px 18px 13px; border-bottom: 1px solid var(--pcie-line);
    }
    .pcie-head h2 { margin: 0; font-size: 18px; line-height: 1.3; font-weight: 800; letter-spacing: .2px; }
    .pcie-context { margin: 4px 0 0; font-size: 12.5px; line-height: 1.45; color: var(--pcie-muted); }
    .pcie-x {
      flex: none; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;
      border: 1px solid var(--pcie-line); border-radius: 9px; background: transparent; color: var(--pcie-muted);
      font: inherit; font-size: 14px; line-height: 1; cursor: pointer;
    }
    .pcie-x:hover { color: var(--pcie-ink); border-color: var(--pcie-accent); }
    .pcie-x:focus-visible, .pcie-btn:focus-visible, .pcie-input:focus-visible { outline: 2px solid var(--pcie-accent); outline-offset: 2px; }
    .pcie-body { padding: 14px 18px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
    .pcie-help { margin: 0; font-size: 12px; line-height: 1.6; color: var(--pcie-muted); }
    .pcie-help b { color: var(--pcie-ink); font-weight: 700; }
    .pcie-input {
      width: 100%; min-height: 92px; max-height: 210px; resize: vertical; display: block;
      padding: 10px 12px; border-radius: 10px; border: 1px solid var(--pcie-line);
      background: var(--pcie-input); color: var(--pcie-ink);
      font: 13.5px/1.6 ui-monospace, SFMono-Regular, Consolas, "PingFang SC", "Microsoft YaHei", monospace;
    }
    .pcie-input::placeholder { color: var(--pcie-muted); opacity: .72; }
    .pcie-summary { margin: 0; min-height: 18px; font-size: 12.5px; font-weight: 650; color: var(--pcie-muted); }
    .pcie-list { display: flex; flex-direction: column; gap: 6px; }
    .pcie-row {
      display: flex; align-items: center; gap: 10px; padding: 7px 10px 7px 8px;
      border-radius: 10px; background: var(--pcie-panel2); border: 1px solid transparent;
    }
    .pcie-row.unrecognized, .pcie-row.missing, .pcie-row.used, .pcie-row.failed { border-color: color-mix(in srgb, var(--pcie-err) 42%, transparent); }
    .pcie-row.over { border-color: color-mix(in srgb, var(--pcie-warn) 42%, transparent); }
    .pcie-thumb {
      position: relative; flex: none; width: 42px; height: 42px; border-radius: 10px; overflow: hidden;
      display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--pcie-line);
      background: color-mix(in srgb, var(--pcie-ink) 8%, transparent);
      color: var(--pcie-muted); font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums;
    }
    .pcie-thumb img {
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; padding: 1px;
      image-rendering: pixelated; background: var(--pcie-panel2);
    }
    .pcie-row-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .pcie-row-main b { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pcie-row-main small { font-size: 11.5px; line-height: 1.45; color: var(--pcie-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pcie-status { flex: none; max-width: 46%; text-align: right; font-size: 11.5px; font-weight: 700; line-height: 1.35; color: var(--pcie-ok); }
    .pcie-row.unrecognized .pcie-status, .pcie-row.missing .pcie-status, .pcie-row.used .pcie-status,
    .pcie-row.failed .pcie-status { color: var(--pcie-err); }
    .pcie-row.failed .pcie-row-main small { color: var(--pcie-err); }
    .pcie-row.over .pcie-status { color: var(--pcie-warn); }
    .pcie-row.imported .pcie-status { color: var(--pcie-ok); }
    .pcie-foot { padding: 12px 18px 16px; border-top: 1px solid var(--pcie-line); display: flex; flex-direction: column; gap: 9px; }
    .pcie-result { margin: 0; font-size: 12.5px; line-height: 1.5; font-weight: 650; color: var(--pcie-muted); }
    .pcie-result:empty { display: none; }
    .pcie-result.error { color: var(--pcie-err); }
    .pcie-result.ok { color: var(--pcie-ok); }
    .pcie-actions { display: flex; justify-content: flex-end; gap: 10px; }
    .pcie-btn {
      font: inherit; font-size: 13.5px; font-weight: 750; min-height: 38px; padding: 8px 16px;
      border-radius: 9px; border: 1px solid var(--pcie-line); background: transparent; color: var(--pcie-ink);
      cursor: pointer; white-space: nowrap;
    }
    .pcie-btn:hover { border-color: var(--pcie-accent); }
    .pcie-btn.primary {
      background: var(--pcie-accent); border-color: var(--pcie-accent); color: var(--pcie-accent-ink);
      box-shadow: 0 3px 0 var(--pcie-accent-shadow);
    }
    .pcie-btn.primary:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 var(--pcie-accent-shadow); }
    .pcie-btn:disabled { opacity: .5; cursor: default; box-shadow: none; }
    .pcie-toast {
      position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); z-index: 2;
      max-width: calc(100vw - 32px); padding: 11px 18px; border-radius: 999px; text-align: center;
      background: var(--pcie-panel); color: var(--pcie-ink); border: 1px solid var(--pcie-accent);
      box-shadow: 0 12px 34px rgba(0, 0, 0, .38); font-size: 13.5px; font-weight: 750; line-height: 1.4;
      pointer-events: none;
    }
    @media (max-width: 560px) {
      .pcie-overlay { padding: 10px; align-items: flex-end; }
      .pcie-panel { max-height: 88vh; border-radius: 14px; }
      .pcie-head { padding: 13px 14px 11px; }
      .pcie-body { padding: 12px 14px 8px; }
      .pcie-foot { padding: 10px 14px 13px; }
      .pcie-head h2 { font-size: 16.5px; }
    }
  `;

  const SHADOW_HTML = `
    <div class="pcie-overlay" hidden>
      <div class="pcie-panel" role="dialog" aria-modal="true" aria-labelledby="pcie-title">
        <header class="pcie-head">
          <div>
            <h2 id="pcie-title">快速导入队伍</h2>
            <p class="pcie-context"></p>
          </div>
          <button class="pcie-x" type="button" aria-label="关闭" title="关闭">✕</button>
        </header>
        <div class="pcie-body">
          <p class="pcie-help">粘贴队伍文本后自动匹配：名称用 <b>/</b>、<b>、</b>、<b>,</b> 或换行分隔，支持中文/英文名或图鉴编号，可带 <b>(… Lv.100 · R3 · 闪)</b> 说明。导入会从电脑中按强弱自动挑选对应宝可梦并替换当前队伍。</p>
          <textarea class="pcie-input" spellcheck="false" autocomplete="off" aria-label="队伍文本" placeholder="例：妙蛙花 / 喷火龙 / 水箭龟 / 皮卡丘 (Lv.100 · R3 · 闪) / 洛托姆 (清洗形态) / 超梦"></textarea>
          <p class="pcie-summary" role="status" aria-live="polite"></p>
          <div class="pcie-list"></div>
        </div>
        <footer class="pcie-foot">
          <p class="pcie-result" role="status" aria-live="polite"></p>
          <div class="pcie-actions">
            <button class="pcie-btn" type="button" data-act="cancel">取消</button>
            <button class="pcie-btn primary" type="button" data-act="import" disabled>导入队伍</button>
          </div>
        </footer>
      </div>
    </div>
    <div class="pcie-toast" hidden></div>
  `;

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async function waitFor(fn, timeout, interval) {
    const deadline = Date.now() + (timeout || 1000);
    const step = interval || 50;
    while (Date.now() < deadline) {
      try {
        if (fn()) return true;
      } catch (e) { /* keep polling */ }
      await sleep(step);
    }
    try { return !!fn(); } catch (e) { return false; }
  }

  function $(selector, rootEl) {
    return (rootEl || document).querySelector(selector);
  }

  function $all(selector, rootEl) {
    return Array.from((rootEl || document).querySelectorAll(selector));
  }

  function errText(err) {
    return String((err && err.message) || err || '未知错误');
  }

  function readSave() {
    if (IS_BOOM) {
      if (pbSaveCache) return { save: pbSaveCache };
      return { error: pbSaveError === 'BAD_SAVE' ? 'BAD_SAVE' : 'NO_SAVE' };
    }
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

  function pbReadGame() {
    return new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open(BOOM_DB); } catch (e) { reject(e); return; }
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

  function normalizeBoomSave(game) {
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

  function refreshPbSave(force) {
    if (!IS_BOOM) return Promise.resolve(null);
    if (!force && pbSaveCache && Date.now() - pbSaveAt < 800) return Promise.resolve(pbSaveCache);
    if (pbSaveRefreshing) return pbSaveRefreshing;
    pbSaveRefreshing = (async () => {
      try {
        const game = await pbReadGame();
        if (game && Array.isArray(game.mons)) {
          pbSaveCache = normalizeBoomSave(game);
          pbSaveAt = Date.now();
          pbSaveError = null;
        } else {
          pbSaveError = 'NO_SAVE';
        }
      } catch (e) {
        pbSaveError = 'BAD_SAVE';
      } finally {
        pbSaveRefreshing = null;
      }
      return pbSaveCache;
    })();
    return pbSaveRefreshing;
  }

  async function readSaveFresh() {
    if (IS_BOOM) await refreshPbSave(true);
    return readSave();
  }

  function teamScreenActive() {
    const screen = document.getElementById('screen-team');
    return !!(screen && screen.classList.contains('active'));
  }

  function eventPickerOpen() {
    const pick = document.getElementById('evt-pick');
    return !!(pick && pick.classList.contains('open'));
  }

  function visibleEl(el) {
    if (!el) return false;
    try {
      if (!el.offsetParent) {
        const style = getComputedStyle(el);
        if (style.position !== 'fixed' && style.position !== 'sticky') return false;
      }
    } catch (e) { /* ignore */ }
    const rect = el.getBoundingClientRect();
    return rect.height > 0 || rect.width > 0;
  }

  function slotHostWithin(root) {
    if (!root || !root.querySelectorAll) return null;
    if (root.querySelectorAll(':scope > .slot').length) return root;
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      if (all[i].querySelectorAll(':scope > .slot').length) return all[i];
    }
    return null;
  }

  // The roster the user actually opened: walk up from the "导入队伍" button that
  // was injected into that panel (main team screen or the Block Boss modal).
  function scopeFromImportButton() {
    const buttons = $all('.pcie-import-btn[data-pcie-kind="team"]');
    for (let i = buttons.length - 1; i >= 0; i--) {
      let node = buttons[i].parentElement;
      while (node && node !== document.body) {
        const host = slotHostWithin(node);
        if (host) {
          if (visibleEl(host)) return host;
          break;
        }
        node = node.parentElement;
      }
    }
    return null;
  }

  // The game shows the regular team (6 slots) and, inside the Block Boss modal,
  // a 10-slot roster. Pick the roster that is currently on screen.
  function teamContext() {
    let host = scopeFromImportButton();
    if (host && !visibleEl(host)) host = null;
    if (!host) {
      const counts = new Map();
      $all('.slot').forEach(el => {
        const parent = el.parentElement;
        if (!parent) return;
        counts.set(parent, (counts.get(parent) || 0) + 1);
      });
      let best = -1;
      counts.forEach((count, parent) => {
        if (count <= best) return;
        if (!visibleEl(parent)) return;
        best = count;
        host = parent;
      });
    }
    if (!host) {
      const screen = document.getElementById('screen-team');
      if (screen) {
        const fallback = screen.querySelector('.team-slots') || screen.querySelector('#team-slots');
        if (fallback) host = fallback;
      }
    }
    if (!host) return null;
    let slots = Array.from(host.querySelectorAll(':scope > .slot'));
    if (!slots.length) slots = Array.from(host.querySelectorAll('.slot'));
    let grid = null;
    let node = host;
    while (node && node !== document.body) {
      const candidate = node.querySelector('.pc-grid');
      if (candidate && visibleEl(candidate)) { grid = candidate; break; }
      node = node.parentElement;
    }
    if (!grid) {
      const grids = $all('.pc-grid').filter(visibleEl);
      grid = grids.length ? grids[grids.length - 1] : document.getElementById('pc-grid');
    }
    return { host: host, grid: grid, slots: slots, max: slots.length || 6 };
  }

  function getTeamMax() {
    const ctx = teamContext();
    return ctx ? ctx.max : 6;
  }

  function getEventMax() {
    const slots = $all('#evt-team .slot');
    return slots.length || 6;
  }

  function ensurePageStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.pcie-import-btn{white-space:nowrap;flex:none;}' +
      '@media (max-width:560px){.pcie-import-btn{padding-left:8px;padding-right:8px;font-size:12px;}}' +
      '.pcie-plus1-btn{position:absolute!important;top:4px!important;right:4px!important;left:auto!important;bottom:auto!important;z-index:6!important;display:inline-flex!important;align-items:center;justify-content:center;' +
      'min-width:24px!important;height:19px!important;min-height:0!important;margin:0!important;padding:0 5px!important;border-radius:7px;border:1px solid rgba(255,255,255,.38);' +
      'background:rgba(16,22,34,.82);color:#eef4ff;font:800 11px/1 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;' +
      'letter-spacing:.2px;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.35);-webkit-tap-highlight-color:transparent;touch-action:manipulation;}' +
      '.pcie-plus1-btn:hover{border-color:#ffcf4a;color:#fff;}' +
      '.pcie-plus1-btn:focus-visible{outline:2px solid #ffcf4a;outline-offset:1px;}' +
      '.pcie-plus1-btn.on{background:#ffcf4a;border-color:#ffcf4a;color:#1c2433;box-shadow:0 2px 0 #b78a1d;}' +
      '.pcie-plus1-btn.busy{opacity:.6;cursor:progress;}' +
      '#team-slots .slot.filled>.pcie-plus1-btn{top:6px!important;right:6px!important;}' +
      '.pcie-plus-all-btn{white-space:nowrap;flex:none;}' +
      '.pcie-plus-all-btn:not(.done){box-shadow:inset 0 0 0 1px rgba(255,207,74,.62);}' +
      '.pcie-plus-all-btn.busy{opacity:.8;}' +
      '.pcie-plus-all-btn.done{opacity:.55;}' +
      '@media (max-width:560px){.pcie-plus-all-btn{padding-left:8px;padding-right:8px;font-size:12px;}}' +
      '.pcie-close-loops-btn{white-space:nowrap;flex:none;}' +
      '.pcie-close-loops-btn.busy{opacity:.7;}' +
      '@media (max-width:560px){.pcie-close-loops-btn{padding-left:8px;padding-right:8px;font-size:12px;}}' +
      '.pcie-ug-solve-btn{white-space:nowrap;flex:none;}' +
      '.pcie-ug-solve-btn.busy{opacity:.7;}' +
      '.pcie-ug-panel{position:fixed;right:14px;top:74px;z-index:2147483640;width:min(380px,calc(100vw - 28px));max-height:72vh;overflow:auto;' +
      'background:#121d2e;color:#eaf3ff;border:1px solid #355272;border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.55);padding:12px 13px;' +
      'font:13px/1.55 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;}' +
      '.pcie-ug-panel h3{margin:0 0 8px;font-size:14px;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:move;user-select:none;-webkit-user-select:none;touch-action:none;}' +
      '.pcie-ug-panel h3 button{background:none;border:0;color:#9ec0dd;font-size:16px;cursor:pointer;line-height:1;}' +
      '.pcie-ug-panel .pcie-ug-msg{margin:0;color:#b8d4ec;}' +
      '.pcie-ug-panel .pcie-ug-msg.err{color:#ff9b93;}' +
      '.pcie-ug-panel .pcie-ug-plan{display:flex;gap:6px;margin:0 0 6px;}' +
      '.pcie-ug-panel .pcie-ug-plan button{flex:1;min-height:28px;padding:3px 8px;border:1px solid #3b5b80;border-radius:7px;' +
      'background:#1b2b42;color:#cfe3f7;font:inherit;font-size:12px;cursor:pointer;}' +
      '.pcie-ug-panel .pcie-ug-plan button.active{border-color:#ffd875;background:#2a405e;color:#ffd875;font-weight:700;}' +
      '.pcie-ug-panel .pcie-ug-settings{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:0 0 8px;}' +
      '.pcie-ug-panel .pcie-ug-settings label{display:flex;align-items:center;gap:5px;font-size:12px;color:#b8d4ec;}' +
      '.pcie-ug-panel .pcie-ug-settings select{min-height:26px;padding:2px 6px;background:#1b2b42;color:#eaf3ff;' +
      'border:1px solid #3b5b80;border-radius:6px;font:inherit;font-size:12px;}' +
      '.pcie-ug-panel .pcie-ug-settings .pcie-ug-settings-hint{flex-basis:100%;font-size:11px;color:#8fb3d4;}' +
      '.pcie-ug-panel .pcie-ug-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;margin:6px 0;' +
      'background:#1b2b42;border:1px solid #2e4766;border-radius:8px;}' +
      '.pcie-ug-panel .pcie-ug-row .pcie-ug-rate{color:#8fe3b0;font-weight:700;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap;}' +
      '.pcie-ug-panel .pcie-ug-row span{overflow-wrap:anywhere;}' +
      '.pcie-ug-panel .pcie-ug-row b{color:#ffd875;}' +
      '.pcie-ug-panel button.pcie-ug-copy{flex:none;min-height:26px;padding:2px 9px;border:1px solid #3b5b80;border-radius:6px;' +
      'background:#243a56;color:#eaf3ff;font:inherit;font-size:12px;cursor:pointer;}' +
      '.pcie-ug-panel button.pcie-ug-copy:hover{border-color:#ffd875;color:#fff;}' +
      '.pcie-ug-panel .pcie-ug-all{width:100%;margin-top:8px;min-height:32px;border:1px solid #ffd875;border-radius:8px;' +
      'background:#ffd875;color:#1a2c42;font:inherit;font-weight:700;cursor:pointer;}' +
      '#modal-root.pcie-quick1-hide{visibility:hidden!important;pointer-events:none!important;}';
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureUi() {
    if (rootHost && rootHost.isConnected && ui) return;
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    rootHost = document.createElement('div');
    rootHost.id = HOST_ID;
    rootHost.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    shadow = rootHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + SHADOW_CSS + '</style>' + SHADOW_HTML;
    document.body.appendChild(rootHost);

    ui = {
      overlay: shadow.querySelector('.pcie-overlay'),
      panel: shadow.querySelector('.pcie-panel'),
      context: shadow.querySelector('.pcie-context'),
      input: shadow.querySelector('.pcie-input'),
      summary: shadow.querySelector('.pcie-summary'),
      list: shadow.querySelector('.pcie-list'),
      result: shadow.querySelector('.pcie-result'),
      importBtn: shadow.querySelector('[data-act="import"]'),
      cancelBtn: shadow.querySelector('[data-act="cancel"]'),
      closeBtn: shadow.querySelector('.pcie-x'),
      body: shadow.querySelector('.pcie-body'),
      toast: shadow.querySelector('.pcie-toast')
    };

    const swallow = event => { event.stopPropagation(); };
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick',
      'touchstart', 'touchmove', 'touchend', 'contextmenu', 'input', 'change', 'keyup', 'keypress', 'focusin'].forEach(type => {
      ui.overlay.addEventListener(type, swallow);
    });
    ui.overlay.addEventListener('keydown', swallow);
    ui.overlay.addEventListener('wheel', event => {
      event.stopPropagation();
      const body = ui.body;
      if (!body.contains(event.target) || body.scrollHeight <= body.clientHeight + 1) event.preventDefault();
    }, { passive: false });

    ui.overlay.addEventListener('click', event => {
      if (event.target === ui.overlay && dialog && !dialog.busy) closeDialog();
    });
    ui.closeBtn.addEventListener('click', () => { if (dialog && !dialog.busy) closeDialog(); });
    ui.cancelBtn.addEventListener('click', () => { if (dialog && !dialog.busy) closeDialog(); });
    ui.importBtn.addEventListener('click', onImportClick);
    ui.input.addEventListener('input', () => {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(renderPreview, 110);
    });
  }

  function showToast(message) {
    ensureUi();
    ui.toast.textContent = message;
    ui.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (ui && ui.toast) ui.toast.hidden = true; }, 3200);
  }

  function makeImportButton(kind) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small gold pcie-import-btn';
    btn.dataset.pcieKind = kind;
    btn.textContent = '导入队伍';
    btn.title = '粘贴队伍文本，快速导入到当前队伍';
    btn.addEventListener('pointerdown', event => event.stopPropagation());
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (dialog) return;
      if (kind === 'team') {
        if (!teamScreenActive()) return;
        openDialog('team');
      } else {
        if (!eventPickerOpen()) return;
        openDialog('event');
      }
    });
    return btn;
  }

  function ensureTeamButton() {
    // Several team panels can be open at once (main team screen, Block Boss modal).
    $all('#screen-team .team-panel .map-head').forEach(head => {
      if (!head.querySelector('.pcie-import-btn')) {
        const btn = makeImportButton('team');
        const sum = head.querySelector('#team-sum');
        if (sum && sum.parentElement === head) head.insertBefore(btn, sum);
        else head.appendChild(btn);
      }
      ensureChallengeButtonInHead(head);
    });
  }

  function ensureEventButton() {
    const pick = document.querySelector('#evt-pick.open');
    if (!pick) return;
    const head = pick.querySelector('#evt-pick-head');
    if (!head || head.querySelector('.pcie-import-btn')) return;
    const sum = head.querySelector('.map-sum');
    if (!sum) return;
    const btn = makeImportButton('event');
    const opt = sum.querySelector('#evt-opt');
    const closeBtn = sum.querySelector('.evt-x');
    if (opt && opt.parentElement === sum) sum.insertBefore(btn, opt);
    else if (closeBtn && closeBtn.parentElement === sum) sum.insertBefore(btn, closeBtn);
    else sum.appendChild(btn);
  }

  var ugBtnEnabled = true;
  var ugBusy = false;
  var ugSolveSeq = 0;
  var ugSolveJob = '';
  var ugSolveBox = null;
  var ugSolveThemes = [];
  var ugSolvePlan = 'income';
  var ugSolveRemaining = null;
  var ugLastResult = null;
  var ugLastBox = null;
  var ugSettings = { ugQuality: 'quick', ugPlan: 'income', ugFullSim: false };
  var UG_PHASE_ZH = {
    loading: '加载求解器', starting: '读取条件', profile: '分析库存',
    shortlist: '初筛队伍', plan: '编排行程', edits: '复核招式',
    screen: '筛选方案', verify: '复测样本', finalize: '汇总结果'
  };
  var UG_ERROR_ZH = {
    INSUFFICIENT_STOCK: '可用成员不足，无法排满行程。',
    NO_LEGAL_TEAM: '可用成员无法组成合法的三人队。',
    MISSING_CONTEXT: '存档缺少地区连接或坑位信息，无法计算。',
    INVALID_TARGET: '洞窟或坑位条件无效，请刷新地下通道页面后重试。',
    INVALID_BOX: '导出的可用库存格式无效，请刷新游戏页后重试。',
    RULE_MISMATCH: '本机求解器规则与 Box 数据版本不一致。',
    CANCELLED: '已取消计算。'
  };
  var evtBtnEnabled = true;
  var evtBusy = false;
  var evtCatalogCache = null;
  var evtCatalogAt = 0;
  var evtSolveSeq = 0;
  var evtSolveJob = '';
  var evtSolveBox = null;
  var evtSolveInfo = null;
  var evtSolveEncounter = '';
  var evtSolveRevision = 0;
  var evtSolveSettings = null;
  var ugPanelEl = null;
  var ugPanelTitle = '地下通道 · 本机计算';
  function setUgPanelTitle(title) {
    ugPanelTitle = String(title || '地下通道 · 本机计算');
  }
  var UG_THEMES = [
    'flooded', 'volcanic', 'crystal', 'dark', 'ancient', 'galleries',
    'lush', 'industrial', 'frozen', 'ossuary', 'hideout', 'meteor'
  ];
  var UG_THEME_RE = new RegExp('\\bt-(' + UG_THEMES.join('|') + ')\\b');
  var UG_CAVE_ZH = {
    flooded: '水淹', volcanic: '火山', crystal: '水晶', dark: '幽暗', ancient: '远古', galleries: '坑道',
    lush: '繁茂', industrial: '工业', frozen: '冰封', ossuary: '骸骨', hideout: '巢穴', meteor: '陨石'
  };
  var UG_PILL_ZH = {
    '水淹': 'flooded', '淹没洞窟': 'flooded', '淹没': 'flooded', '水淹洞窟': 'flooded',
    '火山': 'volcanic', '熔岩洞窟': 'volcanic', '熔岩': 'volcanic', '火山洞窟': 'volcanic',
    '水晶': 'crystal', '结晶洞窟': 'crystal', '结晶': 'crystal', '水晶洞窟': 'crystal',
    '幽暗': 'dark', '幽暗洞窟': 'dark',
    '远古': 'ancient', '远古洞窟': 'ancient',
    '坑道': 'galleries', '普通坑道': 'galleries',
    '繁茂': 'lush', '繁茂洞窟': 'lush',
    '工业': 'industrial', '工业洞窟': 'industrial',
    '冰封': 'frozen', '冰封洞窟': 'frozen',
    '骸骨': 'ossuary', '骸骨洞窟': 'ossuary',
    '巢穴': 'hideout', '巢穴洞窟': 'hideout',
    '陨石': 'meteor', '陨石洞窟': 'meteor'
  };

  function ugServerFetch(url, options) {
    return new Promise(function (resolve, reject) {
      var payload = {
        type: 'pcie-server-fetch',
        url: String(url),
        method: (options && options.method) || 'GET',
        headers: (options && options.headers) || {},
        body: options && options.body
      };
      try {
        chrome.runtime.sendMessage(payload, function (response) {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message || '扩展后台不可用，请刷新游戏页后重试'));
            return;
          }
          if (!response) {
            reject(new Error('扩展后台无响应，请刷新游戏页后重试'));
            return;
          }
          if (!response.ok) {
            reject(new Error(response.error || '网络请求失败'));
            return;
          }
          var data = null;
          try { data = response.text ? JSON.parse(response.text) : null; } catch (e) { data = null; }
          resolve({ status: response.status, ok: response.status >= 200 && response.status < 300, data: data });
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  function readUgSettings() {
    return new Promise(resolve => {
      try {
        chrome.storage.local.get({ ugServerButton: true, serverUrl: '', serverToken: '', ugQuality: 'quick', solveThreads: 'auto', ugPlan: 'income', ugFullSim: false }, data => resolve(data || {}));
      } catch (e) { resolve({}); }
    });
  }

  function ugNormalizeBase(raw) {
    let text = String(raw || '').trim();
    if (!text) return '';
    if (!/\/$/.test(text)) text += '/';
    try {
      const url = new URL(text);
      if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return '';
      return text;
    } catch (e) { return ''; }
  }

  function readUgOpenBays() {
    const root = document.querySelector('#ug-root');
    const bays = root ? Array.from(root.querySelectorAll('[data-ug-bays] .ug-bay[data-bay]')) : [];
    bays.sort((a, b) => Number(a.dataset.bay) - Number(b.dataset.bay));
    return bays.map(bay => {
      const scene = bay.querySelector('.ug-scene');
      const match = scene && UG_THEME_RE.exec(scene.className || '');
      let theme = match ? match[1] : '';
      if (!theme) {
        const pill = bay.querySelector('.ug-tpill');
        const label = pill && pill.textContent.trim();
        if (label && UG_PILL_ZH[label]) theme = UG_PILL_ZH[label];
      }
      const sel = bay.querySelector('select[data-ug-from]');
      const from = sel ? Number(sel.value) : 0;
      return { bay: Number(bay.dataset.bay), theme, from: Number.isInteger(from) && from > 0 ? from : 0 };
    });
  }

  // Poke'Boom keeps its save in IndexedDB, so the Underground planner reads the
  // raw game through the boom-box helper and rebuilds a PokeCatch-shaped save
  // (with under/candy/road/eventTeams) before reusing the shared box helpers.
  async function readUgSave() {
    if (IS_BOOM) {
      if (typeof PokeBoomBox === 'undefined' || !PokeBoomBox.readGame || !PokeBoomBox.buildSave) {
        throw new Error('扩展存档解析模块未加载，请刷新游戏页后重试。');
      }
      const game = await PokeBoomBox.readGame();
      if (!game) throw new Error('未找到本机存档，请先进入游戏并进入可游玩状态。');
      return PokeBoomBox.buildSave(game);
    }
    const cached = readSaveCached();
    const save = cached && cached.save;
    if (!save) throw new Error('未找到本机存档，请先进入游戏并进入可游玩状态。');
    return save;
  }

  async function readUgLocalBox() {
    const save = await readUgSave();
    if (typeof PokeCatchBox === 'undefined' || !PokeCatchBox.pickBox || !PokeCatchBox.undergroundBox) {
      throw new Error('扩展存档解析模块未加载，请刷新游戏页后重试。');
    }
    try {
      const full = PokeCatchBox.pickBox(save);
      const box = PokeCatchBox.undergroundBox(save);
      const trimmed = PokeCatchBox.trimToKnown(box, PokeCatchBox.knownIds());
      trimmed.box.game = IS_BOOM ? 'pokeboom' : 'pokecatch';
      return {
        box: trimmed.box, total: full.mons.length, excluded: full.mons.length - trimmed.box.mons.length,
        underground: typeof PokeCatchBox.undergroundStatus === 'function' ? PokeCatchBox.undergroundStatus(save) : null
      };
    } catch (e) {
      throw new Error('解析本机存档失败：' + String((e && e.message) || e));
    }
  }

  // Full-simulation mode ("完整模拟") mirrors the guide's My-Box simulator:
  // every Box member is available (nothing is excluded for being away,
  // dispatched today, in the factory, ...), and the Box's own Underground
  // progress (slots / extra / assignments) is passed through untouched.
  async function readUgFullBox() {
    const save = await readUgSave();
    if (typeof PokeCatchBox === 'undefined' || !PokeCatchBox.pickBox) {
      throw new Error('扩展存档解析模块未加载，请刷新游戏页后重试。');
    }
    try {
      const full = PokeCatchBox.pickBox(save);
      const trimmed = PokeCatchBox.trimToKnown(full, PokeCatchBox.knownIds());
      trimmed.box.game = IS_BOOM ? 'pokeboom' : 'pokecatch';
      return {
        box: trimmed.box, total: full.mons.length, excluded: 0,
        underground: typeof PokeCatchBox.undergroundStatus === 'function' ? PokeCatchBox.undergroundStatus(save) : null
      };
    } catch (e) {
      throw new Error('解析本机存档失败：' + String((e && e.message) || e));
    }
  }

  function localSolverErrorText(error) {
    const text = String((error && error.message) || error || '未知错误');
    if (/extension context invalidated|context invalidated/i.test(text)) {
      return '扩展已更新或重新加载，请刷新游戏页（F5）后再试';
    }
    return text;
  }

  function ensureLocalSolver() {
    return new Promise(function (resolve, reject) {
      try {
        chrome.runtime.sendMessage({ type: 'pcie-ensure-offscreen' }, function (response) {
          if (chrome.runtime.lastError) {
            reject(new Error(localSolverErrorText(chrome.runtime.lastError.message)));
            return;
          }
          if (!response || !response.ok) {
            reject(new Error(localSolverErrorText(response && response.error) || '无法启动本机求解器'));
            return;
          }
          resolve();
        });
      } catch (e) {
        reject(new Error(localSolverErrorText(e)));
      }
    });
  }

  function ugProgressText(progress) {
    if (!progress) return '计算中';
    const label = UG_PHASE_ZH[progress.phase] || progress.phase || '计算中';
    const threadText = progress.limit ? ' · ' + progress.limit + ' 线程' : '';
    if (progress.done && progress.total) return label + ' ' + progress.done + '/' + progress.total + threadText;
    return label + threadText;
  }

  function onUgLocalMessage(msg) {
    if (!msg || msg.id !== ugSolveJob || !ugBusy) return;
    if (msg.type === 'pcie-solve-progress') {
      setUgPanelMessage('本机计算中：' + ugProgressText(msg.progress) + '…');
      return;
    }
    if (msg.type !== 'pcie-solve-result') return;
    ugBusy = false;
    syncUgButton();
    const result = msg.result || {};
    if (result.status === 'complete' || result.status === 'partial') {
      const box = ugSolveBox;
      ugSolveBox = null;
      if (box) showUgResults(result, box, ugSolvePlan);
      else setUgPanelMessage('求解完成，但缺少结果映射数据，请重新计算。', true);
    } else {
      ugSolveBox = null;
      setUgPanelMessage('本机计算失败：' + (UG_ERROR_ZH[result.reason] || result.reason || '未知错误'), true);
    }
  }

  async function readUgBox() {
    const save = await readUgSave();
    if (typeof PokeCatchBox === 'undefined' || !PokeCatchBox.pickBox) {
      throw new Error('扩展存档解析模块未加载，请刷新游戏页后重试。');
    }
    try {
      const picked = PokeCatchBox.trimToKnown(PokeCatchBox.pickBox(save), PokeCatchBox.knownIds());
      picked.box.game = IS_BOOM ? 'pokeboom' : 'pokecatch';
      return picked.box;
    } catch (e) {
      throw new Error('解析本机存档失败：' + String((e && e.message) || e));
    }
  }

  function ugNameMap() {
    const names = (globalThis.PokeCatchTeamDex && globalThis.PokeCatchTeamDex.names) || {};
    const byId = {};
    Object.keys(names).forEach(name => {
      const value = names[name];
      (Array.isArray(value) ? value : [value]).forEach(id => {
        if (Number.isFinite(Number(id)) && !byId[id]) byId[id] = name;
      });
    });
    return byId;
  }

  function applyUgPanelPos(panel, left, top) {
    if (!panel) return;
    const width = panel.offsetWidth || 380;
    const height = panel.offsetHeight || 200;
    const maxX = Math.max(0, window.innerWidth - Math.min(width, window.innerWidth - 8));
    const maxY = Math.max(0, window.innerHeight - Math.min(height, window.innerHeight - 8));
    const x = Math.min(Math.max(0, Math.round(left)), maxX);
    const y = Math.min(Math.max(0, Math.round(top)), Math.max(0, Math.min(maxY, window.innerHeight - 56)));
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
    panel.style.right = 'auto';
  }

  // The results overlay can be dragged by its title bar; the position is
  // remembered so the next calculation reopens where the user left it.
  function makeUgPanelDraggable(panel) {
    let drag = null;
    panel.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const head = panel.querySelector('h3');
      if (!head || !head.contains(event.target)) return;
      if (event.target.closest('button, select, input, a')) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = panel.getBoundingClientRect();
      drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, id: event.pointerId };
      applyUgPanelPos(panel, rect.left, rect.top);
    });
    // Listen on window so the drag keeps working when the pointer leaves
    // the panel, without relying on pointer capture.
    window.addEventListener('pointermove', event => {
      if (!drag) return;
      if (drag.id !== undefined && event.pointerId !== drag.id) return;
      event.stopPropagation();
      applyUgPanelPos(panel, event.clientX - drag.dx, event.clientY - drag.dy);
    }, true);
    const endDrag = event => {
      if (!drag) return;
      if (drag.id !== undefined && event.pointerId !== undefined && event.pointerId !== drag.id) return;
      event.stopPropagation();
      drag = null;
      const left = parseInt(panel.style.left, 10) || 0;
      const top = parseInt(panel.style.top, 10) || 0;
      saveUgSettings({ ugPanelPos: { left: left, top: top } });
    };
    window.addEventListener('pointerup', endDrag, true);
    window.addEventListener('pointercancel', endDrag, true);
  }

  function restoreUgPanelPos(panel) {
    try {
      chrome.storage.local.get({ ugPanelPos: null }, function (items) {
        const pos = items && items.ugPanelPos;
        if (!pos || !ugPanelEl || ugPanelEl !== panel || !panel.isConnected) return;
        applyUgPanelPos(panel, Number(pos.left), Number(pos.top));
      });
    } catch (e) { /* ignore */ }
  }

  function ensureUgPanel() {
    if (ugPanelEl && ugPanelEl.isConnected) return ugPanelEl;
    ugPanelEl = document.createElement('div');
    ugPanelEl.id = 'pcie-ug-server-panel';
    ugPanelEl.className = 'pcie-ug-panel';
    document.body.appendChild(ugPanelEl);
    makeUgPanelDraggable(ugPanelEl);
    restoreUgPanelPos(ugPanelEl);
    return ugPanelEl;
  }

  function hideUgPanel() {
    if (ugPanelEl) ugPanelEl.remove();
    ugPanelEl = null;
  }

  function saveUgSettings(patch) {
    try {
      chrome.storage.local.set(patch, function () { void chrome.runtime.lastError; });
    } catch (e) { /* ignore */ }
  }

  // Shared with the popup via chrome.storage (ugPlan / ugQuality). Changing
  // the plan re-renders the last result instantly; a new quality applies to
  // the next calculation because it changes the solve itself.
  function buildUgSettingsRow() {
    const row = document.createElement('div');
    row.className = 'pcie-ug-settings';
    const planLabel = document.createElement('label');
    planLabel.appendChild(document.createTextNode('方案偏好'));
    const planSel = document.createElement('select');
    [['income', '总收益优先'], ['easy', '省操作优先（更少回访）']].forEach(item => {
      const opt = document.createElement('option');
      opt.value = item[0];
      opt.textContent = item[1];
      planSel.appendChild(opt);
    });
    planSel.value = ugSettings.ugPlan === 'easy' ? 'easy' : 'income';
    planSel.setAttribute('aria-label', '本机计算方案偏好');
    planSel.addEventListener('change', () => {
      ugSettings.ugPlan = planSel.value === 'easy' ? 'easy' : 'income';
      ugSolvePlan = ugSettings.ugPlan;
      saveUgSettings({ ugPlan: ugSettings.ugPlan });
      if (ugLastResult && ugLastBox) showUgResults(ugLastResult, ugLastBox, ugSettings.ugPlan);
    });
    planLabel.appendChild(planSel);
    row.appendChild(planLabel);

    const qualityLabel = document.createElement('label');
    qualityLabel.appendChild(document.createTextNode('计算档位'));
    const qualitySel = document.createElement('select');
    [['quick', '快速'], ['standard', '标准'], ['deep', '深度']].forEach(item => {
      const opt = document.createElement('option');
      opt.value = item[0];
      opt.textContent = item[1];
      qualitySel.appendChild(opt);
    });
    qualitySel.value = ['quick', 'standard', 'deep'].indexOf(ugSettings.ugQuality) !== -1 ? ugSettings.ugQuality : 'quick';
    qualitySel.setAttribute('aria-label', '本机计算档位');
    qualitySel.addEventListener('change', () => {
      ugSettings.ugQuality = ['quick', 'standard', 'deep'].indexOf(qualitySel.value) !== -1 ? qualitySel.value : 'quick';
      saveUgSettings({ ugQuality: ugSettings.ugQuality });
      hint.textContent = '计算档位将在下次点击「本机计算」时生效。';
    });
    qualityLabel.appendChild(qualitySel);
    row.appendChild(qualityLabel);

    const fullLabel = document.createElement('label');
    fullLabel.className = 'pcie-ug-fullsim';
    const fullCheck = document.createElement('input');
    fullCheck.type = 'checkbox';
    fullCheck.checked = ugSettings.ugFullSim === true;
    fullCheck.addEventListener('change', () => {
      ugSettings.ugFullSim = fullCheck.checked;
      saveUgSettings({ ugFullSim: ugSettings.ugFullSim });
      hint.textContent = fullCheck.checked
        ? '完整模拟将在下次计算时按攻略站口径使用全部坑位与全天趟数（不排除已出战个体）。'
        : '';
    });
    fullLabel.appendChild(fullCheck);
    fullLabel.appendChild(document.createTextNode('完整模拟（对齐攻略站）'));
    fullLabel.title = '按攻略站「我的 Box」模拟的口径计算：不排除已出战 / 工厂等个体，使用存档本身的坑位数量，显示全天完整方案。';
    row.appendChild(fullLabel);

    const hint = document.createElement('small');
    hint.className = 'pcie-ug-settings-hint';
    row.appendChild(hint);
    return row;
  }

  const UG_BOOM_NOTE = '本机计算使用 PokeCatch 0.6.401 规则数据；Poke\'Boom 的 Boss 强度与战斗表不同，胜率与推荐队仅供横向参考，请以实战为准。';
  function appendBoomWarning(panel) {
    if (!IS_BOOM) return;
    const warn = document.createElement('p');
    warn.className = 'pcie-ug-msg err';
    warn.textContent = UG_BOOM_NOTE;
    panel.appendChild(warn);
  }

  function setUgPanelMessage(text, isError) {
    const panel = ensureUgPanel();
    panel.innerHTML = '';
    const head = document.createElement('h3');
    head.textContent = ugPanelTitle;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = '关闭';
    close.addEventListener('click', hideUgPanel);
    head.appendChild(close);
    panel.appendChild(head);
    appendBoomWarning(panel);
    panel.appendChild(buildUgSettingsRow());
    const p = document.createElement('p');
    p.className = 'pcie-ug-msg' + (isError ? ' err' : '');
    p.textContent = text;
    panel.appendChild(p);
  }

  async function ugCopyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  // The 12-cave solver returns wave branches; pick the trips for the open
  // caves and fall back through node paths / plain trips for older reports.
  function extractUgPlanTrips(plan, themes) {
    if (!plan) return [];
    const branches = plan.branches;
    const order = UG_THEMES;
    if (branches && Array.isArray(branches.byWave) && branches.byWave.length) {
      const list = themes && themes.length ? themes : [];
      const key = list.map(k => order.indexOf(k)).filter(i => i >= 0).sort((a, b) => a - b).join(',');
      let all = [];
      if (key) {
        branches.byWave.forEach(wave => {
          const node = wave && wave[key];
          if (node && Array.isArray(node.trips)) all = all.concat(node.trips);
        });
      }
      if (!all.length) {
        branches.byWave.forEach(wave => {
          const nodes = wave && Object.keys(wave);
          if (nodes && nodes.length) {
            const node = wave[nodes[0]];
            if (node && Array.isArray(node.trips)) all = all.concat(node.trips);
          }
        });
      }
      if (all.length) return all;
    }
    if (branches && branches.nodes && typeof branches.nodes === 'object') {
      const nodes = branches.nodes;
      const keys = Object.keys(nodes);
      let pathTrips = [];
      let current = '';
      let guard = 0;
      while (nodes[current] && guard++ < 40) {
        const node = nodes[current];
        if (Array.isArray(node.trips)) pathTrips = pathTrips.concat(node.trips);
        const prefix = current ? current + '/' : '';
        let nextKey = null;
        for (let i = 0; i < keys.length; i++) {
          const candidate = keys[i];
          if (candidate === current || candidate.indexOf(prefix) !== 0) continue;
          const rest = candidate.slice(prefix.length);
          if (!rest || rest.indexOf('/') !== -1) continue;
          if (!nextKey || candidate < nextKey) nextKey = candidate;
        }
        if (!nextKey) break;
        current = nextKey;
      }
      if (pathTrips.length) return pathTrips;
    }
    if (Array.isArray(plan.trips) && plan.trips.length) return plan.trips;
    return [];
  }

  function ugReportTrips(report, themes, plan, remaining) {
    const chosen = plan === 'easy' ? 'easy' : 'income';
    const primary = report && report[chosen];
    const fallback = report && (chosen === 'income' ? report.easy : report.income);
    let trips = extractUgPlanTrips(primary, themes);
    if (!trips.length) trips = extractUgPlanTrips(fallback, themes);
    if (typeof remaining === 'number' && remaining > 0 && trips.length > remaining) {
      trips = trips.slice(0, remaining);
    }
    return trips;
  }

  function showUgResults(report, box, plan) {
    const chosen = plan === 'easy' ? 'easy' : 'income';
    const planLabel = chosen === 'easy' ? '省操作优先' : '总收益优先';
    ugSolvePlan = chosen;
    ugLastResult = report;
    ugLastBox = box;
    const fullTrips = ugReportTrips(report, ugSolveThemes, chosen, null);
    const trips = ugReportTrips(report, ugSolveThemes, chosen, ugSolveRemaining);
    const names = ugNameMap();
    const byId = {};
    (box.mons || []).forEach(m => { if (!byId[m.id]) byId[m.id] = m; });
    const lines = [];
    const panel = ensureUgPanel();
    panel.innerHTML = '';
    const head = document.createElement('h3');
    head.textContent = '地下通道 · 本机推荐（' + planLabel + ' · ' + trips.length + ' 趟）';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = '关闭';
    close.addEventListener('click', hideUgPanel);
    head.appendChild(close);
    panel.appendChild(head);
    appendBoomWarning(panel);
    panel.appendChild(buildUgSettingsRow());
    if (report && report.income && report.easy) {
      const toggle = document.createElement('div');
      toggle.className = 'pcie-ug-plan';
      [['income', '总收益优先'], ['easy', '省操作优先']].forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = item[1];
        if (item[0] === chosen) btn.className = 'active';
        btn.setAttribute('aria-pressed', item[0] === chosen ? 'true' : 'false');
        btn.addEventListener('click', () => showUgResults(report, box, item[0]));
        toggle.appendChild(btn);
      });
      panel.appendChild(toggle);
    }
    if (typeof ugSolveRemaining === 'number') {
      const note = document.createElement('p');
      note.className = 'pcie-ug-msg';
      let text = ugSolveRemaining > 0
        ? '今日地下通道剩余 ' + ugSolveRemaining + ' 趟'
        : '今日地下通道次数已用完，以下方案可供下一天参考';
      if (ugSolveRemaining > 0 && fullTrips.length > trips.length) {
        text += '（完整方案共 ' + fullTrips.length + ' 趟，已截取前 ' + trips.length + ' 趟）';
      }
      note.textContent = text;
      panel.appendChild(note);
    }
    if (!trips.length) {
      setUgPanelMessage('求解完成，但当前库存没有排出行程。');
      return;
    }
    trips.forEach((trip, i) => {
      const members = (trip.order || []).map(key => {
        const index = Number(String(key).split(':')[1]);
        const mon = box.mons && box.mons[index];
        if (!mon) return '';
        const name = names[mon.id] || (byId[mon.id] && byId[mon.id].name) || ('#' + mon.id);
        return name + (mon.shiny ? '★' : '');
      }).filter(Boolean);
      const title = '第 ' + (i + 1) + ' 趟 · ' + (UG_CAVE_ZH[trip.theme] || trip.theme || '地下') +
        (trip.fromFloor ? ' · F' + trip.fromFloor : '');
      const text = '推荐队 · ' + title + '\n' + members.join('、');
      lines.push(text);
      const row = document.createElement('div');
      row.className = 'pcie-ug-row';
      const info = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = title;
      info.appendChild(b);
      info.appendChild(document.createTextNode(' · ' + (members.join('、') || '无可映射成员')));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pcie-ug-copy';
      btn.textContent = '复制';
      btn.addEventListener('click', async () => {
        btn.textContent = (await ugCopyText(text)) ? '已复制' : '复制失败';
        setTimeout(() => { btn.textContent = '复制'; }, 1500);
      });
      row.appendChild(info);
      row.appendChild(btn);
      panel.appendChild(row);
    });
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'pcie-ug-all';
    all.textContent = '复制全部队伍文本';
    all.addEventListener('click', async () => {
      all.textContent = (await ugCopyText(lines.join('\n\n'))) ? '已复制全部，可在游戏「导入队伍」粘贴' : '复制失败';
      setTimeout(() => { all.textContent = '复制全部队伍文本'; }, 1800);
    });
    panel.appendChild(all);
  }

  async function runUgLocalSolve() {
    setUgPanelTitle('地下通道 · 本机计算');
    const bays = readUgOpenBays().filter(row => row.theme);
    const themes = bays.map(row => row.theme);
    if (!themes.length) {
      setUgPanelMessage('未找到已开启的探险位置，请先为洞窟位置选择洞窟。', true);
      return;
    }
    if (new Set(themes).size !== themes.length) {
      setUgPanelMessage('当前已开启的探险位置存在重复洞窟，无法计算，请检查后重试。', true);
      return;
    }
    const settings = await readUgSettings();
    const fullSim = settings.ugFullSim === true;
    let prepared;
    try {
      prepared = fullSim ? await readUgFullBox() : await readUgLocalBox();
    } catch (e) {
      setUgPanelMessage(String((e && e.message) || e), true);
      return;
    }
    const box = prepared.box;
    if (!box.mons || !box.mons.length) {
      setUgPanelMessage('没有可用于地下通道的宝可梦：已出战过地下通道、正在捕捉神兽、寄养 / 糖果工厂等个体已排除。', true);
      return;
    }
    const active = themes;
    if (fullSim) {
      // Guide-aligned full simulation: keep the Box's own Underground
      // progress (slots / extra / assignments) and require every bay to
      // have a cave, exactly like the guide's My-Box simulator.
      const slots = box.underground ? Number(box.underground.slots) || 0 : 0;
      if (!slots) {
        setUgPanelMessage('完整模拟需要存档包含地下通道进度（坑位数量），请先在游戏中开启地下通道。', true);
        return;
      }
      if (active.length !== slots) {
        setUgPanelMessage('完整模拟按攻略站口径使用全部 ' + slots + ' 个坑位：请先为每个坑位选择洞窟，再点击「本机计算」。', true);
        return;
      }
    } else {
      box.underground = Object.assign({}, box.underground || {}, {
        extra: Math.max(0, active.length - 1),
        slots: active.length
      });
    }
    const ugStatus = prepared.underground || null;
    ugSolveRemaining = !fullSim && ugStatus && typeof ugStatus.remaining === 'number' ? ugStatus.remaining : null;
    ugSolvePlan = settings.ugPlan === 'easy' ? 'easy' : 'income';
    ugLastResult = null;
    ugLastBox = null;
    const jobId = 'ug-page-' + (++ugSolveSeq);
    ugSolveJob = jobId;
    ugSolveBox = box;
    ugSolveThemes = active;
    ugBusy = true;
    syncUgButton();
    const remainText = ugSolveRemaining !== null
      ? ' 今日地下通道剩余 ' + ugSolveRemaining + ' / ' + ugStatus.maxTrips + ' 趟。'
      : '';
    setUgPanelMessage(
      '正在本机计算（' + (fullSim ? '完整模拟 · ' : '') + active.length + ' 个位置：' + active.map(t => UG_CAVE_ZH[t] || t).join('、') + '）… ' +
      '可用 ' + box.mons.length + ' 只' +
      (prepared.excluded ? '，已排除 ' + prepared.excluded + ' 只已出战地下通道 / 神兽捕捉中等不可用个体。' : '。') +
      remainText
    );
    try {
      await ensureLocalSolver();
      if (jobId !== ugSolveJob) return;
      chrome.runtime.sendMessage({
        type: 'pcie-solve',
        id: jobId,
        request: {
          box: box,
          revision: Date.now(),
          themes: active,
          quality: settings.ugQuality || 'quick',
          threads: settings.solveThreads || 'auto'
        }
      }, function (response) {
        if (jobId !== ugSolveJob || !ugBusy) return;
        var err = chrome.runtime.lastError && chrome.runtime.lastError.message;
        if (!err && response && response.ok === false) err = response.error || '求解器拒绝任务';
        if (err) {
          ugBusy = false;
          ugSolveBox = null;
          syncUgButton();
          setUgPanelMessage('无法连接本机计算进程：' + localSolverErrorText(err), true);
        }
      });
    } catch (e) {
      if (jobId === ugSolveJob) {
        ugBusy = false;
        ugSolveBox = null;
        syncUgButton();
        setUgPanelMessage('启动本机计算失败：' + localSolverErrorText(e), true);
      }
    }
  }

  function syncUgButton() {
    const btn = document.getElementById('pcie-ug-server-btn');
    if (btn) {
      btn.textContent = ugBusy ? '计算中…' : '本机计算';
      btn.classList.toggle('busy', ugBusy);
      btn.disabled = ugBusy;
    }
  }

  function ensureUgServerButton() {
    const root = document.querySelector('#ug-root');
    const head = root && root.querySelector('.map-head');
    const existing = head && head.querySelector('#pcie-ug-server-btn');
    if (!ugBtnEnabled) {
      if (existing) existing.remove();
      hideUgPanel();
      return;
    }
    if (!head || existing) {
      syncUgButton();
      return;
    }
    const btn = document.createElement('button');
    btn.id = 'pcie-ug-server-btn';
    btn.type = 'button';
    btn.className = 'btn small gold pcie-ug-solve-btn pcie-import-btn';
    btn.textContent = ugBusy ? '计算中…' : '本机计算';
    btn.title = '按当前已开启的探险位置与洞窟在本机计算推荐队伍（不会上传存档；排除已出战过地下通道与正在捕捉神兽的宝可梦）';
    btn.addEventListener('pointerdown', event => event.stopPropagation());
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!ugBusy) runUgLocalSolve();
    });
    const sum = head.querySelector('.map-sum');
    if (sum && sum.parentElement === head) head.insertBefore(btn, sum);
    else head.appendChild(btn);
  }

  function initUgButtonSetting() {
    try {
      chrome.storage.local.get({ ugServerButton: true, evtServerButton: true, ugQuality: 'quick', ugPlan: 'income', ugFullSim: false }, items => {
        ugBtnEnabled = !(items && items.ugServerButton === false);
        evtBtnEnabled = !(items && items.evtServerButton === false);
        if (items && ['quick', 'standard', 'deep'].indexOf(items.ugQuality) !== -1) ugSettings.ugQuality = items.ugQuality;
        if (items && items.ugPlan === 'easy') ugSettings.ugPlan = 'easy';
        if (items && items.ugFullSim === true) ugSettings.ugFullSim = true;
        ensureUgServerButton();
        ensureEventServerButton();
      });
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes) return;
        if (changes.ugServerButton) {
          ugBtnEnabled = changes.ugServerButton.newValue !== false;
          ensureUgServerButton();
        }
        if (changes.evtServerButton) {
          evtBtnEnabled = changes.evtServerButton.newValue !== false;
          ensureEventServerButton();
        }
        if (changes.ugQuality && ['quick', 'standard', 'deep'].indexOf(changes.ugQuality.newValue) !== -1) {
          ugSettings.ugQuality = changes.ugQuality.newValue;
          const qualitySel = document.querySelector('#pcie-ug-panel select[aria-label="本机计算档位"]');
          if (qualitySel) qualitySel.value = ugSettings.ugQuality;
        }
        if (changes.ugPlan) {
          ugSettings.ugPlan = changes.ugPlan.newValue === 'easy' ? 'easy' : 'income';
          ugSolvePlan = ugSettings.ugPlan;
          const planSel = document.querySelector('#pcie-ug-panel select[aria-label="本机计算方案偏好"]');
          if (planSel) planSel.value = ugSettings.ugPlan;
        }
        if (changes.ugFullSim) {
          ugSettings.ugFullSim = changes.ugFullSim.newValue === true;
          const fullCheck = document.querySelector('#pcie-ug-panel .pcie-ug-fullsim input');
          if (fullCheck) fullCheck.checked = ugSettings.ugFullSim;
        }
      });
    } catch (e) { /* ignore */ }
  }

  function evtBossInfo() {
    const pick = document.querySelector('#evt-pick.open');
    if (!pick) return null;
    const head = pick.querySelector('#evt-pick-head');
    if (!head) return null;
    if (!head.querySelector('#evt-moves')) return null;
    const img = head.querySelector('.evt-leg img');
    const src = img ? (img.getAttribute('src') || img.getAttribute('data-src') || img.src || '') : '';
    const match = /assets\/pokemon\/(?:shiny\/)?(\d+)\.png/.exec(src);
    if (!match) return null;
    const bossId = Number(match[1]);
    if (!Number.isFinite(bossId) || bossId <= 0) return null;
    const h2 = head.querySelector('h2');
    const title = h2 ? h2.textContent.replace(/\s+/g, ' ').trim() : '';
    let tier = 0;
    let encounter = '';
    const roman = /(?:精英|Élite|Elite)\s*(IV|III|II|V|I)\b/i.exec(title);
    if (roman) {
      tier = { I: 1, II: 2, III: 3, IV: 4, V: 5 }[roman[1].toUpperCase()] || 0;
    } else if (/✨|异色|Chromatique|Shiny|Capture/i.test(title)) {
      encounter = 'chroma';
    } else if (/超级|Méga|Mega/i.test(title)) {
      encounter = 'mega';
    }
    return { bossId: bossId, title: title, tier: tier, encounter: encounter };
  }

  function evtMatchTarget(catalog, info) {
    const mode = catalog && (catalog.modes || []).find(m => m.id === 'elite');
    if (!mode) return null;
    let candidates = (mode.targets || []).filter(item => item.target && item.target.id === info.bossId);
    if (!candidates.length) {
      candidates = (mode.targets || []).filter(item => {
        const name = String(item.label || '').split('·')[0].trim();
        return name && info.title.indexOf(name) !== -1;
      });
    }
    if (!candidates.length) return null;
    const pick = pattern => candidates.find(item => {
      const t = item.target;
      if (info.tier > 0) return t.tier === info.tier && !t.encounter;
      if (info.encounter === 'chroma') return t.encounter === 'chroma';
      if (info.encounter === 'mega') return t.encounter === 'mega';
      return pattern(t);
    });
    if (info.tier > 0) return pick(() => false);
    if (info.encounter === 'chroma') return pick(() => false);
    if (info.encounter === 'mega') return pick(() => false);
    return pick(t => t.tier === 0 && t.encounter === 'zone') ||
      pick(t => t.tier === 0 && t.encounter === 'roam') ||
      candidates[0];
  }

  function evtTeamFromOrder(order, box) {
    const names = ugNameMap();
    const members = (order || []).map(key => {
      // Local solver keys are "<revision>:<index>"; server keys were "srv-<hash>:<index>".
      if (!/^(?:srv-[a-f0-9]+|[0-9]+):\d+$/.test(String(key))) return '';
      const index = Number(String(key).split(':')[1]);
      const mon = box.mons && box.mons[index];
      if (!mon) return '';
      const name = names[mon.id] || ('#' + mon.id);
      return name + (mon.shiny ? '★' : '');
    }).filter(Boolean);
    return members;
  }

  function showEvtResults(report, box, label, targetLabel) {
    const plans = (report.plans || []).slice(0, 3);
    const panel = ensureUgPanel();
    panel.innerHTML = '';
    const head = document.createElement('h3');
    head.textContent = '神兽挑战 · 本机推荐';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = '关闭';
    close.addEventListener('click', hideUgPanel);
    head.appendChild(close);
    panel.appendChild(head);
    appendBoomWarning(panel);
    const sub = document.createElement('p');
    sub.className = 'pcie-ug-msg';
    sub.textContent = (targetLabel || label || '') + ' · 共 ' + plans.length + ' 组推荐队';
    panel.appendChild(sub);
    if (!plans.length) {
      setUgPanelMessage('求解完成，但当前库存没有可用方案。');
      return;
    }
    const lines = [];
    plans.forEach((plan, i) => {
      const rate = plan && plan.selected && typeof plan.selected.rate === 'number' && Number.isFinite(plan.selected.rate)
        ? plan.selected.rate : null;
      const rateText = rate !== null ? '（胜率 ' + (rate * 100).toFixed(1) + '%' +
        (typeof plan.avgWinTurns === 'number' && plan.avgWinTurns > 0 ? ' · 平均 ' + plan.avgWinTurns.toFixed(1) + ' 回合获胜' : '') + '）' : '';
      const members = evtTeamFromOrder(plan.order, box);
      const title = '方案 ' + (i + 1) + ' · ' + (targetLabel || label || '');
      const text = '推荐队 · ' + title + rateText + '\n' + members.join('、');
      lines.push(text);
      const row = document.createElement('div');
      row.className = 'pcie-ug-row';
      const info = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = '方案 ' + (i + 1) + (i === 0 ? '（首选）' : '');
      info.appendChild(b);
      if (rate !== null) {
        const rateSpan = document.createElement('span');
        rateSpan.className = 'pcie-ug-rate';
        rateSpan.textContent = ' 胜率 ' + (rate * 100).toFixed(1) + '%' +
          (typeof plan.avgWinTurns === 'number' && plan.avgWinTurns > 0 ? ' · ' + plan.avgWinTurns.toFixed(1) + ' 回合' : '');
        info.appendChild(rateSpan);
      }
      info.appendChild(document.createTextNode(' · ' + (members.join('、') || '含借入/客座成员，需自行补齐')));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pcie-ug-copy';
      btn.textContent = '复制';
      btn.addEventListener('click', async () => {
        btn.textContent = (await ugCopyText(text)) ? '已复制' : '复制失败';
        setTimeout(() => { btn.textContent = '复制'; }, 1500);
      });
      row.appendChild(info);
      row.appendChild(btn);
      panel.appendChild(row);
    });
    const fill = document.createElement('button');
    fill.type = 'button';
    fill.className = 'pcie-ug-all';
    fill.textContent = '导入首选队伍（安排上阵）';
    fill.addEventListener('click', () => { autoEventImport(lines[0]).catch(() => {}); });
    panel.appendChild(fill);
    return lines[0] || '';
  }

  async function autoEventImport(text) {
    if (!text) return;
    if (!eventPickerOpen()) {
      setUgPanelMessage('出战界面已关闭，请重新打开后再试。', true);
      return;
    }
    hideUgPanel();
    openDialog('event');
    ui.input.value = text;
    await renderPreview();
    if (!dialog) return;
    if (!dialog.plan || !dialog.plan.rows.some(row => row.status === 'ok')) {
      setDialogResult('推荐队成员不在当前库存或当前不可加入，无法自动上阵，请检查后手动导入。', true);
      return;
    }
    await onImportClick();
  }

  async function loadEvtCatalog(base, headers) {
    if (evtCatalogCache && Date.now() - evtCatalogAt < 300000) return evtCatalogCache;
    const res = await ugServerFetch(new URL('catalog', base).href, { headers: headers });
    if (!res.ok) throw new Error(res.status === 401 ? '服务端令牌无效，请在插件弹窗更新令牌。' : ('读取服务端目标失败：HTTP ' + res.status));
    evtCatalogCache = res.data;
    evtCatalogAt = Date.now();
    return evtCatalogCache;
  }

  function evtTargetFor(info, encounter, shinyFoe) {
    if (info.tier > 0) return { id: info.bossId, tier: info.tier };
    const out = { id: info.bossId, encounter: encounter || 'zone', tier: 0 };
    // Chapter raid validation requires an explicit shiny flag.
    if (encounter === 'chapterRaid') out.shinyFoe = shinyFoe === true;
    return out;
  }

  // Night phase for simulation runs follows the game clock (20:00-08:00);
  // eliteNight inside the solver pins the always-night bosses itself.
  function evtNightNow() {
    const hour = new Date().getHours();
    return hour >= 20 || hour < 8;
  }

  function evtLocalRequest(encounter, shinyFoe) {
    return {
      mode: 'elite',
      box: evtSolveBox,
      revision: evtSolveRevision,
      target: evtTargetFor(evtSolveInfo, encounter, shinyFoe),
      quality: (evtSolveSettings && evtSolveSettings.ugQuality) || 'quick',
      night: evtNightNow(),
      context: { simulation: true, eliteTeamCount: 5, eliteRoster: 'own' },
      threads: (evtSolveSettings && evtSolveSettings.solveThreads) || 'auto'
    };
  }

  function evtSendRequest(encounter, shinyFoe) {
    const jobId = evtSolveJob;
    chrome.runtime.sendMessage({ type: 'pcie-solve', id: jobId, request: evtLocalRequest(encounter, shinyFoe) }, function (response) {
      if (jobId !== evtSolveJob || !evtBusy) return;
      const err = chrome.runtime.lastError && chrome.runtime.lastError.message;
      if (!err && response && response.ok === false) err = response.error || '求解器拒绝任务';
      if (err) {
        evtBusy = false;
        evtSolveBox = null;
        syncEvtButton();
        setUgPanelMessage('无法连接本机计算进程：' + localSolverErrorText(err), true);
      }
    });
  }

  function onEvtLocalMessage(msg) {
    if (!msg || msg.id !== evtSolveJob || !evtBusy) return;
    if (msg.type === 'pcie-solve-progress') {
      setUgPanelMessage('本机计算中：' + ugProgressText(msg.progress) + '…');
      return;
    }
    if (msg.type !== 'pcie-solve-result') return;
    const result = msg.result || {};
    //INVALID_TARGET retry: a plain capture boss may be the zone or the
    //roaming encounter, and a boss whose species name contains 超级 (Mega)
    //may be a chapter raid rather than a mega raid. Try the alternatives
    //in order before giving up.
    if (result.reason === 'INVALID_TARGET' && evtSolveInfo && evtSolveInfo.tier === 0) {
      if (evtSolveEncounter === 'zone') {
        evtSolveEncounter = 'roam';
        setUgPanelMessage('当前目标可能是游走首领，换用游走规则重新计算…');
        evtSendRequest('roam');
        return;
      }
      const next = evtSolveEncounterQueue.shift();
      if (next) {
        evtSolveEncounter = next.encounter;
        setUgPanelMessage('当前目标可能是章节团体战首领，换用章节团体战规则重新计算…');
        evtSendRequest(next.encounter, next.shinyFoe);
        return;
      }
    }
    evtBusy = false;
    syncEvtButton();
    const box = evtSolveBox;
    const info = evtSolveInfo;
    evtSolveBox = null;
    if (result.status === 'complete' || result.status === 'partial') {
      if (box && info) {
        const bestText = showEvtResults(result, box, info.title, info.title);
        if (bestText && eventPickerOpen()) {
          setUgPanelMessage('推荐已计算，正在自动安排上阵…');
          autoEventImport(bestText).catch(() => {});
        }
      } else {
        setUgPanelMessage('求解完成，但缺少结果映射数据，请重新计算。', true);
      }
    } else {
      const reasons = {
        INVALID_TARGET: '目标不在本机数据范围内：该挑战类型或形态可能尚未收录，请更新扩展后重试。',
        INVALID_BOX: '导出的库存格式无效，请刷新游戏页后重试。',
        CANCELLED: '已取消计算。'
      };
      setUgPanelMessage('本机计算失败：' + (reasons[result.reason] || result.reason || '未知错误'), true);
    }
  }

  async function runEvtLocalSolve() {
    setUgPanelTitle('神兽挑战 · 本机计算');
    const info = evtBossInfo();
    if (!info) {
      setUgPanelMessage('无法识别当前神兽挑战目标，请重新打开队伍界面后重试。', true);
      return;
    }
    let box;
    try {
      box = await readUgBox();
    } catch (e) {
      setUgPanelMessage(String((e && e.message) || e), true);
      return;
    }
    if (!box.mons || !box.mons.length) {
      setUgPanelMessage('当前库存没有可出战的宝可梦。', true);
      return;
    }
    const jobId = 'evt-page-' + (++evtSolveSeq);
    evtSolveJob = jobId;
    const settings = await readUgSettings();
    evtSolveSettings = settings;
    evtSolveInfo = info;
    evtSolveBox = box;
    evtSolveRevision = Date.now();
    evtSolveEncounter = info.tier > 0 ? '' :
      (info.encounter === 'chroma' || info.encounter === 'mega' ? info.encounter : 'zone');
    // A species name containing 超级 (Mega) may belong to a chapter raid
    // boss rather than a mega raid; try chapterRaid (plain, then shiny
    // variant) when mega fails.
    evtSolveEncounterQueue = evtSolveEncounter === 'mega'
      ? [{ encounter: 'chapterRaid', shinyFoe: false }, { encounter: 'chapterRaid', shinyFoe: true }]
      : [];
    setUgPanelTitle('神兽挑战 · 本机计算');
    evtBusy = true;
    syncEvtButton();
    setUgPanelMessage('正在本机计算（' + info.title + '）… 可用 ' + box.mons.length + ' 只。');
    try {
      await ensureLocalSolver();
      if (jobId !== evtSolveJob) return;
      evtSendRequest(evtSolveEncounter);
    } catch (e) {
      if (jobId !== evtSolveJob) return;
      evtBusy = false;
      evtSolveBox = null;
      syncEvtButton();
      setUgPanelMessage('启动本机计算失败：' + localSolverErrorText(e), true);
    }
  }

  function syncEvtButton() {
    const btn = document.getElementById('pcie-evt-server-btn');
    if (btn) {
      btn.textContent = evtBusy ? '计算中…' : '本机计算';
      btn.classList.toggle('busy', evtBusy);
      btn.disabled = evtBusy;
    }
  }

  function ensureEventServerButton() {
    const pick = document.querySelector('#evt-pick.open');
    const head = pick && pick.querySelector('#evt-pick-head');
    const existing = head && head.querySelector('#pcie-evt-server-btn');
    const info = head ? evtBossInfo() : null;
    if (!evtBtnEnabled || !head || !info) {
      if (existing) existing.remove();
      return;
    }
    if (existing) {
      syncEvtButton();
      return;
    }
    const btn = document.createElement('button');
    btn.id = 'pcie-evt-server-btn';
    btn.type = 'button';
    btn.className = 'btn small gold pcie-ug-solve-btn pcie-import-btn';
    btn.textContent = evtBusy ? '计算中…' : '本机计算';
    btn.title = '按当前神兽挑战首领与难度，在浏览器本机计算推荐队伍（不上传存档）';
    btn.addEventListener('pointerdown', event => event.stopPropagation());
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!evtBusy) runEvtLocalSolve();
    });
    const sum = head.querySelector('.map-sum');
    const opt = sum && sum.querySelector('#evt-opt');
    if (sum && opt && opt.parentElement === sum) sum.insertBefore(btn, opt);
    else if (sum) sum.appendChild(btn);
    else head.appendChild(btn);
  }

  // ---------- Block Boss / Candy Factory local solving ----------

  // Mirrors the guide's data/win-targets.json bloc boss list.
  var CHALLENGE_BLOC_BOSSES = [143, 217, 463, 631, 317, 89, 518, 321, 71, 450, 306, 604, 473, 297, 214, 279];
  var CHALLENGE_TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison',
    'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
  var CHALLENGE_TYPE_ZH = {
    normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰',
    fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力',
    bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精'
  };
  var FLAVOR_ZH = { all: '全部口味', atk: '辣（物攻）', def: '酸（物防）', spa: '涩（特攻）', spd: '苦（特防）', spe: '甜（速度）' };
  var challengeBusy = false;
  var challengeSolveJob = '';
  var challengeSolveBox = null;
  var challengeSolveLabel = '';
  var challengeSolveSettings = null;
  var evtSolveEncounterQueue = [];

  function challengeParisDay() {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      const out = {};
      parts.forEach(part => { out[part.type] = part.value; });
      return out.year + '-' + out.month + '-' + out.day;
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function challengeModeFromHead(head) {
    const text = (head && head.textContent) || '';
    if (/宝可方块首领/.test(text)) return 'bloc';
    if (/糖果工厂/.test(text)) return 'candy';
    return '';
  }

  function syncChallengeButtons() {
    $all('.pcie-challenge-btn').forEach(btn => {
      btn.textContent = challengeBusy ? '计算中…' : '本机计算';
      btn.disabled = challengeBusy;
    });
  }

  function ensureChallengeButtonInHead(head) {
    const mode = challengeModeFromHead(head);
    const existing = head.querySelector('.pcie-challenge-btn');
    if (!mode) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small gold pcie-ug-solve-btn pcie-import-btn pcie-challenge-btn';
    btn.textContent = challengeBusy ? '计算中…' : '本机计算';
    btn.title = mode === 'bloc'
      ? '按当前宝可方块首领在本机计算推荐队（不上传存档）'
      : '按今日糖果工厂属性在本机计算推荐队（不上传存档）';
    btn.addEventListener('pointerdown', event => event.stopPropagation());
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!challengeBusy) openChallengePanel(mode);
    });
    const importBtn = head.querySelector('.pcie-import-btn:not(.pcie-challenge-btn)');
    if (importBtn && importBtn.parentElement === head) head.insertBefore(btn, importBtn);
    else head.appendChild(btn);
  }

  function ensureChallengePickButton() {
    // The Block Boss / Candy Factory / World Boss team panels reuse the
    // #evt-pick dialog (with #evt-pick-head), not #screen-team.
    const pick = document.querySelector('#evt-pick.open');
    const head = pick && pick.querySelector('#evt-pick-head');
    const existing = head && head.querySelector('.pcie-challenge-btn');
    const h2 = head ? head.querySelector('h2') : null;
    const text = h2 ? (h2.textContent || '') : '';
    let mode = '';
    if (/宝可方块首领/.test(text)) mode = 'bloc';
    else if (/糖果工厂/.test(text)) mode = 'candy';
    else if (/世界首领/.test(text)) mode = 'world';
    if (!head || !mode) {
      if (existing && head) existing.remove();
      return;
    }
    if (existing) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'pcie-challenge-btn';
    btn.className = 'btn small gold pcie-ug-solve-btn pcie-import-btn pcie-challenge-btn';
    btn.textContent = challengeBusy ? '计算中…' : '本机计算';
    btn.title = mode === 'bloc'
      ? '按当前宝可方块首领在本机计算推荐队（不上传存档）'
      : mode === 'candy'
        ? '按今日糖果工厂属性在本机计算推荐队（不上传存档）'
        : '按当前世界首领在本机计算护盾 / 捕获推荐队（不上传存档）';
    btn.addEventListener('pointerdown', event => event.stopPropagation());
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!challengeBusy) openChallengePanel(mode);
    });
    const sum = head.querySelector('.map-sum');
    const opt = sum && sum.querySelector('#evt-opt');
    if (opt && opt.parentElement === sum) sum.insertBefore(btn, opt);
    else if (sum) sum.appendChild(btn);
    else head.appendChild(btn);
  }

  // The .evt-leg icon in #evt-pick-head reveals the boss flavor (taste-*)
  // for Block Boss or the type for the Candy Factory team panel.
  function challengeLegDetect() {
    const head = document.querySelector('#evt-pick.open #evt-pick-head');
    const img = head && head.querySelector('.evt-leg img');
    const src = img ? (img.getAttribute('src') || img.getAttribute('data-src') || '') : '';
    const taste = /taste-(spicy|sour|dry|bitter|sweet)/.exec(src);
    if (taste) {
      return { flavor: { spicy: 'atk', sour: 'def', dry: 'spa', bitter: 'spd', sweet: 'spe' }[taste[1]] };
    }
    const type = /types?\/([a-z]+)\.png/.exec(src) || /type-([a-z]+)/.exec(src);
    if (type && CHALLENGE_TYPES.indexOf(type[1]) !== -1) return { type: type[1] };
    return {};
  }

  function blocBossDetect() {
    const names = ugNameMap();
    // 1) a title suffix like 队伍·宝可方块首领·卡比兽
    const heads = $all('#screen-team .team-panel .map-head');
    for (const head of heads) {
      const h2 = head.querySelector('h2');
      const text = (h2 ? h2.textContent : '').replace(/\s+/g, ' ').trim();
      const m = /宝可方块首领\s*[·•]\s*(.+)$/.exec(text);
      if (m) {
        const name = m[1].trim();
        const hit = CHALLENGE_BLOC_BOSSES.find(id => names[id] === name);
        if (hit) return hit;
      }
    }
    // 2) a single visible boss portrait inside bloc / boss scoped elements
    const ids = new Set();
    const scopes = $all('[id*="bloc" i], [class*="bloc" i], [id*="boss" i], [class*="boss" i]').filter(visibleEl);
    scopes.forEach(scope => {
      $all('img[src*="assets/pokemon/"]', scope).forEach(img => {
        const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
        const m = /assets\/pokemon\/(?:shiny\/)?(\d+)\.png/.exec(src);
        if (m && CHALLENGE_BLOC_BOSSES.indexOf(Number(m[1])) !== -1) ids.add(Number(m[1]));
      });
    });
    if (ids.size === 1) return Array.from(ids)[0];
    // 3) the boss portrait on the bloc screen behind the team dialog
    const outside = $all('img[src*="assets/pokemon/"]').filter(img => visibleEl(img) &&
      !img.closest('#evt-pick') && !img.closest('#screen-team'));
    const behind = new Set();
    outside.forEach(img => {
      const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
      const m = /assets\/pokemon\/(?:shiny\/)?(\d+)\.png/.exec(src);
      if (m && CHALLENGE_BLOC_BOSSES.indexOf(Number(m[1])) !== -1) behind.add(Number(m[1]));
    });
    if (behind.size === 1) return Array.from(behind)[0];
    return null;
  }

  function candyTypeDetect() {
    const typeRe = /\bt-(normal|fire|water|grass|electric|ice|fighting|poison|ground|flying|psychic|bug|rock|ghost|dragon|dark|steel|fairy)\b/;
    const zhToType = {};
    CHALLENGE_TYPES.forEach(type => { zhToType[CHALLENGE_TYPE_ZH[type]] = type; });
    const pick = document.querySelector('#evt-pick.open');
    const scopes = $all('[id*="candy" i], [class*="candy" i]').filter(visibleEl);
    if (pick) scopes.unshift(pick);
    for (const scope of scopes) {
      // The game renders the day type as a colored pill carrying data-type
      // (e.g. <span class="type sm" data-type="fighting">格斗</span>).
      const pill = scope.querySelector('.type[data-type], span[data-type]');
      const dt = pill && pill.getAttribute('data-type');
      if (dt && CHALLENGE_TYPES.indexOf(dt) !== -1) return dt;
      const cm = typeRe.exec(scope.className || '');
      if (cm) return cm[1];
      const inner = scope.querySelector('[class*="t-"]');
      if (inner) {
        const im = typeRe.exec(inner.className || '');
        if (im) return im[1];
      }
      const img = scope.querySelector('img[src*="type"]');
      if (img) {
        const tm = /types?\/([a-z]+)\.png/.exec(img.getAttribute('src') || '');
        if (tm && CHALLENGE_TYPES.indexOf(tm[1]) !== -1) return tm[1];
      }
      const text = scope.textContent || '';
      const zh = CHALLENGE_TYPES.find(type => text.indexOf(CHALLENGE_TYPE_ZH[type] + '属性') !== -1);
      if (zh) return zh;
      // "今日属性 格斗" wording: the type name follows the 属性 marker.
      const am = /属性[\s:：]*([^\s，。、]+)/.exec(text);
      if (am && zhToType[am[1]]) return zhToType[am[1]];
    }
    return null;
  }

  function openChallengePanel(mode) {
    setUgPanelTitle(mode === 'bloc' ? '宝可方块首领 · 本机计算' : mode === 'candy' ? '糖果工厂 · 本机计算' : '世界首领 · 本机计算');
    const panel = ensureUgPanel();
    panel.innerHTML = '';
    const head = document.createElement('h3');
    head.textContent = (mode === 'bloc' ? '宝可方块首领 · 本机计算' : '糖果工厂 · 本机计算');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = '关闭';
    close.addEventListener('click', hideUgPanel);
    head.appendChild(close);
    panel.appendChild(head);

    const leg = challengeLegDetect();
    const detected = mode === 'bloc' ? blocBossDetect() : (leg.type || candyTypeDetect());
    const row = document.createElement('div');
    row.className = 'pcie-ug-settings';
    const label = document.createElement('label');
    const labelText = mode === 'bloc' ? '首领' : mode === 'candy' ? '今日属性' : '目标';
    label.appendChild(document.createTextNode(labelText));
    const sel = document.createElement('select');
    if (mode === 'bloc') {
      const names = ugNameMap();
      CHALLENGE_BLOC_BOSSES.forEach(id => {
        const opt = document.createElement('option');
        opt.value = String(id);
        opt.textContent = names[id] || ('#' + id);
        sel.appendChild(opt);
      });
      if (detected) sel.value = String(detected);
    } else if (mode === 'candy') {
      CHALLENGE_TYPES.forEach(type => {
        const opt = document.createElement('option');
        opt.value = type;
        opt.textContent = CHALLENGE_TYPE_ZH[type] || type;
        sel.appendChild(opt);
      });
      if (detected) sel.value = detected;
    } else {
      [['shield', '护盾队'], ['capture', '捕获队']].forEach(item => {
        const opt = document.createElement('option');
        opt.value = item[0];
        opt.textContent = item[1];
        sel.appendChild(opt);
      });
      sel.value = 'shield';
    }
    sel.setAttribute('aria-label', labelText);
    label.appendChild(sel);
    row.appendChild(label);
    let flavorSel = null;
    if (mode === 'bloc') {
      const flabel = document.createElement('label');
      flabel.appendChild(document.createTextNode('口味'));
      flavorSel = document.createElement('select');
      Object.keys(FLAVOR_ZH).forEach(key => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = FLAVOR_ZH[key];
        flavorSel.appendChild(opt);
      });
      if (leg.flavor) flavorSel.value = leg.flavor;
      flavorSel.setAttribute('aria-label', '方块口味');
      flabel.appendChild(flavorSel);
      row.appendChild(flabel);
    }
    const hint = document.createElement('small');
    hint.className = 'pcie-ug-settings-hint';
    if (mode === 'bloc') {
      hint.textContent = (detected ? '已识别当前首领' : '未能识别首领，请手动选择') +
        (leg.flavor ? '；口味已按首领口味（' + FLAVOR_ZH[leg.flavor] + '）预选。' : '；口味默认全部，可手动选择。');
    } else if (mode === 'candy') {
      hint.textContent = detected
        ? '已识别今日工厂属性，可直接开始计算。'
        : '未能自动识别今日属性，请按游戏内显示选择后开始计算。';
    } else {
      hint.textContent = '护盾队按全天收益分配三支护盾队伍；捕获队按所选档位搜索捕获阵容。';
    }
    row.appendChild(hint);
    panel.appendChild(row);

    const start = document.createElement('button');
    start.type = 'button';
    start.className = 'pcie-ug-all';
    start.textContent = '开始计算';
    start.addEventListener('click', () => {
      if (challengeBusy) return;
      const names = ugNameMap();
      let targetLabel = '';
      let target = null;
      if (mode === 'bloc') {
        targetLabel = (names[Number(sel.value)] || '#' + sel.value) + ' · ' + FLAVOR_ZH[flavorSel.value];
        target = { id: Number(sel.value), flavor: flavorSel.value };
      } else if (mode === 'candy') {
        targetLabel = '糖果工厂 · ' + (CHALLENGE_TYPE_ZH[sel.value] || sel.value);
        target = { date: challengeParisDay(), fromFloor: 1, type: sel.value };
      } else {
        targetLabel = '世界首领 · ' + (sel.value === 'capture' ? '捕获队' : '护盾队');
        target = sel.value === 'capture' ? { phase: 'capture' } : { phase: 'shield', boost: 1 };
      }
      runChallengeSolve(mode, target, targetLabel);
    });
    panel.appendChild(start);
  }

  async function runChallengeSolve(mode, target, label) {
    if (challengeBusy) return;
    let box;
    try {
      box = await readUgBox();
    } catch (e) {
      setUgPanelMessage(String((e && e.message) || e), true);
      return;
    }
    if (!box.mons || !box.mons.length) {
      setUgPanelMessage('当前库存没有可出战的宝可梦。', true);
      return;
    }
    const settings = await readUgSettings();
    challengeSolveSettings = settings;
    challengeSolveBox = box;
    challengeSolveLabel = label;
    const jobId = 'challenge-' + (++evtSolveSeq);
    challengeSolveJob = jobId;
    challengeBusy = true;
    syncChallengeButtons();
    setUgPanelMessage('正在本机计算（' + label + '）… 可用 ' + box.mons.length + ' 只。');
    try {
      await ensureLocalSolver();
      if (jobId !== challengeSolveJob) return;
      chrome.runtime.sendMessage({
        type: 'pcie-solve',
        id: jobId,
        request: {
          mode: mode,
          box: box,
          revision: Date.now(),
          target: target,
          quality: settings.ugQuality || 'quick',
          night: false,
          context: mode === 'candy'
            ? { simulation: true, borrowed: [], todayType: target.type, playedToday: false }
            : { simulation: true },
          threads: settings.solveThreads || 'auto'
        }
      }, function (response) {
        if (jobId !== challengeSolveJob || !challengeBusy) return;
        const err = chrome.runtime.lastError && chrome.runtime.lastError.message;
        if (!err && response && response.ok === false) err = response.error || '求解器拒绝任务';
        if (err) {
          challengeBusy = false;
          syncChallengeButtons();
          setUgPanelMessage('无法连接本机计算进程：' + localSolverErrorText(err), true);
        }
      });
    } catch (e) {
      if (jobId !== challengeSolveJob) return;
      challengeBusy = false;
      syncChallengeButtons();
      setUgPanelMessage('启动本机计算失败：' + localSolverErrorText(e), true);
    }
  }

  function challengePlans(report) {
    if (!report) return [];
    if (Array.isArray(report.plans) && report.plans.length) return report.plans.slice(0, 3);
    if (report.recommendation || report.finalists) {
      const list = [];
      if (report.recommendation) list.push(report.recommendation);
      (report.finalists || []).forEach(plan => list.push(plan));
      return list.slice(0, 3);
    }
    if (Array.isArray(report.teams) && report.teams.length) return report.teams.slice(0, 5);
    if (report.order) return [{ order: report.order }];
    return [];
  }

  function showChallengeResults(report) {
    const plans = challengePlans(report);
    if (!plans.length) {
      setUgPanelMessage('求解完成，但当前库存没有可用方案。');
      return;
    }
    const panel = ensureUgPanel();
    panel.innerHTML = '';
    const head = document.createElement('h3');
    head.textContent = (challengeSolveLabel || '挑战') + ' · 本机推荐（' + plans.length + ' 队）';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = '关闭';
    close.addEventListener('click', hideUgPanel);
    head.appendChild(close);
    panel.appendChild(head);
    appendBoomWarning(panel);
    const lines = [];
    plans.forEach((plan, i) => {
      const rate = plan && plan.selected && typeof plan.selected.rate === 'number' && Number.isFinite(plan.selected.rate)
        ? plan.selected.rate : null;
      const rateText = rate !== null ? '（胜率 ' + (rate * 100).toFixed(1) + '%）' : '';
      const members = evtTeamFromOrder(plan.order, challengeSolveBox);
      const title = '方案 ' + (i + 1) + (i === 0 ? '（首选）' : '');
      const text = '推荐队 · ' + challengeSolveLabel + rateText + '\n' + members.join('、');
      lines.push(text);
      const row = document.createElement('div');
      row.className = 'pcie-ug-row';
      const info = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = title;
      info.appendChild(b);
      if (rate !== null) {
        const rateSpan = document.createElement('span');
        rateSpan.className = 'pcie-ug-rate';
        rateSpan.textContent = ' 胜率 ' + (rate * 100).toFixed(1) + '%';
        info.appendChild(rateSpan);
      }
      info.appendChild(document.createTextNode(' · ' + (members.join('、') || '无可映射成员')));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pcie-ug-copy';
      btn.textContent = '复制';
      btn.addEventListener('click', async () => {
        btn.textContent = (await ugCopyText(text)) ? '已复制' : '复制失败';
        setTimeout(() => { btn.textContent = '复制'; }, 1500);
      });
      row.appendChild(info);
      row.appendChild(btn);
      panel.appendChild(row);
    });
    const fill = document.createElement('button');
    fill.type = 'button';
    fill.className = 'pcie-ug-all';
    fill.textContent = '导入首选队伍';
    fill.addEventListener('click', () => { autoChallengeImport(lines[0]).catch(() => {}); });
    panel.appendChild(fill);
  }

  async function autoChallengeImport(text) {
    if (!text) return;
    if (!teamScreenActive() && !eventPickerOpen()) {
      setUgPanelMessage('队伍界面已关闭，请重新打开后再试。', true);
      return;
    }
    hideUgPanel();
    openDialog('team');
    ui.input.value = text;
    await renderPreview();
    if (!dialog) return;
    if (!dialog.plan || !dialog.plan.rows.some(row => row.status === 'ok')) {
      setDialogResult('推荐队成员不在当前库存或当前不可加入，无法自动导入，请检查后手动导入。', true);
      return;
    }
    await onImportClick();
  }

  function onChallengeLocalMessage(msg) {
    if (!msg || msg.id !== challengeSolveJob || !challengeBusy) return;
    if (msg.type === 'pcie-solve-progress') {
      setUgPanelMessage('本机计算中：' + ugProgressText(msg.progress) + '…');
      return;
    }
    if (msg.type !== 'pcie-solve-result') return;
    challengeBusy = false;
    syncChallengeButtons();
    const result = msg.result || {};
    if (result.status === 'complete' || result.status === 'partial') {
      showChallengeResults(result);
    } else {
      const reasons = {
        INVALID_TARGET: '目标无效，请确认首领 / 属性选择。',
        INVALID_BUDGET: '计算档位参数无效，请更新扩展后重试。',
        INVALID_CONTEXT: '请求上下文无效，请更新扩展后重试。',
        INVALID_BOX: '导出的库存格式无效，请刷新游戏页后重试。',
        CANCELLED: '已取消计算。'
      };
      setUgPanelMessage('本机计算失败：' +
        (reasons[result.reason] || result.reason || '未知错误'), true);
    }
  }

  function readSaveCached() {
    if (IS_BOOM) return pbSaveCache ? { save: pbSaveCache } : null;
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

  function dexInfo() {
    if (dexInfoCache) return dexInfoCache;
    const dex = globalThis.PokeCatchTeamDex || {};
    dexInfoCache = {
      names: dex.names || {},
      roots: dex.roots || {},
      mega: new Set(Array.isArray(dex.mega) ? dex.mega : []),
      legend: new Set(Array.isArray(dex.legend) ? dex.legend : [])
    };
    return dexInfoCache;
  }

  function familyRootOf(id) {
    const num = Number(id);
    if (IS_BOOM && pbRootOverride.has(num)) return pbRootOverride.get(num);
    return dexInfo().roots[num] || num;
  }

  // Porygon2 (233) / Porygon-Z (474) share Porygon (137)'s family root via
  // the game's FAMILY_LINKS; only the base Porygon card offers the quick +1.
  const PLUS_EXCLUDED_IDS = new Set([233, 474]);

  function plusEligible(mon) {
    if (!mon || mon.lent || mon.shiny) return false;
    const id = Number(mon.id);
    if (!isFinite(id) || id <= 0) return false;
    const info = dexInfo();
    if (info.mega.has(id) || info.legend.has(id) || PLUS_EXCLUDED_IDS.has(id)) return false;
    return familyRootOf(id) !== 132;
  }

  function isKeepOn(save, mon) {
    return !!(save && save.keepDup && save.keepDup[familyRootOf(mon.id)]);
  }

  function monDisplayName(id) {
    const names = dexInfo().names;
    const num = Number(id);
    let fallback = '';
    for (const key of Object.keys(names)) {
      const value = names[key];
      const hit = value === num || (Array.isArray(value) && value.indexOf(num) >= 0);
      if (!hit) continue;
      if (/[\u3400-\u9fff]/.test(key)) return key;
      if (!fallback) fallback = key;
    }
    return fallback || String(id);
  }

  function makePlusButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pcie-plus1-btn';
    btn.textContent = '+1';
    btn.dataset.pciePlus1 = '1';
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'dblclick',
      'touchstart', 'touchmove', 'touchend', 'contextmenu', 'dragstart'].forEach(type => {
      btn.addEventListener(type, event => event.stopPropagation());
    });
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const host = btn.parentElement;
      const uid = host && host.dataset ? host.dataset.uid : '';
      if (uid) togglePlusOne(uid);
    });
    return btn;
  }

  function removePlusButtons(keepSet) {
    $all('.pcie-plus1-btn').forEach(btn => {
      if (!keepSet || !keepSet.has(btn.parentElement)) btn.remove();
    });
  }

  function findTeamMonElement(screen, uid) {
    const list = $all('#team-slots .slot.filled[data-uid], #pc-grid .pc-cell[data-uid]', screen);
    for (let i = 0; i < list.length; i++) {
      if (list[i].dataset.uid === uid) return list[i];
    }
    return null;
  }

  function pendingPlusFamilies(save) {
    const teamSet = new Set(Array.isArray(save.team) ? save.team : []);
    const byRoot = new Map();
    save.mons.forEach(mon => {
      if (!plusEligible(mon)) return;
      const root = familyRootOf(mon.id);
      if (save.keepDup && save.keepDup[root]) return;
      const inTeam = teamSet.has(mon.uid);
      const entry = byRoot.get(root);
      if (!entry) byRoot.set(root, { root: root, mon: mon, inTeam: inTeam });
      else if (inTeam && !entry.inTeam) { entry.mon = mon; entry.inTeam = true; }
    });
    return Array.from(byRoot.values());
  }

  function makePlusAllButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small pcie-plus-all-btn';
    btn.textContent = '全部 +1';
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'dblclick',
      'touchstart', 'touchmove', 'touchend', 'contextmenu'].forEach(type => {
      btn.addEventListener(type, event => event.stopPropagation());
    });
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      enableAllPlusOne();
    });
    return btn;
  }

  function syncPlusAllButton(screen, save) {
    const head = screen.querySelector('.team-panel .map-head');
    if (!head) return;
    let btn = head.querySelector('.pcie-plus-all-btn');
    if (!btn) {
      btn = makePlusAllButton();
      const sum = head.querySelector('#team-sum');
      const imp = head.querySelector('.pcie-import-btn');
      if (imp && imp.parentElement === head) head.insertBefore(btn, imp);
      else if (sum && sum.parentElement === head) head.insertBefore(btn, sum);
      else head.appendChild(btn);
    }
    if (plusOneBusy) {
      btn.disabled = true;
      return;
    }
    if (btn.textContent !== '全部 +1') btn.textContent = '全部 +1';
    const count = pendingPlusFamilies(save).length;
    const key = String(count);
    if (btn.dataset.pending !== key) {
      btn.dataset.pending = key;
      btn.disabled = count === 0;
      btn.classList.toggle('done', count === 0);
      const tip = count === 0
        ? '所有符合条件的家族都已开启 +1 基础形态'
        : '一键为所有符合条件的普通形态宝可梦开启家族的「+1 基础形态」（还有 ' + count + ' 个家族未开启）';
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    }
  }

  function syncPlusButtons() {
    const screen = document.getElementById('screen-team');
    const active = !!(screen && screen.classList && screen.classList.contains('active'));
    const cached = active ? readSaveCached() : null;
    const save = cached && cached.save;
    if (!plusOne || !save) {
      removePlusButtons(null);
    } else {
      const byUid = new Map();
      save.mons.forEach(mon => { if (mon && mon.uid) byUid.set(mon.uid, mon); });
      const targets = [];
      $all('#pc-grid .pc-cell[data-uid]', screen).forEach(el => targets.push(el));
      $all('#team-slots .slot.filled[data-uid]', screen).forEach(el => targets.push(el));
      const wanted = new Set(targets);
      removePlusButtons(wanted);
      targets.forEach(el => {
        const mon = byUid.get(el.dataset.uid);
        let btn = el.querySelector('.pcie-plus1-btn');
        if (!plusEligible(mon)) { if (btn) btn.remove(); return; }
        if (!btn) btn = makePlusButton();
        if (btn.parentElement !== el) el.appendChild(btn);
        const on = isKeepOn(save, mon);
        const key = on ? '1' : '0';
        if (btn.dataset.on !== key) {
          btn.dataset.on = key;
          btn.classList.toggle('on', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          const tip = on ? '已开启该家族的「+1 基础形态」，点击关闭' : '点击开启该家族的「+1 基础形态」';
          btn.title = tip;
          btn.setAttribute('aria-label', tip);
        }
      });
    }
    if (!plusAll || !active || !save) {
      const staleAll = document.querySelector('.pcie-plus-all-btn');
      if (staleAll) staleAll.remove();
    } else {
      syncPlusAllButton(screen, save);
    }
  }

  function makeCloseLoopsButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small pcie-close-loops-btn';
    btn.textContent = '关闭全部循环';
    btn.title = '一键关闭所有地区已开启的章节循环';
    btn.setAttribute('aria-label', '一键关闭所有循环');
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'dblclick',
      'touchstart', 'touchmove', 'touchend', 'contextmenu'].forEach(type => {
      btn.addEventListener(type, event => event.stopPropagation());
    });
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      closeAllLoopsFromPage();
    });
    return btn;
  }

  function syncCloseLoopsButton() {
    const head = document.querySelector('#screen-map.active .map-head');
    if (!closeLoops || !head) {
      $all('.pcie-close-loops-btn').forEach(btn => btn.remove());
      return;
    }
    let btn = head.querySelector('.pcie-close-loops-btn');
    if (!btn) {
      btn = makeCloseLoopsButton();
      const sum = head.querySelector('.map-sum');
      if (sum && sum.parentElement === head) head.insertBefore(btn, sum);
      else head.appendChild(btn);
    }
    btn.disabled = loopsBusy;
    btn.classList.toggle('busy', loopsBusy);
    const label = loopsBusy ? '关闭中…' : '关闭全部循环';
    if (btn.textContent !== label) btn.textContent = label;
  }

  async function closeAllLoopsFromPage() {
    if (loopsBusy) return;
    const api = globalThis.PokeCatchLoops;
    if (!api || typeof api.closeAllLoops !== 'function') {
      showToast('关闭循环脚本尚未加载，请刷新游戏页后重试');
      return;
    }
    if (document.querySelector('#modal-root.open')) {
      showToast('请先关闭当前弹窗，再关闭全部循环');
      return;
    }
    loopsBusy = true;
    syncCloseLoopsButton();
    let res = null;
    try {
      res = await api.closeAllLoops();
    } catch (e) {
      res = { ok: false, reason: errText(e) };
    }
    loopsBusy = false;
    syncCloseLoopsButton();
    if (!res || !res.ok) {
      showToast('关闭全部循环失败：' + ((res && res.reason) || '请重试'));
    } else if (!res.closed) {
      showToast('当前没有开启的循环');
    } else {
      showToast('已关闭全部循环（共 ' + res.closed + ' 个）');
    }
  }

  async function openMonDetailForPlus(opener) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try { opener.click(); } catch (e) { /* ignore */ }
      const opened = await waitFor(
        () => !!document.querySelector('#modal-root.open .mon-card .keep-row'),
        attempt === 0 ? 1400 : 2400, 40
      );
      if (opened) return true;
      if (document.querySelector('#modal-root.open')) {
        await closeMonDetailModal();
      }
    }
    return false;
  }

  async function applyKeepForOpener(opener, mon, root, want) {
    if (IS_BOOM) await refreshPbSave(true);
    if (document.querySelector('#modal-root.open')) await closeMonDetailModal();
    const opened = await openMonDetailForPlus(opener);
    if (!opened) throw new Error('未找到「+1 基础形态」开关');
    const row = document.querySelector('#modal-root.open .mon-card .keep-row');
    if (!row) throw new Error('未找到「+1 基础形态」开关');
    if (IS_BOOM) {
      const beforeSave = readSaveCached();
      const beforeKeep = (beforeSave && beforeSave.save && beforeSave.save.keepDup) || {};
      const prevKeys = new Set(Object.keys(beforeKeep));
      const rowChecked = () => {
        const cur = document.querySelector('#modal-root.open .mon-card .keep-row');
        if (!cur) return null;
        const aria = cur.getAttribute('aria-checked');
        if (aria === 'true') return true;
        if (aria === 'false') return false;
        return cur.classList.contains('on');
      };
      const curOn = !!beforeKeep[root] || rowChecked() === true;
      if (curOn !== want) {
        try { row.click(); } catch (e) { /* ignore */ }
      }
      const deadline = Date.now() + 3000;
      let ok = false;
      let domOk = 0;
      let lastKeep = beforeKeep;
      while (Date.now() < deadline) {
        const latest = await refreshPbSave(true);
        const keep = (latest && latest.keepDup) || {};
        if (!!keep[root] === want) { ok = true; lastKeep = keep; break; }
        const domOn = rowChecked();
        if (domOn === want) {
          domOk++;
          if (domOk >= 3) { ok = true; lastKeep = keep; break; }
        } else {
          domOk = 0;
        }
        await sleep(45);
      }
      if (!ok) throw new Error('存档未更新，请重试');
      let actual = root;
      if (want && !lastKeep[root]) {
        const added = Object.keys(lastKeep).filter(k => !prevKeys.has(k));
        if (added.length === 1) actual = Number(added[0]);
      } else if (!want && lastKeep[root]) {
        const removed = Array.from(prevKeys).filter(k => !lastKeep[k]);
        if (removed.length === 1) actual = Number(removed[0]);
      }
      if (actual !== root && isFinite(actual) && actual > 0) {
        pbRootOverride.set(Number(mon.id), actual);
      }
      return;
    }
    const cur = readSaveCached();
    const curOn = !!(cur && cur.save && cur.save.keepDup && cur.save.keepDup[root]);
    if (curOn !== want) row.click();
    const ok = await waitFor(() => {
      const latest = readSaveCached();
      const s = latest && latest.save;
      return !!s && (!!(s.keepDup && s.keepDup[root]) === want);
    }, 2000, 35);
    if (!ok) throw new Error('存档未更新，请重试');
  }

  async function closeMonDetailModal() {
    for (let attempt = 0; attempt < 5; attempt++) {
      const openModal = document.querySelector('#modal-root.open');
      if (!openModal) return;
      const closeBtn = openModal.querySelector('.mon-card .dc-x') || openModal.querySelector('.dc-x');
      if (!closeBtn) { await sleep(120); continue; }
      try { closeBtn.click(); } catch (e) { /* ignore */ }
      const closed = await waitFor(() => !document.querySelector('#modal-root.open'), 320, 35);
      if (closed) return;
      await sleep(90);
    }
    const openModal = document.querySelector('#modal-root.open');
    const closeBtn = openModal ? openModal.querySelector('.dc-x') : null;
    if (closeBtn) {
      try { closeBtn.click(); } catch (e) { /* ignore */ }
    }
    await waitFor(() => !document.querySelector('#modal-root.open'), 400, 35);
  }

  async function findMonOpenerForPlus(mon) {
    const screen = document.getElementById('screen-team');
    if (!screen) return null;
    const uid = String(mon.uid);
    const direct = findTeamMonElement(screen, uid);
    if (direct) return direct;
    const queries = [String(mon.id)];
    const num = core.lookupNum ? core.lookupNum(mon.id) : null;
    if (num != null && String(num) !== queries[0]) queries.push(String(num));
    for (let i = 0; i < queries.length; i++) {
      setTeamSearch(queries[i]);
      await waitFor(() => !!findCellIn('#pc-grid', uid), 650, 45);
      const cell = findCellIn('#pc-grid', uid);
      if (cell) return cell;
      if (!teamScreenActive()) return null;
    }
    setTeamSearch(queries[0]);
    await sleep(220);
    const scroller = document.scrollingElement || document.documentElement;
    const found = await scanForCell('#pc-grid', uid, scroller, 1500);
    return found ? findCellIn('#pc-grid', uid) : null;
  }

  async function togglePlusOne(uid) {
    if (plusOneBusy || !plusOne) return;
    if (document.querySelector('#modal-root.open')) {
      showToast('请先关闭当前弹窗，再使用快捷 +1');
      return;
    }
    if (IS_BOOM) await refreshPbSave(true);
    const cached = readSaveCached();
    const save = cached && cached.save;
    if (!save) return;
    const mon = save.mons.find(item => item && item.uid === uid);
    if (!plusEligible(mon)) return;
    const screen = document.getElementById('screen-team');
    const opener = screen ? findTeamMonElement(screen, uid) : null;
    if (!opener) return;
    const root = familyRootOf(mon.id);
    const want = !isKeepOn(save, mon);
    const name = monDisplayName(mon.id);
    plusOneBusy = true;
    const modalRoot = document.getElementById('modal-root');
    const btn = opener.querySelector('.pcie-plus1-btn');
    if (btn) btn.classList.add('busy');
    let applied = false;
    let failure = '';
    try {
      if (modalRoot) modalRoot.classList.add('pcie-quick1-hide');
      await applyKeepForOpener(opener, mon, root, want);
      applied = true;
    } catch (e) {
      failure = errText(e);
    } finally {
      await closeMonDetailModal();
      if (modalRoot) modalRoot.classList.remove('pcie-quick1-hide');
      $all('.pcie-plus1-btn.busy').forEach(item => item.classList.remove('busy'));
      plusOneBusy = false;
      syncPlusButtons();
    }
    if (applied) showToast((want ? '已开启「' : '已关闭「') + name + '」家族的 +1 基础形态');
    else if (failure) showToast('快捷 +1 失败：' + failure);
  }

  async function enableAllPlusOne() {
    if (plusOneBusy || !plusAll) return;
    if (document.querySelector('#modal-root.open')) {
      showToast('请先关闭当前弹窗，再使用一键 +1');
      return;
    }
    if (!teamScreenActive()) return;
    if (IS_BOOM) await refreshPbSave(true);
    const cached = readSaveCached();
    const save = cached && cached.save;
    if (!save) return;
    const groups = pendingPlusFamilies(save);
    if (!groups.length) {
      showToast('所有符合条件的家族都已开启 +1 基础形态');
      syncPlusButtons();
      return;
    }
    plusOneBusy = true;
    const modalRoot = document.getElementById('modal-root');
    const allBtn = document.querySelector('.pcie-plus-all-btn');
    const searchInput = document.querySelector('#pc-search');
    const prevSearch = searchInput ? searchInput.value : '';
    const total = groups.length;
    let done = 0;
    let aborted = false;
    const failedNames = [];
    try {
      if (modalRoot) modalRoot.classList.add('pcie-quick1-hide');
      if (allBtn) {
        allBtn.disabled = true;
        allBtn.classList.add('busy');
        allBtn.textContent = '全部 +1 0/' + total;
      }
      for (let i = 0; i < groups.length; i++) {
        if (!teamScreenActive() || !plusAll) { aborted = true; break; }
        const group = groups[i];
        if (allBtn) allBtn.textContent = '全部 +1 ' + done + '/' + total;
        let ok = false;
        try {
          const opener = await findMonOpenerForPlus(group.mon);
          if (!opener) throw new Error('未找到卡片');
          await applyKeepForOpener(opener, group.mon, group.root, true);
          ok = true;
        } catch (e) {
          ok = false;
        }
        await closeMonDetailModal();
        if (ok) done++;
        else failedNames.push(monDisplayName(group.mon.id));
        await sleep(45);
      }
    } finally {
      await closeMonDetailModal();
      if (document.querySelector('#pc-search')) {
        try { setTeamSearch(prevSearch); } catch (e) { /* ignore */ }
      }
      if (modalRoot) modalRoot.classList.remove('pcie-quick1-hide');
      $all('.pcie-plus1-btn.busy').forEach(item => item.classList.remove('busy'));
      if (allBtn) allBtn.classList.remove('busy');
      plusOneBusy = false;
      syncPlusButtons();
    }
    if (aborted) showToast('已停止：一键 +1 完成 ' + done + ' / ' + total + ' 个家族');
    else if (failedNames.length) {
      showToast('已开启 ' + done + ' 个家族，' + failedNames.length + ' 个未完成（' +
        failedNames.slice(0, 3).join('、') + (failedNames.length > 3 ? ' 等' : '') + '，可清除筛选后重试）');
    } else {
      showToast('已为 ' + done + ' 个家族开启 +1 基础形态');
    }
  }

  function syncUi() {
    ensureTeamButton();
    ensureEventButton();
    ensureUgServerButton();
    ensureEventServerButton();
    ensureChallengePickButton();
    syncPlusButtons();
    syncCloseLoopsButton();
    if (IS_BOOM && (plusOne || plusAll) && teamScreenActive() && !pbSaveRefreshing &&
      (!pbSaveCache || Date.now() - pbSaveAt > 800)) {
      refreshPbSave(true).then(() => syncPlusButtons());
    }
  }

  function contextMeta(kind, max) {
    if (kind === 'team') {
      let name = '';
      const tip = document.querySelector('#team-sets button.on .ts-tip b');
      if (tip) name = tip.textContent.replace(/·[^]*$/, '').trim();
      return (name ? name + ' · ' : '') + '最多 ' + max + ' 只 · 导入后会替换当前队伍';
    }
    let heading = '';
    const h2 = document.querySelector('#evt-pick-head h2');
    if (h2) heading = h2.textContent.replace(/\s+/g, ' ').trim();
    return (heading ? heading + ' · ' : '') + '最多 ' + max + ' 只 · 导入后会替换当前出战队伍';
  }

  function openDialog(kind) {
    ensureUi();
    const max = kind === 'team' ? getTeamMax() : getEventMax();
    dialog = { kind: kind, maxSize: max, busy: false, plan: null };
    ui.context.textContent = contextMeta(kind, max);
    ui.input.value = '';
    ui.input.disabled = false;
    ui.summary.textContent = '粘贴或输入队伍后自动预览';
    ui.list.textContent = '';
    ui.result.textContent = '';
    ui.result.classList.remove('ok', 'error');
    ui.importBtn.disabled = true;
    ui.importBtn.textContent = '导入队伍';
    ui.overlay.hidden = false;
    clearTimeout(toastTimer);
    ui.toast.hidden = true;
    setTimeout(() => {
      if (!dialog) return;
      try { ui.input.focus(); } catch (e) { /* ignore */ }
    }, 30);
  }

  function closeDialog() {
    if (!dialog) return;
    dialog = null;
    clearTimeout(previewTimer);
    if (ui && ui.overlay) ui.overlay.hidden = true;
  }

  function setDialogResult(message, isError) {
    if (!ui) return;
    ui.result.textContent = message || '';
    ui.result.classList.toggle('error', !!isError);
    ui.result.classList.toggle('ok', !isError && !!message);
  }

  function renderRow(row, result) {
    const el = document.createElement('div');
    el.className = 'pcie-row ' + row.status;
    const token = row.token;

    const thumb = document.createElement('span');
    thumb.className = 'pcie-thumb';
    if (row.chosen) {
      thumb.textContent = '#' + row.chosen.id;
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = new URL('assets/pokemon/' + (row.chosen.shiny ? 'shiny/' : '') + row.chosen.id + '.png', document.baseURI).href;
      img.addEventListener('error', () => img.remove());
      thumb.appendChild(img);
    } else {
      thumb.classList.add('unknown');
      thumb.textContent = '?';
    }

    const main = document.createElement('div');
    main.className = 'pcie-row-main';
    const name = document.createElement('b');
    name.textContent = token.raw;
    name.title = token.raw;
    const sub = document.createElement('small');
    if (row.chosen) {
      const c = row.chosen;
      const parts = ['Lv.' + c.level, 'R' + c.rank, '#' + c.id];
      if (c.shiny) parts.push('★ 异色');
      if (row.chosen.busy) parts.push('派遣/寄养中');
      if (row.chosen.away) parts.push('另一地区');
      if (row.note) parts.push(row.note);
      if (token.hints && token.hints.shiny && !c.shiny) parts.push('无异色改用普通');
      sub.textContent = parts.join(' · ');
    } else if (row.status === 'unrecognized') {
      sub.textContent = '请检查名称，或改用图鉴编号（如 #25）';
    } else {
      sub.textContent = row.message || '';
    }
    main.appendChild(name);
    main.appendChild(sub);

    const status = document.createElement('span');
    status.className = 'pcie-status';
    if (result) {
      el.classList.add(result.ok ? 'imported' : 'failed');
      status.textContent = result.ok ? '已导入' : (result.reason || '未导入');
      if (!result.ok && result.reason) {
        sub.textContent = (sub.textContent ? sub.textContent + ' · ' : '') + result.reason;
      }
    } else if (row.status === 'ok') {
      status.textContent = '可导入';
    } else if (row.status === 'over') {
      status.textContent = '超出上限';
    } else if (row.status === 'missing' || row.status === 'used') {
      status.textContent = row.message || '不可用';
    } else {
      status.textContent = '未识别';
    }
    el.append(thumb, main, status);
    return el;
  }

  function renderRows(plan, resultMap) {
    ui.list.textContent = '';
    plan.rows.forEach(row => {
      const result = resultMap ? resultMap.get(row) : null;
      ui.list.appendChild(renderRow(row, result));
    });
  }

  async function renderPreview() {
    if (!dialog) return;
    const dlg = dialog;
    const text = ui.input.value;
    ui.result.textContent = '';
    ui.result.classList.remove('ok', 'error');
    ui.list.textContent = '';
    if (!text.trim()) {
      ui.summary.textContent = '粘贴或输入队伍后自动预览';
      ui.importBtn.disabled = true;
      ui.importBtn.textContent = '导入队伍';
      dialog.plan = null;
      return;
    }
    const read = await readSaveFresh();
    if (!dialog || dialog !== dlg) return;
    if (read.error) {
      ui.summary.textContent = read.error === 'NO_SAVE' ? '未找到本机存档，请先进入游戏。' : '存档读取失败，请刷新游戏页后重试。';
      ui.importBtn.disabled = true;
      ui.importBtn.textContent = '导入队伍';
      dialog.plan = null;
      return;
    }
    const parsed = core.parseTeamText(text);
    const plan = core.planImport(parsed.tokens, read.save, dialog.maxSize, dialog.kind);
    dialog.plan = plan;
    renderRows(plan);
    const unrecognized = plan.rows.filter(r => r.status === 'unrecognized').length;
    const overCount = plan.rows.filter(r => r.status === 'over').length;
    const missingCount = plan.rows.filter(r => r.status === 'missing' || r.status === 'used').length;
    if (!plan.rows.length) {
      ui.summary.textContent = '未识别到宝可梦，请检查名称或用 / 分隔。';
    } else {
      ui.summary.textContent = '可导入 ' + plan.okCount + ' / 上限 ' + plan.maxSize + ' 只' +
        (unrecognized ? ' · ' + unrecognized + ' 项未识别' : '') +
        (missingCount ? ' · ' + missingCount + ' 项未拥有' : '') +
        (overCount ? ' · ' + overCount + ' 项超出上限' : '');
    }
    ui.importBtn.disabled = plan.okCount === 0;
    ui.importBtn.textContent = plan.okCount ? ('导入 ' + plan.okCount + ' 只') : '导入队伍';
  }

  function teamSearchInput() {
    const ctx = teamContext();
    let node = ctx ? ctx.host : null;
    while (node && node !== document.body) {
      const input = node.querySelector('.pc-search input, input.pc-search, input[placeholder*="搜索"], input[placeholder*="Search"], input[placeholder*="search"]');
      if (input) return input;
      node = node.parentElement;
    }
    return document.querySelector('#pc-search');
  }

  function setTeamSearch(query) {
    const input = teamSearchInput();
    if (!input) return;
    if (input.value !== query) {
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function setEventSearch(query) {
    const input = document.querySelector('#evt-search');
    if (!input) return;
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function findCellIn(container, uid) {
    const root = typeof container === 'string' ? document.querySelector(container) : container;
    if (!root) return null;
    const target = String(uid);
    const cells = root.querySelectorAll('.pc-cell');
    for (let i = 0; i < cells.length; i++) {
      if (cells[i].dataset.uid === target) return cells[i];
    }
    return null;
  }

  function clearTeamFilters() {
    return (async () => {
      const host = document.querySelector('#screen-team .collection-controls');
      if (host) {
        let clr = host.querySelector('.sf-clr[data-clr="*"]');
        let opened = false;
        if (!clr) {
          const toggle = host.querySelector('.sf-f');
          if (toggle) { toggle.click(); opened = true; await sleep(140); clr = host.querySelector('.sf-clr[data-clr="*"]'); }
        }
        if (clr && !clr.disabled) { clr.click(); await sleep(90); }
        if (opened) {
          const toggle = host.querySelector('.sf-f');
          if (toggle) { toggle.click(); await sleep(60); }
        }
      }
      for (let i = 0; i < 8; i++) {
        const pill = document.querySelector('#pc-active .pill[data-clear]');
        if (!pill) break;
        pill.click();
        await sleep(70);
      }
      const shiny = document.querySelector('#pc-shiny');
      if (shiny && shiny.classList.contains('on')) { shiny.click(); await sleep(70); }
      const fav = document.querySelector('#pc-fav, #pc-favorite');
      if (fav && (fav.classList.contains('on') || fav.getAttribute('aria-pressed') === 'true')) { fav.click(); await sleep(70); }
      // The Block Boss modal keeps its own filters and search box.
      const ctx = teamContext();
      if (ctx && ctx.host && ctx.host.id !== 'team-slots') {
        await clearScopeFilters(ctx);
      }
      setTeamSearch('');
      await sleep(90);
    })();
  }

  async function clearScopeFilters(ctx) {
    const root = ctx && ctx.host ? ctx.host.closest('.collection-controls') || ctx.host.parentElement : null;
    if (!root) return;
    let clr = root.querySelector('.sf-clr[data-clr="*"]');
    let opened = false;
    if (!clr) {
      const toggle = root.querySelector('.sf-f');
      if (toggle) { toggle.click(); opened = true; await sleep(140); clr = root.querySelector('.sf-clr[data-clr="*"]'); }
    }
    if (clr && !clr.disabled) { clr.click(); await sleep(90); }
    if (opened) {
      const toggle = root.querySelector('.sf-f');
      if (toggle) { toggle.click(); await sleep(60); }
    }
    for (let i = 0; i < 8; i++) {
      const pill = root.querySelector('.pill[data-clear]');
      if (!pill) break;
      pill.click();
      await sleep(70);
    }
  }

  function clearEventFilters() {
    return (async () => {
      const host = document.querySelector('#evt-sf');
      if (host) {
        let clr = host.querySelector('.sf-clr[data-clr="*"]');
        let opened = false;
        if (!clr) {
          const toggle = host.querySelector('.sf-f');
          if (toggle) { toggle.click(); opened = true; await sleep(140); clr = host.querySelector('.sf-clr[data-clr="*"]'); }
        }
        if (clr && !clr.disabled) { clr.click(); await sleep(90); }
        if (opened) {
          const toggle = host.querySelector('.sf-f');
          if (toggle) { toggle.click(); await sleep(60); }
        }
      }
      for (let i = 0; i < 8; i++) {
        const pill = document.querySelector('#evt-active .pill[data-clear]');
        if (!pill) break;
        pill.click();
        await sleep(70);
      }
      const shiny = document.querySelector('#evt-shiny');
      if (shiny && shiny.classList.contains('on')) { shiny.click(); await sleep(70); }
      setEventSearch('');
      await sleep(90);
    })();
  }

  function getScroller(el) {
    if (!el) return document.scrollingElement || document.documentElement;
    let node = el.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      try {
        const style = getComputedStyle(node);
        if (/(auto|scroll|overlay)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 4) return node;
      } catch (e) { /* ignore */ }
      node = node.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  async function scanForCell(containerSelector, uid, scroller, maxMs) {
    if (findCellIn(containerSelector, uid)) return true;
    if (!scroller) return false;
    const isDoc = scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body;
    const getTop = () => isDoc ? (window.scrollY || window.pageYOffset || 0) : scroller.scrollTop;
    const setTop = value => { if (isDoc) window.scrollTo(0, value); else scroller.scrollTop = value; };
    const view = isDoc ? window.innerHeight : scroller.clientHeight;
    const total = isDoc ? Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) : scroller.scrollHeight;
    const original = getTop();
    const started = Date.now();
    const step = Math.max(180, Math.floor(view * 0.55));
    const maxY = Math.max(0, total - view) + step;
    for (let y = 0; y <= maxY; y += step) {
      setTop(y);
      await sleep(95);
      if (findCellIn(containerSelector, uid)) return true;
      if (Date.now() - started > maxMs) break;
    }
    setTop(original);
    await sleep(70);
    return !!findCellIn(containerSelector, uid);
  }

  function pointerEvent(type, x, y, id, buttons) {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: id,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: buttons,
      clientX: x,
      clientY: y
    });
  }

  async function clickPointerElement(el) {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const id = ++pointerSeq;
    el.dispatchEvent(pointerEvent('pointerdown', x, y, id, 1));
    await sleep(25);
    document.dispatchEvent(pointerEvent('pointerup', x, y, id, 0));
    await sleep(50);
  }

  async function dragPointer(srcEl, x0, y0, x1, y1) {
    const id = ++pointerSeq;
    srcEl.dispatchEvent(pointerEvent('pointerdown', x0, y0, id, 1));
    await sleep(25);
    document.dispatchEvent(pointerEvent('pointermove', x0 + 12, y0 - 10, id, 1));
    await sleep(25);
    document.dispatchEvent(pointerEvent('pointermove', x1, y1, id, 1));
    await sleep(35);
    document.dispatchEvent(pointerEvent('pointerup', x1, y1, id, 0));
    await sleep(50);
  }

  function teamFilledUids() {
    const ctx = teamContext();
    if (!ctx) return [];
    return ctx.slots
      .filter(el => el.dataset && el.dataset.uid)
      .map(el => el.dataset.uid);
  }

  function eventFilledUids() {
    return $all('#evt-team .slot.filled[data-uid]').map(slot => slot.dataset.uid);
  }

  async function dragTeamSlotToPc(slotEl) {
    const ctx = teamContext();
    const grid = ctx && ctx.grid ? ctx.grid : document.querySelector('#pc-grid');
    if (!grid) return;
    const sr = slotEl.getBoundingClientRect();
    const gr = grid.getBoundingClientRect();
    const x0 = sr.left + sr.width / 2;
    const y0 = sr.top + sr.height / 2;
    const x1 = gr.left + Math.min(160, Math.max(20, gr.width / 2));
    const y1 = gr.top + Math.min(70, Math.max(12, gr.height / 4));
    await dragPointer(slotEl, x0, y0, x1, y1);
  }

  async function clearTeamMembers() {
    for (let guard = 0; guard < 20; guard++) {
      const ctx = teamContext();
      if (!ctx) return true;
      const slot = ctx.slots.find(el => el.dataset && el.dataset.uid);
      if (!slot) return true;
      const uid = slot.dataset.uid;
      await dragTeamSlotToPc(slot);
      const gone = await waitFor(() => teamFilledUids().indexOf(uid) === -1, IS_BOOM ? 1600 : 900, 45);
      if (!gone) {
        if (!teamFilledUids().length) return true;
        return false;
      }
      if (IS_BOOM) await sleep(70);
    }
    return !teamFilledUids().length;
  }

  async function clearEventTeamMembers() {
    for (let guard = 0; guard < 16; guard++) {
      const slot = document.querySelector('#evt-team .slot.filled[data-uid]');
      if (!slot) return true;
      const uid = slot.dataset.uid;
      await clickPointerElement(slot);
      const gone = await waitFor(() => eventFilledUids().indexOf(uid) === -1, 800, 45);
      if (!gone) return false;
    }
    return !eventFilledUids().length;
  }

  async function tryAddTeamCandidate(cand) {
    if (!cand) return { ok: false, reason: '没有可用个体' };
    const uid = String(cand.uid);
    if (teamFilledUids().indexOf(uid) !== -1) return { ok: false, reason: '已在队伍中' };
    const ctx = teamContext();
    if (!ctx) return { ok: false, reason: '未找到队伍界面' };
    const maxSlots = ctx.max;
    if (ctx.slots.filter(el => el.dataset && el.dataset.uid).length >= maxSlots) {
      return { ok: false, reason: '队伍已满' };
    }

    const queries = [String(cand.id)];
    const num = core.lookupNum(cand.id);
    if (num != null && String(num) !== queries[0]) queries.push(String(num));
    let cell = null;
    for (const query of queries) {
      setTeamSearch(query);
      await waitFor(() => !!findCellIn(ctx.grid, uid), IS_BOOM ? 800 : 550, 45);
      cell = findCellIn(ctx.grid, uid);
      if (cell) break;
    }
    if (!cell) {
      setTeamSearch(queries[0]);
      await sleep(220);
      const scroller = getScroller(ctx.grid);
      const found = await scanForCell(ctx.grid, uid, scroller, 1700);
      if (found) cell = findCellIn(ctx.grid, uid);
    }
    if (!cell) {
      return { ok: false, reason: '电脑中找不到可用个体' };
    }
    if (cell.classList.contains('away') || cell.classList.contains('ug-out') || cell.classList.contains('locked')) {
      return { ok: false, reason: '该宝可梦当前不可加入队伍' };
    }

    const filled = ctx.slots.filter(el => el.dataset && el.dataset.uid).length;
    const mini = document.querySelector('#team-mini');
    let container = ctx.host;
    if (mini && mini.classList.contains('show')) {
      const miniSlots = Array.from(mini.querySelectorAll(':scope > .slot'));
      // Only use the mini bar when it mirrors the same roster.
      if (miniSlots.length && miniSlots.length === ctx.slots.length) container = mini;
    }
    if (!container) return { ok: false, reason: '未找到队伍空位' };
    const slots = Array.from(container.children).filter(el => el.classList.contains('slot'));
    const target = slots.length ? slots[Math.min(filled, slots.length - 1)] : container;
    if (!target) return { ok: false, reason: '未找到队伍空位' };
    const cr = cell.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    await dragPointer(cell, cr.left + cr.width / 2, cr.top + cr.height / 2, tr.left + tr.width / 2, tr.top + tr.height / 2);
    let added = await waitFor(() => teamFilledUids().indexOf(uid) !== -1, IS_BOOM ? 1900 : 950, 45);
    if (!added) {
      // Some rosters (e.g. the Block Boss team) add on click instead of drag.
      try { await clickPointerElement(cell); } catch (e) { /* ignore */ }
      added = await waitFor(() => teamFilledUids().indexOf(uid) !== -1, 900, 45);
    }
    if (!added) return { ok: false, reason: '游戏未接受（可能受队伍规则限制）' };
    if (IS_BOOM) await sleep(70);
    return { ok: true };
  }

  async function tryAddEventCandidate(cand) {
    if (!cand) return { ok: false, reason: '没有可用个体' };
    if (!eventPickerOpen()) return { ok: false, reason: '出战界面已关闭', closed: true };
    const uid = String(cand.uid);
    if (eventFilledUids().indexOf(uid) !== -1) return { ok: false, reason: '已在队伍中' };
    if ($all('#evt-team .slot.filled').length >= getEventMax()) return { ok: false, reason: '队伍已满' };

    const queries = [];
    const num = core.lookupNum(cand.id);
    if (num != null) queries.push(String(num));
    if (String(cand.id) !== queries[0]) queries.push(String(cand.id));
    let cell = null;
    for (const query of queries) {
      if (!eventPickerOpen()) return { ok: false, reason: '出战界面已关闭', closed: true };
      setEventSearch(query);
      await waitFor(() => !!findCellIn('#evt-pc', uid), IS_BOOM ? 700 : 450, 45);
      cell = findCellIn('#evt-pc', uid);
      if (cell) break;
    }
    if (!cell && eventPickerOpen()) {
      const scroller = getScroller(document.querySelector('#evt-pc'));
      const found = await scanForCell('#evt-pc', uid, scroller, 2200);
      if (found) cell = findCellIn('#evt-pc', uid);
    }
    if (!cell) {
      if (!eventPickerOpen()) return { ok: false, reason: '出战界面已关闭', closed: true };
      return { ok: false, reason: '该宝可梦当前无法出战' };
    }

    if (cell.classList.contains('evt-lock')) return { ok: false, reason: '该宝可梦当前无法出战' };
    await clickPointerElement(cell);
    await sleep(100);
    if (!eventPickerOpen()) {
      const read = await readSaveFresh();
      let added = false;
      if (read.save && read.save.eventTeams) {
        added = Object.keys(read.save.eventTeams).some(key => {
          const list = read.save.eventTeams[key];
          return Array.isArray(list) && list.some(item => String(item) === uid);
        });
      }
      return added ? { ok: true, closed: true } : { ok: false, reason: '出战界面已关闭', closed: true };
    }
    const added = await waitFor(() => eventFilledUids().indexOf(uid) !== -1, IS_BOOM ? 1800 : 850, 45);
    if (!added) return { ok: false, reason: '游戏未接受（可能受出战规则限制）' };
    return { ok: true };
  }

  async function restoreTeam(originalUids) {
    if (!originalUids || !originalUids.length) return;
    const read = await readSaveFresh();
    if (read.error) return;
    await clearTeamFilters();
    await clearTeamMembers();
    for (const uid of originalUids) {
      const mon = read.save.mons.find(m => String(m.uid) === String(uid));
      if (!mon) continue;
      await tryAddTeamCandidate({ uid: mon.uid, id: mon.id });
    }
  }

  async function performTeamImport(plan) {
    const okRows = plan.rows.filter(row => row.status === 'ok');
    const results = [];
    let fatal = null;
    const searchInput = document.querySelector('#pc-search');
    const originalSearch = searchInput ? searchInput.value : '';
    const originalScroll = window.scrollY || window.pageYOffset || 0;
    const originalTeam = teamFilledUids();
    let cleared = false;

    try {
      await clearTeamFilters();
      try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
      await sleep(120);
      try {
        cleared = await clearTeamMembers();
      } catch (e) {
        fatal = '清空当前队伍失败：' + errText(e);
      }
      if (!cleared && !fatal) fatal = '未能清空当前队伍，请确认没有弹窗遮挡后重试。';

      if (!fatal) {
        let addedCount = 0;
        const maxSlots = getTeamMax();
        for (const row of okRows) {
          if (addedCount >= maxSlots) {
            results.push({ row: row, ok: false, reason: '队伍已满' });
            continue;
          }
          let success = null;
          let lastReason = '';
          for (const cand of row.candidates) {
            let attempt;
            try {
              attempt = await tryAddTeamCandidate(cand);
            } catch (e) {
              attempt = { ok: false, reason: errText(e) };
            }
            if (attempt.ok) { success = cand; break; }
            lastReason = attempt.reason || '无法加入';
          }
          if (success) {
            results.push({ row: row, ok: true });
            addedCount++;
          } else {
            results.push({ row: row, ok: false, reason: lastReason || '没有可用个体' });
          }
        }
        const finalUids = teamFilledUids();
        results.forEach(item => {
          if (item.ok && finalUids.indexOf(String(item.row.chosen.uid)) === -1) {
            item.ok = false;
            item.reason = '被队伍规则替换或移除';
          }
        });
      } else {
        okRows.forEach(row => results.push({ row: row, ok: false, reason: '导入中断' }));
        if (!cleared) {
          try { await restoreTeam(originalTeam); } catch (e) { /* best effort */ }
        }
      }
    } catch (e) {
      if (!fatal) fatal = '导入出错：' + errText(e);
      while (results.length < okRows.length) {
        results.push({ row: okRows[results.length], ok: false, reason: '导入中断' });
      }
      try { await restoreTeam(originalTeam); } catch (err) { /* best effort */ }
    } finally {
      try { setTeamSearch(originalSearch); } catch (e) { /* ignore */ }
      await sleep(100);
      try { window.scrollTo(0, originalScroll); } catch (e) { /* ignore */ }
    }
    return { results: results, fatal: fatal };
  }

  async function performEventImport(plan) {
    const okRows = plan.rows.filter(row => row.status === 'ok');
    const results = [];
    let fatal = null;
    const originalSearch = (document.querySelector('#evt-search') || {}).value || '';
    const grid = document.querySelector('#evt-pc');
    const scroller = grid ? getScroller(grid) : null;
    const originalScroll = scroller ? scroller.scrollTop : 0;
    const originalTeam = eventFilledUids();
    let cleared = false;

    try {
      const pcTab = document.querySelector('#evt-seg [data-tab="pc"]');
      if (pcTab && !pcTab.classList.contains('on')) {
        pcTab.click();
        await sleep(180);
      }
      await clearEventFilters();
      try {
        cleared = await clearEventTeamMembers();
      } catch (e) {
        fatal = '清空当前出战队伍失败：' + errText(e);
      }
      if (!cleared && !fatal) fatal = '未能清空当前出战队伍，请重试。';

      if (!fatal) {
        let addedCount = 0;
        let closed = false;
        for (const row of okRows) {
          if (closed) {
            results.push({ row: row, ok: false, reason: '界面已关闭' });
            continue;
          }
          if (addedCount >= plan.maxSize) {
            results.push({ row: row, ok: false, reason: '队伍已满' });
            continue;
          }
          let success = null;
          let lastReason = '';
          for (const cand of row.candidates) {
            let attempt;
            try {
              attempt = await tryAddEventCandidate(cand);
            } catch (e) {
              attempt = { ok: false, reason: errText(e) };
            }
            if (attempt.ok) {
              success = cand;
              if (attempt.closed) closed = true;
              break;
            }
            lastReason = attempt.reason || '无法加入';
            if (attempt.closed) { closed = true; break; }
          }
          if (success) {
            results.push({ row: row, ok: true });
            addedCount++;
          } else {
            results.push({ row: row, ok: false, reason: lastReason || '没有可用个体' });
          }
        }
        if (!closed && eventPickerOpen()) {
          const finalUids = eventFilledUids();
          results.forEach(item => {
            if (item.ok && finalUids.indexOf(String(item.row.chosen.uid)) === -1) {
              item.ok = false;
              item.reason = '被出战规则替换或移除';
            }
          });
        }
      } else {
        okRows.forEach(row => results.push({ row: row, ok: false, reason: '导入中断' }));
        // Best effort: put owned members that were removed back into the event team.
        for (const uid of originalTeam) {
          if (!eventPickerOpen()) break;
          const read = await readSaveFresh();
          if (read.error) break;
          const mon = read.save.mons.find(m => String(m.uid) === String(uid));
          if (mon) {
            try { await tryAddEventCandidate({ uid: mon.uid, id: mon.id }); } catch (e) { /* ignore */ }
          }
        }
      }
    } catch (e) {
      if (!fatal) fatal = '导入出错：' + errText(e);
      while (results.length < okRows.length) {
        results.push({ row: okRows[results.length], ok: false, reason: '导入中断' });
      }
    } finally {
      if (eventPickerOpen()) {
        try {
          setEventSearch(originalSearch);
          await sleep(140);
          const sc = getScroller(document.querySelector('#evt-pc'));
          if (sc) sc.scrollTop = originalScroll;
        } catch (e) { /* ignore */ }
      }
    }
    return { results: results, fatal: fatal };
  }

  async function onImportClick() {
    if (!dialog || dialog.busy) return;
    ensureUi();
    if (dialog.kind === 'team' && !teamScreenActive()) {
      setDialogResult('队伍界面已关闭，请重新打开队伍界面后再试。', true);
      return;
    }
    if (dialog.kind === 'event' && !eventPickerOpen()) {
      setDialogResult('出战界面已关闭，请重新打开后再试。', true);
      return;
    }
    const read = await readSaveFresh();
    if (!dialog) return;
    if (read.error) {
      setDialogResult(read.error === 'NO_SAVE' ? '未找到本机存档。' : '存档读取失败，请刷新页面后重试。', true);
      return;
    }
    const parsed = core.parseTeamText(ui.input.value);
    const plan = core.planImport(parsed.tokens, read.save, dialog.maxSize, dialog.kind);
    dialog.plan = plan;
    const okRows = plan.rows.filter(row => row.status === 'ok');
    if (!okRows.length) {
      renderRows(plan);
      ui.summary.textContent = '没有可导入的宝可梦，请检查名称或库存。';
      ui.importBtn.disabled = true;
      return;
    }

    dialog.busy = true;
    ui.input.disabled = true;
    ui.importBtn.disabled = true;
    ui.importBtn.textContent = '导入中…';
    ui.cancelBtn.disabled = true;
    ui.closeBtn.disabled = true;
    ui.result.textContent = '正在导入队伍，请不要操作页面…';
    ui.result.classList.remove('ok', 'error');

    let outcome = null;
    try {
      outcome = dialog.kind === 'team' ? await performTeamImport(plan) : await performEventImport(plan);
    } catch (e) {
      outcome = {
        results: okRows.map(row => ({ row: row, ok: false, reason: '导入出错' })),
        fatal: '导入出错：' + errText(e)
      };
    }

    if (!dialog) return;
    const kind = dialog.kind;
    dialog.busy = false;
    ui.input.disabled = false;
    ui.cancelBtn.disabled = false;
    ui.closeBtn.disabled = false;

    const added = outcome.results.filter(item => item.ok);
    const failed = outcome.results.filter(item => !item.ok);
    const unresolved = plan.rows.filter(row => row.status === 'unrecognized');
    const over = plan.rows.filter(row => row.status === 'over');
    const missing = plan.rows.filter(row => row.status === 'missing' || row.status === 'used');

    if (!outcome.fatal && !failed.length && !unresolved.length && !over.length && !missing.length) {
      closeDialog();
      showToast((kind === 'team' ? '已导入队伍：' : '已导入出战队伍：') + added.length + ' 只宝可梦');
      return;
    }
    const resultMap = new Map();
    outcome.results.forEach(item => resultMap.set(item.row, { ok: item.ok, reason: item.reason || '' }));
    renderRows(plan, resultMap);
    const pieces = [];
    if (outcome.fatal) pieces.push(outcome.fatal);
    if (failed.length) pieces.push('未加入：' + failed.slice(0, 3).map(item => item.row.token.raw).join('、') + (failed.length > 3 ? ' 等 ' + failed.length + ' 项' : ''));
    if (missing.length) pieces.push('未拥有：' + missing.slice(0, 3).map(row => row.token.raw).join('、') + (missing.length > 3 ? ' 等 ' + missing.length + ' 项' : ''));
    if (unresolved.length) pieces.push('未识别：' + unresolved.slice(0, 3).map(row => row.token.raw).join('、') + (unresolved.length > 3 ? ' 等 ' + unresolved.length + ' 项' : ''));
    if (over.length) pieces.push('超出上限 ' + over.length + ' 项');
    setDialogResult('已导入 ' + added.length + ' 只' + (pieces.length ? '；' + pieces.join('；') : ''), failed.length > 0 || unresolved.length > 0 || missing.length > 0 || over.length > 0 || !!outcome.fatal);
    ui.importBtn.disabled = false;
    ui.importBtn.textContent = '重新导入';
    ui.summary.textContent = '已导入 ' + added.length + ' / 上限 ' + plan.maxSize + ' 只';
  }

  function initPlusOneSetting() {
    try {
      chrome.storage.local.get({ plusOne: false, plusAll: true, closeLoops: false }, items => {
        plusOne = !!(items && items.plusOne);
        plusAll = !(items && items.plusAll === false);
        closeLoops = !!(items && items.closeLoops);
        syncPlusButtons();
        syncCloseLoopsButton();
      });
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes) return;
        if (changes.plusOne) plusOne = !!changes.plusOne.newValue;
        if (changes.plusAll) plusAll = changes.plusAll.newValue !== false;
        if (changes.closeLoops) closeLoops = !!changes.closeLoops.newValue;
        if (changes.plusOne || changes.plusAll) syncPlusButtons();
        if (changes.closeLoops) syncCloseLoopsButton();
      });
    } catch (e) { /* extension context may be unavailable */ }
  }

  function startSync() {
    ensurePageStyle();
    syncUi();
    initPlusOneSetting();
    initUgButtonSetting();
    try { chrome.runtime.onMessage.addListener(onUgLocalMessage); } catch (e) { /* ignore */ }
    try { chrome.runtime.onMessage.addListener(onEvtLocalMessage); } catch (e) { /* ignore */ }
    try { chrome.runtime.onMessage.addListener(onChallengeLocalMessage); } catch (e) { /* ignore */ }
    setInterval(syncUi, 250);
  }

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && dialog) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (!dialog.busy) closeDialog();
    }
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSync);
  } else {
    startSync();
  }
})();
