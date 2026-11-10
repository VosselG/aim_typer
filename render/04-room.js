// ------------------------------------------------------------
// Box grid cell size (moved unchanged from the former CSS renderer).
function greatestCommonDivisor(a, b) {
  let left = Math.max(1, Math.round(Math.abs(a)));
  let right = Math.max(1, Math.round(Math.abs(b)));

  while (right !== 0) {
    const remainder = left % right;
    left = right;
    right = remainder;
  }

  return left;
}

function chooseBoxGridCellSize(width, height, depth, preferredSize) {
  // One shared cell size is used across all six faces. By choosing a divisor
  // common to width, height, and depth, every surface ends on a complete
  // square cell and shared wall divisions stay aligned at the cube edges.
  const common = greatestCommonDivisor(greatestCommonDivisor(width, height), depth);
  const preferred = positiveNumber(preferredSize, 160, 1);
  let best = 1;
  let bestDistance = Math.abs(preferred - 1);

  for (let divisor = 1; divisor * divisor <= common; divisor += 1) {
    if (common % divisor !== 0) continue;

    const paired = common / divisor;
    for (const candidate of [divisor, paired]) {
      const distance = Math.abs(candidate - preferred);
      if (distance < bestDistance || (distance === bestDistance && candidate > best)) {
        best = candidate;
        bestDistance = distance;
      }
    }
  }

  return best;
}

// ------------------------------------------------------------
// Room (plan 034, section 10 task 7). Built from the same CONFIG values and the same rules as the CSS
// enclosure: interior grid lines only, the twelve box edges drawn once, and the sphere's flat rings.
// Each vertex is x, y, z, r, g, b, a. Lines are quads in their plane; rings are triangle bands.
// ------------------------------------------------------------
function webglRoomOptions() {
  const cx = Number(CONFIG.environmentCenterX) || 0;
  const cy = Number(CONFIG.environmentCenterY) || 0;
  const cz = Number(CONFIG.environmentCenterZ) || 0;
  return {
    thickness: Math.max(0.25, Number(CONFIG.environmentLineThickness) || 1),
    opacity: clamp(CONFIG.environmentOpacity, 0, 1),
    majorOpacity: clamp(CONFIG.environmentMajorOpacity, 0, 1),
    cx, cy, cz
  };
}

// Quad of a line from a to b, `thickness` wide along the unit axis `side`.
function webglPushLine(out, a, b, side, half, opacity) {
  const sx = side[0] * half, sy = side[1] * half, sz = side[2] * half;
  const p = [
    [a[0] + sx, a[1] + sy, a[2] + sz], [b[0] + sx, b[1] + sy, b[2] + sz],
    [b[0] - sx, b[1] - sy, b[2] - sz], [a[0] - sx, a[1] - sy, a[2] - sz]
  ];
  const order = [0, 1, 2, 0, 2, 3];
  for (const k of order) {
    out.push(p[k][0], p[k][1], p[k][2], 1, 1, 1, opacity);
  }
}

// The twelve physical box edges, each a bar of `thickness` (as the CSS .environment-box-edge).
function webglBoxEdges(width, height, depth, o) {
  const hw = width / 2, hh = height / 2, hd = depth / 2;
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const edges = [];
  // X-direction edges (length width, thickness along Y).
  for (const y of [-hh, hh]) for (const z of [-hd, hd]) edges.push({ a: [-hw, y, z], b: [hw, y, z], side: Y });
  // Y-direction edges (length height, thickness along X).
  for (const x of [-hw, hw]) for (const z of [-hd, hd]) edges.push({ a: [x, -hh, z], b: [x, hh, z], side: X });
  // Z-direction edges (length depth, thickness along Y).
  for (const x of [-hw, hw]) for (const y of [-hh, hh]) edges.push({ a: [x, y, -hd], b: [x, y, hd], side: Y });
  return edges.map((e) => ({
    a: [e.a[0] + o.cx, e.a[1] + o.cy, e.a[2] + o.cz],
    b: [e.b[0] + o.cx, e.b[1] + o.cy, e.b[2] + o.cz],
    side: e.side
  }));
}

