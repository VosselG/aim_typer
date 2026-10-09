// ------------------------------------------------------------
// aim_typer parameters
// Change these values to tune the 3D aimer.
// ------------------------------------------------------------
const CONFIG = {
  perspective: 600,          // px. Camera distance / field of view. Lower = stronger perspective.
  mouseSensitivity: 0.10,   // degrees per mouse movement unit.
  maxYaw: 64,                // max camera look left/right in degrees.
  maxPitch: 32,              // max camera look up/down in degrees.
  aimLerpEnabled: true,      // true/false. Smoothly ease the camera toward mouse input.
  aimLerpStrength: 0.075,    // 0-1. Fraction of remaining aim distance closed per 60 Hz frame.

  horizontalWarp: 25,        // degrees. Outer keys rotate inward toward the viewer.
  verticalWarp: 5,           // degrees. Top/bottom rows rotate inward toward the viewer.
  horizontalDepth: 64,       // px. Outer keys move TOWARD the viewer.
  verticalDepth: 10,         // px. Top/bottom rows move TOWARD the viewer.
  curvePower: 1.7,           // curvature shape. Higher = flatter center, stronger edges.

  followingLetterOpacity: 0.45, // legacy tuning value retained for compatibility.
  keyPopDepth: 28,           // px. How far the current target pops along its own local normal.
  followingPopRatio: 0.5,    // 0-1. Preview pop distance relative to the current target.
  keyPopDuration: 0.25,      // seconds. Ease-out duration for popping out and returning.

  // Key state colors. All gameplay stages are explicit hex values.
  inactiveKeyColor: "#0d0d0d", // darker inactive base.
  futureKeyColor: "#404040",   // ~25% brightness for ONLY the immediately following letter.
  targetKeyColor: "#999999",   // ~60% brightness for the immediate next target.
  hoverKeyColor: "#ffffff",    // 100% brightness when the crosshair is on the target.
  hitKeyColor: "#0066ff",      // successful/pressed hit flash.

  inactiveKeyTextColor: "#666666",
  futureKeyTextColor: "#ffffff",
  targetKeyTextColor: "#ffffff",
  hoverKeyTextColor: "#000000",
  hitKeyTextColor: "#ffffff",

  // Straight-line movement / banking.
  straightLineEnabled: true,
  straightLineColor: "#ffffff",
  straightLineBrokenColor: "#555555",
  straightLineThickness: 2,       // px.
  straightLineOpacity: 1.0,       // 0-1.
  straightLineBreakAngle: 15,     // degrees from the initial rendered movement direction.
  straightLineMinStep: 0.01,      // minimum rendered angular movement (degrees) to count.
  straightLineBankMaxSpeed: 8,    // deg/s. Must be at or below this rendered speed when clicking to bank.
  straightLineArmSkipSamples: 1,  // meaningful rendered samples ignored after fresh raw input arms a new attempt.
  straightLinePointsPerDegree: 1,
  straightLineFadeDuration: 0.15, // seconds.
  straightLineDepth: 0,           // px offset from the default camera-radius anchor.

  // Banked-point counter below the keyboard.
  scoreEnabled: true,
  scoreColor: "#ffffff",
  scoreFontSize: 32,
  scoreFontFamily: "JetBrains Mono",
  scoreOffsetX: 0,
  scoreOffsetY: 90,
  scoreOffsetZ: 0,
  scoreRounding: 0,

  // Global project font. Google Fonts is loaded in index.html; monospace is the fallback.
  fontFamily: "JetBrains Mono",

  confettiEnabled: false,     // true/false. Enable or disable the symbol burst.
  confettiCount: 3,          // symbols released per click.
  confettiShootDistance: 64, // px. Initial sideways burst distance.
  confettiShootDuration: 0.18, // seconds. Ease-out burst duration.
  confettiFloatDistance: 34, // px. How far symbols drift downward afterward.
  confettiFloatDuration: 0.85, // seconds. Slow fall + fade duration.
  confettiFontSize: 64,      // px. Symbol size.
  confettiSymbols: ["*"],
  confettiColors: ["#c9f7c5", "#fff3b0", "#bfe8ff"], // pale green, yellow, blue only.

  environmentEnabled: true,
  environmentShape: "box",       // "box" or "sphere".
  environmentCenterX: 0,          // px. Enclosure center in world space.
  environmentCenterY: 0,          // px. Enclosure center in world space.
  environmentCenterZ: 0,          // px. Enclosure center in world space.
  environmentOpacity: 0.1,       // 0-1. Surface-grid / normal ring visibility.
  environmentMajorOpacity: 0.4,  // 0-1. Major sphere rings.
  environmentLineThickness: 2,    // px.

  environmentBoxWidth: 2400,      // px. Full enclosing box width.
  environmentBoxHeight: 1600,     // px. Full enclosing box height.
  environmentBoxDepth: 2400,      // px. Full enclosing box depth.
  environmentBoxGridSize: 160,    // px. Preferred square-cell size; snaps to a shared divisor.

  environmentSphereRadius: 1400,  // px. Full shell radius around the play space.
  environmentSphereLongitudes: 12,
  environmentSphereLatitudes: 7,

  keyFlashMs: 90,            // ms. Hit-flash duration.
  nextWordDelayMs: 180       // delay before the next word.
};

const words = [
  "apple", "river", "stone", "light", "black", "mouse", "glass", "plant", "chair", "water",
  "house", "night", "paper", "sound", "green", "dream", "clock", "field", "cloud", "bread",
  "metal", "frame", "beach", "heart", "table", "brush", "floor", "cable", "train", "phone",
  "shirt", "screen", "quiet", "space", "brick", "north", "south", "earth", "flame", "fruit",
  "grass", "music", "watch", "small", "large", "quick", "slow", "clean", "sharp", "soft",
  "white", "brown", "blue", "orange", "purple", "silver", "gold", "circle", "square", "line",
  "pixel", "code", "array", "input", "output", "button", "cursor", "window", "folder", "server",
  "signal", "system", "object", "string", "number", "logic", "memory", "binary", "screen", "click",
  "write", "read", "build", "start", "finish", "clear", "press", "reset", "shift", "enter",
  "human", "focus", "learn", "think", "create", "simple", "random", "target", "letter", "typing"
];

let currentIndex = Math.floor(Math.random() * words.length);
let typed = "";
let cameraYaw = 0;
let cameraPitch = 0;
let targetCameraYaw = 0;
let targetCameraPitch = 0;
let aimLerpFrameId = 0;
let lastAimLerpTime = 0;

