// Plan 034 step 2, section 7.1: compares the DOM-measured key geometry
// (warpKeys) with computeKeyLayout(innerWidth), field by field, for every letter.
// Injected after script.js by tools/measure/ffserver.py. Posts the result to /__result.
(async () => {
  await new Promise((r) => setTimeout(r, 1000));

  const fieldsTop = ["warpZ", "pitch", "yaw", "normalX", "normalY", "normalZ"];
  const fieldsHit = ["cx", "cy", "cz", "ux", "uy", "uz", "vx", "vy", "vz", "nx", "ny", "nz", "halfWidth", "halfHeight"];
  const flatten = (g) => {
    const out = {};
    fieldsTop.forEach((f) => { out[f] = g[f]; });
    fieldsHit.forEach((f) => { out["hit." + f] = g.hitModel[f]; });
    return out;
  };

  // DOM measurement, the current implementation.
  warpKeys();
  const dom = new Map();
  keyGeometryByLetter.forEach((g, letter) => dom.set(letter, flatten(g)));

  // Layout arithmetic, the new implementation.
  const layout = computeKeyLayout(innerWidth).keys;
  const maxByField = {};
  let worst = { diff: 0, letter: null, field: null, dom: null, layout: null };
  let count = 0;
  dom.forEach((domFields, letter) => {
    const calc = flatten(layout.get(letter));
    Object.keys(domFields).forEach((field) => {
      const diff = Math.abs(domFields[field] - calc[field]);
      count += 1;
      if (!(maxByField[field] >= diff)) maxByField[field] = diff;
      if (diff > worst.diff) worst = { diff, letter, field, dom: domFields[field], layout: calc[field] };
    });
  });

  const result = {
    done: true,
    page: "layout-check",
    w: innerWidth,
    h: innerHeight,
    letters: dom.size,
    comparisons: count,
    maxByField,
    worst,
    keyWidthPx: layout.get("q") ? layout.get("q").hitModel.halfWidth * 2 : null,
    domKeyWidthPx: keyGeometryByLetter.get("q") ? keyGeometryByLetter.get("q").hitModel.halfWidth * 2 : null
  };
  await fetch("/__result", { method: "POST", body: JSON.stringify(result) });
})();
