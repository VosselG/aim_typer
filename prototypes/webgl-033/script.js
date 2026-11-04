// WebGL prototype for plan 033: a throwaway measurement page, not the game.
// Blocks from plan 033 sections 3.2, 3.3 and 3.6 are included unchanged.

const WORLD_WIDTH = 820, GAP = 6, KEY_HEIGHT = 60;
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const ROW_PADDING = [0, 0.0475 * WORLD_WIDTH, 0.1425 * WORLD_WIDTH];

function buildKeys(viewportWidth) {
  const wordHeight = Math.min(54, Math.max(28, viewportWidth * 0.04));
  const worldHeight = wordHeight + 48 + KEY_HEIGHT * 3 + GAP * 2;
  const keyboardCenterY = worldHeight / 2 - (KEY_HEIGHT * 3 + GAP * 2) / 2;
  const keyboardHalfHeight = (KEY_HEIGHT * 3 + GAP * 2) / 2;
  const toRad = Math.PI / 180;
  const keys = [];
  ROWS.forEach((row, rowIndex) => {
    const pad = ROW_PADDING[rowIndex];
    const keyWidth = (WORLD_WIDTH - pad * 2 - GAP * (row.length - 1)) / row.length;
    [...row].forEach((letter, i) => {
      const cx = -WORLD_WIDTH / 2 + pad + i * (keyWidth + GAP) + keyWidth / 2;
      const cy = keyboardCenterY + (rowIndex - 1) * (KEY_HEIGHT + GAP);
      const nx = Math.max(-1, Math.min(1, cx / (WORLD_WIDTH / 2)));
      const ny = Math.max(-1, Math.min(1, (cy - keyboardCenterY) / keyboardHalfHeight));
      const yaw = -nx * 25 * toRad, pitch = ny * 5 * toRad;
      const cz = Math.pow(Math.abs(nx), 1.7) * 64 + Math.pow(Math.abs(ny), 1.7) * 10;
      const sinY = Math.sin(yaw), cosY = Math.cos(yaw), sinP = Math.sin(pitch), cosP = Math.cos(pitch);
      keys.push({
        letter, cx, cy, cz, halfWidth: keyWidth / 2, halfHeight: KEY_HEIGHT / 2,
        u: [cosY, sinY * sinP, -sinY * cosP],      // across the key face
        v: [0, cosP, sinP],                        // down the key face
        n: [sinY, -sinP * cosY, cosP * cosY]       // outward normal; pop moves along this
      });
    });
  });
  return { keys, wordHeight, worldHeight };
}

function viewRotation(yawDeg, pitchDeg) {
  const y = yawDeg * Math.PI / 180, p = -pitchDeg * Math.PI / 180;
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
  // Rows of Rx(-pitch) * Ry(yaw).
  return [
    [cy, 0, sy],
    [sp * sy, cp, -sp * cy],
    [-cp * sy, sp, cp * cy]
  ];
}

// Column-major matrix: world position -> clip space.
function viewProjection(yawDeg, pitchDeg, width, height) {
  const r = viewRotation(yawDeg, pitchDeg);
  const f = 600, near = 5, far = 6000;
  const fx = f / (width / 2), fy = -f / (height / 2); // y is down in world, up in clip
  const a = -(far + near) / (far - near), b = -2 * far * near / (far - near);
  const m = [
    fx * r[0][0], fy * r[1][0], a * r[2][0], -r[2][0],
    fx * r[0][1], fy * r[1][1], a * r[2][1], -r[2][1],
    fx * r[0][2], fy * r[1][2], a * r[2][2], -r[2][2],
    0, 0, 0, 0
  ];
  // Move the pivot (0, 0, 600) to the origin before rotating.
  for (let i = 0; i < 3; i += 1) m[12 + i] = -600 * m[8 + i];
  m[12 + 2] += b;
  m[15] = -600 * m[11];
  return m;
}

// A point on the aim shell, as the game's aimWorldPointForOrientation().
function shellPoint(yawDeg, pitchDeg) {
  const y = yawDeg * Math.PI / 180, p = pitchDeg * Math.PI / 180, cp = Math.cos(p);
  return [500 * cp * Math.sin(y), 500 * Math.sin(p), 600 - 500 * cp * Math.cos(y)];
}

