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

