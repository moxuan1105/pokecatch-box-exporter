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
  var closeLoopsEnabled = false;
  var guideUrl = 'https://moxuan1105.github.io/pokecatch-online-guide/';
  var CAVES = [
    ['flooded', '淹没洞窟'], ['volcanic', '熔岩洞窟'], ['crystal', '结晶洞窟'],
    ['dark', '幽暗洞窟'], ['ancient', '远古洞窟'], ['galleries', '普通坑道']
  ];
  var caveName = {};
  CAVES.forEach(function (row) { caveName[row[0]] = row[1]; });
  var solveJob = 0;
  var solveTrips = [];
  var localNameById = null;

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
      closeLoops: $('close-loops'),
      closeLoopsToggle: $('close-loops-toggle'),
      closeLoopsHint: $('close-loops-hint'),
      caveSelects: [$('ug-cave-0'), $('ug-cave-1'), $('ug-cave-2'), $('ug-cave-3')],
      ugQuality: $('ug-quality'),
      solveLocal: $('solve-local'),
      localStatus: $('local-status'),
      localResult: $('local-result'),
      localTrips: $('local-trips'),
      copyLocalAll: $('copy-local-all'),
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
    if (els.closeLoops) els.closeLoops.addEventListener('click', closeAllLoops);
    if (els.closeLoopsToggle) els.closeLoopsToggle.addEventListener('change', onCloseLoopsChange);
    if (els.solveLocal) els.solveLocal.addEventListener('click', startLocalSolve);
    if (els.copyLocalAll) els.copyLocalAll.addEventListener('click', copyAllLocalTeams);
    chrome.runtime.onMessage.addListener(onSolverMessage);
    initLocalSolver();
    els.bgRunToggle.addEventListener('change', onBgRunChange);
    if (els.plusOneToggle) els.plusOneToggle.addEventListener('change', onPlusOneChange);
    if (els.plusAllToggle) els.plusAllToggle.addEventListener('change', onPlusAllChange);
    initGuideUrl();
    refresh();
    initBgRun();
    initPlusOne();
    initPlusAll();
    initCloseLoops();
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

  function waitForTabComplete(tabId, expectedUrl) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        finish(new Error(expectedUrl ? '地下通道页加载超时' : '攻略站加载超时'));
      }, 20000);
      function matches(url) {
        return !expectedUrl || (typeof url === 'string' && url.indexOf(expectedUrl) === 0);
      }
      function finish(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        if (err) reject(err);
        else resolve();
      }
      function onUpdated(id, info) {
        if (id !== tabId || info.status !== 'complete') return;
        if (matches(info.url)) finish();
      }
      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.get(tabId, function (tab) {
        if (chrome.runtime.lastError) return;
        if (tab && tab.status === 'complete' && matches(tab.url)) finish();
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

  // Runs on the guide's Underground page after navigation completes. Clicks
  // the "Generate teams" button as soon as the Box settings produce a target.
  // If the Box lacks context (old export, missing bays/link), the button stays
  // disabled and the script stops quietly so the player can fill it in.
  function autoClickGenerate() {
    if (window.__pcieAutoGenerate) return;
    window.__pcieAutoGenerate = true;
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      var buttons = document.querySelectorAll('button.run');
      for (var i = 0; i < buttons.length; i++) {
        var button = buttons[i];
        if (button.disabled) continue;
        var label = (button.textContent || '').trim();
        if (!/生成推荐|Generate teams|重新计算|Recalculate/.test(label)) continue;
        clearInterval(timer);
        button.click();
        return;
      }
      if (tries >= 120) clearInterval(timer);
    }, 200);
    window.addEventListener('pagehide', function () { clearInterval(timer); }, { once: true });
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
      var undergroundUrl = new URL('guide/underground', base).href;
      var loaded = waitForTabComplete(tab.id, undergroundUrl);
      await chrome.tabs.update(tab.id, { url: undergroundUrl });
      await loaded;
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: autoClickGenerate
      });
      setStatus('已写入 ' + PokeCatchBox.summarize(currentBox).total.toLocaleString('en-US') + ' 只并自动开始生成；若条件不全，请在地下通道页补选后点「生成推荐」。');
    } catch (e) {
      setStatus('打开地下配队失败：' + describeError(e), true);
    } finally {
      els.planUnderground.disabled = false;
    }
  }

  function initLocalSolver() {
    localNameById = {};
    var names = (globalThis.PokeCatchTeamDex && globalThis.PokeCatchTeamDex.names) || {};
    Object.keys(names).forEach(function (name) {
      var id = Number(names[name]);
      if (Number.isFinite(id) && !localNameById[id]) localNameById[id] = name;
    });
    var defaults = ['flooded', 'volcanic', 'crystal', 'dark'];
    els.caveSelects.forEach(function (select, i) {
      if (!select) return;
      select.textContent = '';
      CAVES.forEach(function (cave) {
        var option = document.createElement('option');
        option.value = cave[0];
        option.textContent = cave[1];
        select.appendChild(option);
      });
      select.value = defaults[i];
    });
  }

  function setLocalStatus(text, isError) {
    if (!els.localStatus) return;
    els.localStatus.textContent = text || '';
    els.localStatus.classList.toggle('error', !!isError);
  }

  function phaseText(progress) {
    var phases = {
      loading: '加载求解器', starting: '读取条件', profile: '分析库存',
      shortlist: '初筛队伍', plan: '编排行程', edits: '复核招式',
      screen: '筛选方案', verify: '复测样本', finalize: '汇总结果'
    };
    if (!progress) return '计算中';
    var label = phases[progress.phase] || progress.phase || '计算中';
    if (progress.done && progress.total) return label + ' ' + progress.done + '/' + progress.total;
    return label;
  }

  async function ensureOffscreen() {
    if (!chrome.offscreen) throw new Error('当前浏览器不支持后台计算');
    if (await chrome.offscreen.hasDocument()) return;
    try {
      await chrome.offscreen.createDocument({
        url: 'solver.html',
        reasons: ['WORKERS'],
        justification: 'Run the local Underground team solver in a Web Worker'
      });
    } catch (e) {
      if (!(await chrome.offscreen.hasDocument())) throw e;
    }
  }

  function tripMembers(trip) {
    return (trip.order || []).map(function (key) {
      var index = Number(String(key).split(':')[1]);
      var mon = currentBox && currentBox.mons && currentBox.mons[index];
      if (!mon) return null;
      return { id: mon.id, name: localNameById[mon.id] || ('#' + mon.id), shiny: !!mon.shiny };
    }).filter(Boolean);
  }

  function tripText(trip) {
    var members = tripMembers(trip);
    return '推荐队 · ' + (caveName[trip.theme] || trip.theme || '地下') + '\n' +
      members.map(function (m) { return m.name + (m.shiny ? '★' : ''); }).join('、');
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) { /* fall through */ }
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
      return ok;
    } catch (e) {
      return false;
    }
  }

  async function copyLocalTeam(text) {
    setLocalStatus(await copyText(text) ? '已复制队伍文本，可在游戏「导入队伍」粘贴。' : '复制失败，请手动选中文本复制。', false);
  }

  function copyAllLocalTeams() {
    if (!solveTrips.length) return;
    var text = solveTrips.map(tripText).join('\n\n');
    copyLocalTeam(text);
  }

  function renderLocalTrips(report) {
    solveTrips = (report.income && report.income.trips) || (report.easy && report.easy.trips) || [];
    els.localResult.textContent = '';
    els.localTrips.textContent = '';
    if (!solveTrips.length) {
      els.localResult.hidden = true;
      setLocalStatus('求解完成，但当前库存没有排出行程。');
      return;
    }
    solveTrips.forEach(function (trip, i) {
      var row = document.createElement('div');
      row.className = 'local-trip';
      var info = document.createElement('span');
      var names = tripMembers(trip).map(function (m) { return m.name + (m.shiny ? '★' : ''); }).join('、');
      info.innerHTML = '';
      var title = document.createElement('b');
      title.textContent = '第 ' + (i + 1) + ' 趟 · ' + (caveName[trip.theme] || trip.theme || '地下');
      info.appendChild(title);
      info.appendChild(document.createTextNode(' · ' + names));
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = '复制';
      button.addEventListener('click', function () { copyLocalTeam(tripText(trip)); });
      row.appendChild(info);
      row.appendChild(button);
      els.localTrips.appendChild(row);
    });
    els.localResult.appendChild(els.localTrips);
    els.localResult.appendChild(els.copyLocalAll);
    els.localResult.hidden = false;
    setLocalStatus('计算完成，共 ' + solveTrips.length + ' 趟。');
  }

  function onSolverMessage(msg) {
    if (!msg || msg.id !== solveJob) return;
    if (msg.type === 'pcie-solve-progress') {
      setLocalStatus('计算中：' + phaseText(msg.progress));
      return;
    }
    if (msg.type !== 'pcie-solve-result') return;
    els.solveLocal.disabled = false;
    var result = msg.result || {};
    var reasons = {
      INSUFFICIENT_STOCK: '可用成员不足，无法排满全天行程。',
      NO_LEGAL_TEAM: '可用成员无法组成合法的三人队。',
      MISSING_CONTEXT: 'Box 缺少地区连接或坑位信息，请更新书签重新导出。',
      CANCELLED: '已取消计算。'
    };
    if (result.status === 'complete' || result.status === 'partial') {
      renderLocalTrips(result);
    } else {
      solveTrips = [];
      els.localResult.hidden = true;
      setLocalStatus(reasons[result.reason] || ('计算失败：' + (result.reason || '未知错误')), true);
    }
  }

  async function startLocalSolve() {
    if (!currentBox) return;
    var themes = els.caveSelects.map(function (select) { return select ? select.value : ''; });
    if (themes.some(function (t) { return !t; }) || new Set(themes).size !== themes.length) {
      setLocalStatus('请为四个坑位选择不同的洞窟。', true);
      return;
    }
    solveJob++;
    solveTrips = [];
    els.localResult.hidden = true;
    els.solveLocal.disabled = true;
    setLocalStatus('正在启动本机求解器…');
    try {
      await ensureOffscreen();
      chrome.runtime.sendMessage({
        type: 'pcie-solve',
        id: solveJob,
        request: {
          box: currentBox,
          revision: Date.now(),
          themes: themes,
          quality: els.ugQuality ? els.ugQuality.value : 'quick'
        }
      }, function () {
        if (chrome.runtime.lastError) {
          els.solveLocal.disabled = false;
          setLocalStatus('无法连接计算进程：' + chrome.runtime.lastError.message, true);
        }
      });
    } catch (e) {
      els.solveLocal.disabled = false;
      setLocalStatus('启动失败：' + describeError(e), true);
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

  async function runLoopsCloseInTab(tabId) {
    async function run() {
      var results = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: async function () {
          if (!globalThis.PokeCatchLoops || typeof globalThis.PokeCatchLoops.closeAllLoops !== 'function') {
            return { ok: false, code: 'NOT_READY' };
          }
          return await globalThis.PokeCatchLoops.closeAllLoops();
        }
      });
      if (!Array.isArray(results) || !results.length) return null;
      var last = results[results.length - 1];
      return last ? last.result : null;
    }
    var result = await run();
    if (result && result.code === 'NOT_READY') {
      // The page may have been opened before the extension was installed or updated.
      try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ['loops.js'] });
      } catch (e) { /* ignore */ }
      result = await run();
    }
    return result;
  }

  async function closeAllLoops() {
    if (!currentTab || typeof currentTab.id !== 'number') return;
    clearStatus();
    els.closeLoops.disabled = true;
    var label = els.closeLoops.textContent;
    els.closeLoops.textContent = '正在关闭所有循环…';
    try {
      var result = await runLoopsCloseInTab(currentTab.id);
      if (!result || !result.ok) {
        if (result && result.code === 'NOT_READY') {
          setStatus('当前游戏页尚未加载关闭循环脚本，请刷新游戏页后重试。', true);
        } else {
          setStatus('关闭循环失败：' + describeError(result && (result.reason || result.message || result.code)), true);
        }
      } else if (!result.closed) {
        setStatus('当前没有开启的循环。');
      } else if (Array.isArray(result.failed) && result.failed.length) {
        setStatus('已关闭 ' + result.closed + ' 个循环，部分地区未完成：' + result.failed.join('、'), true);
      } else {
        setStatus('已关闭全部循环（共 ' + result.closed + ' 个）。');
      }
    } catch (e) {
      setStatus('关闭循环失败：' + describeError(e), true);
    } finally {
      els.closeLoops.disabled = false;
      els.closeLoops.textContent = label;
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

  function applyCloseLoopsVisibility() {
    if (els.closeLoops) els.closeLoops.hidden = !closeLoopsEnabled;
    if (els.closeLoopsHint) {
      els.closeLoopsHint.classList.remove('warn');
      els.closeLoopsHint.textContent = closeLoopsEnabled
        ? '已开启：弹窗和游戏章节地图标题栏会显示「关闭全部循环」按钮。'
        : '';
    }
  }

  async function initCloseLoops() {
    try {
      var stored = await chrome.storage.local.get({ closeLoops: false });
      closeLoopsEnabled = !!(stored && stored.closeLoops);
    } catch (e) {
      closeLoopsEnabled = false;
    }
    if (els.closeLoopsToggle) els.closeLoopsToggle.checked = closeLoopsEnabled;
    applyCloseLoopsVisibility();
  }

  async function onCloseLoopsChange() {
    if (!els.closeLoopsToggle) return;
    var next = !!els.closeLoopsToggle.checked;
    try {
      await chrome.storage.local.set({ closeLoops: next });
      closeLoopsEnabled = next;
      applyCloseLoopsVisibility();
    } catch (e) {
      els.closeLoopsToggle.checked = !next;
      if (els.closeLoopsHint) {
        els.closeLoopsHint.textContent = '保存失败：' + describeError(e);
        els.closeLoopsHint.classList.add('warn');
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