// Orientation that looks at a world point from the pivot.
function orientationOf(x, y, z) {
  const dz = z - 600, len = Math.hypot(x, y, dz);
  return { yaw: Math.atan2(x, -dz) * 180 / Math.PI, pitch: Math.asin(y / len) * 180 / Math.PI };
}

let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- Prototype code (plan 033 sections 2, 3.1, 3.4, 3.5). Not from the game. ----
const canvas = document.getElementById("scene");
const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
if (!gl) {
  document.body.textContent = "WebGL2 is not available in this browser.";
  throw new Error("no webgl2");
}

const LETTERS = "qwertyuiopasdfghjklzxcvbnm"; // same order as ROWS and the game's DOM
const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789"; // atlas order
const WORDS = ["apple", "river", "stone", "light", "black", "mouse", "glass", "plant", "chair", "water"];
const POP_DEPTH = 28; // keyPopDepth
const FOLLOW_RATIO = 0.5; // followingPopRatio
const POP_MS = 250; // keyPopDuration
const TEXT_SCALE = 2; // canvas pixels per world px for word and score
const FONT_STACK = "'JetBrains Mono', Consolas, 'Courier New', monospace";
const STRIDE = 11; // floats per vertex: pos 3, uv 2, color 4, key 1, text 1

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const WHITE = [1, 1, 1, 1];
const ZERO2 = [0, 0];
const STATE = {
  inactive: { face: hex("#0d0d0d"), text: hex("#666666") },
  following: { face: hex("#404040"), text: hex("#ffffff") },
  target: { face: hex("#999999"), text: hex("#ffffff") },
  hover: { face: hex("#ffffff"), text: hex("#000000") }
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

// Vertex helpers. Each vertex: pos(3) uv(2) color(4) key(1) text(1).
function pushVertex(out, p, uv, c, key, text) {
  out.push(p[0], p[1], p[2], uv[0], uv[1], c[0], c[1], c[2], c[3], key, text);
}
function pushQuad(out, p0, p1, p2, p3, uv0, uv1, uv2, uv3, c, key, text) {
  pushVertex(out, p0, uv0, c, key, text);
  pushVertex(out, p1, uv1, c, key, text);
  pushVertex(out, p2, uv2, c, key, text);
  pushVertex(out, p0, uv0, c, key, text);
  pushVertex(out, p2, uv2, c, key, text);
  pushVertex(out, p3, uv3, c, key, text);
}

const layout = buildKeys(innerWidth);
const keys = layout.keys; // index i is LETTERS[i]
const keyIndex = new Map(keys.map((k, i) => [k.letter, i]));
const centerOf = (i) => [keys[i].cx, keys[i].cy, keys[i].cz];

// ---- Scene geometry, built once ----
const faceFloats = [];
const letterFloats = [];
keys.forEach((k, i) => {
  const c = [k.cx, k.cy, k.cz];
  const hu = scale(k.u, k.halfWidth), hv = scale(k.v, k.halfHeight);
  pushQuad(faceFloats,
    sub(sub(c, hu), hv), sub(add(c, hu), hv), add(add(c, hu), hv), add(sub(c, hu), hv),
    ZERO2, ZERO2, ZERO2, ZERO2, WHITE, i, 0);
  // Letter: 18 px square, 0.5 px off the face along its normal.
  const lc = add(c, scale(k.n, 0.5));
  const lu = scale(k.u, 9), lv = scale(k.v, 9);
  const g = GLYPHS.indexOf(k.letter);
  const u0 = (g % 8) / 8, u1 = (g % 8 + 1) / 8, v0 = Math.floor(g / 8) / 8, v1 = (Math.floor(g / 8) + 1) / 8;
  pushQuad(letterFloats,
    sub(sub(lc, lu), lv), sub(add(lc, lu), lv), add(add(lc, lu), lv), add(sub(lc, lu), lv),
    [u0, v0], [u1, v0], [u1, v1], [u0, v1], WHITE, i, 1);
});

// Room: 2 px wide quads on each wall, interior lines every 160 px, plus the 12 edges.
const roomFloats = [];
const ROOM_HX = 1200, ROOM_HY = 800, ROOM_HZ = 1200, CELL = 160, ROOM_HALF_WIDTH = 1;
const ROOM_COLOR = [1, 1, 1, 0.1];
function roomLine(p0, p1, normal) {
  const side = scale(norm(cross(sub(p1, p0), normal)), ROOM_HALF_WIDTH);
  pushQuad(roomFloats, add(p0, side), add(p1, side), sub(p1, side), sub(p0, side),
    ZERO2, ZERO2, ZERO2, ZERO2, ROOM_COLOR, -1, 0);
}
for (const sx of [-1, 1]) {
  const x = sx * ROOM_HX;
  for (let k = 1; k <= 9; k++) { const y = -ROOM_HY + CELL * k; roomLine([x, y, -ROOM_HZ], [x, y, ROOM_HZ], [1, 0, 0]); }
  for (let k = 1; k <= 14; k++) { const z = -ROOM_HZ + CELL * k; roomLine([x, -ROOM_HY, z], [x, ROOM_HY, z], [1, 0, 0]); }
}
for (const sy of [-1, 1]) {
  const y = sy * ROOM_HY;
  for (let k = 1; k <= 14; k++) { const x = -ROOM_HX + CELL * k; roomLine([x, y, -ROOM_HZ], [x, y, ROOM_HZ], [0, 1, 0]); }
  for (let k = 1; k <= 14; k++) { const z = -ROOM_HZ + CELL * k; roomLine([-ROOM_HX, y, z], [ROOM_HX, y, z], [0, 1, 0]); }
}
for (const sz of [-1, 1]) {
  const z = sz * ROOM_HZ;
  for (let k = 1; k <= 14; k++) { const x = -ROOM_HX + CELL * k; roomLine([x, -ROOM_HY, z], [x, ROOM_HY, z], [0, 0, 1]); }
  for (let k = 1; k <= 9; k++) { const y = -ROOM_HY + CELL * k; roomLine([-ROOM_HX, y, z], [ROOM_HX, y, z], [0, 0, 1]); }
}
for (const sy of [-1, 1]) for (const sz of [-1, 1]) roomLine([-ROOM_HX, sy * ROOM_HY, sz * ROOM_HZ], [ROOM_HX, sy * ROOM_HY, sz * ROOM_HZ], [0, 1, 0]);
for (const sx of [-1, 1]) for (const sz of [-1, 1]) roomLine([sx * ROOM_HX, -ROOM_HY, sz * ROOM_HZ], [sx * ROOM_HX, ROOM_HY, sz * ROOM_HZ], [1, 0, 0]);
for (const sx of [-1, 1]) for (const sy of [-1, 1]) roomLine([sx * ROOM_HX, sy * ROOM_HY, -ROOM_HZ], [sx * ROOM_HX, sy * ROOM_HY, ROOM_HZ], [1, 0, 0]);

// Word and score: one 1024 x 256 canvas. Top half is the word, bottom half is the score.
const textFloats = [];
const wordCenterY = -layout.worldHeight / 2 + layout.wordHeight / 2;
const scoreCenterY = layout.worldHeight / 2 + 66;
const TEXT_HALF_W = 256, TEXT_HALF_H = 32;
pushQuad(textFloats,
  [-TEXT_HALF_W, wordCenterY - TEXT_HALF_H, 0], [TEXT_HALF_W, wordCenterY - TEXT_HALF_H, 0],
  [TEXT_HALF_W, wordCenterY + TEXT_HALF_H, 0], [-TEXT_HALF_W, wordCenterY + TEXT_HALF_H, 0],
  [0, 0], [1, 0], [1, 0.5], [0, 0.5], WHITE, -1, 2);
pushQuad(textFloats,
  [-TEXT_HALF_W, scoreCenterY - TEXT_HALF_H, 0], [TEXT_HALF_W, scoreCenterY - TEXT_HALF_H, 0],
  [TEXT_HALF_W, scoreCenterY + TEXT_HALF_H, 0], [-TEXT_HALF_W, scoreCenterY + TEXT_HALF_H, 0],
  [0, 0.5], [1, 0.5], [1, 1], [0, 1], [0.75, 0.75, 0.75, 1], -1, 2);

// Crosshair: one point, inverted by blending.
const crossDummy = new Float32Array([0, 0]);
const crossVao = gl.createVertexArray();
gl.bindVertexArray(crossVao);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, crossDummy, gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.bindVertexArray(null);

// ---- Shaders ----
const SCENE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec4 aColor;
layout(location = 3) in float aKey;
layout(location = 4) in float aText;
uniform mat4 uViewProj;
uniform vec3 uKeyOffset[26];
uniform vec4 uKeyFace[26];
uniform vec4 uKeyText[26];
out vec2 vUv;
out vec4 vColor;
out float vText;
void main() {
  vec3 p = aPos;
  vec4 c = aColor;
  if (aKey >= 0.0) {
    int k = int(aKey + 0.5);
    p += uKeyOffset[k];
    c = (aText > 0.5) ? uKeyText[k] : uKeyFace[k];
  }
  gl_Position = uViewProj * vec4(p, 1.0);
  vUv = aUv;
  vColor = c;
  vText = aText;
}`;
const SCENE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
in float vText;
uniform sampler2D uAtlas;
uniform sampler2D uText;
out vec4 outColor;
void main() {
  vec4 c = vColor;
  if (vText > 1.5) c.a *= texture(uText, vUv).a;
  else if (vText > 0.5) c.a *= texture(uAtlas, vUv).a;
  outColor = c;
}`;
const CROSS_VS = `#version 300 es
layout(location = 0) in vec2 aDummy;
void main() {
  gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
  gl_PointSize = 5.0;
}`;
const CROSS_FS = `#version 300 es
precision highp float;
out vec4 outColor;
void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  if (dot(d, d) > 0.25) discard;
  outColor = vec4(1.0);
}`;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function link(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
const sceneProg = link(SCENE_VS, SCENE_FS);
const crossProg = link(CROSS_VS, CROSS_FS);
const U = {
  viewProj: gl.getUniformLocation(sceneProg, "uViewProj"),
  offset: gl.getUniformLocation(sceneProg, "uKeyOffset"),
  face: gl.getUniformLocation(sceneProg, "uKeyFace"),
  text: gl.getUniformLocation(sceneProg, "uKeyText"),
  atlas: gl.getUniformLocation(sceneProg, "uAtlas"),
  textTex: gl.getUniformLocation(sceneProg, "uText")
};

// ---- Geometry objects ----
function makeGeometry(floats) {
  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(floats), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, STRIDE * 4, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, STRIDE * 4, 20);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, STRIDE * 4, 36);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, STRIDE * 4, 40);
  gl.bindVertexArray(null);
  return { vao, buf, count: floats.length / STRIDE };
}
const roomGeo = makeGeometry(roomFloats);
const keyGeo = makeGeometry(faceFloats.concat(letterFloats));
const faceCount = faceFloats.length / STRIDE;
const letterCount = letterFloats.length / STRIDE;
const textGeo = makeGeometry(textFloats);
let lineGeo = null;

