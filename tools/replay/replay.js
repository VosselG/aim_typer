// Golden-replay bot. Injected after script.js by tools/measure/ffserver.py,
// with tools/replay/pre.js injected before script.js. It plays on the fake clock,
// logs game calls, and posts the result to /__result.
// Query options for test runs: ?clicks=300&seed=4242
(async () => {
  const clock = window.__fakeClock;
  const yieldReal = () => new Promise((r) => window.__realSetTimeout(r, 0));
  const FRAME = clock.frameMs;
  const params = new URLSearchParams(location.search);
  const totalClicks = Math.max(1, Number(params.get("clicks")) || 300);
  let rngState = Number(params.get("seed")) || 4242;
  const rng = () => (rngState = (rngState * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const r6 = (v) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(6)) : v);
  const botErrors = [];

  CONFIG.soundEnabled = false;
  // Golden configurations: ?cfg={"aimLerpEnabled":false}. Without it the game's defaults apply.
  const cfgText = params.get("cfg");
  if (cfgText) Object.assign(CONFIG, JSON.parse(cfgText));

  // Fake pointer lock. The lock is lost by making this getter return null.
  let lockOn = true;
  Object.defineProperty(document, "pointerLockElement", {
    configurable: true,
    get: () => (lockOn ? scene : null)
  });

  // ---- Logging: wrap game functions from outside (top-level functions are window properties).
  const log = [];
  const scoreLog = [];
  let nextScoreAt = 0;
  let lastPressed = null;

  const snap = () => ({
    lineState: lineState,
    bankedScore: r6(bankedScore),
    pendingWordPoints: r6(pendingWordPoints),
    chainWordCount: chainWordCount
  });
  const argText = (v) => {
    if (v && typeof v === "object" && v.dataset) return v.dataset.key ?? null;
    if (typeof v === "number") return r6(v);
    return v === undefined ? null : v;
  };
  const wrap = (name, after) => {
    const original = window[name];
    window[name] = function (...args) {
      const entry = { t: r6(clock.now()), fn: name, args: args.map(argText), ...snap() };
      log.push(entry);
      const result = original.apply(this, args);
      if (after) after(entry, result);
      return result;
    };
  };
  wrap("pressLetter", (entry, result) => {
    entry.correct = Boolean(result && result.correct);
    if (entry.correct) lastPressed = entry.args[0];
  });
  [
    "landStraightLine",
    "breakStraightLine",
    "commitLandedStrokeToCurrentWord",
    "beginCompletedWordBankTransfer",
    "flashKey",
    "holdKeyOutline",
    "flashAndReleaseKeyOutline"
  ].forEach((name) => wrap(name));

  const maybeLogScore = () => {
    while (clock.now() >= nextScoreAt) {
      scoreLog.push({ t: r6(nextScoreAt), text: formatScore(scoreDisplayOverride ?? bankedScore).replace(/,/g, "") });
      nextScoreAt += 100;
    }
  };

  // ---- Time and input.
  let frameCount = 0;
  const frames = async (n) => {
    for (let i = 0; i < n; i += 1) {
      await clock.advance(FRAME);
      maybeLogScore();
      frameCount += 1;
      if (frameCount % 500 === 0) await yieldReal();
    }
  };

  const stamped = (ev) => {
    Object.defineProperty(ev, "timeStamp", { value: clock.now() });
    return ev;
  };
  const sendMove = (dx, dy) => {
    document.dispatchEvent(stamped(new MouseEvent("mousemove", { movementX: dx, movementY: dy, bubbles: true })));
  };
  const sendClick = () => {
    document.dispatchEvent(stamped(new MouseEvent("mousedown", { button: 0, bubbles: true, cancelable: true })));
  };

  // ---- Aim. Angles use the same yaw/pitch convention as the crosshair hit test.
  const persp = () => Number(CONFIG.perspective) || 600;
  const angles = (p) => {
    const dx = p.x, dy = p.y, dz = p.z - persp();
    const len = Math.hypot(dx, dy, dz);
    return { yaw: (Math.atan2(dx, -dz) * 180) / Math.PI, pitch: (Math.asin(dy / len) * 180) / Math.PI };
  };
  const keyPoint = (letter, ex = 0, ey = 0) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const a = ex * m.halfWidth;
    const b = ey * m.halfHeight;
    return { x: m.cx + m.ux * a + m.vx * b, y: m.cy + m.uy * a + m.vy * b, z: m.cz + m.uz * a + m.vz * b };
  };
  const goalFor = (letter, ex = 0, ey = 0) => angles(keyPoint(letter, ex, ey));
  // The mouse drives the target camera; the rendered camera follows it through the lerp.
  const errorTo = (g) => ({ yaw: g.yaw - targetCameraYaw, pitch: g.pitch - targetCameraPitch });
  const renderedErrorTo = (g) => ({ yaw: g.yaw - cameraYaw, pitch: g.pitch - cameraPitch });
  const moveToward = (g, maxDeg) => {
    const e = errorTo(g);
    const mag = Math.hypot(e.yaw, e.pitch);
    if (mag < 1e-9) return;
    const k = Math.min(1, maxDeg / mag);
    const sens = CONFIG.mouseSensitivity;
    const dx = Math.round((e.yaw * k) / sens);
    const dy = Math.round((e.pitch * k) / sens);
    if (dx === 0 && dy === 0) return;
    sendMove(dx, dy);
  };
  // Moves toward g (optionally at maxDeg per frame, with a pitch bulge) until
  // the crosshair is on `letter` and the camera has settled, or maxFrames pass.
  const approach = async (letter, g, { perFrameDeg = Infinity, maxFrames = 240, bulge = 0 } = {}) => {
    for (let f = 0; f < maxFrames; f += 1) {
      const sway = bulge * Math.sin(Math.PI * Math.min(1, f / 40));
      moveToward({ yaw: g.yaw, pitch: g.pitch + sway }, perFrameDeg);
      await frames(1);
      const e = renderedErrorTo(g);
      if (aimedLetter() === letter && Math.hypot(e.yaw, e.pitch) < 0.3) return true;
    }
    return aimedLetter() === letter;
  };

  // ---- Clicks.
  const clickLog = [];
  const required = () => currentWord()[typed.length] || null;
  const fire = async (behavior, letter, settle = true) => {
    clickLog.push({
      i: clickLog.length,
      t: r6(clock.now()),
      behavior,
      required: required(),
      target: letter,
      aimed: aimedLetter()
    });
    sendClick();
    if (settle) await frames(3 + Math.floor(rng() * 8));
  };
  const otherLetter = (letter) => pick([...keyGeometryByLetter.keys()].filter((l) => l !== letter));
  const jitter = () => (rng() * 2 - 1) * 0.2;
  const edgeSign = () => (rng() < 0.5 ? -1 : 1);

  // Smoothing off: the camera follows each mouse event at once, so a jump is never a flick.
  // A flick is a bell-shaped burst of 24 to 32 small mousemove events, one per fake frame
  // (about 100 to 135 fake ms), then a still period so the game's settle timers can resolve.
  const FLICK_SETTLE_FRAMES = 60;
  const flickTo = async (g) => {
    const e = { yaw: g.yaw - cameraYaw, pitch: g.pitch - cameraPitch };
    const sens = CONFIG.mouseSensitivity;
    const n = 24 + Math.floor(rng() * 9);
    const w = [];
    let sum = 0;
    for (let k = 0; k < n; k += 1) {
      w.push(Math.sin((Math.PI * (k + 0.5)) / n));
      sum += w[k];
    }
    // Cumulative rounding keeps the total exact: each event sends the whole pixels that have accrued.
    let cumX = 0;
    let cumY = 0;
    let sentX = 0;
    let sentY = 0;
    for (let k = 0; k < n; k += 1) {
      cumX += (e.yaw * w[k]) / sum / sens;
      cumY += (e.pitch * w[k]) / sum / sens;
      const dx = Math.round(cumX) - sentX;
      const dy = Math.round(cumY) - sentY;
      sentX += dx;
      sentY += dy;
      if (dx !== 0 || dy !== 0) sendMove(dx, dy);
      await frames(1);
    }
    await frames(FLICK_SETTLE_FRAMES);
  };

  const cleanFlick = async (r) => {
    const g = goalFor(r, jitter(), jitter());
    if (CONFIG.aimLerpEnabled) await approach(r, g);
    else await flickTo(g);
    await fire("clean-flick", r);
  };

  const behaviors = {
    "clean-flick": cleanFlick,
    "edge-flick": async (r) => {
      const g = goalFor(r, edgeSign() * 0.85, edgeSign() * 0.8);
      if (CONFIG.aimLerpEnabled) await approach(r, g);
      else await flickTo(g);
      await fire("edge-flick", r);
    },
    "slow-drag": async (r) => {
      await approach(r, goalFor(r), { perFrameDeg: 0.4, maxFrames: 400 });
      await fire("slow-drag", r);
    },
    "curved-path": async (r) => {
      await approach(r, goalFor(r), { perFrameDeg: 1.5, maxFrames: 200, bulge: 6 });
      await fire("curved-path", r);
    },
    "overshoot": async (r) => {
      const g = goalFor(r);
      const e = errorTo(g);
      const over = { yaw: g.yaw + Math.sign(e.yaw || 1) * 4, pitch: g.pitch + Math.sign(e.pitch || 1) * 2 };
      await approach(r, over, { maxFrames: 1 });
      await frames(15);
      await approach(r, g);
      await fire("overshoot", r);
    },
    "click-early": async (r) => {
      await approach(r, goalFor(r), { maxFrames: 1 });
      await fire("click-early", r, false);
    },
    "wrong-key": async (r) => {
      const w = otherLetter(r);
      await approach(w, goalFor(w));
      await fire("wrong-key", r);
      await approach(r, goalFor(r));
      await fire("wrong-key-then-correct", r);
    },
    "stay-double": async (r) => {
      if (lastPressed !== r) return cleanFlick(r);
      await fire("stay-double", r);
    },
    "leave-return-double": async (r) => {
      if (lastPressed !== r) return cleanFlick(r);
      const o = otherLetter(r);
      await approach(o, goalFor(o), { maxFrames: 30 });
      await frames(10);
      await approach(r, goalFor(r));
      await fire("leave-return-double", r);
    },
    "lock-loss-blur": async (r) => {
      await approach(r, goalFor(r), { perFrameDeg: 0.4, maxFrames: 15 });
      if (rng() < 0.5) {
        lockOn = false;
        document.dispatchEvent(new Event("pointerlockchange", { bubbles: true }));
        await frames(5);
        lockOn = true;
        document.dispatchEvent(new Event("pointerlockchange", { bubbles: true }));
      } else {
        window.dispatchEvent(new Event("blur"));
      }
      await approach(r, goalFor(r));
      await fire("lock-loss-blur", r);
    }
  };

  // ---- Main loop: each attempt picks a behavior from the seeded list.
  const names = Object.keys(behaviors);
  const counts = Object.fromEntries(names.map((n) => [n, 0]));
  let attempts = 0;
  let idleFrames = 0;
  while (clickLog.length < totalClicks && attempts < totalClicks * 4 && idleFrames < totalClicks * 600) {
    const r = required();
    if (!r) {
      // Between words the game shows no required letter. Wait a frame, not an attempt.
      idleFrames += 1;
      await frames(1);
      continue;
    }
    attempts += 1;
    const name = pick(names);
    counts[name] += 1;
    try {
      await behaviors[name](r);
    } catch (error) {
      botErrors.push(String((error && error.stack) || error));
    }
  }

  const result = {
    page: "replay",
    ua: navigator.userAgent,
    w: innerWidth,
    h: innerHeight,
    clicksRequested: totalClicks,
    clicks: clickLog.length,
    attempts,
    idleFrames,
    counts,
    correctPresses: log.filter((e) => e.fn === "pressLetter" && e.correct).length,
    banked: r6(bankedScore),
    chainWordCount,
    fakeMs: r6(clock.now()),
    errors: clock.errors.concat(botErrors),
    clickLog,
    log,
    scoreLog,
    done: true
  };
  await fetch("/__result", { method: "POST", body: JSON.stringify(result) });
})();
