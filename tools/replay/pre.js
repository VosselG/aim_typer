// Fake clock for the golden replay. Injected before script.js by
// tools/measure/ffserver.py (fourth argument). Nothing runs until advance() is called.
(() => {
  const FRAME_MS = 1000 / 240;
  const EPS = 1e-6;

  // Keep the real timer for yielding to the browser. Game code gets the fake one.
  const realSetTimeout = window.setTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;

  let now = 0;
  let frame = 0;
  let nextId = 1;
  let timers = [];        // { id, at, fn, args }
  let rafCallbacks = [];  // { id, fn }
  const errors = [];

  // Park-Miller generator, the same one the plan 033 measure harness uses.
  let seed = 12345;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  performance.now = () => now;

  window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    rafCallbacks.push({ id, fn });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    rafCallbacks = rafCallbacks.filter((c) => c.id !== id);
  };
  window.setTimeout = (fn, ms = 0, ...args) => {
    const id = nextId++;
    timers.push({ id, at: now + Math.max(0, Number(ms) || 0), fn, args });
    return id;
  };
  window.clearTimeout = (id) => {
    timers = timers.filter((t) => t.id !== id);
  };

  const guarded = (fn, args) => {
    try {
      fn(...args);
    } catch (error) {
      errors.push(String((error && error.stack) || error));
    }
  };

  // Runs due timers and rAF callbacks in time order. A rAF runs at each frame
  // boundary (multiples of 1000/240 ms); a timer at or before a boundary runs first.
  // After each callback, a few microtask turns let queueMicrotask work finish.
  const flush = async () => {
    for (let i = 0; i < 4; i += 1) await null;
  };

  const advance = async (ms) => {
    const target = now + Math.max(0, Number(ms) || 0);
    for (;;) {
      let next = null;
      for (const t of timers) {
        if (t.at <= target + EPS && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      }
      const frameTime = rafCallbacks.length > 0 ? (frame + 1) * FRAME_MS : Infinity;
      if (next && next.at <= frameTime + EPS) {
        timers = timers.filter((t) => t !== next);
        now = Math.max(now, next.at);
        guarded(next.fn, next.args);
        await flush();
        continue;
      }
      if (frameTime <= target + EPS) {
        frame += 1;
        now = frame * FRAME_MS;
        const callbacks = rafCallbacks;
        rafCallbacks = [];
        for (const cb of callbacks) {
          guarded(cb.fn, [now]);
          await flush();
        }
        continue;
      }
      break;
    }
    now = Math.max(now, target);
  };

  window.__fakeClock = {
    advance,
    now: () => now,
    frameMs: FRAME_MS,
    errors
  };
})();
