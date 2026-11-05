// Plan 034 step 6 checks for aim lines (tools/measure/line_check.js). Injected after script.js by
// tools/measure/ffserver.py through run.ps1 -Harness. Posts one result object (done: true) to /__result.
// Works on both renderers: the CSS page gives the reference numbers, the WebGL page gives its own.
//   ?lc=geom  (default "full"): geometry of every line state, at four cameras, plus the scalar copies
//             checked against the game's functions. The CSS run uses 3D pieces (aimLineBakingEnabled false),
//             so its segment rectangles are the reference.
//   full:     pixels of frozen against moving lines; the center pixel against straightLineOpacity; the
//             buffer membership of every line on every draw (commit and eating); fade-in, broken fade and
//             a broken line caught mid fade-in, against CSS opacity; the still screen.
// Changes no game code.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const params = new URLSearchParams(location.search);
  const mode = params.get("lc") || "full";
  const isWebgl = renderer.kind === "webgl";
  const P = Number(CONFIG.perspective) || 600;
  const DPR = window.devicePixelRatio || 1;
  const out = { done: true, page: "line-check", mode, kind: renderer.kind, w: innerWidth, h: innerHeight };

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
  const scr = (m, x, y, z) => webglScreenPoint(m, x, y, z, innerWidth, innerHeight);
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 };
  };
  const clearAll = () => {
    finishAllWordBankTransfersImmediately();
    clearCommittedWordArcs();
    if (activeArcGroup) releaseActiveArcGroup();
    // Lines made directly by this harness are in the pool too.
    straightLineArcGroups.forEach((g) => { if (g.inUse) releaseArcGroup(g); });
    pendingWordPoints = 0;
  };
  // A line from (startYaw, startPitch) to (endYaw, endPitch), taken from the pool like the game does.
  const makeLine = (yaw0, pitch0, yaw1, pitch1, committed) => {
    const g = acquireFreeArcGroup(false);
    g.startYaw = yaw0;
    g.startPitch = pitch0;
    g.endYaw = yaw1;
    g.endPitch = pitch1;
    g.committed = Boolean(committed);
    g.broken = false;
    g.inUse = true;
    return g;
  };

  // WebGL only: the frame and the pixels.
  const snap = () => {
    const canvas = renderer.canvas, gl = renderer.gl;
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return { w, h, buf };
  };
  const pixelAt = (s, x, y) => {
    const xd = Math.round(x * DPR), yd = Math.round(y * DPR);
    if (xd < 0 || yd < 0 || xd >= s.w || yd >= s.h) return null;
    return s.buf[((s.h - 1 - yd) * s.w + xd) * 4];
  };
  // The brightest red value in a 3x3 pixel block: a line about 2 px wide can fall between pixels.
  const maxAround = (s, x, y) => {
    let best = 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const v = pixelAt(s, x + dx, y + dy);
        if (v !== null && v > best) best = v;
      }
    }
    return best;
  };
  // The centroid of a ribbon quad (its four corners: vertices 0, 1, 2 and 5 of the six).
  const quadCentroid = (positions, q, m) => {
    const idx = [0, 1, 2, 5];
    let sx = 0, sy = 0;
    idx.forEach((v) => {
      const s = q * 18 + v * 3;
      const p = scr(m, positions[s], positions[s + 1], positions[s + 2]);
      sx += p[0];
      sy += p[1];
    });
    return [sx / 4, sy / 4];
  };
  // Keys cover the lines in some places; a sample under a key is not a line sample.
  const keyQuads = [];
  KEY_LETTERS.forEach((letter) => {
    const hm = keyGeometryByLetter.get(letter).hitModel;
    const c = [hm.cx + hm.nx * 0.5, hm.cy + hm.ny * 0.5, hm.cz + hm.nz * 0.5];
    const hu = [hm.ux * hm.halfWidth, hm.uy * hm.halfWidth, hm.uz * hm.halfWidth];
    const hv = [hm.vx * hm.halfHeight, hm.vy * hm.halfHeight, hm.vz * hm.halfHeight];
    const corner = (sx, sy) => [0, 1, 2].map((k) => c[k] + sx * hu[k] + sy * hv[k]);
    keyQuads.push([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]);
  });
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inKeyScreen = (m, sp) => keyQuads.some((quad) => {
    const q = quad.map((p) => scr(m, p[0], p[1], p[2]));
    let pos = 0, neg = 0;
    for (let i = 0; i < 4; i += 1) {
      const c = cross(q[i], q[(i + 1) % 4], sp);
      if (c > 0) pos += 1; else if (c < 0) neg += 1;
    }
    return pos === 0 || neg === 0;
  });

  // ---------- Geometry (lc=geom) ----------
  async function geometry() {
    CONFIG.aimLineBakingEnabled = false;
    clearAll();
    const groups = {
      committedA: makeLine(-40, -10, 20, 15, true),
      committedB: makeLine(10, 20, 55, -25, true),
      committedShort: makeLine(-5, 0, -2.5, 1, true),
      brokenActive: makeLine(30, -30, -20, 25, false),
      eating: makeLine(-30, 5, 35, -8, true)
    };
    placeCommittedArc(groups.committedA);
    placeCommittedArc(groups.committedB);
    placeCommittedArc(groups.committedShort);
    renderArcGroup(groups.brokenActive, true);
    placeCommittedArc(groups.eating);
    renderArcGroupRange(groups.eating, 0.45, 1, false, true);
    if (isWebgl) renderer.draw();

    const cams = [[0, 0], [-30, 15], [45, -25], [64, 32]];
    out.geom = { cams: [] };
    for (const [yaw, pitch] of cams) {
      setCam(yaw, pitch);
      const m = proj(yaw, pitch);
      const per = {};
      for (const [name, g] of Object.entries(groups)) {
        const list = [];
        if (isWebgl) {
          const r = renderer.debugLineRibbon(g);
          for (let q = 0; q < r.quads; q += 1) {
            const corners = [];
            for (let v = 0; v < 6; v += 1) {
              const s = q * 18 + v * 3;
              corners.push(scr(m, r.positions[s], r.positions[s + 1], r.positions[s + 2]));
            }
            const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
            const c = quadCentroid(r.positions, q, m);
            // The smallest clip-space w of the quad: near the eye plane (w under 100 units, as in part A) the
            // projection blows up and the two renderers clip differently, so the comparison leaves those out.
            let minW = Infinity;
            for (let v = 0; v < 6; v += 1) {
              const s = q * 18 + v * 3;
              minW = Math.min(minW, m[3] * r.positions[s] + m[7] * r.positions[s + 1] + m[11] * r.positions[s + 2] + m[15]);
            }
            list.push({ l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys), cx: c[0], cy: c[1], minW });
          }
        } else {
          const v = lineViews.get(g);
          for (let q = 0; q < v.activeSegmentCount; q += 1) list.push(rectOf(v.segments[q]));
          if (v.head && v.head.style.width !== "0px" && v.head.style.opacity !== "0") list.push(rectOf(v.head));
        }
        per[name] = list;
      }
      out.geom.cams.push({ yaw, pitch, per });
    }

    // The scalar copies against the game's functions (WebGL page only).
    if (isWebgl) {
      const a = new Float64Array(3), b = new Float64Array(3), side = new Float64Array(3);
      let maxAim = 0, maxSide = 0, sideMismatch = 0, samples = 0;
      let seed = 777;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 400; i += 1) {
        const yaw = rnd() * 128 - 64, pitch = rnd() * 64 - 32;
        const ref = aimWorldPointForOrientation(yaw, pitch);
        webglAimPoint(yaw, pitch, a);
        maxAim = Math.max(maxAim, Math.abs(ref.x - a[0]), Math.abs(ref.y - a[1]), Math.abs(ref.z - a[2]));
      }
      for (let i = 0; i < 400; i += 1) {
        const p0 = [rnd() * 128 - 64, rnd() * 64 - 32];
        let p1 = [rnd() * 128 - 64, rnd() * 64 - 32];
        if (i % 50 === 0) p1 = p0;
        webglAimPoint(p0[0], p0[1], a);
        webglAimPoint(p1[0], p1[1], b);
        const basis = lineFacingBasis({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] });
        const ok = webglFacingSide(a, b, side);
        samples += 1;
        if (!basis) { if (ok) sideMismatch += 1; continue; }
        if (!ok) { sideMismatch += 1; continue; }
        maxSide = Math.max(maxSide, Math.abs(basis.yAxis.x - side[0]), Math.abs(basis.yAxis.y - side[1]), Math.abs(basis.yAxis.z - side[2]));
      }
      out.scalars = { aimMaxDiff: maxAim, sideMaxDiff: maxSide, sideMismatches: sideMismatch, samples };
    }
    clearAll();
    CONFIG.aimLineBakingEnabled = true;
  }

  // ---------- Full checks (WebGL pixels and membership; both pages for the fades) ----------
  async function pixelsFrozenVsMoving() {
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();
    clearAll();
    // Above the keyboard (pitch 26 to 36), so the centre samples fall on the line and not on a key.
    const groups = [makeLine(-30, 26, -15, 30, true), makeLine(10, 28, 25, 33, true), makeLine(-5, 34, 20, 36, true)];
    groups.forEach((g) => placeCommittedArc(g));
    setCam(0, 0);
    renderer.draw();
    const frozen = snap();
    const m = proj(0, 0);
    // Centers of the middle segment of each frozen line, off the keys, as 2 px line samples.
    const centers = [];
    let underKey = 0;
    groups.forEach((g) => {
      const r = renderer.debugLineRibbon(g);
      const q = Math.floor(r.quads / 2);
      const c = quadCentroid(r.positions, q, m);
      if (inKeyScreen(m, c)) { underKey += 1; return; }
      centers.push(maxAround(frozen, c[0], c[1]));
    });
    groups.forEach((g) => {
      renderer.unfreezeLine(g);
      renderer.drawLineRange(g, 0, 1, false, false);
    });
    renderer.draw();
    const moving = snap();
    let maxDiff = 0, differing = 0, lit = 0;
    for (let i = 0; i < frozen.buf.length; i += 4) {
      const d = Math.max(
        Math.abs(frozen.buf[i] - moving.buf[i]),
        Math.abs(frozen.buf[i + 1] - moving.buf[i + 1]),
        Math.abs(frozen.buf[i + 2] - moving.buf[i + 2])
      );
      if (frozen.buf[i] > 0) lit += 1;
      if (d > maxDiff) maxDiff = d;
      if (d > 0) differing += 1;
    }
    const sorted = [...centers].sort((x, y) => x - y);
    out.pixels = {
      expectedCenter: 255 * (CONFIG.straightLineOpacity), // white at straightLineOpacity over black
      centerSamples: centers,
      centerUnderKeys: underKey,
      centerMedian: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null,
      frozenVsMovingMaxDiff: maxDiff,
      frozenVsMovingDifferingPixels: differing,
      litPixels: lit
    };
    clearAll();
  }

  // Every draw: which lines are in which buffer. A line that the game counts as shown must be in
  // exactly one buffer, and nothing else may be in either.
  async function membership() {
    clearAll();
    const realDraw = renderer.draw.bind(renderer);
    const state = new Map();
    const events = { commit: 0, eatStart: 0, off: 0 };
    const counts = { draws: 0, doubled: 0, missing: 0, stray: 0, both: 0, expectedLines: 0 };
    const missingIds = [];
    const expected = () => straightLineArcGroups.filter((g) => g.inUse && arcGroupHasGeometry(g) && (g.committed || g === activeArcGroup));
    let drawIndex = 0;
    renderer.draw = function () {
      realDraw();
      const b = renderer.debugLineBuffers();
      drawIndex += 1;
      counts.draws += 1;
      const tally = new Map();
      b.frozen.forEach((g) => tally.set(g, (tally.get(g) || 0) + 1));
      b.moving.forEach((g) => tally.set(g, (tally.get(g) || 0) + 1));
      const exp = expected();
      const expSet = new Set(exp);
      counts.expectedLines = Math.max(counts.expectedLines, exp.length);
      exp.forEach((g) => {
        const c = tally.get(g) || 0;
        if (c === 0) { counts.missing += 1; if (missingIds.length < 20) missingIds.push(drawIndex); }
        if (c > 1) counts.doubled += 1;
      });
      tally.forEach((c, g) => {
        if (!expSet.has(g)) counts.stray += 1;
        if (c > 1) counts.both += 1;
      });
      straightLineArcGroups.forEach((g) => {
        const now = tally.get(g) ? (b.frozen.includes(g) ? "F" : "M") : "-";
        const was = state.get(g) || "-";
        if (was !== now) {
          if (was === "F" && now === "M") events.eatStart += 1;
          else if (was === "M" && now === "F") events.commit += 1;
          else if (now === "-") events.off += 1;
          state.set(g, now);
        }
      });
      return undefined;
    };
    try {
      // A line is drawn, then committed; two more; then the word's lines are eaten.
      const lines = [[-40, -10, 20, 15], [10, 20, 55, -25], [-30, 5, 35, -8]];
      for (const [y0, p0, y1, p1] of lines) {
        lineStartYaw = y0; lineStartPitch = p0; lineEndYaw = y1; lineEndPitch = p1;
        renderStraightLineArc(false);
        renderer.draw();
        await sleep(30);
        lineState = LINE_STATE.LANDED;
        landedLinePoints = 10;
        commitLandedStrokeToCurrentWord();
        renderer.draw();
        await sleep(30);
      }
      beginCompletedWordBankTransfer();
      await sleep(13000); // three lines at 20 degrees/s take about 10 s, so the whole batch is eaten
    } finally {
      renderer.draw = realDraw;
    }
    out.membership = { ...counts, events, missingDrawIndexes: missingIds };
    clearAll();
  }

  // Fades. Values are alpha: the CSS page reads getComputedStyle; the WebGL page reads the rendered pixel.
  async function sampleSeries(t0, offsets, read) {
    const values = [];
    for (const off of offsets) {
      while (performance.now() < t0 + off) await sleep(1);
      values.push(read());
    }
    return values;
  }
  async function fades() {
    CONFIG.environmentEnabled = false;
    if (isWebgl) renderer.rebuildEnvironment();
    clearAll();
    const D = CONFIG.straightLineFadeDuration;
    const base = clamp(CONFIG.straightLineOpacity, 0, 1);
    const offsets = [0, 25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 400];
    const broken = clamp(0, 0, 1);

    // The line used for the sampling: a short line high above the keys.
    lineStartYaw = -10; lineStartPitch = 30; lineEndYaw = -4; lineEndPitch = 34;
    const m = proj(0, 0);
    let group = null;
    let cx = 0, cy = 0;
    const segmentPoint = () => {
      group = ensureActiveArcGroup();
      if (!isWebgl) return; // the CSS page reads the segment element itself
      const r = renderer.debugLineRibbon(group);
      const c = quadCentroid(r.positions, 0, m);
      cx = c[0];
      cy = c[1];
    };
    const readAlpha = (kind) => {
      if (isWebgl) {
        // applyConfig marks the renderer dirty, so this draw happens now (the canvas is cleared between tasks).
        renderer.applyConfig();
        renderer.draw();
        return maxAround(snap(), cx, cy);
      }
      return parseFloat(getComputedStyle(lineViews.get(group).segments[0]).opacity);
    };
    const colorFraction = () => (isWebgl ? 1 : 1);

    // 1. Fade-in: a new line, its first segment sampled from the moment it is drawn.
    setCam(0, 0);
    renderStraightLineArc(false);
    segmentPoint();
    const t0 = performance.now();
    const fadeIn = await sampleSeries(t0, offsets, () => readAlpha("in"));
    const steady = fadeIn[fadeIn.length - 1];
    const toAlpha = (v, colour) => (isWebgl ? v / (colour * steady) * base : v);

    // 2. Broken fade from steady: the color changes at once, then the alpha goes to 0 over D.
    const tb = performance.now();
    renderStraightLineArc(true);
    hideStraightLineVisual(false, true);
    const brokenFade = await sampleSeries(tb, offsets, () => readAlpha("broken"));
    const brokenColour = (isWebgl ? 85 / 255 : 1);

    // 3. Broken during the fade-in (50 ms into it): does the fade-out run over D from that alpha?
    clearAll();
    renderStraightLineArc(false);
    segmentPoint();
    const t1 = performance.now();
    while (performance.now() < t1 + 50) await sleep(1);
    const tb2 = performance.now();
    renderStraightLineArc(true);
    hideStraightLineVisual(false, true);
    const midBreak = await sampleSeries(tb2, [0, 25, 50, 75, 100, 125, 150, 200], () => readAlpha("mid"));
    clearAll();

    const ms = D * 1000;
    const fadeInAlpha = fadeIn.map((v, i) => ({ t: offsets[i], alpha: toAlpha(v, 1) }));
    const brokenAlpha = brokenFade.map((v, i) => ({ t: offsets[i], alpha: toAlpha(v, brokenColour) }));
    const midOffsets = [0, 25, 50, 75, 100, 125, 150, 200];
    const midAlpha = midBreak.map((v, i) => ({ t: midOffsets[i], alpha: toAlpha(v, brokenColour) }));
    // Linear references from each curve's own starting alpha.
    const brokenStart = brokenAlpha[0].alpha;
    const midStart = midAlpha[0].alpha;
    out.fade = {
      D,
      renderer: renderer.kind,
      steadyRaw: steady,
      fadeIn: fadeInAlpha.map((p) => ({ t: p.t, alpha: round3(p.alpha) })),
      fadeInMaxErrorVsLinear: round3(Math.max(...fadeInAlpha.map((p) => Math.abs(p.alpha - base * Math.min(1, p.t / ms))))),
      broken: brokenAlpha.map((p) => ({ t: p.t, alpha: round3(p.alpha) })),
      brokenMaxErrorVsLinear: round3(Math.max(...brokenAlpha.map((p) => Math.abs(p.alpha - brokenStart * Math.max(0, 1 - p.t / ms))))),
      brokenStart: round3(brokenStart),
      midBreak: midAlpha.map((p) => ({ t: p.t, alpha: round3(p.alpha) })),
      midBreakStart: round3(midStart),
      midBreakMaxErrorVsFullD: round3(Math.max(...midAlpha.map((p) => Math.abs(p.alpha - midStart * Math.max(0, 1 - p.t / ms))))),
      midBreakMaxErrorVsShortened: round3(Math.max(...midAlpha.map((p) => Math.abs(p.alpha - midStart * Math.max(0, 1 - p.t / (ms * midStart / base)))))),
      colourFraction: brokenColour
    };
    void colorFraction;
    void broken;
  }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  // Still screen: frozen lines, nothing changing. After the animations end, nothing is drawn.
  async function stillScreen() {
    clearAll();
    CONFIG.environmentEnabled = false;
    if (isWebgl) renderer.rebuildEnvironment();
    const groups = [makeLine(-40, -10, 20, 15, true), makeLine(10, 20, 55, -25, true), makeLine(-30, 5, 35, -8, true)];
    groups.forEach((g) => placeCommittedArc(g));
    setCam(0, 0);
    await sleep(600);
    let draws = 0, arrays = 0;
    const realDraw = renderer.draw;
    const gl = renderer.gl;
    const realArrays = gl.drawArrays;
    renderer.draw = function () { draws += 1; return realDraw.call(this); };
    gl.drawArrays = function (...args) { arrays += 1; return realArrays.apply(this, args); };
    await sleep(2000);
    renderer.draw = realDraw;
    delete gl.drawArrays;
    out.still = { rendererDrawCalls: draws, glDrawArrays: arrays, seconds: 2 };
    clearAll();
  }

  await sleep(1500);
  try {
    if (mode === "geom") {
      await geometry();
    } else {
      if (isWebgl) {
        await pixelsFrozenVsMoving();
        await membership();
        await stillScreen();
      }
      await fades();
      clearAll();
      CONFIG.environmentEnabled = true;
      if (isWebgl) renderer.rebuildEnvironment();
    }
  } catch (error) {
    out.error = String((error && error.stack) || error);
  }
  out.console = window.__consoleLog || [];
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
