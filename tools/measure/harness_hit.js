// Plan 034 step 3, section 8.2: shadow test. Compares the DOM hit test (aimedKey) with the new
// math (hitKeyAtOrientation) at the same camera orientation. Injected after script.js by
// tools/measure/ffserver.py through run.ps1. Posts the result to /__result.
//
// The top page runs the grid at its own width, then the mid-pop and overlap cases.
// Other widths run in iframes of that width (run.ps1 cannot size the Firefox window).
// Each iframe runs its grid and sends the result to the top page with postMessage.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isSub = window.top !== window;
  const EDGE_BAND_PX = 1.5;

  const perspective = () => Number(CONFIG.perspective) || 600;

  // Camera: the same write the game does, so the DOM and the math see the same orientation.
  const setCamera = (yaw, pitch) => {
    cameraYaw = yaw;
    cameraPitch = pitch;
    targetCameraYaw = yaw;
    targetCameraPitch = pitch;
    applyView();
  };

  // Ray direction for a crosshair orientation (same convention as hitKeyAtOrientation).
  const rayOf = (yawDeg, pitchDeg) => {
    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const c = Math.cos(pitch);
    return { dx: c * Math.sin(yaw), dy: Math.sin(pitch), dz: -c * Math.cos(yaw) };
  };

  // Where a ray hits one key's face (popped by `pop`), in face coordinates (px). Null if the ray misses or the face is behind.
  const faceHit = (m, pop, ray) => {
    const cx = m.cx + m.nx * pop;
    const cy = m.cy + m.ny * pop;
    const cz = m.cz + m.nz * pop;
    const den = m.nx * ray.dx + m.ny * ray.dy + m.nz * ray.dz;
    if (den >= -1e-9) return null;
    const t = (m.nx * cx + m.ny * cy + m.nz * (cz - perspective())) / den;
    if (!(t > 0)) return null;
    const hx = t * ray.dx - cx;
    const hy = t * ray.dy - cy;
    const hz = perspective() + t * ray.dz - cz;
    return { t, across: hx * m.ux + hy * m.uy + hz * m.uz, down: hx * m.vx + hy * m.vy + hz * m.vz };
  };

  // Distance (px) from the ray's hit point to the nearest key edge, over every front-facing key.
  const nearestEdge = (yaw, pitch, now) => {
    const ray = rayOf(yaw, pitch);
    let best = Infinity;
    keyGeometryByLetter.forEach((g, letter) => {
      const m = g.hitModel;
      const h = faceHit(m, keyPopDistanceAt(letter, now), ray);
      if (!h) return;
      const ax = Math.abs(h.across) - m.halfWidth;
      const dy = Math.abs(h.down) - m.halfHeight;
      const d = ax <= 0 && dy <= 0 ? Math.min(-ax, -dy) : Math.hypot(Math.max(ax, 0), Math.max(dy, 0));
      if (d < best) best = d;
    });
    return best;
  };

  // The word element (or anything else) that covers the crosshair when the DOM returns no key.
  const describeBlocker = (el) => {
    if (!el) return "none";
    if (el.closest && el.closest("#word")) return "word";
    if (el.closest && el.closest("#keyboard .key")) return "key";
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/)[0]}` : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };

  // Runs a list of orientations. Yields to the browser every few hundred points.
  const runCase = async (name, step, yaws, pitches) => {
    const now = performance.now();
    const c = { name, step, width: innerWidth, points: 0, agree: 0, disagree: 0, withinBand: 0, deeper: 0,
      maxEdgePx: 0, domNull: 0, domNullBlockers: {}, kinds: {}, examples: [], worst: null };
    for (let i = 0; i < yaws.length; i += 1) {
      const yaw = yaws[i];
      const pitch = pitches[i];
      setCamera(yaw, pitch);
      const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      const domEl = el ? el.closest("#keyboard .key") : null;
      const dom = domEl ? domEl.dataset.key : null;
      if (!dom) {
        c.domNull += 1;
        const b = describeBlocker(el);
        c.domNullBlockers[b] = (c.domNullBlockers[b] || 0) + 1;
      }
      const math = hitKeyAtOrientation(yaw, pitch, now);
      c.points += 1;
      if (dom === math) {
        c.agree += 1;
      } else {
        c.disagree += 1;
        const edge = nearestEdge(yaw, pitch, now);
        const kind = `dom=${dom ? "key" : "none"} math=${math ? "key" : "none"}`;
        c.kinds[kind] = (c.kinds[kind] || 0) + 1;
        if (edge <= EDGE_BAND_PX) c.withinBand += 1;
        else c.deeper += 1;
        if (edge > c.maxEdgePx) c.maxEdgePx = edge;
        const ex = { yaw: Math.round(yaw * 1000) / 1000, pitch: Math.round(pitch * 1000) / 1000, dom, math, edgePx: Math.round(edge * 1000) / 1000 };
        if (!c.worst || edge > c.worst.edgePx) c.worst = ex;
        if (c.examples.length < 12) c.examples.push(ex);
      }
      if (i % 400 === 399) await sleep(0);
    }
    c.maxEdgePx = Math.round(c.maxEdgePx * 1000) / 1000;
    return c;
  };

  const gridYaws = (step) => {
    const yaws = [];
    const pitches = [];
    const nY = Math.round(128 / step) + 1;
    const nP = Math.round(64 / step) + 1;
    for (let i = 0; i < nY; i += 1) {
      for (let j = 0; j < nP; j += 1) {
        yaws.push(-64 + i * step);
        pitches.push(-32 + j * step);
      }
    }
    return { yaws, pitches };
  };

  // Places a key at a pop distance and writes it to the DOM (the same writer the game uses).
  const setPopDirect = (letter, distance) => {
    keyPopStates.set(letter, {
      start: distance, end: distance, startTime: performance.now(), duration: 0,
      reversingStart: distance, reversingFactor: 1, settled: false
    });
    renderKeyPops();
  };

  const keyCenterAngles = (letter, pop) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const x = m.cx + m.nx * pop;
    const y = m.cy + m.ny * pop;
    const z = m.cz + m.nz * pop - perspective();
    return { yaw: (Math.atan2(x, -z) * 180) / Math.PI, pitch: (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI };
  };

  const windowAround = (center, halfDeg, step) => {
    const yaws = [];
    const pitches = [];
    const n = Math.round(halfDeg / step);
    for (let i = -n; i <= n; i += 1) {
      for (let j = -n; j <= n; j += 1) {
        yaws.push(center.yaw + i * step);
        pitches.push(center.pitch + j * step);
      }
    }
    return { yaws, pitches };
  };

  const finish = async (cases) => {
    const summary = { points: 0, agree: 0, disagree: 0, withinBand: 0, deeper: 0, maxEdgePx: 0 };
    cases.forEach((c) => {
      summary.points += c.points;
      summary.agree += c.agree;
      summary.disagree += c.disagree;
      summary.withinBand += c.withinBand;
      summary.deeper += c.deeper;
      if (c.maxEdgePx > summary.maxEdgePx) summary.maxEdgePx = c.maxEdgePx;
    });
    return summary;
  };

  if (isSub) {
    // Viewport iframe: its own grid at 0.5 degree steps, sent back to the top page.
    await sleep(1500);
    setAimTyperAimLerp(false);
    const g = gridYaws(0.5);
    const c = await runCase(`grid-${innerWidth}`, 0.5, g.yaws, g.pitches);
    window.parent.postMessage({ shadowSub: true, width: innerWidth, case: c }, "*");
    return;
  }

  await sleep(1500);
  setAimTyperAimLerp(false);
  const top = { done: false, page: "shadow-test", w: innerWidth, h: innerHeight, cases: [] };
  const post = () => fetch("/__result", { method: "POST", body: JSON.stringify(top) });

  // 1. Grid at this width, 0.25 degrees: the game's current pops (target and following).
  {
    const g = gridYaws(0.25);
    top.cases.push(await runCase(`grid-${innerWidth}`, 0.25, g.yaws, g.pitches));
    await post();
  }

  // 2. Viewports: 1920, 700 in iframes at 0.5 degrees. (1280 is the top page's grid above.)
  const viewports = [1920, 700];
  for (const vp of viewports) {
    const sub = await new Promise((resolve) => {
      const frame = document.createElement("iframe");
      frame.src = "/?vp=" + vp;
      frame.style.cssText = `position:fixed;left:0;top:0;width:${vp}px;height:${innerHeight}px;border:0;z-index:99999;background:#000`;
      const onMessage = (ev) => {
        if (!ev.data || !ev.data.shadowSub || ev.data.width !== vp) return;
        window.removeEventListener("message", onMessage);
        frame.remove();
        resolve(ev.data.case);
      };
      window.addEventListener("message", onMessage);
      document.body.appendChild(frame);
    });
    top.cases.push(sub);
    await post();
  }

  // 3. Mid-pop: three keys, five pop fractions, a 6 degree window at 0.1 degree steps.
  const fullPop = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  for (const letter of ["g", "a", "q"]) {
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      setPopDirect(letter, f * fullPop);
      const center = keyCenterAngles(letter, f * fullPop);
      const w = windowAround(center, 3, 0.1);
      top.cases.push(await runCase(`mid-pop ${letter} ${f * 100}%`, 0.1, w.yaws, w.pitches));
      setPopDirect(letter, 0);
      await post();
    }
  }

  // 4. Overlap: a popped key beside a resting neighbour, at the extreme yaw.
  for (const [popped, resting] of [["p", "o"], ["q", "w"]]) {
    setPopDirect(popped, fullPop);
    setPopDirect(resting, 0);
    const a = keyCenterAngles(popped, fullPop);
    const b = keyCenterAngles(resting, 0);
    const mid = { yaw: (a.yaw + b.yaw) / 2, pitch: (a.pitch + b.pitch) / 2 };
    const w = windowAround(mid, 3, 0.1);
    top.cases.push(await runCase(`overlap ${popped} over ${resting}`, 0.1, w.yaws, w.pitches));
    setPopDirect(popped, 0);
    await post();
  }

  // Restore the game's own pops.
  keyPopStates.clear();
  updateKeyDimming();

  top.summary = await finish(top.cases);
  top.done = true;
  await post();
})();