// Aim lines: built only when the line set changes, never per frame.
// Same rule as the game: at most 3 degrees per segment and 32 segments.
function lineFloats(a, b) {
  const steps = clamp(Math.ceil(Math.hypot(b.yaw - a.yaw, b.pitch - a.pitch) / 3), 1, 32);
  const out = [];
  const pivot = [0, 0, 600];
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps, t1 = (i + 1) / steps;
    const y0 = a.yaw + (b.yaw - a.yaw) * t0, p0 = a.pitch + (b.pitch - a.pitch) * t0;
    const y1 = a.yaw + (b.yaw - a.yaw) * t1, p1 = a.pitch + (b.pitch - a.pitch) * t1;
    const A = shellPoint(y0, p0), B = shellPoint(y1, p1), M = shellPoint((y0 + y1) / 2, (p0 + p1) / 2);
    const side = scale(norm(cross(sub(B, A), sub(M, pivot))), 1);
    pushQuad(out, add(A, side), add(B, side), sub(B, side), sub(A, side),
      ZERO2, ZERO2, ZERO2, ZERO2, [1, 1, 1, 0.5], -1, 0);
  }
  return out;
}
function rebuildLines() {
  const floats = [];
  lines.forEach((l) => { const f = lineFloats(l.a, l.b); for (const v of f) floats.push(v); });
  if (lineGeo) { gl.deleteBuffer(lineGeo.buf); gl.deleteVertexArray(lineGeo.vao); }
  lineGeo = floats.length ? makeGeometry(floats) : null;
  dirty = true;
}

