// Plan 034 step 8 checks (tools/measure/score_check.js). Injected after script.js by
// tools/measure/ffserver.py through run.ps1 -Harness. Posts one result (done: true) to /__result.
// The same checks run on both renderers, so the CSS page gives the reference numbers and the WebGL page its own:
//   score number and bank rows (geometry, at 1280 wide and in a 700 px iframe), the beat and a row pulse
//   (the scale, depth and brightness at matching times), and on WebGL: the pixels, the origin dot, hiding the
//   score, and the still screen. Changes no game code.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isSub = window.top !== window;
  const isWebgl = renderer.kind === "webgl";
  const P = Number(CONFIG.perspective) || 600;
  const DPR = window.devicePixelRatio || 1;

  const setCam = (yaw, pitch) => {
    cameraYaw = yaw;
    cameraPitch = pitch;
    targetCameraYaw = yaw;
    targetCameraPitch = pitch;
    applyView();
  };
  const proj = (yaw, pitch) => {
    const m = new Float32Array(16);
    webglViewProjection(yaw, pitch, innerWidth, innerHeight, P, m);
    return m;
  };
  const scr = (m, p) => webglScreenPoint(m, p[0], p[1], p[2], innerWidth, innerHeight);
  const boxOf = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
    return { l, r, t, b, cx: (l + r) / 2, cy: (t + b) / 2, w: r - l, h: b - t };
  };
  // A run box (x0, x1, y0, y1 in world px) at depth z, projected to the screen.
  const runScreen = (m, run, z) => boxOf([
    [run[0], run[2], z], [run[1], run[2], z], [run[1], run[3], z], [run[0], run[3], z]
  ].map((p) => scr(m, p)));
  const rectOf = (r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, w: r.width, h: r.height });
  const cssRect = (el) => rectOf(el.getBoundingClientRect());
  const cssTextRect = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return rectOf(range.getBoundingClientRect());
  };
  // The computed transform as a 4x4 (column-major) matrix; identity for "none".
  const cssMatrix = (el) => {
    const t = getComputedStyle(el).transform;
    if (!t || t === "none") return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const nums = t.slice(t.indexOf("(") + 1, -1).split(",").map(Number);
    if (nums.length === 6) return [nums[0], nums[1], 0, 0, nums[2], nums[3], 0, 0, 0, 0, 1, 0, nums[4], nums[5], 0, 1];
    return nums;
  };
  const cssBrightness = (el) => {
    const m = /brightness\(([^)]+)\)/.exec(getComputedStyle(el).filter);
    return m ? Number(m[1]) : 1;
  };
  const round = (v) => Math.round(v * 1000) / 1000;

  const snap = () => {
    const canvas = renderer.canvas, gl = renderer.gl;
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return { w, h, buf };
  };
  // The rgb of the brightest pixel (by the sum of its channels) inside a screen box (CSS px).
  const brightestIn = (s, b) => {
    let best = [0, 0, 0], bestSum = -1;
    for (let y = Math.floor(b.t); y <= Math.ceil(b.b); y += 1) {
      for (let x = Math.floor(b.l); x <= Math.ceil(b.r); x += 1) {
        const xd = Math.round(x * DPR), yd = Math.round(y * DPR);
        if (xd < 0 || yd < 0 || xd >= s.w || yd >= s.h) continue;
        const i = ((s.h - 1 - yd) * s.w + xd) * 4;
        const sum = s.buf[i] + s.buf[i + 1] + s.buf[i + 2];
        if (sum > bestSum) { bestSum = sum; best = [s.buf[i], s.buf[i + 1], s.buf[i + 2]]; }
      }
    }
    return best;
  };

  // Three pairs, newest first (index 0 nearest the score), built through the game's own row functions.
  const H = [];
  const makePairs = () => {
    H.length = 0;
    const rows = [];
    for (let k = 0; k < 3; k += 1) rows.push(createBankRowsForBatch());
    // Oldest first, so the list (newest first) is in order.
    const texts = [
      { base: "4.0", mult: "1", worth: "4.0", stack: "102.0" },
      { base: "8.0", mult: "1.5", worth: "12.0", stack: "126.0" },
      { base: "12.0", mult: "2", worth: "24.0", stack: "150.0" }
    ];
    [2, 1, 0].forEach((k) => {
      const r = rows[k];
      setBankRowPart(r, "base", texts[k].base);
      setBankRowPart(r, "mult", texts[k].mult);
      setBankRowPart(r, "worth", texts[k].worth);
      setBankRowPart(r, "stack", texts[k].stack);
      H[2 - k] = r.handle; // H is newest first, as the list in the renderer
    });
  };
  const clearPairs = () => {
    H.forEach((h) => renderer.removeRowPair(h));
    H.length = 0;
  };

  // Geometry, both renderers: the number at three lengths, and the three pairs.
  function geometry() {
    setCam(0, 0);
    const m = isWebgl ? proj(0, 0) : null;
    const cz = Number(CONFIG.scoreOffsetZ) || 0;
    const res = { numbers: [], rows: null };
    const scoreValue = document.getElementById("scoreValue");

    for (const text of ["7", "1234567", "12.35"]) {
      renderer.setScoreText(text);
      if (isWebgl) renderer.draw();
      const entry = { text };
      if (isWebgl) {
        const runs = renderer.debugScoreRuns().runs;
        entry.webgl = runScreen(m, runs[0], cz);
      } else {
        entry.css = cssRect(scoreValue);
      }
      res.numbers.push(entry);
    }
    renderer.setScoreText("0");

    makePairs();
    if (isWebgl) renderer.draw();
    const pairs = [];
    for (let k = 0; k < 3; k += 1) {
      const h = H[k];
      const entry = { k };
      if (isWebgl) {
        const runs = renderer.debugScoreRuns().runs;
        // Runs: number, then per pair base, " × ", mult, " = ", worth, stack.
        const o = 1 + k * 6;
        const eqBox = boxOf([
          [runs[o][0], runs[o][2], cz], [runs[o + 4][1], runs[o][2], cz], [runs[o + 4][1], runs[o + 4][3], cz], [runs[o][0], runs[o][3], cz]
        ].map((p) => scr(m, p)));
        entry.eq = eqBox;
        entry.base = runScreen(m, runs[o], cz);
        entry.stack = runScreen(m, runs[o + 5], cz);
      } else {
        entry.eq = cssTextRect(h.equation);
        entry.base = cssTextRect(h.base);
        entry.stack = cssRect(h.stack);
      }
      pairs.push(entry);
    }
    res.rows = { pairs };

    // Monospaced digits: the worth of the newest pair grows by one digit; how far the base moves.
    const baseBefore = pairs[0].base.cx;
    setBankRowPart({ handle: H[0], worthText: "24.0" }, "worth", "124.0");
    if (isWebgl) renderer.draw();
    if (isWebgl) {
      const runs = renderer.debugScoreRuns().runs;
      res.rows.baseShiftAfterWorthGrows = round(runScreen(m, runs[1], cz).cx - baseBefore);
    } else {
      res.rows.baseShiftAfterWorthGrows = round(cssTextRect(H[0].base).cx - baseBefore);
    }
    renderer.setRowPart(H[0], "worth", "24.0");
    if (isWebgl) renderer.draw();
    res.rows.spacingPairs = [];
    for (let k = 0; k + 1 < 3; k += 1) {
      res.rows.spacingPairs.push(round(pairs[k].stack.cy - pairs[k + 1].stack.cy));
    }
    return res;
  }

  // The 700 px iframe: the same geometry checks, at its own width, and its console.
  if (isSub) {
    await sleep(1200);
    let res = null, error = null;
    try {
      res = geometry();
    } catch (e) {
      error = `${e} | ${(e && e.stack) || ""}`;
    }
    window.parent.postMessage({ scoreSub: true, width: innerWidth, kind: renderer.kind, result: res, error, consoleLog: window.__consoleLog || [] }, "*");
    return;
  }

  await sleep(1500);
  const out = { done: true, page: "score-check", kind: renderer.kind, w: innerWidth, h: innerHeight };
  // An exception anywhere in the checks still posts a result, with the error and the console.
  const fail = (text) => {
    out.error = text;
    out.console = window.__consoleLog || [];
    fetch("/__result", { method: "POST", body: JSON.stringify(out) });
  };
  const progress = (stage) => fetch("/__result", { method: "POST", body: JSON.stringify({ progress: stage }) });
  window.addEventListener("error", (e) => fail(`${e.message} at ${e.lineno}:${e.colno}`));
  window.addEventListener("unhandledrejection", (e) => fail(String((e.reason && e.reason.stack) || e.reason)));
  await progress("before: out.geometry");
  out.geometry = geometry();
  clearPairs();
  if (isWebgl) renderer.draw();

  // ---- Beat: the number's scale, depth and brightness over the beat, sampled at the same moments.
  setCam(0, 0);
  const scoreValue = document.getElementById("scoreValue");
  renderer.setScoreText("1234");
  renderer.draw();
  renderer.playScoreBeat();
  const beatSamples = [];
  const beatStart = performance.now();
  for (let guard = 0; guard < 400; guard += 1) {
    if (isWebgl) {
      renderer.draw();
      const b = renderer.debugScoreRuns().beat;
      if (!(b.elapsed >= 0) && guard > 2) break;
      beatSamples.push({ t: round(b.elapsed), scale: round(b.scale), depth: round(b.depth), bright: round(b.numberBrightness) });
      if (b.scale === 1 && b.depth === 0 && b.numberBrightness === 1 && guard > 2) break;
    } else {
      const anim = scoreValue.getAnimations()[0];
      if (!anim) break;
      const t = anim.currentTime;
      const mtx = cssMatrix(scoreValue);
      beatSamples.push({ t: round(t), scale: round(mtx[0]), depth: round(mtx[14]), bright: round(cssBrightness(scoreValue)) });
      if (anim.playState === "finished" || t >= 100) break;
    }
    await sleep(2);
  }
  await progress("before: out.beat");
  out.beat = { samples: beatSamples, elapsedAtStart: round(performance.now() - beatStart) };

  // ---- A row pulse on the newest pair's worth: its scale over time.
  makePairs();
  if (isWebgl) renderer.draw();
  const pulseT0 = performance.now();
  renderer.pulseRowPart(H[0], "worth");
  const pulseSamples = [];
  for (let guard = 0; guard < 400; guard += 1) {
    if (isWebgl) {
      renderer.draw();
      const runs = renderer.debugScoreRuns().runs;
      const worthRun = runs[1 + 4];
      pulseSamples.push({ t: round(performance.now() - pulseT0), scale: round(worthRun[4]) });
      if (guard > 2 && worthRun[4] === 1) break;
    } else {
      const worth = H[0].worth;
      const anim = worth.getAnimations()[0];
      if (!anim) break;
      const mtx = cssMatrix(worth);
      pulseSamples.push({ t: round(anim.currentTime), scale: round(mtx[0]) });
      if (anim.playState === "finished") break;
    }
    await sleep(3);
  }
  await progress("before: out.pulse");
  out.pulse = { samples: pulseSamples };
  clearPairs();
  if (isWebgl) renderer.draw();

  if (isWebgl) {
    // ---- Pixels: the number at rest, and at the beat's peak. Environment off, so the background is black.
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();
    renderer.setScoreText("1234");
    renderer.draw();
    const rest = snap();
    const restBox = runScreen(proj(0, 0), renderer.debugScoreRuns().runs[0], Number(CONFIG.scoreOffsetZ) || 0);
    out.pixels = {
      restBox,
      restBrightest: brightestIn(rest, restBox),
      restExpected: Math.round(255 * clamp(CONFIG.scoreBrightness, 0, 1))
    };
    renderer.playScoreBeat();
    // Sample near the peak: the out leg ends at inMs (50 ms).
    let peakBrightest = null;
    for (let guard = 0; guard < 200; guard += 1) {
      renderer.draw();
      const b = renderer.debugScoreRuns().beat;
      if (b.elapsed >= 45) {
        const peak = snap();
        const pBox = runScreen(proj(0, 0), renderer.debugScoreRuns().runs[0], Number(CONFIG.scoreOffsetZ) || 0);
        peakBrightest = { elapsed: round(b.elapsed), brightest: brightestIn(peak, pBox), scale: round(b.scale), bright: round(b.numberBrightness) };
        break;
      }
      await sleep(2);
    }
    out.pixels.peak = peakBrightest;

    // ---- The origin dot: a green disc at the origin (the number's center plus the origin offsets). The
    // beat has ended by now (its length is 100 ms), so the number is at rest.
    await sleep(200);
    renderer.showDebugOriginDot(true);
    renderer.draw();
    const dotSnap = snap();
    const m0 = proj(0, 0);
    const cz = Number(CONFIG.scoreOffsetZ) || 0;
    const runs = renderer.debugScoreRuns().runs;
    const numberBox = runScreen(m0, runs[0], cz);
    const originCentre = scr(m0, [(runs[0][0] + runs[0][1]) / 2 + (Number(CONFIG.scoreBankBeatOriginX) || 0), (runs[0][2] + runs[0][3]) / 2 + (Number(CONFIG.scoreBankBeatOriginY) || 0), cz]);
    out.dot = {
      originCentre: [round(originCentre[0]), round(originCentre[1])],
      numberBoxCentre: [round(numberBox.cx), round(numberBox.cy)],
      centreRgb: brightestIn(dotSnap, { l: originCentre[0] - 1, r: originCentre[0] + 1, t: originCentre[1] - 1, b: originCentre[1] + 1 }),
      expectedRgb: [0, 255, 0]
    };
    renderer.showDebugOriginDot(false);
    renderer.draw();

    // ---- Hidden: the number and the rows are not drawn.
    renderer.setScoreVisible(false);
    renderer.draw();
    const hidden = snap();
    out.hidden = { webglBrightest: brightestIn(hidden, restBox) };
    renderer.setScoreVisible(true);
    renderer.draw();

    // ---- The still screen: after the beat and the pulses, nothing draws.
    CONFIG.environmentEnabled = true;
    renderer.rebuildEnvironment();
    await sleep(800);
    let draws = 0, arrays = 0;
    const realDraw = renderer.draw;
    const gl = renderer.gl;
    const realArrays = gl.drawArrays;
    renderer.draw = function () { draws += 1; return realDraw.call(this); };
    gl.drawArrays = function (...args) { arrays += 1; return realArrays.apply(this, args); };
    await sleep(2000);
    renderer.draw = realDraw;
    delete gl.drawArrays;
    await progress("before: out.still");
  out.still = { rendererDrawCalls: draws, glDrawArrays: arrays, seconds: 2 };
  } else {
    // The CSS hidden state: the score element is display: none.
    renderer.setScoreVisible(false);
    out.hidden = { cssDisplay: getComputedStyle(document.getElementById("score")).display };
    renderer.setScoreVisible(true);
    renderer.showDebugOriginDot(true);
    out.dot = { cssVisible: document.getElementById("scoreOriginVisualizer").classList.contains("is-visible") };
    renderer.showDebugOriginDot(false);
  }

  // The 700 px iframe: the geometry checks at 700 wide, and its console.
  renderer.setScoreText("0");
  const narrow = await new Promise((resolve) => {
    // Gives up after 20 s, so a failed iframe cannot stop the result from being posted.
    const timer = setTimeout(() => resolve({ error: "iframe timed out" }), 20000);
    const frame = document.createElement("iframe");
    frame.src = `/?renderer=${renderer.kind}&vp=700`;
    frame.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${innerHeight}px;border:0;z-index:99999;background:#000`;
    const onMessage = (ev) => {
      if (!ev.data || !ev.data.scoreSub) return;
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      frame.remove();
      resolve(ev.data);
    };
    window.addEventListener("message", onMessage);
    document.body.appendChild(frame);
  });
  out.narrow = { width: narrow.width, kind: narrow.kind, geometry: narrow.result, error: narrow.error, consoleLog: narrow.consoleLog };
  out.console = window.__consoleLog || [];
  renderer.setScoreText("0");
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