function webglBuildRoom() {
  const o = webglRoomOptions();
  const out = [];
  if (!CONFIG.environmentEnabled) return new Float32Array(0);

  const shape = String(CONFIG.environmentShape || "box").toLowerCase();
  if (shape === "sphere") {
    const radius = positiveNumber(CONFIG.environmentSphereRadius, 1400, 100);
    const longitudeCount = boundedInteger(CONFIG.environmentSphereLongitudes, 12, 3, 32);
    const latitudeCount = boundedInteger(CONFIG.environmentSphereLatitudes, 7, 1, 24);
    const ring = (cx0, cy0, cz0, ringRadius, transformPoint, major) => {
      const inner = Math.max(0, ringRadius - o.thickness);
      const alpha = major ? o.majorOpacity : o.opacity;
      for (let k = 0; k < WEBGL_RING_SEGMENTS; k += 1) {
        const p0 = 2 * Math.PI * k / WEBGL_RING_SEGMENTS;
        const p1 = 2 * Math.PI * (k + 1) / WEBGL_RING_SEGMENTS;
        const outer0 = transformPoint(Math.cos(p0) * ringRadius, Math.sin(p0) * ringRadius);
        const outer1 = transformPoint(Math.cos(p1) * ringRadius, Math.sin(p1) * ringRadius);
        const inner0 = transformPoint(Math.cos(p0) * inner, Math.sin(p0) * inner);
        const inner1 = transformPoint(Math.cos(p1) * inner, Math.sin(p1) * inner);
        for (const q of [outer0, outer1, inner0, outer1, inner1, inner0]) {
          out.push(q[0] + cx0, q[1] + cy0, q[2] + cz0, 1, 1, 1, alpha);
        }
      }
    };
    // Longitude rings: a circle in the XY plane, rotated about Y (rotateY(angle)).
    for (let index = 0; index < longitudeCount; index += 1) {
      const angle = index * (180 / longitudeCount);
      const normalized = ((angle % 90) + 90) % 90;
      const isMajor = Math.abs(normalized) < 0.001;
      const t = angle * Math.PI / 180;
      const c = Math.cos(t), s = Math.sin(t);
      ring(o.cx, o.cy, o.cz, radius, (x, y) => [x * c, y, -x * s], isMajor);
    }
    // Latitude rings: a circle in the XZ plane at height y (rotateX(90deg), then translateY).
    for (let index = 0; index < latitudeCount; index += 1) {
      const latitudeDegrees = -90 + (index + 1) * (180 / (latitudeCount + 1));
      const latitudeRadians = latitudeDegrees * Math.PI / 180;
      const y = Math.sin(latitudeRadians) * radius;
      const ringRadius = Math.max(1, Math.cos(latitudeRadians) * radius);
      const isMajor = Math.abs(latitudeDegrees) < 0.001;
      ring(o.cx, o.cy + y, o.cz, ringRadius, (x, z) => [x, 0, z], isMajor);
    }
    return new Float32Array(out);
  }

  // Box.
  const width = Math.round(positiveNumber(CONFIG.environmentBoxWidth, 2400, 200));
  const height = Math.round(positiveNumber(CONFIG.environmentBoxHeight, 1600, 200));
  const depth = Math.round(positiveNumber(CONFIG.environmentBoxDepth, 2400, 200));
  const cell = chooseBoxGridCellSize(width, height, depth, CONFIG.environmentBoxGridSize);
  const hw = width / 2, hh = height / 2, hd = depth / 2;
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const at = (x, y, z) => [x + o.cx, y + o.cy, z + o.cz];
  const cols = (len) => Math.max(1, Math.round(len / cell));

  // Interior divisions of the back and front walls (planes z = -hd and z = +hd).
  for (const z of [-hd, hd]) {
    for (let c = 1; c < cols(width); c += 1) {
      const x = -hw + c * cell;
      webglPushLine(out, at(x, -hh, z), at(x, hh, z), X, o.thickness / 2, o.opacity);
    }
    for (let r = 1; r < cols(height); r += 1) {
      const y = -hh + r * cell;
      webglPushLine(out, at(-hw, y, z), at(hw, y, z), Y, o.thickness / 2, o.opacity);
    }
  }
  // Left and right walls (planes x = -hw and x = +hw).
  for (const x of [-hw, hw]) {
    for (let c = 1; c < cols(depth); c += 1) {
      const z = -hd + c * cell;
      webglPushLine(out, at(x, -hh, z), at(x, hh, z), Z, o.thickness / 2, o.opacity);
    }
    for (let r = 1; r < cols(height); r += 1) {
      const y = -hh + r * cell;
      webglPushLine(out, at(x, y, -hd), at(x, y, hd), Y, o.thickness / 2, o.opacity);
    }
  }
  // Top and bottom (planes y = -hh and y = +hh).
  for (const y of [-hh, hh]) {
    for (let c = 1; c < cols(width); c += 1) {
      const x = -hw + c * cell;
      webglPushLine(out, at(x, y, -hd), at(x, y, hd), X, o.thickness / 2, o.opacity);
    }
    for (let r = 1; r < cols(depth); r += 1) {
      const z = -hd + r * cell;
      webglPushLine(out, at(-hw, y, z), at(hw, y, z), Z, o.thickness / 2, o.opacity);
    }
  }
  // The twelve box edges, each once.
  for (const e of webglBoxEdges(width, height, depth, o)) {
    webglPushLine(out, e.a, e.b, e.side, o.thickness / 2, o.opacity);
  }
  return new Float32Array(out);
}

