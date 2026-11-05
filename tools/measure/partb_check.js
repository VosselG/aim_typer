// Plan 034 step 5, part B checks (tools/measure/partb_check.js). Injected after script.js by
// tools/measure/ffserver.py through run.ps1 -Harness. Posts one result object (done: true) to /__result.
// CSS page (default): letter, word and box-edge geometry against the real CSS elements, at 1280 and in a 700 px iframe.
// WebGL page (?renderer=webgl): pixels for the room (box and sphere), the letters, the word, environment off,
// the still screen, a missing font, antialiasing gray levels, and the console (1280 and a 700 px iframe).
// Changes no game code.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isSub = window.top !== window;
  const P = Number(CONFIG.perspective) || 600;
  const DPR = window.devicePixelRatio || 1;
  const EYE_MARGIN = 100; // world units; points this close to the eye plane are not compared (as in part A)

  const projection = (yaw, pitch, W, H) => {
    const m = new Float32Array(16);
    webglViewProjection(yaw, pitch, W, H, P, m);
    return m;
  };
  const clipW = (m, p) => m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  const screen = (m, p, W, H) => webglScreenPoint(m, p[0], p[1], p[2], W, H);
  const boxOf = (pts) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    return { left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2, width: right - left, height: bottom - top };
  };
  const letterSize = () => (innerWidth <= 720 ? 14 : 18);
  const setCamera = (yaw, pitch) => {
    cameraYaw = yaw;
    cameraPitch = pitch;
    targetCameraYaw = yaw;
    targetCameraPitch = pitch;
    applyView();
  };
  const setPopsToRest = () => {
    const now = performance.now();
    KEY_LETTERS.forEach((letter) => {
      keyPopStates.set(letter, { start: 0, end: 0, startTime: now, duration: 0, reversingStart: 0, reversingFactor: 1, settled: false });
    });
    renderKeyPops();
  };
  const inCenterBand = (p, W, H) => p[1] > H * 0.35 && p[1] < H * 0.65 && p[0] > W * 0.25 && p[0] < W * 0.75;
  const median = (values) => {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const round = (v) => Math.round(v * 1000) / 1000;

  // Canvas snapshot (device pixels, row 0 at the top) and a pixel read from it, in CSS px.
  function snapshot() {
    const canvas = renderer.canvas, gl = renderer.gl;
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return { w, h, buf };
  }
  function pixelAt(s, x, y) {
    const xd = Math.round(x * DPR), yd = Math.round(y * DPR);
    if (xd < 0 || yd < 0 || xd >= s.w || yd >= s.h) return null;
    const i = ((s.h - 1 - yd) * s.w + xd) * 4;
    return [s.buf[i], s.buf[i + 1], s.buf[i + 2]];
  }

  // ---------- CSS side ----------
  // The CSS glyph box: a span inside the key, so it takes the key's own 3D transform, measured with a Range.
  function cssGlyphRect(letter, size) {
    const key = keyByLetter.get(letter);
    const span = document.createElement("span");
    span.textContent = letter;
    span.style.cssText = `position:absolute;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;font-family:${cssFontFamily(CONFIG.fontFamily)};font-size:${size}px;font-weight:400;color:transparent;pointer-events:none;`;
    key.appendChild(span);
    const range = document.createRange();
    range.selectNodeContents(span);
    const r = range.getBoundingClientRect();
    span.remove();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, width: r.width, height: r.height };
  }

  function runCssChecks() {
    const W = innerWidth, H = innerHeight;
    const size = letterSize();
    const metrics = webglGlyphMetrics(CONFIG.fontFamily, 400);
    const out = { width: W, height: H, letterSizePx: size, nudgePx: WEBGL_LETTER_NUDGE_Y_PX };

    // Letters: the projected glyph box of the WebGL quad against the CSS glyph box, at two cameras.
    const letters = { compared: 0, skippedNearEye: 0, maxCenterPx: 0, maxWidthPx: 0, maxHeightPx: 0, worst: null };
    for (const [yaw, pitch] of [[0, 0], [-30, 15]]) {
      setCamera(yaw, pitch);
      setPopsToRest();
      const m = projection(yaw, pitch, W, H);
      for (const letter of KEY_LETTERS) {
        const corners = webglLetterCorners(keyGeometryByLetter.get(letter).hitModel, letter, size, metrics);
        if (corners.some((p) => clipW(m, p) < EYE_MARGIN)) { letters.skippedNearEye += 1; continue; }
        const ours = boxOf(corners.map((p) => screen(m, p, W, H)));
        const css = cssGlyphRect(letter, size);
        letters.compared += 1;
        const dc = Math.hypot(ours.cx - css.cx, ours.cy - css.cy);
        if (dc > letters.maxCenterPx) { letters.maxCenterPx = dc; letters.worst = `${letter} at ${yaw},${pitch}`; }
        letters.maxWidthPx = Math.max(letters.maxWidthPx, Math.abs(ours.width - css.width));
        letters.maxHeightPx = Math.max(letters.maxHeightPx, Math.abs(ours.height - css.height));
      }
    }
    out.letters = { ...letters, maxCenterPx: round(letters.maxCenterPx), maxWidthPx: round(letters.maxWidthPx), maxHeightPx: round(letters.maxHeightPx) };

    // Word: the CSS #word text box against the projected glyph run, for 0, 2 and all typed letters.
    setCamera(0, 0);
    setPopsToRest();
    const m0 = projection(0, 0, W, H);
    const word = currentWord();
    const layout = computeKeyLayout(W);
    const cy0 = -layout.worldHeight / 2 + layout.wordHeight / 2;
    const wordRows = [];
    for (const n of [0, 2, word.length]) {
      typed = word.slice(0, n);
      renderWord();
      const g = webglWordGlyphs(typed, word.slice(n), layout.wordHeight, layout.worldHeight, metrics);
      const hw = g.totalWidth / 2;
      const hh = (metrics.ascent + metrics.descent) * (layout.wordHeight / WEBGL_ATLAS_SIZE_PX) / 2;
      const ours = boxOf([[-hw, cy0 - hh, 0], [hw, cy0 - hh, 0], [hw, cy0 + hh, 0], [-hw, cy0 + hh, 0]].map((p) => screen(m0, p, W, H)));
      const range = document.createRange();
      range.selectNodeContents(wordEl);
      const r = range.getBoundingClientRect();
      wordRows.push({
        typed: n,
        cssCx: round((r.left + r.right) / 2), cssCy: round((r.top + r.bottom) / 2), cssWidth: round(r.width), cssHeight: round(r.height),
        oursCx: round(ours.cx), oursCy: round(ours.cy), oursWidth: round(ours.width), oursHeight: round(ours.height),
        dCentreX: round(Math.abs((r.left + r.right) / 2 - ours.cx)),
        dCentreY: round(Math.abs((r.top + r.bottom) / 2 - ours.cy)),
        dWidth: round(Math.abs(r.width - ours.width)),
        dHeight: round(Math.abs(r.height - ours.height))
      });
    }
    typed = "";
    renderWord();
    out.word = wordRows;

    // Box edges: each projected edge bar against the nearest .environment-box-edge, at two cameras.
    const width = Math.round(positiveNumber(CONFIG.environmentBoxWidth, 2400, 200));
    const height = Math.round(positiveNumber(CONFIG.environmentBoxHeight, 1600, 200));
    const depth = Math.round(positiveNumber(CONFIG.environmentBoxDepth, 2400, 200));
    const o = webglRoomOptions();
    const edges = webglBoxEdges(width, height, depth, o);
    const cameras = [];
    for (const [yaw, pitch] of [[0, 0], [-30, 15]]) {
      setCamera(yaw, pitch);
      const m = projection(yaw, pitch, W, H);
      const cssRects = [...document.querySelectorAll(".environment-box-edge")].map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 };
      });
      let compared = 0, skipped = 0, worstBounds = 0, worstMatch = 0;
      for (const e of edges) {
        const half = o.thickness / 2;
        const sx = e.side[0] * half, sy = e.side[1] * half, sz = e.side[2] * half;
        const corners = [
          [e.a[0] + sx, e.a[1] + sy, e.a[2] + sz], [e.b[0] + sx, e.b[1] + sy, e.b[2] + sz],
          [e.b[0] - sx, e.b[1] - sy, e.b[2] - sz], [e.a[0] - sx, e.a[1] - sy, e.a[2] - sz]
        ];
        if (corners.some((p) => clipW(m, p) < EYE_MARGIN)) { skipped += 1; continue; }
        const ours = boxOf(corners.map((p) => screen(m, p, W, H)));
        let best = null;
        for (const c of cssRects) {
          const d = Math.hypot(c.cx - ours.cx, c.cy - ours.cy);
          if (!best || d < best.d) best = { d, c };
        }
        const bounds = Math.max(
          Math.abs(best.c.left - ours.left), Math.abs(best.c.right - ours.right),
          Math.abs(best.c.top - ours.top), Math.abs(best.c.bottom - ours.bottom)
        );
        worstBounds = Math.max(worstBounds, bounds);
        worstMatch = Math.max(worstMatch, best.d);
        compared += 1;
      }
      cameras.push({ yaw, pitch, cssEdges: cssRects.length, compared, skippedNearEye: skipped, maxBoundsDiffPx: round(worstBounds), worstCentreMatchPx: round(worstMatch) });
    }
    out.edges = { oursEdges: edges.length, cameras };
    setCamera(0, 0);
    return out;
  }

  // ---------- WebGL side ----------
  // Samples are {p, ax}: a point on a line and the unit axis across the line's thickness.
  // For each sample: the brightest red value in a 5x5 device-pixel neighbourhood, against the expected
  // value: alpha * 255 * min(1, thickness * pixels-per-unit), because a 2-unit line can be under one pixel wide.
  function sampleLine(s, m, items, alpha, thickness, W, H) {
    const rows = [];
    for (const { p, ax } of items) {
      if (clipW(m, p) < EYE_MARGIN) continue;
      const sp = screen(m, p, W, H);
      if (sp[0] < 4 || sp[0] > W - 4 || sp[1] < 4 || sp[1] > H - 4 || inCenterBand(sp, W, H)) continue;
      const q = screen(m, [p[0] + ax[0], p[1] + ax[1], p[2] + ax[2]], W, H);
      const pxPerUnit = Math.hypot(q[0] - sp[0], q[1] - sp[1]);
      let best = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const v = pixelAt(s, sp[0] + dx, sp[1] + dy);
          if (v && v[0] > best) best = v[0];
        }
      }
      rows.push({ value: best, expected: 255 * alpha * Math.min(1, thickness * pxPerUnit) });
    }
    const values = rows.map((r) => r.value);
    const expected = rows.map((r) => r.expected);
    return {
      samples: rows.length,
      medianValue: median(values),
      medianExpected: round(median(expected) ?? 0),
      withinFourLevels: rows.filter((r) => Math.abs(r.value - r.expected) <= 4).length,
      maxValue: values.length ? Math.max(...values) : null
    };
  }

  function runWebglChecks() {
    const W = innerWidth, H = innerHeight;
    const gl = renderer.gl;
    const metrics = webglGlyphMetrics(CONFIG.fontFamily, 400);
    const size = letterSize();
    const out = { kind: renderer.kind, antialiasAttribute: gl.getContextAttributes().antialias, nudgePx: WEBGL_LETTER_NUDGE_Y_PX };
    const o = webglRoomOptions();
    const alpha = clamp(CONFIG.environmentOpacity, 0, 1);
    const majorAlpha = clamp(CONFIG.environmentMajorOpacity, 0, 1);
    const hw = Math.round(positiveNumber(CONFIG.environmentBoxWidth, 2400, 200)) / 2;
    const hh = Math.round(positiveNumber(CONFIG.environmentBoxHeight, 1600, 200)) / 2;
    const hd = Math.round(positiveNumber(CONFIG.environmentBoxDepth, 2400, 200)) / 2;
    const cell = chooseBoxGridCellSize(hw * 2, hh * 2, hd * 2, CONFIG.environmentBoxGridSize);
    const X = () => [1, 0, 0];

    setCamera(0, 0);
    setPopsToRest();
    const m = projection(0, 0, W, H);

    // Box: the first interior grid line on the back wall (z = -hd), a vertical line 1 cell from the left.
    const backLine = [];
    for (let y = -hh + 30; y <= hh - 30; y += 10) {
      backLine.push({ p: [-hw + cell + o.cx, y + o.cy, -hd + o.cz], ax: X() });
    }
    renderer.draw();
    out.roomBox = sampleLine(snapshot(), m, backLine, alpha, o.thickness, W, H);

    // Environment off: the same points must not light up.
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();
    renderer.draw();
    out.roomOff = sampleLine(snapshot(), m, backLine, alpha, o.thickness, W, H);
    CONFIG.environmentEnabled = true;
    renderer.rebuildEnvironment();
    renderer.draw();

    // Sphere: the equator (a major ring) and the 45-degree latitude ring (a minor ring).
    setAimTyperEnvironment("sphere");
    renderer.draw();
    const sphereSnap = snapshot();
    const R = positiveNumber(CONFIG.environmentSphereRadius, 1400, 100);
    const rEq = R - o.thickness / 2;
    const yLat = R * Math.sin(Math.PI / 4);
    const rLat = R * Math.cos(Math.PI / 4) - o.thickness / 2;
    const equator = [], lat45 = [];
    for (let k = 0; k < 720; k += 1) {
      const a = (k / 720) * 2 * Math.PI;
      const ax = [Math.cos(a), 0, Math.sin(a)];
      equator.push({ p: [rEq * ax[0] + o.cx, o.cy, rEq * ax[2] + o.cz], ax });
      lat45.push({ p: [rLat * ax[0] + o.cx, yLat + o.cy, rLat * ax[2] + o.cz], ax });
    }
    out.roomSphereMajor = sampleLine(sphereSnap, m, equator, majorAlpha, o.thickness, W, H);
    out.roomSphereMinor = sampleLine(sphereSnap, m, lat45, alpha, o.thickness, W, H);
    setAimTyperEnvironment("box");
    renderer.draw();

    // Letter 'a' as the target (face #999999). The glyph ink must sit inside its projected box.
    renderer.setKeyState("a", "target");
    renderer.draw();
    const sA = snapshot();
    const boxA = boxOf(webglLetterCorners(keyGeometryByLetter.get("a").hitModel, "a", size, metrics).map((p) => screen(m, p, W, H)));
    let faceCount = 0, inkCount = 0, inkBrightest = 0;
    let inkMinX = Infinity, inkMaxX = -Infinity, inkMinY = Infinity, inkMaxY = -Infinity;
    for (let y = Math.floor(boxA.top); y <= Math.ceil(boxA.bottom); y += 1) {
      for (let x = Math.floor(boxA.left); x <= Math.ceil(boxA.right); x += 1) {
        const v = pixelAt(sA, x, y);
        if (!v) continue;
        if (Math.abs(v[0] - 153) <= 2) faceCount += 1;
        if (Math.abs(v[0] - 153) > 20) {
          inkCount += 1;
          inkBrightest = Math.max(inkBrightest, v[0]);
          inkMinX = Math.min(inkMinX, x); inkMaxX = Math.max(inkMaxX, x);
          inkMinY = Math.min(inkMinY, y); inkMaxY = Math.max(inkMaxY, y);
        }
      }
    }
    out.letterA = {
      sizePx: size,
      box: { left: round(boxA.left), top: round(boxA.top), width: round(boxA.width), height: round(boxA.height) },
      faceSamePixels: faceCount, inkPixels: inkCount, inkBrightest,
      ink: inkCount ? { left: inkMinX, right: inkMaxX, top: inkMinY, bottom: inkMaxY } : null
    };
    renderer.setKeyState("a", "inactive");
    renderer.draw();

    // Word: typed letters in #707070, the rest in #ffffff. Each glyph's own box is checked.
    const word = currentWord();
    const layout = computeKeyLayout(W);
    typed = word.slice(0, 2);
    renderWord();
    const g = webglWordGlyphs(typed, word.slice(2), layout.wordHeight, layout.worldHeight, metrics);
    const gh = (metrics.ascent + metrics.descent) * (layout.wordHeight / WEBGL_ATLAS_SIZE_PX) / 2;
    renderer.draw();
    const sW = snapshot();
    const groups = { typed: { glyphs: 0, nearGray112: 0, brightest: 0 }, remaining: { glyphs: 0, nearWhite: 0, brightest: 0 } };
    for (const gl0 of g.glyphs) {
      const bb = boxOf([
        [gl0.centreX - gl0.halfWidth, gl0.centreY - gh, 0], [gl0.centreX + gl0.halfWidth, gl0.centreY - gh, 0],
        [gl0.centreX + gl0.halfWidth, gl0.centreY + gh, 0], [gl0.centreX - gl0.halfWidth, gl0.centreY + gh, 0]
      ].map((p) => screen(m, p, W, H)));
      const grp = gl0.typed ? groups.typed : groups.remaining;
      grp.glyphs += 1;
      for (let y = Math.floor(bb.top); y <= Math.ceil(bb.bottom); y += 1) {
        for (let x = Math.floor(bb.left); x <= Math.ceil(bb.right); x += 1) {
          const v = pixelAt(sW, x, y);
          if (!v) continue;
          grp.brightest = Math.max(grp.brightest, v[0]);
          if (gl0.typed) {
            if (Math.abs(v[0] - 112) <= 4) groups.typed.nearGray112 += 1;
          } else if (v[0] >= 250) {
            groups.remaining.nearWhite += 1;
          }
        }
      }
    }
    out.word = { typedLetters: 2, totalLetters: word.length, ...groups };
    typed = "";
    renderWord();
    renderer.draw();

    // Antialiasing: distinct gray levels across the left edge of key 'g' (target face 153), and across
    // the back-wall grid line (environment on). Plus the raw rows.
    renderer.setKeyState("g", "target");
    renderer.draw();
    const sG = snapshot();
    const hmG = keyGeometryByLetter.get("g").hitModel;
    const leftMid = screen(m, [hmG.cx - hmG.ux * hmG.halfWidth, hmG.cy - hmG.uy * hmG.halfWidth, hmG.cz - hmG.uz * hmG.halfWidth], W, H);
    const keyRow = [];
    for (let x = Math.floor(leftMid[0]) - 6; x <= Math.ceil(leftMid[0]) + 6; x += 1) {
      const v = pixelAt(sG, x, leftMid[1]);
      keyRow.push(v ? v[0] : null);
    }
    renderer.setKeyState("g", "inactive");
    const gridTop = screen(m, [-hw + cell + o.cx, hh - 200 + o.cy, -hd + o.cz], W, H);
    renderer.draw();
    const sGrid = snapshot();
    const gridRow = [];
    for (let x = Math.floor(gridTop[0]) - 6; x <= Math.ceil(gridTop[0]) + 6; x += 1) {
      const v = pixelAt(sGrid, x, gridTop[1]);
      gridRow.push(v ? v[0] : null);
    }
    const levelsBetween = (row, lo, hi) => new Set(row.filter((v) => v !== null && v > lo && v < hi)).size;
    out.antialias = {
      keyEdgeRow: keyRow,
      keyEdgeIntermediateLevels: levelsBetween(keyRow, 0, 153),
      gridRow,
      gridIntermediateLevels: levelsBetween(gridRow, 0, Math.max(0, ...gridRow.filter((v) => v !== null)))
    };
    return out;
  }

  // ---------- Runs ----------
  if (isSub) {
    await sleep(2000);
    const payload = { partBSub: true, width: innerWidth, kind: renderer.kind, consoleLog: window.__consoleLog || [] };
    if (renderer.kind === "css") payload.css = runCssChecks();
    window.parent.postMessage(payload, "*");
    return;
  }

  await sleep(1500);
  const out = { done: true, page: "partb-check", kind: renderer.kind, w: innerWidth, h: innerHeight, dpr: DPR };
  const originalFont = CONFIG.fontFamily;

  // A 700 px iframe of the same renderer, for the console and (CSS) the geometry at 700.
  const narrow = () => new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.src = `/?renderer=${renderer.kind}&vp=700`;
    frame.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${innerHeight}px;border:0;z-index:99999;background:#000`;
    const onMessage = (ev) => {
      if (!ev.data || !ev.data.partBSub) return;
      window.removeEventListener("message", onMessage);
      frame.remove();
      resolve(ev.data);
    };
    window.addEventListener("message", onMessage);
    document.body.appendChild(frame);
  });

  if (renderer.kind === "css") {
    out.css = runCssChecks();
    const sub = await narrow();
    out.narrowCss = sub.css;
    out.narrowConsole = sub.consoleLog;
  } else {
    out.webgl = runWebglChecks();

    // Still screen: count renderer.draw calls and gl.drawArrays calls over 2 s with nothing changing.
    const gl = renderer.gl;
    const realDraw = renderer.draw;
    const realDrawArrays = gl.drawArrays;
    let drawCalls = 0, drawArraysCalls = 0;
    renderer.draw = function () { drawCalls += 1; return realDraw.call(this); };
    gl.drawArrays = function (...args) { drawArraysCalls += 1; return realDrawArrays.apply(this, args); };
    await sleep(1000);
    drawCalls = 0;
    drawArraysCalls = 0;
    await sleep(2000);
    out.stillScreen = { rendererDrawCalls: drawCalls, glDrawArrays: drawArraysCalls };
    renderer.draw = realDraw;
    delete gl.drawArrays;

    // Missing font: the atlas must still draw the letters with the fallback stack.
    CONFIG.fontFamily = "NoSuchFontQzx";
    applyConfig();
    setCamera(0, 0);
    renderer.setKeyState("a", "target");
    renderer.draw();
    const mF = projection(0, 0, innerWidth, innerHeight);
    const boxF = boxOf(webglLetterCorners(keyGeometryByLetter.get("a").hitModel, "a", letterSize(), webglGlyphMetrics("NoSuchFontQzx", 400)).map((p) => screen(mF, p, innerWidth, innerHeight)));
    const sF = snapshot();
    let inkF = 0;
    for (let y = Math.floor(boxF.top); y <= Math.ceil(boxF.bottom); y += 1) {
      for (let x = Math.floor(boxF.left); x <= Math.ceil(boxF.right); x += 1) {
        const v = pixelAt(sF, x, y);
        if (v && Math.abs(v[0] - 153) > 20) inkF += 1;
      }
    }
    out.missingFont = { family: "NoSuchFontQzx", inkPixels: inkF, drew: inkF > 0 };
    CONFIG.fontFamily = originalFont;
    applyConfig();
    renderer.setKeyState("a", "inactive");
    renderer.draw();

    const sub = await narrow();
    out.narrow = { width: sub.width, kind: sub.kind, consoleLog: sub.consoleLog };
  }

  out.console = window.__consoleLog || [];
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