const scene = document.getElementById("scene");
const world = document.getElementById("world");
const environmentWorld = document.getElementById("environmentWorld");
const wordEl = document.getElementById("word");
const keyboard = document.getElementById("keyboard");
const confettiKeyboard = document.getElementById("confettiKeyboard");
const activeKeyboard = document.getElementById("activeKeyboard");
const environment = document.getElementById("environment");
const confettiScreen = document.getElementById("confettiScreen");
const scoreEl = document.getElementById("score");
const straightLineStartAnchor = document.getElementById("straightLineStartAnchor");
const straightLineVisual = document.getElementById("straightLineVisual");

const letterKeys = [...keyboard.querySelectorAll("[data-key]")];
const keyByLetter = new Map(letterKeys.map((key) => [key.dataset.key, key]));

// Duplicate only the keyboard geometry. All three layers sit inside ONE world,
// so camera perspective is calculated once and remains identical for all of them.
confettiKeyboard.innerHTML = keyboard.innerHTML;
activeKeyboard.innerHTML = keyboard.innerHTML;

const confettiKeys = [...confettiKeyboard.querySelectorAll("[data-key]")];
const activeKeys = [...activeKeyboard.querySelectorAll("[data-key]")];
const confettiKeyByLetter = new Map(confettiKeys.map((key) => [key.dataset.key, key]));
const activeKeyByLetter = new Map(activeKeys.map((key) => [key.dataset.key, key]));

// Cached base geometry for each key. Pop motion is derived from the same
// rotations that make the curved key face the player, so the key extrudes
// along its own outward normal instead of one shared world-Z direction.
const keyGeometryByLetter = new Map();

// Straight-line banking evaluates rendered camera movement (post-lerp).
let bankedScore = 0;
let lineEligible = false;
let lineTracking = false;
let lineBroken = false;
let lineAwaitingFreshInput = false;
let lineReferenceDirX = 0;
let lineReferenceDirY = 0;
let currentLineDistance = 0;
let currentLinePoints = 0;
let lineOriginYaw = 0;
let lineOriginPitch = 0;
let previousRenderedYaw = cameraYaw;
let previousRenderedPitch = cameraPitch;
let previousRenderedSampleTime = performance.now();
let renderedAimSpeed = 0;
let renderedAimSpeedSettleTimer = 0;
let lineArmSkipSamplesRemaining = 0;
let lineArmRawDirX = 0;
let lineArmRawDirY = 0;
let lineFadeTimer = 0;
let hoveredTargetLetter = null;
let hoverFrameId = 0;
let hoverForcePending = false;
let startLineOnNextWord = false;

[...confettiKeys, ...activeKeys].forEach((key) => {
  key.tabIndex = -1;
  key.removeAttribute("aria-label");
});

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

function addBoxFaceGrid(face, width, height, cellSize) {
  const columns = Math.max(1, Math.round(width / cellSize));
  const rows = Math.max(1, Math.round(height / cellSize));

  // Only interior divisions are drawn here. The twelve physical box edges are
  // rendered once by buildBoxEnvironment(), preventing bright/doubled borders.
  for (let column = 1; column < columns; column += 1) {
    const line = document.createElement("div");
    line.className = "environment-box-grid-line environment-box-grid-line--vertical";
    line.style.left = `${column * cellSize}px`;
    face.appendChild(line);
  }

  for (let row = 1; row < rows; row += 1) {
    const line = document.createElement("div");
    line.className = "environment-box-grid-line environment-box-grid-line--horizontal";
    line.style.top = `${row * cellSize}px`;
    face.appendChild(line);
  }
}

function createBoxFace(className, width, height, transform, cellSize) {
  const face = document.createElement("div");
  face.className = `environment-box-face ${className}`;
  face.style.width = `${width}px`;
  face.style.height = `${height}px`;
  face.style.marginLeft = `${-width / 2}px`;
  face.style.marginTop = `${-height / 2}px`;
  face.style.transform = transform;
  addBoxFaceGrid(face, width, height, cellSize);
  return face;
}

function createBoxEdge(length, transform) {
  const edge = document.createElement("div");
  edge.className = "environment-box-edge";
  edge.style.width = `${length}px`;
  edge.style.marginLeft = `${-length / 2}px`;
  edge.style.transform = transform;
  return edge;
}

function buildBoxEnvironment(fragment) {
  const width = Math.round(positiveNumber(CONFIG.environmentBoxWidth, 2400, 200));
  const height = Math.round(positiveNumber(CONFIG.environmentBoxHeight, 1600, 200));
  const depth = Math.round(positiveNumber(CONFIG.environmentBoxDepth, 2400, 200));
  const cellSize = chooseBoxGridCellSize(
    width,
    height,
    depth,
    CONFIG.environmentBoxGridSize
  );

  // Complete six-sided room. The enclosure now surrounds the player/camera
  // reference and the keyboard instead of behaving like front-facing scenery.
  fragment.appendChild(
    createBoxFace(
      "environment-box-face--back",
      width,
      height,
      `translateZ(${-depth / 2}px)`,
      cellSize
    )
  );

  fragment.appendChild(
    createBoxFace(
      "environment-box-face--front",
      width,
      height,
      `translateZ(${depth / 2}px) rotateY(180deg)`,
      cellSize
    )
  );

  fragment.appendChild(
    createBoxFace(
      "environment-box-face--left",
      depth,
      height,
      `translateX(${-width / 2}px) rotateY(90deg)`,
      cellSize
    )
  );

  fragment.appendChild(
    createBoxFace(
      "environment-box-face--right",
      depth,
      height,
      `translateX(${width / 2}px) rotateY(-90deg)`,
      cellSize
    )
  );

  fragment.appendChild(
    createBoxFace(
      "environment-box-face--top",
      width,
      depth,
      `translateY(${-height / 2}px) rotateX(-90deg)`,
      cellSize
    )
  );

  fragment.appendChild(
    createBoxFace(
      "environment-box-face--bottom",
      width,
      depth,
      `translateY(${height / 2}px) rotateX(90deg)`,
      cellSize
    )
  );

  // Draw each physical box edge exactly once. Face grids are offset away
  // from their boundaries, so shared corners never stack two or three lines.
  // Edges intentionally use the same opacity/thickness as ordinary grid lines.
  const halfW = width / 2;
  const halfH = height / 2;
  const halfD = depth / 2;

  // X-axis edges: top/bottom × front/back.
  [-halfH, halfH].forEach((y) => {
    [-halfD, halfD].forEach((z) => {
      fragment.appendChild(createBoxEdge(width, `translate3d(0px, ${y}px, ${z}px)`));
    });
  });

  // Y-axis edges: left/right × front/back.
  [-halfW, halfW].forEach((x) => {
    [-halfD, halfD].forEach((z) => {
      fragment.appendChild(
        createBoxEdge(height, `translate3d(${x}px, 0px, ${z}px) rotateZ(90deg)`)
      );
    });
  });

  // Z-axis edges: left/right × top/bottom.
  [-halfW, halfW].forEach((x) => {
    [-halfH, halfH].forEach((y) => {
      fragment.appendChild(
        createBoxEdge(depth, `translate3d(${x}px, ${y}px, 0px) rotateY(90deg)`)
      );
    });
  });
}

