// Plan 034 step 2, section 7.3: compares the browser's own CSS transition on a key
// (getComputedStyle transform, read as the translation of the matrix) with the JS pop
// model (setKeyPopTarget / keyPopDistanceAt). Injected after script.js by
// tools/measure/ffserver.py. Posts the result to /__result.
//
// Sequence per key (times are document-timeline ms):
//   1. pop out to full distance, sample 400 ms
//   2. return to 0, interrupt it at 30% of its duration by popping out again, sample 400 ms
//   3. interrupt that pop-out at 30% of its duration by returning, sample 400 ms
// Each change starts its CSS transition on the next frame, so the JS model is started
// at that transition's own startTime.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const timeline = () => document.timeline.currentTime;
  const fullPop = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const durationMs = Math.max(0, Number(CONFIG.keyPopDuration) || 0) * 1000;

  const translationOf = (key) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(key).transform);
    return { x: m.m41, y: m.m42, z: m.m43 };
  };

  // Writes a pop target to the CSS path, waits for the frame where the new transition
  // starts, and starts the JS model at that transition's startTime.
  const setLog = [];
  const setPop = async (key, letter, target) => {
    const normalZ = keyGeometryByLetter.get(letter).normalZ;
    const current = parseFloat(key.style.getPropertyValue("--pop-z")) || 0;
    if (Math.abs(current - normalZ * target) < 1e-6) {
      // Already there: no transition runs, so the model just holds this value.
      setKeyPopTarget(letter, target, timeline());
      return { start: timeline(), changeAt: timeline(), frames: 0 };
    }
    const before = new Set(key.getAnimations());
    const changeAt = timeline();
    setKeyPopDistance(key, target);
    let fresh = null;
    let frames = 0;
    for (let i = 0; i < 30 && !fresh; i += 1) {
      await nextFrame();
      frames += 1;
      getComputedStyle(key).transform;
      fresh = key.getAnimations().find(
        (a) => !before.has(a) && a.transitionProperty === "transform" && a.startTime !== null
      ) || null;
    }
    if (!fresh) {
      const states = key.getAnimations().map((a) => `${a.transitionProperty}:${a.startTime}:${a.playState}`).join(",");
      throw new Error(`no CSS transition started for ${letter} -> ${target} after ${frames} frames (--pop-z=${key.style.getPropertyValue("--pop-z")}, animations=[${states}], timeline=${timeline()})`);
    }
    setKeyPopTarget(letter, target, fresh.startTime);
    setLog.push({ letter, target, changeAt: Math.round(changeAt * 10) / 10, start: Math.round(fresh.startTime * 10) / 10, frames, beforeCount: before.size });
    return { start: fresh.startTime, changeAt, frames };
  };

  // Waits until the document timeline has moved `ms` past `since`, giving up after 3 s
  // of wall time so a stalled timeline reports instead of hanging.
  const runKey = async (letter) => {
    const key = letterKeys.find((k) => k.dataset.key === letter);
    const geometry = keyGeometryByLetter.get(letter);
    const normal = { x: geometry.normalX, y: geometry.normalY, z: geometry.normalZ };
    const rest = translationOf(key);
    const initialPopZ = key.style.getPropertyValue("--pop-z");

    // Projects the CSS displacement onto the key normal, and measures the sideways residual.
    const sample = () => {
      const t = timeline();
      const now = translationOf(key);
      const d = { x: now.x - rest.x, y: now.y - rest.y, z: now.z - rest.z };
      const along = d.x * normal.x + d.y * normal.y + d.z * normal.z;
      const side = Math.hypot(
        d.x - along * normal.x,
        d.y - along * normal.y,
        d.z - along * normal.z
      );
      const model = keyPopDistanceAt(letter, t);
      return { t, css: along, model, err: Math.abs(along - model), side };
    };

    const phase = async (name, begin, extra = {}) => {
      const rows = [];
      const wall = performance.now();
      while (timeline() - begin < 400) {
        if (performance.now() - wall > 5000) throw new Error("document timeline stalled");
        rows.push(sample());
        await nextFrame();
      }
      const maxErr = Math.max(...rows.map((r) => r.err));
      const maxSideways = Math.max(...rows.map((r) => r.side));
      const every = rows.filter((_, i) => i % 6 === 0).map((r) => ({
        ms: Math.round((r.t - begin) * 10) / 10,
        css: Math.round(r.css * 1000) / 1000,
        model: Math.round(r.model * 1000) / 1000,
        err: Math.round(r.err * 1000) / 1000
      }));
      return { name, maxErr: Math.round(maxErr * 1000) / 1000, maxSideways: Math.round(maxSideways * 1000) / 1000, samples: rows.length, ...extra, rows: every };
    };

    const phases = [];

    // Samples the CSS and the model from `begin` until the document timeline reaches `end`.
    const samplePhase = async (name, begin, end, extra = {}) => {
      const rows = [];
      const wall = performance.now();
      while (timeline() < end) {
        if (performance.now() - wall > 5000) throw new Error("document timeline stalled");
        rows.push(sample());
        await nextFrame();
      }
      const maxErr = rows.length ? Math.max(...rows.map((r) => r.err)) : NaN;
      const maxSideways = rows.length ? Math.max(...rows.map((r) => r.side)) : NaN;
      const every = rows.filter((_, i) => i % 6 === 0).map((r) => ({
        ms: Math.round((r.t - begin) * 10) / 10,
        css: Math.round(r.css * 1000) / 1000,
        model: Math.round(r.model * 1000) / 1000,
        err: Math.round(r.err * 1000) / 1000
      }));
      return { name, maxErr: Math.round(maxErr * 10000) / 10000, maxSideways: Math.round(maxSideways * 10000) / 10000, samples: rows.length, ...extra, rows: every };
    };

    // 1. Pop out, sampled for 400 ms.
    const p1 = await setPop(key, letter, fullPop);
    phases.push(await samplePhase("pop out", p1.start, p1.start + 400));

    // 2. Return, interrupted at 30% of its duration by a pop out.
    const p2a = await setPop(key, letter, 0);
    const cut2 = p2a.start + 0.3 * durationMs;
    phases.push(await samplePhase("return, before interruption", p2a.start, cut2));
    const p2 = await setPop(key, letter, fullPop);

    // 3. That pop out, interrupted at 30% of its duration by a return.
    const cut3 = p2.start + 0.3 * durationMs;
    phases.push({
      ...(await samplePhase("return interrupted at 30%, pop out", p2.start, cut3)),
      interruptedAtFraction: Math.round(((p2.changeAt - p2a.start) / durationMs) * 1000) / 1000
    });
    const p3 = await setPop(key, letter, 0);
    phases.push({
      ...(await samplePhase("pop out interrupted at 30%, return", p3.start, p3.start + 400)),
      interruptedAtFraction: Math.round(((p3.changeAt - p2.start) / durationMs) * 1000) / 1000,
      changeToStartMs: Math.round((p3.start - p3.changeAt) * 10) / 10
    });

    // Put the key back at rest on both paths.
    await setPop(key, letter, 0).catch(() => {});
    await sleep(400);

    return { key: letter, normal, initialPopZ, phases, setLog: setLog.splice(0) };
  };

  // Waits for the document timeline to start. A pane that has not rendered yet has it stuck at 0.
  const startWait = performance.now();
  while (!(timeline() > 0) && performance.now() - startWait < 5000) await sleep(50);

  const stallCheck = timeline();
  await sleep(300);
  if (!(timeline() > stallCheck)) {
    const stalled = { done: true, page: "pop-check", timelineStalled: true, timeline: timeline(), w: innerWidth, h: innerHeight };
    await fetch("/__result", { method: "POST", body: JSON.stringify(stalled) });
    return;
  }

  const results = [];
  try {
    results.push(await runKey("g"));
    results.push(await runKey("q"));
  } catch (error) {
    results.push({ error: String((error && error.message) || error) });
  }

  const worst = Math.max(...results.flatMap((k) => (k.phases ? k.phases.map((p) => p.maxErr) : [Infinity])));
  const out = {
    done: true,
    page: "pop-check",
    w: innerWidth,
    h: innerHeight,
    keyPopDepth: fullPop,
    keyPopDuration: CONFIG.keyPopDuration,
    timelineMinusNow: Math.round((timeline() - performance.now()) * 1000) / 1000,
    worstErr: worst,
    results
  };
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