// ---- Textures ----
let atlasTex = null, textTex = null, ready = false;
const textCanvas = document.createElement("canvas");
textCanvas.width = 1024;
textCanvas.height = 256;

function buildAtlas() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `22px ${FONT_STACK}`;
  [...GLYPHS].forEach((ch, i) => g.fillText(ch, (i % 8) * 32 + 16, Math.floor(i / 8) * 32 + 16));
  atlasTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// The word and the score share the text texture. Redrawn only when the word changes.
function uploadTextTexture(word) {
  const c = textCanvas.getContext("2d");
  c.clearRect(0, 0, textCanvas.width, textCanvas.height);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const wordPx = layout.wordHeight * TEXT_SCALE;
  c.font = `${wordPx}px ${FONT_STACK}`;
  if ("letterSpacing" in c) c.letterSpacing = `${wordPx * 0.08}px`;
  c.fillText(word, 512, 64);
  if ("letterSpacing" in c) c.letterSpacing = "0px";
  c.font = `bold ${32 * TEXT_SCALE}px ${FONT_STACK}`;
  c.fillText("0", 512, 192);
  if (!textTex) {
    textTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.bindTexture(gl.TEXTURE_2D, textTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
}

// ---- Interaction state ----
const cam = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };
const pops = keys.map(() => ({ cur: 0, from: 0, to: 0, t0: -1e9 }));
const lines = []; // { a, b } orientations; clicks and setLines both add here
let dirty = true, lastT = 0, hoveredIndex = -1;
let wordText = WORDS[Math.floor(Math.random() * WORDS.length)];
let pos = 0;
let prevIndex = -1;

function targetIndexes() {
  const t = keyIndex.get(wordText[pos]);
  const f = pos + 1 < wordText.length ? keyIndex.get(wordText[pos + 1]) : -1;
  return [t, f];
}

function setPopTargets(now) {
  const [t, f] = targetIndexes();
  keys.forEach((_, i) => {
    const desired = i === t ? POP_DEPTH : i === f ? POP_DEPTH * FOLLOW_RATIO : 0;
    if (pops[i].to !== desired) {
      pops[i].from = pops[i].cur;
      pops[i].to = desired;
      pops[i].t0 = now;
    }
  });
}

// Returns true while any pop is still easing.
function stepPops(now) {
  let animating = false;
  pops.forEach((p) => {
    const t = clamp((now - p.t0) / POP_MS, 0, 1);
    const e = 1 - Math.pow(1 - t, 3); // ease-out cubic
    const next = p.from + (p.to - p.from) * e;
    if (next !== p.cur) { p.cur = next; dirty = true; }
    if (t < 1) animating = true;
  });
  return animating;
}

// Ray from the pivot through the screen centre, tested against the target key's popped face.
function updateHover() {
  hoveredIndex = -1;
  const [t] = targetIndexes();
  if (t === undefined || t < 0) return;
  const k = keys[t];
  const P0 = [0, 0, 600];
  const D = sub(shellPoint(cam.yaw, cam.pitch), P0);
  const c = add(centerOf(t), scale(k.n, pops[t].cur));
  const denom = dot(k.n, D);
  if (Math.abs(denom) < 1e-9) return;
  const s = dot(k.n, sub(c, P0)) / denom;
  if (s <= 0) return;
  const H = add(P0, scale(D, s));
  const d = sub(H, c);
  if (Math.abs(dot(d, k.u)) <= k.halfWidth && Math.abs(dot(d, k.v)) <= k.halfHeight) hoveredIndex = t;
}

function advance() {
  const clicked = keyIndex.get(wordText[pos]);
  if (prevIndex >= 0) {
    lines.push({ a: orientationOf(...centerOf(prevIndex)), b: orientationOf(...centerOf(clicked)) });
    rebuildLines();
  }
  prevIndex = clicked;
  pos += 1;
  if (pos >= wordText.length) {
    wordText = WORDS[Math.floor(Math.random() * WORDS.length)];
    pos = 0;
  }
  uploadTextTexture(wordText);
  setPopTargets(performance.now());
  dirty = true;
}

function setLines(count) {
  lines.length = 0;
  for (let i = 0; i < count; i++) {
    const a = LETTERS[Math.floor(rnd() * LETTERS.length)];
    let b = a;
    while (b === a) b = LETTERS[Math.floor(rnd() * LETTERS.length)];
    lines.push({ a: orientationOf(...centerOf(keyIndex.get(a))), b: orientationOf(...centerOf(keyIndex.get(b))) });
  }
  rebuildLines();
}

window.proto = {
  setLines,
  setCamera(yaw, pitch) {
    cam.yaw = cam.tYaw = yaw;
    cam.pitch = cam.tPitch = pitch;
    dirty = true;
  },
  keyGeometry(letter) {
    const i = keyIndex.get(letter);
    return { cx: keys[i].cx, cy: keys[i].cy, cz: keys[i].cz };
  }
};

window.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== canvas) return;
  cam.tYaw = clamp(cam.tYaw + e.movementX * 0.10, -64, 64);
  cam.tPitch = clamp(cam.tPitch + e.movementY * 0.10, -32, 32);
});
canvas.addEventListener("mousedown", () => {
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock();
    return;
  }
  if (hoveredIndex >= 0 && hoveredIndex === targetIndexes()[0]) advance();
});

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  dirty = true;
}
window.addEventListener("resize", resize);
resize();

