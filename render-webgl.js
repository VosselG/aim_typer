// ------------------------------------------------------------
// WebGL renderer (plan 034, step 5). Loaded before script.js. It is the only renderer.
// The game reaches it only through createWebglRenderer(), which returns null when WebGL2 is missing.
// Part A: flat key faces, the crosshair dot, and the accessibility elements.
// Part B: letters (a glyph atlas), the word, and the room (box and sphere).
// Lines, outlines, the score and bank rows come in later parts; those methods do nothing yet.
// The geometry builders below are plain functions, so tests can run them on their own.
// ------------------------------------------------------------

// Vertical nudge of the letters, in CSS px. Zero: the glyph box is centered on the key the way the
// CSS grid centers the letter. Change it only after comparing with the CSS letter.
const WEBGL_LETTER_NUDGE_Y_PX = 0;

// Glyphs in the atlas, in cell order (8 per row).
const WEBGL_GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789.×= ";
const WEBGL_ATLAS_SIZE_PX = 64;   // glyphs are drawn at this size; the true CSS size is applied when they are placed
const WEBGL_ATLAS_PAD_PX = 4;
const WEBGL_ATLAS_COLUMNS = 8;
const WEBGL_CROSS_DIAMETER_CSS_PX = 5;
const WEBGL_RING_SEGMENTS = 256;

// ------------------------------------------------------------
// Camera. The camera sits at (0, 0, perspective) and only rotates: Rx(-pitch) * Ry(yaw), the same as
// the CSS world transform. webglViewProjection writes into `out` (16 floats) so a draw allocates nothing.
// ------------------------------------------------------------
function webglViewProjection(yawDegrees, pitchDegrees, width, height, perspective, out) {
  const P = Number(perspective) || 600;
  const y = yawDegrees * Math.PI / 180;
  const p = -pitchDegrees * Math.PI / 180;
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
  // Rows of the rotation Rx(-pitch) * Ry(yaw).
  const r00 = cy, r01 = 0, r02 = sy;
  const r10 = sp * sy, r11 = cp, r12 = -sp * cy;
  const r20 = -cp * sy, r21 = sp, r22 = cp * cy;

  const near = 5, far = 6000;
  const fx = P / (width / 2), fy = -P / (height / 2); // y is down in world, up in clip
  const a = -(far + near) / (far - near), b = -2 * far * near / (far - near);
  const m = out || new Float32Array(16);
  m[0] = fx * r00; m[1] = fy * r10; m[2] = a * r20; m[3] = -r20;
  m[4] = fx * r01; m[5] = fy * r11; m[6] = a * r21; m[7] = -r21;
  m[8] = fx * r02; m[9] = fy * r12; m[10] = a * r22; m[11] = -r22;
  m[12] = 0; m[13] = 0; m[14] = 0; m[15] = 0;
  // Move the pivot (0, 0, P) to the origin before rotating.
  for (let i = 0; i < 3; i += 1) m[12 + i] = -P * m[8 + i];
  m[14] += b;
  m[15] = -P * m[11];
  return m;
}

// Screen position in CSS pixels (y down) of a world point, using a matrix from webglViewProjection.
function webglScreenPoint(m, x, y, z, width, height) {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return [(ndcX + 1) / 2 * width, (1 - ndcY) / 2 * height];
}

function webglHexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255
  ];
}

// ------------------------------------------------------------
// Glyph atlas metrics. Measured at WEBGL_ATLAS_SIZE_PX, with the same font stack as the CSS.
// ------------------------------------------------------------
function webglGlyphMetrics(family, weight) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `${weight} ${WEBGL_ATLAS_SIZE_PX}px ${cssFontFamily(family)}`;
  ctx.textBaseline = "alphabetic";
  const adv = new Float64Array(WEBGL_GLYPHS.length);
  let ascent = 0;
  let descent = 0;
  for (let i = 0; i < WEBGL_GLYPHS.length; i += 1) {
    const m = ctx.measureText(WEBGL_GLYPHS[i]);
    adv[i] = m.width;
    ascent = Math.max(ascent, m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent ?? 0);
    descent = Math.max(descent, m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent ?? 0);
  }
  return { family, weight, adv, ascent, descent };
}

function webglGlyphIndex(char) {
  const i = WEBGL_GLYPHS.indexOf(char);
  return i >= 0 ? i : WEBGL_GLYPHS.length - 1; // unknown characters draw as a space
}

// The glyph's box in CSS px at `sizePx`, centered on (0, 0) in its own plane.
function webglGlyphBox(metrics, char, sizePx) {
  const s = sizePx / WEBGL_ATLAS_SIZE_PX;
  const i = webglGlyphIndex(char);
  return {
    halfWidth: metrics.adv[i] * s / 2,
    halfHeight: (metrics.ascent + metrics.descent) * s / 2
  };
}

// ------------------------------------------------------------
// Letters. A letter lies on its key face, 0.5 px out along the face normal (so it never shares
// a plane with the face). It is centered on the face, the way the CSS grid centers the letter.
// hitModel is the key's geometry from computeKeyLayout / keyGeometryByLetter.
// Returns the four corners in world space, top-left, top-right, bottom-right, bottom-left.
// ------------------------------------------------------------
function webglLetterCorners(hitModel, char, sizePx, metrics) {
  const m = hitModel;
  const box = webglGlyphBox(metrics, char, sizePx);
  const nudge = WEBGL_LETTER_NUDGE_Y_PX;
  const c = [m.cx + m.nx * 0.5, m.cy + m.ny * 0.5 + nudge * m.vy, m.cz + m.nz * 0.5 + nudge * m.vz];
  const hu = [m.ux * box.halfWidth, m.uy * box.halfWidth, m.uz * box.halfWidth];
  const hv = [m.vx * box.halfHeight, m.vy * box.halfHeight, m.vz * box.halfHeight];
  const corner = (sx, sy) => [c[0] + sx * hu[0] + sy * hv[0], c[1] + sx * hu[1] + sy * hv[1], c[2] + sx * hu[2] + sy * hv[2]];
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

// The CSS line box of the word is line-height 1, so the glyph box is centered on the word's box.
// Returns one entry per character, in screen order, with the centre (x, y) and the half sizes.
// The trailing letter spacing (0.08 em) is part of the line, so the line is centered including it.
const WEBGL_WORD_LETTER_SPACING_EM = 0.08;
function webglWordGlyphs(typed, remaining, wordHeightPx, worldHeight, metrics) {
  const word = `${typed}${remaining}`;
  const s = wordHeightPx / WEBGL_ATLAS_SIZE_PX;
  const spacing = WEBGL_WORD_LETTER_SPACING_EM * wordHeightPx;
  let total = 0;
  for (const ch of word) total += metrics.adv[webglGlyphIndex(ch)] * s + spacing;
  const centreY = -worldHeight / 2 + wordHeightPx / 2;
  let x = -total / 2;
  const glyphs = [];
  let index = 0;
  for (const ch of word) {
    const advance = metrics.adv[webglGlyphIndex(ch)] * s;
    glyphs.push({
      char: ch,
      typed: index < typed.length,
      centreX: x + advance / 2,
      centreY,
      halfWidth: advance / 2,
      halfHeight: (metrics.ascent + metrics.descent) * s / 2
    });
    x += advance + spacing;
    index += 1;
  }
  return { glyphs, totalWidth: total };
}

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

// ------------------------------------------------------------
// Shaders.
// ------------------------------------------------------------
// ------------------------------------------------------------
// Aim lines (plan 034 step 6): points on the fixed shell
// (aimWorldPointForOrientation) and the sideways direction of lineFacingBasis. These are scalar
// copies, so a line is built without allocating objects. tools/measure/line_check.js checks them
// against the game's own functions.
// ------------------------------------------------------------
const webglRibbonA = new Float64Array(3);
const webglRibbonB = new Float64Array(3);
const webglRibbonHeadA = new Float64Array(3);
const webglRibbonHeadB = new Float64Array(3);
const webglRibbonSide = new Float64Array(3);
const webglRibbonCount = { segments: 0, quads: 0 };

// The same values as aimWorldPointForOrientation(yaw, pitch), written to out[0..2].
function webglAimPoint(yawDegrees, pitchDegrees, out) {
  const radius = Math.max(1, Number(CONFIG.straightLineWorldDistance) || 500);
  const yaw = yawDegrees * Math.PI / 180;
  const pitch = pitchDegrees * Math.PI / 180;
  const cosPitch = Math.cos(pitch);
  out[0] = radius * cosPitch * Math.sin(yaw);
  out[1] = radius * Math.sin(pitch);
  out[2] = Number(CONFIG.perspective) - radius * cosPitch * Math.cos(yaw);
}

// The sideways axis (lineFacingBasis's yAxis) of the segment a to b, written to out[0..2].
// Returns false when the segment has no length (lineFacingBasis returns null there).
function webglFacingSide(a, b, out) {
  const sx = b[0] - a[0], sy = b[1] - a[1], sz = b[2] - a[2];
  const length = Math.hypot(sx, sy, sz);
  if (length <= 1e-6) return false;
  const xx = sx / length, xy = sy / length, xz = sz / length;

  let cx = -(a[0] + b[0]) / 2;
  let cy = -(a[1] + b[1]) / 2;
  let cz = Number(CONFIG.perspective) - (a[2] + b[2]) / 2;
  const cl = Math.hypot(cx, cy, cz);
  if (cl <= 1e-8) { cx = 0; cy = 0; cz = 1; } else { cx /= cl; cy /= cl; cz /= cl; }

  // zAxis: toward the camera, made perpendicular to the segment.
  const parallel = cx * xx + cy * xy + cz * xz;
  let zx = cx - xx * parallel, zy = cy - xy * parallel, zz = cz - xz * parallel;
  if (Math.hypot(zx, zy, zz) <= 1e-6) {
    // The segment points straight at the camera: use a fallback up axis (as lineFacingBasis does).
    const ux = 0;
    const uy = Math.abs(xy) < 0.9 ? 1 : 0;
    const uz = Math.abs(xy) < 0.9 ? 0 : 1;
    zx = xy * uz - xz * uy;
    zy = xz * ux - xx * uz;
    zz = xx * uy - xy * ux;
  }
  const zl = Math.hypot(zx, zy, zz);
  if (zl <= 1e-8) { zx = 0; zy = 0; zz = 1; } else { zx /= zl; zy /= zl; zz /= zl; }

  // yAxis = zAxis x xAxis.
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const yl = Math.hypot(yx, yy, yz);
  if (yl <= 1e-8) { out[0] = 0; out[1] = 1; out[2] = 0; } else { out[0] = yx / yl; out[1] = yy / yl; out[2] = yz / yl; }
  return true;
}

// One straight piece of ribbon: a quad of two triangles (six vertices, x y z each), at out[offset].
// Its sides are `half` either side of the segment, along the sideways axis.
function webglRibbonQuad(out, offset, a, b, half) {
  if (!webglFacingSide(a, b, webglRibbonSide)) {
    for (let v = 0; v < 6; v += 1) {
      out[offset + v * 3] = a[0];
      out[offset + v * 3 + 1] = a[1];
      out[offset + v * 3 + 2] = a[2];
    }
    return;
  }
  const sx = webglRibbonSide[0] * half, sy = webglRibbonSide[1] * half, sz = webglRibbonSide[2] * half;
  // Corners: a-, b-, b+ and a-, b+, a+.
  out[offset] = a[0] - sx; out[offset + 1] = a[1] - sy; out[offset + 2] = a[2] - sz;
  out[offset + 3] = b[0] - sx; out[offset + 4] = b[1] - sy; out[offset + 5] = b[2] - sz;
  out[offset + 6] = b[0] + sx; out[offset + 7] = b[1] + sy; out[offset + 8] = b[2] + sz;
  out[offset + 9] = a[0] - sx; out[offset + 10] = a[1] - sy; out[offset + 11] = a[2] - sz;
  out[offset + 12] = b[0] + sx; out[offset + 13] = b[1] + sy; out[offset + 14] = b[2] + sz;
  out[offset + 15] = a[0] + sx; out[offset + 16] = a[1] + sy; out[offset + 17] = a[2] + sz;
}

// The ribbon of one range of a line (the rules of drawLineRange in script.js). Writes one quad per
// segment, then the head quad when showHead, into out (18 values per quad). The counts go to
// webglRibbonCount. A speck (or a range too small to draw) writes nothing, as in the CSS.
function webglLineRibbon(group, fromT, toT, showHead, segCount, out) {
  const fullDeltaYaw = group.endYaw - group.startYaw;
  const fullDeltaPitch = group.endPitch - group.startPitch;
  const safeFrom = clamp(Number(fromT) || 0, 0, 1);
  const safeTo = clamp(Number(toT) || 0, safeFrom, 1);
  const rangeFraction = safeTo - safeFrom;
  const rangeAngularSpan = Math.hypot(fullDeltaYaw, fullDeltaPitch) * rangeFraction;
  if (rangeFraction <= 1e-6 || rangeAngularSpan <= 1e-4) {
    webglRibbonCount.segments = 0;
    webglRibbonCount.quads = 0;
    return;
  }

  const visibleStartYaw = group.startYaw + fullDeltaYaw * safeFrom;
  const visibleStartPitch = group.startPitch + fullDeltaPitch * safeFrom;
  const visibleEndYaw = group.startYaw + fullDeltaYaw * safeTo;
  const visibleEndPitch = group.startPitch + fullDeltaPitch * safeTo;
  const deltaYaw = visibleEndYaw - visibleStartYaw;
  const deltaPitch = visibleEndPitch - visibleStartPitch;
  const degreesPerSegment = Math.max(0.25, Number(CONFIG.straightLineArcDegreesPerSegment) || 3);
  const segments = clamp(Math.ceil(rangeAngularSpan / degreesPerSegment), 1, segCount);
  const half = Math.max(0.25, Number(CONFIG.straightLineThickness) || 1) / 2;

  const a = webglRibbonA, b = webglRibbonB;
  webglAimPoint(visibleStartYaw, visibleStartPitch, a);
  for (let k = 0; k < segments; k += 1) {
    const localT = (k + 1) / segments;
    webglAimPoint(visibleStartYaw + deltaYaw * localT, visibleStartPitch + deltaPitch * localT, b);
    webglRibbonQuad(out, k * 18, a, b, half);
    a[0] = b[0];
    a[1] = b[1];
    a[2] = b[2];
  }
  webglRibbonCount.segments = segments;
  webglRibbonCount.quads = segments;

  if (showHead) {
    // The bright leading point: consumptionHeadLength degrees from the visible start.
    const headDegrees = Math.max(0.01, Number(CONFIG.consumptionHeadLength) || 1.5);
    const headT = Math.min(1, headDegrees / rangeAngularSpan);
    webglAimPoint(visibleStartYaw, visibleStartPitch, webglRibbonHeadA);
    webglAimPoint(visibleStartYaw + deltaYaw * headT, visibleStartPitch + deltaPitch * headT, webglRibbonHeadB);
    webglRibbonQuad(out, segments * 18, webglRibbonHeadA, webglRibbonHeadB, half);
    webglRibbonCount.quads = segments + 1;
  }
}

const WEBGL_KEY_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aKey;
uniform mat4 uViewProj;
uniform vec3 uKeyOffset[26];
uniform vec3 uKeyColor[26];
out vec3 vColor;
void main() {
  int k = int(aKey + 0.5);
  gl_Position = uViewProj * vec4(aPos + uKeyOffset[k], 1.0);
  vColor = uKeyColor[k];
}`;

const WEBGL_KEY_FS = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, 1.0);
}`;

// Letters and the word: textured glyphs. aKey >= 0 marks a key letter (offset and color per key);
// aKey < 0 is a word glyph (its color is per vertex).
const WEBGL_TEXT_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aKey;
uniform mat4 uViewProj;
uniform vec3 uKeyOffset[26];
uniform vec3 uKeyText[26];
out vec2 vUv;
out vec3 vColor;
void main() {
  vec3 p = aPos;
  vec3 c = aColor;
  if (aKey >= 0.0) {
    int k = int(aKey + 0.5);
    p += uKeyOffset[k];
    c = uKeyText[k];
  }
  gl_Position = uViewProj * vec4(p, 1.0);
  vUv = aUv;
  vColor = c;
}`;

const WEBGL_TEXT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vColor;
uniform sampler2D uAtlas;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, texture(uAtlas, vUv).a);
}`;

// Room lines: a flat color with alpha, no texture.
const WEBGL_ROOM_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
uniform mat4 uViewProj;
out vec4 vColor;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vColor = aColor;
}`;

const WEBGL_ROOM_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 outColor;
void main() {
  outColor = vColor;
}`;

