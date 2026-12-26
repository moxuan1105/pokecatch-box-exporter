(function () {
  'use strict';
  if (window.__pcieBgRunHook) return;

  function isGamePath() {
    try {
      var p = location.pathname;
      return p === '/' || p === '/index.html';
    } catch (e) {
      return false;
    }
  }
  if (!isGamePath()) return;

  var root = window;
  var nativeSetTimeout = root.setTimeout;
  var nativeClearTimeout = root.clearTimeout;
  var nativeSetInterval = root.setInterval;
  var nativeClearInterval = root.clearInterval;
  var nativeRAF = root.requestAnimationFrame;
  var nativeCancelRAF = root.cancelAnimationFrame;
  var nativePerfNow = root.performance && root.performance.now
    ? root.performance.now.bind(root.performance)
    : function () { return Date.now(); };

  var hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
  var visDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
  var animFinishedDesc = root.Animation && Object.getOwnPropertyDescriptor(root.Animation.prototype, 'finished');
  var elementProto = root.Element && root.Element.prototype;
  var nativeAnimate = elementProto && elementProto.animate;

  var enabled = false;
  var bridgeReady = false;
  var connectSent = false;
  var timerEntries = new Map();
  var nextTimerId = -1;

  var rafCallbacks = new Map();
  var rafTickerId = null;
  var nextRafHandle = -1000000000;
  var pendingAnims = new Set();

  function nativeIsHidden() {
    try {
      return hiddenDesc && hiddenDesc.get ? !!hiddenDesc.get.call(document) : false;
    } catch (e) {
      return false;
    }
  }

  function reportError(err) {
    try {
      nativeSetTimeout.call(root, function () { throw err; }, 0);
    } catch (e) {
      try { console.error(err); } catch (e2) { /* ignore */ }
    }
  }

  // Timers run in the extension service worker: the page CSP forbids
  // blob:/data: workers (worker-src 'self') and background tabs throttle
  // their own timers, so the service worker is the only reliable clock.
  function postBridge(msg) {
    try {
      msg.__pcieBgRun = true;
      window.postMessage(msg, '*');
      return true;
    } catch (e) {
      return false;
    }
  }

  function requestBridge() {
    if (connectSent) return;
    connectSent = true;
    postBridge({ type: 'connect' });
  }

  function scheduleTimer(fn, ms, args, kind, interval) {
    if (!bridgeReady) return null;
    var value = Number(ms);
    if (!isFinite(value) || value < 0) value = 0;
    if (value > 2147483647) value = 2147483647;
    var id = nextTimerId--;
    timerEntries.set(id, { kind: kind, fn: fn, args: args || [], ms: value, interval: !!interval });
    if (!postBridge({ type: 'schedule', id: id, ms: value, interval: !!interval })) {
      timerEntries.delete(id);
      return null;
    }
    return id;
  }

  function clearTimer(id) {
    if (!timerEntries.has(id)) return false;
    timerEntries.delete(id);
    postBridge({ type: 'clear', id: id });
    if (id === rafTickerId) rafTickerId = null;
    return true;
  }

  function onTick(data) {
    var entry = timerEntries.get(data.id);
    if (!entry) return;
    if (entry.kind === 'timeout') timerEntries.delete(data.id);
    if (entry.kind === 'raf') {
      flushRaf();
      return;
    }
    try {
      entry.fn.apply(root, entry.args || []);
    } catch (err) {
      reportError(err);
    }
  }

  function ensureRafTicker() {
    if (rafTickerId != null && timerEntries.has(rafTickerId)) return;
    rafTickerId = scheduleTimer(null, 16, [], 'raf', true);
  }

  function flushRaf() {
    if (!rafCallbacks.size) {
      if (rafTickerId != null) {
        clearTimer(rafTickerId);
        rafTickerId = null;
      }
      return;
    }
    var list = [];
    rafCallbacks.forEach(function (cb, id) { list.push([id, cb]); });
    rafCallbacks.clear();
    var ts = nativePerfNow();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i][1].call(root, ts);
      } catch (err) {
        reportError(err);
      }
    }
    if (!rafCallbacks.size && rafTickerId != null) {
      clearTimer(rafTickerId);
      rafTickerId = null;
    }
  }

  var setTimeoutProxy = new Proxy(nativeSetTimeout, {
    apply: function (target, thisArg, args) {
      if (!enabled) return Reflect.apply(target, root, args);
      var fn = args[0];
      var delay = Number(args[1]);
      if (typeof fn !== 'function') return Reflect.apply(target, root, args);
      var extra = args.length > 2 ? Array.prototype.slice.call(args, 2) : [];
      var id = scheduleTimer(fn, isFinite(delay) && delay > 0 ? delay : 0, extra, 'timeout', false);
      if (id == null) return Reflect.apply(target, root, args);
      return id;
    }
  });

  var setIntervalProxy = new Proxy(nativeSetInterval, {
    apply: function (target, thisArg, args) {
      if (!enabled) return Reflect.apply(target, root, args);
      var fn = args[0];
      var delay = Number(args[1]);
      if (typeof fn !== 'function') return Reflect.apply(target, root, args);
      var extra = args.length > 2 ? Array.prototype.slice.call(args, 2) : [];
      var id = scheduleTimer(fn, isFinite(delay) && delay > 0 ? delay : 0, extra, 'interval', true);
      if (id == null) return Reflect.apply(target, root, args);
      return id;
    }
  });

  function clearTimerApply(target, thisArg, args) {
    var id = args[0];
    if (typeof id === 'number' && id < 0 && timerEntries.has(id)) {
      clearTimer(id);
      return;
    }
    Reflect.apply(target, root, args);
  }

  var clearTimeoutProxy = new Proxy(nativeClearTimeout, { apply: clearTimerApply });
  var clearIntervalProxy = new Proxy(nativeClearInterval, { apply: clearTimerApply });

  var rafProxy = new Proxy(nativeRAF, {
    apply: function (target, thisArg, args) {
      var cb = args[0];
      if (!enabled || typeof cb !== 'function' || !bridgeReady) {
        return Reflect.apply(target, root, [cb]);
      }
      var id = nextRafHandle--;
      rafCallbacks.set(id, cb);
      ensureRafTicker();
      return id;
    }
  });

  var cancelRafProxy = new Proxy(nativeCancelRAF, {
    apply: function (target, thisArg, args) {
      var id = args[0];
      if (typeof id === 'number' && id <= -1000000000) {
        rafCallbacks.delete(id);
        if (!rafCallbacks.size && rafTickerId != null) {
          clearTimer(rafTickerId);
          rafTickerId = null;
        }
        return;
      }
      Reflect.apply(target, root, args);
    }
  });

  function animationMs(options) {
    var duration = 0;
    var delay = 0;
    var iterations = 1;
    if (typeof options === 'number') {
      duration = options;
    } else if (options && typeof options === 'object') {
      duration = Number(options.duration);
      delay = Number(options.delay) || 0;
      if (options.iterations != null) iterations = Number(options.iterations);
    }
    if (!isFinite(duration) || duration < 0) duration = 0;
    if (!isFinite(delay) || delay < 0) delay = 0;
    if (iterations === Infinity) return null;
    if (!isFinite(iterations) || iterations < 1) iterations = 1;
    return Math.min(2147483647, Math.round(delay + duration * iterations) + 60);
  }

  function makeFinishEvent(anim) {
    var ct = null;
    try { ct = anim.currentTime; } catch (e) { /* ignore */ }
    try {
      if (typeof root.AnimationPlaybackEvent === 'function') {
        return new root.AnimationPlaybackEvent('finish', { currentTime: ct, timelineTime: null });
      }
    } catch (e) { /* fall through */ }
    var ev = new Event('finish');
    try { Object.defineProperty(ev, 'currentTime', { value: ct, enumerable: true }); } catch (e) { /* ignore */ }
    return ev;
  }

  // Moves a frozen (hidden-tab) animation to its end state. In background tabs the
  // document timeline is frozen, so native animations never advance, their `finished`
  // promise never settles and their `finish` event is never dispatched. Calling
  // finish() resolves the native promise; we invoke the `onfinish` handler ourselves
  // because the browser only dispatches the event during a rendering update.
  function completeAnimation(anim) {
    var state = '';
    try { state = anim.playState; } catch (e) { return false; }
    if (state !== 'running') return false;
    var handler = null;
    try { handler = anim.onfinish; } catch (e) { /* ignore */ }
    if (typeof handler === 'function') {
      try { anim.onfinish = null; } catch (e) { /* ignore */ }
    }
    var finished = false;
    try {
      anim.finish();
      finished = true;
    } catch (e) {
      try {
        var timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
        if (timing && isFinite(timing.endTime)) {
          anim.currentTime = timing.endTime;
          finished = true;
        }
      } catch (e2) { /* ignore */ }
    }
    if (!finished) return false;
    if (typeof handler === 'function') {
      try {
        handler.call(anim, makeFinishEvent(anim));
      } catch (err) {
        reportError(err);
      }
    }
    return true;
  }

  function finishRunningAnimations() {
    var list;
    try {
      list = document.getAnimations ? document.getAnimations() : [];
    } catch (e) {
      return;
    }
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      try {
        var timing = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
        if (timing && timing.iterations === Infinity) continue;
        completeAnimation(a);
      } catch (e) { /* ignore */ }
    }
  }

  function cancelPendingAnimations() {
    pendingAnims.forEach(function (entry) {
      if (entry.timer != null) {
        clearTimer(entry.timer);
        entry.timer = null;
      }
      entry.done = true;
    });
    pendingAnims.clear();
  }

  function trackAnimation(anim, options) {
    if (!anim || typeof anim !== 'object') return;
    if (!animFinishedDesc || !animFinishedDesc.get) return;
    var ms = animationMs(options);
    if (ms == null) return;
    var entry = { timer: null, done: false };
    var settle = function () {
      if (entry.done) return;
      entry.done = true;
      if (entry.timer != null) {
        clearTimer(entry.timer);
        entry.timer = null;
      }
      pendingAnims.delete(entry);
    };
    entry.timer = scheduleTimer(function () {
      entry.timer = null;
      if (entry.done) return;
      try { completeAnimation(anim); } catch (e) { /* ignore */ }
      settle();
    }, ms, [], 'timeout', false);
    if (entry.timer == null) return;
    pendingAnims.add(entry);
    try {
      animFinishedDesc.get.call(anim).then(settle, settle);
    } catch (e) {
      settle();
    }
  }

  var animateProxy = null;
  if (nativeAnimate && animFinishedDesc && animFinishedDesc.get) {
    animateProxy = new Proxy(nativeAnimate, {
      apply: function (target, thisArg, args) {
        var anim = Reflect.apply(target, thisArg, args);
        if (enabled && anim) {
          try { trackAnimation(anim, args[1]); } catch (e) { /* ignore */ }
        }
        return anim;
      }
    });
  }

  function installVisibilitySpoof() {
    try {
      if (hiddenDesc && typeof hiddenDesc.get === 'function') {
        Object.defineProperty(Document.prototype, 'hidden', {
          configurable: true,
          enumerable: hiddenDesc.enumerable,
          get: function () {
            if (enabled) return false;
            try { return hiddenDesc.get.call(this); } catch (e) { return false; }
          }
        });
      }
    } catch (e) { /* ignore */ }
    try {
      if (visDesc && typeof visDesc.get === 'function') {
        Object.defineProperty(Document.prototype, 'visibilityState', {
          configurable: true,
          enumerable: visDesc.enumerable,
          get: function () {
            if (enabled) return 'visible';
            try { return visDesc.get.call(this); } catch (e) { return 'visible'; }
          }
        });
      }
    } catch (e) { /* ignore */ }
  }

  function installTimerWrappers() {
    try { root.setTimeout = setTimeoutProxy; } catch (e) { /* ignore */ }
    try { root.setInterval = setIntervalProxy; } catch (e) { /* ignore */ }
    try { root.clearTimeout = clearTimeoutProxy; } catch (e) { /* ignore */ }
    try { root.clearInterval = clearIntervalProxy; } catch (e) { /* ignore */ }
    try { root.requestAnimationFrame = rafProxy; } catch (e) { /* ignore */ }
    try { root.cancelAnimationFrame = cancelRafProxy; } catch (e) { /* ignore */ }
    if (animateProxy && elementProto) {
      try { elementProto.animate = animateProxy; } catch (e) { /* ignore */ }
    }
  }

  function readFlagFromDom() {
    try {
      return !!(document.documentElement && document.documentElement.dataset &&
        document.documentElement.dataset.pcieBgRun === '1');
    } catch (e) {
      return false;
    }
  }

  function notifyVisibility() {
    try { document.dispatchEvent(new Event('visibilitychange')); } catch (e) { /* ignore */ }
  }

  function setEnabled(next) {
    next = !!next;
    if (next === enabled) return;
    var wasHidden = nativeIsHidden();
    enabled = next;
    if (!enabled) {
      cancelPendingAnimations();
      return;
    }
    if (wasHidden) {
      finishRunningAnimations();
      notifyVisibility();
    }
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.__pcieBgRun !== true) return;
    if (data.type === 'tick') {
      onTick(data);
    } else if (data.type === 'transport') {
      if (data.status === 'ready') {
        var wasReady = bridgeReady;
        bridgeReady = true;
        connectSent = true;
        if (!wasReady) {
          // Re-arm every pending timer after a reconnect.
          timerEntries.forEach(function (entry, id) {
            postBridge({ type: 'schedule', id: id, ms: entry.ms, interval: entry.interval });
          });
        }
      } else if (data.status === 'failed') {
        bridgeReady = false;
        connectSent = false;
      }
    }
  });

  installVisibilitySpoof();
  installTimerWrappers();
  enabled = readFlagFromDom();
  requestBridge();

  root.__pcieBgRunHook = {
    version: 4,
    get enabled() { return enabled; },
    get workerReady() { return bridgeReady; },
    get transport() { return bridgeReady ? 'bridge' : 'none'; }
  };

  var lastTimeline = null;
  var frozenTicks = 0;
  try {
    nativeSetInterval.call(root, function () {
      setEnabled(readFlagFromDom());
      if (!enabled) {
        lastTimeline = null;
        frozenTicks = 0;
        return;
      }
      var timelineTime = 0;
      try {
        timelineTime = document.timeline ? document.timeline.currentTime : 0;
      } catch (e) { /* ignore */ }
      if (timelineTime == null) timelineTime = 0;
      if (timelineTime === lastTimeline) {
        frozenTicks++;
        if (frozenTicks >= 2) {
          finishRunningAnimations();
          if (nativeIsHidden()) notifyVisibility();
        }
      } else {
        lastTimeline = timelineTime;
        frozenTicks = 0;
      }
    }, 250);
  } catch (e) { /* ignore */ }
})();
