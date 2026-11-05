// Plan 035 check: the equation's base counts up with the eaten fraction of its line (WebGL only).
// Run through tools/measure/run.ps1 with an explicit -Harness, and -Pre tools/measure/console_capture.js.
// Builds stacks through the game's own functions (as harness.js does), samples the equation rows every
// animation frame while they are eaten, and posts the per-line numbers. It changes no game state beyond
// the CONFIG values it sets for its own scenarios, and restores them.
(async () => {
  // The same page is loaded again inside the 700 px iframe below; only the top page runs the checks.
  if (window.top !== window) return;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { done: true, page: "base-countup-check", kind: null, scenarios: {}, raw: null };
  const errorsOf = (win) => (win.__consoleLog || []).filter((e) => e.kind === "error" || e.kind === "uncaught" || e.kind === "rejection").map((e) => e.text);
  const warnsOf = (win) => (win.__consoleLog || []).filter((e) => e.kind === "warn").map((e) => e.text);
  const post = (o) => fetch("/__result", { method: "POST", body: JSON.stringify(o) });

  try {
    await wait(2500);
    out.kind = renderer.kind;
    if (renderer.kind !== "webgl") throw new Error("renderer is not webgl");
    setAimTyperAimLerp(false);

    const letters = [...keyGeometryByLetter.keys()];
    const dir = (l) => {
      const m = keyGeometryByLetter.get(l).hitModel;
      const dx = m.cx, dy = m.cy, dz = m.cz - CONFIG.perspective;
      const len = Math.hypot(dx, dy, dz);
      return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
    };

    // Lines are committed as the harness does; `finishFirst` clears what is already being eaten.
    function buildLines(list, finishFirst) {
      if (finishFirst) {
        finishAllWordBankTransfersImmediately();
        pendingWordPoints = 0;
        clearCommittedWordArcs();
      }
      for (const item of list) {
        const A = dir(item.a), B = dir(item.b);
        lineStartYaw = A.yaw; lineStartPitch = A.pitch; lineEndYaw = B.yaw; lineEndPitch = B.pitch;
        renderStraightLineArc(false);
        lineState = LINE_STATE.LANDED;
        landedLinePoints = item.pts;
        commitLandedStrokeToCurrentWord();
      }
      lineState = LINE_STATE.IDLE;
    }

    // Samples every animation frame until the batches and their drains have finished.
    function sampleUntilDone(batches, limitMs) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const series = batches.map((b) => ({
          batch: b,
          rows: b.rows,
          entries: b.entries.map((e) => ({ basePoints: e.basePoints, lineDegrees: e.lineDegrees })),
          samples: []
        }));
        const step = () => {
          const now = performance.now();
          const runs = renderer.debugScoreRuns().runs;
          series.forEach((s) => {
            const live = wordBankTransfers.includes(s.batch);
            const cur = live ? s.batch.entries.findIndex((e) => e && !e.complete) : -1;
            const prog = live ? s.batch.entries.map((_, i) => sequentialWordBankEntryProgress(s.batch, i)) : null;
            const pulses = {};
            ["base", "mult", "worth", "stack"].forEach((p) => {
              const q = s.rows.handle.pulses[p];
              pulses[p] = q ? { start: q.start, running: now - q.start < q.inMs + q.outMs } : null;
            });
            s.samples.push({
              t: Math.round(now - t0), cur, prog,
              base: s.rows.baseText, mult: s.rows.multText, worth: s.rows.worthText, stack: s.rows.stackText,
              runs, pulses
            });
          });
          const idle = batches.every((b) => !wordBankTransfers.includes(b)) && scoreDrains.length === 0;
          if ((idle && now - t0 > 300) || now - t0 > limitMs) resolve(series);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }

    // Per-line numbers for one batch.
    function lineMetrics(s, decimals) {
      const perLine = s.entries.map((e, i) => ({
        line: i, basePoints: e.basePoints, lineDegrees: e.lineDegrees, frames: 0, monotonic: true,
        firstBase: null, lastBase: null, maxDiff: 0, maxFracDiff: 0
      }));
      let prev = null, prevCur = -2;
      s.samples.forEach((sm) => {
        if (sm.cur < 0) return;
        const L = perLine[sm.cur];
        const base = parseFloat(sm.base);
        L.frames += 1;
        if (L.firstBase === null) L.firstBase = base;
        if (sm.cur === prevCur && prev !== null && base < prev - 1e-9) L.monotonic = false;
        const prog = sm.prog[sm.cur];
        L.maxDiff = Math.max(L.maxDiff, Math.abs(base - L.basePoints * prog));
        if (L.basePoints > 0) L.maxFracDiff = Math.max(L.maxFracDiff, Math.abs(base / L.basePoints - prog));
        L.lastBase = base;
        prev = base;
        prevCur = sm.cur;
      });
      const afterLast = s.samples.filter((sm) => sm.cur < 0).map((sm) => sm.base);
      const distinctAfter = [...new Set(afterLast)];
      const worthPulses = new Set(s.samples.map((sm) => sm.pulses.worth && sm.pulses.worth.start).filter((x) => x !== null && x !== undefined));
      const finalLine = s.entries.length ? s.entries[s.entries.length - 1] : null;
      return {
        step: Math.pow(10, -decimals),
        lines: perLine,
        resetAfterLine: perLine.map((L, i) => (i + 1 < perLine.length ? perLine[i + 1].firstBase : null)),
        afterLastDistinctBase: distinctAfter,
        afterLastFullExpected: finalLine ? Number(finalLine.basePoints).toFixed(decimals) : null,
        worthPulseCount: worthPulses.size,
        frames: s.samples.length
      };
    }

    // Consecutive-distinct sequence of one row part, for the before/after comparison.
    const seqOf = (samples, key) => samples.reduce((acc, sm) => {
      if (acc.length === 0 || acc[acc.length - 1] !== sm[key]) acc.push(sm[key]);
      return acc;
    }, []);

    // Horizontal positions of the equation parts (scenario-level, count-up frames only).
    function noShiftOf(s) {
      const countUp = s.samples.filter((sm) => sm.cur >= 0 && sm.runs.length >= 7);
      const range = (vals) => (vals.length ? Math.max(...vals) - Math.min(...vals) : 0);
      return {
        frames: countUp.length,
        sepMultRange: range(countUp.map((sm) => sm.runs[2][0])),
        sepEqRange: range(countUp.map((sm) => sm.runs[4][0])),
        baseRightRange: range(countUp.map((sm) => sm.runs[1][1])),
        multLeftRangeOutsidePulse: range(countUp.filter((sm) => !(sm.pulses.mult && sm.pulses.mult.running)).map((sm) => sm.runs[3][0])),
        worthLeftRangeOutsidePulse: range(countUp.filter((sm) => !(sm.pulses.worth && sm.pulses.worth.running)).map((sm) => sm.runs[5][0])),
        multLeftRangeAll: range(countUp.map((sm) => sm.runs[3][0])),
        worthLeftRangeAll: range(countUp.map((sm) => sm.runs[5][0]))
      };
    }

    async function scenario(name, list, options = {}) {
      const savedDecimals = CONFIG.bankRowsDecimals;
      const savedChain = CONFIG.chainMultiplierEnabled;
      if (options.decimals !== undefined) CONFIG.bankRowsDecimals = options.decimals;
      if (options.chain !== undefined) CONFIG.chainMultiplierEnabled = options.chain;
      buildLines(list, true);
      beginCompletedWordBankTransfer();
      const batch = wordBankTransfers[wordBankTransfers.length - 1];
      const series = await sampleUntilDone([batch], 90000);
      CONFIG.bankRowsDecimals = savedDecimals;
      CONFIG.chainMultiplierEnabled = savedChain;
      const s = series[0];
      const decimals = options.decimals !== undefined ? options.decimals : savedDecimals;
      out.scenarios[name] = {
        lines: list.length,
        metrics: lineMetrics(s, decimals),
        noShift: noShiftOf(s),
        seq: { base: seqOf(s.samples, "base"), mult: seqOf(s.samples, "mult"), worth: seqOf(s.samples, "worth"), stack: seqOf(s.samples, "stack") },
        frames: s.samples.length
      };
      return s;
    }

    const threeLines = [{ a: "q", b: "p", pts: 30 }, { a: "a", b: "s", pts: 12 }, { a: "z", b: "x", pts: 20 }];

    // A: three lines of different lengths. Raw samples kept for the before/after comparison.
    const rawA = await scenario("A-three-lines", threeLines);
    out.raw = rawA.samples.map((sm) => ({ t: sm.t, cur: sm.cur, base: sm.base, mult: sm.mult, worth: sm.worth, stack: sm.stack }));

    // B: one line.
    await scenario("B-one-line", [{ a: "q", b: "p", pts: 30 }]);

    // C and D: display decimals 0 and 2.
    await scenario("C-decimals-0", threeLines, { decimals: 0 });
    await scenario("D-decimals-2", threeLines, { decimals: 2 });

    // E: chain multiplier off.
    await scenario("E-chain-off", threeLines, { chain: false });

    // F: a line of zero length (the same key twice).
    await scenario("F-zero-length", [{ a: "q", b: "q", pts: 5 }, { a: "a", b: "s", pts: 12 }]);

    // G: two stacks eaten at the same time; each row pair must follow its own line.
    buildLines([{ a: "q", b: "p", pts: 30 }, { a: "a", b: "s", pts: 12 }], true);
    beginCompletedWordBankTransfer();
    const first = wordBankTransfers[wordBankTransfers.length - 1];
    buildLines([{ a: "z", b: "x", pts: 20 }, { a: "w", b: "e", pts: 9 }], false);
    beginCompletedWordBankTransfer();
    const second = wordBankTransfers[wordBankTransfers.length - 1];
    const twoSeries = await sampleUntilDone([first, second], 90000);
    out.scenarios["G-two-stacks"] = twoSeries.map((s) => ({ metrics: lineMetrics(s, 1), noShift: noShiftOf(s) }));

    // Still screen after everything has ended: count draws over 2 s.
    let draws = 0;
    const realDraw = renderer.draw;
    renderer.draw = function () { draws += 1; return realDraw.apply(this, arguments); };
    await wait(2000);
    renderer.draw = realDraw;
    out.stillDrawsAfterDrainEnds2s = draws;
    out.errors = errorsOf(window);
    out.warns = warnsOf(window);

    // 700 px wide: the same page in an iframe; its console is read from there.
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;left:0;top:0;width:700px;height:843px;border:0;";
    frame.src = "/";
    document.body.appendChild(frame);
    await new Promise((r) => { frame.onload = r; });
    await wait(2500);
    out.errors700 = errorsOf(frame.contentWindow);
    out.warns700 = warnsOf(frame.contentWindow);
    frame.remove();
  } catch (e) {
    out.error = String((e && e.stack) || e);
  }
  out.done = true;
  await post(out);
})();
