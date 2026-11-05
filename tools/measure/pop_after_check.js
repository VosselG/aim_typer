// Plan 034 step 2, after the switch to JS pop: checks the pop writer against the model.
// Injected after script.js by tools/measure/ffserver.py. Posts the result to /__result.
//
// For each key: pop out, return interrupted at 30% of its duration by a pop out, then a return
// interrupted at 30% of that pop out. At each sample the writer (renderKeyPops) is run and the
// key's written offset is compared with keyPopDistanceAt at the same time. It also checks that the
// frame loop runs while a pop moves, that it stops once they settle, that the active proxy carries
// its base key's offset, and that no CSS transition remains on the key.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fullPop = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const durationMs = Math.max(0, Number(CONFIG.keyPopDuration) || 0) * 1000;

  const alongNormal = (key, letter) => {
    const geometry = keyGeometryByLetter.get(letter);
    return (parseFloat(key.style.getPropertyValue("--pop-z")) || 0) / (geometry.normalZ || 1);
  };

  const runKey = async (letter) => {
    const key = letterKeyByLetter.get(letter);
    const proxy = activeKeyByLetter.get(letter);
    const geometry = keyGeometryByLetter.get(letter);
    const phases = [];
    const frameLoopActive = [];

    // Writes the offset for `now` and compares the written value with the model.
    const sampleAt = (now) => {
      renderKeyPops();
      const written = alongNormal(key, letter);
      const model = keyPopDistanceAt(letter, now);
      return { now, written, model, err: Math.abs(written - model) };
    };

    const runPhase = async (name, begin, end, extra = {}) => {
      const rows = [];
      while (performance.now() < end) {
        rows.push(sampleAt(performance.now()));
        frameLoopActive.push({ phase: name, active: keyPopFrameId !== 0 });
        await sleep(4);
      }
      const maxErr = rows.length ? Math.max(...rows.map((r) => r.err)) : NaN;
      phases.push({ name, samples: rows.length, maxErr: Math.round(maxErr * 1e6) / 1e6, ...extra });
    };

    const start = performance.now();
    setKeyPopTarget(letter, fullPop, start);
    renderKeyPops();
    await runPhase("pop out", start, start + durationMs + 100);

    const back = performance.now();
    setKeyPopTarget(letter, 0, back);
    renderKeyPops();
    await sleep(0.3 * durationMs);
    const cut = performance.now();
    setKeyPopTarget(letter, fullPop, cut);
    renderKeyPops();
    phases.push({ name: "return interrupted at 30%, pop out", interruptedAtFraction: Math.round(((cut - back) / durationMs) * 1000) / 1000 });
    await runPhase("return interrupted at 30%, pop out", cut, cut + 0.3 * durationMs);

    const cut2 = performance.now();
    setKeyPopTarget(letter, 0, cut2);
    renderKeyPops();
    phases.push({ name: "pop out interrupted at 30%, return", interruptedAtFraction: Math.round(((cut2 - cut) / durationMs) * 1000) / 1000 });
    await runPhase("pop out interrupted at 30%, return", cut2, cut2 + durationMs + 100);

    // Settled: the frame loop must have stopped, and the offset must be exactly 0.
    await sleep(100);
    const settledLoop = keyPopFrameId !== 0;
    const settledWritten = alongNormal(key, letter);

    // Proxy carries its base key's offset: pop the letter out and compare both.
    setKeyPopTarget(letter, fullPop, performance.now());
    renderKeyPops();
    await sleep(120);
    const proxyDiff = proxy
      ? Math.abs((parseFloat(proxy.style.getPropertyValue("--pop-z")) || 0) - (parseFloat(key.style.getPropertyValue("--pop-z")) || 0))
      : null;
    setKeyPopTarget(letter, 0, performance.now());
    renderKeyPops();
    await sleep(400);

    return {
      key: letter,
      phases,
      loopActiveDuringPops: frameLoopActive.filter((f) => f.active).length,
      loopSamples: frameLoopActive.length,
      loopRunningAfterSettle: settledLoop,
      offsetAfterSettle: Math.round(settledWritten * 1e6) / 1e6,
      proxyMinusBaseOffset: proxyDiff,
      cssTransitionsLeft: key.getAnimations().length,
      normalZ: geometry.normalZ
    };
  };

  await sleep(1000);
  const results = [];
  try {
    results.push(await runKey("g"));
    results.push(await runKey("q"));
  } catch (error) {
    results.push({ error: String((error && error.message) || error) });
  }
  const worst = Math.max(...results.flatMap((k) => (k.phases ? k.phases.map((p) => (Number.isFinite(p.maxErr) ? p.maxErr : 0)) : [Infinity])));
  const out = { done: true, page: "pop-after-check", w: innerWidth, h: innerHeight, worstErr: worst, results };
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
