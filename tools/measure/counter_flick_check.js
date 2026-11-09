// Plan 050 direct check: the counter-flick break. Run with tools/measure/run.ps1 and
// tools/replay/pre.js (fake clock). It sends real mousemove and mousedown events and reads the game's own
// state. Each scenario starts from a WAITING transition (crosshair on the last correct key) and ends with a
// correct click on the target, so the points it banks can be read back.
(async () => {
  const clock = window.__fakeClock;
  const yieldReal = () => new Promise((r) => window.__realSetTimeout(r, 0));
  const FRAME = clock.frameMs;
  const r6 = (v) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(6)) : v);

  CONFIG.soundEnabled = false;

  const consoleErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => {
    consoleErrors.push(args.map(String).join(" "));
    originalConsoleError.apply(console, args);
  };
  window.addEventListener("error", (event) => consoleErrors.push(String(event.message)));

  // Fake pointer lock, as in tools/replay/replay.js.
  let lockOn = true;
  Object.defineProperty(document, "pointerLockElement", {
    configurable: true,
    get: () => (lockOn ? scene : null)
  });

  // Observe the game's own functions. Each wrapper only records, then calls the original.
  let breaks = [];
  let commits = [];
  let landings = 0;
  let notes = [];
  const wrap = (name, before) => {
    const original = window[name];
    window[name] = function (...args) {
      if (before) before(args);
      return original.apply(this, args);
    };
  };
  wrap("breakStraightLine", (args) => {
    if (lineState === LINE_STATE.BROKEN) return;
    breaks.push(args[0] === undefined ? "broken" : String(args[0]));
  });
  wrap("landStraightLine", () => {
    landings += 1;
  });
  wrap("commitLandedStrokeToCurrentWord", () => {
    commits.push(r6(landedLinePoints));
  });

  // ---- Time and input (same rules as the replay).
  let frameCount = 0;
  const frames = async (n) => {
    for (let i = 0; i < n; i += 1) {
      await clock.advance(FRAME);
      frameCount += 1;
      if (frameCount % 500 === 0) await yieldReal();
    }
  };
  const stamped = (ev) => {
    Object.defineProperty(ev, "timeStamp", { value: clock.now() });
    return ev;
  };
  const sendMove = (dx, dy) => {
    if (dx === 0 && dy === 0) return;
    document.dispatchEvent(stamped(new MouseEvent("mousemove", { movementX: dx, movementY: dy, bubbles: true })));
  };
  const sendClick = () => {
    document.dispatchEvent(stamped(new MouseEvent("mousedown", { button: 0, bubbles: true, cancelable: true })));
  };

  // ---- Geometry: the key centre in yaw/pitch view degrees, the same convention as the crosshair hit test.
  const persp = () => Number(CONFIG.perspective) || 600;
  const goalFor = (letter) => {
    const m = keyGeometryByLetter.get(letter).hitModel;
    const dz = m.cz - persp();
    return {
      yaw: (Math.atan2(m.cx, -dz) * 180) / Math.PI,
      pitch: (Math.asin(m.cy / Math.hypot(m.cx, m.cy, dz)) * 180) / Math.PI
    };
  };

  // Sends a movement of (vyaw, vpitch) view degrees over n frames, bell-shaped, with cumulative rounding.
  const burst = async (vyaw, vpitch, n) => {
    const sens = CONFIG.mouseSensitivity;
    const w = [];
    let sum = 0;
    for (let k = 0; k < n; k += 1) {
      w.push(Math.sin((Math.PI * (k + 0.5)) / n));
      sum += w[k];
    }
    let cumX = 0;
    let cumY = 0;
    let sentX = 0;
    let sentY = 0;
    for (let k = 0; k < n; k += 1) {
      cumX += (vyaw * w[k]) / sum / sens;
      cumY += (vpitch * w[k]) / sum / sens;
      const dx = Math.round(cumX) - sentX;
      const dy = Math.round(cumY) - sentY;
      sentX += dx;
      sentY += dy;
      sendMove(dx, dy);
      await frames(1);
    }
  };

  // Raw movement that takes the mouse back along the stroke by `degrees` view degrees.
  const pullBack = async (degrees) => {
    await burst(-degrees * lineReferenceDirX, -degrees * lineReferenceDirY, 4);
  };

  // Moves the crosshair onto `letter` and waits until it is aimed there and the camera has settled.
  const aimAt = async (letter) => {
    for (let f = 0; f < 300; f += 1) {
      const g = goalFor(letter);
      const ey = g.yaw - targetCameraYaw;
      const ep = g.pitch - targetCameraPitch;
      if (Math.hypot(ey, ep) > 1e-9) await burst(ey, ep, 1);
      else await frames(1);
      const e = { yaw: g.yaw - cameraYaw, pitch: g.pitch - cameraPitch };
      if (aimedLetter() === letter && Math.hypot(e.yaw, e.pitch) < 0.3) return true;
    }
    return aimedLetter() === letter;
  };

  const pressCorrect = async (letter) => {
    await aimAt(letter);
    sendClick();
    await frames(12);
  };

  // ---- Scenario setup: reach WAITING, with the crosshair on the last correct key and a different next key.
  let lastLetter = null;
  const prepareTransition = async () => {
    for (let i = 0; i < 300; i += 1) {
      const r = currentWord()[typed.length] || null;
      if (!r) {
        await frames(2);
        continue;
      }
      if (lineState === LINE_STATE.WAITING && r !== lastLetter) return r;
      lastLetter = r;
      await pressCorrect(r);
    }
    throw new Error("could not reach a WAITING transition");
  };

  // ---- Stroke bodies. Each one moves the mouse toward the target key.
  const flickToTarget = async (target) => {
    const g = goalFor(target);
    await burst(g.yaw - targetCameraYaw, g.pitch - targetCameraPitch, 28);
  };
  const overshootThenPull = (over, pull) => async (target) => {
    const g = goalFor(target);
    const ey = g.yaw - targetCameraYaw;
    const ep = g.pitch - targetCameraPitch;
    const mag = Math.hypot(ey, ep);
    const ux = ey / mag;
    const uy = ep / mag;
    await burst(ey + over * ux, ep + over * uy, 28);
    notes.push(`after flick: ${lineState}`);
    if (pull > 0) await pullBack(pull);
  };
  const sidewaysThenReturn = async (target) => {
    const g = goalFor(target);
    await burst((g.yaw - targetCameraYaw) * 0.5, (g.pitch - targetCameraPitch) * 0.5, 14);
    notes.push(`state before sideways: ${lineState}`);
    // Perpendicular to the stroke direction, 3 view degrees out and back.
    const px = -lineReferenceDirY * 3;
    const py = lineReferenceDirX * 3;
    await burst(px, py, 6);
    await burst(-px, -py, 6);
    await burst(g.yaw - targetCameraYaw, g.pitch - targetCameraPitch, 14);
  };
  const landedThenPull = async (target) => {
    await flickToTarget(target);
    for (let f = 0; f < 300 && lineState !== LINE_STATE.LANDED && lineState !== LINE_STATE.BROKEN; f += 1) {
      await frames(1);
    }
    notes.push(`state before pull: ${lineState}`);
    if (lineState === LINE_STATE.LANDED) await pullBack(1.5);
  };

  const defaults = { aimLerpEnabled: true, straightLineCounterFlickDegrees: 1, straightLineFlickRequired: true };
  const out = {
    page: "counter-flick-check",
    ua: navigator.userAgent,
    w: innerWidth,
    h: innerHeight,
    scenarios: []
  };

  const runScenario = async (name, cfg, body) => {
    Object.assign(CONFIG, defaults, cfg);
    const rec = { name, cfg: { ...defaults, ...cfg } };
    breaks = [];
    commits = [];
    landings = 0;
    notes = [];
    try {
      const target = await prepareTransition();
      rec.target = target;
      rec.departure = lastLetter;
      breaks = [];
      commits = [];
      landings = 0;
      await body(target);
      await frames(90);
      rec.stateBeforeClick = lineState;
      rec.breaksBeforeClick = breaks.slice();
      rec.landingsBeforeClick = landings;
      const clickAt = breaks.length;
      commits = [];
      await pressCorrect(target);
      lastLetter = target;
      rec.breaksAtClick = breaks.slice(clickAt);
      rec.pointsBanked = commits.reduce((sum, value) => sum + value, 0);
      rec.commitsAtClick = commits.slice();
    } catch (error) {
      rec.error = String((error && error.stack) || error);
    }
    rec.notes = notes.slice();
    out.scenarios.push(rec);
  };

  // Let the loading screen finish before the first input.
  await frames(1500);

  await runScenario("1 clean flick, no pull-back", {}, flickToTarget);
  await runScenario("2 overshoot 0.5, pull-back 0.5", {}, overshootThenPull(0.5, 0.5));
  await runScenario("3 overshoot 1.5, pull-back 1.5", {}, overshootThenPull(1.5, 1.5));
  await runScenario("4 sideways 3 deg out and back", {}, sidewaysThenReturn);
  await runScenario("5 pull-back 1.5 while LANDED", {}, landedThenPull);
  await runScenario("6 counter-flick 0, pull-back 1.5", { straightLineCounterFlickDegrees: 0 }, overshootThenPull(1.5, 1.5));
  await runScenario("7 flick gate off, pull-back 1.5", { straightLineFlickRequired: false }, overshootThenPull(1.5, 1.5));
  await runScenario("8 aim lerp off, pull-back 1.5", { aimLerpEnabled: false }, overshootThenPull(1.5, 1.5));

  Object.assign(CONFIG, defaults);
  out.consoleErrors = consoleErrors;
  out.clockErrors = clock.errors.slice();
  out.done = true;
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