// Score and bank rows (plan 034 step 8): glyph quads with a color and an alpha per vertex, and the
// green origin dot (a disc: the fragment is discarded outside the circle).
const WEBGL_SCORE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aAlpha;
uniform mat4 uViewProj;
out vec2 vUv;
out vec3 vColor;
out float vAlpha;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vUv = aUv;
  vColor = aColor;
  vAlpha = aAlpha;
}`;

const WEBGL_SCORE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vColor;
in float vAlpha;
uniform sampler2D uAtlas;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, texture(uAtlas, vUv).a * vAlpha);
}`;

const WEBGL_DOT_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
uniform mat4 uViewProj;
out vec2 vUv;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vUv = aUv;
}`;

const WEBGL_DOT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uDotRgb;
out vec4 outColor;
void main() {
  if (dot(vUv, vUv) > 1.0) discard;
  outColor = vec4(uDotRgb, 1.0);
}`;

// Clicked-key outlines (plan 034 step 7): a flat ring per key, one alpha per key from a uniform array.
const WEBGL_OUTLINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aKey;
uniform mat4 uViewProj;
uniform float uOutlineAlpha[26];
out float vAlpha;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vAlpha = uOutlineAlpha[int(aKey + 0.5)];
}`;

const WEBGL_OUTLINE_FS = `#version 300 es
precision highp float;
in float vAlpha;
uniform vec3 uOutlineRgb;
out vec4 outColor;
void main() {
  outColor = vec4(uOutlineRgb, vAlpha);
}`;

// The crosshair is a round dot 5 CSS px across, drawn as a quad and inverted by blending.
const WEBGL_CROSS_VS = `#version 300 es
layout(location = 0) in vec2 aDummy;
uniform vec2 uHalf;
out vec2 vUv;
const vec2 corners[6] = vec2[6](
  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
  vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0)
);
void main() {
  vec2 c = corners[gl_VertexID];
  vUv = c;
  gl_Position = vec4(c * uHalf, 0.0, 1.0);
}`;

const WEBGL_CROSS_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
void main() {
  if (dot(vUv, vUv) > 1.0) discard;
  outColor = vec4(1.0);
}`;

// ------------------------------------------------------------
// The renderer.
// ------------------------------------------------------------
// Without WebGL2 the page shows one plain message and the game does not run. This stands in for the
// renderer, so the game's startup code can still call it. It draws nothing; script.js ignores clicks
// while kind is "none", so nothing can be played behind the message.
function createUnavailableRenderer() {
  const scene = document.getElementById("scene");
  scene.style.padding = "16px";
  scene.textContent = "aim_typer needs WebGL2, which this browser does not provide.";
  const renderer = { kind: "none", createRowPair: () => ({}), freezeLine: () => false };
  [
    "setCamera", "applyConfig", "setLayout", "setKeyState", "setKeyFlash", "setKeyPop", "setWord",
    "rebuildEnvironment", "setKeyOutline", "setScoreText", "setScoreVisible", "showDebugOriginDot",
    "playScoreBeat", "resetScoreBeat", "removeRowPair", "setRowPart", "pulseRowPart", "attachLine",
    "detachLine", "clearLine", "setLineBroken", "fadeLine", "drawLineRange", "unfreezeLine", "draw"
  ].forEach((name) => {
    renderer[name] = () => {};
  });
  return renderer;
}