// ---- Draw ----
const offsetArr = new Float32Array(78), faceArr = new Float32Array(104), textArr = new Float32Array(104);
function draw() {
  const [t, f] = targetIndexes();
  keys.forEach((_, i) => {
    const st = i === hoveredIndex ? STATE.hover : i === t ? STATE.target : i === f ? STATE.following : STATE.inactive;
    offsetArr.set(scale(keys[i].n, pops[i].cur), i * 3);
    faceArr.set(st.face, i * 4);
    textArr.set(st.text, i * 4);
  });
  const vp = viewProjection(cam.yaw, cam.pitch, innerWidth, innerHeight);

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 1);
  gl.clearDepth(1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  gl.useProgram(sceneProg);
  gl.uniformMatrix4fv(U.viewProj, false, new Float32Array(vp));
  gl.uniform3fv(U.offset, offsetArr);
  gl.uniform4fv(U.face, faceArr);
  gl.uniform4fv(U.text, textArr);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.uniform1i(U.atlas, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, textTex);
  gl.uniform1i(U.textTex, 1);

  // Room: no depth, blended.
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindVertexArray(roomGeo.vao);
  gl.drawArrays(gl.TRIANGLES, 0, roomGeo.count);

  // Key faces: depth tested and written, not blended.
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(keyGeo.vao);
  gl.drawArrays(gl.TRIANGLES, 0, faceCount);

  // Letters, word and score: depth tested, not written, blended.
  gl.depthMask(false);
  gl.enable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, faceCount, letterCount);
  gl.bindVertexArray(textGeo.vao);
  gl.drawArrays(gl.TRIANGLES, 0, textGeo.count);

  // Aim lines.
  if (lineGeo) {
    gl.bindVertexArray(lineGeo.vao);
    gl.drawArrays(gl.TRIANGLES, 0, lineGeo.count);
  }

  // Crosshair: inverts what is behind it.
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ZERO);
  gl.useProgram(crossProg);
  gl.bindVertexArray(crossVao);
  gl.drawArrays(gl.POINTS, 0, 1);
  gl.bindVertexArray(null);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!ready) return;
  const dt = lastT ? now - lastT : 1000 / 60;
  lastT = now;
  const f = 1 - Math.pow(1 - 0.075, dt / (1000 / 60));
  const y0 = cam.yaw, p0 = cam.pitch;
  cam.yaw += (cam.tYaw - cam.yaw) * f;
  cam.pitch += (cam.tPitch - cam.pitch) * f;
  if (cam.yaw !== y0 || cam.pitch !== p0) dirty = true;
  const animating = stepPops(performance.now());
  if (!dirty && !animating) return; // standing still draws nothing
  dirty = false;
  updateHover();
  draw();
}

Promise.all([
  document.fonts.load(`22px ${FONT_STACK}`),
  document.fonts.load(`bold 64px ${FONT_STACK}`),
  document.fonts.load(`${layout.wordHeight * TEXT_SCALE}px ${FONT_STACK}`)
]).catch(() => {}).then(() => {
  buildAtlas();
  uploadTextTexture(wordText);
  setPopTargets(performance.now());
  ready = true;
  dirty = true;
});
requestAnimationFrame(frame);
