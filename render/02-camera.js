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

