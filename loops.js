(function (root) {
  'use strict';

  const IS_BOOM = /(^|\.)pokeboom-online\.club$/i.test(location.hostname);
  const ACTION_TIMEOUT = IS_BOOM ? 9000 : 1800;
  const REGION_TIMEOUT = IS_BOOM ? 9000 : 2500;
  const MAP_TIMEOUT = IS_BOOM ? 9000 : 4500;

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function q(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function qa(selector, scope) {
    return Array.from((scope || document).querySelectorAll(selector));
  }

  async function waitFor(fn, timeout, step) {
    const deadline = Date.now() + (timeout || 1000);
    const pause = step || 40;
    while (Date.now() < deadline) {
      try {
        if (fn()) return true;
      } catch (e) { /* ignore */ }
      await sleep(pause);
    }
    try {
      return !!fn();
    } catch (e) {
      return false;
    }
  }

  function modalOpen() {
    return !!q('#modal-root.open');
  }

  function mapOpen() {
    return !!q('#screen-map.active');
  }

  function mapRoot() {
    return q('#screen-map.active #map-root') || (mapOpen() ? q('#map-root') : null);
  }

  function regionTabs(scope) {
    return qa('.rg.open[data-rg]', scope || mapRoot() || document);
  }

  function activeRegionKey() {
    const scope = mapRoot() || document;
    const active = q('.rg.open.active[data-rg]', scope) || q('[data-rg].active', scope);
    if (active) return active.dataset.rg;
    const activeTab = q('#tabs [data-screen="map"].active', scope) || q('.rg.open.active', scope);
    return activeTab ? activeTab.dataset.rg || null : null;
  }

  function findLoop(scope, key) {
    return qa('.pg-loop[data-loop], [data-loop]', scope).find(el => el.dataset.loop === key) || null;
  }

  function activeLoops(scope) {
    return qa('.pg-loop.on[data-loop], [data-loop].on', scope);
  }

  function activeLoopAll(scope) {
    return q('.pg-loop-all.on[data-loop-all], [data-loop-all].on', scope);
  }

  async function openMap() {
    if (mapOpen()) {
      await waitFor(() => regionTabs().length > 0 || !!q('.map-head', mapRoot() || document), MAP_TIMEOUT, 50);
      return { ok: true };
    }
    if (modalOpen()) return { ok: false, reason: '请先关闭当前弹窗，再关闭循环' };

    // Poke'Boom exposes the progress map as a regular tab.
    const mapTab = q('#tabs [data-screen="map"]');
    if (mapTab && !mapTab.hidden) {
      mapTab.click();
      if (await waitFor(mapOpen, MAP_TIMEOUT, 50)) {
        await waitFor(() => regionTabs().length > 0 || !!q('.map-head', mapRoot() || document), MAP_TIMEOUT, 50);
        await sleep(80);
        return { ok: true };
      }
    }

    // PokeCatch opens the map from the adventure screen's chapter button.
    const advTab = q('#tabs [data-screen="adventure"]');
    if (!q('#screen-adventure.active')) {
      if (!advTab) return { ok: false, reason: '未找到冒险入口' };
      advTab.click();
      if (!(await waitFor(() => !!q('#screen-adventure.active'), MAP_TIMEOUT, 50))) {
        return { ok: false, reason: '未能打开冒险页面' };
      }
    }
    const chapterBtn = q('#chapter-btn') || q('#side-chapter');
    if (!chapterBtn) return { ok: false, reason: '未找到章节地图入口' };
    chapterBtn.click();
    if (!(await waitFor(mapOpen, MAP_TIMEOUT, 50))) {
      return { ok: false, reason: '未能打开冒险地图，请先返回普通冒险界面后重试' };
    }
    await waitFor(() => regionTabs().length > 0 || !!q('.map-head', mapRoot() || document), MAP_TIMEOUT, 50);
    await sleep(100);
    return { ok: true };
  }

  async function ensureRegion(key) {
    if (!key) return !!mapRoot();
    if (activeRegionKey() === key) return true;
    const root = mapRoot();
    if (!root) return false;
    const tab = regionTabs(root).find(el => el.dataset.rg === key);
    if (!tab) return false;
    tab.click();
    const ok = await waitFor(() => activeRegionKey() === key && !!mapRoot(), REGION_TIMEOUT, 50);
    if (ok) await sleep(IS_BOOM ? 80 : 40);
    return ok;
  }

  async function closeRegion(key) {
    let closed = 0;
    if (!(await ensureRegion(key))) return { ok: false, closed: closed, reason: '切换地区失败' };
    let guard = 0;
    while (guard++ < 120) {
      const root = mapRoot();
      if (!root || activeRegionKey() !== key) break;
      if (q('[aria-busy]', root)) {
        await waitFor(() => !q('[aria-busy]', mapRoot() || document), ACTION_TIMEOUT, 50);
        continue;
      }
      const loops = activeLoops(root);
      if (!loops.length) break;
      const all = activeLoopAll(root);
      if (all) {
        const before = loops.length;
        const oldAll = all;
        all.click();
        const ok = await waitFor(() => {
          const rr = mapRoot();
          if (!rr) return true;
          if (IS_BOOM && oldAll.isConnected) return false;
          return activeLoops(rr).length === 0;
        }, ACTION_TIMEOUT, 60);
        if (!ok) return { ok: false, closed: closed, reason: '关闭本地区循环失败' };
        closed += before;
        await sleep(IS_BOOM ? 80 : 40);
        continue;
      }
      const node = loops[0];
      const loopKey = node.dataset.loop;
      node.click();
      const ok = await waitFor(() => {
        const rr = mapRoot();
        if (!rr) return true;
        if (IS_BOOM) {
          if (node.isConnected) return false;
          const fresh = findLoop(rr, loopKey);
          return !fresh || !fresh.classList.contains('on');
        }
        if (q('[aria-busy]', rr)) return false;
        const fresh = findLoop(rr, loopKey);
        return !fresh || !fresh.classList.contains('on');
      }, ACTION_TIMEOUT, IS_BOOM ? 60 : 40);
      if (!ok) return { ok: false, closed: closed, reason: '关闭循环失败' };
      closed++;
      await sleep(IS_BOOM ? 80 : 30);
    }
    return { ok: true, closed: closed };
  }

  async function closeAllLoops() {
    const opened = await openMap();
    if (!opened.ok) return { ok: false, closed: 0, reason: opened.reason };
    const ready = await waitFor(() => regionTabs().length > 0 || !!q('.mp-list', mapRoot() || document), MAP_TIMEOUT, 50);
    if (!ready) return { ok: false, closed: 0, reason: '未找到章节循环开关' };
    await sleep(80);

    const keys = regionTabs().map(el => el.dataset.rg).filter(Boolean);
    const initialKey = activeRegionKey();
    let closed = 0;
    const failed = [];
    if (!keys.length) {
      const res = await closeRegion(initialKey);
      closed += res.closed || 0;
      if (!res.ok) failed.push(res.reason || '关闭循环失败');
    } else {
      for (const key of keys) {
        const res = await closeRegion(key);
        closed += res.closed || 0;
        if (!res.ok) failed.push(res.reason || key);
      }
    }
    if (initialKey && keys.includes(initialKey) && activeRegionKey() !== initialKey) {
      await ensureRegion(initialKey);
    }
    if (failed.length && !closed) {
      return { ok: false, closed: closed, reason: failed[0] };
    }
    return { ok: true, closed: closed, failed: failed.length ? failed : undefined };
  }

  root.PokeCatchLoops = {
    closeAllLoops: closeAllLoops,
    openMap: openMap,
    isMapOpen: mapOpen
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