function createSphereRing(radius, transform, isMajor = false) {
  const diameter = Math.max(2, radius * 2);
  const ring = document.createElement("div");
  ring.className = `environment-sphere-ring${isMajor ? " environment-sphere-ring--major" : ""}`;
  ring.style.width = `${diameter}px`;
  ring.style.height = `${diameter}px`;
  ring.style.marginLeft = `${-diameter / 2}px`;
  ring.style.marginTop = `${-diameter / 2}px`;
  ring.style.transform = transform;
  return ring;
}

function buildSphereEnvironment(fragment) {
  const radius = positiveNumber(CONFIG.environmentSphereRadius, 1400, 100);
  const longitudeCount = boundedInteger(CONFIG.environmentSphereLongitudes, 12, 3, 32);
  const latitudeCount = boundedInteger(CONFIG.environmentSphereLatitudes, 7, 1, 24);

  // A CSS circle in the XY plane is a great-circle longitude. Rotating the
  // plane around Y creates evenly distributed longitude references.
  for (let index = 0; index < longitudeCount; index += 1) {
    const angle = index * (180 / longitudeCount);
    const normalized = ((angle % 90) + 90) % 90;
    const isMajor = Math.abs(normalized) < 0.001;
    fragment.appendChild(
      createSphereRing(radius, `rotateY(${angle}deg)`, isMajor)
    );
  }

  // Latitude rings use the sphere equation so rings correctly shrink toward
  // the poles instead of being identical flat circles stacked in Y.
  for (let index = 0; index < latitudeCount; index += 1) {
    const latitudeDegrees = -90 + (index + 1) * (180 / (latitudeCount + 1));
    const latitudeRadians = latitudeDegrees * Math.PI / 180;
    const y = Math.sin(latitudeRadians) * radius;
    const ringRadius = Math.max(1, Math.cos(latitudeRadians) * radius);
    const isMajor = Math.abs(latitudeDegrees) < 0.001;

    fragment.appendChild(
      createSphereRing(
        ringRadius,
        `translateY(${y}px) rotateX(90deg)`,
        isMajor
      )
    );
  }
}

function buildEnvironment() {
  environment.replaceChildren();

  if (!CONFIG.environmentEnabled) {
    environment.classList.add("is-hidden");
    return;
  }

  environment.classList.remove("is-hidden");
  environment.style.transform = `translate3d(${Number(CONFIG.environmentCenterX) || 0}px, ${Number(CONFIG.environmentCenterY) || 0}px, ${Number(CONFIG.environmentCenterZ) || 0}px)`;

  const shape = String(CONFIG.environmentShape || "box").toLowerCase();
  const normalizedShape = shape === "sphere" ? "sphere" : "box";
  CONFIG.environmentShape = normalizedShape;
  environment.dataset.shape = normalizedShape;

  const fragment = document.createDocumentFragment();

  if (normalizedShape === "sphere") {
    buildSphereEnvironment(fragment);
  } else {
    buildBoxEnvironment(fragment);
  }

  environment.appendChild(fragment);
}

