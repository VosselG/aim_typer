// Plan 051 check: the bank rows push the overall number down and slide. Run with tools/measure/run.ps1 and
// tools/replay/pre.js (fake clock). It builds rows with the game's own row functions (createBankRowsForBatch,
// setBankRowText, removeBankRowPair), reads renderer.debugScoreRuns() every frame, counts WebGL draws, and reads
// the origin dot's vertices. Results are posted to /__result with done:true.
(async () => {
  const clock = window.__fakeClock;
  const yieldReal = () => new Promise((r) => window.__realSetTimeout(r, 0));
  const FRAME = clock.frameMs;
  const r6 = (v) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(6)) : v);

  CONFIG.soundEnabled = false;
  const defaults = {
    bankRowsSlideDuration: CONFIG.bankRowsSlideDuration,
    bankRowsSlideEasing: CONFIG.bankRowsSlideEasing
  };

  const consoleErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => {
    consoleErrors.push(args.map(String).join(" "));
    originalConsoleError.apply(console, args);
  };
  window.addEventListener("error", (event) => consoleErrors.push(String(event.message)));

  // Read-only wrappers: count drawArrays calls, and keep the origin dot's 6 vertices (30 floats) when written.
  let drawCalls = 0;
  let dotVerts = null;
  const proto = WebGL2RenderingContext.prototype;
  const realDrawArrays = proto.drawArrays;
  const realBufferSubData = proto.bufferSubData;
  proto.drawArrays = function (...args) {
    drawCalls += 1;
    return realDrawArrays.apply(this, args);
  };
  proto.bufferSubData = function (target, offset, data, ...rest) {
    if (target === WebGL2RenderingContext.ARRAY_BUFFER && data instanceof Float32Array && data.length === 30) {
      dotVerts = Float32Array.from(data);
    }
    return realBufferSubData.call(this, target, offset, data, ...rest);
  };

  // Fake pointer lock, as in tools/replay/replay.js (not needed for this check, kept for parity).
  let frameCount = 0;
  const frames = async (n) => {
    for (let i = 0; i < n; i += 1) {
      await clock.advance(FRAME);
      frameCount += 1;
      if (frameCount % 500 === 0) await yieldReal();
    }
  };

  // ---- Expected geometry, from CONFIG and the key layout (the same numbers the renderer uses).
  const layout = computeKeyLayout(window.innerWidth);
  const size = Math.max(1, Number(CONFIG.scoreFontSize) || 32);
  const rowSize = Math.max(1, Number(CONFIG.bankRowsFontSize) || 18);
  const lineH = 1.15 * rowSize;
  const gap = Number(CONFIG.bankRowsGap) || 0;
  const step = lineH + gap;
  const originY = Number(CONFIG.scoreBankBeatOriginY) || 0;
  const cyBase = layout.worldHeight / 2 + (Number(CONFIG.scoreOffsetY) || 0) + size / 2;
  const top0 = cyBase - size / 2;
  const row0 = top0 - 1.5 * lineH + (Number(CONFIG.bankRowsOffsetY) || 0);

  const easeFns = {
    easeOutExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
    easeOutCubic: (t) => 1 - (1 - t) ** 3,
    easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2),
    linear: (t) => t
  };

  // ---- Rows, through the game's functions.
  const owners = [];
  const addRow = (base, mult, worth) => {
    const rows = createBankRowsForBatch();
    setBankRowText(rows, "base", base);
    setBankRowText(rows, "mult", mult);
    setBankRowText(rows, "worth", worth);
    const owner = { rows };
    owners.push(owner);
    return owner;
  };
  const removeRow = (owner) => {
    owners.splice(owners.indexOf(owner), 1);
    removeBankRowPair(owner);
  };
  const clearAll = async () => {
    for (const owner of owners.splice(0)) removeBankRowPair(owner);
    await frames(480);
  };

  // ---- Reading the renderer. Runs: the number first, then per pair (base, " × ", mult, " = ", worth), newest pair first.
  const centerY = (run) => (run[2] + run[3]) / 2;
  const readState = () => {
    const runs = renderer.debugScoreRuns().runs;
    const rows = [];
    for (let k = 1; k + 4 < runs.length; k += 5) rows.push(centerY(runs[k]));
    return {
      number: centerY(runs[0]),
      rows,
      dot: dotVerts ? (dotVerts[1] + dotVerts[11]) / 2 : null
    };
  };
  // The first rebuild after a change at time t runs at the first frame boundary strictly after t.
  const boundaryAtOrBefore = (t) => Math.floor(t / FRAME + 1e-6) * FRAME;
  const startAfter = (t) => (Math.floor(t / FRAME + 1e-6) + 1) * FRAME;
  const sampleFrames = async (n) => {
    const rec = [];
    for (let i = 0; i < n; i += 1) {
      dotVerts = null;
      await clock.advance(FRAME);
      frameCount += 1;
      if (frameCount % 500 === 0) await yieldReal();
      rec.push({ t: clock.now(), ...readState() });
    }
    return rec;
  };
  // Adds the frame index k since the change (k = 0 is the first rebuild after it).
  const byK = (rec, start) => rec.map((r) => ({ k: Math.round((boundaryAtOrBefore(r.t) - start) / FRAME), ...r }));
  const at = (rec, k) => rec.find((r) => r.k === k);
  const frac = (y) => (y - cyBase) / step;
  const POINTS = [
    { k: 12, label: "0.05 s" },
    { k: 24, label: "0.1 s" },
    { k: 72, label: "0.3 s" },
    { k: 240, label: "1.0 s" }
  ];

  const out = {
    page: "row-slide-check",
    ua: navigator.userAgent,
    w: innerWidth,
    h: innerHeight,
    layout: { worldHeight: layout.worldHeight, cyBase: r6(cyBase), step: r6(step), row0: r6(row0), lineH: r6(lineH), gap, originY }
  };

  // Let the loading screen finish before the first check.
  await frames(1500);
  renderer.showDebugOriginDot(true);

  // ---- 1. Zero and one row: the number at cyBase, the row at row0, within 0.01 px.
  await clearAll();
  const zero = readState();
  addRow("11", "2", "22");
  await frames(3);
  const one = readState();
  out.zeroAndOneRow = {
    zeroRowsNumberMinusCyBase: r6(zero.number - cyBase),
    oneRowNumberMinusCyBase: r6(one.number - cyBase),
    oneRowRowMinusRow0: r6(one.rows[0] - row0),
    rowsAtZero: zero.rows.length,
    rowsAtOne: one.rows.length,
    pass: zero.rows.length === 0 && one.rows.length === 1 &&
      Math.abs(zero.number - cyBase) < 0.01 && Math.abs(one.number - cyBase) < 0.01 && Math.abs(one.rows[0] - row0) < 0.01
  };

  // ---- 2. Two rows, default CONFIG: the number slides down one step with easeOutExpo.
  const older = owners[0];
  await frames(480);
  const t2 = clock.now();
  addRow("33", "4", "132");
  const rec2 = byK(await sampleFrames(250), startAfter(t2));
  const first2 = at(rec2, 0);
  const end2 = rec2[rec2.length - 1];
  out.twoRows = {
    newerMinusOlderAtFirstFrame: r6(first2.rows[0] - first2.rows[1]),
    newerMinusOlderMaxDeviationFromStep: r6(Math.max(...rec2.map((r) => Math.abs(r.rows[0] - r.rows[1] - step)))),
    olderMaxDeviationFromRow0: r6(Math.max(...rec2.map((r) => Math.abs(r.rows[1] - row0)))),
    maxFractionOfStep: r6(Math.max(...rec2.map((r) => frac(r.number)))),
    endNumberMinusTarget: r6(end2.number - (cyBase + step)),
    points: POINTS.map((p) => {
      const measured = frac(at(rec2, p.k).number);
      const expected = easeFns.easeOutExpo(p.k / 240);
      return { at: p.label, measured: r6(measured), expected: r6(expected), diff: r6(measured - expected) };
    })
  };
  out.twoRows.pass = Math.abs(out.twoRows.endNumberMinusTarget) < 0.01 &&
    out.twoRows.maxFractionOfStep <= 1 + 1e-9 &&
    out.twoRows.newerMinusOlderMaxDeviationFromStep < 0.01 &&
    out.twoRows.olderMaxDeviationFromRow0 < 0.01 &&
    out.twoRows.points.every((p) => Math.abs(p.diff) < 0.005);

  // Origin dot: same frames as the number, offset by the beat origin (dot centre minus number minus originY).
  out.originDotDuringTwoRowSlide = {
    samplesWithDot: rec2.filter((r) => r.dot !== null).length,
    maxAbsDotMinusNumberOriginY: r6(Math.max(...rec2.filter((r) => r.dot !== null).map((r) => Math.abs(r.dot - (r.number + originY)))))
  };

  // Zero draws over 2 seconds after the slide has ended.
  await frames(480);
  const quietBefore = readState();
  drawCalls = 0;
  await frames(480);
  const quietAfter = readState();
  out.zeroDrawsAfterSlide = {
    drawArraysOver2s: drawCalls,
    numberUnchanged: quietBefore.number === quietAfter.number
  };

  // ---- 3. Removing the older of two rows: the remaining row and the number slide up one step.
  await frames(480);
  const t3 = clock.now();
  removeRow(older);
  const rec3 = byK(await sampleFrames(250), startAfter(t3));
  const start3 = row0 + step;
  out.removeOlder = {
    rowCountAlwaysOne: rec3.every((r) => r.rows.length === 1),
    firstRowMinusStartY: r6(at(rec3, 0).rows[0] - start3),
    endRowMinusRow0: r6(rec3[rec3.length - 1].rows[0] - row0),
    endNumberMinusCyBase: r6(rec3[rec3.length - 1].number - cyBase),
    points: POINTS.map((p) => {
      const moved = (start3 - at(rec3, p.k).rows[0]) / step;
      const expected = easeFns.easeOutExpo(p.k / 240);
      return { at: p.label, rowFractionMoved: r6(moved), expected: r6(expected), diff: r6(moved - expected) };
    })
  };
  out.removeOlder.pass = out.removeOlder.rowCountAlwaysOne &&
    Math.abs(out.removeOlder.firstRowMinusStartY) < 0.01 &&
    Math.abs(out.removeOlder.endRowMinusRow0) < 0.01 &&
    Math.abs(out.removeOlder.endNumberMinusCyBase) < 0.01;

  // ---- 4. A third row added in the middle of a slide: no jump, and it ends two steps down.
  await clearAll();
  addRow("11", "2", "22");
  await frames(480);
  const tn = clock.now();
  addRow("33", "4", "132");
  const seriesA = await sampleFrames(96);
  addRow("55", "6", "330");
  const seriesB = await sampleFrames(250);
  const series = seriesA.concat(seriesB);
  let maxFrameDelta = 0;
  for (let i = 1; i < series.length; i += 1) {
    maxFrameDelta = Math.max(maxFrameDelta, Math.abs(series[i].number - series[i - 1].number));
  }
  const endFour = series[series.length - 1];
  out.thirdRowMidSlide = {
    startedAt: r6(startAfter(tn)),
    maxFrameDeltaOfNumber: r6(maxFrameDelta),
    maxFrameDeltaAsFractionOfStep: r6(maxFrameDelta / step),
    endNumberMinusTwoSteps: r6(endFour.number - (cyBase + 2 * step)),
    endRowsMinusTargets: [
      r6(endFour.rows[0] - (row0 + 2 * step)),
      r6(endFour.rows[1] - (row0 + step)),
      r6(endFour.rows[2] - row0)
    ]
  };
  out.thirdRowMidSlide.pass = maxFrameDelta < step &&
    Math.abs(out.thirdRowMidSlide.endNumberMinusTwoSteps) < 0.01 &&
    out.thirdRowMidSlide.endRowsMinusTargets.every((v) => Math.abs(v) < 0.01);

  // ---- 5. Duration 0: the number and rows are at their targets in the same frame.
  CONFIG.bankRowsSlideDuration = 0;
  await clearAll();
  addRow("11", "2", "22");
  await frames(20);
  const t5 = clock.now();
  addRow("33", "4", "132");
  const rec5 = byK(await sampleFrames(3), startAfter(t5));
  const at5 = at(rec5, 0);
  out.durationZero = {
    numberMinusTwoRowTarget: r6(at5.number - (cyBase + step)),
    newerMinusTarget: r6(at5.rows[0] - (row0 + step)),
    olderMinusRow0: r6(at5.rows[1] - row0)
  };
  out.durationZero.pass = Math.abs(out.durationZero.numberMinusTwoRowTarget) < 1e-6 &&
    Math.abs(out.durationZero.newerMinusTarget) < 1e-6 &&
    Math.abs(out.durationZero.olderMinusRow0) < 1e-6;
  CONFIG.bankRowsSlideDuration = defaults.bankRowsSlideDuration;

  // One two-row slide, from settled rows; returns the frame records with k.
  const slideFrom = async () => {
    await clearAll();
    addRow("11", "2", "22");
    await frames(480);
    const t = clock.now();
    addRow("33", "4", "132");
    return byK(await sampleFrames(250), startAfter(t));
  };

  // ---- 6. The four easings, and an unknown name (which must behave like easeOutExpo).
  out.easings = [];
  for (const name of ["easeOutExpo", "easeOutCubic", "easeInOutCubic", "linear", "not-a-curve"]) {
    CONFIG.bankRowsSlideEasing = name;
    const rec = await slideFrom();
    const ease = easeFns[name] || easeFns.easeOutExpo;
    const points = POINTS.map((p) => {
      const measured = frac(at(rec, p.k).number);
      const expected = ease(p.k / 240);
      return { at: p.label, measured: r6(measured), expected: r6(expected), diff: r6(measured - expected) };
    });
    const endErr = rec[rec.length - 1].number - (cyBase + step);
    out.easings.push({
      name,
      endNumberMinusTarget: r6(endErr),
      points,
      pass: Math.abs(endErr) < 0.01 && points.every((p) => Math.abs(p.diff) < 1e-6)
    });
  }
  CONFIG.bankRowsSlideEasing = defaults.bankRowsSlideEasing;

  // ---- 7. Invalid durations behave like 1 second.
  out.invalidDurations = [];
  for (const value of [-1, "abc"]) {
    CONFIG.bankRowsSlideDuration = value;
    const rec = await slideFrom();
    const at72 = frac(at(rec, 72).number);
    const at239 = frac(at(rec, 239).number);
    const at240 = frac(at(rec, 240).number);
    out.invalidDurations.push({
      value: String(value),
      at0_3s: r6(at72),
      expectedAt0_3s: r6(easeFns.easeOutExpo(0.3)),
      at239: r6(at239),
      at240: r6(at240),
      pass: Math.abs(at72 - easeFns.easeOutExpo(0.3)) < 1e-6 && Math.abs(at240 - 1) < 1e-6 && at239 < 1
    });
  }
  CONFIG.bankRowsSlideDuration = defaults.bankRowsSlideDuration;

  // ---- Tidy up: origin dot off, rows removed, state back to defaults.
  renderer.showDebugOriginDot(false);
  await clearAll();
  proto.drawArrays = realDrawArrays;
  proto.bufferSubData = realBufferSubData;
  console.error = originalConsoleError;

  out.consoleErrors = consoleErrors;
  out.clockErrors = clock.errors.slice();
  out.allPass = out.zeroAndOneRow.pass && out.twoRows.pass && out.removeOlder.pass &&
    out.thirdRowMidSlide.pass && out.durationZero.pass &&
    out.easings.every((e) => e.pass) && out.invalidDurations.every((d) => d.pass) &&
    out.zeroDrawsAfterSlide.drawArraysOver2s === 0 && consoleErrors.length === 0 && clock.errors.length === 0;
  out.done = true;
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
