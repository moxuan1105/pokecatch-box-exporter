'use strict';

(function () {
  var els = {};
  var currentTab = null;
  var currentBox = null;
  var skippedMons = 0;
  var bgRunEnabled = false;
  var bgRunHintToken = 0;
  var plusOneEnabled = false;
  var plusAllEnabled = true;
  var guideUrl = 'https://moxuan1105.github.io/pokecatch-online-guide/';

  document.addEventListener('DOMContentLoaded', init);

  function $(id) {
    return document.getElementById(id);
  }

  function init() {
    els = {
      loading: $('loading'),
      notice: $('notice'),
      noticeTitle: $('notice-title'),
      noticeText: $('notice-text'),
      noticeSteps: $('notice-steps'),
      content: $('content'),
      error: $('error'),
      statTotal: $('stat-total'),
      statShiny: $('stat-shiny'),
      statUnder: $('stat-under'),
      statDaycare: $('stat-daycare'),
      undergroundLine: $('underground-line'),
      planUnderground: $('plan-underground'),
      guideUrl: $('guide-url'),
      exportBox: $('export-box'),
      copyJson: $('copy-json'),
      backupSave: $('backup-save'),
      status: $('status'),
      bgRunToggle: $('bg-run-toggle'),
      bgRunHint: $('bg-run-hint'),
      plusOneToggle: $('plus-one-toggle'),
      plusOneHint: $('plus-one-hint'),
      plusAllToggle: $('plus-all-toggle'),
      plusAllHint: $('plus-all-hint'),
      plusAllCard: $('plus-all-card')
    };
    if (els.planUnderground) els.planUnderground.addEventListener('click', planUnderground);
    if (els.guideUrl) els.guideUrl.addEventListener('change', onGuideUrlChange);
    els.exportBox.addEventListener('click', exportBox);
    els.copyJson.addEventListener('click', copyJson);
    els.backupSave.addEventListener('click', backupSave);
    els.bgRunToggle.addEventListener('change', onBgRunChange);
    if (els.plusOneToggle) els.plusOneToggle.addEventListener('change', onPlusOneChange);
    if (els.plusAllToggle) els.plusAllToggle.addEventListener('change', onPlusAllChange);
    initGuideUrl();
    refresh();
    initBgRun();
    initPlusOne();
    initPlusAll();
  }

  function showOnly(name) {
    els.loading.hidden = name !== 'loading';
    els.notice.hidden = name !== 'notice';
    els.content.hidden = name !== 'content';
    els.error.hidden = name !== 'error';
  }

  function showNotice(title, text, steps) {
    els.noticeTitle.textContent = title;
    els.noticeText.textContent = text;
    els.noticeSteps.textContent = '';
    (steps || []).forEach(function (step) {
      var li = document.createElement('li');
      li.textContent = step;
      els.noticeSteps.appendChild(li);
    });
    showOnly('notice');
  }

  function describeError(err) {
    return String((err && err.message) || err || '未知错误');
  }

  function isPokeboomUrl(value) {
    if (!value) return false;
    try {
      return new URL(value).hostname === 'pokeboom-online.club';
    } catch (e) {
      return false;
    }
  }

  function isGameUrl(value) {
    if (!value) return false;
    var url;
    try {
      url = new URL(value);
    } catch (e) {
      return false;
    }
    if (url.protocol === 'https:' && url.hostname === 'pokecatch-online.app') return true;
    if (url.protocol === 'https:' && url.hostname === 'pokeboom-online.club') return true;
    if ((url.protocol === 'http:' || url.protocol === 'https:') &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost')) return true;
    return false;
  }

  async function runInTab(tabId, files) {
    var results = await chrome.scripting.executeScript({ target: { tabId: tabId }, files: files });
    if (!Array.isArray(results) || !results.length) return null;
    var last = results[results.length - 1];
    return last ? last.result : null;
  }

  async function runBoomHelper(tabId, method) {
    var results = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: async function (name) {
        if (!globalThis.PokeBoomBox || typeof globalThis.PokeBoomBox[name] !== 'function') {
          return { ok: false, code: 'NOT_READY' };
        }
        return await globalThis.PokeBoomBox[name]();
      },
      args: [method]
    });
    if (!Array.isArray(results) || !results.length) return null;
    var last = results[results.length - 1];
    return last ? last.result : null;
  }

  async function runBoomInTab(tabId) {
    var result = await runBoomHelper(tabId, 'readBox');
    if (result && result.code === 'NOT_READY') {
      // The page may have been opened before the extension was installed.
      try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ['box.js', 'boom-box.js'] });
      } catch (e) { /* ignore */ }
      result = await runBoomHelper(tabId, 'readBox');
    }
    return result;
  }

  async function runBoomSaveInTab(tabId) {
    var result = await runBoomHelper(tabId, 'readSave');
    if (result && result.code === 'NOT_READY') {
      try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ['box.js', 'boom-box.js'] });
      } catch (e) { /* ignore */ }
      result = await runBoomHelper(tabId, 'readSave');
    }
    return result;
  }

  async function refresh() {
    currentBox = null;
    skippedMons = 0;
    clearStatus();
    showOnly('loading');

    var tabs;
    try {
      tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    } catch (e) {
      showNotice('无法读取当前标签页', describeError(e));
      return;
    }
    var tab = tabs && tabs[0];
    currentTab = tab || null;
    updateBgRunHint();
    if (!tab || typeof tab.id !== 'number' || !isGameUrl(tab.url)) {
      showNotice(
        '请先打开游戏页',
        '本扩展需要在 PokeCatch 或 Poke\'Boom 游戏页中使用。',
        [
          '打开 https://pokecatch-online.app/ 或 https://pokeboom-online.club/ 并进入游戏，或启动本地镜像后打开对应地址',
          '进入游戏并到达可以正常游玩的状态（存档已生成）',
          '保持该标签页在前台，再次点击工具栏上的扩展图标'
        ]
      );
      return;
    }

    if (isPokeboomUrl(tab.url)) {
      var boom = null;
      try {
        boom = await runBoomInTab(tab.id);
      } catch (e) {
        boom = { ok: false, code: 'EXTRACT_FAILED', message: describeError(e) };
      }
      if (boom && boom.ok && boom.box) {
        currentBox = boom.box;
        skippedMons = boom.skipped || 0;
        renderBox(currentBox);
        setStatus('已读取 Poke\'Boom 本机存档（IndexedDB），可导出 Box JSON 或备份存档。');
        showOnly('content');
        return;
      }
      showNotice(
        'Poke\'Boom 页面',
        '无法读取 Poke\'Boom 存档：' + (boom && boom.code === 'NO_SAVE'
          ? '没有找到已登录账号的存档'
          : describeError(boom && (boom.message || boom.code))) + '。请先在游戏中登录账号并进入游戏后重试。',
        [
          '登录 Poke\'Boom 账号并进入可游玩状态（存档已同步到本机）',
          '保持该标签页在前台，再次点击工具栏上的扩展图标',
          'Poke\'Boom 中仍可使用「快速导入队伍」「列表快捷 +1 基础形态」与「全部 +1」一键按钮'
        ]
      );
      return;
    }

    var result;
    try {
      result = await runInTab(tab.id, ['box.js', 'extract.js']);
    } catch (e) {
      showNotice('无法访问当前页面', '请确认游戏页已完全加载后重试。如果刚更新过扩展，请刷新游戏页。', [describeError(e)]);
      return;
    }

    if (!result || !result.ok) {
      showExtractError(result);
      return;
    }

    currentBox = result.box;
    skippedMons = result.skipped || 0;
    renderBox(currentBox);
    showOnly('content');
  }

  function showExtractError(result) {
    var code = result && result.code;
    if (code === 'NO_SAVE') {
      showNotice(
        '未找到本机存档',
        '当前页面没有 gachamon-save-v1 存档。请先进入游戏并完成开场、选择御三家后再试。'
      );
    } else if (code === 'INVALID_SAVE' || code === 'NOT_A_GAME_SAVE') {
      showNotice('存档格式无法识别', '页面中的 gachamon-save-v1 不是有效的 PokeCatch 存档。');
    } else if (code === 'EXTRACT_FAILED') {
      showNotice('导出失败', '解析存档时出错：' + describeError(result.message));
    } else {
      showNotice('读取存档失败', '未能从当前页面读取存档，请刷新游戏页后重试。');
    }
  }

  function renderBox(box) {
    var s = PokeCatchBox.summarize(box);
    els.statTotal.textContent = s.total.toLocaleString('en-US');
    els.statShiny.textContent = s.shiny.toLocaleString('en-US');
    els.statUnder.textContent = s.inUnderground.toLocaleString('en-US');
    els.statDaycare.textContent = s.inDaycare.toLocaleString('en-US');
    if (box.underground) {
      els.undergroundLine.textContent = '地下通道：' + s.undergroundSlots + ' 个坑位 · 最高起层 F' + s.undergroundBest;
      els.undergroundLine.hidden = false;
    } else {
      els.undergroundLine.hidden = true;
    }
    var empty = s.total === 0;
    if (els.planUnderground) els.planUnderground.disabled = empty;
    els.exportBox.disabled = empty;
    els.copyJson.disabled = empty;
    if (empty) setStatus('当前 Box 为空，请先捕获宝可梦后再导出。', true);
  }

  function timestamp() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }

  function downloadText(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  function setStatus(message, isError) {
    els.status.textContent = message;
    els.status.classList.toggle('error', !!isError);
  }

  function clearStatus() {
    els.status.textContent = '';
    els.status.classList.remove('error');
  }

  function exportBox() {
    if (!currentBox) return;
    clearStatus();
    try {
      var s = PokeCatchBox.summarize(currentBox);
      var stamp = timestamp();
      var base = isPokeboomUrl(currentTab && currentTab.url) ? 'pokeboom-box' : 'pokecatch-box';
      var name = base + '-' + stamp + '.json';
      downloadText(name, JSON.stringify(currentBox));
      setStatus('已导出 ' + name + '（' + s.total.toLocaleString('en-US') + ' 只）' + skippedNote());
    } catch (e) {
      setStatus('下载失败：' + describeError(e), true);
    }
  }

  function normalizeGuideUrl(value) {
    if (!value) return null;
    try {
      var url = new URL(String(value).trim());
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
      url.hash = '';
      url.search = '';
      if (!url.pathname.endsWith('/')) url.pathname += '/';
      return url.href;
    } catch (e) {
      return null;
    }
  }

  async function initGuideUrl() {
    try {
      var stored = await chrome.storage.local.get({ guideUrl: guideUrl });
      guideUrl = normalizeGuideUrl(stored && stored.guideUrl) || guideUrl;
    } catch (e) { /* keep default */ }
    if (els.guideUrl) els.guideUrl.value = guideUrl;
  }

  async function onGuideUrlChange() {
    if (!els.guideUrl) return;
    var next = normalizeGuideUrl(els.guideUrl.value);
    if (!next) {
      els.guideUrl.value = guideUrl;
      setStatus('攻略站地址无效，请填写 http:// 或 https:// 开头的地址。', true);
      return;
    }
    guideUrl = next;
    els.guideUrl.value = next;
    try {
      await chrome.storage.local.set({ guideUrl: next });
      clearStatus();
    } catch (e) {
      setStatus('保存攻略站地址失败：' + describeError(e), true);
    }
  }

  function waitForTabComplete(tabId) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        finish(new Error('攻略站加载超时'));
      }, 15000);
      function finish(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        if (err) reject(err);
        else resolve();
      }
      function onUpdated(id, info) {
        if (id === tabId && info.status === 'complete') finish();
      }
      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.get(tabId, function (tab) {
        if (chrome.runtime.lastError) return;
        if (tab && tab.status === 'complete') finish();
      });
    });
  }

  // Runs in the guide tab's origin. Matches docs/.vitepress/theme/utils/useBox.js
  // and boxTeam/session.js: boxKey is the active Box, box-settings selects
  // "My Box" for Underground on first render.
  function writeGuideBox(boxJson, importId) {
    var boxKey = 'pokecatch-guide:box:v1';
    var settingsKey = 'pokecatch-guide:box-settings';
    localStorage.setItem(boxKey, boxJson);
    var fields = {};
    try {
      var old = JSON.parse(localStorage.getItem(settingsKey) || 'null');
      if (old && old.revision === importId && old.fields && typeof old.fields === 'object') {
        fields = old.fields;
      }
    } catch (e) { /* ignore */ }
    fields['underground/source'] = 'box';
    localStorage.setItem(settingsKey, JSON.stringify({ revision: importId, fields: fields }));
  }

  async function planUnderground() {
    if (!currentBox) return;
    clearStatus();
    var base = normalizeGuideUrl(guideUrl);
    if (!base) {
      setStatus('攻略站地址无效，请在下方「攻略站地址」重新填写。', true);
      return;
    }
    els.planUnderground.disabled = true;
    try {
      var importId = Date.now();
      var snapshot = Object.assign({}, currentBox, { importId: importId });
      var tab = await chrome.tabs.create({ url: base });
      try {
        await waitForTabComplete(tab.id);
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: writeGuideBox,
          args: [JSON.stringify(snapshot), importId]
        });
      } catch (e) {
        try { await chrome.tabs.remove(tab.id); } catch (ignored) { /* ignore */ }
        throw new Error('无法写入攻略站本机存储，请确认该地址可访问：' + describeError(e));
      }
      await chrome.tabs.update(tab.id, { url: new URL('guide/underground', base).href });
      setStatus('已写入 ' + PokeCatchBox.summarize(currentBox).total.toLocaleString('en-US') + ' 只，地下通道页打开后点「生成」即可。');
    } catch (e) {
      setStatus('打开地下配队失败：' + describeError(e), true);
    } finally {
      els.planUnderground.disabled = false;
    }
  }

  function skippedNote() {
    if (!skippedMons) return '';
    return '；另有 ' + skippedMons.toLocaleString('en-US') + ' 只攻略站图鉴暂未收录的特殊形态未导出';
  }

  async function copyJson() {
    if (!currentBox) return;
    clearStatus();
    var text = JSON.stringify(currentBox);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('已复制 Box JSON 到剪贴板');
      return;
    } catch (e) {
      // Fall through to the legacy copy path when the async clipboard is blocked.
    }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      if (ok) setStatus('已复制 Box JSON 到剪贴板');
      else setStatus('复制失败，请改用“导出 Box JSON”。', true);
    } catch (e) {
      setStatus('复制失败，请改用“导出 Box JSON”。', true);
    }
  }

  async function backupSave() {
    if (!currentTab || typeof currentTab.id !== 'number') return;
    clearStatus();
    els.backupSave.disabled = true;
    try {
      var isBoom = isPokeboomUrl(currentTab.url);
      var result = isBoom
        ? await runBoomSaveInTab(currentTab.id)
        : await runInTab(currentTab.id, ['box.js', 'raw.js']);
      if (!result || !result.ok) {
        if (result && result.code === 'NO_SAVE') {
          setStatus('未找到本机存档，无法备份。', true);
        } else {
          setStatus('读取完整存档失败：' + describeError(result && (result.message || result.code)), true);
        }
        return;
      }
      var filename = (isBoom ? 'pokeboom-save-backup-' : 'pokecatch-save-backup-') + timestamp() + '.json';
      downloadText(filename, result.raw);
      setStatus('已备份完整存档：' + filename);
    } catch (e) {
      setStatus('备份失败：' + describeError(e), true);
    } finally {
      els.backupSave.disabled = false;
    }
  }

  async function initBgRun() {
    try {
      var stored = await chrome.storage.local.get({ bgRun: false });
      bgRunEnabled = !!(stored && stored.bgRun);
    } catch (e) {
      bgRunEnabled = false;
    }
    if (els.bgRunToggle) els.bgRunToggle.checked = bgRunEnabled;
    updateBgRunHint();
  }

  async function onBgRunChange() {
    if (!els.bgRunToggle) return;
    var next = !!els.bgRunToggle.checked;
    try {
      await chrome.storage.local.set({ bgRun: next });
      bgRunEnabled = next;
      updateBgRunHint();
    } catch (e) {
      els.bgRunToggle.checked = !next;
      if (els.bgRunHint) {
        els.bgRunHint.textContent = '保存失败：' + describeError(e);
        els.bgRunHint.classList.add('warn');
      }
    }
  }

  function updatePlusOneHint() {
    if (els.plusOneHint) {
      els.plusOneHint.textContent = plusOneEnabled
        ? '已开启：队伍/电脑界面会显示「+1」快捷按钮（与「全部 +1」相互独立）。'
        : '';
      els.plusOneHint.classList.remove('warn');
    }
    updatePlusAllHint();
  }

  function updatePlusAllHint() {
    if (!els.plusAllHint) return;
    els.plusAllHint.classList.remove('warn');
    els.plusAllHint.textContent = plusAllEnabled
      ? '已开启：队伍标题栏会显示「全部 +1」按钮（与列表快捷 +1 相互独立）。'
      : '';
  }

  async function initPlusOne() {
    try {
      var stored = await chrome.storage.local.get({ plusOne: false });
      plusOneEnabled = !!(stored && stored.plusOne);
    } catch (e) {
      plusOneEnabled = false;
    }
    if (els.plusOneToggle) els.plusOneToggle.checked = plusOneEnabled;
    updatePlusOneHint();
  }

  async function onPlusOneChange() {
    if (!els.plusOneToggle) return;
    var next = !!els.plusOneToggle.checked;
    try {
      await chrome.storage.local.set({ plusOne: next });
      plusOneEnabled = next;
      updatePlusOneHint();
    } catch (e) {
      els.plusOneToggle.checked = !next;
      if (els.plusOneHint) {
        els.plusOneHint.textContent = '保存失败：' + describeError(e);
        els.plusOneHint.classList.add('warn');
      }
    }
  }

  async function initPlusAll() {
    try {
      var stored = await chrome.storage.local.get({ plusAll: true });
      plusAllEnabled = !(stored && stored.plusAll === false);
    } catch (e) {
      plusAllEnabled = true;
    }
    if (els.plusAllToggle) els.plusAllToggle.checked = plusAllEnabled;
    updatePlusOneHint();
  }

  async function onPlusAllChange() {
    if (!els.plusAllToggle) return;
    var next = !!els.plusAllToggle.checked;
    try {
      await chrome.storage.local.set({ plusAll: next });
      plusAllEnabled = next;
      updatePlusOneHint();
    } catch (e) {
      els.plusAllToggle.checked = !next;
      if (els.plusAllHint) {
        els.plusAllHint.textContent = '保存失败：' + describeError(e);
        els.plusAllHint.classList.add('warn');
      }
    }
  }

  async function updateBgRunHint() {
    if (!els.bgRunHint) return;
    var token = ++bgRunHintToken;
    if (!bgRunEnabled) {
      els.bgRunHint.textContent = '';
      els.bgRunHint.classList.remove('warn');
      return;
    }
    var tab = currentTab;
    if (!tab || typeof tab.id !== 'number' || !isGameUrl(tab.url)) {
      els.bgRunHint.textContent = '已开启；打开游戏页并停留在冒险界面后生效。';
      els.bgRunHint.classList.remove('warn');
      return;
    }
    if (isPokeboomUrl(tab.url)) {
      els.bgRunHint.textContent = 'Poke\'Boom 暂不支持后台推进，此开关仅对 PokeCatch 生效。';
      els.bgRunHint.classList.remove('warn');
      return;
    }
    var hasHook = false;
    try {
      var results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: function () { return !!(window.__pcieBgRunHook && window.__pcieBgRunHook.version); }
      });
      hasHook = !!(results && results[0] && results[0].result);
    } catch (e) {
      hasHook = false;
    }
    if (token !== bgRunHintToken) return;
    if (hasHook) {
      els.bgRunHint.textContent = '已开启：当前游戏页即时生效，请停留在冒险界面。';
      els.bgRunHint.classList.remove('warn');
    } else {
      els.bgRunHint.textContent = '当前游戏页尚未加载新脚本，请刷新一次游戏页后生效。';
      els.bgRunHint.classList.add('warn');
    }
  }
})();
