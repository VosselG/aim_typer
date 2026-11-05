// Plan 034 step 9a: CONFIG sweep (tools/measure/sweep_check.js). Injected after script.js and after the fake clock
// (tools/replay/pre.js, run.ps1 -Pre), so time only moves when this harness advances it.
// For each visual CONFIG value: a fixed scene is drawn; the value is changed to a different valid value,
// applyConfig() is called (and the value's own trigger, when it needs one), the scene is drawn again, and the
// value is restored and drawn again. WebGL: the frame's pixels are compared with the baseline (changed pixels).
// CSS: a signature of the DOM (rectangles, computed colors and fonts, keyframes) is compared, because the CSS
// page has no canvas. Posts one result (done: true) to /__result.
(async () => {
  const clock = window.__fakeClock;
  const isWebgl = renderer.kind === "webgl";
  const out = { done: true, page: "sweep-check", kind: renderer.kind, w: innerWidth, h: innerHeight };
  const log = [];
  const note = (text) => log.push(text);

  const clearAll = () => {
    finishAllWordBankTransfersImmediately();
    clearCommittedWordArcs();
    if (activeArcGroup) releaseActiveArcGroup();
    straightLineArcGroups.forEach((g) => { if (g.inUse) releaseArcGroup(g); });
    KEY_LETTERS.forEach((letter) => renderer.setKeyOutline(letter, "none"));
    KEY_LETTERS.forEach((letter) => renderer.setKeyState(letter, "inactive"));
    KEY_LETTERS.forEach((letter) => renderer.setKeyFlash(letter, false));
    KEY_LETTERS.forEach((letter) => renderer.setKeyPop(letter, 0));
    renderer.resetScoreBeat(true);
    pendingWordPoints = 0;
    // The rows of the scene before this one.
    pairs.forEach((p) => renderer.removeRowPair(p.handle));
    pairs = [];
  };
  const setCam = (yaw, pitch) => {
    cameraYaw = yaw;
    cameraPitch = pitch;
    targetCameraYaw = yaw;
    targetCameraPitch = pitch;
    applyView();
  };
  const makeLine = (yaw0, pitch0, yaw1, pitch1, committed) => {
    const g = acquireFreeArcGroup(false);
    g.startYaw = yaw0; g.startPitch = pitch0; g.endYaw = yaw1; g.endPitch = pitch1;
    g.committed = Boolean(committed); g.broken = false; g.inUse = true;
    return g;
  };
  const makePairs = () => {
    const rows = [];
    for (let k = 0; k < 2; k += 1) rows.push(createBankRowsForBatch());
    setBankRowPart(rows[1], "base", "8.0"); setBankRowPart(rows[1], "mult", "1.5");
    setBankRowPart(rows[1], "worth", "12.0"); setBankRowPart(rows[1], "stack", "126.0");
    setBankRowPart(rows[0], "base", "12.0"); setBankRowPart(rows[0], "mult", "2");
    setBankRowPart(rows[0], "worth", "24.0"); setBankRowPart(rows[0], "stack", "150.0");
    return rows;
  };

  // The scene: a word, keys in every state, two landed lines, one line being eaten (with its head), a broken
  // line 40 ms into its fade, outlines, a popped key, the score number and two bank row pairs.
  let pairs = [];
  let sceneBroken = null;
  async function buildScene(shape) {
    clearAll();
    setAimTyperEnvironment(shape);
    CONFIG.environmentEnabled = true;
    renderer.rebuildEnvironment();
    setCam(-20, 10);
    bankedScore = 123.456;
    updateScoreDisplay();
    renderer.setKeyState("c", "target");
    renderer.setKeyState("d", "following");
    renderer.setKeyState("k", "hover");
    renderer.setKeyFlash("e", true);
    renderer.setKeyOutline("a", "normal");
    renderer.setKeyOutline("g", "flash");
    renderer.setKeyPop("h", CONFIG.keyPopDepth);
    typed = "ab";
    renderWord();
    placeCommittedArc(makeLine(-40, -10, 20, 15, true));
    placeCommittedArc(makeLine(10, 20, 55, -25, true));
    const eating = makeLine(-30, 5, 35, -8, true);
    placeCommittedArc(eating);
    renderArcGroupRange(eating, 0.4, 1, false, true);
    const broken = makeLine(-15, 28, 10, 34, false);
    sceneBroken = broken;
    // Drawn as a growing line first, so its segments reach their full alpha before the break (as in the game).
    renderArcGroup(broken, false);
    renderer.draw();
    await clock.advance(200);
    renderArcGroup(broken, true);
    hideArcGroupVisual(broken, false, true);
    await clock.advance(40);
    pairs = makePairs();
    if (isWebgl) renderer.draw();
  }

  // The frame, as the value a sweep compares.
  const snapshot = () => {
    renderer.draw();
    const canvas = renderer.canvas, gl = renderer.gl;
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return buf;
  };
  const countDiff = (a, b) => {
    let changed = 0, max = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      if (d > 0) { changed += 1; if (d > max) max = d; }
    }
    return { changed, max };
  };
  const cssSignature = () => {
    const parts = [];
    KEY_LETTERS.forEach((letter) => {
      const key = keyByLetter.get(letter);
      const r = key.getBoundingClientRect();
      parts.push([letter, r.left, r.top, r.width, r.height]);
      const before = getComputedStyle(key, "::before"), after = getComputedStyle(key, "::after");
      parts.push(before.backgroundColor, before.opacity, after.color, after.fontFamily, after.fontSize);
      const o = outlineKeyByLetter.get(letter);
      const ro = o.getBoundingClientRect();
      const ob = getComputedStyle(o, "::before");
      parts.push([ro.left, ro.top, ro.width, ro.height, o.classList.contains("has-outline")], [ob.borderTopColor, ob.opacity, ob.display]);
    });
    const sv = document.getElementById("scoreValue");
    const sc = document.getElementById("score");
    parts.push(sv.getBoundingClientRect().toJSON(), getComputedStyle(sc).color, getComputedStyle(sc).fontSize, getComputedStyle(sc).fontFamily, getComputedStyle(sc).filter, getComputedStyle(sc).display);
    const rows = document.getElementById("bankRows");
    parts.push(getComputedStyle(rows).opacity, getComputedStyle(rows).fontSize, getComputedStyle(rows).rowGap);
    parts.push(getComputedStyle(sv).transformOrigin, getComputedStyle(sv).fontSize, getComputedStyle(sv).fontFamily);
    [...rows.querySelectorAll(".bank-row-pair span")].forEach((span) => parts.push(getComputedStyle(span).fontSize, span.getBoundingClientRect().toJSON()));
    [...rows.querySelectorAll(".bank-row-pair")].forEach((p) => parts.push(p.getBoundingClientRect().toJSON()));
    const oc = document.getElementById("scoreOriginVisualizer");
    parts.push(oc.classList.contains("is-visible"));
    straightLineArcGroups.forEach((g) => {
      if (!g.inUse) return;
      const v = lineViews.get(g);
      if (!v) return;
      for (let i = 0; i < v.activeSegmentCount; i += 1) {
        const r = v.segments[i].getBoundingClientRect();
        parts.push([r.left, r.top, r.width, r.height, getComputedStyle(v.segments[i]).backgroundColor]);
      }
    });
    const edges = [...document.querySelectorAll(".environment-box-edge")];
    parts.push(edges.length, edges.map((e) => Math.round(e.getBoundingClientRect().left)).join(","));
    parts.push(edges.map((e) => getComputedStyle(e).backgroundColor).join(","));
    const faces = [...document.querySelectorAll(".environment-box-face, .environment-face, .environment-wall")];
    parts.push(faces.length, faces.map((f) => getComputedStyle(f).backgroundImage.length + ":" + getComputedStyle(f).opacity).join(","));
    const rings = [...document.querySelectorAll(".environment-sphere-ring")];
    parts.push(rings.length, rings.map((r) => getComputedStyle(r).borderColor + ":" + Math.round(r.getBoundingClientRect().top)).join(","));
    const envWorld = document.getElementById("environmentWorld");
    parts.push(envWorld ? envWorld.children.length : -1);
    const anim = sv.getAnimations ? sv.getAnimations() : [];
    parts.push(anim.map((a) => JSON.stringify(a.effect.getKeyframes())));
    // The row parts' pulse animations (the ones still running are the ones that are read).
    [...rows.querySelectorAll(".bank-eq-mult, .bank-eq-worth, .bank-row-stack")].forEach((el) => {
      parts.push(el.getAnimations().map((a) => JSON.stringify(a.effect.getKeyframes())));
    });
    return JSON.stringify(parts);
  };
  // The scene's key states, set again after applyConfig (which re-derives key states from the game's word).
  const sceneKeys = () => {
    renderer.setKeyState("c", "target");
    renderer.setKeyState("d", "following");
    renderer.setKeyState("k", "hover");
    renderer.setKeyFlash("e", true);
    renderer.setKeyOutline("a", "normal");
    renderer.setKeyOutline("g", "flash");
    renderer.setKeyPop("h", CONFIG.keyPopDepth);
  };
  const grab = () => (isWebgl ? snapshot() : cssSignature());
  const same = (a, b) => (isWebgl ? countDiff(a, b).changed === 0 : a === b);
  const describe = (a, b) => (isWebgl ? countDiff(a, b) : { changed: a === b ? 0 : 1 });

  // One value: changed, drawn, restored, drawn. `after` re-applies the value's own trigger (e.g. a pop distance).
  let currentShape = "box";
  async function sweepOne(list, name, alt, after) {
    const old = CONFIG[name];
    // Every value starts from the same scene, so a value's side effects cannot leak into the next comparison.
    await buildScene(currentShape);
    applyConfig();
    sceneKeys();
    if (after) after();
    const base = grab();
    CONFIG[name] = alt;
    applyConfig();
    sceneKeys();
    if (after) after();
    const changed = grab();
    CONFIG[name] = old;
    applyConfig();
    sceneKeys();
    if (after) after();
    const restored = grab();
    const d = describe(base, changed);
    list.push({
      name, from: old, to: alt,
      changed: d.changed > 0,
      changedPixels: isWebgl ? d.changed : undefined,
      maxChannelDiff: isWebgl ? d.max : undefined,
      restoredMatchesBaseline: same(base, restored)
    });
  }

  // Values that are read when the value's own state starts (beat, pulse): each is run from a fresh start.
  async function sweepTrigger(list, name, alt, trigger, atMs) {
    const old = CONFIG[name];
    const run = async (value) => {
      CONFIG[name] = value;
      // The CSS reads these values through variables that applyConfig() sets, as the game does.
      applyConfig();
      trigger();
      await clock.advance(atMs);
      return grab();
    };
    const base = await run(old);
    const changed = await run(alt);
    CONFIG[name] = old;
    const restored = await run(old);
    renderer.resetScoreBeat(true);
    const d = describe(base, changed);
    list.push({
      name, from: old, to: alt, atMs,
      changed: d.changed > 0,
      changedPixels: isWebgl ? d.changed : undefined,
      maxChannelDiff: isWebgl ? d.max : undefined,
      restoredMatchesBaseline: same(base, restored)
    });
  }

  await clock.advance(1);
  const popHook = () => renderer.setKeyPop("h", CONFIG.keyPopDepth);
  const followHook = () => renderer.setKeyPop("h", CONFIG.keyPopDepth * CONFIG.followingPopRatio);

  // ---- Pass A: the box scene.
  currentShape = "box";
  const passA = [];
  const colors = [
    ["inactiveKeyColor", "#303030"], ["futureKeyColor", "#8040c0"], ["targetKeyColor", "#c0a000"],
    ["hoverKeyColor", "#00ff80"], ["hitKeyColor", "#ff0000"], ["inactiveKeyTextColor", "#aa3333"],
    ["futureKeyTextColor", "#33ff33"], ["targetKeyTextColor", "#ff00ff"], ["hoverKeyTextColor", "#ffff00"],
    ["hitKeyTextColor", "#00ffff"], ["straightLineColor", "#ff8800"], ["straightLineBrokenColor", "#00ffff"],
    ["scoreColor", "#ffcc00"]
  ];
  for (const [name, alt] of colors) await sweepOne(passA, name, alt);
  const numbers = [
    ["perspective", 800], ["horizontalWarp", 40], ["verticalWarp", 12], ["horizontalDepth", 90], ["verticalDepth", 20],
    ["curvePower", 2.4], ["straightLineThickness", 4], ["straightLineOpacity", 0.8], ["straightLineWorldDistance", 420],
    ["straightLineArcDegreesPerSegment", 6], ["straightLineArcMaxSegments", 16], ["straightLineArcSegmentOverlap", 2],
    ["aimLineBakePlaneDistance", 300], ["aimLineBakeResolution", 3], ["straightLineFadeDuration", 0.4],
    ["consumptionHeadOpacity", 0.4], ["consumptionHeadLength", 4], ["keyOutlineFlashOpacity", 0.6],
    ["scoreFontSize", 44], ["scoreOffsetX", 120], ["scoreOffsetY", -30], ["scoreOffsetZ", 40], ["scoreBrightness", 0.4],
    ["scoreRounding", 2], ["bankRowsFontSize", 24], ["bankRowsOpacity", 0.5], ["bankRowsGap", 12],
    ["bankRowsDecimals", 3], ["environmentOpacity", 0.25], ["environmentLineThickness", 4],
    ["environmentBoxWidth", 2000], ["environmentBoxHeight", 1200], ["environmentBoxDepth", 2000],
    ["environmentBoxGridSize", 120], ["environmentCenterX", 200], ["environmentCenterY", -150], ["environmentCenterZ", 100],
    ["keyPopDepth", 40], ["followingPopRatio", 0.8], ["keyPopDuration", 0.6], ["keyFlashMs", 300],
    ["keyOutlineFlashMs", 300], ["nextWordDelayMs", 600], ["wordBankConsumeRate", 60], ["bankDrainRate", 100],
    ["bankDrainMaxDuration", 6], ["chainMultiplierStep", 0.5], ["keyOutlinePoints", 3], ["followingLetterOpacity", 0.9],
    ["aimLineBakePlaneDistance", 300]
  ];
  for (const [name, alt] of numbers) {
    if (name === "keyPopDepth") await sweepOne(passA, name, alt, popHook);
    else if (name === "followingPopRatio") await sweepOne(passA, name, alt, followHook);
    else await sweepOne(passA, name, alt);
  }
  const switches = [
    ["environmentEnabled", false], ["scoreEnabled", false], ["scoreBankBeatOriginVisualizerEnabled", true],
    ["fontFamily", "Courier New"], ["scoreFontFamily", "Courier New"], ["aimLineBakingEnabled", false],
    ["straightLineEnabled", false], ["wordBankingEnabled", false], ["perfectWordStackingEnabled", false],
    ["chainMultiplierEnabled", false], ["straightLineFlickRequired", false], ["flickDebugEnabled", true],
    ["soundEnabled", false], ["aimLerpEnabled", false]
  ];
  for (const [name, alt] of switches) await sweepOne(passA, name, alt);
  // The shape: changing it swaps the box for the sphere.
  await sweepOne(passA, "environmentShape", "sphere");
  out.passA = passA;
  note(`pass A: ${passA.length} values`);

  // ---- Pass B: the sphere scene.
  currentShape = "sphere";
  const passB = [];
  for (const [name, alt] of [
    ["environmentSphereRadius", 1000], ["environmentSphereLongitudes", 6], ["environmentSphereLatitudes", 3],
    ["environmentMajorOpacity", 0.8], ["environmentLineThickness", 4], ["environmentOpacity", 0.25],
    ["environmentCenterX", 200], ["environmentCenterY", -150], ["environmentCenterZ", 100]
  ]) await sweepOne(passB, name, alt);
  out.passB = passB;

  // ---- Hand checks (WebGL): the values a static frame cannot show, read directly.
  const hand = {};
  if (isWebgl) {
    const M = new Float32Array(16);
    webglViewProjection(-20, 10, innerWidth, innerHeight, P0(), M);
    function P0() { return Number(CONFIG.perspective) || 600; }
    const quadCentre = (run, q) => {
      let sx = 0, sy = 0;
      [0, 1, 2, 5].forEach((v) => {
        const i = q * 18 + v * 3;
        const p = webglScreenPoint(M, run.positions[i], run.positions[i + 1], run.positions[i + 2], innerWidth, innerHeight);
        sx += p[0]; sy += p[1];
      });
      return [sx / 4, sy / 4];
    };
    // The brightest pixel (by the sum of the channels) in the 3x3 block around a point.
    const brightAt = (x, y) => {
      const s = snapshotFrame();
      let best = [0, 0, 0], bestSum = -1;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const xd = Math.round(x + dx), yd = Math.round(y + dy);
        if (xd < 0 || yd < 0 || xd >= s.w || yd >= s.h) continue;
        const i = ((s.h - 1 - yd) * s.w + xd) * 4;
        const sum = s.buf[i] + s.buf[i + 1] + s.buf[i + 2];
        if (sum > bestSum) { bestSum = sum; best = [s.buf[i], s.buf[i + 1], s.buf[i + 2]]; }
      }
      return best;
    };
    function snapshotFrame() {
      renderer.draw();
      const canvas = renderer.canvas, gl = renderer.gl;
      const buf = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return { w: canvas.width, h: canvas.height, buf };
    }

    // (a) The broken line's color: its pixels, before and after straightLineBrokenColor changes.
    await buildScene("box");
    const brokenRun = renderer.debugLineRibbon(sceneBroken);
    const bc = quadCentre(brokenRun, 0);
    const brokenBefore = brightAt(bc[0], bc[1]);
    CONFIG.straightLineBrokenColor = "#00ffff";
    applyConfig(); sceneKeys();
    const brokenAfter = brightAt(bc[0], bc[1]);
    CONFIG.straightLineBrokenColor = "#555555";
    applyConfig(); sceneKeys();
    hand.brokenColour = { before: brokenBefore, after: brokenAfter, at: bc.map((v) => Math.round(v)) };

    // (b) The fade duration: a line broken after the change fades over the new duration (alpha ratio at 75 ms).
    hand.fadeDuration = {};
    for (const D of [0.15, 0.4]) {
      await buildScene("box");
      CONFIG.straightLineFadeDuration = D;
      const g = makeLine(-12, 30, 8, 34, false);
      renderArcGroup(g, false);
      renderer.draw();
      await clock.advance(200);
      renderArcGroup(g, true);
      hideArcGroupVisual(g, false, true);
      const c = quadCentre(renderer.debugLineRibbon(g), 0);
      const v0 = brightAt(c[0], c[1])[0];
      await clock.advance(75);
      const v75 = brightAt(c[0], c[1])[0];
      hand.fadeDuration[`D${D}`] = { v0, v75, ratio: v0 > 0 ? Math.round((v75 / v0) * 1000) / 1000 : null, linearExpected: Math.round((1 - 75 / (D * 1000)) * 1000) / 1000 };
      CONFIG.straightLineFadeDuration = 0.15;
    }

    // (c) The beat's out leg: the number's scale 100 ms after the beat starts, for two out durations.
    hand.beatOut = {};
    for (const out of [0.05, 0.1]) {
      await buildScene("box");
      CONFIG.scoreBankBeatOutDuration = out;
      renderer.playScoreBeat();
      await clock.advance(100);
      renderer.draw();
      hand.beatOut[`out${out}`] = { scaleAt100ms: Math.round(renderer.debugScoreRuns().beat.scale * 1000) / 1000 };
      CONFIG.scoreBankBeatOutDuration = 0.05;
      renderer.resetScoreBeat(true);
    }

    // (d) The row pulse's out leg: the worth's scale 150 ms after the pulse starts, for two out durations.
    hand.pulseOut = {};
    for (const out of [0.3, 0.1]) {
      await buildScene("box");
      CONFIG.bankRowPulseOutDuration = out;
      renderer.pulseRowPart(pairs[1].handle, "worth");
      await clock.advance(150);
      renderer.draw();
      hand.pulseOut[`out${out}`] = { worthScaleAt150ms: Math.round(renderer.debugScoreRuns().runs[5][4] * 1000) / 1000 };
      CONFIG.bankRowPulseOutDuration = 0.3;
    }

    // (e) Bank-row decimals are applied by the game's formatter (formatBankRowNumber) before the renderer sees text.
    hand.decimals = {};
    for (const d of [1, 3]) {
      CONFIG.bankRowsDecimals = d;
      hand.decimals[`d${d}`] = formatBankRowNumber(1.2345);
    }
    CONFIG.bankRowsDecimals = 1;
    out.hand = hand;
  }

  // ---- Pass C: values read when the beat or a pulse starts (a fresh start each time, sampled at a fixed time).
  currentShape = "box";
  await buildScene("box");
  const passC = [];
  const beat = () => renderer.playScoreBeat();
  for (const [name, alt] of [
    ["scoreBankFlashBrightness", 0.6], ["scoreBankBeatDepth", 25], ["scoreBankBeatScale", 1.6],
    ["scoreBankBeatOriginX", 30], ["scoreBankBeatOriginY", -20]
  ]) await sweepTrigger(passC, name, alt, beat, 50);
  await sweepTrigger(passC, "scoreBankBeatInDuration", 0.02, beat, 50);
  await sweepTrigger(passC, "scoreBankBeatOutDuration", 0.1, beat, 50);
  const pulse = () => renderer.pulseRowPart(pairs[0].handle ?? pairs[0], "worth");
  for (const [name, alt] of [["bankRowPulseScale", 1.8], ["bankRowPulseInDuration", 0.03], ["bankRowPulseOutDuration", 0.1]]) {
    await sweepTrigger(passC, name, alt, pulse, 40);
  }
  out.passC = passC;

  // Restore everything touched.
  await buildScene("box");
  CONFIG.environmentEnabled = true;
  setAimTyperEnvironment("box");
  applyConfig();
  out.note = log;
  out.console = window.__consoleLog || [];
  out.pageErrors = (window.__fakeClock && window.__fakeClock.errors) || [];
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
