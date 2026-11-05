// Fake clock for the golden replay. Injected before script.js by
// tools/measure/ffserver.py (fourth argument). Nothing runs until advance() is called.
//
// Time model (fixed, and independent of what anyone requests):
// - Frame boundaries are the fixed points k * FRAME_MS of absolute fake time, for every integer k >= 1.
//   They exist whether or not a frame was requested.
// - A requestAnimationFrame made at fake time t runs at the first boundary strictly after t. A request made
//   within BOUNDARY_EPS ms of a boundary counts as made on that boundary, so it runs at the next one. This is
//   the only rule for rAF; there is no other place where a frame time is chosen.
// - A timer runs at exactly its due time. A timer due at or before a boundary runs before that boundary's
//   rAF callbacks. Timers due at the same time run in the order they were set.
// - Fake time never moves backwards: every step sets now to the later of the current time and the step's time.
(() => {
  const FRAME_MS = 1000 / 240;
  const EPS = 1e-6;
  const BOUNDARY_EPS = 1e-6;

  // Keep the real timer for yielding to the browser. Game code gets the fake one.
  const realSetTimeout = window.setTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;

  let now = 0;
  let nextId = 1;
  let timers = [];        // { id, at, fn, args }
  let rafCallbacks = [];  // { id, k, fn }: k is the boundary index the callback runs at
  const errors = [];

  // Park-Miller generator, the same one the plan 033 measure harness uses.
  let seed = 12345;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  performance.now = () => now;

  // The first boundary strictly after time t (see the comment at the top).
  const boundaryAfter = (t) => Math.floor((t + BOUNDARY_EPS) / FRAME_MS) + 1;

  window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    rafCallbacks.push({ id, k: boundaryAfter(now), fn });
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

  // After each callback, a few microtask turns let queueMicrotask work finish.
  const flush = async () => {
    for (let i = 0; i < 4; i += 1) await null;
  };

  // Runs everything due up to the target time, in time order (see the comment at the top).
  const advance = async (ms) => {
    const target = now + Math.max(0, Number(ms) || 0);
    for (;;) {
      let nextTimer = null;
      for (const t of timers) {
        if (t.at <= target + EPS && (!nextTimer || t.at < nextTimer.at || (t.at === nextTimer.at && t.id < nextTimer.id))) {
          nextTimer = t;
        }
      }
      let frameK = Infinity;
      for (const c of rafCallbacks) {
        if (c.k < frameK) frameK = c.k;
      }
      const frameTime = frameK === Infinity ? Infinity : frameK * FRAME_MS;

      if (nextTimer && nextTimer.at <= frameTime + EPS) {
        timers = timers.filter((t) => t !== nextTimer);
        now = Math.max(now, nextTimer.at);
        guarded(nextTimer.fn, nextTimer.args);
        await flush();
        continue;
      }
      if (frameTime <= target + EPS) {
        now = Math.max(now, frameTime);
        // Only the callbacks for this boundary. Any requested while they run go to later boundaries.
        const due = rafCallbacks.filter((c) => c.k === frameK);
        rafCallbacks = rafCallbacks.filter((c) => c.k !== frameK);
        for (const cb of due) {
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
