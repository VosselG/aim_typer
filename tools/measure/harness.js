(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(2500);

  const isProto = Boolean(window.proto);
  let setCamera, setLines, keyAt, beginEat;

  if (isProto) {
    setCamera = (yaw, pitch) => window.proto.setCamera(yaw, pitch);
    setLines = (count) => window.proto.setLines(count);
    keyAt = (letter) => window.proto.keyGeometry(letter);
  } else {
    setAimTyperAimLerp(false);
    const letters = [...keyGeometryByLetter.keys()];
    const dir = (l) => {
      const m = keyGeometryByLetter.get(l).hitModel;
      const dx = m.cx, dy = m.cy, dz = m.cz - CONFIG.perspective;
      const len = Math.hypot(dx, dy, dz);
      return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
    };
    let seed = 12345;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    setCamera = (yaw, pitch) => {
      cameraYaw = targetCameraYaw = yaw;
      cameraPitch = targetCameraPitch = pitch;
      applyView();
    };
    setLines = (count) => {
      finishAllWordBankTransfersImmediately();
      pendingWordPoints = 0;
      clearCommittedWordArcs();
      for (let i = 0; i < count; i++) {
        const a = letters[Math.floor(rnd() * letters.length)];
        let b = a;
        while (b === a) b = letters[Math.floor(rnd() * letters.length)];
        const A = dir(a), B = dir(b);
        lineStartYaw = A.yaw; lineStartPitch = A.pitch; lineEndYaw = B.yaw; lineEndPitch = B.pitch;
        renderStraightLineArc(false);
        lineState = LINE_STATE.LANDED;
        landedLinePoints = 10;
        commitLandedStrokeToCurrentWord();
      }
      lineState = LINE_STATE.IDLE;
    };
    // Eating: the committed lines become one completed-word batch, consumed at CONFIG.wordBankConsumeRate.
    beginEat = () => beginCompletedWordBankTransfer();
    keyAt = (letter) => {
      const m = keyGeometryByLetter.get(letter).hitModel;
      return { cx: m.cx, cy: m.cy, cz: m.cz };
    };
  }

  let n = 0, moving = true, lastMove = 0, minMs = 16.2;
  const sweep = (ts) => {
    if (!moving) return;
    if (ts - lastMove >= minMs) {
      lastMove = ts;
      n += 1;
      // The same camera path per unit of time at either update rate.
      const ph = n * (minMs > 0 ? 0.08 : 0.02);
      setCamera(Math.sin(ph) * 40, Math.sin(ph * 0.7) * 20);
    }
    requestAnimationFrame(sweep);
  };
  requestAnimationFrame(sweep);

  const fps = (ms) => new Promise((res) => {
    let c = 0, t0 = 0, worst = 0, last = 0;
    const f = (t) => {
      if (!t0) t0 = t;
      if (last) worst = Math.max(worst, t - last);
      last = t; c++;
      if (t - t0 < ms) requestAnimationFrame(f);
      else res({ fps: Math.round(c * 1000 / (t - t0)), worstMs: Math.round(worst) });
    };
    requestAnimationFrame(f);
  });

  const out = {
    page: isProto ? "webgl-prototype" : "real-game",
    ua: navigator.userAgent,
    w: innerWidth,
    h: innerHeight,
    keys: Object.fromEntries(["q", "p", "a", "l", "z", "m"].map((l) => [l, keyAt(l)])),
    stages: []
  };

  // prep() sets up the scene before the measured window. The eating prep is
  // game-only; the game's eating state is recorded at the end of each stage.
  const stage = async (label, lines, updateMs, prep) => {
    minMs = updateMs;
    await prep();
    await wait(500);
    const start = Date.now();
    const f = await fps(6000);
    const rec = { label, lines, hidden: document.hidden, start, end: Date.now(), ...f };
    if (!isProto) {
      rec.eating = wordBankTransfers.length;
      rec.committedArcs = committedWordArcs.length;
    }
    out.stages.push(rec);
    await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
  };

  const plain = (lines) => async () => setLines(lines);

  // 100 lines are being eaten at the game's normal rate for the whole window.
  const eat100 = async () => {
    setLines(100);
    beginEat();
  };

  // A large stack is eaten at a raised rate before the measured window, so the
  // window starts with no lines left. The rate is restored at once.
  const eatLargeThenClear = async () => {
    setLines(200);
    const saved = CONFIG.wordBankConsumeRate;
    CONFIG.wordBankConsumeRate = 5000;
    beginEat();
    CONFIG.wordBankConsumeRate = saved;
    const t0 = Date.now();
    while ((wordBankTransfers.length > 0 || scoreDrains.length > 0) && Date.now() - t0 < 60000) {
      await wait(100);
    }
  };

  await wait(30000); // A fresh profile's background startup work skews the first 30 s.
  await stage("none-60", 0, 16.2, plain(0));
  await stage("100-60", 100, 16.2, plain(100));
  await stage("none-full", 0, 0, plain(0));
  await stage("100-full", 100, 0, plain(100));
  await stage("200-full", 200, 0, plain(200));
  if (!isProto) {
    await stage("eat-60", 100, 16.2, eat100);
    await stage("eat-full", 100, 0, eat100);
    await stage("after-eat-full", 0, 0, eatLargeThenClear);
  }
  moving = false;

  out.done = true;
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
