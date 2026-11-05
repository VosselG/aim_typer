// Plan 034 step 5, part A checks. Injected after script.js by tools/measure/ffserver.py through run.ps1.
//  - In the CSS page: compares the WebGL key projection with getBoundingClientRect of the CSS keys.
//  - In the WebGL page: colors (readPixels), draw count, lost context, sizing, accessibility, and a
//    700 px iframe for the console check.
// Posts the result to /__result.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isSub = window.top !== window;

  // The 700 px iframe: report its size, renderer and console log to the top page.
  if (isSub) {
    await sleep(2000);
    window.parent.postMessage({
      webglSub: true,
      width: innerWidth,
      kind: renderer.kind,
      canvasOk: renderer.kind === "webgl" ? (renderer.canvas.width > 0 && renderer.canvas.height > 0) : null,
      consoleLog: window.__consoleLog || []
    }, "*");
    return;
  }

  await sleep(1500);
  const out = { done: true, page: "webgl-check", kind: renderer.kind, w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1 };
  const P = Number(CONFIG.perspective) || 600;
  const W = innerWidth, H = innerHeight;

  // Camera and pops, set the same way the game does (model states, then renderKeyPops).
  const setCamera = (yaw, pitch) => {
    cameraYaw = yaw;
    cameraPitch = pitch;
    targetCameraYaw = yaw;
    targetCameraPitch = pitch;
    applyView();
  };
  const setPops = (pops) => {
    const now = performance.now();
    KEY_LETTERS.forEach((letter) => {
      const d = pops[letter] || 0;
      keyPopStates.set(letter, { start: d, end: d, startTime: now, duration: 0, reversingStart: d, reversingFactor: 1, settled: false });
    });
    renderKeyPops();
  };
  const cams = [[0, 0], [-30, 15], [45, -25], [64, 32]];
  const popVariants = [
    { name: "rest", pops: {} },
    { name: "popped", pops: { a: 28, g: 28, p: 28, z: 28, h: 14 } }
  ];

  if (renderer.kind === "css") {
    // Position check: the projected corners against the CSS key rectangles, same camera, same pops.
    const results = [];
    const behindEyeKeys = [];
    let worst = 0;
    for (const variant of popVariants) {
      for (const [yaw, pitch] of cams) {
        setCamera(yaw, pitch);
        setPops(variant.pops);
        const m = webglViewProjection(yaw, pitch, W, H, P);
        let camWorst = 0;
        let camWorstLetter = null;
        for (const letter of KEY_LETTERS) {
          const el = keyByLetter.get(letter);
          const rect = el.getBoundingClientRect();
          const hm = keyGeometryByLetter.get(letter).hitModel;
          const d = variant.pops[letter] || 0;
          const c = [hm.cx + hm.nx * d, hm.cy + hm.ny * d, hm.cz + hm.nz * d];
          const hu = [hm.ux * hm.halfWidth, hm.uy * hm.halfWidth, hm.uz * hm.halfWidth];
          const hv = [hm.vx * hm.halfHeight, hm.vy * hm.halfHeight, hm.vz * hm.halfHeight];
          const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [0, 1, 2].map((k) => c[k] + sx * hu[k] + sy * hv[k]));
          // A corner within 100 units of the eye plane (w < 100) projects far off screen, and there the
          // CSS rectangle and the projection are not comparable at 1 px. Such keys are counted and skipped.
          // They occur only at the extreme camera (64, 32), where they lie well outside the screen.
          const behindEye = corners.some((p) => (m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]) < 100);
          if (behindEye) {
            behindEyeKeys.push(`${variant.name} ${yaw},${pitch} ${letter}`);
            continue;
          }
          const pts = corners.map((p) => webglScreenPoint(m, p[0], p[1], p[2], W, H));
          const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
          const diff = Math.max(
            Math.abs(Math.min(...xs) - rect.left),
            Math.abs(Math.max(...xs) - rect.right),
            Math.abs(Math.min(...ys) - rect.top),
            Math.abs(Math.max(...ys) - rect.bottom)
          );
          if (diff > camWorst) { camWorst = diff; camWorstLetter = letter; }
        }
        worst = Math.max(worst, camWorst);
        results.push({ pops: variant.name, yaw, pitch, worstPx: Math.round(camWorst * 1000) / 1000, letter: camWorstLetter, keysCompared: 26 - behindEyeKeys.filter((k) => k.startsWith(`${variant.name} ${yaw},${pitch} `)).length });
      }
    }
    setCamera(0, 0);
    keyPopStates.clear();
    updateKeyDimming();
    out.position = { worstPx: Math.round(worst * 1000) / 1000, allowedPx: 1, cameras: results, behindEyeSkipped: behindEyeKeys };
  } else {
    const gl = renderer.gl;
    const canvas = renderer.canvas;
    const dpr = window.devicePixelRatio || 1;
    const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

    // Readiness and sizing.
    out.sizing = {
      canvasWidth: canvas.width, canvasHeight: canvas.height,
      expectedWidth: Math.round(W * dpr), expectedHeight: Math.round(H * dpr),
      worldDisplay: document.getElementById("world").style.display,
      environmentDisplay: document.getElementById("environmentWorld").style.display,
      crosshairDisplay: document.querySelector(".crosshair").style.display,
      canvasRole: canvas.getAttribute("role"), canvasLabel: canvas.getAttribute("aria-label"),
      sceneId: document.getElementById("scene").id
    };
    const live = [...document.querySelectorAll("[aria-live]")].find((el) => el.getAttribute("aria-live") === "polite" && el.id !== "word");
    out.accessibility = { liveText: live ? live.textContent : null, expectedWord: currentWord() };

    // Colors. Camera at rest, no pops. Each key is read at its projected center.
    setCamera(0, 0);
    setPops({});
    renderer.setKeyState("h", "following");
    renderer.setKeyState("g", "target");
    renderer.setKeyState("k", "hover");
    renderer.setKeyFlash("d", true);
    renderer.draw();
    const m = webglViewProjection(0, 0, W, H, P);
    const cfg = {
      inactive: validHexColor(CONFIG.inactiveKeyColor, "#0d0d0d"),
      following: validHexColor(CONFIG.futureKeyColor, "#404040"),
      target: validHexColor(CONFIG.targetKeyColor, "#999999"),
      hover: validHexColor(CONFIG.hoverKeyColor, "#ffffff"),
      hit: validHexColor(CONFIG.hitKeyColor, "#0066ff")
    };
    const samples = [["a", "inactive"], ["h", "following"], ["g", "target"], ["k", "hover"], ["d", "flash"]];
    const colorResults = samples.map(([letter, label]) => {
      const hm = keyGeometryByLetter.get(letter).hitModel;
      const [sx, sy] = webglScreenPoint(m, hm.cx, hm.cy, hm.cz, W, H);
      const x = Math.round(sx * dpr);
      const y = canvas.height - Math.round(sy * dpr) - 1;
      const px = new Uint8Array(4);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const expected = label === "flash" ? rgbOf(cfg.hit) : rgbOf(cfg[label]);
      const maxDiff = Math.max(...[0, 1, 2].map((i) => Math.abs(px[i] - expected[i])));
      return { letter, state: label, read: [px[0], px[1], px[2]], expected, maxDiff };
    });
    out.colors = { results: colorResults, worstDiff: Math.max(...colorResults.map((r) => r.maxDiff)) };
    renderer.setKeyState("h", "inactive");
    renderer.setKeyState("g", "inactive");
    renderer.setKeyState("k", "inactive");
    renderer.setKeyFlash("d", false);

    // Draw count: a still screen draws nothing; a change draws; then it stops again.
    let drawCalls = 0, glDraws = 0;
    const originalDraw = renderer.draw;
    renderer.draw = function () { drawCalls += 1; return originalDraw.call(this); };
    const originalDrawArrays = gl.drawArrays;
    gl.drawArrays = function (...args) { glDraws += 1; return originalDrawArrays.apply(this, args); };
    await sleep(1000);
    drawCalls = 0; glDraws = 0;
    await sleep(2000);
    const still = { drawCalls, glDraws };
    renderer.setKeyState("a", "target");
    await sleep(300);
    const afterChange = { drawCalls, glDraws };
    drawCalls = 0; glDraws = 0;
    await sleep(1000);
    const settledAgain = { drawCalls, glDraws };
    renderer.setKeyState("a", "inactive");
    renderer.draw = originalDraw;
    gl.drawArrays = originalDrawArrays;
    out.draws = { stillFor2s: still, afterOneChange: afterChange, settledAfterChange1s: settledAgain };

    // Lost context: loss must not throw, and restore must draw again.
    const ext = gl.getExtension("WEBGL_lose_context");
    let lostEvents = 0, restoredEvents = 0;
    canvas.addEventListener("webglcontextlost", () => { lostEvents += 1; });
    canvas.addEventListener("webglcontextrestored", () => { restoredEvents += 1; });
    let drawWhileLostThrew = null;
    if (ext) {
      ext.loseContext();
      await sleep(400);
      const lostNow = gl.isContextLost();
      try { renderer.draw(); drawWhileLostThrew = false; } catch (e) { drawWhileLostThrew = String(e); }
      ext.restoreContext();
      await sleep(800);
      renderer.setKeyState("a", "target");
      renderer.draw();
      const hm = keyGeometryByLetter.get("a").hitModel;
      const [sx, sy] = webglScreenPoint(m, hm.cx, hm.cy, hm.cz, W, H);
      const px = new Uint8Array(4);
      gl.readPixels(Math.round(sx * dpr), canvas.height - Math.round(sy * dpr) - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const expected = rgbOf(cfg.target);
      out.lostContext = {
        extension: true, lostEvents, restoredEvents, isContextLostWhileLost: lostNow,
        drawWhileLostThrew, afterRestoreRead: [px[0], px[1], px[2]], expected,
        afterRestoreOk: Math.max(...[0, 1, 2].map((i) => Math.abs(px[i] - expected[i]))) <= 1
      };
      renderer.setKeyState("a", "inactive");
    } else {
      out.lostContext = { extension: false };
    }

    // The 700 px iframe: same page, narrower window.
    const sub = await new Promise((resolve) => {
      const frame = document.createElement("iframe");
      frame.src = "/?renderer=webgl&vp=700";
      frame.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${H}px;border:0;z-index:99999;background:#000`;
      const onMessage = (ev) => {
        if (!ev.data || !ev.data.webglSub) return;
        window.removeEventListener("message", onMessage);
        frame.remove();
        resolve(ev.data);
      };
      window.addEventListener("message", onMessage);
      document.body.appendChild(frame);
    });
    out.narrow = sub;
    out.consoleTop = (window.__consoleLog || []);
  }

  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
