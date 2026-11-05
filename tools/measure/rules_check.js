// Plan 034 step 9a rule checks (tools/measure/rules_check.js). Injected after script.js by ffserver.py (run.ps1
// -Harness; with -Pre tools/replay/pre.js when time must be held). Posts one result (done: true) to /__result.
// The same page runs on both renderers. Its iframes (1920, 1280 and 700 px wide) report their key boxes too.
//   crosshair:   the dot inverts on a white key and on the black background (WebGL pixels).
//   flick:       flickDebugEnabled true: the readout's z-order against the canvas and its pointer-events.
//   font:        fontFamily and scoreFontFamily not loaded: the glyphs still draw (WebGL pixels).
//   params:      each "Current 3D parameters" value: key boxes after applyConfig(), for CSS and WebGL.
//   env:         both environment shapes draw (WebGL pixels with the room on and off).
//   aimlerp:     aimLerpEnabled toggled while a line is on screen: no error, and the line is gone after clearing.
//   resize:      key boxes and canvas size at 1920, 1280 and 700 px.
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
    // The live perspective: CONFIG changes during the checks.
    webglViewProjection(yaw, pitch, innerWidth, innerHeight, Number(CONFIG.perspective) || 600, m);
    return m;
  };
  const scr = (m, p) => webglScreenPoint(m, p[0], p[1], p[2], innerWidth, innerHeight);
  // A key's box at the camera: CSS uses the key element's rectangle; WebGL projects the key's own corners.
  const keyBoxes = (yaw, pitch) => {
    // Every key at rest (a key left popped by an earlier check would otherwise shift its box).
    KEY_LETTERS.forEach((letter) => renderer.setKeyPop(letter, 0));
    setCam(yaw, pitch);
    renderer.draw();
    const m = isWebgl ? proj(yaw, pitch) : null;
    return KEY_LETTERS.map((letter) => {
      if (isWebgl) {
        const hm = keyGeometryByLetter.get(letter).hitModel;
        const pts = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => [
          hm.cx + sx * hm.halfWidth * hm.ux + sy * hm.halfHeight * hm.vx,
          hm.cy + sx * hm.halfWidth * hm.uy + sy * hm.halfHeight * hm.vy,
          hm.cz + sx * hm.halfWidth * hm.uz + sy * hm.halfHeight * hm.vz
        ]));
        const s = pts.map((p) => scr(m, p));
        return [Math.min(...s.map((p) => p[0])), Math.min(...s.map((p) => p[1])), Math.max(...s.map((p) => p[0])), Math.max(...s.map((p) => p[1]))].map((v) => Math.round(v * 100) / 100);
      }
      const r = keyByLetter.get(letter).getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 100) / 100);
    });
  };
  const snapshot = () => {
    renderer.draw();
    const canvas = renderer.canvas, gl = renderer.gl;
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return { w, h, buf };
  };
  const rgbAt = (s, x, y) => {
    const xd = Math.round(x * DPR), yd = Math.round(y * DPR);
    if (xd < 0 || yd < 0 || xd >= s.w || yd >= s.h) return null;
    const i = ((s.h - 1 - yd) * s.w + xd) * 4;
    return [s.buf[i], s.buf[i + 1], s.buf[i + 2]];
  };
  const countLit = (s, minRed) => {
    let n = 0;
    for (let i = 0; i < s.buf.length; i += 4) if (s.buf[i] > minRed) n += 1;
    return n;
  };
  const dirOf = (letter) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const dx = m.cx, dy = m.cy, dz = m.cz - (Number(CONFIG.perspective) || 600);
    const len = Math.hypot(dx, dy, dz);
    return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
  };
  let pageErrors = [];
  window.addEventListener("error", (e) => pageErrors.push(`${e.message} at ${e.lineno}`));
  window.addEventListener("unhandledrejection", (e) => pageErrors.push(String((e.reason && e.reason.stack) || e.reason)));

  // The 1920 / 700 px iframes: key boxes, the canvas size and the console.
  if (isSub) {
    await sleep(1500);
    const kb = keyBoxes(0, 0);
    const canvasInfo = isWebgl ? { w: renderer.canvas.width, h: renderer.canvas.height } : null;
    window.parent.postMessage({ ruleSub: true, width: innerWidth, height: innerHeight, dpr: DPR, keyBoxes: kb, canvas: canvasInfo, consoleLog: window.__consoleLog || [] }, "*");
    return;
  }

  await sleep(1500);
  const out = { done: true, page: "rules-check", kind: renderer.kind, w: innerWidth, h: innerHeight, dpr: DPR };

  // ---- Crosshair (WebGL). Empty space: black background, so the dot is white. A white key: the dot is black.
  if (isWebgl) {
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();
    setCam(0, 80);
    renderer.setKeyState("k", "inactive");
    const empty = snapshot();
    const cx = Math.floor(innerWidth / 2), cy = Math.floor(innerHeight / 2);
    const dotEmpty = rgbAt(empty, cx, cy);
    const aim = dirOf("k");
    setCam(aim.yaw, aim.pitch);
    renderer.setKeyState("k", "hover");
    const onWhite = snapshot();
    const dotOnWhite = rgbAt(onWhite, cx, cy);
    const faceOnWhite = rgbAt(onWhite, cx + 40, cy);
    renderer.setKeyState("k", "inactive");
    setCam(0, 0);
    out.crosshair = { onEmptyBlack: dotEmpty, expectedEmpty: [255, 255, 255], onWhiteKey: dotOnWhite, expectedOnWhiteKey: [0, 0, 0], faceNearDot: faceOnWhite };
    CONFIG.environmentEnabled = true;
    renderer.rebuildEnvironment();
  }

  // ---- Flick readout: on, its z-order against the canvas, and that it does not take pointer events.
  CONFIG.flickDebugEnabled = true;
  applyFlickDebugConfig();
  await sleep(100);
  const readout = document.getElementById("flickDebugReadout");
  const canvasEl = isWebgl ? renderer.canvas : null;
  const rcs = readout ? getComputedStyle(readout) : null;
  out.flick = {
    exists: Boolean(readout),
    position: rcs ? rcs.position : null,
    zIndex: rcs ? rcs.zIndex : null,
    pointerEvents: rcs ? rcs.pointerEvents : null,
    readoutRect: readout ? readout.getBoundingClientRect().toJSON() : null,
    canvasZIndex: canvasEl ? getComputedStyle(canvasEl).zIndex : null,
    canvasPosition: canvasEl ? getComputedStyle(canvasEl).position : null,
    domOrderReadoutAfterCanvas: canvasEl && readout ? Boolean(canvasEl.compareDocumentPosition(readout) & Node.DOCUMENT_POSITION_FOLLOWING) : null
  };
  CONFIG.flickDebugEnabled = false;
  applyFlickDebugConfig();

  // ---- Font not loaded: the glyphs still draw, and the score number draws in its fallback.
  if (isWebgl) {
    setCam(0, 0);
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();
    renderer.setKeyState("a", "target");
    const good = snapshot();
    const ga = keyBoxes(0, 0)[0];
    const countIn = (s, b, threshold = 200) => {
      let n = 0;
      for (let y = Math.floor(b[1]); y <= Math.ceil(b[3]); y += 1) for (let x = Math.floor(b[0]); x <= Math.ceil(b[2]); x += 1) { const v = rgbAt(s, x, y); if (v && v[0] >= threshold) n += 1; }
      return n;
    };
    const aIndex = KEY_LETTERS.indexOf("a");
    const goodInk = countIn(good, keyBoxes(0, 0)[aIndex]);
    CONFIG.fontFamily = "NoSuchFontQzx";
    applyConfig();
    const bogus = snapshot();
    const bogusInk = countIn(bogus, keyBoxes(0, 0)[aIndex]);
    CONFIG.fontFamily = "JetBrains Mono";
    applyConfig();
    renderer.setKeyState("a", "inactive");
    setCam(0, 0);
    // The score number in a font that is not loaded.
    renderer.setScoreText("777");
    const scoreGood = snapshot();
    CONFIG.scoreFontFamily = "NoSuchScoreFontQzx";
    applyConfig();
    renderer.setScoreText("777");
    const scoreBogus = snapshot();
    CONFIG.scoreFontFamily = "JetBrains Mono";
    applyConfig();
    // The score's box, projected from the renderer's run (the CSS score element is hidden under WebGL).
    const runs = renderer.debugScoreRuns().runs;
    const sm = new Float32Array(16);
    webglViewProjection(0, 0, innerWidth, innerHeight, Number(CONFIG.perspective) || 600, sm);
    const r0 = runs[0];
    const pts = [[r0[0], r0[2]], [r0[1], r0[2]], [r0[1], r0[3]], [r0[0], r0[3]]].map((p) => webglScreenPoint(sm, p[0], p[1], Number(CONFIG.scoreOffsetZ) || 0, innerWidth, innerHeight));
    const scoreBox = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    // Ink on the target face (#999999, red 153): any pixel that differs from the face by more than 20.
    const inkDiff = (s, b) => {
      let n = 0, max = 0;
      for (let y = Math.floor(b[1]); y <= Math.ceil(b[3]); y += 1) for (let x = Math.floor(b[0]); x <= Math.ceil(b[2]); x += 1) {
        const v = rgbAt(s, x, y);
        if (!v) continue;
        if (Math.abs(v[0] - 153) > 20) n += 1;
        if (v[0] > max) max = v[0];
      }
      return { ink: n, maxRed: max };
    };
    const aBox = keyBoxes(0, 0)[aIndex];
    out.fonts = { letterInkGood: goodInk, letterInkBogus: bogusInk, scoreInkGood: countIn(scoreGood, scoreBox, 150), scoreInkBogus: countIn(scoreBogus, scoreBox, 150), letterDiffGood: inkDiff(good, aBox), letterDiffBogus: inkDiff(bogus, aBox) };
    CONFIG.environmentEnabled = true;
    renderer.rebuildEnvironment();
  } else {
    out.fonts = { note: "CSS: a font that is not loaded falls back to the next family in the stack; no pixel check here." };
  }

  // ---- Current 3D parameters: key boxes after applyConfig(), for each value (box at camera (0, 0)).
  const params = [
    ["perspective", 800], ["horizontalWarp", 40], ["verticalWarp", 12], ["horizontalDepth", 90],
    ["verticalDepth", 20], ["curvePower", 2.4]
  ];
  out.params = [];
  for (const [name, alt] of params) {
    const old = CONFIG[name];
    const base = keyBoxes(0, 0);
    CONFIG[name] = alt;
    applyConfig();
    const changed = keyBoxes(0, 0);
    CONFIG[name] = old;
    applyConfig();
    const back = keyBoxes(0, 0);
    out.params.push({ name, from: old, to: alt, keyBoxes: changed, baseline: base, restoredMatches: JSON.stringify(back) === JSON.stringify(base) });
  }
  setCam(0, 0);

  // ---- Environment: both shapes draw (WebGL: lit pixels with the room on and off; CSS: the enclosure elements).
  if (isWebgl) {
    renderer.setKeyState("a", "inactive");
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();
    const off = snapshot();
    CONFIG.environmentEnabled = true;
    setAimTyperEnvironment("box");
    const box = snapshot();
    setAimTyperEnvironment("sphere");
    const sphere = snapshot();
    setAimTyperEnvironment("box");
    out.environment = { litWithRoomOff: countLit(off, 5), litWithBox: countLit(box, 5), litWithSphere: countLit(sphere, 5), boxAddsPixels: countLit(box, 5) - countLit(off, 5), sphereAddsPixels: countLit(sphere, 5) - countLit(off, 5) };
  } else {
    setAimTyperEnvironment("box");
    const boxEdges = document.querySelectorAll(".environment-box-edge").length;
    setAimTyperEnvironment("sphere");
    const sphereRings = document.querySelectorAll(".environment-sphere-ring").length;
    setAimTyperEnvironment("box");
    out.environment = { boxEdges, sphereRings };
  }

  // ---- Aim lerp toggled while a line is on screen. No error, and the line goes when it is cleared.
  const errorsBefore = pageErrors.length;
  renderer.setKeyState("a", "inactive");
  lineStartYaw = -30; lineStartPitch = 10; lineEndYaw = -10; lineEndPitch = 12;
  renderStraightLineArc(false);
  renderer.draw();
  setAimTyperAimLerp(false);
  await sleep(50);
  setAimTyperAimLerp(true);
  await sleep(50);
  setAimTyperAimLerp(false);
  renderStraightLineArc(false);
  renderer.draw();
  hideStraightLineVisual(true);
  renderer.draw();
  const after = isWebgl ? renderer.debugLineBuffers() : null;
  out.aimLerp = {
    errorsDuringToggle: pageErrors.length - errorsBefore,
    movingAfterClear: after ? after.moving.length : null,
    cssActiveSegmentsAfterClear: isWebgl ? null : (activeArcGroup ? lineViews.get(activeArcGroup)?.activeSegmentCount ?? 0 : 0)
  };
  setAimTyperAimLerp(true);
  releaseActiveArcGroup();

  // ---- Resize: key boxes and the canvas at 1920 and 700 wide (iframes), and the page's own width.
  out.resize = { own: { width: innerWidth, keyBoxes: keyBoxes(0, 0), canvas: isWebgl ? { w: renderer.canvas.width, h: renderer.canvas.height } : null } };
  const sub = async (width) => new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ error: "iframe timed out", width }), 20000);
    const frame = document.createElement("iframe");
    frame.src = `/?renderer=${renderer.kind}&vp=${width}`;
    frame.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${innerHeight}px;border:0;z-index:99999;background:#000`;
    const onMessage = (ev) => {
      if (!ev.data || !ev.data.ruleSub || ev.data.width !== width) return;
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      frame.remove();
      resolve(ev.data);
    };
    window.addEventListener("message", onMessage);
    document.body.appendChild(frame);
  });
  out.resize.w1920 = await sub(1920);
  out.resize.w700 = await sub(700);

  out.pageErrors = pageErrors;
  out.console = window.__consoleLog || [];
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