function createWebglRenderer() {
  const canvas = document.createElement("canvas");
  canvas.id = "glCanvas";
  const gl = canvas.getContext("webgl2", {
    antialias: CONFIG.webglAntialias,
    alpha: false,
    powerPreference: CONFIG.webglPowerPreference
  });
  if (!gl) return null;

  const scene = document.getElementById("scene");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Keyboard");
  canvas.style.cssText = "position: fixed; inset: 0; width: 100%; height: 100%; display: block;";
  scene.insertBefore(canvas, scene.firstChild);

  // Screen readers hear the word through this element, since the word is drawn on the canvas, not in the page.
  const live = document.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.style.cssText = "position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; padding: 0;";
  scene.appendChild(live);

  // Programs and buffers. They are rebuilt after a context loss.
  let keyProg = null, textProg = null, roomProg = null, crossProg = null;
  let keyVao = null, keyBuf = null, letterVao = null, letterBuf = null, wordVao = null, wordBuf = null;
  let roomVao = null, roomBuf = null, crossVao = null, dummyBuf = null;
  let uKeyViewProj = null, uKeyOffsetLoc = null, uKeyColorLoc = null;
  let uTextViewProj = null, uTextOffsetLoc = null, uTextColorLoc = null, uAtlasLoc = null;
  let uRoomViewProj = null, uCrossHalf = null;
  let roomCount = 0, wordCount = 0, letterCount = 0;

  // Atlases: one texture per family and weight, cached.
  const atlases = new Map();
  let atlasFamily = null;
  let atlasCurrent = null;

  // Game-side state, kept between frames. Nothing here is allocated per draw.
  const keyVertexData = new Float32Array(26 * 6 * 4);
  // Letters: 9 floats per vertex (position, uv, color, key index), 6 vertices per letter.
  const letterVertexData = new Float32Array(26 * 6 * 9);
  let layoutReady = false;
  let layoutInfo = { wordHeight: 28, worldHeight: 0 };
  const keyNormals = new Float32Array(26 * 3);
  const keyOffsets = new Float32Array(26 * 3);
  const keyColors = new Float32Array(26 * 3);
  const keyTextColors = new Float32Array(26 * 3);
  const keyStates = new Array(26).fill("inactive");
  const keyFlashed = new Array(26).fill(false);
  const viewMatrix = new Float32Array(16);
  const clearColor = [0, 0, 0, 1];
  let letterSizePx = 18;
  let wordTyped = "";
  let wordRemaining = "";
  let camYaw = 0, camPitch = 0;
  let bw = 1, bh = 1, dpr = 1;
  let dirty = true;
  let lost = false;
  // True only while warmUp() draws its invisible dummy frames (plan 048); lets the outline pass run with alpha 0.
  let warmingUp = false;

  // ---- Aim lines (plan 034 step 6). A line is in exactly one state: none, frozen (committed, or waiting
  // to be eaten) or moving (being drawn, broken, or eaten). Each state has its own buffer. Both are
  // rebuilt in draw(), from these states, so a change of state takes effect in the same draw.
  const LINE_NONE = 0, LINE_FROZEN = 1, LINE_MOVING = 2;
  const lineViewOf = new WeakMap();
  const allLineViews = [];
  const lineFrozenViews = [];
  const lineMovingViews = [];
  let frozenDirty = true;
  let movingDirty = true;
  // True while a fade-in or a broken fade is still running (the frames keep coming until it ends).
  let lineAnimating = false;
  let lineColorRgb = [1, 1, 1];
  let lineBrokenRgb = [0.333, 0.333, 0.333];
  let lineBaseAlpha = 0.5;
  let lineHeadAlpha = 1;
  // Vertex buffers: 7 floats per vertex (x y z r g b a), CPU and GPU, capacity doubling.
  let lineFrozenCap = 4096, lineFrozenCpu = new Float32Array(lineFrozenCap * 7), lineFrozenCount = 0;
  let lineMovingCap = 4096, lineMovingCpu = new Float32Array(lineMovingCap * 7), lineMovingCount = 0;
  let lineFrozenGlCap = 0, lineMovingGlCap = 0;
  let lineFrozenVao = null, lineFrozenBuf = null, lineMovingVao = null, lineMovingBuf = null;

  // ---- Clicked-key outlines (plan 034 step 7). One static ring per key, at its resting position, moved 0.5 px
  // toward the player in z. Four flat quads per key, 6 vertices each: x y z key-index.
  const OUTLINE_VERTS_PER_KEY = 24;
  const outlineVertexData = new Float32Array(26 * OUTLINE_VERTS_PER_KEY * 4);
  const outlineAlpha = new Float32Array(26);
  const outlineModes = new Array(26).fill("none");
  let layoutGeometry = null;
  let outlineProg = null, uOutlineViewProj = null, uOutlineAlphaLoc = null, uOutlineRgbLoc = null;
  let outlineVao = null, outlineBuf = null;
  let outlineDirty = true;

  // ---- Score and bank rows (plan 034 step 8). The game's text and state arrive through the setters; the
  // glyphs are written into one buffer, rebuilt when the text changes or a beat or pulse is running.
  const SCORE_FLOATS_PER_VERT = 9;     // x y z, u v, r g b, alpha
  let scoreCpu = new Float32Array(54 * 64);
  let scoreGlCap = 0;
  let scoreVao = null, scoreBuf = null, scoreProg = null, uScoreViewProj = null, uScoreAtlas = null;
  let scoreCount = 0;                  // vertices in the score buffer
  let scoreWrite = 0;                  // float index while writing
  let scoreTex = null;                 // the atlas texture the score text uses
  let scoreNormalCount = 0;            // vertices of the normal text: drawn with scoreTex (plan 042)
  let scoreStyleCount = 0;             // vertices of the worth's street-font runs, after them in the buffer (plan 042)
  let scoreStyleTex = null;            // the street font's atlas texture for those runs (plan 042)
  const dotCpu = new Float32Array(30); // a disc of 6 vertices: x y z, u v
  let dotVao = null, dotBuf = null, dotProg = null, uDotViewProj = null, uDotRgb = null;
  let dotCount = 0;
  let scoreDirty = true;
  let scoreAnimating = false;          // a beat or a pulse is running: rebuild every draw, until it ends
  let scoreText = "";
  let scoreVisible = true;
  let scoreDebugDot = false;
  let scoreRgb = [1, 1, 1];
  let scoreFlashRgb = [1, 1, 1];       // scoreBankFlashColor: the overall total's pulse color at its peak
  let rowFlashRgb = [1, 1, 1];         // bankRowPulseFlashColor: the worth's pulse color at its peak
  const scoreRowPairs = [];            // newest first
  let scoreBeat = null;                // { start, inMs, outMs, fadeMs, lifeMs, depth, scale, flash, glow }
  // Recorded at each rebuild, for the tests only (read through debugScoreRuns): the runs' boxes and scales,
  // and the beat's state (scale, depth, glow weight, elapsed time).
  const scoreRunBox = new Float64Array(5 * 128);
  let scoreRunCount = 0;
  const scoreBeatState = new Float64Array([1, 0, 0, NaN]);

  const indexOf = (letter) => KEY_LETTERS.indexOf(letter);
  // Set when the renderer is ready. Until then no frame is requested: the game's frame state is not
  // declared yet while this renderer is being built.
  let ready = false;
  const markDirty = () => {
    dirty = true;
    if (ready && typeof requestFrame === "function") requestFrame();
  };

  function linkProgram(vsSource, fsSource) {
    const program = gl.createProgram();
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSource);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(vs));
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSource);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(fs));
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return program;
  }

  // Vertex layout for the textured programs: position (3), uv (2), color (3), key index (1).
  function setTextAttributes(vao, buf) {
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
    gl.bindVertexArray(null);
  }

  function buildGlResources() {
    keyProg = linkProgram(WEBGL_KEY_VS, WEBGL_KEY_FS);
    uKeyViewProj = gl.getUniformLocation(keyProg, "uViewProj");
    uKeyOffsetLoc = gl.getUniformLocation(keyProg, "uKeyOffset");
    uKeyColorLoc = gl.getUniformLocation(keyProg, "uKeyColor");

    keyVao = gl.createVertexArray();
    keyBuf = gl.createBuffer();
    gl.bindVertexArray(keyVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, keyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, keyVertexData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);

    textProg = linkProgram(WEBGL_TEXT_VS, WEBGL_TEXT_FS);
    uTextViewProj = gl.getUniformLocation(textProg, "uViewProj");
    uTextOffsetLoc = gl.getUniformLocation(textProg, "uKeyOffset");
    uTextColorLoc = gl.getUniformLocation(textProg, "uKeyText");
    uAtlasLoc = gl.getUniformLocation(textProg, "uAtlas");
    letterVao = gl.createVertexArray();
    letterBuf = gl.createBuffer();
    setTextAttributes(letterVao, letterBuf);
    wordVao = gl.createVertexArray();
    wordBuf = gl.createBuffer();
    setTextAttributes(wordVao, wordBuf);

    roomProg = linkProgram(WEBGL_ROOM_VS, WEBGL_ROOM_FS);
    uRoomViewProj = gl.getUniformLocation(roomProg, "uViewProj");
    roomVao = gl.createVertexArray();
    roomBuf = gl.createBuffer();
    gl.bindVertexArray(roomVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, roomBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);

    crossProg = linkProgram(WEBGL_CROSS_VS, WEBGL_CROSS_FS);
    uCrossHalf = gl.getUniformLocation(crossProg, "uHalf");
    crossVao = gl.createVertexArray();
    dummyBuf = gl.createBuffer();
    gl.bindVertexArray(crossVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, dummyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Aim lines use the room's program and layout. The GPU buffers are sized on the next upload.
    lineFrozenVao = gl.createVertexArray();
    lineFrozenBuf = gl.createBuffer();
    setPositionColorAttributes(lineFrozenVao, lineFrozenBuf);
    lineMovingVao = gl.createVertexArray();
    lineMovingBuf = gl.createBuffer();
    setPositionColorAttributes(lineMovingVao, lineMovingBuf);
    lineFrozenGlCap = 0;
    lineMovingGlCap = 0;

    outlineProg = linkProgram(WEBGL_OUTLINE_VS, WEBGL_OUTLINE_FS);
    uOutlineViewProj = gl.getUniformLocation(outlineProg, "uViewProj");
    uOutlineAlphaLoc = gl.getUniformLocation(outlineProg, "uOutlineAlpha");
    uOutlineRgbLoc = gl.getUniformLocation(outlineProg, "uOutlineRgb");
    outlineVao = gl.createVertexArray();
    outlineBuf = gl.createBuffer();
    gl.bindVertexArray(outlineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, outlineVertexData, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);
    outlineDirty = true;

    // Score and bank-row glyphs: the letters' vertex layout (9 floats per vertex, as in setTextAttributes
    // but with the alpha in place of the key index).
    scoreProg = linkProgram(WEBGL_SCORE_VS, WEBGL_SCORE_FS);
    uScoreViewProj = gl.getUniformLocation(scoreProg, "uViewProj");
    uScoreAtlas = gl.getUniformLocation(scoreProg, "uAtlas");
    scoreVao = gl.createVertexArray();
    scoreBuf = gl.createBuffer();
    gl.bindVertexArray(scoreVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, scoreBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
    gl.bindVertexArray(null);
    scoreGlCap = 0;

    dotProg = linkProgram(WEBGL_DOT_VS, WEBGL_DOT_FS);
    uDotViewProj = gl.getUniformLocation(dotProg, "uViewProj");
    uDotRgb = gl.getUniformLocation(dotProg, "uDotRgb");
    dotVao = gl.createVertexArray();
    dotBuf = gl.createBuffer();
    gl.bindVertexArray(dotVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf);
    gl.bufferData(gl.ARRAY_BUFFER, dotCpu, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
  }

  // ---- Atlas. Drawn on a 2D canvas, uploaded as a texture with mipmaps. Never blocks the game.
  function buildAtlas(family, weight) {
    const metrics = webglGlyphMetrics(family, weight);
    let maxAdv = 0;
    for (let i = 0; i < WEBGL_GLYPHS.length; i += 1) maxAdv = Math.max(maxAdv, metrics.adv[i]);
    const cellW = Math.ceil(maxAdv) + 2 * WEBGL_ATLAS_PAD_PX;
    const cellH = Math.ceil(metrics.ascent + metrics.descent) + 2 * WEBGL_ATLAS_PAD_PX;
    const rows = Math.ceil(WEBGL_GLYPHS.length / WEBGL_ATLAS_COLUMNS);
    const canvas2d = document.createElement("canvas");
    canvas2d.width = WEBGL_ATLAS_COLUMNS * cellW;
    canvas2d.height = rows * cellH;
    const ctx = canvas2d.getContext("2d");
    ctx.font = `${weight} ${WEBGL_ATLAS_SIZE_PX}px ${cssFontFamily(family)}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    // uv of each glyph's box (advance wide, ascent + descent high), top-left origin.
    const uv = new Float32Array(WEBGL_GLYPHS.length * 4);
    for (let i = 0; i < WEBGL_GLYPHS.length; i += 1) {
      const col = i % WEBGL_ATLAS_COLUMNS;
      const row = Math.floor(i / WEBGL_ATLAS_COLUMNS);
      const x0 = col * cellW + WEBGL_ATLAS_PAD_PX;
      const y0 = row * cellH + WEBGL_ATLAS_PAD_PX;
      ctx.fillText(WEBGL_GLYPHS[i], x0, y0 + metrics.ascent);
      uv[i * 4] = x0 / canvas2d.width;
      uv[i * 4 + 1] = y0 / canvas2d.height;
      uv[i * 4 + 2] = (x0 + metrics.adv[i]) / canvas2d.width;
      uv[i * 4 + 3] = (y0 + metrics.ascent + metrics.descent) / canvas2d.height;
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    if (aniso) {
      const max = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { family, weight, tex, uv, metrics };
  }

  function atlasFor(family, weight) {
    const key = `${family}|${weight}`;
    if (!atlases.has(key)) atlases.set(key, buildAtlas(family, weight));
    return atlases.get(key);
  }

  // Rebuilds the atlases for the current font family (400 and 700) and the glyph and word buffers.
  function rebuildAtlases() {
    if (!gl || lost) return;
    atlases.forEach((atlas) => gl.deleteTexture(atlas.tex));
    atlases.clear();
    atlasFamily = CONFIG.fontFamily;
    atlasCurrent = atlasFor(CONFIG.fontFamily, 400);
    atlasFor(CONFIG.fontFamily, 700);
    rebuildLetters();
    rebuildWord();
    markDirty();
  }

  // Loads the font without blocking: draw with the fallback now, and rebuild when the face has loaded.
  // Returns a promise that resolves when the loads are done (the loading bar waits on it, plan 046).
  function requestFontLoad() {
    if (!document.fonts || typeof document.fonts.load !== "function") return Promise.resolve();
    const family = CONFIG.fontFamily;
    const stack = cssFontFamily(family);
    // The worth's style font (plan 041) loads with the game font, so its atlas is built from the loaded face.
    const styleStack = cssFontFamily(CONFIG.bankRowPulseStyleFontFamily || CONFIG.fontFamily);
    return Promise.all([
      document.fonts.load(`400 ${WEBGL_ATLAS_SIZE_PX}px ${stack}`),
      document.fonts.load(`700 ${WEBGL_ATLAS_SIZE_PX}px ${stack}`),
      document.fonts.load(`400 ${WEBGL_ATLAS_SIZE_PX}px ${styleStack}`)
    ])
      .then(() => {
        if (family === CONFIG.fontFamily) rebuildAtlases();
        scoreDirty = true;
        markDirty();
        // Build the street atlas now, so the first worth pulse does not build it (plan 046).
        atlasFor(CONFIG.bankRowPulseStyleFontFamily || CONFIG.fontFamily, 400);
      })
      .catch(() => {});
  }

  // ---- Letters. One static buffer of 26 glyph quads, rebuilt when the layout or the atlas changes.
  function rebuildLetters() {
    if (!gl || lost || !atlasCurrent || !layoutReady) return;
    const metrics = atlasCurrent.metrics;
    const uv = atlasCurrent.uv;
    KEY_LETTERS.forEach((letter, index) => {
      const base = index * 54;
      const i = webglGlyphIndex(letter);
      const geometry = keyGeometryByLetter.get(letter);
      if (!geometry) {
        letterVertexData.fill(0, base, base + 54);
        return;
      }
      const corners = webglLetterCorners(geometry.hitModel, letter, letterSizePx, metrics);
      const u0 = uv[i * 4], v0 = uv[i * 4 + 1], u1 = uv[i * 4 + 2], v1 = uv[i * 4 + 3];
      const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
      const order = [0, 1, 2, 0, 2, 3];
      order.forEach((c, v) => {
        const o = base + v * 9;
        letterVertexData[o] = corners[c][0];
        letterVertexData[o + 1] = corners[c][1];
        letterVertexData[o + 2] = corners[c][2];
        letterVertexData[o + 3] = uvs[v][0];
        letterVertexData[o + 4] = uvs[v][1];
        letterVertexData[o + 5] = 1;
        letterVertexData[o + 6] = 1;
        letterVertexData[o + 7] = 1;
        letterVertexData[o + 8] = index;
      });
    });
    letterCount = 26 * 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, letterBuf);
    gl.bufferData(gl.ARRAY_BUFFER, letterVertexData, gl.STATIC_DRAW);
  }

  // ---- Word. Rebuilt when the typed part, the layout or the atlas changes (never per frame).
  function rebuildWord() {
    if (!gl || lost || !atlasCurrent || !layoutReady) return;
    const atlas = atlasCurrent;
    const size = layoutInfo.wordHeight;
    const { glyphs } = webglWordGlyphs(wordTyped, wordRemaining, size, layoutInfo.worldHeight, atlas.metrics);
    const data = new Float32Array(glyphs.length * 6 * 9);
    let o = 0;
    glyphs.forEach((g) => {
      const i = webglGlyphIndex(g.char);
      const u0 = atlas.uv[i * 4], v0 = atlas.uv[i * 4 + 1], u1 = atlas.uv[i * 4 + 2], v1 = atlas.uv[i * 4 + 3];
      const corners = [
        [g.centreX - g.halfWidth, g.centreY - g.halfHeight, 0, u0, v0],
        [g.centreX + g.halfWidth, g.centreY - g.halfHeight, 0, u1, v0],
        [g.centreX + g.halfWidth, g.centreY + g.halfHeight, 0, u1, v1],
        [g.centreX - g.halfWidth, g.centreY + g.halfHeight, 0, u0, v1]
      ];
      // Typed letters are #707070; the rest of the word is white.
      const color = g.typed ? [0x70 / 255, 0x70 / 255, 0x70 / 255] : [1, 1, 1];
      [0, 1, 2, 0, 2, 3].forEach((c) => {
        const q = corners[c];
        data[o++] = q[0]; data[o++] = q[1]; data[o++] = q[2];
        data[o++] = q[3]; data[o++] = q[4];
        data[o++] = color[0]; data[o++] = color[1]; data[o++] = color[2];
        data[o++] = -1;
      });
    });
    wordCount = glyphs.length * 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, wordBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  function uploadRoom() {
    const data = webglBuildRoom();
    roomCount = data.length / 7;
    gl.bindBuffer(gl.ARRAY_BUFFER, roomBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  // Priority: flash, then hover, then target, then following, then inactive.
  function updateKeyColors() {
    const face = {
      inactive: webglHexToRgb(validHexColor(CONFIG.inactiveKeyColor, "#0d0d0d")),
      following: webglHexToRgb(validHexColor(CONFIG.futureKeyColor, "#404040")),
      target: webglHexToRgb(validHexColor(CONFIG.targetKeyColor, "#999999")),
      hover: webglHexToRgb(validHexColor(CONFIG.hoverKeyColor, "#ffffff")),
      hit: webglHexToRgb(validHexColor(CONFIG.hitKeyColor, "#0066ff"))
    };
    const text = {
      inactive: webglHexToRgb(validHexColor(CONFIG.inactiveKeyTextColor, "#666666")),
      following: webglHexToRgb(validHexColor(CONFIG.futureKeyTextColor, "#ffffff")),
      target: webglHexToRgb(validHexColor(CONFIG.targetKeyTextColor, "#ffffff")),
      hover: webglHexToRgb(validHexColor(CONFIG.hoverKeyTextColor, "#000000")),
      hit: webglHexToRgb(validHexColor(CONFIG.hitKeyTextColor, "#ffffff"))
    };
    const pick = (table, i) => {
      if (keyFlashed[i]) return table.hit;
      if (keyStates[i] === "hover") return table.hover;
      if (keyStates[i] === "target") return table.target;
      if (keyStates[i] === "following") return table.following;
      return table.inactive;
    };
    for (let i = 0; i < 26; i += 1) {
      keyColors.set(pick(face, i), i * 3);
      keyTextColors.set(pick(text, i), i * 3);
    }
  }

  function uploadKeyVertices() {
    gl.bindBuffer(gl.ARRAY_BUFFER, keyBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, keyVertexData);
  }

  function resizeCanvas() {
    // innerWidth is 0 while the browser pane is hidden. Keep the last size then.
    if (!(window.innerWidth > 0)) return;
    dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    bw = canvas.width;
    bh = canvas.height;
  }

  // Position (3) and color with alpha (4): the room's layout, 28 bytes per vertex.
  function setPositionColorAttributes(vao, buf) {
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
  }

  function newLineView(group, segCount) {
    const n = Math.max(1, Math.floor(Number(segCount)) || 1);
    return {
      group,
      segCount: n,
      state: LINE_NONE,
      geom: new Float32Array((n + 1) * 18),     // the moving ribbon's positions (segments, then head)
      scratch: new Float32Array((n + 1) * 18),  // where the next ribbon is computed; swapped with geom
      quads: 0,
      activeCount: 0,
      headShown: false,
      broken: false,
      fromT: 0,
      toT: 1,
      showHead: false,
      births: new Float64Array(n).fill(NaN),    // when each segment index first became active (NaN: not)
      fadeFrom: new Float32Array(n),            // each segment's alpha when a broken fade starts
      fadeDur: new Float32Array(n),             // each segment's fade-out duration (ms): D * alpha / straightLineOpacity
      fadeCount: 0,                             // how many segments the broken fade covers
      fadeStart: NaN,                           // when a broken fade started (NaN: no broken fade)
      frozenData: new Float32Array(n * 42),     // frozen ribbon: 7 floats per vertex, 6 per quad
      frozenQuads: 0,
      frozenStale: true
    };
  }

  function lineFadeMs() {
    return Math.max(0, Number(CONFIG.straightLineFadeDuration) || 0) * 1000;
  }

  function updateLineColors() {
    lineColorRgb = webglHexToRgb(validHexColor(CONFIG.straightLineColor, "#ffffff"));
    lineBrokenRgb = webglHexToRgb(validHexColor(CONFIG.straightLineBrokenColor, "#555555"));
    lineBaseAlpha = clamp(CONFIG.straightLineOpacity, 0, 1);
    lineHeadAlpha = clamp(CONFIG.consumptionHeadOpacity, 0, 1);
  }

  // A segment's alpha while it fades in (an active line, not committed): linear from its birth, the way
  // the CSS segment's opacity transition runs over straightLineFadeDuration. Committed lines have no fade.
  function lineFadeInAlpha(view, index, now, ms) {
    const birth = view.births[index];
    if (view.group.committed || birth !== birth) return lineBaseAlpha;
    return lineBaseAlpha * (ms > 0 ? clamp((now - birth) / ms, 0, 1) : 1);
  }

  // A segment's alpha now: its fade-in, or after a broken fade started, the alpha it had then, going to 0.
  function lineSegmentAlpha(view, index, now, ms) {
    if (view.fadeStart === view.fadeStart) {
      const dur = view.fadeDur[index];
      const t = dur > 0 ? clamp((now - view.fadeStart) / dur, 0, 1) : 1;
      return view.fadeFrom[index] * (1 - t);
    }
    return lineFadeInAlpha(view, index, now, ms);
  }

  // True while any of the line's fades is still running.
  function lineViewAnimating(view, now, ms) {
    if (!(ms > 0)) return false;
    if (view.fadeStart === view.fadeStart) {
      // Frames keep coming for the full straightLineFadeDuration after a break, as before the per-segment
      // durations, so the frame timing the game sees (and the golden logs) does not change. The alpha of
      // each segment still ends at its own duration.
      return now - view.fadeStart < ms;
    }
    if (view.group.committed) return false;
    for (let k = 0; k < view.quads && k < view.activeCount; k += 1) {
      const birth = view.births[k];
      if (birth === birth && now - birth < ms) return true;
    }
    return false;
  }

  // Recomputes a moving line from its stored range. A segment's birth is set the first time it is active,
  // and kept while it stays active, so a segment whose position moves does not restart its fade.
  // Returns true when anything the buffer shows has changed.
  function refreshMovingRibbon(view, now) {
    webglLineRibbon(view.group, view.fromT, view.toT, view.showHead, view.segCount, view.scratch);
    const quads = webglRibbonCount.quads;
    const segments = webglRibbonCount.segments;
    let changed = quads !== view.quads || segments !== view.activeCount;
    if (!changed) {
      const n = quads * 18;
      for (let i = 0; i < n; i += 1) {
        if (view.scratch[i] !== view.geom[i]) { changed = true; break; }
      }
    }
    const swap = view.geom;
    view.geom = view.scratch;
    view.scratch = swap;
    view.quads = quads;
    view.activeCount = segments;
    view.headShown = quads > segments;
    for (let k = 0; k < view.segCount; k += 1) {
      const birth = view.births[k];
      if (k < segments) {
        if (birth !== birth) { view.births[k] = now; changed = true; }
      } else if (birth === birth) {
        view.births[k] = NaN;
        changed = true;
      }
    }
    return changed;
  }

  // The frozen ribbon: the whole line, as drawn when it is committed. Computed once per freeze (or per
  // config change), then copied into the frozen buffer at each rebuild.
  function computeFrozenData(view) {
    webglLineRibbon(view.group, 0, 1, false, view.segCount, view.scratch);
    const quads = webglRibbonCount.quads;
    view.frozenQuads = quads;
    const r = lineColorRgb[0], g = lineColorRgb[1], b = lineColorRgb[2];
    for (let q = 0; q < quads; q += 1) {
      for (let v = 0; v < 6; v += 1) {
        const s = q * 18 + v * 3;
        const d = q * 42 + v * 7;
        view.frozenData[d] = view.scratch[s];
        view.frozenData[d + 1] = view.scratch[s + 1];
        view.frozenData[d + 2] = view.scratch[s + 2];
        view.frozenData[d + 3] = r;
        view.frozenData[d + 4] = g;
        view.frozenData[d + 5] = b;
        view.frozenData[d + 6] = lineBaseAlpha;
      }
    }
    view.frozenStale = false;
  }

  function growLineCap(cap, need) {
    let next = cap;
    while (next < need) next *= 2;
    return next;
  }

  // Frozen lines: all of them, copied from their cached ribbons. Rebuilt when the set changes.
  function rebuildFrozenBuffer() {
    lineFrozenViews.length = 0;
    let total = 0;
    for (let i = 0; i < allLineViews.length; i += 1) {
      const view = allLineViews[i];
      if (view.state !== LINE_FROZEN) continue;
      if (view.frozenStale) computeFrozenData(view);
      lineFrozenViews.push(view);
      total += view.frozenQuads * 6;
    }
    if (total > lineFrozenCap) {
      lineFrozenCap = growLineCap(lineFrozenCap, total);
      lineFrozenCpu = new Float32Array(lineFrozenCap * 7);
    }
    let o = 0;
    for (let i = 0; i < lineFrozenViews.length; i += 1) {
      const view = lineFrozenViews[i];
      const n = view.frozenQuads * 42;
      lineFrozenCpu.set(view.frozenData.subarray(0, n), o);
      o += n;
    }
    lineFrozenCount = total;
    gl.bindBuffer(gl.ARRAY_BUFFER, lineFrozenBuf);
    if (lineFrozenGlCap !== lineFrozenCap) {
      gl.bufferData(gl.ARRAY_BUFFER, lineFrozenCap * 28, gl.DYNAMIC_DRAW);
      lineFrozenGlCap = lineFrozenCap;
    }
    if (total > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineFrozenCpu.subarray(0, total * 7));
    frozenDirty = false;
  }

  // Moving lines: the line being drawn, the broken line, and the line being eaten. Each vertex's alpha is
  // set now, so the fades show without any geometry being rewritten.
  function assembleMovingBuffer(now) {
    const ms = lineFadeMs();
    lineMovingViews.length = 0;
    let total = 0;
    for (let i = 0; i < allLineViews.length; i += 1) {
      const view = allLineViews[i];
      if (view.state === LINE_MOVING && view.quads > 0) {
        lineMovingViews.push(view);
        total += view.quads * 6;
      }
    }
    if (total > lineMovingCap) {
      lineMovingCap = growLineCap(lineMovingCap, total);
      lineMovingCpu = new Float32Array(lineMovingCap * 7);
    }
    const cpu = lineMovingCpu;
    let animating = false;
    let o = 0;
    for (let i = 0; i < lineMovingViews.length; i += 1) {
      const view = lineMovingViews[i];
      const rgb = view.broken ? lineBrokenRgb : lineColorRgb;
      if (lineViewAnimating(view, now, ms)) animating = true;
      for (let q = 0; q < view.quads; q += 1) {
        const head = view.headShown && q === view.activeCount;
        const alpha = head ? lineHeadAlpha : lineSegmentAlpha(view, q, now, ms);
        const c = head ? lineColorRgb : rgb;
        for (let v = 0; v < 6; v += 1) {
          const s = q * 18 + v * 3;
          cpu[o] = view.geom[s];
          cpu[o + 1] = view.geom[s + 1];
          cpu[o + 2] = view.geom[s + 2];
          cpu[o + 3] = c[0];
          cpu[o + 4] = c[1];
          cpu[o + 5] = c[2];
          cpu[o + 6] = alpha;
          o += 7;
        }
      }
    }
    lineMovingCount = total;
    gl.bindBuffer(gl.ARRAY_BUFFER, lineMovingBuf);
    if (lineMovingGlCap !== lineMovingCap) {
      gl.bufferData(gl.ARRAY_BUFFER, lineMovingCap * 28, gl.DYNAMIC_DRAW);
      lineMovingGlCap = lineMovingCap;
    }
    if (total > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, cpu.subarray(0, total * 7));
    movingDirty = false;
    lineAnimating = animating;
    if (animating && ready && typeof requestFrame === "function") requestFrame();
  }

  // ---- Score and bank rows. The renderer reads the game's cubicBezierEase at call time (as it reads CONFIG),
  // so the CSS keyframe curves are the same functions: ease-out is cubic-bezier(0, 0, 0.58, 1), ease is
  // cubic-bezier(0.25, 0.1, 0.25, 1).
  function updateScoreColors() {
    scoreRgb = webglHexToRgb(validHexColor(CONFIG.scoreColor, "#ffffff"));
    scoreFlashRgb = webglHexToRgb(validHexColor(CONFIG.scoreBankFlashColor, "#fdcf09"));
    rowFlashRgb = webglHexToRgb(validHexColor(CONFIG.bankRowPulseFlashColor, "#ffffff"));
  }

  // One color channel at glow weight t: the rest value at 0, the peak value at 1, linear between.
  function glowChannel(rest, peak, t) {
    return clamp(rest + (peak - rest) * t, 0, 1);
  }

  // One glyph quad: six vertices at scoreCpu[scoreWrite]. (x, y) is the center, hw and hh the half sizes.
  // Corners (x0,y0) (x1,y0) (x1,y1) (x0,y1) with the atlas uv of the glyph, as the letters are written.
  // angle turns the quad about its own center (radians). At 0 the corners are the axis-aligned ones.
  function putGlyph(x, y, z, hw, hh, uv, i, r, g, b, a, angle = 0) {
    const o = scoreWrite;
    const u0 = uv[i * 4], v0 = uv[i * 4 + 1], u1 = uv[i * 4 + 2], v1 = uv[i * 4 + 3];
    let x00, y00, x10, y10, x11, y11, x01, y01;
    if (angle === 0) {
      x00 = x - hw; y00 = y - hh; x10 = x + hw; y10 = y - hh;
      x11 = x + hw; y11 = y + hh; x01 = x - hw; y01 = y + hh;
    } else {
      const cs = Math.cos(angle), sn = Math.sin(angle);
      x00 = x - hw * cs + hh * sn; y00 = y - hw * sn - hh * cs;
      x10 = x + hw * cs + hh * sn; y10 = y + hw * sn - hh * cs;
      x11 = x + hw * cs - hh * sn; y11 = y + hw * sn + hh * cs;
      x01 = x - hw * cs - hh * sn; y01 = y - hw * sn + hh * cs;
    }
    scoreCpu[o] = x00; scoreCpu[o + 1] = y00; scoreCpu[o + 2] = z; scoreCpu[o + 3] = u0; scoreCpu[o + 4] = v0;
    scoreCpu[o + 5] = r; scoreCpu[o + 6] = g; scoreCpu[o + 7] = b; scoreCpu[o + 8] = a;
    scoreCpu[o + 9] = x10; scoreCpu[o + 10] = y10; scoreCpu[o + 11] = z; scoreCpu[o + 12] = u1; scoreCpu[o + 13] = v0;
    scoreCpu[o + 14] = r; scoreCpu[o + 15] = g; scoreCpu[o + 16] = b; scoreCpu[o + 17] = a;
    scoreCpu[o + 18] = x11; scoreCpu[o + 19] = y11; scoreCpu[o + 20] = z; scoreCpu[o + 21] = u1; scoreCpu[o + 22] = v1;
    scoreCpu[o + 23] = r; scoreCpu[o + 24] = g; scoreCpu[o + 25] = b; scoreCpu[o + 26] = a;
    scoreCpu[o + 27] = x00; scoreCpu[o + 28] = y00; scoreCpu[o + 29] = z; scoreCpu[o + 30] = u0; scoreCpu[o + 31] = v0;
    scoreCpu[o + 32] = r; scoreCpu[o + 33] = g; scoreCpu[o + 34] = b; scoreCpu[o + 35] = a;
    scoreCpu[o + 36] = x11; scoreCpu[o + 37] = y11; scoreCpu[o + 38] = z; scoreCpu[o + 39] = u1; scoreCpu[o + 40] = v1;
    scoreCpu[o + 41] = r; scoreCpu[o + 42] = g; scoreCpu[o + 43] = b; scoreCpu[o + 44] = a;
    scoreCpu[o + 45] = x01; scoreCpu[o + 46] = y01; scoreCpu[o + 47] = z; scoreCpu[o + 48] = u0; scoreCpu[o + 49] = v1;
    scoreCpu[o + 50] = r; scoreCpu[o + 51] = g; scoreCpu[o + 52] = b; scoreCpu[o + 53] = a;
    scoreWrite += 54;
  }

  // The advance of a run of text at `size` px (no spacing: the CSS score and rows use none).
  function measureRun(str, atlas, size) {
    const metrics = atlas.metrics;
    const s = size / WEBGL_ATLAS_SIZE_PX;
    let total = 0;
    for (let k = 0; k < str.length; k += 1) total += metrics.adv[webglGlyphIndex(str.charAt(k))] * s;
    return total;
  }

  // Writes a run of glyphs from x, on the line centered at cy. `scale` is applied around (pivotX, pivotY)
  // (a beat or a pulse). angle (radians) turns the run about (pivotX, pivotY) and each glyph about its own center.
  // Returns the run's unscaled advance.
  function writeRun(str, x, cy, z, size, scale, pivotX, pivotY, r, g, b, a, atlas, angle = 0) {
    const metrics = atlas.metrics;
    const uv = atlas.uv;
    const s = size / WEBGL_ATLAS_SIZE_PX;
    const hh = (metrics.ascent + metrics.descent) * s / 2 * scale;
    const turn = angle !== 0;
    const cs = turn ? Math.cos(angle) : 1, sn = turn ? Math.sin(angle) : 0;
    let cursor = x;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < str.length; k += 1) {
      const i = webglGlyphIndex(str.charAt(k));
      const adv = metrics.adv[i] * s;
      const gx = cursor + adv / 2;
      let px, py;
      if (turn) {
        const dx = gx - pivotX, dy = cy - pivotY;
        px = pivotX + scale * (dx * cs - dy * sn);
        py = pivotY + scale * (dx * sn + dy * cs);
      } else {
        px = pivotX + scale * (gx - pivotX);
        py = pivotY + scale * (cy - pivotY);
      }
      const hw = adv / 2 * scale;
      putGlyph(px, py, z, hw, hh, uv, i, r, g, b, a, angle);
      if (px - hw < minX) minX = px - hw;
      if (px + hw > maxX) maxX = px + hw;
      if (py - hh < minY) minY = py - hh;
      if (py + hh > maxY) maxY = py + hh;
      cursor += adv;
    }
    // Recorded for the tests (read-only, debugScoreRuns): the run's box and its scale.
    if (str.length > 0 && scoreRunCount < 128) {
      const o = scoreRunCount * 5;
      scoreRunBox[o] = minX;
      scoreRunBox[o + 1] = maxX;
      scoreRunBox[o + 2] = minY;
      scoreRunBox[o + 3] = maxY;
      scoreRunBox[o + 4] = scale;
      scoreRunCount += 1;
    }
    return cursor - x;
  }

  // A pulse's scale now: ease-out up to the peak over inMs, then ease back to 1 over outMs (as the CSS
  // keyframes). Returns 1 when there is no pulse or it is over.
  function pulseScaleAt(pulse, now) {
    if (!pulse) return 1;
    const el = now - pulse.start;
    if (el >= pulse.inMs + pulse.outMs) return 1;
    if (el < pulse.inMs) {
      return 1 + (pulse.peak - 1) * cubicBezierEase(0, 0, 0.58, 1, pulse.inMs > 0 ? el / pulse.inMs : 1);
    }
    return pulse.peak + (1 - pulse.peak) * cubicBezierEase(0.25, 0.1, 0.25, 1, (el - pulse.inMs) / pulse.outMs);
  }

  function pulseRunning(pulse, now) {
    return Boolean(pulse) && now - pulse.start < pulse.lifeMs;
  }

  // A pulse's color weight now (0 = rest, 1 = peak): ease-out up to the peak over inMs (as the scale), then a
  // fade back to rest over fadeMs that starts at the peak. Only a pulse with glow has a color weight.
  function pulseGlowAt(pulse, now) {
    if (!pulse || !pulse.glow) return 0;
    const el = now - pulse.start;
    if (el < pulse.inMs) return cubicBezierEase(0, 0, 0.58, 1, pulse.inMs > 0 ? el / pulse.inMs : 1);
    if (el >= pulse.inMs + pulse.fadeMs) return 0;
    return 1 - cubicBezierEase(0.25, 0.1, 0.25, 1, (el - pulse.inMs) / pulse.fadeMs);
  }

  // A private random generator for the worth's tilt (xorshift32), seeded once from the clock. It does not use
  // Math.random, so the gameplay random stream and the replays are not changed. Returns a number in [0, 1).
  let pulseTiltState = (Math.floor(performance.now() * 1000) | 0) || 0x9e3779b9;
  let pulseTiltSign = 0; // the last worth pulse's direction: -1, +1, or 0 before the first worth pulse (plan 043)
  function pulseTiltRandom() {
    let x = pulseTiltState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    pulseTiltState = x;
    return (x >>> 0) / 4294967296;
  }

  // Rebuilds the score number, the origin dot and the bank rows at time `now`. It runs when the text or a
  // beat or a pulse changed, and on every draw while a beat or a pulse runs. No allocation, no texture upload.
  function rebuildScore(now) {
    scoreDirty = false;
    scoreRunCount = 0;
    const atlas = atlasFor(CONFIG.scoreFontFamily, 700);
    scoreTex = atlas.tex;
    if (!scoreVisible) {
      scoreCount = 0;
      scoreNormalCount = 0;
      scoreStyleCount = 0;
      scoreStyleTex = null;
      dotCount = 0;
      scoreAnimating = false;
      return;
    }

    const size = Math.max(1, Number(CONFIG.scoreFontSize) || 32);
    const rowSize = Math.max(1, Number(CONFIG.bankRowsFontSize) || 18);
    const lineH = 1.15 * rowSize;
    const gap = Number(CONFIG.bankRowsGap) || 0;
    const rest = clamp(CONFIG.scoreBrightness, 0, 1);
    const rowAlpha = clamp(Number(CONFIG.bankRowsOpacity) || 0, 0, 1);
    const cx = Number(CONFIG.scoreOffsetX) || 0;
    const cz = Number(CONFIG.scoreOffsetZ) || 0;
    const cy = layoutInfo.worldHeight / 2 + (Number(CONFIG.scoreOffsetY) || 0) + size / 2;
    const originX = Number(CONFIG.scoreBankBeatOriginX) || 0;
    const originY = Number(CONFIG.scoreBankBeatOriginY) || 0;
    let animating = false;

    // The overall number's beat: scale and depth about its origin, and its color weight (yellow at the peak).
    // A beat with no resting brightness is skipped: its color weight stays 0.
    let beatScale = 1, beatDepth = 0, beatGlow = 0, beatFlash = 1;
    if (scoreBeat) {
      const el = now - scoreBeat.start;
      if (el >= scoreBeat.lifeMs) {
        scoreBeat = null;
      } else {
        animating = true;
        beatFlash = scoreBeat.flash;
        if (el < scoreBeat.inMs) {
          const e = cubicBezierEase(0, 0, 0.58, 1, scoreBeat.inMs > 0 ? el / scoreBeat.inMs : 1);
          beatScale = 1 + (scoreBeat.scale - 1) * e;
          beatDepth = scoreBeat.depth * e;
        } else if (el < scoreBeat.inMs + scoreBeat.outMs) {
          const e = cubicBezierEase(0.25, 0.1, 0.25, 1, (el - scoreBeat.inMs) / scoreBeat.outMs);
          beatScale = scoreBeat.scale + (1 - scoreBeat.scale) * e;
          beatDepth = scoreBeat.depth * (1 - e);
        }
        if (rest > 0) beatGlow = pulseGlowAt(scoreBeat, now);
      }
    }

    scoreBeatState[0] = beatScale;
    scoreBeatState[1] = beatDepth;
    scoreBeatState[2] = beatGlow;
    scoreBeatState[3] = scoreBeat ? now - scoreBeat.start : NaN;

    // Room for every glyph: the number, and per pair the equation (base, " × ", mult, " = ", worth).
    let glyphs = scoreVisible ? scoreText.length : 0;
    for (let k = 0; k < scoreRowPairs.length; k += 1) {
      const p = scoreRowPairs[k].parts;
      glyphs += p.base.length + 3 + p.mult.length + 3 + p.worth.length;
    }
    const need = glyphs * 54;
    if (need > scoreCpu.length) scoreCpu = new Float32Array(Math.max(need, scoreCpu.length * 2));

    scoreWrite = 0;
    const numberR = glowChannel(scoreRgb[0] * rest, scoreFlashRgb[0] * beatFlash, beatGlow);
    const numberG = glowChannel(scoreRgb[1] * rest, scoreFlashRgb[1] * beatFlash, beatGlow);
    const numberB = glowChannel(scoreRgb[2] * rest, scoreFlashRgb[2] * beatFlash, beatGlow);
    const numberWidth = measureRun(scoreText, atlas, size);
    writeRun(scoreText, cx - numberWidth / 2, cy, cz + beatDepth, size, beatScale,
      cx + originX, cy + originY, numberR, numberG, numberB, 1, atlas);

    // The bank rows: each pair is one equation row, the newest nearest the score. The rows sit
    // under the number's top edge and do not take the beat (they are siblings of the number in the DOM).
    const rowR = clamp(scoreRgb[0] * rest, 0, 1);
    const rowG = clamp(scoreRgb[1] * rest, 0, 1);
    const rowB = clamp(scoreRgb[2] * rest, 0, 1);
    const top = cy - size / 2;
    for (let k = 0; k < scoreRowPairs.length; k += 1) {
      const pair = scoreRowPairs[k];
      const p = pair.parts;
      const q = pair.pulses;
      const rowTop = top - k * (lineH + gap);
      const eqY = rowTop - 1.5 * lineH + (Number(CONFIG.bankRowsOffsetY) || 0);
      const wBase = measureRun(p.base, atlas, rowSize);
      const wMult = measureRun(p.mult, atlas, rowSize);
      const wWorth = measureRun(p.worth, atlas, rowSize);
      const wSep1 = measureRun(" × ", atlas, rowSize);
      const wSep2 = measureRun(" = ", atlas, rowSize);
      // Fixed slots (plan 037). A slot is its configured width in digit-widths. It grows only when a text is wider
      // than that piece has ever been for this pair, and never shrinks, so the row does not move back and forth.
      const zeroAdv = measureRun("0", atlas, rowSize);
      const pieceGap = Math.max(0, Number(CONFIG.bankRowsPieceGap) || 0);
      pair.maxW.base = Math.max(pair.maxW.base, wBase);
      pair.maxW.mult = Math.max(pair.maxW.mult, wMult);
      pair.maxW.worth = Math.max(pair.maxW.worth, wWorth);
      const slotBase = Math.max(Math.max(0, Number(CONFIG.bankRowsBaseSlotChars) || 0) * zeroAdv, pair.maxW.base);
      const slotMult = Math.max(Math.max(0, Number(CONFIG.bankRowsMultSlotChars) || 0) * zeroAdv, pair.maxW.mult);
      const slotWorth = Math.max(Math.max(0, Number(CONFIG.bankRowsWorthSlotChars) || 0) * zeroAdv, pair.maxW.worth);
      // The row is centered on cx. A grown slot pushes the pieces on either side out by half its growth.
      const total = slotBase + pieceGap + wSep1 + pieceGap + slotMult + pieceGap + wSep2 + pieceGap + slotWorth;
      const x0 = cx - total / 2;
      // Base: right-aligned in its slot.
      const baseX = x0 + slotBase - wBase;
      writeRun(p.base, baseX, eqY, cz, rowSize, 1, baseX, eqY, rowR, rowG, rowB, rowAlpha, atlas);
      // ×
      const sep1X = x0 + slotBase + pieceGap;
      writeRun(" × ", sep1X, eqY, cz, rowSize, 1, sep1X, eqY, rowR, rowG, rowB, rowAlpha, atlas);
      // Multiplier: centered in its slot. Its pulse scales about its own text center.
      const multStart = sep1X + wSep1 + pieceGap;
      const multX = multStart + (slotMult - wMult) / 2;
      const multScale = pulseScaleAt(q.mult, now);
      if (pulseRunning(q.mult, now)) animating = true;
      writeRun(p.mult, multX, eqY, cz, rowSize, multScale, multX + wMult / 2, eqY, rowR, rowG, rowB, rowAlpha, atlas);
      // =
      const sep2X = multStart + slotMult + pieceGap;
      writeRun(" = ", sep2X, eqY, cz, rowSize, 1, sep2X, eqY, rowR, rowG, rowB, rowAlpha, atlas);
      // Worth: right-aligned in its slot. Its pulse scales about its own text center.
      const worthStart = sep2X + wSep2 + pieceGap;
      const worthX = worthStart + slotWorth - wWorth;
      const worthScale = pulseScaleAt(q.worth, now);
      if (pulseRunning(q.worth, now)) animating = true;
      // The worth's glow: white at its peak, fading back to the row color (no glow while the score is unlit).
      const worthGlow = rest > 0 ? pulseGlowAt(q.worth, now) : 0;
      const worthR = glowChannel(rowR, rowFlashRgb[0], worthGlow);
      const worthG = glowChannel(rowG, rowFlashRgb[1], worthGlow);
      const worthB = glowChannel(rowB, rowFlashRgb[2], worthGlow);
      // The worth's style window (plan 041): for bankRowPulseStyleDuration after each worth pulse, the worth is drawn
      // in the street font and turned by its random tilt, centered on the normal worth's center. Its width never
      // feeds the slot. Outside the window the draw is the normal one.
      const worthPulse = q.worth;
      const styleOn = Boolean(worthPulse) && worthPulse.styleMs > 0 && now - worthPulse.start < worthPulse.styleMs;
      // The street-font worth is written after the normal text (plan 042), from pair.style, so it has its own texture.
      const st = pair.style;
      st.on = styleOn;
      if (styleOn) {
        animating = true; // keeps frames coming until the window ends, so the worth snaps back on time
        const styleAtlas = atlasFor(CONFIG.bankRowPulseStyleFontFamily || CONFIG.fontFamily, 400);
        const wStyle = measureRun(p.worth, styleAtlas, rowSize);
        const styleCx = worthX + wWorth / 2;
        st.x = styleCx - wStyle / 2;
        st.y = eqY;
        st.scale = worthScale;
        st.pivotX = styleCx;
        st.pivotY = eqY;
        st.r = worthR;
        st.g = worthG;
        st.b = worthB;
        st.a = rowAlpha;
        st.atlas = styleAtlas;
        st.angle = worthPulse.tiltRad;
      } else {
        writeRun(p.worth, worthX, eqY, cz, rowSize, worthScale, worthX + wWorth / 2, eqY, worthR, worthG, worthB, rowAlpha, atlas);
      }
    }

    // The street-font worths (plan 042): written after all the normal glyphs, so the normal range is first in the
    // buffer and the street range follows it. Each run uses the same family, so one texture serves them all.
    scoreNormalCount = scoreWrite / SCORE_FLOATS_PER_VERT;
    scoreStyleTex = null;
    for (let k = 0; k < scoreRowPairs.length; k += 1) {
      const pair = scoreRowPairs[k];
      const s = pair.style;
      if (!s.on) continue;
      writeRun(pair.parts.worth, s.x, s.y, cz, rowSize, s.scale, s.pivotX, s.pivotY, s.r, s.g, s.b, s.a, s.atlas, s.angle);
      if (!scoreStyleTex) scoreStyleTex = s.atlas.tex;
    }
    scoreStyleCount = scoreWrite / SCORE_FLOATS_PER_VERT - scoreNormalCount;

    // The origin dot: a 7 px green disc at the origin (the CSS dot is 7 px wide, border-radius 50%).
    dotCount = 0;
    if (scoreDebugDot) {
      const radius = 3.5;
      const dx = cx + originX, dy = cy + originY;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const order = [0, 1, 2, 0, 2, 3];
      for (let v = 0; v < 6; v += 1) {
        const c = corners[order[v]];
        dotCpu[v * 5] = dx + c[0] * radius;
        dotCpu[v * 5 + 1] = dy + c[1] * radius;
        dotCpu[v * 5 + 2] = cz;
        dotCpu[v * 5 + 3] = c[0];
        dotCpu[v * 5 + 4] = c[1];
      }
      dotCount = 6;
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dotCpu);
    }

    scoreCount = scoreWrite / SCORE_FLOATS_PER_VERT;
    gl.bindBuffer(gl.ARRAY_BUFFER, scoreBuf);
    if (scoreGlCap !== scoreCpu.length) {
      gl.bufferData(gl.ARRAY_BUFFER, scoreCpu.byteLength, gl.DYNAMIC_DRAW);
      scoreGlCap = scoreCpu.length;
    }
    if (scoreWrite > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, scoreCpu.subarray(0, scoreWrite));
    scoreAnimating = animating;
    // A beat or a pulse keeps the frames coming until it ends; after that the still screen draws nothing.
    if (animating && ready && typeof requestFrame === "function") requestFrame();
  }

  // Outline alpha per mode, from CONFIG: normal is straightLineOpacity, flash is keyOutlineFlashOpacity.
  function outlineAlphaFor(mode) {
    if (mode === "flash") return clamp(CONFIG.keyOutlineFlashOpacity, 0, 1);
    if (mode === "normal") return clamp(CONFIG.straightLineOpacity, 0, 1);
    return 0;
  }

  // Each ring is the key's box with a border of straightLineThickness inside it (box-sizing: border-box).
  // Its center is the resting center moved 0.5 px toward the player, along z only (CSS --pop-z: 0.5px).
  function rebuildOutlineVertices() {
    const t = Math.max(0.25, Number(CONFIG.straightLineThickness) || 1);
    outlineVertexData.fill(0);
    KEY_LETTERS.forEach((letter, index) => {
      const geometry = layoutGeometry ? layoutGeometry.get(letter) : null;
      if (!geometry) return;
      const m = geometry.hitModel;
      const W = m.halfWidth, H = m.halfHeight;
      const w = Math.max(0, W - t), h = Math.max(0, H - t);
      const cx = m.cx, cy = m.cy, cz = m.cz + 0.5;
      // A point at local (x, y) on the key's own plane (its axes u and v, through the resting center).
      const point = (x, y) => [cx + x * m.ux + y * m.vx, cy + x * m.uy + y * m.vy, cz + x * m.uz + y * m.vz];
      let o = index * OUTLINE_VERTS_PER_KEY * 4;
      const quad = (a, b, c, d) => {
        [a, b, c, a, c, d].forEach((p) => {
          outlineVertexData[o] = p[0];
          outlineVertexData[o + 1] = p[1];
          outlineVertexData[o + 2] = p[2];
          outlineVertexData[o + 3] = index;
          o += 4;
        });
      };
      quad(point(-W, H), point(W, H), point(W, h), point(-W, h));      // top
      quad(point(-W, -h), point(W, -h), point(W, -H), point(-W, -H));  // bottom
      quad(point(-W, h), point(-w, h), point(-w, -h), point(-W, -h));  // left
      quad(point(w, h), point(W, h), point(W, -h), point(w, -h));      // right
    });
    outlineDirty = true;
  }

  function uploadOutlines() {
    gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, outlineVertexData);
    outlineDirty = false;
  }

  function drawFrame() {
    if (frozenDirty) rebuildFrozenBuffer();
    if (movingDirty) assembleMovingBuffer(performance.now());
    if (outlineDirty && outlineBuf) uploadOutlines();
    if (scoreDirty) rebuildScore(performance.now());

    gl.viewport(0, 0, bw, bh);
    gl.clearColor(clearColor[0], clearColor[1], clearColor[2], clearColor[3]);
    gl.clearDepth(1);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    webglViewProjection(camYaw, camPitch, window.innerWidth, window.innerHeight, CONFIG.perspective, viewMatrix);

    // 1. The room: behind everything, so depth is off and it is blended over black.
    if (roomCount > 0) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(roomProg);
      gl.uniformMatrix4fv(uRoomViewProj, false, viewMatrix);
      gl.bindVertexArray(roomVao);
      gl.drawArrays(gl.TRIANGLES, 0, roomCount);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
    }

    // 2. The keys: opaque faces; they write depth for the glyphs and the word.
    if (layoutReady) {
      gl.useProgram(keyProg);
      gl.uniformMatrix4fv(uKeyViewProj, false, viewMatrix);
      gl.uniform3fv(uKeyOffsetLoc, keyOffsets);
      gl.uniform3fv(uKeyColorLoc, keyColors);
      gl.bindVertexArray(keyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 26 * 6);
    }

    // 2b. Clicked-key outlines: after the key faces. Depth is tested, so a popped key in front covers its
    // own resting outline; depth is not written. No fades: a ring is shown or it is not.
    let outlineShown = false;
    for (let i = 0; i < 26; i += 1) {
      if (outlineAlpha[i] > 0) { outlineShown = true; break; }
    }
    if (layoutReady && (outlineShown || warmingUp)) {
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(outlineProg);
      gl.uniformMatrix4fv(uOutlineViewProj, false, viewMatrix);
      gl.uniform1fv(uOutlineAlphaLoc, outlineAlpha);
      gl.uniform3f(uOutlineRgbLoc, lineColorRgb[0], lineColorRgb[1], lineColorRgb[2]);
      gl.bindVertexArray(outlineVao);
      gl.drawArrays(gl.TRIANGLES, 0, 26 * OUTLINE_VERTS_PER_KEY);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 3. Letters and the word: blended glyphs, tested against the keys, not written.
    if (layoutReady && atlasCurrent) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(textProg);
      gl.uniformMatrix4fv(uTextViewProj, false, viewMatrix);
      gl.uniform3fv(uTextOffsetLoc, keyOffsets);
      gl.uniform3fv(uTextColorLoc, keyTextColors);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, atlasCurrent.tex);
      gl.uniform1i(uAtlasLoc, 0);
      if (letterCount > 0) {
        gl.bindVertexArray(letterVao);
        gl.drawArrays(gl.TRIANGLES, 0, letterCount);
      }
      if (wordCount > 0) {
        gl.bindVertexArray(wordVao);
        gl.drawArrays(gl.TRIANGLES, 0, wordCount);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 3b. Aim lines: after the keys and letters. Depth is tested against the keys but not written, so lines
    // never hide each other; the later ones blend over the earlier ones (the moving line and the head last).
    if (lineFrozenCount > 0 || lineMovingCount > 0) {
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(roomProg);
      gl.uniformMatrix4fv(uRoomViewProj, false, viewMatrix);
      if (lineFrozenCount > 0) {
        gl.bindVertexArray(lineFrozenVao);
        gl.drawArrays(gl.TRIANGLES, 0, lineFrozenCount);
      }
      if (lineMovingCount > 0) {
        gl.bindVertexArray(lineMovingVao);
        gl.drawArrays(gl.TRIANGLES, 0, lineMovingCount);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 3c. The score number, the bank rows and the origin dot: after the keys and letters. Depth is tested
    // (keys in front cover them) and not written; blended, so the glyphs' alpha shows.
    if (scoreVisible && (scoreCount > 0 || dotCount > 0)) {
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      if (scoreCount > 0 && scoreTex) {
        gl.useProgram(scoreProg);
        gl.uniformMatrix4fv(uScoreViewProj, false, viewMatrix);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(uScoreAtlas, 0);
        gl.bindVertexArray(scoreVao);
        if (scoreNormalCount > 0) {
          gl.bindTexture(gl.TEXTURE_2D, scoreTex);
          gl.drawArrays(gl.TRIANGLES, 0, scoreNormalCount);
        }
        // The worth's street font (plan 042): its own atlas texture, for its own range of the buffer.
        if (scoreStyleCount > 0 && scoreStyleTex) {
          gl.bindTexture(gl.TEXTURE_2D, scoreStyleTex);
          gl.drawArrays(gl.TRIANGLES, scoreNormalCount, scoreStyleCount);
        }
      }
      if (dotCount > 0) {
        gl.useProgram(dotProg);
        gl.uniformMatrix4fv(uDotViewProj, false, viewMatrix);
        gl.uniform3f(uDotRgb, 0, 1, 0);
        gl.bindVertexArray(dotVao);
        gl.drawArrays(gl.TRIANGLES, 0, dotCount);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 4. The crosshair inverts whatever is behind it: white through ONE_MINUS_DST_COLOR is 1 - behind.
    const radiusPx = (WEBGL_CROSS_DIAMETER_CSS_PX / 2) * dpr;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ZERO);
    gl.useProgram(crossProg);
    gl.uniform2f(uCrossHalf, 2 * radiusPx / bw, 2 * radiusPx / bh);
    gl.bindVertexArray(crossVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
  }

  // Build everything once, now. The first frame happens later, when the game asks for it.
  buildGlResources();
  resizeCanvas();
  updateKeyColors();
  updateLineColors();
  updateScoreColors();
  rebuildAtlases();
  uploadRoom();
  const fontsReady = requestFontLoad();

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    atlases.clear();
    buildGlResources();
    uploadKeyVertices();
    uploadRoom();
    updateKeyColors();
    updateLineColors();
    rebuildAtlases();
    // The line buffers are new: rebuild them all from the line states.
    allLineViews.forEach((view) => { view.frozenStale = true; });
    frozenDirty = true;
    movingDirty = true;
    outlineDirty = true;
    scoreDirty = true;
    markDirty();
  });
  window.addEventListener("resize", () => {
    resizeCanvas();
    markDirty();
  });

  ready = true;

  const renderer = {
    kind: "webgl",
    canvas,
    gl,
    fontsReady,

    setCamera(yaw, pitch) {
      if (camYaw === yaw && camPitch === pitch) return;
      camYaw = yaw;
      camPitch = pitch;
      markDirty();
    },

    applyConfig() {
      updateKeyColors();
      updateLineColors();
      if (CONFIG.fontFamily !== atlasFamily) {
        requestFontLoad();
        rebuildAtlases();
      }
      // Line geometry depends on the shell radius, the thickness and the segment size: recompute it.
      const now = performance.now();
      allLineViews.forEach((view) => {
        view.frozenStale = true;
        if (view.state === LINE_FROZEN) frozenDirty = true;
        if (view.state === LINE_MOVING && refreshMovingRibbon(view, now)) movingDirty = true;
      });
      if (lineMovingCount > 0) movingDirty = true;
      // The score and the rows depend on their CONFIG values, and so do the outline rings.
      updateScoreColors();
      scoreDirty = true;
      // The outline ring depends on the thickness and the alpha of each mode.
      outlineDirty = true;
      for (let i = 0; i < 26; i += 1) outlineAlpha[i] = outlineAlphaFor(outlineModes[i]);
      rebuildOutlineVertices();
      markDirty();
    },

    // Builds the key faces from the game's hit model (the same geometry the hit test uses).
    // `computed` is computeKeyLayout's result: its wordHeight sets the word size.
    setLayout(geometryByLetter, computed) {
      KEY_LETTERS.forEach((letter, index) => {
        const geometry = geometryByLetter.get(letter);
        const base = index * 24;
        if (!geometry) {
          keyVertexData.fill(0, base, base + 24);
          return;
        }
        const m = geometry.hitModel;
        keyNormals.set([m.nx, m.ny, m.nz], index * 3);
        const c = [m.cx, m.cy, m.cz];
        const hu = [m.ux * m.halfWidth, m.uy * m.halfWidth, m.uz * m.halfWidth];
        const hv = [m.vx * m.halfHeight, m.vy * m.halfHeight, m.vz * m.halfHeight];
        const corner = (sx, sy) => [c[0] + sx * hu[0] + sy * hv[0], c[1] + sx * hu[1] + sy * hv[1], c[2] + sx * hu[2] + sy * hv[2]];
        const p0 = corner(-1, -1), p1 = corner(1, -1), p2 = corner(1, 1), p3 = corner(-1, 1);
        const order = [p0, p1, p2, p0, p2, p3];
        order.forEach((p, v) => {
          const o = base + v * 4;
          keyVertexData[o] = p[0];
          keyVertexData[o + 1] = p[1];
          keyVertexData[o + 2] = p[2];
          keyVertexData[o + 3] = index;
        });
      });
      layoutGeometry = geometryByLetter;
      rebuildOutlineVertices();
      scoreDirty = true;
      if (computed) {
        layoutInfo = { wordHeight: computed.wordHeight, worldHeight: computed.worldHeight };
      }
      // The letters are 18 px, or 14 px at 720 px wide and below (style.css, .key and .key::after).
      letterSizePx = window.innerWidth <= 720 ? 14 : 18;
      layoutReady = true;
      if (gl && keyBuf) {
        uploadKeyVertices();
        rebuildLetters();
        rebuildWord();
      }
      markDirty();
    },

    setKeyState(letter, state) {
      const index = indexOf(letter);
      if (index < 0 || keyStates[index] === state) return;
      keyStates[index] = state;
      updateKeyColors();
      markDirty();
    },

    setKeyFlash(letter, on) {
      const index = indexOf(letter);
      if (index < 0 || keyFlashed[index] === Boolean(on)) return;
      keyFlashed[index] = Boolean(on);
      updateKeyColors();
      markDirty();
    },

    setKeyPop(letter, distance) {
      const index = indexOf(letter);
      if (index < 0) return;
      const amount = Math.max(0, Number(distance) || 0);
      const nx = keyNormals[index * 3] * amount;
      const ny = keyNormals[index * 3 + 1] * amount;
      const nz = keyNormals[index * 3 + 2] * amount;
      const o = index * 3;
      if (keyOffsets[o] === nx && keyOffsets[o + 1] === ny && keyOffsets[o + 2] === nz) return;
      keyOffsets[o] = nx;
      keyOffsets[o + 1] = ny;
      keyOffsets[o + 2] = nz;
      markDirty();
    },

    // The word is drawn, and it is also read by screen readers through the aria-live element.
    setWord(typed, remaining) {
      live.textContent = `${typed}${remaining}`;
      wordTyped = typed;
      wordRemaining = remaining;
      rebuildWord();
      markDirty();
    },

    // Room: rebuilt from CONFIG when the shape, the size or the visibility changes.
    rebuildEnvironment() {
      if (!gl || lost) return;
      uploadRoom();
      markDirty();
    },

    // Clicked-key outline: "none", "normal" or "flash". It appears and goes at once (no fade).
    setKeyOutline(letter, mode) {
      const index = indexOf(letter);
      if (index < 0 || outlineModes[index] === mode) return;
      outlineModes[index] = mode;
      outlineAlpha[index] = outlineAlphaFor(mode);
      markDirty();
    },
    // ---- Score and bank rows (plan 034 step 8). The game's calls.
    setScoreText(text) {
      const next = String(text);
      if (next === scoreText) return;
      scoreText = next;
      scoreDirty = true;
      markDirty();
    },

    setScoreVisible(on) {
      const next = Boolean(on);
      if (next === scoreVisible) return;
      scoreVisible = next;
      scoreDirty = true;
      markDirty();
    },

    showDebugOriginDot(on) {
      const next = Boolean(on);
      if (next === scoreDebugDot) return;
      scoreDebugDot = next;
      scoreDirty = true;
      markDirty();
    },

    // The overall number's beat, as triggerScoreBankBeat's keyframes: out over the in duration (ease-out),
    // back over the out duration (ease). Its color goes to scoreBankFlashColor at the peak and fades back to
    // rest over scoreBankFlashFadeDuration. A new beat restarts from rest.
    playScoreBeat() {
      if (!CONFIG.scoreEnabled) {
        renderer.resetScoreBeat(true);
        return;
      }
      const inMs = Math.max(0, Number(CONFIG.scoreBankBeatInDuration) || 0) * 1000;
      const outMs = Math.max(0, Number(CONFIG.scoreBankBeatOutDuration) || 0) * 1000;
      const fadeMs = Math.max(0, Number(CONFIG.scoreBankFlashFadeDuration) || 0) * 1000;
      scoreBeat = null;
      if (inMs + Math.max(outMs, fadeMs) <= 0) {
        scoreDirty = true;
        markDirty();
        return;
      }
      scoreBeat = {
        start: performance.now(),
        inMs,
        outMs,
        fadeMs,
        lifeMs: inMs + Math.max(outMs, fadeMs),
        depth: Number(CONFIG.scoreBankBeatDepth) || 0,
        scale: Math.max(0.01, Number(CONFIG.scoreBankBeatScale) || 1),
        flash: Math.max(0, Number(CONFIG.scoreBankFlashBrightness) || 0),
        glow: true
      };
      scoreDirty = true;
      markDirty();
    },

    resetScoreBeat() {
      scoreBeat = null;
      scoreDirty = true;
      markDirty();
    },

    // A new pair of rows is the newest: it goes nearest the score.
    createRowPair() {
      const handle = {
        parts: { base: "", baseFull: "", mult: "", worth: "" },
        pulses: { base: null, mult: null, worth: null },
        maxW: { base: 0, mult: 0, worth: 0 },
        style: { on: false, x: 0, y: 0, scale: 1, pivotX: 0, pivotY: 0, r: 0, g: 0, b: 0, a: 0, atlas: null, angle: 0 }
      };
      scoreRowPairs.unshift(handle);
      scoreDirty = true;
      markDirty();
      return handle;
    },

    setRowPart(handle, part, text) {
      if (!handle || !Object.prototype.hasOwnProperty.call(handle.parts, part)) return;
      const next = String(text);
      if (handle.parts[part] === next) return;
      handle.parts[part] = next;
      scoreDirty = true;
      markDirty();
    },

    // A row part's pulse: it scales about its own center; a new pulse restarts it. The worth also glows
    // (bankRowPulseFlashColor at the peak, fading back over bankRowPulseFlashFadeDuration); the multiplier does not.
    pulseRowPart(handle, part) {
      if (!handle || !Object.prototype.hasOwnProperty.call(handle.pulses, part)) return;
      const inMs = Math.max(0, Number(CONFIG.bankRowPulseInDuration) || 0) * 1000;
      const outMs = Math.max(0, Number(CONFIG.bankRowPulseOutDuration) || 0) * 1000;
      const glow = part === "worth";
      const fadeMs = glow ? Math.max(0, Number(CONFIG.bankRowPulseFlashFadeDuration) || 0) * 1000 : 0;
      // The worth also carries its style window (plan 041): the font swap and the random tilt for styleMs.
      const styleMs = glow ? Math.max(0, Number(CONFIG.bankRowPulseStyleDuration) || 0) * 1000 : 0;
      // The worth's tilt (plan 043): a magnitude between the minimum and the maximum, and a direction that flips
      // from the previous worth pulse with bankRowPulseStyleTiltFlipChance. The two draws keep a fixed order.
      let tiltRad = 0;
      const tiltMax = glow ? clamp(Number(CONFIG.bankRowPulseStyleTiltDegrees) || 0, 0, 90) : 0;
      if (tiltMax > 0) {
        const tiltMin = clamp(Number(CONFIG.bankRowPulseStyleTiltMinDegrees) || 0, 0, tiltMax);
        const flipRaw = Number(CONFIG.bankRowPulseStyleTiltFlipChance);
        const flip = Number.isFinite(flipRaw) ? clamp(flipRaw, 0, 1) : 0.7;
        const magnitude = tiltMin + pulseTiltRandom() * (tiltMax - tiltMin);
        let sign;
        if (pulseTiltSign === 0) sign = pulseTiltRandom() < 0.5 ? -1 : 1;
        else sign = pulseTiltRandom() < flip ? -pulseTiltSign : pulseTiltSign;
        pulseTiltSign = sign;
        tiltRad = sign * magnitude * Math.PI / 180;
      }
      if (inMs + Math.max(outMs, fadeMs) <= 0 && styleMs <= 0) return;
      handle.pulses[part] = {
        start: performance.now(),
        inMs,
        outMs,
        fadeMs,
        lifeMs: Math.max(inMs + Math.max(outMs, fadeMs), styleMs),
        peak: Math.max(0.01, Number(CONFIG.bankRowPulseScale) || 1),
        glow,
        styleMs,
        tiltRad
      };
      scoreDirty = true;
      markDirty();
    },

    // The pair is removed at once: the pairs above it move down with no animation.
    removeRowPair(handle) {
      const index = scoreRowPairs.indexOf(handle);
      if (index < 0) return;
      scoreRowPairs.splice(index, 1);
      scoreDirty = true;
      markDirty();
    },
    // ---- Aim lines (plan 034 step 6). The game's calls.
    attachLine(group, segmentCount) {
      if (lineViewOf.has(group)) return;
      const view = newLineView(group, segmentCount);
      lineViewOf.set(group, view);
      allLineViews.push(view);
    },

    detachLine(group) {
      const view = lineViewOf.get(group);
      if (!view) return;
      if (view.state === LINE_FROZEN) frozenDirty = true;
      if (view.state === LINE_MOVING) movingDirty = true;
      lineViewOf.delete(group);
      const index = allLineViews.indexOf(view);
      if (index >= 0) allLineViews.splice(index, 1);
      markDirty();
    },

    // Clears the moving line. A frozen line stays frozen: the game calls this when it freezes a line.
    clearLine(group) {
      const view = lineViewOf.get(group);
      if (!view) return;
      const wasVisible = view.state === LINE_MOVING && view.quads > 0;
      if (view.state === LINE_MOVING) view.state = LINE_NONE;
      view.quads = 0;
      view.activeCount = 0;
      view.headShown = false;
      view.broken = false;
      view.births.fill(NaN);
      view.fadeStart = NaN;
      if (wasVisible) {
        movingDirty = true;
        markDirty();
      }
    },

    setLineBroken(group, broken) {
      const view = lineViewOf.get(group);
      if (!view || view.broken === Boolean(broken)) return;
      view.broken = Boolean(broken);
      if (view.state === LINE_MOVING && view.quads > 0) {
        movingDirty = true;
        markDirty();
      }
    },

    // A broken line fades from the alpha each segment has now, to 0, over straightLineFadeDuration.
    // Like the CSS transition reversing: a segment at alpha a goes to 0 over D * a / straightLineOpacity,
    // so a segment that was still fading in leaves at the same speed, and a steady one takes the full D.
    fadeLine(group) {
      const view = lineViewOf.get(group);
      if (!view || view.state !== LINE_MOVING || view.activeCount === 0) return;
      if (view.fadeStart === view.fadeStart) return;
      const now = performance.now();
      const ms = lineFadeMs();
      const base = lineBaseAlpha;
      view.fadeCount = view.activeCount;
      for (let i = 0; i < view.activeCount; i += 1) {
        const a = lineFadeInAlpha(view, i, now, ms);
        view.fadeFrom[i] = a;
        view.fadeDur[i] = base > 0 ? ms * (a / base) : ms;
      }
      view.fadeStart = now;
      movingDirty = true;
      markDirty();
    },

    // The visible part of the line, from fromT to toT of its yaw/pitch path. A frozen line that is drawn
    // is taken out of the frozen buffer first, so it is never in both.
    drawLineRange(group, fromT, toT, broken, showHead) {
      const view = lineViewOf.get(group);
      if (!view) return;
      const now = performance.now();
      if (view.state === LINE_FROZEN) {
        view.state = LINE_NONE;
        frozenDirty = true;
      }
      const wasMoving = view.state === LINE_MOVING;
      view.fromT = Number(fromT) || 0;
      view.toT = Number(toT) || 0;
      view.showHead = Boolean(showHead);
      const previousBroken = view.broken;
      view.broken = Boolean(broken);
      const changed = refreshMovingRibbon(view, now);
      if (view.quads === 0) {
        // A speck draws nothing.
        view.state = LINE_NONE;
        if (wasMoving) {
          movingDirty = true;
          markDirty();
        }
        return;
      }
      view.state = LINE_MOVING;
      if (changed || !wasMoving || previousBroken !== view.broken) {
        movingDirty = true;
        markDirty();
      }
    },

    // Frozen lines need no shell fit or plane: every line with geometry is frozen.
    freezeLine(group) {
      const view = lineViewOf.get(group);
      if (!view || !arcGroupHasGeometry(group)) return false;
      if (view.state !== LINE_FROZEN) {
        view.state = LINE_FROZEN;
        movingDirty = true;
      }
      view.frozenStale = true;
      frozenDirty = true;
      markDirty();
      return true;
    },

    unfreezeLine(group) {
      const view = lineViewOf.get(group);
      if (!view || view.state !== LINE_FROZEN) return;
      view.state = LINE_NONE;
      frozenDirty = true;
      markDirty();
    },

    // Read-only, for tests: the score's runs as of the last rebuild (box and scale, in world px; the number
    // first, then per pair: base, " × ", mult, " = ", worth; empty runs are not listed), and the beat.
    debugScoreRuns() {
      const runs = [];
      for (let k = 0; k < scoreRunCount; k += 1) {
        const o = k * 5;
        runs.push([scoreRunBox[o], scoreRunBox[o + 1], scoreRunBox[o + 2], scoreRunBox[o + 3], scoreRunBox[o + 4]]);
      }
      return {
        runs,
        beat: { scale: scoreBeatState[0], depth: scoreBeatState[1], glow: scoreBeatState[2], elapsed: scoreBeatState[3] }
      };
    },

    // Read-only, for tests: which lines are in each buffer as of the last draw.
    debugLineBuffers() {
      return {
        frozen: lineFrozenViews.map((view) => view.group),
        moving: lineMovingViews.map((view) => view.group),
        frozenVertices: lineFrozenCount,
        movingVertices: lineMovingCount
      };
    },

    // Read-only, for tests: the moving ribbon's positions for a line, as drawn at the last assembly.
    debugLineRibbon(group) {
      const view = lineViewOf.get(group);
      if (!view) return null;
      if (view.state === LINE_FROZEN) {
        // A frozen line: its cached whole-line ribbon (7 floats per vertex in frozenData).
        if (view.frozenStale) computeFrozenData(view);
        const positions = [];
        for (let q = 0; q < view.frozenQuads; q += 1) {
          for (let v = 0; v < 6; v += 1) {
            const d = q * 42 + v * 7;
            positions.push(view.frozenData[d], view.frozenData[d + 1], view.frozenData[d + 2]);
          }
        }
        return { quads: view.frozenQuads, activeCount: view.frozenQuads, headShown: false, positions, frozen: true };
      }
      return {
        quads: view.quads,
        activeCount: view.activeCount,
        headShown: view.headShown,
        positions: Array.from(view.geom.subarray(0, view.quads * 18)),
        frozen: false
      };
    },

    // Post-load warm-up (plan 048). Draws the whole scene, including the passes the game skips at load (the outline
    // and the aim lines), with invisible dummy data, for CONFIG.loadingWarmupSeconds, then reads one pixel so the
    // CPU waits until the GPU has finished. Resolves when done.
    warmUp() {
      return new Promise((resolve) => {
        if (lost) {
          resolve();
          return;
        }
        // Frame 1: a normal draw. It clears the pending rebuilds, so the dummy frames never meet one.
        drawFrame();
        const savedFrozenCount = lineFrozenCount;
        const savedMovingCount = lineMovingCount;
        const savedAlpha = outlineAlpha.slice();
        const warmSeconds = Math.max(0, Number(CONFIG.loadingWarmupSeconds) || 0);
        // One 6-vertex triangle: position 0, color 0, alpha 0, so it is invisible.
        const dummy = new Float32Array(42);
        const finish = () => {
          lineFrozenCount = savedFrozenCount;
          lineMovingCount = savedMovingCount;
          outlineAlpha.set(savedAlpha);
          // The next real draw writes the real data over the dummy bytes.
          frozenDirty = true;
          movingDirty = true;
          outlineDirty = true;
          markDirty();
          // GPU sync: this read waits until the GPU has finished the queued work.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
          resolve();
        };
        if (warmSeconds === 0) {
          finish();
          return;
        }
        let startedAt = null;
        const dummyFrame = () => {
          if (lost) {
            finish();
            return;
          }
          if (startedAt === null) startedAt = performance.now();
          gl.bindBuffer(gl.ARRAY_BUFFER, lineFrozenBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, dummy);
          gl.bindBuffer(gl.ARRAY_BUFFER, lineMovingBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, dummy);
          lineFrozenCount = 6;
          lineMovingCount = 6;
          outlineAlpha.fill(0);
          warmingUp = true;
          drawFrame();
          warmingUp = false;
          if (performance.now() - startedAt >= warmSeconds * 1000) {
            finish();
            return;
          }
          requestAnimationFrame(dummyFrame);
        };
        requestAnimationFrame(dummyFrame);
      });
    },

    // Draws only when something changed. A still screen draws nothing.
    draw() {
      if (lost) return;
      // While a fade runs, the moving buffer is rebuilt every draw; one more rebuild follows the last
      // fade, so its final alpha is written.
      if (lineAnimating) movingDirty = true;
      if (scoreAnimating) scoreDirty = true;
      if (!dirty && !frozenDirty && !movingDirty && !scoreDirty) return;
      dirty = false;
      drawFrame();
    }
  };

  return renderer;
}
