// Plan 036 check: worth is a pool that drains into the overall number (WebGL only).
// Run through tools/measure/run.ps1 with an explicit -Harness, and -Pre tools/measure/console_capture.js.
// Builds stacks through the game's own functions (as harness.js does), samples every animation frame, and
// posts the numbers. It changes CONFIG.bankDrainRate only for its own scenarios and restores it.
(async () => {
  // The same page is loaded again inside the 700 px iframe below; only the top page runs the checks.
  if (window.top !== window) return;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { done: true, page: "worth-drain-check", kind: null, scenarios: {} };
  const errorsOf = (win) => (win.__consoleLog || []).filter((e) => e.kind === "error" || e.kind === "uncaught" || e.kind === "rejection").map((e) => e.text);
  const warnsOf = (win) => (win.__consoleLog || []).filter((e) => e.kind === "warn").map((e) => e.text);
  const post = (o) => fetch("/__result", { method: "POST", body: JSON.stringify(o) });

  try {
    await wait(2500);
    out.kind = renderer.kind;
    if (renderer.kind !== "webgl") throw new Error("renderer is not webgl");
    setAimTyperAimLerp(false);

    const dir = (l) => {
      const m = keyGeometryByLetter.get(l).hitModel;
      const dx = m.cx, dy = m.cy, dz = m.cz - CONFIG.perspective;
      const len = Math.hypot(dx, dy, dz);
      return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
    };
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
    const liveBatches = () => [...wordBankTransfers, ...scoreDrains.map((d) => d.batch)];
    const poolSum = () => liveBatches().reduce((sum, b) => sum + b.pool, 0);
    const display = () => (scoreDisplayOverride !== null ? scoreDisplayOverride : bankedScore);

    // Runs one scenario: builds the stacks, samples every frame until everything has drained.
    async function scenario(name, rate, lists, options = {}) {
      const savedRate = CONFIG.bankDrainRate;
      CONFIG.bankDrainRate = rate;
      const realBeat = renderer.playScoreBeat;
      let beats = 0;
      renderer.playScoreBeat = function () { beats += 1; return realBeat.apply(this, arguments); };
      const seenBatches = new Set();
      const rowsRefs = [];
      const samples = [];
      const addedOf = () => [...seenBatches].reduce((sum, b) => sum + b.pooledLinePoints + b.outlineCredited, 0);

      buildLines(lists[0], true);
      beginCompletedWordBankTransfer();
      for (let k = 1; k < lists.length; k += 1) {
        buildLines(lists[k], false);
        beginCompletedWordBankTransfer();
      }
      // Lines of the second and later stacks follow the first; the test reads each stack's pool separately.
      const t0 = performance.now();
      let finished = false;
      await new Promise((resolve) => {
        let mid = false;
        const step = () => {
          const now = performance.now();
          liveBatches().forEach((b) => {
            seenBatches.add(b);
            if (b.rows && !rowsRefs.includes(b.rows)) rowsRefs.push(b.rows);
          });
          const runs = renderer.debugScoreRuns().runs;
          samples.push({
            t: now - t0,
            now,
            multPulseStart: rowsRefs.map((r) => (r.handle.pulses.mult ? r.handle.pulses.mult.start : null)),
            display: display(),
            pool: poolSum(),
            added: addedOf(),
            worth: rowsRefs.map((r) => r.worthText),
            pulseStart: rowsRefs.map((r) => (r.handle.pulses.worth ? r.handle.pulses.worth.start : null)),
            runs,
            beats
          });
          // Optional: finish everything after the first line end (checks finishAllWordBankTransfersImmediately).
          if (options.finishAfterFirstLineEnd && !mid && samples.length > 2 && rowsRefs.length > 0 &&
              samples[samples.length - 1].pulseStart[0] !== null && samples.length > 60) {
            mid = true;
            finishAllWordBankTransfersImmediately();
            out.scenarios[name + "-after-finish"] = { display: display(), bankedScore, runsAfter: renderer.debugScoreRuns().runs.length };
          }
          const idle = liveBatches().length === 0;
          if ((idle && now - t0 > 300) || now - t0 > 120000) {
            finished = idle;
            resolve();
          } else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      renderer.playScoreBeat = realBeat;
      CONFIG.bankDrainRate = savedRate;
      // Let the game draw the rows after the last batch has gone, then count the score runs.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      const runsAfterIdle = renderer.debugScoreRuns().runs.length;

      // ---- checks ----
      const w = samples.map((s) => parseFloat(s.worth[0] || "0"));
      const lineEnds = [];
      for (let i = 1; i < samples.length; i += 1) {
        if (samples[i].pulseStart.some((p, k) => p !== null && p !== samples[i - 1].pulseStart[k])) lineEnds.push(i);
      }
      let minWorth = Infinity, minDisplayStep = Infinity;
      for (let i = 0; i < samples.length; i += 1) {
        minWorth = Math.min(minWorth, w[i]);
        if (i > 0) minDisplayStep = Math.min(minDisplayStep, samples[i].display - samples[i - 1].display);
      }
      // Identity: (display - display0) + pool = added so far.
      let maxIdentityDiff = 0;
      const display0 = samples.length ? samples[0].display : 0;
      samples.forEach((s) => { maxIdentityDiff = Math.max(maxIdentityDiff, Math.abs(s.display - display0 + s.pool - s.added)); });
      // Drain slope: display rises by exactly what leaves the pools. Stretches with no line end and pool > 0.
      const slopes = [];
      let runStart = -1;
      // Plan 038: the pool waits bankDrainPauseDuration after each line end. Frames inside that pause are not draining.
      const pauseMs = Math.max(0, Number(CONFIG.bankDrainPauseDuration) || 0) * 1000;
      const inPause = (k) => lineEnds.some((e) => samples[k].now >= samples[e].now && samples[k].now < samples[e].now + pauseMs);
      for (let i = 1; i <= samples.length; i += 1) {
        const inStretch = i < samples.length && !lineEnds.includes(i) && samples[i].pool > 0 && samples[i - 1].pool > 0 && !inPause(i) && !inPause(i - 1);
        if (inStretch && runStart < 0) runStart = i - 1;
        if (!inStretch && runStart >= 0) {
          const a = samples[runStart], b = samples[i - 1];
          if (i - 1 - runStart >= 10 && b.t > a.t) slopes.push({ frames: i - 1 - runStart, perSecond: (b.display - a.display) / ((b.t - a.t) / 1000) });
          runStart = -1;
        }
      }
      const slopeErr = slopes.map((s) => (rate > 0 ? Math.abs(s.perSecond - rate) / rate : 0));
      const jumps = lineEnds.map((i) => ({ frame: i, worthBefore: w[i - 1], worthAfter: w[i], displayBefore: samples[i - 1].display, displayAfter: samples[i].display, displayJump: samples[i].display - samples[i - 1].display }));
      // Outline adds: pool rises without a line end.
      let outlineAdds = 0, outlineAddTotal = 0;
      for (let i = 1; i < samples.length; i += 1) {
        if (lineEnds.includes(i)) continue;
        const up = samples[i].added - samples[i - 1].added;
        if (up > 1e-9) { outlineAdds += 1; outlineAddTotal += up; }
      }
      const lastPoolIndex = samples.reduce((acc, s, i) => (s.pool > 0 ? i : acc), -1);
      const beatIndex = samples.findIndex((s) => s.beats > 0);
      const runsCounts = samples.reduce((acc, s) => { acc[s.runs.length] = (acc[s.runs.length] || 0) + 1; return acc; }, {});
      // Separator and right-edge positions while worth counts down (excluding frames where the mult or worth pulses).
      const pairRuns = samples.filter((s) => s.runs.length === 6);
      const sepDrift = pairRuns.length ? Math.max(...pairRuns.map((s) => Math.abs(s.runs[2][0] - pairRuns[0].runs[2][0])), ...pairRuns.map((s) => Math.abs(s.runs[4][0] - pairRuns[0].runs[4][0]))) : null;
      // Positions while worth counts down: frames after the first line end, with no mult or worth pulse running.
      const pulseMs = (Number(CONFIG.bankRowPulseInDuration) + Number(CONFIG.bankRowPulseOutDuration)) * 1000;
      const running = (start, now) => start !== null && start !== undefined && now - start < pulseMs;
      const quiet = lineEnds.length ? pairRuns.filter((s) => s.t >= samples[lineEnds[0]].t && !running(s.pulseStart[0], s.now) && !running(s.multPulseStart[0], s.now)) : [];
      const sepDriftQuiet = quiet.length ? Math.max(...quiet.map((s) => Math.abs(s.runs[2][0] - quiet[0].runs[2][0])), ...quiet.map((s) => Math.abs(s.runs[4][0] - quiet[0].runs[4][0]))) : null;
      const worthRightDriftQuiet = quiet.length ? Math.max(...quiet.map((s) => Math.abs(s.runs[5][1] - quiet[0].runs[5][1]))) : null;
      const worthRightDrift = pairRuns.length ? Math.max(...pairRuns.map((s) => Math.abs(s.runs[5][1] - pairRuns[0].runs[5][1]))) : null;

      out.scenarios[name] = {
        rate,
        frames: samples.length,
        finishedIdle: finished,
        lineEndFrames: lineEnds,
        worthBeforeFirstLineEnd: lineEnds.length ? Math.max(...w.slice(0, lineEnds[0])) : null,
        jumps,
        minWorth,
        minDisplayStep,
        maxIdentityDiff,
        slopes,
        maxSlopeRelError: slopeErr.length ? Math.max(...slopeErr) : null,
        outlineAdds: { frames: outlineAdds, points: outlineAddTotal },
        beatCount: beats,
        firstBeatFrame: beatIndex,
        lastPoolFrame: lastPoolIndex,
        framesAfterLastPool: samples.length - 1 - lastPoolIndex,
        runsCounts,
        sepDriftAllFrames: sepDrift,
        worthRightDriftAllFrames: worthRightDrift,
        quietFrames: quiet.length,
        sepDriftQuiet,
        worthRightDriftQuiet,
        runsAfterIdle,
        worthSeqFirst: samples.length ? [...new Set(w.map((v) => v.toFixed(1)))].slice(0, 12) : [],
        samplesWorth: w.filter((_, i) => i % 40 === 0).map((v) => Number(v.toFixed(2)))
      };
      await wait(300);
      return samples;
    }

    const threeLines = [[{ a: "q", b: "p", pts: 30 }, { a: "a", b: "s", pts: 12 }, { a: "z", b: "x", pts: 20 }]];

    // S1: default rate.
    await scenario("S1-default-rate", 40, threeLines);
    // S2: a slow rate, so a later line end lands while the pool still holds points.
    await scenario("S2-rate-5", 5, threeLines);
    // S3: rate 0 (instant).
    await scenario("S3-rate-0", 0, threeLines);
    // S4: a very small rate: the overall number is still catching up long after the eating ends.
    await scenario("S4-rate-2", 2, [[{ a: "q", b: "p", pts: 30 }]]);
    // S5: two stacks eaten at the same time, each with its own pool.
    await scenario("S5-two-stacks", 40, [[{ a: "q", b: "p", pts: 30 }, { a: "a", b: "s", pts: 12 }], [{ a: "z", b: "x", pts: 20 }, { a: "w", b: "e", pts: 9 }]]);
    // S6: finishAllWordBankTransfersImmediately in the middle of a stack.
    await scenario("S6-finish-mid", 5, threeLines, { finishAfterFirstLineEnd: true });

    CONFIG.bankDrainRate = 40;

    // Still screen after everything has drained: draws over 2 s.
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
