function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function positiveNumber(value, fallback, minimum = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return Math.max(minimum, fallback);
  return Math.max(minimum, numeric);
}

function boundedInteger(value, fallback, min, max) {
  const numeric = Math.floor(Number(value));
  if (!Number.isFinite(numeric)) return clamp(fallback, min, max);
  return clamp(numeric, min, max);
}

function validHexColor(value, fallback = "#ff0000") {
  const color = String(value ?? "").trim();
  return /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(color) ? color : fallback;
}

function setEnvironmentShape(shape) {
  const normalized = String(shape || "").toLowerCase();
  if (normalized !== "box" && normalized !== "sphere") {
    return CONFIG.environmentShape;
  }

  CONFIG.environmentShape = normalized;
  renderer.rebuildEnvironment();
  return CONFIG.environmentShape;
}

window.setAimTyperEnvironment = setEnvironmentShape;

function currentWord() {
  return words[currentIndex];
}

function degreesToRadians(degrees) {
  return degrees * Math.PI / 180;
}

function localNormalFromWarp(pitchDegrees, yawDegrees) {
  // The key transform is: translate(...) rotateX(pitch) rotateY(yaw).
  // CSS applies the rightmost rotation first, so a local +Z face normal is
  // rotated by Y, then by X. This mirrors the existing visual orientation.
  const pitch = degreesToRadians(pitchDegrees);
  const yaw = degreesToRadians(yawDegrees);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);

  return {
    x: sinYaw,
    y: -sinPitch * cosYaw,
    z: cosPitch * cosYaw
  };
}

function computeKeyLayout(viewportWidth) {
  const small = viewportWidth <= 720;
  const scenePadding = small ? 8 : 18;
  const gap = small ? 4 : 6;
  const keyHeight = small ? 50 : 60;
  const wordGap = small ? 32 : 48;
  const worldWidth = Math.min(820, Math.max(0, viewportWidth - scenePadding * 2));
  const wordHeight = Math.min(54, Math.max(28, viewportWidth * 0.04));
  const rows = [
    { letters: "qwertyuiop", padding: 0 },
    { letters: "asdfghjkl", padding: 0.0475 * worldWidth },
    { letters: "zxcvbnm", padding: 0.1425 * worldWidth }
  ];
  const keyboardHeight = keyHeight * 3 + gap * 2;
  const worldHeight = wordHeight + wordGap + keyboardHeight;
  const keyboardCenterY = worldHeight / 2 - keyboardHeight / 2;
  const halfWidth = worldWidth / 2 || 1;
  const halfHeight = keyboardHeight / 2 || 1;
  const keys = new Map();

  rows.forEach((row, rowIndex) => {
    const count = row.letters.length;
    const keyWidth = Math.max(0, (worldWidth - row.padding * 2 - gap * (count - 1)) / count);
    [...row.letters].forEach((letter, index) => {
      const cx = -worldWidth / 2 + row.padding + index * (keyWidth + gap) + keyWidth / 2;
      const cy = keyboardCenterY + (rowIndex - 1) * (keyHeight + gap);
      const nx = clamp(cx / halfWidth, -1, 1);
      const ny = clamp((cy - keyboardCenterY) / halfHeight, -1, 1);
      const yaw = -nx * CONFIG.horizontalWarp;
      const pitch = ny * CONFIG.verticalWarp;
      const warpZ =
        Math.pow(Math.abs(nx), CONFIG.curvePower) * CONFIG.horizontalDepth +
        Math.pow(Math.abs(ny), CONFIG.curvePower) * CONFIG.verticalDepth;
      const normal = localNormalFromWarp(pitch, yaw);
      const sinYaw = Math.sin(degreesToRadians(yaw));
      const cosYaw = Math.cos(degreesToRadians(yaw));
      const sinPitch = Math.sin(degreesToRadians(pitch));
      const cosPitch = Math.cos(degreesToRadians(pitch));
      keys.set(letter, {
        warpZ,
        pitch,
        yaw,
        normalX: normal.x,
        normalY: normal.y,
        normalZ: normal.z,
        hitModel: {
          cx,
          cy,
          cz: warpZ,
          ux: cosYaw,
          uy: sinYaw * sinPitch,
          uz: -sinYaw * cosPitch,
          vx: 0,
          vy: cosPitch,
          vz: sinPitch,
          nx: normal.x,
          ny: normal.y,
          nz: normal.z,
          halfWidth: keyWidth / 2,
          halfHeight: keyHeight / 2
        }
      });
    });
  });

  return { keys, worldWidth, worldHeight, wordHeight, keyboardHeight };
}

