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
  var ugServerButtonEnabled = true;
  var evtServerButtonEnabled = true;
  var guideUrl = 'https://moxuan1105.github.io/pokecatch-online-guide/';
  var defaultServerUrl = 'https://test.yaohaiqing.top/api/underground/';
  var serverUrl = defaultServerUrl;
  var serverToken = '';
  var solveMode = 'underground';
  var solveEngine = 'local';
  var solveThreads = 'auto';
  var solvePlan = 'income';
  var solveReport = null;
  var solveRemaining = null;
  var solveLabel = '';
  var catalogJob = 0;
  var catalogSerial = 0;
  var catalogState = 'loading';
  var currentUnderground = null;
  var currentGuideBox = null;
  var serverCatalog = null;
  var challengeItems = [];
  var activeJobId = null;
  var CAVES = [
    ['flooded', '水淹'], ['volcanic', '火山'], ['crystal', '水晶'], ['dark', '幽暗'],
    ['ancient', '远古'], ['galleries', '坑道'], ['lush', '繁茂'], ['industrial', '工业'],
    ['frozen', '冰封'], ['ossuary', '骸骨'], ['hideout', '巢穴'], ['meteor', '陨石']
  ];
  var caveName = {};
  CAVES.forEach(function (row) { caveName[row[0]] = row[1]; });
  var solveJob = 0;
  var solveTrips = [];
  var solveThemes = [];
  var resultBox = null;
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
      ugServerBtnToggle: $('ug-server-btn-toggle'),
      ugServerBtnHint: $('ug-server-btn-hint'),
      evtServerBtnToggle: $('evt-server-btn-toggle'),
      evtServerBtnHint: $('evt-server-btn-hint'),
      caveSelects: [$('ug-cave-0'), $('ug-cave-1'), $('ug-cave-2'), $('ug-cave-3')],
      solveMode: $('solve-mode'),
      solveEngine: $('solve-engine'),
      ugTargets: $('ug-targets'),
      challengeTargets: $('challenge-targets'),
      challengeSearch: $('challenge-search'),
      challengeTarget: $('challenge-target'),
      blocFlavor: $('bloc-flavor'),
      serverUrl: $('server-url'),
      serverToken: $('server-token'),
      serverHint: $('server-hint'),
      ugQuality: $('ug-quality'),
      ugPlan: $('ug-plan'),
      ugPlanRow: $('ug-plan-row'),
      ugFullSim: $('ug-full-sim'),
      solveThreads: $('solve-threads'),
      solveThreadsHint: $('solve-threads-hint'),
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
    if (els.ugServerBtnToggle) els.ugServerBtnToggle.addEventListener('change', onUgServerButtonChange);
    if (els.evtServerBtnToggle) els.evtServerBtnToggle.addEventListener('change', onEvtServerButtonChange);
    if (els.solveLocal) els.solveLocal.addEventListener('click', startSolve);
    if (els.copyLocalAll) els.copyLocalAll.addEventListener('click', copyAllLocalTeams);
    if (els.solveMode) els.solveMode.addEventListener('change', onSolveModeChange);
    if (els.solveEngine) els.solveEngine.addEventListener('change', onSolveEngineChange);
    if (els.solveThreads) els.solveThreads.addEventListener('change', onSolveThreadsChange);
    if (els.ugPlan) els.ugPlan.addEventListener('change', onUgPlanChange);
    if (els.ugQuality) els.ugQuality.addEventListener('change', onUgQualityChange);
    if (els.ugFullSim) els.ugFullSim.addEventListener('change', onUgFullSimChange);
    if (els.serverUrl) els.serverUrl.addEventListener('change', onServerConfigChange);
    if (els.serverToken) els.serverToken.addEventListener('change', onServerConfigChange);
    if (els.challengeSearch) els.challengeSearch.addEventListener('input', renderChallengeOptions);
    if (els.blocFlavor) els.blocFlavor.addEventListener('change', renderChallengeOptions);
    chrome.runtime.onMessage.addListener(onSolverMessage);
    initLocalSolver();
    initServerConfig();
    initSolveThreads();
    initUgQuality();
    els.bgRunToggle.addEventListener('change', onBgRunChange);
    if (els.plusOneToggle) els.plusOneToggle.addEventListener('change', onPlusOneChange);
    if (els.plusAllToggle) els.plusAllToggle.addEventListener('change', onPlusAllChange);
    initGuideUrl();
    refresh();
    initBgRun();
    initPlusOne();
    initPlusAll();
    initCloseLoops();
    initUgServerButton();
    initEvtServerButton();
  }

  async function initUgServerButton() {
    try {
      var saved = await chrome.storage.local.get(['ugServerButton']);
      ugServerButtonEnabled = saved.ugServerButton !== false;
    } catch (e) { /* ignore */ }
    if (els.ugServerBtnToggle) els.ugServerBtnToggle.checked = ugServerButtonEnabled;
    if (els.ugServerBtnHint) els.ugServerBtnHint.textContent = ugServerButtonEnabled ? '已开启：地下通道标题栏显示「本机计算」按钮。' : '已关闭：地下通道不显示该按钮。';
  }

  async function initEvtServerButton() {
    try {
      var saved = await chrome.storage.local.get(['evtServerButton']);
      evtServerButtonEnabled = saved.evtServerButton !== false;
    } catch (e) { /* ignore */ }
    if (els.evtServerBtnToggle) els.evtServerBtnToggle.checked = evtServerButtonEnabled;
    if (els.evtServerBtnHint) els.evtServerBtnHint.textContent = evtServerButtonEnabled ? '已开启：神兽挑战队伍界面显示「本机计算」按钮。' : '已关闭：神兽挑战队伍界面不显示该按钮。';
  }

  async function onEvtServerButtonChange() {
    evtServerButtonEnabled = !!(els.evtServerBtnToggle && els.evtServerBtnToggle.checked);
    try { await chrome.storage.local.set({ evtServerButton: evtServerButtonEnabled }); } catch (e) { /* ignore */ }
    if (els.evtServerBtnHint) els.evtServerBtnHint.textContent = evtServerButtonEnabled ? '已开启：神兽挑战队伍界面显示「本机计算」按钮。' : '已关闭：神兽挑战队伍界面不显示该按钮。';
  }

  async function onUgServerButtonChange() {
    ugServerButtonEnabled = !!(els.ugServerBtnToggle && els.ugServerBtnToggle.checked);
    try { await chrome.storage.local.set({ ugServerButton: ugServerButtonEnabled }); } catch (e) { /* ignore */ }
    if (els.ugServerBtnHint) els.ugServerBtnHint.textContent = ugServerButtonEnabled ? '已开启：地下通道标题栏显示「本机计算」按钮。' : '已关闭：地下通道不显示该按钮。';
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

  // Poke'Boom now has its own data-built solver workers (boom-*.js).
  function boomTabActive() {
    return isPokeboomUrl(currentTab && currentTab.url);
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
    resultBox = null;
    skippedMons = 0;
    currentUnderground = null;
    currentGuideBox = null;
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
      // The seed export needs the page's BUILD id, which lives in the main
      // world. Snapshot it into <html data-pcie-build> before extracting.
      if (/^https:\/\/pokecatch-online\.app\//.test(tab.url || '')) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: 'MAIN',
            func: function () {
              document.documentElement.setAttribute('data-pcie-build', String(globalThis.BUILD || ''));
            }
          });
        } catch (e) { /* the seed attach falls back to VERSION/UNAVAILABLE */ }
      }
      result = await runInTab(tab.id, ['box.js', 'seed-box.js', 'extract.js']);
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
    currentUnderground = result.underground || null;
    currentGuideBox = result.guideBox || null;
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
    if (solveMode === 'underground' && els.caveSelects && els.caveSelects.length) initLocalSolver();
    els.statTotal.textContent = s.total.toLocaleString('en-US');
    els.statShiny.textContent = s.shiny.toLocaleString('en-US');
    els.statUnder.textContent = s.inUnderground.toLocaleString('en-US');
    els.statDaycare.textContent = s.inDaycare.toLocaleString('en-US');
    if (box.underground) {
      var ugLine = '地下通道：' + s.undergroundSlots + ' 个坑位 · 最高起层 F' + s.undergroundBest;
      if (currentUnderground && typeof currentUnderground.remaining === 'number') {
        ugLine += ' · 今日剩余 ' + currentUnderground.remaining + ' / ' + currentUnderground.maxTrips + ' 趟';
      }
      els.undergroundLine.textContent = ugLine;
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
      // Prefer the guide's own pickBox output: it carries the bookmark version
      // and today's Underground seed, so the file can also be uploaded to the
      // guide like the bookmark export. Falls back to the trimmed box.
      var payload = currentGuideBox || currentBox;
      var seedState = guideSeedState(payload);
      var s = PokeCatchBox.summarize(payload);
      var stamp = timestamp();
      var base = isPokeboomUrl(currentTab && currentTab.url) ? 'pokeboom-box' : 'pokecatch-box';
      var name = base + '-' + stamp + '.json';
      downloadText(name, JSON.stringify(payload));
      setStatus('已导出 ' + name + '（' + s.total.toLocaleString('en-US') + ' 只）' +
        (seedState ? ' · ' + seedState : '') + (payload === currentBox ? skippedNote() : ''));
    } catch (e) {
      setStatus('下载失败：' + describeError(e), true);
    }
  }

  // Human-readable one-liner about the attached Underground seed, if any.
  function guideSeedState(box) {
    if (!box) return '';
    if (box.undergroundSeed && box.undergroundSeed.shown && box.undergroundSeed.shown.length === 4) {
      return '已附带今日种子数据';
    }
    var issues = {
      SCREEN: '种子缺坑位信息（导出时不在探险页）',
      BUSY: '种子未附上（还有队伍在外）',
      LOCKED: '种子未附上（坑位未全开）',
      POOL: '种子未附上（条件不足）',
      DATE: '种子未附上（地下日期未更新）',
      DONE: '种子未附上（今日已派满）',
      COUNTER: '种子未附上（派遣状态异常）',
      VERSION: '种子未附上（游戏版本未支持）',
      UNAVAILABLE: '种子未附上（请刷新游戏页）'
    };
    return issues[box.undergroundSeedIssue] || '';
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
  // With a complete Underground seed attached, the page auto-enters seed mode
  // and starts its own forecast, so the regular button must not be clicked.
  function autoClickGenerate() {
    if (window.__pcieAutoGenerate) return;
    window.__pcieAutoGenerate = true;
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      var seedButton = document.querySelector('button[data-ug="seed"]');
      if (seedButton && seedButton.getAttribute('aria-pressed') === 'true') {
        // Seed mode is active; the seed panel runs its own calculation.
        clearInterval(timer);
        return;
      }
      if (document.querySelector('dialog.seed-prompt[open]')) {
        // The seed dialog needs a decision; leave it to the player.
        clearInterval(timer);
        return;
      }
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
      // The guide-bound box comes from the guide's own pickBox (seed-box.js),
      // so Underground seed "used" indices match its roster. Fall back to the
      // trimmed display box when the seed module is unavailable.
      var guideSource = currentGuideBox || currentBox;
      var snapshot = Object.assign({}, guideSource, { importId: importId });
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
      var seedNote = guideSeedState(guideSource);
      setStatus('已写入 ' + PokeCatchBox.summarize(guideSource).total.toLocaleString('en-US') + ' 只' +
        (seedNote ? '，' + seedNote : '') + '并自动开始生成；若条件不全，请在地下通道页补选后点「生成推荐」。');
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
    var slots = currentBox && currentBox.underground ? Number(currentBox.underground.slots) || 0 : 4;
    els.caveSelects.forEach(function (select, i) {
      if (!select) return;
      select.textContent = '';
      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = '未开启（跳过）';
      select.appendChild(empty);
      CAVES.forEach(function (cave) {
        var option = document.createElement('option');
        option.value = cave[0];
        option.textContent = cave[1];
        select.appendChild(option);
      });
      select.value = i < slots ? defaults[i] : '';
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
    var threadText = progress.limit ? ' · ' + progress.limit + ' 线程' : '';
    if (progress.done && progress.total) return label + ' ' + progress.done + '/' + progress.total + threadText;
    return label + threadText;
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
    var box = resultBox || currentBox;
    return (trip.order || []).map(function (key) {
      var index = Number(String(key).split(':')[1]);
      var mon = box && box.mons && box.mons[index];
      if (!mon) return null;
      return { id: mon.id, name: localNameById[mon.id] || ('#' + mon.id), shiny: !!mon.shiny };
    }).filter(Boolean);
  }

  function tripText(trip) {
    var members = tripMembers(trip);
    var rateSuffix = typeof trip.rate === 'number' && Number.isFinite(trip.rate)
      ? '（胜率 ' + (trip.rate * 100).toFixed(1) + '%' +
        (typeof trip.avgWinTurns === 'number' && trip.avgWinTurns > 0 ? ' · 平均 ' + trip.avgWinTurns.toFixed(1) + ' 回合获胜' : '') + '）'
      : '';
    return '推荐队 · ' + (trip.title || '地下') + rateSuffix + '\n' +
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

  function renderSolveResults(trips, message) {
    solveTrips = trips || [];
    els.localResult.textContent = '';
    els.localTrips.textContent = '';
    if (!solveTrips.length) {
      els.localResult.hidden = true;
      setLocalStatus(message || '求解完成，但当前库存没有排出可用队伍。');
      return;
    }
    solveTrips.forEach(function (trip) {
      var row = document.createElement('div');
      row.className = 'local-trip';
      var info = document.createElement('span');
      var names = tripMembers(trip).map(function (m) { return m.name + (m.shiny ? '★' : ''); }).join('、');
      info.innerHTML = '';
      var title = document.createElement('b');
      title.textContent = trip.title;
      info.appendChild(title);
      if (typeof trip.rate === 'number' && Number.isFinite(trip.rate)) {
        var rate = document.createElement('span');
        rate.className = 'trip-rate';
        rate.textContent = ' 胜率 ' + (trip.rate * 100).toFixed(1) + '%' +
          (typeof trip.avgWinTurns === 'number' && trip.avgWinTurns > 0 ? ' · ' + trip.avgWinTurns.toFixed(1) + ' 回合' : '');
        info.appendChild(rate);
      }
      info.appendChild(document.createTextNode(' · ' + (names || '无可映射的本机成员')));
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
    setLocalStatus(message || ('计算完成，共 ' + solveTrips.length + ' 组推荐队。'));
  }

  function extractTripsFromPlan(plan, themes) {
    if (!plan) return [];
    var branches = plan.branches;
    if (branches && Array.isArray(branches.byWave) && branches.byWave.length) {
      var order = CAVES.map(function (row) { return row[0]; });
      var list = themes && themes.length ? themes : [];
      var key = list.map(function (k) { return order.indexOf(k); })
        .filter(function (i) { return i >= 0; })
        .sort(function (a, b) { return a - b; })
        .join(',');
      var all = [];
      if (key) {
        branches.byWave.forEach(function (wave) {
          var node = wave && wave[key];
          if (node && Array.isArray(node.trips)) all = all.concat(node.trips);
        });
      }
      if (!all.length) {
        branches.byWave.forEach(function (wave) {
          var nodes = wave && Object.keys(wave);
          if (nodes && nodes.length) {
            var node = wave[nodes[0]];
            if (node && Array.isArray(node.trips)) all = all.concat(node.trips);
          }
        });
      }
      if (all.length) return all;
    }
    if (branches && branches.nodes && typeof branches.nodes === 'object') {
      var nodes = branches.nodes;
      var keys = Object.keys(nodes);
      var pathTrips = [];
      var current = '';
      var guard = 0;
      while (nodes[current] && guard++ < 40) {
        var node = nodes[current];
        if (Array.isArray(node.trips)) pathTrips = pathTrips.concat(node.trips);
        var prefix = current ? current + '/' : '';
        var nextKey = null;
        for (var i = 0; i < keys.length; i++) {
          var candidate = keys[i];
          if (candidate === current || candidate.indexOf(prefix) !== 0) continue;
          var rest = candidate.slice(prefix.length);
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

  function undergroundTrips(report, themes, plan, remaining) {
    var chosen = plan === 'easy' ? 'easy' : 'income';
    var primary = report && report[chosen];
    var fallback = report && (chosen === 'income' ? report.easy : report.income);
    var trips = extractTripsFromPlan(primary, themes);
    if (!trips.length) trips = extractTripsFromPlan(fallback, themes);
    if (typeof remaining === 'number' && remaining > 0 && trips.length > remaining) {
      trips = trips.slice(0, remaining);
    }
    return trips;
  }

  function renderLocalTrips(report) {
    solveReport = report;
    var planLabel = solvePlan === 'easy' ? '省操作优先' : '总收益优先';
    var fullTrips = undergroundTrips(report, solveThemes, solvePlan, null);
    var trips = undergroundTrips(report, solveThemes, solvePlan, solveRemaining);
    renderSolveResults(trips.map(function (trip, i) {
      return {
        order: trip.order,
        title: '第 ' + (i + 1) + ' 趟 · ' + (caveName[trip.theme] || trip.theme || '地下') +
          (trip.fromFloor ? ' · F' + trip.fromFloor : '')
      };
    }), null);
    if (trips.length) {
      var note = '本机计算完成（' + planLabel + '），共 ' + trips.length + ' 趟';
      if (typeof solveRemaining === 'number' && solveRemaining === 0) {
        note += '；今日地下通道次数已用完，此方案可供下一天参考';
      } else if (typeof solveRemaining === 'number' && solveRemaining > 0) {
        if (fullTrips.length > trips.length) {
          note += '；今日剩余 ' + solveRemaining + ' 趟，完整方案共 ' + fullTrips.length + ' 趟，已截取前 ' + trips.length + ' 趟';
        } else {
          note += '；今日剩余 ' + solveRemaining + ' 趟';
        }
      }
      setLocalStatus(note + '。');
    }
  }

  function onSolverMessage(msg) {
    if (msg && msg.type === 'pcie-catalog-result') {
      if (msg.id !== catalogJob) return;
      catalogJob = 0;
      if (msg.error || !msg.catalog || msg.catalog.error) {
        serverCatalog = null;
        catalogState = 'failed';
        renderChallengeOptions();
        return;
      }
      serverCatalog = msg.catalog;
      catalogState = 'ready';
      challengeItems = [];
      if (els.blocFlavor && !els.blocFlavor.options.length && serverCatalog.flavors) {
        serverCatalog.flavors.forEach(function (row) {
          var option = document.createElement('option');
          option.value = row.value;
          option.textContent = row.label;
          els.blocFlavor.appendChild(option);
        });
      }
      renderChallengeOptions();
      return;
    }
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
      INVALID_TARGET: '该目标不在本机数据范围内，请更新扩展后重试。',
      INVALID_BUDGET: '计算档位参数无效，请更新扩展后重试。',
      INVALID_CONTEXT: '请求上下文无效，请更新扩展后重试。',
      CANCELLED: '已取消计算。'
    };
    if (result.status === 'complete' || result.status === 'partial') {
      if (solveMode === 'underground') renderLocalTrips(result);
      else renderChallengeResult(result);
    } else {
      solveTrips = [];
      els.localResult.hidden = true;
      setLocalStatus(reasons[result.reason] || ('计算失败：' + (result.reason || '未知错误')), true);
    }
  }

  function renderChallengeResult(report) {
    var trips = serverReportTrips(report, solveLabel || '推荐');
    renderSolveResults(trips, '本机计算完成，共 ' + trips.length + ' 组推荐队。');
  }

  function normalizeServerBase(url) {
    var text = String(url || '').trim();
    if (!text) return '';
    if (!/\/$/.test(text)) text += '/';
    try {
      var parsed = new URL(text);
      if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') return '';
      return text;
    } catch (e) {
      return '';
    }
  }

  function saveServerConfig() {
    try {
      chrome.storage.local.set({
        serverUrl: serverUrl,
        serverToken: serverToken,
        solveMode: solveMode,
        solveEngineV2: solveEngine,
        ugPlan: solvePlan
      });
    } catch (e) { /* ignore */ }
  }

  function serverHeaders() {
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + serverToken };
  }

  async function initServerConfig() {
    try {
      var saved = await chrome.storage.local.get(['serverUrl', 'serverToken', 'solveMode', 'solveEngineV2', 'ugPlan', 'ugFullSim']);
      if (saved.serverUrl) serverUrl = normalizeServerBase(saved.serverUrl) || defaultServerUrl;
      if (typeof saved.serverToken === 'string') serverToken = saved.serverToken;
      if (saved.solveMode) solveMode = saved.solveMode;
      if (saved.solveEngineV2) solveEngine = saved.solveEngineV2;
      if (saved.ugPlan === 'easy' || saved.ugPlan === 'income') solvePlan = saved.ugPlan;
    } catch (e) { /* ignore */ }
    // 服务端计算暂已隐藏，始终走本机计算。
    solveEngine = 'local';
    if (els.serverUrl) els.serverUrl.value = serverUrl;
    if (els.serverToken) els.serverToken.value = serverToken;
    if (els.solveMode) els.solveMode.value = solveMode;
    if (els.solveEngine) els.solveEngine.value = solveEngine;
    if (els.ugPlan) els.ugPlan.value = solvePlan;
    if (els.ugFullSim) els.ugFullSim.checked = saved.ugFullSim === true;
    onSolveModeChange();
    loadLocalCatalog();
  }

  // Ask the local recommendation worker for the challenge catalog (bloc /
  // candy / world); the reply arrives as a pcie-catalog-result broadcast.
  // The offscreen document must exist first, or no one receives the request.
  function loadLocalCatalog() {
    catalogState = 'loading';
    catalogJob = ++catalogSerial;
    var jobId = catalogJob;
    renderChallengeOptions();
    ensureOffscreen().then(function () {
      if (jobId !== catalogJob) return;
      chrome.runtime.sendMessage({ type: 'pcie-catalog', id: jobId, boom: boomTabActive() }, function () { void chrome.runtime.lastError; });
    }).catch(function (e) {
      if (jobId !== catalogJob) return;
      catalogJob = 0;
      catalogState = 'failed';
      renderChallengeOptions();
      setLocalStatus('本机计算进程启动失败，无法加载挑战目标：' + describeError(e), true);
    });
  }

  function onServerConfigChange() {
    var nextUrl = normalizeServerBase(els.serverUrl ? els.serverUrl.value : serverUrl);
    serverUrl = nextUrl || defaultServerUrl;
    serverToken = els.serverToken ? els.serverToken.value.trim() : serverToken;
    if (els.serverUrl) els.serverUrl.value = serverUrl;
    if (els.serverToken) els.serverToken.value = serverToken;
    saveServerConfig();
    serverCatalog = null;
    if (els.serverHint) els.serverHint.textContent = '';
    loadServerCatalog();
  }

  function solveCoreCount() {
    var cores = Number(navigator.hardwareConcurrency);
    return Number.isFinite(cores) && cores >= 1 ? Math.floor(cores) : 4;
  }

  function solveThreadLimit() {
    return Math.max(1, Math.min(8, solveCoreCount()));
  }

  function autoSolveThreads() {
    // Keep the automatic default conservative: each compute worker loads its
    // own copy of the solver bundle, and too many threads on a big Box can
    // push the offscreen process out of memory.
    return Math.max(1, Math.min(4, solveThreadLimit(), Math.floor(solveCoreCount() / 2) || 1));
  }

  function solveThreadValues() {
    var max = solveThreadLimit();
    var list = [];
    [1, 2, 4, 8].forEach(function (n) { if (n <= max) list.push(n); });
    if (list.indexOf(max) === -1) list.push(max);
    list.sort(function (a, b) { return a - b; });
    return list;
  }

  function updateSolveThreadsHint() {
    if (!els.solveThreadsHint) return;
    var active = solveThreads === 'auto' ? autoSolveThreads() : Number(solveThreads);
    els.solveThreadsHint.classList.remove('warn');
    els.solveThreadsHint.textContent = '当前电脑检测到 ' + solveCoreCount() + ' 个逻辑核心，最高可选 ' +
      solveThreadLimit() + ' 线程；当前使用 ' + (active || autoSolveThreads()) + ' 线程。';
  }

  function renderSolveThreads() {
    if (!els.solveThreads) return;
    var values = solveThreadValues();
    els.solveThreads.textContent = '';
    var autoOption = document.createElement('option');
    autoOption.value = 'auto';
    autoOption.textContent = '自动（' + autoSolveThreads() + ' 线程）';
    els.solveThreads.appendChild(autoOption);
    values.forEach(function (n) {
      var option = document.createElement('option');
      option.value = String(n);
      option.textContent = n + ' 线程';
      els.solveThreads.appendChild(option);
    });
    var valid = ['auto'].concat(values.map(String));
    if (valid.indexOf(String(solveThreads)) === -1) solveThreads = 'auto';
    els.solveThreads.value = String(solveThreads);
    updateSolveThreadsHint();
  }

  async function initSolveThreads() {
    try {
      var saved = await chrome.storage.local.get({ solveThreads: 'auto' });
      if (saved && saved.solveThreads !== undefined && saved.solveThreads !== null) {
        solveThreads = String(saved.solveThreads);
      }
    } catch (e) { /* ignore */ }
    renderSolveThreads();
  }

  async function onSolveThreadsChange() {
    if (!els.solveThreads) return;
    var next = els.solveThreads.value || 'auto';
    try {
      await chrome.storage.local.set({ solveThreads: next });
      solveThreads = next;
      updateSolveThreadsHint();
    } catch (e) {
      els.solveThreads.value = String(solveThreads);
      if (els.solveThreadsHint) {
        els.solveThreadsHint.classList.add('warn');
        els.solveThreadsHint.textContent = '保存失败：' + describeError(e);
      }
    }
  }

  function onSolveModeChange() {
    solveMode = els.solveMode ? els.solveMode.value : 'underground';
    var isUnderground = solveMode === 'underground';
    if (els.ugTargets) els.ugTargets.hidden = !isUnderground;
    if (els.ugFullSim && els.ugFullSim.parentElement) els.ugFullSim.parentElement.hidden = !isUnderground;
    if (els.challengeTargets) els.challengeTargets.hidden = isUnderground;
    if (els.challengeSearch) els.challengeSearch.hidden = solveMode !== 'elite';
    if (els.blocFlavor) els.blocFlavor.hidden = solveMode !== 'bloc';
    if (!isUnderground && catalogState !== 'ready') loadLocalCatalog();
    if (isUnderground && els.caveSelects && els.caveSelects.length) initLocalSolver();
    solveEngine = 'local';
    if (els.solveEngine) els.solveEngine.value = 'local';
    syncUgPlanVisibility();
    saveServerConfig();
  }

  function onSolveEngineChange() {
    solveEngine = els.solveEngine ? els.solveEngine.value : 'server';
    syncUgPlanVisibility();
    saveServerConfig();
  }

  function syncUgPlanVisibility() {
    if (!els.ugPlanRow) return;
    // Always visible: the plan/quality choices double as the defaults for
    // the underground page panel (they share the same storage keys).
    els.ugPlanRow.hidden = false;
  }

  function onUgPlanChange() {
    if (!els.ugPlan) return;
    solvePlan = els.ugPlan.value === 'easy' ? 'easy' : 'income';
    saveServerConfig();
    if (solveReport && els.localResult && !els.localResult.hidden) renderLocalTrips(solveReport);
  }

  async function initUgQuality() {
    try {
      var saved = await chrome.storage.local.get({ ugQuality: 'quick' });
      var value = ['quick', 'standard', 'deep'].indexOf(saved.ugQuality) !== -1 ? saved.ugQuality : 'quick';
      if (els.ugQuality) els.ugQuality.value = value;
    } catch (e) { /* ignore */ }
  }

  async function onUgFullSimChange() {
    if (!els.ugFullSim) return;
    try { await chrome.storage.local.set({ ugFullSim: els.ugFullSim.checked === true }); } catch (e) { /* ignore */ }
  }

  async function onUgQualityChange() {
    if (!els.ugQuality) return;
    var value = ['quick', 'standard', 'deep'].indexOf(els.ugQuality.value) !== -1 ? els.ugQuality.value : 'quick';
    try { await chrome.storage.local.set({ ugQuality: value }); } catch (e) { /* ignore */ }
  }

  function renderChallengeOptions() {
    if (!els.challengeTarget) return;
    if (!serverCatalog) {
      els.challengeTarget.textContent = '';
      challengeItems = [];
      var placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.disabled = true;
      placeholder.textContent = catalogState === 'failed'
        ? '目标清单加载失败，请重新打开弹窗重试'
        : '目标清单加载中…';
      els.challengeTarget.appendChild(placeholder);
      return;
    }
    var modeEntry = (serverCatalog.modes || []).find(function (m) { return m.id === solveMode; });
    if (!modeEntry) return;
    var query = (els.challengeSearch && els.challengeSearch.value || '').trim().toLowerCase();
    var flavor = els.blocFlavor && els.blocFlavor.value ? els.blocFlavor.value : 'all';
    challengeItems = modeEntry.targets.filter(function (item) {
      var id = item.target && item.target.id;
      return !query || String(item.label || '').toLowerCase().indexOf(query) !== -1 ||
        String(item.group || '').toLowerCase().indexOf(query) !== -1 ||
        (id != null && String(id).indexOf(query) !== -1);
    }).map(function (item) {
      var target = item.target;
      if (solveMode === 'bloc' && typeof target === 'object') {
        target = Object.assign({}, target, { flavor: flavor });
      }
      return { label: item.label, group: item.group, target: target };
    });
    els.challengeTarget.textContent = '';
    var groups = new Map();
    challengeItems.forEach(function (item, index) {
      var key = item.group || '目标';
      if (!groups.has(key)) {
        var group = document.createElement('optgroup');
        group.label = key;
        groups.set(key, group);
        els.challengeTarget.appendChild(group);
      }
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = item.label;
      groups.get(key).appendChild(option);
    });
  }

  async function loadServerCatalog() {
    if (els.serverHint) els.serverHint.textContent = '';
    var base = normalizeServerBase(serverUrl);
    if (!base) {
      if (els.serverHint) setServerHint('服务端地址无效，请填写 HTTPS 地址。', true);
      return;
    }
    try {
      var res = await fetch(new URL('catalog', base).href, { headers: serverHeaders(), cache: 'no-store' });
      if (res.status === 401) {
        setServerHint('令牌未填写或无效，请在上方填入服务端 API 令牌。', true);
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      serverCatalog = await res.json();
      if (els.blocFlavor && !els.blocFlavor.options.length && serverCatalog.flavors) {
        serverCatalog.flavors.forEach(function (row) {
          var option = document.createElement('option');
          option.value = row.value;
          option.textContent = row.label;
          els.blocFlavor.appendChild(option);
        });
      }
      renderChallengeOptions();
      setServerHint('已连接服务端 · 规则 ' + (serverCatalog.gameVersion || '') + ' / ' + (serverCatalog.build || '') + ' · ' +
        (serverCatalog.modes || []).length + ' 类计算', false);
    } catch (e) {
      serverCatalog = null;
      setServerHint('服务端目录加载失败：' + describeError(e), true);
    }
  }

  function setServerHint(text, isError) {
    if (!els.serverHint) return;
    els.serverHint.textContent = text || '';
    els.serverHint.classList.toggle('warn', !!isError);
  }

  function planRate(plan) {
    var rate = plan && plan.selected && typeof plan.selected.rate === 'number' ? plan.selected.rate : null;
    return rate !== null && Number.isFinite(rate) ? rate : null;
  }

  function serverReportTrips(report, label) {
    var trips = [];
    var push = function (title, order, extra) {
      if (Array.isArray(order) && order.length) trips.push(Object.assign({ title: title, order: order }, extra || {}));
    };
    if (solveMode === 'underground') {
      var list = undergroundTrips(report, solveThemes, solvePlan, null);
      list.forEach(function (trip, i) {
        push('第 ' + (i + 1) + ' 趟 · ' + (caveName[trip.theme] || trip.theme || '地下'), trip.order);
      });
    } else if (solveMode === 'elite') {
      (report.plans || []).slice(0, 3).forEach(function (plan, i) {
        var rate = planRate(plan);
        var extra = rate !== null ? { rate: rate } : {};
        if (plan && typeof plan.avgWinTurns === 'number' && plan.avgWinTurns > 0) extra.avgWinTurns = plan.avgWinTurns;
        push('推荐队 ' + (i + 1) + ' · ' + label, plan.order, extra);
      });
    } else if (solveMode === 'bloc') {
      var blocPlan = (report.recommended && report.recommended.order ? report.recommended : null) ||
        (report.plans && report.plans[0] && report.plans[0].order ? report.plans[0] : null);
      var blocRate = blocPlan ? planRate(blocPlan) : null;
      push('宝可方块首领推荐队 · ' + label, blocPlan && blocPlan.order, blocRate !== null ? { rate: blocRate } : {});
    } else if (solveMode === 'candy') {
      var candyPlan = (report.recommendation && report.recommendation.order ? report.recommendation : null) ||
        (report.finalists && report.finalists[0] && report.finalists[0].order ? report.finalists[0] : null);
      var candyRate = candyPlan ? planRate(candyPlan) : null;
      push('糖果工厂推荐队 · ' + label, candyPlan && candyPlan.order, candyRate !== null ? { rate: candyRate } : {});
    } else if (solveMode === 'world') {
      if (Array.isArray(report.teams)) {
        report.teams.slice(0, 5).forEach(function (team, i) {
          var rate = planRate(team);
          push('世界首领护盾队 ' + (i + 1), team && team.order, rate !== null ? { rate: rate } : {});
        });
      } else {
        push('世界首领捕获队', report.order);
      }
    }
    return trips;
  }

  async function startServerSolve() {
    var base = normalizeServerBase(serverUrl);
    if (!base) {
      setLocalStatus('服务端地址无效，请在「服务端计算地址与令牌」填写 HTTPS 地址。', true);
      return;
    }
    if (!serverToken) {
      setLocalStatus('请先填写服务端 API 令牌（见「服务端计算地址与令牌」）。', true);
      return;
    }
    var activeThemes = [];
    if (solveMode === 'underground') {
      activeThemes = els.caveSelects.map(function (select) { return select ? select.value : ''; }).filter(Boolean);
      if (!activeThemes.length || new Set(activeThemes).size !== activeThemes.length) {
        setLocalStatus('请至少选择一个已开启的坑位，且洞窟不能重复。', true);
        return;
      }
      solveThemes = activeThemes;
    }
    if (solveMode !== 'underground' && (!serverCatalog || !challengeItems.length)) {
      await loadServerCatalog();
      if (!serverCatalog || !challengeItems.length) {
        setLocalStatus('无法获取挑战目标，请检查服务端地址与令牌。', true);
        return;
      }
    }
    var chosen = challengeItems[Number(els.challengeTarget && els.challengeTarget.value || 0)] || null;
    var body = {
      mode: solveMode,
      box: currentBox,
      quality: (els.ugQuality && els.ugQuality.value) || 'quick'
    };
    if (serverCatalog) {
      body.gameVersion = serverCatalog.gameVersion;
      body.build = serverCatalog.build;
    }
    if (solveMode === 'underground') {
      body.target = { themes: activeThemes, slots: activeThemes.length };
    } else {
      if (!chosen) {
        setLocalStatus('请选择要计算的挑战目标。', true);
        return;
      }
      body.target = chosen.target;
    }
    if (activeJobId) {
      try {
        await fetch(new URL('jobs/' + encodeURIComponent(activeJobId), base).href, {
          method: 'DELETE', headers: serverHeaders()
        });
      } catch (e) { /* ignore */ }
      activeJobId = null;
    }
    var token = ++solveJob;
    solveTrips = [];
    solveReport = null;
    resultBox = currentBox;
    els.localResult.hidden = true;
    els.solveLocal.disabled = true;
    setLocalStatus(solveMode === 'underground' ? '正在提交服务端求解…' : '正在提交「' + chosen.label + '」服务端求解…');
    try {
      var res = await fetch(new URL('plan', base).href, {
        method: 'POST', headers: serverHeaders(), body: JSON.stringify(body), cache: 'no-store'
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        var errMsg = {
          401: '服务端令牌无效，请检查「服务端计算地址与令牌」。',
          409: '游戏 / 规则版本不一致，请更新服务端规则后再试。',
          503: '服务端繁忙，请稍后重试。'
        };
        throw new Error(errMsg[res.status] || (data.message || ('服务端返回 ' + res.status)));
      }
      var report = data.report || null;
      if (!report && data.jobId) {
        activeJobId = data.jobId;
        setLocalStatus('服务端计算中…');
        var deadline = Date.now() + 180000;
        while (!report && Date.now() < deadline) {
          if (token !== solveJob) return;
          await new Promise(function (resolve) { setTimeout(resolve, 1000); });
          var poll = await fetch(new URL(data.pollUrl || ('jobs/' + data.jobId), base).href, {
            headers: serverHeaders(), cache: 'no-store'
          });
          var job = await poll.json().catch(function () { return {}; });
          if (!poll.ok) throw new Error('查询任务失败：HTTP ' + poll.status);
          if (job.progress) setLocalStateProgress(job.progress);
          if (job.status === 'complete' || job.status === 'partial') report = job.report;
          else if (job.status === 'failed' || job.status === 'cancelled') {
            throw new Error(job.error === 'RULES_MISMATCH' ? '服务端规则版本不一致。' : ('服务端计算失败：' + (job.error || '未知错误')));
          }
        }
        activeJobId = null;
        if (!report) throw new Error('服务端计算超时，请稍后重试。');
      }
      if (token !== solveJob) return;
      var label = solveMode === 'underground' ? '地下通道' : (chosen ? chosen.label : '推荐队');
      var trips = serverReportTrips(report, label);
      var note = report.status === 'partial' ? '部分行程/方案可用' : '服务端计算完成';
      var hasBorrow = trips.some(function (trip) {
        return (trip.order || []).some(function (key) { return /^(?:loan|guest):/.test(String(key)); });
      });
      renderSolveResults(trips, note + '，共 ' + trips.length + ' 组推荐队' +
        (hasBorrow ? '（含借入 / 客座成员时需自行补齐）' : '') + '。');
    } catch (e) {
      if (token === solveJob) {
        solveTrips = [];
        els.localTrips.textContent = '';
        els.localResult.hidden = true;
        setLocalStatus('服务端计算失败：' + describeError(e), true);
      }
    } finally {
      if (token === solveJob) els.solveLocal.disabled = false;
    }
  }

  function setLocalStateProgress(progress) {
    setLocalStatus('服务端计算中：' + phaseText(progress));
  }

  function startSolve() {
    if (!currentBox) return;
    if (solveEngine === 'server') startServerSolve();
    else if (solveMode === 'underground') startLocalSolve();
    else startLocalChallengeSolve();
  }

  async function startLocalChallengeSolve() {
    if (!currentBox) return;
    var chosen = challengeItems[Number(els.challengeTarget && els.challengeTarget.value)];
    if (!chosen) {
      if (catalogState !== 'ready') loadLocalCatalog();
      setLocalStatus('请先选择计算目标。', true);
      return;
    }
    if (!currentTab || typeof currentTab.id !== 'number') {
      setLocalStatus('无法读取当前游戏页，请重新打开弹窗后重试。', true);
      return;
    }
    var jobId = ++solveJob;
    solveTrips = [];
    solveReport = null;
    solveLabel = chosen.label;
    resultBox = currentBox;
    els.localResult.hidden = true;
    els.solveLocal.disabled = true;
    setLocalStatus('正在启动本机求解器…');
    try {
      await ensureOffscreen();
      if (jobId !== solveJob) return;
      var request = {
        mode: solveMode,
        box: currentBox,
        revision: Date.now(),
        target: chosen.target,
        quality: (els.ugQuality && els.ugQuality.value) || 'quick',
        night: false,
        threads: solveThreads,
        context: { simulation: true }
      };
      if (solveMode === 'bloc') {
        request.target = Object.assign({}, chosen.target, {
          flavor: (els.blocFlavor && els.blocFlavor.value) || 'all'
        });
      } else if (solveMode === 'candy') {
        request.context = {
          simulation: true,
          borrowed: [],
          todayType: chosen.target.type,
          playedToday: false
        };
      }
      chrome.runtime.sendMessage({ type: 'pcie-solve', id: jobId, boom: boomTabActive(), request: request }, function (response) {
        if (jobId !== solveJob) return;
        var err = chrome.runtime.lastError && chrome.runtime.lastError.message;
        if (!err && response && response.ok === false) err = response.error || '求解器拒绝任务';
        if (err) {
          els.solveLocal.disabled = false;
          setLocalStatus('无法连接计算进程：' + err, true);
        }
      });
    } catch (e) {
      if (jobId === solveJob) {
        els.solveLocal.disabled = false;
        setLocalStatus('启动失败：' + describeError(e), true);
      }
    }
  }

  async function runUndergroundBoxInTab(tabId, fullSim, boom) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tabId }, files: boom ? ['box.js', 'boom-box.js'] : ['box.js'] });
      var results = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: async function (opts) {
          try {
            if (!globalThis.PokeCatchBox || typeof globalThis.PokeCatchBox.undergroundBox !== 'function') {
              return { ok: false, code: 'NOT_READY' };
            }
            var save;
            if (opts.boom) {
              if (!globalThis.PokeBoomBox || typeof globalThis.PokeBoomBox.readGame !== 'function') {
                return { ok: false, code: 'NOT_READY' };
              }
              var game = await globalThis.PokeBoomBox.readGame();
              if (!game || !Array.isArray(game.mons)) return { ok: false, code: 'NO_SAVE' };
              save = globalThis.PokeBoomBox.buildSave(game);
            } else {
              var raw = localStorage.getItem(PokeCatchBox.SAVE_KEY);
              if (!raw) return { ok: false, code: 'NO_SAVE' };
              save = JSON.parse(raw);
              if (!save || !Array.isArray(save.mons)) return { ok: false, code: 'INVALID_SAVE' };
            }
            var picked = opts.full ? PokeCatchBox.pickBox(save) : PokeCatchBox.undergroundBox(save);
            var trimmed = PokeCatchBox.trimToKnown(picked, PokeCatchBox.knownIds());
            trimmed.box.game = opts.boom ? 'pokeboom' : 'pokecatch';
            return {
              ok: true, box: trimmed.box,
              excluded: opts.full ? 0 : (PokeCatchBox.pickBox(save).mons.length - trimmed.box.mons.length),
              underground: typeof PokeCatchBox.undergroundStatus === 'function' ? PokeCatchBox.undergroundStatus(save) : null
            };
          } catch (e) {
            return { ok: false, message: String((e && e.message) || e) };
          }
        },
        args: [{ full: fullSim === true, boom: boom === true }]
      });
      if (!Array.isArray(results) || !results.length) return { ok: false, message: 'NO_RESULT' };
      return results[results.length - 1].result;
    } catch (e) {
      return { ok: false, message: describeError(e) };
    }
  }

  async function startLocalSolve() {
    if (!currentBox) return;
    var selected = els.caveSelects.map(function (select) { return select ? select.value : ''; }).filter(Boolean);
    if (!selected.length) {
      setLocalStatus('请至少选择一个已开启的坑位。', true);
      return;
    }
    if (new Set(selected).size !== selected.length) {
      setLocalStatus('坑位洞窟不能重复。', true);
      return;
    }
    var themes = selected;
    if (!currentTab || typeof currentTab.id !== 'number') {
      setLocalStatus('无法读取当前游戏页，请重新打开弹窗后重试。', true);
      return;
    }
    var jobId = ++solveJob;
    solveTrips = [];
    solveThemes = themes;
    solveReport = null;
    solveRemaining = null;
    els.localResult.hidden = true;
    els.solveLocal.disabled = true;
    var fullSim = els.ugFullSim ? els.ugFullSim.checked === true : false;
    setLocalStatus('正在读取当前可出战的宝可梦…');
    try {
      var prepared = await runUndergroundBoxInTab(currentTab.id, fullSim, boomTabActive());
      if (jobId !== solveJob) return;
      if (!prepared || !prepared.ok) {
        els.solveLocal.disabled = false;
        setLocalStatus('读取当前可用宝可梦失败：' + describeError(prepared && (prepared.message || prepared.code || '未知错误')), true);
        return;
      }
      var solveBox = prepared.box;
      if (!solveBox || !solveBox.mons || !solveBox.mons.length) {
        els.solveLocal.disabled = false;
        setLocalStatus('没有可用于地下通道的宝可梦：已出战过地下通道、正在捕捉神兽、寄养 / 糖果工厂等个体已排除。', true);
        return;
      }
      var ugStatus = prepared.underground || null;
      if (fullSim) {
        // Guide-aligned full simulation: keep the Box's own Underground
        // progress and plan every bay of a fresh full day.
        var simSlots = solveBox.underground ? Number(solveBox.underground.slots) || 0 : 0;
        if (!simSlots) {
          els.solveLocal.disabled = false;
          setLocalStatus('完整模拟需要存档包含地下通道进度（坑位数量），请先在游戏中开启地下通道。', true);
          return;
        }
        if (themes.length !== simSlots) {
          els.solveLocal.disabled = false;
          setLocalStatus('完整模拟按攻略站口径使用全部 ' + simSlots + ' 个坑位：请为每个坑位选择洞窟后再计算。', true);
          return;
        }
      } else {
        solveBox.underground = Object.assign({}, solveBox.underground || {}, {
          extra: Math.max(0, themes.length - 1),
          slots: themes.length
        });
        solveRemaining = ugStatus && typeof ugStatus.remaining === 'number' ? ugStatus.remaining : null;
      }
      resultBox = solveBox;
      var excluded = prepared.excluded || 0;
      var remainText = solveRemaining !== null
        ? '今日地下通道剩余 ' + solveRemaining + ' / ' + ugStatus.maxTrips + ' 趟。'
        : '';
      setLocalStatus('正在启动本机求解器…' + remainText +
        (excluded ? '已排除 ' + excluded + ' 只已出战地下通道 / 神兽捕捉中等不可用个体。' : ''));
      await ensureOffscreen();
      if (jobId !== solveJob) return;
      chrome.runtime.sendMessage({
        type: 'pcie-solve',
        id: jobId,
        boom: boomTabActive(),
        request: {
          box: solveBox,
          revision: Date.now(),
          themes: themes,
          quality: (els.ugQuality && els.ugQuality.value) || 'quick',
          threads: solveThreads
        }
      }, function (response) {
        if (jobId !== solveJob) return;
        var err = chrome.runtime.lastError && chrome.runtime.lastError.message;
        if (!err && response && response.ok === false) err = response.error || '求解器拒绝任务';
        if (err) {
          els.solveLocal.disabled = false;
          setLocalStatus('无法连接计算进程：' + err, true);
        }
      });
    } catch (e) {
      if (jobId === solveJob) {
        els.solveLocal.disabled = false;
        setLocalStatus('启动失败：' + describeError(e), true);
      }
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
