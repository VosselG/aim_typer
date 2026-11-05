// Plan 034 step 2 fix check: a popped key must keep its pop direction after the keyboard curve is
// recalculated. Changes CONFIG.horizontalWarp, calls applyConfig(), and compares the key's written
// offset (--pop-x/y/z) with its new normal times the pop distance. Injected after script.js by
// tools/measure/ffserver.py through run.ps1. Posts the result to /__result.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1500);

  // Use the key that stays the next target. updateKeyDimming() would return any other key to rest.
  const letter = currentWord()[typed.length] || "g";
  const key = letterKeyByLetter.get(letter);
  const distance = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const written = () => ({
    x: parseFloat(key.style.getPropertyValue("--pop-x")) || 0,
    y: parseFloat(key.style.getPropertyValue("--pop-y")) || 0,
    z: parseFloat(key.style.getPropertyValue("--pop-z")) || 0
  });
  const expected = () => {
    const n = keyGeometryByLetter.get(letter);
    return { x: n.normalX * distance, y: n.normalY * distance, z: n.normalZ * distance };
  };

  // Pop the key fully and let it settle.
  setKeyPopTarget(letter, distance, performance.now());
  renderKeyPops();
  await sleep(400);
  const beforeWarp = written();
  const beforeExpected = expected();

  // Change the curve and recalculate.
  const savedWarp = CONFIG.horizontalWarp;
  CONFIG.horizontalWarp = savedWarp + 15;
  applyConfig();
  await sleep(100);
  const afterWarp = written();
  const afterExpected = expected();

  const diff = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  const out = {
    done: true,
    page: "warp-pop-check",
    w: innerWidth,
    h: innerHeight,
    letter,
    distance,
    horizontalWarpFrom: savedWarp,
    horizontalWarpTo: CONFIG.horizontalWarp,
    before: { written: beforeWarp, expected: beforeExpected, diffPx: Math.round(diff(beforeWarp, beforeExpected) * 1e6) / 1e6 },
    after: { written: afterWarp, expected: afterExpected, diffPx: Math.round(diff(afterWarp, afterExpected) * 1e6) / 1e6 },
    normalChanged: Math.round(diff(beforeExpected, afterExpected) * 1e6) / 1e6
  };

  // Restore the curve.
  CONFIG.horizontalWarp = savedWarp;
  applyConfig();
  setKeyPopTarget(letter, 0, performance.now());
  renderKeyPops();

  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