function setEnvironmentShape(shape) {
  const normalized = String(shape || "").toLowerCase();
  if (normalized !== "box" && normalized !== "sphere") {
    return CONFIG.environmentShape;
  }

  CONFIG.environmentShape = normalized;
  buildEnvironment();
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

function setRawPopOffset(key, x, y, z) {
  if (!key) return;
  key.style.setProperty("--pop-x", `${x}px`);
  key.style.setProperty("--pop-y", `${y}px`);
  key.style.setProperty("--pop-z", `${z}px`);
}

function setKeyPopDistance(key, distance) {
  if (!key) return;

  const geometry = keyGeometryByLetter.get(key.dataset.key);
  if (!geometry) {
    setRawPopOffset(key, 0, 0, 0);
    return;
  }

  const amount = Math.max(0, Number(distance) || 0);
  setRawPopOffset(
    key,
    geometry.normalX * amount,
    geometry.normalY * amount,
    geometry.normalZ * amount
  );
}

function clearKeyPopOffsets() {
  [...letterKeys, ...activeKeys].forEach((key) => setRawPopOffset(key, 0, 0, 0));
}

function updateKeyDimming() {
  const word = currentWord();
  const nextLetter = word[typed.length] || null;
  const followingLetter = word[typed.length + 1] || null;
  const fullPop = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const previewPop = fullPop * clamp(CONFIG.followingPopRatio, 0, 1);

  letterKeys.forEach((key) => {
    const letter = key.dataset.key;
    const isNext = letter === nextLetter;
    const isFollowing = !isNext && letter === followingLetter;
    key.classList.toggle("next-letter", isNext);
    key.classList.toggle("following-letter", isFollowing);
    key.classList.remove("future-letter");
    key.classList.toggle("dimmed", !isNext && !isFollowing);
    key.classList.remove("hover-target");
    setKeyPopDistance(key, isNext ? fullPop : (isFollowing ? previewPop : 0));

    const activeProxy = activeKeyByLetter.get(letter);
    if (activeProxy) {
      activeProxy.classList.toggle("next-letter", isNext);
      activeProxy.classList.remove("hover-target");
      setKeyPopDistance(activeProxy, isNext ? fullPop : 0);
    }
  });

  hoveredTargetLetter = null;
  scheduleTargetHoverUpdate(true);
}

function renderWord() {
  const word = currentWord();
  const safeTyped = typed.slice(0, word.length);
  const remaining = word.slice(safeTyped.length);

  wordEl.innerHTML = `
    <span class="typed">${safeTyped}</span><span class="remaining">${remaining}</span>
  `;

  updateKeyDimming();
}

function nextWord() {
  let nextIndex;

  do {
    nextIndex = Math.floor(Math.random() * words.length);
  } while (words.length > 1 && nextIndex === currentIndex);

  currentIndex = nextIndex;
  typed = "";
  renderWord();

  if (startLineOnNextWord) {
    startLineOnNextWord = false;
    beginStraightLineOpportunity();
  }
}

function pressLetter(letter) {
  const word = currentWord();

  if (typed.length >= word.length) return { correct: false, completed: false };
  if (letter !== word[typed.length]) return { correct: false, completed: false };

  typed += letter;
  const completed = typed === word;
  renderWord();

  if (completed) {
    window.setTimeout(nextWord, CONFIG.nextWordDelayMs);
  }

  return { correct: true, completed };
}

const keyFlashTimers = new Map();

function flashKey(key) {
  if (!key) return;

  const letter = key.dataset.key;
  const baseKey = letterKeys.find((candidate) => candidate.dataset.key === letter);
  const activeProxy = activeKeyByLetter.get(letter);
  const flashTargets = [baseKey, activeProxy].filter(Boolean);

  // Flash both the normal key and the top active-key proxy. This matters for
  // repeated letters: the same key can remain the white target after a hit,
  // so the proxy would otherwise cover the hit flash underneath it.
  flashTargets.forEach((target) => target.classList.add("active"));

  const previousTimer = keyFlashTimers.get(letter);
  if (previousTimer) window.clearTimeout(previousTimer);

  const timer = window.setTimeout(() => {
    flashTargets.forEach((target) => target.classList.remove("active"));
    keyFlashTimers.delete(letter);
  }, Math.max(0, Number(CONFIG.keyFlashMs) || 0));

  keyFlashTimers.set(letter, timer);
}

function cssFontFamily(name) {
  const cleaned = String(name || "").trim().replace(/["\\]/g, "");
  if (!cleaned) return 'Consolas, "Courier New", monospace';
  return `"${cleaned}", Consolas, "Courier New", monospace`;
}

function formatScore(value) {
  const decimals = boundedInteger(CONFIG.scoreRounding, 0, 0, 4);
  return Math.max(0, Number(value) || 0).toFixed(decimals);
}

function updateScoreDisplay() {
  scoreEl.textContent = formatScore(bankedScore);
  scoreEl.classList.toggle("is-hidden", !CONFIG.scoreEnabled);
}

function clearLineFadeTimer() {
  if (!lineFadeTimer) return;
  window.clearTimeout(lineFadeTimer);
  lineFadeTimer = 0;
}

function hideStraightLineVisual(immediate = false, broken = false) {
  clearLineFadeTimer();
  straightLineVisual.classList.toggle("is-broken", broken);

  if (immediate || Number(CONFIG.straightLineFadeDuration) <= 0) {
    straightLineVisual.style.opacity = "0";
    straightLineVisual.style.width = "0px";
    straightLineVisual.classList.remove("is-broken");
    return;
  }

  straightLineVisual.style.opacity = "0";
  lineFadeTimer = window.setTimeout(() => {
    straightLineVisual.style.width = "0px";
    straightLineVisual.classList.remove("is-broken");
    lineFadeTimer = 0;
  }, Math.max(0, Number(CONFIG.straightLineFadeDuration) || 0) * 1000);
}

function setLineAnchorForOrientation(yawDegrees, pitchDegrees) {
  const radius = Math.max(1, Number(CONFIG.perspective) + (Number(CONFIG.straightLineDepth) || 0));
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);

  // world transform = rotateX(-pitch) rotateY(yaw), around z=perspective.
  // This is the inverse-rotated center ray, so the anchor sits exactly under
  // the crosshair at the line's start orientation and then drifts in world
  // space as the player looks away from it.
  const x = radius * cosPitch * Math.sin(yaw);
  const y = radius * Math.sin(pitch);
  const z = Number(CONFIG.perspective) - radius * cosPitch * Math.cos(yaw);

  straightLineStartAnchor.style.transform =
    `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), ${z}px)`;
}

function updateStraightLineVisual() {
  if (!CONFIG.straightLineEnabled || !lineTracking || lineBroken) return;

  const rect = straightLineStartAnchor.getBoundingClientRect();
  const startX = rect.left + rect.width / 2;
  const startY = rect.top + rect.height / 2;
  const endX = window.innerWidth / 2;
  const endY = window.innerHeight / 2;
  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;

  clearLineFadeTimer();
  straightLineVisual.classList.remove("is-broken");
  straightLineVisual.style.width = `${length}px`;
  straightLineVisual.style.transform = `translate3d(${startX}px, ${startY}px, 0) rotate(${angle}deg)`;
  straightLineVisual.style.opacity = String(clamp(CONFIG.straightLineOpacity, 0, 1));
}

function clearRenderedAimSpeedSettleTimer() {
  if (!renderedAimSpeedSettleTimer) return;
  window.clearTimeout(renderedAimSpeedSettleTimer);
  renderedAimSpeedSettleTimer = 0;
}

function scheduleRenderedAimSpeedSettle() {
  clearRenderedAimSpeedSettleTimer();
  renderedAimSpeedSettleTimer = window.setTimeout(() => {
    renderedAimSpeed = 0;
    renderedAimSpeedSettleTimer = 0;
  }, 34);
}

function syncRenderedAimSample(resetSpeed = true) {
  previousRenderedYaw = cameraYaw;
  previousRenderedPitch = cameraPitch;
  previousRenderedSampleTime = performance.now();

  if (resetSpeed) {
    clearRenderedAimSpeedSettleTimer();
    renderedAimSpeed = 0;
  }
}

function getRenderedAimSpeedForBank() {
  return Math.max(0, Number(renderedAimSpeed) || 0);
}

function beginStraightLineOpportunity() {
  currentLineDistance = 0;
  currentLinePoints = 0;
  lineReferenceDirX = 0;
  lineReferenceDirY = 0;
  lineTracking = false;
  lineBroken = false;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;

  if (!CONFIG.straightLineEnabled) {
    lineEligible = false;
    lineAwaitingFreshInput = false;
    syncRenderedAimSample();
    return;
  }

  // Every target begins by waiting for NEW physical mouse input. Rendered
  // motion left over from the previous lerped flick is deliberately ignored.
  lineEligible = true;
  lineAwaitingFreshInput = true;
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  setLineAnchorForOrientation(lineOriginYaw, lineOriginPitch);
  hideStraightLineVisual(true);
  syncRenderedAimSample();
}

function armStraightLineFromFreshInput(event) {
  if (!CONFIG.straightLineEnabled || !lineEligible || lineBroken || lineTracking) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  if (rawX === 0 && rawY === 0) return;

  const rawMagnitude = Math.hypot(rawX, rawY);
  lineArmRawDirX = rawX / rawMagnitude;
  lineArmRawDirY = rawY / rawMagnitude;

  // Once armed but before rendered tracking actually starts, keep the intended
  // direction synced to the player's latest physical movement. This avoids a
  // stale arm direction if the first input hit a camera clamp or was still part
  // of the previous motion. Do not restart the sample-skip counter.
  if (!lineAwaitingFreshInput) return;

  hideStraightLineVisual(true);
  lineAwaitingFreshInput = false;
  lineArmSkipSamplesRemaining = CONFIG.aimLerpEnabled
    ? boundedInteger(CONFIG.straightLineArmSkipSamples, 1, 0, 30)
    : 0;
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  setLineAnchorForOrientation(lineOriginYaw, lineOriginPitch);

  // Establish a fresh rendered baseline at the instant new physical intent is
  // detected. The configured sample skip absorbs any remaining lerp tail.
  syncRenderedAimSample();
}

function invalidateStraightLineAttempt(showBroken = true) {
  const hadVisibleLine = lineTracking;
  lineEligible = false;
  lineTracking = false;
  lineBroken = true;
  lineAwaitingFreshInput = false;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  currentLinePoints = 0;

  if (hadVisibleLine) {
    hideStraightLineVisual(false, showBroken);
  } else {
    hideStraightLineVisual(true);
  }

  syncRenderedAimSample();
}

function sampleRenderedAim(timestamp = performance.now()) {
  const now = Number.isFinite(timestamp) ? timestamp : performance.now();
  const deltaYaw = cameraYaw - previousRenderedYaw;
  const deltaPitch = cameraPitch - previousRenderedPitch;
  const deltaMs = Math.max(0, now - previousRenderedSampleTime);

  previousRenderedYaw = cameraYaw;
  previousRenderedPitch = cameraPitch;
  previousRenderedSampleTime = now;

  const magnitude = Math.hypot(deltaYaw, deltaPitch);
  if (deltaMs > 0.001) {
    renderedAimSpeed = magnitude / (deltaMs / 1000);
    if (magnitude > 0) scheduleRenderedAimSpeedSettle();
  } else if (magnitude === 0) {
    clearRenderedAimSpeedSettleTimer();
    renderedAimSpeed = 0;
  }

  const minStep = Math.max(0, Number(CONFIG.straightLineMinStep) || 0);

  // Speed is always sampled, but old post-click lerp motion cannot create or
  // modify the next scoring line until fresh physical mouse input arms it.
  if (!CONFIG.straightLineEnabled || !lineEligible || lineBroken || lineAwaitingFreshInput) return;
  if (magnitude < minStep) return;

  if (lineArmSkipSamplesRemaining > 0) {
    lineArmSkipSamplesRemaining -= 1;
    // Move the visual/score origin forward with the skipped contaminated tail
    // so the eventual line begins exactly where valid new rendered motion does.
    lineOriginYaw = cameraYaw;
    lineOriginPitch = cameraPitch;
    setLineAnchorForOrientation(lineOriginYaw, lineOriginPitch);
    currentLineDistance = 0;
    currentLinePoints = 0;
    return;
  }

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;

  if (!lineTracking) {
    // If a new flick begins before the previous lerp tail fully settles, wait
    // until the rendered motion broadly agrees with the new physical input.
    // This prevents the old tail from becoming the new line's reference.
    const hasArmDirection = lineArmRawDirX !== 0 || lineArmRawDirY !== 0;
    if (hasArmDirection) {
      const armDot = lineArmRawDirX * dirX + lineArmRawDirY * dirY;
      if (armDot < 0.5) {
        lineOriginYaw = cameraYaw;
        lineOriginPitch = cameraPitch;
        setLineAnchorForOrientation(lineOriginYaw, lineOriginPitch);
        return;
      }
    }

    lineTracking = true;
    lineArmRawDirX = 0;
    lineArmRawDirY = 0;
    lineReferenceDirX = dirX;
    lineReferenceDirY = dirY;
    currentLineDistance = magnitude;
    currentLinePoints = currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
    updateStraightLineVisual();
    return;
  }

  const dot = clamp(
    lineReferenceDirX * dirX + lineReferenceDirY * dirY,
    -1,
    1
  );
  const changeAngle = Math.acos(dot) * 180 / Math.PI;
  const breakAngle = Math.max(0, Number(CONFIG.straightLineBreakAngle) || 0);

  if (changeAngle > breakAngle) {
    invalidateStraightLineAttempt(true);
    return;
  }

  currentLineDistance += magnitude;
  currentLinePoints = currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
  updateStraightLineVisual();
}

function bankStraightLineAttempt() {
  let banked = 0;
  const bankSpeed = getRenderedAimSpeedForBank();
  const maxBankSpeed = Math.max(0, Number(CONFIG.straightLineBankMaxSpeed) || 0);
  const speedIsBankable = bankSpeed <= maxBankSpeed;
  const hasValidLine =
    CONFIG.straightLineEnabled &&
    lineEligible &&
    lineTracking &&
    !lineBroken;

  if (hasValidLine && speedIsBankable) {
    banked = Math.max(0, currentLinePoints);
    bankedScore += banked;
    updateScoreDisplay();
    hideStraightLineVisual(false, false);
  } else if (hasValidLine) {
    // A fast click still succeeds as gameplay, but this line banks zero.
    hideStraightLineVisual(false, false);
  } else {
    hideStraightLineVisual(true);
  }

  lineEligible = false;
  lineTracking = false;
  lineBroken = false;
  lineAwaitingFreshInput = false;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  currentLineDistance = 0;
  currentLinePoints = 0;
  syncRenderedAimSample();
  return banked;
}

function setAimTyperStraightLine(enabled) {
  CONFIG.straightLineEnabled = Boolean(enabled);
  if (!CONFIG.straightLineEnabled) {
    invalidateStraightLineAttempt(false);
  } else {
    // Enabling mid-target waits for the next correct click, preserving the
    // one-attempt-per-target rule.
    lineEligible = false;
    lineBroken = false;
    lineAwaitingFreshInput = false;
    hideStraightLineVisual(true);
    syncRenderedAimSample();
  }
  return CONFIG.straightLineEnabled;
}

window.setAimTyperStraightLine = setAimTyperStraightLine;

function updateTargetHoverState(force = false) {
  const targetLetter = currentWord()[typed.length] || null;
  const aimed = targetLetter ? aimedKey() : null;
  const nextHovered = aimed && aimed.dataset.key === targetLetter ? targetLetter : null;

  if (!force && nextHovered === hoveredTargetLetter) return;

  if (hoveredTargetLetter) {
    keyByLetter.get(hoveredTargetLetter)?.classList.remove("hover-target");
    activeKeyByLetter.get(hoveredTargetLetter)?.classList.remove("hover-target");
  }

  hoveredTargetLetter = nextHovered;

  if (hoveredTargetLetter) {
    keyByLetter.get(hoveredTargetLetter)?.classList.add("hover-target");
    activeKeyByLetter.get(hoveredTargetLetter)?.classList.add("hover-target");
  }
}

function scheduleTargetHoverUpdate(force = false) {
  if (force) hoverForcePending = true;
  if (hoverFrameId) return;

  hoverFrameId = window.requestAnimationFrame(() => {
    hoverFrameId = 0;
    const shouldForce = hoverForcePending;
    hoverForcePending = false;
    updateTargetHoverState(shouldForce);
  });
}

function randomFrom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

const activeParticles = [];
let particleFrameId = 0;

function easeOutCubic(value) {
  const t = clamp(value, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function rectsOverlap(a, b) {
  return !(
    a.right <= b.left ||
    a.left >= b.right ||
    a.bottom <= b.top ||
    a.top >= b.bottom
  );
}

function removeParticle(particle) {
  particle.anchor.remove();
  particle.glyph.remove();
}

function clearConfetti() {
  activeParticles.splice(0).forEach(removeParticle);
  if (particleFrameId) {
    window.cancelAnimationFrame(particleFrameId);
    particleFrameId = 0;
  }
}

function setConfettiEnabled(enabled) {
  CONFIG.confettiEnabled = Boolean(enabled);
  if (!CONFIG.confettiEnabled) clearConfetti();
  return CONFIG.confettiEnabled;
}

window.setAimTyperConfetti = setConfettiEnabled;

function updateParticles(timestamp) {
  particleFrameId = 0;

  const activeKey = keyboard.querySelector(".key.next-letter");
  const activeRect = activeKey ? activeKey.getBoundingClientRect() : null;

  for (let index = activeParticles.length - 1; index >= 0; index -= 1) {
    const particle = activeParticles[index];
    const elapsed = Math.max(0, timestamp - particle.startTime);
    const totalDuration = particle.shootDurationMs + particle.floatDurationMs;

    if (elapsed >= totalDuration) {
      removeParticle(particle);
      activeParticles.splice(index, 1);
      continue;
    }

    let x;
    let y;
    let rotation;
    let fadeOpacity;

    if (elapsed <= particle.shootDurationMs) {
      const progress = particle.shootDurationMs > 0
        ? elapsed / particle.shootDurationMs
        : 1;
      const eased = easeOutCubic(progress);

      x = particle.burstX * eased;
      y = particle.burstY * eased;
      rotation = particle.rotation * eased;
      fadeOpacity = 1;
    } else {
      const floatElapsed = elapsed - particle.shootDurationMs;
      const floatProgress = particle.floatDurationMs > 0
        ? clamp(floatElapsed / particle.floatDurationMs, 0, 1)
        : 1;

      x = particle.burstX + particle.floatX * floatProgress;
      y = particle.burstY + particle.floatY * floatProgress;
      rotation = particle.rotation + particle.floatRotation * floatProgress;
      fadeOpacity = 1 - floatProgress;
    }

    // Invisible world-space anchor: this receives the exact same CSS 3D
    // projection as the keyboard. The visible glyph is then composited in a
    // fixed overlay using the anchor's projected screen position.
    particle.anchor.style.transform = `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), ${particle.sourceDepth}px)`;

    const anchorRect = particle.anchor.getBoundingClientRect();
    const screenX = anchorRect.left + anchorRect.width / 2;
    const screenY = anchorRect.top + anchorRect.height / 2;

    particle.glyph.style.transform = `translate3d(${screenX}px, ${screenY}px, 0) translate(-50%, -50%) rotate(${rotation}deg)`;
    particle.glyph.style.opacity = String(fadeOpacity);

    // The screen compositor is always above inactive keys. To preserve the
    // illusion that the burst comes from behind the white target, hide a glyph
    // whenever its rendered bounds overlap the current active key.
    if (activeRect) {
      const glyphRect = particle.glyph.getBoundingClientRect();
      if (rectsOverlap(glyphRect, activeRect)) {
        particle.glyph.style.opacity = "0";
      }
    }
  }

  if (activeParticles.length > 0) {
    particleFrameId = window.requestAnimationFrame(updateParticles);
  }
}

function ensureParticleLoop() {
  if (particleFrameId || activeParticles.length === 0) return;
  particleFrameId = window.requestAnimationFrame(updateParticles);
}

function burstConfetti(key) {
  if (!CONFIG.confettiEnabled) return;

  const count = Math.max(0, Math.floor(CONFIG.confettiCount));
  if (count === 0) return;

  const slot = confettiKeyByLetter.get(key.dataset.key);
  if (!slot) return;

  const shootDistance = Math.max(0, CONFIG.confettiShootDistance);
  const floatDistance = Math.max(0, CONFIG.confettiFloatDistance);
  const shootDurationMs = Math.max(0, CONFIG.confettiShootDuration) * 1000;
  const floatDurationMs = Math.max(0, CONFIG.confettiFloatDuration) * 1000;
  const sourceDepth = Math.max(0, CONFIG.keyPopDepth);
  const startTime = performance.now();

  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const sideVariation = 0.72 + Math.random() * 0.42;
    const burstX = side * shootDistance * sideVariation;
    const burstY = (Math.random() - 0.5) * shootDistance * 0.46;
    const floatX = (Math.random() - 0.5) * 24;
    const floatY = floatDistance * (0.8 + Math.random() * 0.45);
    const rotation = (Math.random() - 0.5) * 120;
    const floatRotation = side * (20 + Math.random() * 35);

    const anchor = document.createElement("span");
    anchor.className = "confetti-world-anchor";
    slot.appendChild(anchor);

    const glyph = document.createElement("span");
    glyph.className = "confetti-screen-particle";
    glyph.textContent = randomFrom(CONFIG.confettiSymbols);
    glyph.style.color = randomFrom(CONFIG.confettiColors);
    glyph.style.fontSize = `${Math.max(1, CONFIG.confettiFontSize)}px`;
    confettiScreen.appendChild(glyph);

    activeParticles.push({
      anchor,
      glyph,
      startTime,
      shootDurationMs,
      floatDurationMs,
      sourceDepth,
      burstX,
      burstY,
      floatX,
      floatY,
      rotation,
      floatRotation
    });
  }

  ensureParticleLoop();
}

// Camera look: rotate ONE world around the viewer position.
// The keyboard, active-key overlay, confetti overlay, and enclosure all inherit
// this exact transform instead of each calculating their own camera perspective.
function applyView() {
  const transform = `rotateX(${-cameraPitch}deg) rotateY(${cameraYaw}deg)`;
  world.style.transform = transform;
  environmentWorld.style.transform = transform;
  scheduleTargetHoverUpdate();
}

// Optional cinematic/smoothed aim. Mouse input updates a target orientation,
// then the visible camera eases toward it. The damping is normalized to a
// 60 Hz reference so the feel stays consistent across frame rates.
function aimLerpFactor(deltaMs) {
  const strength = clamp(Number(CONFIG.aimLerpStrength) || 0, 0, 1);
  if (strength <= 0) return 0;
  if (strength >= 1) return 1;

  const frameScale = Math.max(0, deltaMs) / (1000 / 60);
  return 1 - Math.pow(1 - strength, frameScale);
}

function stopAimLerpLoop() {
  if (aimLerpFrameId) {
    window.cancelAnimationFrame(aimLerpFrameId);
    aimLerpFrameId = 0;
  }
  lastAimLerpTime = 0;
}

function updateAimLerp(timestamp) {
  aimLerpFrameId = 0;

  if (!CONFIG.aimLerpEnabled) {
    lastAimLerpTime = 0;
    return;
  }

  if (!lastAimLerpTime) lastAimLerpTime = timestamp;
  const deltaMs = Math.min(100, Math.max(0, timestamp - lastAimLerpTime));
  lastAimLerpTime = timestamp;

  const factor = aimLerpFactor(deltaMs || (1000 / 60));
  cameraYaw += (targetCameraYaw - cameraYaw) * factor;
  cameraPitch += (targetCameraPitch - cameraPitch) * factor;

  const yawRemaining = Math.abs(targetCameraYaw - cameraYaw);
  const pitchRemaining = Math.abs(targetCameraPitch - cameraPitch);

  if (yawRemaining < 0.001 && pitchRemaining < 0.001) {
    cameraYaw = targetCameraYaw;
    cameraPitch = targetCameraPitch;
    applyView();
    sampleRenderedAim(timestamp);
    lastAimLerpTime = 0;
    return;
  }

  applyView();
  sampleRenderedAim(timestamp);
  aimLerpFrameId = window.requestAnimationFrame(updateAimLerp);
}

function ensureAimLerpLoop() {
  if (!CONFIG.aimLerpEnabled || aimLerpFrameId) return;
  lastAimLerpTime = 0;
  aimLerpFrameId = window.requestAnimationFrame(updateAimLerp);
}

function setAimTyperAimLerp(enabled) {
  const nextEnabled = Boolean(enabled);
  const changed = CONFIG.aimLerpEnabled !== nextEnabled;
  const hadActiveLineOpportunity = lineEligible || lineTracking;

  CONFIG.aimLerpEnabled = nextEnabled;

  // Toggling either direction preserves the camera's current visible angle.
  targetCameraYaw = cameraYaw;
  targetCameraPitch = cameraPitch;

  if (changed && hadActiveLineOpportunity) {
    // A mode change invalidates the current unbanked motion, but the current
    // target may start a fresh attempt after NEW physical mouse input.
    beginStraightLineOpportunity();
  } else {
    syncRenderedAimSample();
  }

  if (nextEnabled) {
    ensureAimLerpLoop();
  } else {
    stopAimLerpLoop();
    applyView();
  }

  return CONFIG.aimLerpEnabled;
}

window.setAimTyperAimLerp = setAimTyperAimLerp;

function copyWarpToOverlays(letter, z, pitch, yaw) {
  const overlayKeys = [confettiKeyByLetter.get(letter), activeKeyByLetter.get(letter)];

  overlayKeys.forEach((overlayKey) => {
    if (!overlayKey) return;
    overlayKey.style.setProperty("--warp-z", `${z}px`);
    overlayKey.style.setProperty("--warp-pitch", `${pitch}deg`);
    overlayKey.style.setProperty("--warp-yaw", `${yaw}deg`);
  });
}

function warpKeys() {
  // Measure only the base keyboard curve. Active/preview pop displacement is
  // removed temporarily so it can never feed back into curvature calculation.
  clearKeyPopOffsets();

  // Temporarily measure with the world unrotated so the keyboard curve never
  // changes merely because the player is looking around.
  const previousTransform = world.style.transform;
  world.style.transform = "none";

  const keyboardRect = keyboard.getBoundingClientRect();
  const centerX = keyboardRect.left + keyboardRect.width / 2;
  const centerY = keyboardRect.top + keyboardRect.height / 2;
  const halfWidth = keyboardRect.width / 2 || 1;
  const halfHeight = keyboardRect.height / 2 || 1;

  letterKeys.forEach((key) => {
    const rect = key.getBoundingClientRect();
    const keyCenterX = rect.left + rect.width / 2;
    const keyCenterY = rect.top + rect.height / 2;

    const nx = clamp((keyCenterX - centerX) / halfWidth, -1, 1);
    const ny = clamp((keyCenterY - centerY) / halfHeight, -1, 1);

    const keyYaw = -nx * CONFIG.horizontalWarp;
    const keyPitch = ny * CONFIG.verticalWarp;

    const xDepth = Math.pow(Math.abs(nx), CONFIG.curvePower) * CONFIG.horizontalDepth;
    const yDepth = Math.pow(Math.abs(ny), CONFIG.curvePower) * CONFIG.verticalDepth;
    const z = xDepth + yDepth;
    const normal = localNormalFromWarp(keyPitch, keyYaw);

    keyGeometryByLetter.set(key.dataset.key, {
      warpZ: z,
      pitch: keyPitch,
      yaw: keyYaw,
      normalX: normal.x,
      normalY: normal.y,
      normalZ: normal.z
    });

    key.style.setProperty("--warp-z", `${z}px`);
    key.style.setProperty("--warp-pitch", `${keyPitch}deg`);
    key.style.setProperty("--warp-yaw", `${keyYaw}deg`);

    copyWarpToOverlays(key.dataset.key, z, keyPitch, keyYaw);
  });

  world.style.transform = previousTransform;

  // Restore the current active/preview states using the freshly calculated
  // local normals.
  updateKeyDimming();
}

function applyConfig() {
  const root = document.documentElement;

  root.style.setProperty("--perspective", `${CONFIG.perspective}px`);
  root.style.setProperty("--camera-z", `${CONFIG.perspective}px`);
  root.style.setProperty("--key-pop-duration", `${Math.max(0, CONFIG.keyPopDuration)}s`);

  root.style.setProperty("--font-family", cssFontFamily(CONFIG.fontFamily));
  root.style.setProperty("--score-font-family", cssFontFamily(CONFIG.scoreFontFamily));

  root.style.setProperty("--inactive-key-color", validHexColor(CONFIG.inactiveKeyColor, "#0d0d0d"));
  root.style.setProperty("--future-key-color", validHexColor(CONFIG.futureKeyColor, "#404040"));
  root.style.setProperty("--target-key-color", validHexColor(CONFIG.targetKeyColor, "#999999"));
  root.style.setProperty("--hover-key-color", validHexColor(CONFIG.hoverKeyColor, "#ffffff"));
  root.style.setProperty("--hit-key-color", validHexColor(CONFIG.hitKeyColor, "#0066ff"));
  root.style.setProperty("--inactive-key-text-color", validHexColor(CONFIG.inactiveKeyTextColor, "#666666"));
  root.style.setProperty("--future-key-text-color", validHexColor(CONFIG.futureKeyTextColor, "#ffffff"));
  root.style.setProperty("--target-key-text-color", validHexColor(CONFIG.targetKeyTextColor, "#ffffff"));
  root.style.setProperty("--hover-key-text-color", validHexColor(CONFIG.hoverKeyTextColor, "#000000"));
  root.style.setProperty("--hit-key-text-color", validHexColor(CONFIG.hitKeyTextColor, "#ffffff"));

  root.style.setProperty("--straight-line-color", validHexColor(CONFIG.straightLineColor, "#ffffff"));
  root.style.setProperty("--straight-line-broken-color", validHexColor(CONFIG.straightLineBrokenColor, "#555555"));
  root.style.setProperty(
    "--straight-line-thickness",
    `${Math.max(0.25, Number(CONFIG.straightLineThickness) || 1)}px`
  );
  root.style.setProperty(
    "--straight-line-opacity",
    String(clamp(CONFIG.straightLineOpacity, 0, 1))
  );
  root.style.setProperty(
    "--straight-line-fade-duration",
    `${Math.max(0, Number(CONFIG.straightLineFadeDuration) || 0)}s`
  );

  root.style.setProperty("--score-color", validHexColor(CONFIG.scoreColor, "#ffffff"));
  root.style.setProperty("--score-font-size", `${Math.max(1, Number(CONFIG.scoreFontSize) || 32)}px`);
  root.style.setProperty("--score-offset-x", `${Number(CONFIG.scoreOffsetX) || 0}px`);
  root.style.setProperty("--score-offset-y", `${Number(CONFIG.scoreOffsetY) || 0}px`);
  root.style.setProperty("--score-offset-z", `${Number(CONFIG.scoreOffsetZ) || 0}px`);

  root.style.setProperty(
    "--environment-opacity",
    String(clamp(CONFIG.environmentOpacity, 0, 1))
  );
  root.style.setProperty(
    "--environment-major-opacity",
    String(clamp(CONFIG.environmentMajorOpacity, 0, 1))
  );
  root.style.setProperty(
    "--environment-line-thickness",
    `${Math.max(0.25, Number(CONFIG.environmentLineThickness) || 1)}px`
  );
  root.style.setProperty(
    "--environment-box-grid-size",
    `${positiveNumber(CONFIG.environmentBoxGridSize, 160, 16)}px`
  );

  buildEnvironment();
  updateScoreDisplay();
  hideStraightLineVisual(true);
  warpKeys();
  applyView();
  syncRenderedAimSample();
}

function aimedKey() {
  const x = window.innerWidth / 2;
  const y = window.innerHeight / 2;
  const element = document.elementFromPoint(x, y);
  return element ? element.closest("#keyboard .key") : null;
}

function fireAtCrosshair() {
  const key = aimedKey();
  if (!key) return;

  const requiredLetter = currentWord()[typed.length] || null;
  const isCorrectTarget = key.dataset.key === requiredLetter;

  // Every clicked key flashes the configured hit color. Scoring/word progress
  // still only respond to the required target.
  flashKey(key);

  if (!isCorrectTarget) return;

  burstConfetti(key);
  bankStraightLineAttempt();
  const result = pressLetter(key.dataset.key);

  if (!result.correct) return;

  if (result.completed) {
    // Wait until the next word actually appears before arming the next line.
    startLineOnNextWord = true;
  } else {
    beginStraightLineOpportunity();
  }
}

// Mouse-look only. Physical keyboard input is intentionally unused.
document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== scene) return;

  // A new target waits for fresh physical input so residual lerp motion from
  // the previous flick cannot accidentally start the next scoring line.
  armStraightLineFromFreshInput(event);

  if (CONFIG.aimLerpEnabled) {
    targetCameraYaw = clamp(
      targetCameraYaw + event.movementX * CONFIG.mouseSensitivity,
      -CONFIG.maxYaw,
      CONFIG.maxYaw
    );

    targetCameraPitch = clamp(
      targetCameraPitch + event.movementY * CONFIG.mouseSensitivity,
      -CONFIG.maxPitch,
      CONFIG.maxPitch
    );

    ensureAimLerpLoop();
    return;
  }

  cameraYaw = clamp(
    cameraYaw + event.movementX * CONFIG.mouseSensitivity,
    -CONFIG.maxYaw,
    CONFIG.maxYaw
  );

  cameraPitch = clamp(
    cameraPitch + event.movementY * CONFIG.mouseSensitivity,
    -CONFIG.maxPitch,
    CONFIG.maxPitch
  );

  targetCameraYaw = cameraYaw;
  targetCameraPitch = cameraPitch;
  applyView();
  sampleRenderedAim();
});

document.addEventListener("mousedown", (event) => {
  event.preventDefault();

  if (document.pointerLockElement !== scene) {
    scene.requestPointerLock();
    return;
  }

  fireAtCrosshair();
});

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === scene) {
    syncRenderedAimSample();
    scheduleTargetHoverUpdate(true);
    return;
  }

  if (lineEligible || lineTracking) {
    beginStraightLineOpportunity();
  } else {
    syncRenderedAimSample();
  }
});

window.addEventListener("blur", () => {
  if (lineEligible || lineTracking) {
    beginStraightLineOpportunity();
  } else {
    syncRenderedAimSample();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (lineEligible || lineTracking)) {
    beginStraightLineOpportunity();
  } else if (!document.hidden) {
    syncRenderedAimSample();
  }
});

let resizeFrameId = 0;

window.addEventListener("resize", () => {
  window.cancelAnimationFrame(resizeFrameId);
  resizeFrameId = window.requestAnimationFrame(() => {
    warpKeys();
    applyView();
    updateStraightLineVisual();
    scheduleTargetHoverUpdate(true);
  });
});

renderWord();
applyConfig();
