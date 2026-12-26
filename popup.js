'use strict';

(function () {
  var els = {};
  var currentTab = null;
  var currentBox = null;
  var bgRunEnabled = false;
  var bgRunHintToken = 0;
  var plusOneEnabled = false;
  var plusAllEnabled = true;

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
    els.exportBox.addEventListener('click', exportBox);
    els.copyJson.addEventListener('click', copyJson);
    els.backupSave.addEventListener('click', backupSave);
    els.bgRunToggle.addEventListener('change', onBgRunChange);
    if (els.plusOneToggle) els.plusOneToggle.addEventListener('change', onPlusOneChange);
    if (els.plusAllToggle) els.plusAllToggle.addEventListener('change', onPlusAllChange);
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

  async function refresh() {
    currentBox = null;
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
      showNotice(
        'Poke\'Boom 页面',
        'Box 导出与完整存档备份仅支持 PokeCatch。在 Poke\'Boom 中可使用「快速导入队伍」「列表快捷 +1 基础形态」与「全部 +1」一键按钮（两个 +1 开关相互独立）。',
        [
          '进入队伍界面后，标题栏会显示「导入队伍」按钮',
          '开启下方「列表快捷 +1 基础形态」后，队伍/电脑卡片右上角会显示「+1」按钮',
          '开启下方「显示「全部 +1」一键按钮」后，队伍标题栏会显示「全部 +1」按钮',
          '登录并进入队伍界面后修改下方开关，无需刷新页面即可生效'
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
    els.exportBox.disabled = empty;
    els.copyJson.disabled = empty;
    if (empty) setStatus('当前 Box 为空，请先捕获宝可梦后再导出。', true);
  }

  function timestamp() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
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
      downloadText('pokecatch-box.json', JSON.stringify(currentBox));
      setStatus('已导出 pokecatch-box.json（' + s.total.toLocaleString('en-US') + ' 只）');
    } catch (e) {
      setStatus('下载失败：' + describeError(e), true);
    }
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
      var result = await runInTab(currentTab.id, ['box.js', 'raw.js']);
      if (!result || !result.ok) {
        if (result && result.code === 'NO_SAVE') {
          setStatus('未找到本机存档，无法备份。', true);
        } else {
          setStatus('读取完整存档失败：' + describeError(result && (result.message || result.code)), true);
        }
        return;
      }
      var filename = 'pokecatch-save-backup-' + timestamp() + '.json';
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
