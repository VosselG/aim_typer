// Plan 034 step 7 checks for clicked-key outlines (tools/measure/outline_check.js). Injected after script.js
// by tools/measure/ffserver.py through run.ps1 -Harness. Posts one result (done: true) to /__result.
// Both renderers run the geometry check (the CSS outline layer's boxes are the reference). The WebGL page also
// reads pixels: the ring, the hit flash, a popped key in front of a resting outline, a line joining two
// outlines, double outlines, and the still screen. Changes no game code.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isSub = window.top !== window;
  const isWebgl = renderer.kind === "webgl";
  const P = Number(CONFIG.perspective) || 600;
  const DPR = window.devicePixelRatio || 1;
  const KEYS = ["a", "g", "k", "z"];
  const CAMS = [[0, 0], [-30, 15], [45, -25]];

  // The 700 px iframe: the same page, one outline, and its console.
  if (isSub) {
    renderer.setKeyOutline("g", "normal");
    await sleep(1200);
    window.parent.postMessage({ outlineSub: true, width: innerWidth, kind: renderer.kind, consoleLog: window.__consoleLog || [] }, "*");
    return;
  }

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
  const bboxOf = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  };
  // The outline's outer corners, in order: (-,-), (+,-), (+,+), (-,+). Its center is the resting center
  // moved 0.5 px toward the player (z only).
  const outlineCorners = (letter) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const cz = m.cz + 0.5;
    const pt = (x, y) => [m.cx + x * m.ux + y * m.vx, m.cy + x * m.uy + y * m.vy, cz + x * m.uz + y * m.vz];
    return [pt(-m.halfWidth, -m.halfHeight), pt(m.halfWidth, -m.halfHeight), pt(m.halfWidth, m.halfHeight), pt(-m.halfWidth, m.halfHeight)];
  };
  const thickness = () => Math.max(0.25, Number(CONFIG.straightLineThickness) || 1);
  const snap = () => {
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
  // A ring sample: the brightest red value in a 3x3 block, and the same pixel with no outline.
  const ringRead = (onSnap, bgSnap, p, m, alpha) => {
    const sp = scr(m, p);
    let best = -1, bx = 0, by = 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const v = rgbAt(onSnap, sp[0] + dx, sp[1] + dy);
        if (v && v[0] > best) { best = v[0]; bx = sp[0] + dx; by = sp[1] + dy; }
      }
    }
    const bg = rgbAt(bgSnap, bx, by)[0];
    return { on: best, bg, expected: Math.round((alpha * 255 + (1 - alpha) * bg) * 10) / 10, x: bx, y: by };
  };
  // Two sample points on the ring's center line: the left bar and the top bar.
  const ringPoints = (letter) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const t = thickness();
    const cz = m.cz + 0.5;
    const pt = (x, y) => [m.cx + x * m.ux + y * m.vx, m.cy + x * m.uy + y * m.vy, cz + x * m.uz + y * m.vz];
    return { left: pt(-(m.halfWidth - t / 2), 0), top: pt(0, m.halfHeight - t / 2) };
  };
  const dirOf = (letter) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const dx = m.cx, dy = m.cy, dz = m.cz - P;
    const len = Math.hypot(dx, dy, dz);
    return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
  };
  const clearAll = () => {
    finishAllWordBankTransfersImmediately();
    clearCommittedWordArcs();
    if (activeArcGroup) releaseActiveArcGroup();
    straightLineArcGroups.forEach((g) => { if (g.inUse) releaseArcGroup(g); });
    KEY_LETTERS.forEach((letter) => renderer.setKeyOutline(letter, "none"));
    renderer.setKeyState("g", "inactive");
    renderer.setKeyFlash("g", false);
    renderer.setKeyPop("g", 0);
    pendingWordPoints = 0;
  };

  await sleep(1500);
  const out = { done: true, page: "outline-check", kind: renderer.kind, w: innerWidth, h: innerHeight };

  // ---- A. Geometry (both renderers): the outer box of each outline.
  out.geometry = { keys: KEYS, cams: [] };
  for (const [yaw, pitch] of CAMS) {
    setCam(yaw, pitch);
    KEYS.forEach((letter) => renderer.setKeyOutline(letter, "normal"));
    renderer.draw();
    const m = isWebgl ? proj(yaw, pitch) : null;
    const per = {};
    KEYS.forEach((letter) => {
      if (isWebgl) {
        per[letter] = bboxOf(outlineCorners(letter).map((p) => scr(m, p)));
      } else {
        const r = outlineKeyByLetter.get(letter).getBoundingClientRect();
        per[letter] = { l: r.left, r: r.right, t: r.top, b: r.bottom };
      }
    });
    out.geometry.cams.push({ yaw, pitch, per });
    KEYS.forEach((letter) => renderer.setKeyOutline(letter, "none"));
  }

  if (isWebgl) {
    const m0 = proj(0, 0);
    setCam(0, 0);
    CONFIG.environmentEnabled = false;
    renderer.rebuildEnvironment();

    // ---- B. Ring pixels, normal and flash, on key g at camera (0, 0), over the key face.
    renderer.setKeyOutline("g", "none");
    renderer.draw();
    const bgSnap = snap();
    const pts = ringPoints("g");
    renderer.setKeyOutline("g", "normal");
    renderer.draw();
    const normalSnap = snap();
    const normalAlpha = clamp(CONFIG.straightLineOpacity, 0, 1);
    renderer.setKeyOutline("g", "flash");
    renderer.draw();
    const flashSnap = snap();
    const flashAlpha = clamp(CONFIG.keyOutlineFlashOpacity, 0, 1);
    out.ring = {
      straightLineOpacity: normalAlpha,
      keyOutlineFlashOpacity: flashAlpha,
      normalLeft: ringRead(normalSnap, bgSnap, pts.left, m0, normalAlpha),
      normalTop: ringRead(normalSnap, bgSnap, pts.top, m0, normalAlpha),
      flashLeft: ringRead(flashSnap, bgSnap, pts.left, m0, flashAlpha),
      flashTop: ringRead(flashSnap, bgSnap, pts.top, m0, flashAlpha)
    };

    // ---- C. The hit flash overrides everything: a repeated letter that stays the target, with an outline.
    renderer.setKeyOutline("g", "normal");
    renderer.setKeyState("g", "target");
    renderer.setKeyFlash("g", true);
    renderer.draw();
    const hitSnap = snap();
    const gc = keyGeometryByLetter.get("g").hitModel;
    const centre = scr(m0, [gc.cx, gc.cy, gc.cz]);
    out.flashHit = { centreRgb: rgbAt(hitSnap, centre[0], centre[1]), expectedRgb: [0, 102, 255] };
    renderer.setKeyFlash("g", false);
    renderer.draw();
    const targetSnap = snap();
    out.flashHit.targetCentreRgb = rgbAt(targetSnap, centre[0], centre[1]);
    out.flashHit.targetExpectedRgb = [153, 153, 153];
    renderer.setKeyState("g", "inactive");
    renderer.setKeyOutline("g", "none");

    // ---- D. A popped key in front of its resting outline hides it.
    renderer.setKeyOutline("g", "normal");
    renderer.draw();
    const beforePop = snap();
    const beforeValue = ringRead(beforePop, bgSnap, pts.left, m0, normalAlpha);
    renderer.setKeyPop("g", CONFIG.keyPopDepth);
    renderer.draw();
    const popped = snap();
    const afterValue = ringRead(popped, bgSnap, pts.left, m0, normalAlpha);
    out.popped = {
      popDistance: CONFIG.keyPopDepth,
      ringBeforePop: beforeValue.on,
      atSamePixelAfterPop: rgbAt(popped, scr(m0, pts.left)[0], scr(m0, pts.left)[1]),
      ringAfterPopBrightest: afterValue.on,
      expectedWhenHidden: 13
    };
    renderer.setKeyPop("g", 0);
    renderer.setKeyOutline("g", "none");
    renderer.draw();

    // ---- E. A landed line from g to h: its ends meet the outline edges.
    const A = dirOf("g"), B = dirOf("h");
    const dep = findDepartureKeyEdge("g", A.yaw, A.pitch, B.yaw, B.pitch);
    const arr = dep ? findArrivalKeyEdge("h", dep.yaw, dep.pitch, B.yaw, B.pitch) : null;
    out.connection = { found: Boolean(dep && arr) };
    if (dep && arr) {
      lineStartYaw = dep.yaw; lineStartPitch = dep.pitch; lineEndYaw = arr.yaw; lineEndPitch = arr.pitch;
      renderer.setKeyOutline("g", "normal");
      renderer.setKeyOutline("h", "normal");
      renderStraightLineArc(false);
      renderer.draw();
      const tmp = new Float64Array(3);
      webglAimPoint(dep.yaw, dep.pitch, tmp);
      const startScr = scr(m0, [tmp[0], tmp[1], tmp[2]]);
      webglAimPoint(arr.yaw, arr.pitch, tmp);
      const endScr = scr(m0, [tmp[0], tmp[1], tmp[2]]);
      const polyG = outlineCorners("g").map((p) => scr(m0, p));
      const polyH = outlineCorners("h").map((p) => scr(m0, p));
      const segDist = (p, a, b) => {
        const vx = b[0] - a[0], vy = b[1] - a[1];
        const L = vx * vx + vy * vy;
        const t = L > 0 ? clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L, 0, 1) : 0;
        return Math.hypot(p[0] - (a[0] + vx * t), p[1] - (a[1] + vy * t));
      };
      const polyDist = (p, poly) => Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length])));
      out.connection.startToOutlineG = Math.round(polyDist(startScr, polyG) * 100) / 100;
      out.connection.endToOutlineH = Math.round(polyDist(endScr, polyH) * 100) / 100;
      out.connection.startToOutlineH = Math.round(polyDist(startScr, polyH) * 100) / 100;
      out.connection.endToOutlineG = Math.round(polyDist(endScr, polyG) * 100) / 100;
      out.connection.startScr = startScr.map((v) => Math.round(v * 100) / 100);
      out.connection.endScr = endScr.map((v) => Math.round(v * 100) / 100);
      releaseActiveArcGroup();
      renderer.setKeyOutline("g", "none");
      renderer.setKeyOutline("h", "none");
      renderer.draw();
    }

    // ---- F. Double outlines: the game holds the key twice, the renderer shows one ring.
    const k = ringPoints("k");
    renderer.draw();
    const kBg = snap();
    holdKeyOutline("k");
    renderer.draw();
    const oneHold = snap();
    const oneHoldValue = ringRead(oneHold, kBg, k.left, m0, normalAlpha).on;
    holdKeyOutline("k");
    renderer.draw();
    const twoHolds = snap();
    const twoHoldValue = ringRead(twoHolds, kBg, k.left, m0, normalAlpha).on;
    out.doubleOutline = { oneHold: oneHoldValue, twoHolds: twoHoldValue, sameRing: oneHoldValue === twoHoldValue };
    renderer.setKeyOutline("k", "none");
    keyOutlineStateByLetter.delete("k");
    renderer.draw();

    // ---- G. Still screen: outlines shown, nothing changing. No draw work after the settle.
    renderer.setKeyOutline("g", "normal");
    renderer.setKeyOutline("z", "flash");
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
    renderer.setKeyOutline("g", "none");
    renderer.setKeyOutline("z", "none");
    renderer.draw();
  }

  // Leave the page as it was.
  KEYS.forEach((letter) => renderer.setKeyOutline(letter, "none"));
  clearAll();
  CONFIG.environmentEnabled = true;
  if (isWebgl) renderer.rebuildEnvironment();

  // ---- H. The console at 1280 wide, and the same page in a 700 px iframe.
  out.console = window.__consoleLog || [];
  const narrow = await new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.src = `/?renderer=${renderer.kind}&vp=700`;
    frame.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${innerHeight}px;border:0;z-index:99999;background:#000`;
    const onMessage = (ev) => {
      if (!ev.data || !ev.data.outlineSub) return;
      window.removeEventListener("message", onMessage);
      frame.remove();
      resolve(ev.data);
    };
    window.addEventListener("message", onMessage);
    document.body.appendChild(frame);
  });
  out.narrow = { width: narrow.width, kind: narrow.kind, consoleLog: narrow.consoleLog };
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
