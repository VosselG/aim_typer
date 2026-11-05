// Plan 034 step 5, part B: the sphere's major ring (the equator) sampled only where no key covers it.
// The keys are opaque and drawn over the room, so the first partb_check run sampled key faces there.
// Injected after script.js through run.ps1 -Harness, with ?renderer=webgl. Posts { done: true } to /__result.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1500);
  const W = innerWidth, H = innerHeight, DPR = window.devicePixelRatio || 1;
  const P = Number(CONFIG.perspective) || 600;
  const gl = renderer.gl, canvas = renderer.canvas;
  const m = new Float32Array(16);

  const project = (p) => webglScreenPoint(m, p[0], p[1], p[2], W, H);
  const clipW = (p) => m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  const pixelAt = (buf, x, y) => {
    const xd = Math.round(x * DPR), yd = Math.round(y * DPR);
    if (xd < 0 || yd < 0 || xd >= canvas.width || yd >= canvas.height) return null;
    return buf[((canvas.height - 1 - yd) * canvas.width + xd) * 4];
  };
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inQuad = (q, p) => {
    let pos = 0, neg = 0;
    for (let i = 0; i < 4; i += 1) {
      const c = cross(q[i], q[(i + 1) % 4], p);
      if (c > 0) pos += 1; else if (c < 0) neg += 1;
    }
    return pos === 0 || neg === 0;
  };

  // Key quads on screen, from the same hit geometry the renderer and the hit test use.
  const keyQuads = [];
  for (const letter of KEY_LETTERS) {
    const hm = keyGeometryByLetter.get(letter).hitModel;
    const c = [hm.cx + hm.nx * 0.5, hm.cy + hm.ny * 0.5, hm.cz + hm.nz * 0.5];
    const hu = [hm.ux * hm.halfWidth, hm.uy * hm.halfWidth, hm.uz * hm.halfWidth];
    const hv = [hm.vx * hm.halfHeight, hm.vy * hm.halfHeight, hm.vz * hm.halfHeight];
    const corner = (sx, sy) => [0, 1, 2].map((k) => c[k] + sx * hu[k] + sy * hv[k]);
    keyQuads.push([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)].map(project));
  }

  const out = { done: true, page: "partb-major", kind: renderer.kind, w: W, h: H };
  const alphaMajor = clamp(CONFIG.environmentMajorOpacity, 0, 1);
  const thickness = webglRoomOptions().thickness;
  const R = positiveNumber(CONFIG.environmentSphereRadius, 1400, 100);
  const rEq = R - thickness / 2;

  for (const [yaw, pitch] of [[0, 0], [-30, 15], [0, 35], [0, -35], [60, 0], [-60, 0], [0, 60], [0, -60]]) {
    cameraYaw = yaw; cameraPitch = pitch; targetCameraYaw = yaw; targetCameraPitch = pitch;
    applyView();
    webglViewProjection(yaw, pitch, W, H, P, m);
    setAimTyperEnvironment("sphere");
    renderer.draw();
    const gl2 = gl;
    const buf = new Uint8Array(canvas.width * canvas.height * 4);
    gl2.readPixels(0, 0, canvas.width, canvas.height, gl2.RGBA, gl2.UNSIGNED_BYTE, buf);

    const rows = [];
    let behind = 0, offscreen = 0, underKey = 0, nearCentre = 0;
    for (let k = 0; k < 1440; k += 1) {
      const a = (k / 1440) * 2 * Math.PI;
      const ax = [Math.cos(a), 0, Math.sin(a)];
      const p = [rEq * ax[0] + (CONFIG.environmentCenterX || 0), (CONFIG.environmentCenterY || 0), rEq * ax[2] + (CONFIG.environmentCenterZ || 0)];
      if (clipW(p) < 100) { behind += 1; continue; }
      const sp = project(p);
      if (sp[0] < 4 || sp[0] > W - 4 || sp[1] < 4 || sp[1] > H - 4) { offscreen += 1; continue; }
      if (Math.hypot(sp[0] - W / 2, sp[1] - H / 2) < 12) { nearCentre += 1; continue; }
      if (keyQuads.some((q) => inQuad(q, sp))) { underKey += 1; continue; }
      const q = project([p[0] + ax[0], p[1] + ax[1], p[2] + ax[2]]);
      const pxPerUnit = Math.hypot(q[0] - sp[0], q[1] - sp[1]);
      let best = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const v = pixelAt(buf, sp[0] + dx, sp[1] + dy);
          if (v !== null && v > best) best = v;
        }
      }
      rows.push({ value: best, expected: 255 * alphaMajor * Math.min(1, thickness * pxPerUnit) });
    }
    const values = rows.map((r) => r.value).sort((x, y) => x - y);
    const expected = rows.map((r) => r.expected).sort((x, y) => x - y);
    const median = (arr) => (arr.length ? arr[Math.floor(arr.length / 2)] : null);
    out[`major_${yaw}_${pitch}`] = {
      visibleNotUnderKey: rows.length,
      skipped: { behindEye: behind, offscreen, underKey, nearCentre },
      medianValue: median(values),
      medianExpected: Math.round((median(expected) ?? 0) * 1000) / 1000,
      withinFourLevels: rows.filter((r) => Math.abs(r.value - r.expected) <= 4).length,
      maxValue: values.length ? values[values.length - 1] : null
    };
  }
  // Vertex alpha check (no GPU): the sphere's room buffer holds major rings at environmentMajorOpacity
  // and minor rings at environmentOpacity. Each vertex is 7 floats (x, y, z, r, g, b, a).
  setAimTyperEnvironment("sphere");
  const roomData = webglBuildRoom();
  const alphas = {};
  for (let i = 6; i < roomData.length; i += 7) {
    const key = String(Math.round(roomData[i] * 1000) / 1000);
    alphas[key] = (alphas[key] || 0) + 1;
  }
  out.sphereVertexAlphas = alphas;
  out.expectedAlphas = { minor: clamp(CONFIG.environmentOpacity, 0, 1), major: alphaMajor };

  setAimTyperEnvironment("box");
  renderer.draw();
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
