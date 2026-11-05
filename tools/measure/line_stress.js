// Plan 034 step 6 stress test (tools/measure/line_stress.js). Injected after script.js through run.ps1 -Harness.
// Same stage format as harness.js (run.ps1 prints CPU and GPU per stage): 0, 100, 200 and 500 committed lines
// with the camera swept every frame, then the frame gaps while one more line is committed.
// The 700 px iframe loads this page too, makes a few lines, and reports its console.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const isSub = window.top !== window;

  // The game's own commit path, from the key layout (as harness.js does).
  const letters = [...keyGeometryByLetter.keys()];
  const dir = (l) => {
    const m = keyGeometryByLetter.get(l).hitModel;
    const dx = m.cx, dy = m.cy, dz = m.cz - CONFIG.perspective;
    const len = Math.hypot(dx, dy, dz);
    return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
  };
  let seed = 4321;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const commitOne = () => {
    const a = letters[Math.floor(rnd() * letters.length)];
    let b = a;
    while (b === a) b = letters[Math.floor(rnd() * letters.length)];
    const A = dir(a), B = dir(b);
    lineStartYaw = A.yaw; lineStartPitch = A.pitch; lineEndYaw = B.yaw; lineEndPitch = B.pitch;
    renderStraightLineArc(false);
    lineState = LINE_STATE.LANDED;
    landedLinePoints = 10;
    commitLandedStrokeToCurrentWord();
    lineState = LINE_STATE.IDLE;
  };
  const setLines = (count) => {
    finishAllWordBankTransfersImmediately();
    pendingWordPoints = 0;
    clearCommittedWordArcs();
    for (let i = 0; i < count; i += 1) commitOne();
  };

  if (isSub) {
    setAimTyperAimLerp(false);
    setLines(3);
    await wait(1500);
    window.parent.postMessage({ lineSub: true, width: innerWidth, kind: renderer.kind, consoleLog: window.__consoleLog || [] }, "*");
    return;
  }

  setAimTyperAimLerp(false);
  let moving = true;
  let n = 0;
  const sweep = () => {
    if (!moving) return;
    n += 1;
    const ph = n * 0.02;
    cameraYaw = targetCameraYaw = Math.sin(ph) * 40;
    cameraPitch = targetCameraPitch = Math.sin(ph * 0.7) * 20;
    applyView();
    requestAnimationFrame(sweep);
  };
  requestAnimationFrame(sweep);

  const fps = (ms) => new Promise((res) => {
    let c = 0, t0 = 0, worst = 0, last = 0;
    const f = (t) => {
      if (!t0) t0 = t;
      if (last) worst = Math.max(worst, t - last);
      last = t;
      c++;
      if (t - t0 < ms) requestAnimationFrame(f);
      else res({ fps: Math.round(c * 1000 / (t - t0)), worstMs: Math.round(worst) });
    };
    requestAnimationFrame(f);
  });

  const out = { page: "real-game", ua: navigator.userAgent, w: innerWidth, h: innerHeight, stages: [] };
  const stage = async (label, lines, prep) => {
    prep();
    await wait(500);
    const start = Date.now();
    const f = await fps(6000);
    out.stages.push({ label, lines, hidden: document.hidden, start, end: Date.now(), ...f });
    await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
  };

  await wait(30000); // as harness.js: a fresh profile's startup work skews the first 30 s.
  await stage("none-full", 0, () => setLines(0));
  await stage("100-full", 100, () => setLines(100));
  await stage("200-full", 200, () => setLines(200));
  await stage("500-full", 500, () => setLines(500));

  // Frame gaps: 2.5 s with 500 lines and no commit (control), then 2.5 s with one commit at 1 s.
  const gapWindow = (commitAt) => new Promise((res) => {
    const gaps = [];
    const t0 = performance.now();
    let last = 0, committedAt = 0;
    const f = (t) => {
      if (last) gaps.push({ t, gap: t - last });
      last = t;
      if (commitAt && !committedAt && t - t0 > commitAt) { committedAt = t; const c0 = performance.now(); commitOne(); out.lastCommitMs = Math.round((performance.now() - c0) * 1000) / 1000; }
      if (t - t0 < 2500) requestAnimationFrame(f); else res({ gaps, committedAt });
    };
    requestAnimationFrame(f);
  });
  const control = await gapWindow(0);
  const withCommit = await gapWindow(1000);
  const gapOf = (r) => Math.max(0, ...r.gaps.map((g) => g.gap));
  out.gaps = {
    controlWorstMs: Math.round(gapOf(control) * 10) / 10,
    commitWorstMs: Math.round(gapOf(withCommit) * 10) / 10,
    commitWindowMedianMs: Math.round((() => { const s = withCommit.gaps.map((g) => g.gap).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; })() * 10) / 10,
    linesAfterCommit: straightLineArcGroups.filter((g) => g.inUse && g.committed).length
  };
  // The gap containing the commit.
  out.gaps.aroundCommitMs = Math.round(Math.max(0, ...withCommit.gaps.filter((g) => g.t >= withCommit.committedAt - 40 && g.t <= withCommit.committedAt + 120).map((g) => g.gap)) * 10) / 10;

  moving = false;

  // The 700 px iframe (same renderer, makes three lines, reports its console).
  const narrow = await new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.src = `/?renderer=${renderer.kind}&vp=700`;
    frame.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${innerHeight}px;border:0;z-index:99999;background:#000`;
    const onMessage = (ev) => {
      if (!ev.data || !ev.data.lineSub) return;
      window.removeEventListener("message", onMessage);
      frame.remove();
      resolve(ev.data);
    };
    window.addEventListener("message", onMessage);
    document.body.appendChild(frame);
  });
  out.narrow = { width: narrow.width, kind: narrow.kind, consoleLog: narrow.consoleLog };
  out.console = window.__consoleLog || [];
  out.done = true;
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
