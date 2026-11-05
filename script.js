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
  wordBankingEnabled: true, // true = successful stroke points bank when the current word completes.
  perfectWordStackingEnabled: true, // true = perfectly connected words stay on screen and stack until a line breaks. Needs straightLineEnabled and wordBankingEnabled.
  wordBankConsumeRate: 20, // aim-line angular degrees consumed per second.
  consumptionHeadOpacity: 1.0, // 0-1. Brightness of the leading point on the edge of a consuming aim line.
  consumptionHeadLength: 1.5,  // degrees. Angular length of the bright leading point.
  keyOutlinePoints: 1,         // points each clicked key outline adds when the eating reaches it.
  keyOutlineFlashOpacity: 1.0, // 0-1. Outline brightness for the brief flash just before it disappears.
  keyOutlineFlashMs: 100,      // ms. How long the outline flash lasts before the outline disappears.
  straightLineColor: "#ffffff",
  straightLineBrokenColor: "#555555",
  straightLineThickness: 2,       // px.
  straightLineOpacity: 0.5,       // 0-1. Normal aim line brightness (kept below 1 so the consumption head stands out).
  straightLineBreakAngle: 15,     // degrees from the initial rendered movement direction.
  straightLineFlickRequired: true, // true = enforce the raw physical flick gate. false = no flick gate.
  straightLineFlickBurstWindowMs: 150, // ms. Fastest raw movement window used for the burst shape.
  straightLineFlickBurstRatio: 0.75,   // 0-1. Fraction of total raw distance required inside the fastest window.
  straightLineFlickMinBurstDegrees: 1, // view degrees. Minimum movement inside the fastest window; 0 disables it.
  flickDebugEnabled: false,            // true = show the last five flick strokes; false = no debug work or history.
  straightLineMinStep: 0.01,      // minimum rendered angular movement (degrees) to count.
  straightLineSettleSpeed: 6,     // deg/s. Falling to/below this can resolve the single movement burst.
  straightLineSettleConfirmMs: 35, // ms. Confirms low-speed target landings and final rendered full stops.
  straightLineResumeBreakSpeed: 8,// deg/s. Re-accelerating to/above this after settling breaks the line.
  straightLineMinSettleDistance: 0.25, // degrees. Prevents near-zero movement from settling/banking.
  straightLineArmSkipSamples: 1,  // meaningful rendered samples ignored after fresh raw input arms a new attempt.
  straightLinePointsPerDegree: 1,
  straightLineFadeDuration: 0.15, // seconds.
  straightLineWorldDistance: 500, // world px. Radius of the invisible aim shell used only for line rendering.
  straightLineArcMaxSegments: 32, // maximum reusable 3D pieces used to draw the spherical aim line.
  straightLineArcDegreesPerSegment: 3, // target angular span per visual segment.
  straightLineArcSegmentOverlap: 0.75, // world px. Tiny overlap that hides seams between aim-line pieces.
  aimLineBakingEnabled: true,      // true = frozen aim lines are painted on one canvas plane in the world. false = every line stays 3D pieces.
  aimLineBakePlaneDistance: 400,   // world px from the camera pivot. Must stay nearer than the keys and straightLineWorldDistance.
  aimLineBakeResolution: 1.5,      // canvas pixels per plane px, before devicePixelRatio. Higher = sharper, more memory.
  straightLineLandedExitGraceMs: 35, // ms. Tiny target-edge flicker grace after a valid landing.

  // Aim-line tick sound (procedural Web Audio).
  soundEnabled: true,            // true/false. Master toggle for all procedural sound.
  soundVolume: 0.02,             // 0-1. Peak loudness of one tick.
  soundTickSpacingDegrees: 2,        // degrees of drawn line per tick at steady speed, so tick rate = line speed / this. Smaller = more ticks.
  soundTickPitchHz: 8000,        // Hz. Center frequency of the click (bandpass).
  soundTickPitchVariation: 0.05, // 0-1. Random +/- spread so ticks do not sound identical.
  soundTickDecayMs: 75,          // ms. How quickly one tick fades out.
  soundTickMinGapMs: 20,             // ms. Shortest gap between ticks (20 = at most 50 per second) so fast flicks stay distinct clicks.
  soundTickMinSpeedDegPerSec: 1,    // deg/s. Below this line speed ticking stops, which removes the long slow tail.
  soundTickSpeedSmoothingMs: 20,     // ms. How much the measured line speed is smoothed. Larger = steadier rhythm, slower to follow speed changes.

  // Banked-point counter below the keyboard.
  scoreEnabled: true,
  scoreColor: "#ffffff",
  scoreFontSize: 32,
  scoreFontFamily: "JetBrains Mono",
  scoreOffsetX: 0,
  scoreOffsetY: 50,
  scoreOffsetZ: 0,
  scoreRounding: 0,
  scoreBrightness: 0.75,        // 0-1. Resting score brightness.
  scoreBankFlashBrightness: 1,  // peak brightness of the overall total's pulse, when a stack finishes banking into it.
  scoreBankBeatDepth: 10,       // px. Positive Z movement toward the player on the overall total's pulse, when a stack finishes banking into it.
  scoreBankBeatScale: 1.2,      // multiplier. Peak scale of the overall total's pulse, when a stack finishes banking into it.
  scoreBankBeatOriginX: 0,      // px. Positive moves the score scale origin right from visual center.
  scoreBankBeatOriginY: 0,      // px. Positive moves the score scale origin down from visual center.
  scoreBankBeatOriginVisualizerEnabled: false, // true = show a green dot at the exact scale origin for tuning.
  scoreBankBeatInDuration: 0.05,// seconds. Overall total's pulse: depth, brightness, and scale use ease-out toward the peak.
  scoreBankBeatOutDuration: 0.05,// seconds. Overall total's pulse: depth, brightness, and scale use ease back to rest.

  chainMultiplierEnabled: true,   // true = multiply incoming points by the chain multiplier and show it in the bank rows.
  chainMultiplierStep: 0.2,       // multiplier added per confirmed word in the chain (x1, x1.2, x1.4, ...).
  bankRowsFontSize: 18,      // px. Text size of the equation and stack rows under the keyboard.
  bankRowsOpacity: 0.85,     // 0-1.
  bankRowsGap: 4,            // px between stacked row pairs.
  bankRowsDecimals: 1,       // decimals shown in the equation and stack rows.
  bankDrainRate: 40,         // points per second the stack total drains into the overall total. 0 = instant.
  bankRowPulseScale: 1.35,       // multiplier. Peak scale of the multiplier and worth pulses in the equation row.
  bankRowPulseInDuration: 0.08,  // seconds. Ease-out up to the row pulse's peak.
  bankRowPulseOutDuration: 0.3,  // seconds. Ease back to rest after the row pulse's peak.
  bankDrainMaxDuration: 3,   // seconds. A very large stack never drains slower than this. 0 = no cap.

  // Global project font. Google Fonts is loaded in index.html; monospace is the fallback.
  fontFamily: "JetBrains Mono",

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
  "signal", "system", "object", "string", "number", "logic", "memory", "binary", "thread", "click",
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
const outlineKeyboard = document.getElementById("outlineKeyboard");
const activeKeyboard = document.getElementById("activeKeyboard");
const environment = document.getElementById("environment");
const scoreEl = document.getElementById("score");
const scoreValueEl = document.getElementById("scoreValue");
const scoreOriginVisualizerEl = document.getElementById("scoreOriginVisualizer");
const bankRowsEl = document.getElementById("bankRows");
const straightLineWorldLayer = document.getElementById("straightLineWorldLayer");
let straightLineArcGroups = [];
let activeArcGroup = null;
let committedWordArcs = [];
// Frozen aim lines are painted once on this single plane instead of being kept
// as many 3D pieces. The camera only rotates around its pivot, so a line projected
// through the pivot onto any surface looks identical from every view.
const bakedLineCanvas = document.createElement("canvas");
bakedLineCanvas.className = "straight-line-bake-plane";
straightLineWorldLayer.appendChild(bakedLineCanvas);
const bakedLineContext = bakedLineCanvas.getContext("2d");
let bakedArcGroups = [];
let bakedLinePaintQueued = false;
let bakedPlaneHalfWidth = 0;
let bakedPlaneHalfHeight = 0;
let bakedPlaneScale = 1;
let wordBankTransfers = [];
let wordBankTransferFrameId = 0;
let scoreDrains = [];
let wordBankTransferGeneration = 0;
let nextWordBankTransferId = 1;
let scoreDisplayOverride = null;
let scoreBankBeatAnimation = null;
let appliedWordBankingEnabled = Boolean(CONFIG.wordBankingEnabled);
let appliedPerfectWordStacking = Boolean(CONFIG.perfectWordStackingEnabled);
// Perfect word stacking. A finished word whose own letters were all joined by
// straight lines is held (not eaten) until the next word's first click shows
// whether the connector line to it is straight too.
let heldWordAwaitingConnector = false;
// True once any letter after the first in the current word had no straight line.
let currentWordHasMissedLink = false;
// Chain multiplier (display only). Confirmed words currently held in the stack.
let chainWordCount = 0;

const letterKeys = [...keyboard.querySelectorAll("[data-key]")];
const keyByLetter = new Map(letterKeys.map((key) => [key.dataset.key, key]));

// Duplicate only the keyboard geometry. All two layers sit inside ONE world,
// so camera perspective is calculated once and remains identical for all of them.
activeKeyboard.innerHTML = keyboard.innerHTML;
outlineKeyboard.innerHTML = keyboard.innerHTML;

const activeKeys = [...activeKeyboard.querySelectorAll("[data-key]")];
const activeKeyByLetter = new Map(activeKeys.map((key) => [key.dataset.key, key]));
const outlineKeys = [...outlineKeyboard.querySelectorAll("[data-key]")];
const outlineKeyByLetter = new Map(outlineKeys.map((key) => [key.dataset.key, key]));

// Cached base geometry for each key. Pop motion is derived from the same
// rotations that make the curved key face the player, so the key extrudes
// along its own outward normal instead of one shared world-Z direction.
const keyGeometryByLetter = new Map();

// Straight-line banking evaluates rendered camera movement (post-lerp).
const LINE_STATE = Object.freeze({
  IDLE: "idle",
  WAITING: "waiting",
  ARMED: "armed",
  DEPARTURE: "departure",
  TRACKING: "tracking",
  LANDED: "landed",
  BROKEN: "broken"
});

let bankedScore = 0;
let pendingWordPoints = 0;
let lineState = LINE_STATE.IDLE;
let lineAttemptId = 0;
let lineReferenceDirX = 0;
let lineReferenceDirY = 0;
let lineLastValidDirX = 0;
let lineLastValidDirY = 0;
let lineHasBeenAboveSettleSpeed = false;
let currentLineDistance = 0;
let currentLinePoints = 0;
let landedLinePoints = 0;
let lineOriginYaw = 0;
let lineOriginPitch = 0;
let lineStartYaw = null;
let lineStartPitch = null;
let lineEndYaw = null;
let lineEndPitch = null;
let landedIncomingDirX = 0;
let landedIncomingDirY = 0;
let landedAtTime = 0;
let previousRenderedYaw = cameraYaw;
let previousRenderedPitch = cameraPitch;
let previousRenderedSampleTime = performance.now();
let renderedAimSpeed = 0;
let renderedAimIdleTimer = 0;
let settleCandidateTimer = 0;
let landedExitTimer = 0;
let lineArmSkipSamplesRemaining = 0;
let lineArmRawDirX = 0;
let lineArmRawDirY = 0;
let lineRawGateActive = false;
let lineRawSamples = [];
let lineRawWindowStartIndex = 0;
let lineRawSampleCount = 0;
let lineRawTotalDistance = 0;
let lineRawWindowDistance = 0;
let lineRawMaxWindowDistance = 0;
let lineRawBurstRatio = 0;
let lineRawBurstViewDegrees = 0;
let lineRawQualified = false;
let lineRawFinalEvaluated = false;
let lineRawFinalPassed = false;
let lineRawWasVisible = false;
const FLICK_DEBUG_MAX_STROKES = 5;
let flickDebugReadoutEl = null;
let flickDebugEntries = [];
let lineDepartureKeyLetter = null;
let hoveredTargetLetter = null;
let hoverFrameId = 0;
let hoverForcePending = false;
let pendingNextWordDepartureKeyLetter = null;
let lineArrivalLocked = false;
let keyOutlineTokens = [];
let nextKeyOutlineTokenId = 1;
let lastClickOutlineToken = null;
let lastCommittedLineRef = null;
let lineTickLastLength = 0;
let lineTickLastTime = 0;
let lineTickSpeed = -1; // smoothed drawn-line speed in deg/s; -1 = not measured yet.
let lineTickPhase = 0; // 0..1 position between ticks.
const keyOutlineStateByLetter = new Map();

[...activeKeys, ...outlineKeys].forEach((key) => {
  key.tabIndex = -1;
  key.removeAttribute("aria-label");
  // Overlay visuals use data-key / pseudo-elements only. The copied (transparent)
  // letter text would still be painted on every overlay layer each frame.
  key.textContent = "";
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

  const thickness = Math.max(0.25, Number(CONFIG.environmentLineThickness) || 1);
  const opacity = clamp(CONFIG.environmentOpacity, 0, 1);

  // Only interior divisions are drawn here. The twelve physical box edges are
  // rendered once by buildBoxEnvironment(), preventing bright/doubled borders.
  // All divisions live in one SVG background so each wall stays one element
  // instead of one 3D layer per line.
  let path = "";
  for (let column = 1; column < columns; column += 1) {
    path += `M${column * cellSize} 0V${height}`;
  }

  for (let row = 1; row < rows; row += 1) {
    path += `M0 ${row * cellSize}H${width}`;
  }

  if (!path) {
    face.style.backgroundImage = "none";
    return;
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<path d="${path}" fill="none" stroke="rgba(255,255,255,${opacity})" stroke-width="${thickness}" shape-rendering="crispEdges"/>` +
    `</svg>`;

  face.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  face.style.backgroundSize = "100% 100%";
  face.style.backgroundRepeat = "no-repeat";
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

// CSS "ease-out" is cubic-bezier(0, 0, 0.58, 1); "ease" is cubic-bezier(0.25, 0.1, 0.25, 1).
function cubicBezierEase(x1, y1, x2, y2, t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let u = t;
  for (let i = 0; i < 8; i += 1) {
    const inverse = 1 - u;
    const x = 3 * inverse * inverse * u * x1 + 3 * inverse * u * u * x2 + u * u * u - t;
    const dx = 3 * inverse * inverse * x1 + 6 * inverse * u * (x2 - x1) + 3 * u * u * (1 - x2);
    if (Math.abs(x) < 1e-6 || Math.abs(dx) < 1e-6) break;
    u = clamp(u - x / dx, 0, 1);
  }
  const inverse = 1 - u;
  return 3 * inverse * inverse * u * y1 + 3 * inverse * u * u * y2 + u * u * u;
}

const easeOut = (t) => cubicBezierEase(0, 0, 0.58, 1, t);

const keyPopStates = new Map();
const letterKeyByLetter = new Map(letterKeys.map((key) => [key.dataset.key, key]));
let keyPopFrameId = 0;

function keyPopDistanceAt(letter, now) {
  const state = keyPopStates.get(letter);
  if (!state) return 0;
  if (state.duration <= 0 || now >= state.startTime + state.duration) return state.end;
  const t = Math.max(0, now - state.startTime) / state.duration;
  return state.start + (state.end - state.start) * easeOut(t);
}

// Follows the CSS transition rules, including the shortened duration when a
// running transition is sent back to where it started.
function setKeyPopTarget(letter, target, now) {
  const state = keyPopStates.get(letter);
  const baseDuration = Math.max(0, Number(CONFIG.keyPopDuration) || 0) * 1000;
  if (!state) {
    keyPopStates.set(letter, {
      start: 0, end: target, startTime: now,
      duration: target === 0 ? 0 : baseDuration,
      reversingStart: 0, reversingFactor: 1
    });
    return;
  }
  if (state.end === target) return;

  const current = keyPopDistanceAt(letter, now);
  const running = state.duration > 0 && now < state.startTime + state.duration;
  if (running && target === state.reversingStart) {
    const t = Math.max(0, now - state.startTime) / state.duration;
    const factor = clamp(
      Math.abs(easeOut(t) * state.reversingFactor + (1 - state.reversingFactor)),
      0,
      1
    );
    keyPopStates.set(letter, {
      start: current, end: target, startTime: now,
      duration: baseDuration * factor,
      reversingStart: state.end, reversingFactor: factor
    });
    return;
  }

  keyPopStates.set(letter, {
    start: current, end: target, startTime: now, duration: baseDuration,
    reversingStart: current, reversingFactor: 1
  });
}

// Writes the pop offsets of keys that are moving, and stops itself when none are.
// A key is written once more after its pop ends, so it lands exactly on its target.
// The active proxy uses the same distance as its base key.
function renderKeyPops() {
  if (keyPopFrameId) {
    window.cancelAnimationFrame(keyPopFrameId);
    keyPopFrameId = 0;
  }

  const now = performance.now();
  let animating = false;
  keyPopStates.forEach((state, letter) => {
    const moving = state.duration > 0 && now < state.startTime + state.duration;
    if (!moving && state.settled) return;

    const distance = keyPopDistanceAt(letter, now);
    setKeyPopDistance(letterKeyByLetter.get(letter), distance);
    setKeyPopDistance(activeKeyByLetter.get(letter), distance);

    if (moving) {
      animating = true;
    } else {
      state.settled = true;
    }
  });

  if (animating) keyPopFrameId = window.requestAnimationFrame(renderKeyPops);
}

function updateKeyDimming() {
  const word = currentWord();
  const nextLetter = word[typed.length] || null;
  const followingLetter = word[typed.length + 1] || null;
  const fullPop = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const previewPop = fullPop * clamp(CONFIG.followingPopRatio, 0, 1);
  const now = performance.now();

  letterKeys.forEach((key) => {
    const letter = key.dataset.key;
    const isNext = letter === nextLetter;
    const isFollowing = !isNext && letter === followingLetter;
    key.classList.toggle("next-letter", isNext);
    key.classList.toggle("following-letter", isFollowing);
    key.classList.remove("future-letter");
    key.classList.toggle("dimmed", !isNext && !isFollowing);
    key.classList.remove("hover-target");
    setKeyPopTarget(letter, isNext ? fullPop : (isFollowing ? previewPop : 0), now);

    const activeProxy = activeKeyByLetter.get(letter);
    if (activeProxy) {
      activeProxy.classList.toggle("next-letter", isNext);
      activeProxy.classList.remove("hover-target");
    }
  });
  renderKeyPops();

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

  if (pendingNextWordDepartureKeyLetter) {
    const departureKeyLetter = pendingNextWordDepartureKeyLetter;
    pendingNextWordDepartureKeyLetter = null;
    beginStraightLineOpportunity(departureKeyLetter);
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

function flashKey(letter) {
  if (!letter) return;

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

function chainMultiplierValue() {
  if (!CONFIG.chainMultiplierEnabled) return 1;
  const step = Number(CONFIG.chainMultiplierStep);
  const safeStep = Number.isFinite(step) && step >= 0 ? step : 0.2;
  return 1 + safeStep * chainWordCount;
}

function setChainWordCount(count) {
  chainWordCount = Math.max(0, Math.floor(count));
}

function updateScoreDisplay() {
  const displayValue = scoreDisplayOverride ?? bankedScore;
  scoreValueEl.textContent = formatScore(displayValue);
  updateBankRows();
  scoreEl.classList.toggle("is-hidden", !CONFIG.scoreEnabled);
  scoreOriginVisualizerEl.classList.toggle(
    "is-visible",
    Boolean(CONFIG.scoreBankBeatOriginVisualizerEnabled)
  );
}

function scoreBrightnessFilter(value) {
  return `brightness(${Math.max(0, Number(value) || 0)})`;
}

// Overall-number pulse. It animates only #scoreValue (the number); the container
// and the bank rows are never touched, so they neither move nor brighten with it.
function resetScoreBankBeatVisual(cancelAnimation = true) {
  if (cancelAnimation && scoreBankBeatAnimation) {
    scoreBankBeatAnimation.cancel();
  }
  scoreBankBeatAnimation = null;
  // Clear animation-owned inline properties so the CSS resting state applies again.
  scoreValueEl.style.transform = "";
  scoreValueEl.style.filter = "";
}

function triggerScoreBankBeat() {
  if (!CONFIG.scoreEnabled) {
    resetScoreBankBeatVisual(true);
    return;
  }

  const inDuration = Math.max(0, Number(CONFIG.scoreBankBeatInDuration) || 0);
  const outDuration = Math.max(0, Number(CONFIG.scoreBankBeatOutDuration) || 0);
  const totalDuration = inDuration + outDuration;
  const restBrightness = clamp(CONFIG.scoreBrightness, 0, 1);
  const flashBrightness = Math.max(0, Number(CONFIG.scoreBankFlashBrightness) || 0);
  const beatDepth = Number(CONFIG.scoreBankBeatDepth) || 0;
  const beatScale = Math.max(0.01, Number(CONFIG.scoreBankBeatScale) || 1);

  resetScoreBankBeatVisual(true);

  if (totalDuration <= 0 || typeof scoreValueEl.animate !== "function") {
    return;
  }

  // The container's resting brightness multiplies the number's own brightness,
  // so the number's peak is scaled to reach the configured flash overall.
  const numberPeakBrightness = restBrightness > 0 ? flashBrightness / restBrightness : 1;
  const peakOffset = clamp(inDuration / totalDuration, 0, 1);

  const animation = scoreValueEl.animate(
    [
      {
        transform: "translateZ(0px) scale(1)",
        filter: scoreBrightnessFilter(1),
        offset: 0,
        easing: "ease-out"
      },
      {
        transform: `translateZ(${beatDepth}px) scale(${beatScale})`,
        filter: scoreBrightnessFilter(numberPeakBrightness),
        offset: peakOffset,
        easing: "ease"
      },
      {
        transform: "translateZ(0px) scale(1)",
        filter: scoreBrightnessFilter(1),
        offset: 1
      }
    ],
    {
      duration: totalDuration * 1000,
      iterations: 1,
      fill: "none"
    }
  );

  scoreBankBeatAnimation = animation;
  animation.addEventListener("finish", () => {
    if (scoreBankBeatAnimation === animation) scoreBankBeatAnimation = null;
  }, { once: true });
}

// Row pulse: scales one part of an equation row. Restarts rather than stacks, and
// only ever touches the element it is given (never the container or the number).
function pulseBankRowElement(element) {
  if (!element || typeof element.animate !== "function") return;
  if (element.bankPulseAnimation) element.bankPulseAnimation.cancel();

  const inDuration = Math.max(0, Number(CONFIG.bankRowPulseInDuration) || 0);
  const outDuration = Math.max(0, Number(CONFIG.bankRowPulseOutDuration) || 0);
  const totalDuration = inDuration + outDuration;
  if (totalDuration <= 0) return;
  const peakScale = Math.max(0.01, Number(CONFIG.bankRowPulseScale) || 1);

  const animation = element.animate(
    [
      { transform: "scale(1)", offset: 0, easing: "ease-out" },
      { transform: `scale(${peakScale})`, offset: inDuration / totalDuration, easing: "ease" },
      { transform: "scale(1)", offset: 1 }
    ],
    { duration: totalDuration * 1000, iterations: 1, fill: "none" }
  );

  element.bankPulseAnimation = animation;
  animation.addEventListener("finish", () => {
    if (element.bankPulseAnimation === animation) element.bankPulseAnimation = null;
  }, { once: true });
}

function maxWordArcGroupCapacity() {
  const maxWordLength = words.reduce((maximum, word) => Math.max(maximum, word.length), 1);
  return Math.max(1, maxWordLength);
}

function clearArcGroupFadeTimer(group) {
  if (!group || !group.fadeTimer) return;
  window.clearTimeout(group.fadeTimer);
  group.fadeTimer = 0;
}

function hideArcGroupHead(group) {
  if (!group || !group.head) return;
  group.head.style.opacity = "0";
  group.head.style.width = "0px";
}

function clearArcGroupSegments(group) {
  if (!group) return;
  group.segments.forEach((segment) => {
    segment.style.opacity = "0";
    segment.style.width = "0px";
  });
  hideArcGroupHead(group);
  group.activeSegmentCount = 0;
  group.element.classList.remove("is-broken", "is-shown");
  group.broken = false;
}

function resetArcGroup(group, release = true) {
  if (!group) return;
  // A line that is gone can no longer hold any key outline back.
  if (group.lineRef) {
    group.lineRef.started = true;
    group.lineRef.finished = true;
    group.lineRef = null;
  }
  unbakeArcGroup(group);
  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  clearArcGroupSegments(group);
  group.committed = false;
  group.startYaw = null;
  group.startPitch = null;
  group.endYaw = null;
  group.endPitch = null;
  group.bankPoints = 0;
  group.basePoints = 0;
  group.multiplier = 1;
  group.inUse = !release;
}

function createStraightLineArcGroup(segmentCount) {
  const element = document.createElement("div");
  element.className = "straight-line-arc-group";
  const group = {
    element,
    segments: [],
    activeSegmentCount: 0,
    inUse: false,
    committed: false,
    broken: false,
    fadeTimer: 0,
    visualGeneration: 0,
    head: null,
    lineRef: null,
    startYaw: null,
    startPitch: null,
    endYaw: null,
    endPitch: null,
    bankPoints: 0,
    basePoints: 0,
    multiplier: 1,
    baked: false,
    bakedPoints: null
  };

  for (let index = 0; index < segmentCount; index += 1) {
    const segment = document.createElement("div");
    segment.className = "straight-line-segment";
    segment.style.width = "0px";
    segment.style.opacity = "0";
    element.appendChild(segment);
    group.segments.push(segment);
  }

  // One extra piece, appended last so it draws over the line. Used only as
  // the bright leading point while an aim line is being consumed.
  const head = document.createElement("div");
  head.className = "straight-line-segment";
  head.style.width = "0px";
  head.style.opacity = "0";
  element.appendChild(head);
  group.head = head;

  straightLineWorldLayer.appendChild(element);
  return group;
}

function arcGroupHasGeometry(group) {
  if (!group) return false;
  return [group.startYaw, group.startPitch, group.endYaw, group.endPitch].every(Number.isFinite);
}

function snapshotArcGroup(group) {
  if (!group || !group.inUse) return null;
  return {
    committed: Boolean(group.committed),
    broken: Boolean(group.broken),
    startYaw: group.startYaw,
    startPitch: group.startPitch,
    endYaw: group.endYaw,
    endPitch: group.endPitch,
    bankPoints: Math.max(0, Number(group.bankPoints) || 0),
    lineRef: group.lineRef || null
  };
}

function ensureStraightLineArcGroupPool() {
  const requiredGroupCount = maxWordArcGroupCapacity();
  const requiredSegmentCount = boundedInteger(CONFIG.straightLineArcMaxSegments, 32, 1, 128);
  const segmentCountMatches = straightLineArcGroups.every(
    (group) => group.segments.length === requiredSegmentCount
  );

  // Dynamic growth caused by overlapping completed-word transfers is allowed
  // to remain in the reusable pool. Only guarantee the baseline word capacity.
  if (segmentCountMatches && straightLineArcGroups.length >= requiredGroupCount) return;

  // If only the baseline group count is short, grow discretely now without
  // disturbing any in-use groups. This never runs inside the animation frame.
  if (segmentCountMatches) {
    while (straightLineArcGroups.length < requiredGroupCount) {
      straightLineArcGroups.push(createStraightLineArcGroup(requiredSegmentCount));
    }
    return;
  }

  // Segment-capacity changes require rebuilding every group. Completed-word
  // transfers are already-earned gameplay results, so finish them exactly
  // before rebuilding instead of risking stale ownership or lost points.
  finishAllWordBankTransfersImmediately();

  const activeSnapshot = snapshotArcGroup(activeArcGroup);
  const committedSnapshots = committedWordArcs
    .map(snapshotArcGroup)
    .filter(Boolean);

  straightLineArcGroups.forEach((group) => clearArcGroupFadeTimer(group));
  straightLineArcGroups.forEach((group) => group.element.remove());
  straightLineArcGroups = [];
  activeArcGroup = null;
  committedWordArcs = [];
  bakedArcGroups = [];
  queueBakedLinePaint();

  const rebuiltCount = Math.max(
    requiredGroupCount,
    committedSnapshots.length + (activeSnapshot ? 1 : 0)
  );

  for (let index = 0; index < rebuiltCount; index += 1) {
    straightLineArcGroups.push(createStraightLineArcGroup(requiredSegmentCount));
  }

  committedSnapshots.forEach((snapshot) => {
    const group = acquireFreeArcGroup(false);
    Object.assign(group, snapshot, { inUse: true, committed: true, broken: false });
    committedWordArcs.push(group);
    placeCommittedArc(group);
  });

  if (activeSnapshot) {
    const group = acquireFreeArcGroup(false);
    Object.assign(group, activeSnapshot, { inUse: true, committed: false });
    activeArcGroup = group;
    renderArcGroup(group, Boolean(activeSnapshot.broken));
  }
}

function acquireFreeArcGroup(ensurePool = true) {
  if (ensurePool) ensureStraightLineArcGroupPool();

  let group = straightLineArcGroups.find((candidate) => !candidate.inUse);

  // Completed-word transfers can overlap the next word. If every preallocated
  // group is owned, grow the reusable pool once at acquisition time.
  if (!group) {
    const segmentCount = boundedInteger(CONFIG.straightLineArcMaxSegments, 32, 1, 128);
    group = createStraightLineArcGroup(segmentCount);
    straightLineArcGroups.push(group);
  }

  resetArcGroup(group, false);
  return group;
}

function ensureActiveArcGroup() {
  if (activeArcGroup?.inUse && !activeArcGroup.committed) return activeArcGroup;
  activeArcGroup = acquireFreeArcGroup();
  return activeArcGroup;
}

function releaseArcGroup(group) {
  if (!group) return;
  resetArcGroup(group, true);
}

function releaseActiveArcGroup() {
  if (!activeArcGroup) return;
  releaseArcGroup(activeArcGroup);
  activeArcGroup = null;
}

function bakedPlaneDistance() {
  return Math.max(50, Number(CONFIG.aimLineBakePlaneDistance) || 400);
}

// Where the ray from the camera pivot through this orientation meets the plane.
function bakedPlanePoint(yawDegrees, pitchDegrees) {
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);
  const forward = cosPitch * Math.cos(yaw);
  if (forward < 0.2) return null;

  const distance = bakedPlaneDistance();
  return {
    x: distance * cosPitch * Math.sin(yaw) / forward,
    y: distance * Math.sin(pitch) / forward
  };
}

// Same yaw/pitch interpolation as the 3D pieces. Null means the line does not
// fit on the plane, so it stays as 3D pieces instead of being cut off.
function bakedPointsForArc(group) {
  const deltaYaw = group.endYaw - group.startYaw;
  const deltaPitch = group.endPitch - group.startPitch;
  const degreesPerSegment = Math.max(0.25, Number(CONFIG.straightLineArcDegreesPerSegment) || 3);
  const steps = clamp(
    Math.ceil(Math.hypot(deltaYaw, deltaPitch) / degreesPerSegment),
    1,
    group.segments.length
  );
  const points = [];

  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const point = bakedPlanePoint(group.startYaw + deltaYaw * t, group.startPitch + deltaPitch * t);
    if (!point || Math.abs(point.x) > bakedPlaneHalfWidth || Math.abs(point.y) > bakedPlaneHalfHeight) {
      return null;
    }
    points.push(point);
  }

  return points;
}

function paintBakedLines() {
  bakedLinePaintQueued = false;
  const width = bakedLineCanvas.width;
  const height = bakedLineCanvas.height;
  bakedLineContext.setTransform(1, 0, 0, 1, 0, 0);
  bakedLineContext.clearRect(0, 0, width, height);

  // An empty plane is not drawn at all.
  bakedLineCanvas.style.display = bakedArcGroups.length > 0 ? "block" : "none";
  if (bakedArcGroups.length === 0) return;

  const thickness = Math.max(0.25, Number(CONFIG.straightLineThickness) || 1);
  const shellRadius = Math.max(1, Number(CONFIG.straightLineWorldDistance) || 500);
  bakedLineContext.setTransform(bakedPlaneScale, 0, 0, bakedPlaneScale, width / 2, height / 2);
  bakedLineContext.strokeStyle = validHexColor(CONFIG.straightLineColor, "#ffffff");
  bakedLineContext.globalAlpha = clamp(CONFIG.straightLineOpacity, 0, 1);
  // Same on-screen width as a piece on the aim shell.
  bakedLineContext.lineWidth = thickness * bakedPlaneDistance() / shellRadius;
  bakedLineContext.lineCap = "butt";
  bakedLineContext.lineJoin = "round";

  bakedArcGroups.forEach((group) => {
    bakedLineContext.beginPath();
    group.bakedPoints.forEach((point, index) => {
      if (index === 0) bakedLineContext.moveTo(point.x, point.y);
      else bakedLineContext.lineTo(point.x, point.y);
    });
    bakedLineContext.stroke();
  });
}

// Runs after the current task and before the browser draws, so several changes
// share one repaint and a line swapping to or from pieces never skips a frame.
function queueBakedLinePaint() {
  if (bakedLinePaintQueued) return;
  bakedLinePaintQueued = true;
  queueMicrotask(paintBakedLines);
}

function unbakeArcGroup(group) {
  if (!group || !group.baked) return;
  group.baked = false;
  group.bakedPoints = null;
  bakedArcGroups = bakedArcGroups.filter((candidate) => candidate !== group);
  queueBakedLinePaint();
}

function bakeArcGroup(group) {
  if (!CONFIG.aimLineBakingEnabled || !group?.inUse || !arcGroupHasGeometry(group)) return false;

  const points = bakedPointsForArc(group);
  if (!points) return false;

  group.bakedPoints = points;
  if (!group.baked) {
    group.baked = true;
    bakedArcGroups.push(group);
  }
  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  clearArcGroupSegments(group);
  queueBakedLinePaint();
  return true;
}

// A frozen line goes on the plane when it can, otherwise it stays as 3D pieces.
function placeCommittedArc(group) {
  if (bakeArcGroup(group)) return;
  unbakeArcGroup(group);
  renderArcGroup(group, false);
}

// Sized from the cached key geometry. It only ever grows, so a line that already
// fits never stops fitting after a resize.
function layoutBakedLinePlane() {
  const distance = bakedPlaneDistance();
  const perspective = Number(CONFIG.perspective) || 600;
  const popDepth = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const margin = 60;

  keyGeometryByLetter.forEach((geometry) => {
    const model = geometry.hitModel;
    const scale = distance / Math.max(1, perspective - model.cz - popDepth);
    bakedPlaneHalfWidth = Math.max(bakedPlaneHalfWidth, (Math.abs(model.cx) + model.halfWidth) * scale + margin);
    bakedPlaneHalfHeight = Math.max(bakedPlaneHalfHeight, (Math.abs(model.cy) + model.halfHeight) * scale + margin);
  });

  const planeWidth = Math.ceil(bakedPlaneHalfWidth * 2);
  const planeHeight = Math.ceil(bakedPlaneHalfHeight * 2);
  if (planeWidth <= 0 || planeHeight <= 0) return;

  const resolution =
    Math.max(0.25, Number(CONFIG.aimLineBakeResolution) || 1.5) * (window.devicePixelRatio || 1);
  bakedPlaneScale = Math.min(resolution, 4096 / planeWidth, 4096 / planeHeight);

  const backingWidth = Math.round(planeWidth * bakedPlaneScale);
  const backingHeight = Math.round(planeHeight * bakedPlaneScale);
  if (bakedLineCanvas.width !== backingWidth) bakedLineCanvas.width = backingWidth;
  if (bakedLineCanvas.height !== backingHeight) bakedLineCanvas.height = backingHeight;

  bakedLineCanvas.style.width = `${planeWidth}px`;
  bakedLineCanvas.style.height = `${planeHeight}px`;
  bakedLineCanvas.style.marginLeft = `${-planeWidth / 2}px`;
  bakedLineCanvas.style.marginTop = `${-planeHeight / 2}px`;
  bakedLineCanvas.style.transform = `translateZ(${perspective - distance}px)`;
  queueBakedLinePaint();
}

function clearCommittedWordArcs() {
  committedWordArcs.forEach((group) => releaseArcGroup(group));
  committedWordArcs = [];
}

function hideArcGroupVisual(group, immediate = false, broken = false) {
  if (!group) return;
  clearArcGroupFadeTimer(group);
  group.broken = Boolean(broken);
  group.element.classList.toggle("is-broken", group.broken);

  const activeCount = Math.min(group.activeSegmentCount, group.segments.length);

  if (immediate || Number(CONFIG.straightLineFadeDuration) <= 0) {
    clearArcGroupSegments(group);
    return;
  }

  for (let index = 0; index < activeCount; index += 1) {
    group.segments[index].style.opacity = "0";
  }

  const generation = group.visualGeneration;
  group.fadeTimer = window.setTimeout(() => {
    if (generation !== group.visualGeneration) return;
    clearArcGroupSegments(group);
    group.fadeTimer = 0;
  }, Math.max(0, Number(CONFIG.straightLineFadeDuration) || 0) * 1000);
}

function hideStraightLineVisual(immediate = false, broken = false) {
  hideArcGroupVisual(activeArcGroup, immediate, broken);
}

function normalizeVector3(vector, fallback = { x: 0, y: 0, z: 1 }) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  if (length <= 1e-8) return { ...fallback };
  return {
    x: vector.x / length,
    y: vector.y / length,
    z: vector.z / length
  };
}

function dotVector3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function crossVector3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function aimWorldPointForOrientation(yawDegrees, pitchDegrees) {
  const radius = Math.max(1, Number(CONFIG.straightLineWorldDistance) || 500);
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);

  // The camera/player pivot for this CSS 3D world is at z = perspective.
  // Every sampled aim-line point lies on one fixed-radius shell around that pivot.
  return {
    x: radius * cosPitch * Math.sin(yaw),
    y: radius * Math.sin(pitch),
    z: Number(CONFIG.perspective) - radius * cosPitch * Math.cos(yaw)
  };
}

function hasStraightLineGeometry() {
  return [lineStartYaw, lineStartPitch, lineEndYaw, lineEndPitch].every(Number.isFinite);
}

// True when the centered crosshair, looking in this yaw/pitch, is over the
// key's RESTING face (no pop). This uses the cached base geometry and the same
// camera ray as the aim line shell, so it is visual-only: gameplay hit testing
// uses aimedLetter() (the rendered camera against each key's popped face).
function aimInsideKeyBase(letter, yawDegrees, pitchDegrees) {
  const geometry = keyGeometryByLetter.get(letter);
  const model = geometry ? geometry.hitModel : null;
  if (!model) return false;

  const perspective = Number(CONFIG.perspective) || 600;
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);
  const dx = cosPitch * Math.sin(yaw);
  const dy = Math.sin(pitch);
  const dz = -cosPitch * Math.cos(yaw);

  const denominator = model.nx * dx + model.ny * dy + model.nz * dz;
  if (denominator >= -1e-9) return false;

  const t = (model.nx * model.cx + model.ny * model.cy + model.nz * (model.cz - perspective)) / denominator;
  if (!(t > 0)) return false;

  const hitX = t * dx - model.cx;
  const hitY = t * dy - model.cy;
  const hitZ = perspective + t * dz - model.cz;
  const across = hitX * model.ux + hitY * model.uy + hitZ * model.uz;
  const down = hitX * model.vx + hitY * model.vy + hitZ * model.vz;

  return Math.abs(across) <= model.halfWidth && Math.abs(down) <= model.halfHeight;
}

// The two orientations must be on opposite sides of the key edge. Returns the
// point closest to the edge on the `to` side, along the straight yaw/pitch path.
function bisectKeyBoundary(letter, fromYaw, fromPitch, toYaw, toPitch) {
  const fromInside = aimInsideKeyBase(letter, fromYaw, fromPitch);
  let low = 0;
  let high = 1;

  for (let step = 0; step < 18; step += 1) {
    const mid = (low + high) / 2;
    const inside = aimInsideKeyBase(
      letter,
      fromYaw + (toYaw - fromYaw) * mid,
      fromPitch + (toPitch - fromPitch) * mid
    );
    if (inside === fromInside) low = mid;
    else high = mid;
  }

  return {
    yaw: fromYaw + (toYaw - fromYaw) * high,
    pitch: fromPitch + (toPitch - fromPitch) * high
  };
}

// Where the stroke left the departure key's resting edge (drawing only).
// Returns null when it cannot be found, and the caller keeps the old start.
function findDepartureKeyEdge(letter, previousYaw, previousPitch, currentYaw, currentPitch) {
  if (!letter) return null;
  if (aimInsideKeyBase(letter, currentYaw, currentPitch)) return null;

  if (aimInsideKeyBase(letter, previousYaw, previousPitch)) {
    return bisectKeyBoundary(letter, previousYaw, previousPitch, currentYaw, currentPitch);
  }

  // The clicked key may still be easing back from its pop, so the live hit
  // test can say "still on the key" for a few pixels after the crosshair has
  // already left its resting face. Walk back along the stroke to that edge.
  const deltaYaw = currentYaw - previousYaw;
  const deltaPitch = currentPitch - previousPitch;
  const length = Math.hypot(deltaYaw, deltaPitch);
  if (!(length > 1e-9)) return null;

  const dirYaw = deltaYaw / length;
  const dirPitch = deltaPitch / length;
  const stepDegrees = 0.05;
  let outsideYaw = previousYaw;
  let outsidePitch = previousPitch;

  for (let step = 1; step <= 60; step += 1) {
    const testYaw = previousYaw - dirYaw * stepDegrees * step;
    const testPitch = previousPitch - dirPitch * stepDegrees * step;
    if (aimInsideKeyBase(letter, testYaw, testPitch)) {
      return bisectKeyBoundary(letter, testYaw, testPitch, outsideYaw, outsidePitch);
    }
    outsideYaw = testYaw;
    outsidePitch = testPitch;
  }

  return null;
}

// Where the stroke first entered the target key's resting edge (drawing only).
// The anchor is the last drawn end, which must still be outside the key.
function findArrivalKeyEdge(letter, anchorYaw, anchorPitch, currentYaw, currentPitch) {
  if (!letter) return null;
  if (!aimInsideKeyBase(letter, currentYaw, currentPitch)) return null;
  if (aimInsideKeyBase(letter, anchorYaw, anchorPitch)) return null;
  return bisectKeyBoundary(letter, anchorYaw, anchorPitch, currentYaw, currentPitch);
}

function lineFacingBasis(start, end) {
  const segment = {
    x: end.x - start.x,
    y: end.y - start.y,
    z: end.z - start.z
  };
  const length = Math.hypot(segment.x, segment.y, segment.z);
  if (length <= 1e-6) return null;

  const xAxis = {
    x: segment.x / length,
    y: segment.y / length,
    z: segment.z / length
  };

  const midpoint = {
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
    z: (start.z + end.z) / 2
  };

  const toCamera = normalizeVector3({
    x: -midpoint.x,
    y: -midpoint.y,
    z: Number(CONFIG.perspective) - midpoint.z
  });

  const parallel = dotVector3(toCamera, xAxis);
  let zAxis = {
    x: toCamera.x - xAxis.x * parallel,
    y: toCamera.y - xAxis.y * parallel,
    z: toCamera.z - xAxis.z * parallel
  };

  if (Math.hypot(zAxis.x, zAxis.y, zAxis.z) <= 1e-6) {
    const fallbackUp = Math.abs(xAxis.y) < 0.9
      ? { x: 0, y: 1, z: 0 }
      : { x: 0, y: 0, z: 1 };
    zAxis = crossVector3(xAxis, fallbackUp);
  }

  zAxis = normalizeVector3(zAxis);
  const yAxis = normalizeVector3(crossVector3(zAxis, xAxis), { x: 0, y: 1, z: 0 });

  return { xAxis, yAxis, zAxis, length };
}

function render3DSegment(element, start, end, overlap = 0, opacity = CONFIG.straightLineOpacity) {
  const basis = lineFacingBasis(start, end);
  if (!basis) {
    element.style.width = "0px";
    element.style.opacity = "0";
    return false;
  }

  const { xAxis, yAxis, zAxis, length } = basis;
  const matrix = [
    xAxis.x, xAxis.y, xAxis.z, 0,
    yAxis.x, yAxis.y, yAxis.z, 0,
    zAxis.x, zAxis.y, zAxis.z, 0,
    0, 0, 0, 1
  ].map((value) => Math.abs(value) < 1e-10 ? 0 : Number(value.toFixed(8))).join(",");

  const thickness = Math.max(0.25, Number(CONFIG.straightLineThickness) || 1);
  const safeOverlap = Math.max(0, Number(overlap) || 0);
  const halfOverlap = safeOverlap / 2;
  const renderStart = {
    x: start.x - xAxis.x * halfOverlap,
    y: start.y - xAxis.y * halfOverlap,
    z: start.z - xAxis.z * halfOverlap
  };

  element.style.width = `${length + safeOverlap}px`;
  element.style.transform =
    `translate3d(${renderStart.x}px, ${renderStart.y}px, ${renderStart.z}px) ` +
    `matrix3d(${matrix}) translate3d(0, ${-thickness / 2}px, 0)`;
  element.style.opacity = String(clamp(opacity, 0, 1));
  return true;
}

function renderArcGroupRange(group, fromT = 0, toT = 1, broken = false, showHead = false) {
  if (!group || !group.inUse || !arcGroupHasGeometry(group)) return;

  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  group.broken = Boolean(broken);
  group.element.classList.toggle("is-broken", group.broken);

  const safeFrom = clamp(Number(fromT) || 0, 0, 1);
  const safeTo = clamp(Number(toT) || 0, safeFrom, 1);
  const fullDeltaYaw = group.endYaw - group.startYaw;
  const fullDeltaPitch = group.endPitch - group.startPitch;
  const fullAngularSpan = Math.hypot(fullDeltaYaw, fullDeltaPitch);
  const rangeFraction = safeTo - safeFrom;
  const rangeAngularSpan = fullAngularSpan * rangeFraction;

  // Near the end of a consume animation, do not force a one-segment speck.
  if (rangeFraction <= 1e-6 || rangeAngularSpan <= 1e-4) {
    clearArcGroupSegments(group);
    group.broken = Boolean(broken);
    group.element.classList.toggle("is-broken", group.broken);
    return;
  }

  if (!group.element.classList.contains("is-shown")) {
    group.element.classList.add("is-shown");
    // A line being drawn keeps its normal fade-in. Without this style read, a group
    // leaving display: none would not transition. A committed line must not fade:
    // it replaces its painted copy in the same frame.
    if (!group.committed) void window.getComputedStyle(group.segments[0]).opacity;
  }

  const visibleStartYaw = group.startYaw + fullDeltaYaw * safeFrom;
  const visibleStartPitch = group.startPitch + fullDeltaPitch * safeFrom;
  const visibleEndYaw = group.startYaw + fullDeltaYaw * safeTo;
  const visibleEndPitch = group.startPitch + fullDeltaPitch * safeTo;
  const deltaYaw = visibleEndYaw - visibleStartYaw;
  const deltaPitch = visibleEndPitch - visibleStartPitch;
  const degreesPerSegment = Math.max(0.25, Number(CONFIG.straightLineArcDegreesPerSegment) || 3);
  const maxSegments = group.segments.length;
  const activeCount = clamp(Math.ceil(rangeAngularSpan / degreesPerSegment), 1, maxSegments);
  const overlap = Math.max(0, Number(CONFIG.straightLineArcSegmentOverlap) || 0);

  let startPoint = aimWorldPointForOrientation(visibleStartYaw, visibleStartPitch);

  for (let index = 0; index < activeCount; index += 1) {
    const localT = (index + 1) / activeCount;
    const yaw = visibleStartYaw + deltaYaw * localT;
    const pitch = visibleStartPitch + deltaPitch * localT;
    const endPoint = aimWorldPointForOrientation(yaw, pitch);
    render3DSegment(group.segments[index], startPoint, endPoint, overlap);
    startPoint = endPoint;
  }

  for (let index = activeCount; index < group.segments.length; index += 1) {
    group.segments[index].style.opacity = "0";
    group.segments[index].style.width = "0px";
  }

  group.activeSegmentCount = activeCount;

  // Bright leading point on the consuming edge (the visible start of the range).
  if (showHead && group.head) {
    const headDegrees = Math.max(0.01, Number(CONFIG.consumptionHeadLength) || 1.5);
    const headT = Math.min(1, headDegrees / rangeAngularSpan);
    const headStart = aimWorldPointForOrientation(visibleStartYaw, visibleStartPitch);
    const headEnd = aimWorldPointForOrientation(
      visibleStartYaw + deltaYaw * headT,
      visibleStartPitch + deltaPitch * headT
    );
    render3DSegment(group.head, headStart, headEnd, overlap, CONFIG.consumptionHeadOpacity);
  } else {
    hideArcGroupHead(group);
  }
}

function renderArcGroup(group, broken = false) {
  renderArcGroupRange(group, 0, 1, broken);
}

function renderStraightLineArc(broken = false) {
  if (!CONFIG.straightLineEnabled || !hasStraightLineGeometry()) return;

  const group = ensureActiveArcGroup();
  if (!group) return;

  group.startYaw = lineStartYaw;
  group.startPitch = lineStartPitch;
  group.endYaw = lineEndYaw;
  group.endPitch = lineEndPitch;
  group.committed = false;
  renderArcGroup(group, broken);
}

function rerenderCommittedWordArcs() {
  committedWordArcs.forEach((group) => {
    if (group.inUse && group.committed && arcGroupHasGeometry(group)) {
      placeCommittedArc(group);
    }
  });
}

function updateStraightLineVisual() {
  if (!CONFIG.straightLineEnabled) return;

  if (
    (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
    hasStraightLineGeometry()
  ) {
    if (rawFlickGateVisible()) {
      renderActiveLineIfAllowed();
    } else if (activeArcGroup) {
      hideArcGroupVisual(activeArcGroup, true);
    }
  }
}

function clearRenderedAimIdleTimer() {
  if (!renderedAimIdleTimer) return;
  window.clearTimeout(renderedAimIdleTimer);
  renderedAimIdleTimer = 0;
}

function clearSettleCandidateTimer() {
  if (!settleCandidateTimer) return;
  window.clearTimeout(settleCandidateTimer);
  settleCandidateTimer = 0;
}

function clearLandedExitTimer() {
  if (!landedExitTimer) return;
  window.clearTimeout(landedExitTimer);
  landedExitTimer = 0;
}

function clearStraightLineStateTimers() {
  clearRenderedAimIdleTimer();
  clearSettleCandidateTimer();
  clearLandedExitTimer();
}

function syncRenderedAimSample(resetSpeed = true) {
  previousRenderedYaw = cameraYaw;
  previousRenderedPitch = cameraPitch;
  previousRenderedSampleTime = performance.now();

  if (resetSpeed) {
    clearRenderedAimIdleTimer();
    renderedAimSpeed = 0;
  }
}

function currentRequiredLetter() {
  return currentWord()[typed.length] || null;
}

function isAimedAtRequiredTarget() {
  const requiredLetter = currentRequiredLetter();
  if (!requiredLetter) return false;
  return aimedLetter() === requiredLetter;
}

function isAimedAtDepartureKey() {
  if (!lineDepartureKeyLetter) return false;
  return aimedLetter() === lineDepartureKeyLetter;
}

function resetRawFlickGate() {
  lineRawGateActive = false;
  lineRawSamples.length = 0;
  lineRawWindowStartIndex = 0;
  lineRawSampleCount = 0;
  lineRawTotalDistance = 0;
  lineRawWindowDistance = 0;
  lineRawMaxWindowDistance = 0;
  lineRawBurstRatio = 0;
  lineRawBurstViewDegrees = 0;
  lineRawQualified = false;
  lineRawFinalEvaluated = false;
  lineRawFinalPassed = false;
  lineRawWasVisible = false;
}

function resetStraightLineData() {
  lineReferenceDirX = 0;
  lineReferenceDirY = 0;
  lineLastValidDirX = 0;
  lineLastValidDirY = 0;
  lineHasBeenAboveSettleSpeed = false;
  currentLineDistance = 0;
  currentLinePoints = 0;
  landedLinePoints = 0;
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  lineStartYaw = null;
  lineStartPitch = null;
  lineEndYaw = null;
  lineEndPitch = null;
  landedIncomingDirX = 0;
  landedIncomingDirY = 0;
  landedAtTime = 0;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  resetRawFlickGate();
  lineDepartureKeyLetter = null;
  lineArrivalLocked = false;
  lineTickLastLength = 0;
  lineTickLastTime = 0;
  lineTickSpeed = -1;
  lineTickPhase = 0;
}

function resetStraightLineToIdle() {
  lineAttemptId += 1;
  clearStraightLineStateTimers();
  resetStraightLineData();
  lineState = LINE_STATE.IDLE;
  releaseActiveArcGroup();
  syncRenderedAimSample();
}

function beginStraightLineOpportunity(departureKeyLetter = null) {
  lineAttemptId += 1;
  clearStraightLineStateTimers();
  resetStraightLineData();

  if (!CONFIG.straightLineEnabled || !departureKeyLetter) {
    lineState = LINE_STATE.IDLE;
    releaseActiveArcGroup();
    syncRenderedAimSample();
    return;
  }

  lineDepartureKeyLetter = String(departureKeyLetter).toLowerCase();

  // A valid aim line must begin by leaving the key that was actually clicked.
  // If that departure event already happened before this target became active
  // (for example during the between-word delay), it cannot be reconstructed.
  if (!isAimedAtDepartureKey()) {
    lineState = LINE_STATE.BROKEN;
    releaseActiveArcGroup();
    syncRenderedAimSample();
    return;
  }

  // Every target begins by waiting for NEW physical mouse input. Rendered
  // motion left over from the previous lerped flick is deliberately ignored.
  lineState = LINE_STATE.WAITING;
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  releaseActiveArcGroup();
  syncRenderedAimSample();
}

function resetArmedAttemptToWaiting() {
  if (!CONFIG.straightLineEnabled || !lineDepartureKeyLetter) {
    resetStraightLineToIdle();
    return;
  }

  lineAttemptId += 1;
  clearStraightLineStateTimers();

  const departureKeyLetter = lineDepartureKeyLetter;
  resetStraightLineData();
  lineDepartureKeyLetter = departureKeyLetter;

  // Interruption recovery is only allowed while the crosshair still occupies
  // the same departure key. Otherwise the key-exit event has already been lost.
  if (!isAimedAtDepartureKey()) {
    lineState = LINE_STATE.BROKEN;
    releaseActiveArcGroup();
    syncRenderedAimSample();
    return;
  }

  lineState = LINE_STATE.WAITING;
  releaseActiveArcGroup();
  syncRenderedAimSample();
}

function armStraightLineFromFreshInput(event) {
  if (!CONFIG.straightLineEnabled) return;
  if (lineState !== LINE_STATE.WAITING && lineState !== LINE_STATE.ARMED) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  if (rawX === 0 && rawY === 0) return;

  const rawMagnitude = Math.hypot(rawX, rawY);
  lineArmRawDirX = rawX / rawMagnitude;
  lineArmRawDirY = rawY / rawMagnitude;

  // Once armed but before trusted rendered intent is established, keep the
  // intended direction synced to the player's latest physical movement.
  if (lineState === LINE_STATE.ARMED) return;

  lineState = LINE_STATE.ARMED;
  lineArmSkipSamplesRemaining = CONFIG.aimLerpEnabled
    ? boundedInteger(CONFIG.straightLineArmSkipSamples, 1, 0, 30)
    : 0;
  resetRawFlickGate();
  lineRawGateActive = Boolean(CONFIG.straightLineFlickRequired);
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  lineStartYaw = null;
  lineStartPitch = null;
  lineEndYaw = null;
  lineEndPitch = null;

  // Establish a fresh rendered baseline at the instant new physical intent is
  // detected. The configured sample skip absorbs any remaining lerp tail.
  syncRenderedAimSample();
}

function failStraightLineDeparture(reason = "invalid-start") {
  // No valid aim line existed yet, so this is a silent terminal failure for
  // the current target rather than a grey/broken-line fade.
  return breakStraightLine(reason, false);
}

function beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now) {
  if (lineState !== LINE_STATE.ARMED && lineState !== LINE_STATE.DEPARTURE) return false;
  if (!(magnitude > 0)) {
    failStraightLineDeparture("invalid-start");
    return false;
  }

  // Build the candidate geometry before deciding whether it may be shown. The
  // visible line still starts on the departure key's resting edge so it
  // connects to that key's outline.
  const departureEdge = findDepartureKeyEdge(
    lineDepartureKeyLetter,
    cameraYaw - deltaYaw,
    cameraPitch - deltaPitch,
    cameraYaw,
    cameraPitch
  );

  const candidateStartYaw = departureEdge ? departureEdge.yaw : cameraYaw;
  const candidateStartPitch = departureEdge ? departureEdge.pitch : cameraPitch;
  let candidateEndYaw = cameraYaw;
  let candidateEndPitch = cameraPitch;

  const startArrivalEdge = findArrivalKeyEdge(
    currentRequiredLetter(),
    candidateStartYaw,
    candidateStartPitch,
    cameraYaw,
    cameraPitch
  );

  if (startArrivalEdge) {
    candidateEndYaw = startArrivalEdge.yaw;
    candidateEndPitch = startArrivalEdge.pitch;
  }

  // The active target is popped, so the live hit test can enter it before its
  // resting face is reachable. This fallback keeps a short link scorable
  // without changing the resting-edge drawing rule.
  const aimedAtTargetOnEntry = isAimedAtRequiredTarget();
  const hasShortLinkSeed =
    Boolean(startArrivalEdge) || (Boolean(departureEdge) && aimedAtTargetOnEntry);

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;

  lineState = LINE_STATE.TRACKING;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  lineReferenceDirX = dirX;
  lineReferenceDirY = dirY;
  lineLastValidDirX = dirX;
  lineLastValidDirY = dirY;

  lineStartYaw = candidateStartYaw;
  lineStartPitch = candidateStartPitch;
  lineEndYaw = candidateEndYaw;
  lineEndPitch = candidateEndPitch;
  lineArrivalLocked = Boolean(startArrivalEdge);

  // Short-link entry distance only. Normal lines keep the old zero start.
  // If the resting arrival edge is known, this is the drawn bridge length.
  // Otherwise it is the departure-edge-to-current fallback distance.
  if (hasShortLinkSeed) {
    currentLineDistance = Math.hypot(
      candidateEndYaw - candidateStartYaw,
      candidateEndPitch - candidateStartPitch
    );
    currentLinePoints =
      currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
  } else {
    currentLineDistance = 0;
    currentLinePoints = 0;
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  lineHasBeenAboveSettleSpeed = renderedAimSpeed > settleSpeed;

  // If the first outside sample is already on the target, the raw gate's final
  // target-entry check must run before any settle or landing can happen.
  if (isAimedAtRequiredTarget()) {
    if (!evaluateRawFlickGateAtTargetEntry()) return false;
  }

  // There is no visible zero-length line on the departure sample itself. The
  // next valid rendered sample grows the line outward from this outside point.
  scheduleRenderedAimIdleCheck();
  updateSettleCandidate(now);
  return true;
}

function rawEventTime(event) {
  const timestamp = Number(event?.timeStamp);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : performance.now();
}

function rawBurstWindowMs() {
  const numeric = Number(CONFIG.straightLineFlickBurstWindowMs);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 150;
}

function rawBurstRatio() {
  const numeric = Number(CONFIG.straightLineFlickBurstRatio);
  return Number.isFinite(numeric) ? clamp(numeric, 0, 1) : 0.75;
}

function rawBurstMinDegrees() {
  const value = CONFIG.straightLineFlickMinBurstDegrees;
  if (typeof value !== "number") return 1;
  if (!Number.isFinite(value) || value < 0) return 1;
  return value;
}

function rawSensitivity() {
  const numeric = Number(CONFIG.mouseSensitivity);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

function rawFlickGateRequired() {
  return CONFIG.straightLineFlickRequired !== false;
}

function rawFlickGateVisible() {
  return !rawFlickGateRequired() || lineRawQualified || lineRawFinalPassed;
}

function rawFlickGateAllowsLanding() {
  return !rawFlickGateRequired() ||
    (lineRawFinalEvaluated && lineRawFinalPassed);
}

function rawFlickEligible() {
  return (
    lineRawTotalDistance > 0 &&
    lineRawBurstRatio >= rawBurstRatio() &&
    lineRawBurstViewDegrees >= rawBurstMinDegrees()
  );
}

function flickDebugPercent(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? clamp(numeric, 0, 1) : 0;
  return `${(safe * 100).toFixed(1)}%`;
}

function flickDebugDegrees(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
  return `${safe.toFixed(2)}°`;
}

function flickDebugMs(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : 0;
  return `${safe}ms`;
}

function ensureFlickDebugReadoutEl() {
  if (flickDebugReadoutEl?.isConnected) return flickDebugReadoutEl;

  const existing = document.getElementById("flickDebugReadout");
  if (existing) {
    flickDebugReadoutEl = existing;
    return existing;
  }

  const element = document.createElement("pre");
  element.id = "flickDebugReadout";
  element.className = "flick-debug-readout";
  element.setAttribute("aria-hidden", "true");
  element.hidden = true;

  const anchor = document.querySelector(".crosshair");
  document.body.insertBefore(element, anchor || null);
  flickDebugReadoutEl = element;
  return element;
}

function renderFlickDebugReadout() {
  if (!CONFIG.flickDebugEnabled || !flickDebugReadoutEl) return;

  const gateOn = rawFlickGateRequired();
  const lines = [
    `flick gate ${gateOn ? "on" : "off"} | window ${flickDebugMs(rawBurstWindowMs())} | ` +
    `share ${flickDebugPercent(rawBurstRatio())} | min ${flickDebugDegrees(rawBurstMinDegrees())}`
  ];

  if (gateOn) {
    flickDebugEntries.forEach((entry) => {
      lines.push(
        `${entry.outcome} | share ${flickDebugPercent(entry.share)} | ` +
        `burst ${flickDebugDegrees(entry.burstDegrees)} | ` +
        `total ${flickDebugDegrees(entry.totalDegrees)} | ` +
        `samples ${entry.sampleCount}`
      );
    });
  }

  flickDebugReadoutEl.textContent = lines.join("\n");
}

function recordFlickDebugStroke(outcome) {
  if (!CONFIG.flickDebugEnabled || !rawFlickGateRequired() || !flickDebugReadoutEl) return;

  flickDebugEntries.unshift({
    outcome,
    share: lineRawBurstRatio,
    burstDegrees: lineRawBurstViewDegrees,
    totalDegrees: lineRawTotalDistance * rawSensitivity(),
    sampleCount: lineRawSampleCount
  });

  if (flickDebugEntries.length > FLICK_DEBUG_MAX_STROKES) {
    flickDebugEntries.length = FLICK_DEBUG_MAX_STROKES;
  }

  renderFlickDebugReadout();
}

function rawFlickDebugFailureOutcome() {
  if (lineRawTotalDistance <= 0 || lineRawBurstRatio < rawBurstRatio()) {
    return "FAIL shape";
  }
  return "FAIL too small";
}

function applyFlickDebugConfig() {
  const existing = flickDebugReadoutEl?.isConnected
    ? flickDebugReadoutEl
    : document.getElementById("flickDebugReadout");
  flickDebugReadoutEl = existing || null;

  if (!CONFIG.flickDebugEnabled) {
    flickDebugEntries.length = 0;
    if (flickDebugReadoutEl) flickDebugReadoutEl.remove();
    flickDebugReadoutEl = null;
    return;
  }

  const element = ensureFlickDebugReadoutEl();
  if (!element) return;

  element.hidden = false;
  if (!rawFlickGateRequired()) flickDebugEntries.length = 0;
  renderFlickDebugReadout();
}

function recordRawFlickMovement(event) {
  if (!lineRawGateActive || lineRawFinalEvaluated) return;
  if (!rawFlickGateRequired()) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  const distance = Math.hypot(rawX, rawY);
  if (!(distance > 0)) return;

  const prior = lineRawSamples.length
    ? lineRawSamples[lineRawSamples.length - 1]
    : null;
  const time = Math.max(prior?.time || 0, rawEventTime(event));
  const windowMs = rawBurstWindowMs();

  lineRawSamples.push({ time, distance });
  lineRawSampleCount += 1;
  lineRawTotalDistance += distance;
  lineRawWindowDistance += distance;

  while (
    lineRawWindowStartIndex < lineRawSamples.length &&
    time - lineRawSamples[lineRawWindowStartIndex].time > windowMs
  ) {
    lineRawWindowDistance -= lineRawSamples[lineRawWindowStartIndex].distance;
    lineRawWindowStartIndex += 1;
  }

  lineRawMaxWindowDistance = Math.max(lineRawMaxWindowDistance, lineRawWindowDistance);
  lineRawBurstRatio = lineRawTotalDistance > 0
    ? lineRawMaxWindowDistance / lineRawTotalDistance
    : 0;
  lineRawBurstViewDegrees = lineRawMaxWindowDistance * rawSensitivity();

  // Do not publish a line from a single early sample. One sample can look
  // like a perfect burst, but a slow drag needs a second sample to reveal its
  // shape. Target-entry finalization may still accept a genuine one-event jump.
  if (lineRawSampleCount >= 2 && rawFlickEligible()) lineRawQualified = true;

  // Keep the sample history bounded without shifting the array every event.
  if (lineRawWindowStartIndex > 64) {
    lineRawSamples = lineRawSamples.slice(lineRawWindowStartIndex);
    lineRawWindowStartIndex = 0;
  }
}

function renderActiveLineIfAllowed() {
  if (!rawFlickGateVisible() || !hasStraightLineGeometry()) return false;
  renderStraightLineArc(false);
  lineRawWasVisible = true;
  playAimLineTicks();
  return true;
}

function failRawFlickGate(reason, wasVisible) {
  if (CONFIG.flickDebugEnabled && rawFlickGateRequired()) {
    recordFlickDebugStroke(
      reason === "raw-flick-drop"
        ? "DROP"
        : rawFlickDebugFailureOutcome()
    );
  }

  lineRawGateActive = false;
  breakStraightLine(reason, wasVisible, wasVisible);
}

function updateRawFlickGateForTracking() {
  if (!rawFlickGateRequired()) return true;
  if (!lineRawGateActive && !lineRawFinalEvaluated) return false;
  if (lineRawFinalEvaluated) return lineRawFinalPassed;

  if (lineRawSampleCount >= 2 && rawFlickEligible()) {
    lineRawQualified = true;
    return true;
  }

  if (lineRawQualified) {
    failRawFlickGate("raw-flick-drop", lineRawWasVisible);
    return false;
  }

  return false;
}

function evaluateRawFlickGateAtTargetEntry() {
  if (!rawFlickGateRequired()) return true;
  if (lineRawFinalEvaluated) return lineRawFinalPassed;

  lineRawFinalEvaluated = true;
  lineRawGateActive = false;

  const passed = rawFlickEligible();
  lineRawFinalPassed = passed;

  if (passed) recordFlickDebugStroke("PASS");

  if (!passed) {
    lineRawSamples.length = 0;
    lineRawWindowStartIndex = 0;
    failRawFlickGate("raw-flick", lineRawWasVisible);
    return false;
  }

  lineRawQualified = true;
  if (!lineRawWasVisible && hasStraightLineGeometry()) {
    renderStraightLineArc(false);
    lineRawWasVisible = true;
    playAimLineTicks();
  }

  lineRawSamples.length = 0;
  lineRawWindowStartIndex = 0;
  return true;
}

function breakStraightLine(reason = "broken", showBroken = true, renderLastGeometry = true) {
  if (lineState === LINE_STATE.BROKEN) return;

  // A never-visible raw-gate candidate must not paint a line when it breaks,
  // even if it has valid hidden geometry.
  lineRawGateActive = false;
  const mayRenderLast =
    renderLastGeometry && (!rawFlickGateRequired() || lineRawWasVisible);
  const hadVisibleLine =
    mayRenderLast &&
    (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
    hasStraightLineGeometry();

  lineAttemptId += 1;
  clearStraightLineStateTimers();
  lineState = LINE_STATE.BROKEN;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  currentLinePoints = 0;
  landedLinePoints = 0;

  // Keep the last valid/frozen world-space geometry for the broken fade.
  if (hadVisibleLine) {
    renderStraightLineArc(showBroken);
    hideStraightLineVisual(false, showBroken);
  } else {
    hideStraightLineVisual(true);
  }

  syncRenderedAimSample();
  return reason;
}

function landStraightLine(timestamp = performance.now()) {
  if (lineState !== LINE_STATE.TRACKING) return false;

  if (!lineRawFinalEvaluated && isAimedAtRequiredTarget()) {
    if (!evaluateRawFlickGateAtTargetEntry()) return false;
  }

  if (!rawFlickGateAllowsLanding()) return false;

  clearSettleCandidateTimer();
  clearRenderedAimIdleTimer();

  // Once the line has reached the target's edge, that edge stays the end.
  if (!lineArrivalLocked) {
    lineEndYaw = cameraYaw;
    lineEndPitch = cameraPitch;
  }
  landedLinePoints = Math.max(0, currentLinePoints);
  landedIncomingDirX = lineLastValidDirX || lineReferenceDirX;
  landedIncomingDirY = lineLastValidDirY || lineReferenceDirY;
  landedAtTime = Number.isFinite(timestamp) ? timestamp : performance.now();
  lineState = LINE_STATE.LANDED;
  lineRawGateActive = false;

  renderActiveLineIfAllowed();
  return true;
}

function canResolveStraightLineSettle() {
  if (lineState !== LINE_STATE.TRACKING) return false;

  const minimumDistance = Math.max(0, Number(CONFIG.straightLineMinSettleDistance) || 0);
  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);

  return (
    lineHasBeenAboveSettleSpeed &&
    currentLineDistance >= minimumDistance &&
    renderedAimSpeed <= settleSpeed
  );
}

function resolveStraightLineLowSpeedSettle(
  attemptId = lineAttemptId,
  timestamp = performance.now()
) {
  if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return false;
  if (!canResolveStraightLineSettle()) return false;

  // Low speed is enough to accept a landing once the crosshair is already on
  // the required key, but it is no longer enough to declare an off-target
  // miss. Residual rendered movement may still carry the cursor onto the key.
  if (!isAimedAtRequiredTarget()) return false;

  return landStraightLine(timestamp);
}

function resolveStraightLineFullStop(
  attemptId = lineAttemptId,
  timestamp = performance.now()
) {
  if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return false;
  if (!canResolveStraightLineSettle()) return false;

  if (isAimedAtRequiredTarget()) {
    return landStraightLine(timestamp);
  }

  clearSettleCandidateTimer();
  clearRenderedAimIdleTimer();

  // Full rendered stillness makes the current camera orientation the actual
  // endpoint. Tiny below-min-step tail movement can therefore finish before
  // an off-target attempt is finally declared broken.
  if (!lineArrivalLocked) {
    lineEndYaw = cameraYaw;
    lineEndPitch = cameraPitch;
  }

  breakStraightLine("settled-off-target", true);
  return true;
}

function updateSettleCandidate(timestamp = performance.now()) {
  if (lineState !== LINE_STATE.TRACKING) {
    clearSettleCandidateTimer();
    return;
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  const minimumDistance = Math.max(0, Number(CONFIG.straightLineMinSettleDistance) || 0);

  if (renderedAimSpeed > settleSpeed) {
    lineHasBeenAboveSettleSpeed = true;
    clearSettleCandidateTimer();
    return;
  }

  if (!lineHasBeenAboveSettleSpeed || currentLineDistance < minimumDistance) {
    clearSettleCandidateTimer();
    return;
  }

  if (settleCandidateTimer) return;

  const attemptId = lineAttemptId;
  const confirmMs = Math.max(0, Number(CONFIG.straightLineSettleConfirmMs) || 0);

  if (confirmMs <= 0) {
    resolveStraightLineLowSpeedSettle(attemptId, timestamp);
    return;
  }

  settleCandidateTimer = window.setTimeout(() => {
    settleCandidateTimer = 0;
    if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return;
    resolveStraightLineLowSpeedSettle(attemptId, performance.now());
  }, confirmMs);
}

function scheduleRenderedAimIdleCheck() {
  clearRenderedAimIdleTimer();
  if (lineState !== LINE_STATE.TRACKING) return;

  const attemptId = lineAttemptId;
  const confirmMs = Math.max(0, Number(CONFIG.straightLineSettleConfirmMs) || 0);

  renderedAimIdleTimer = window.setTimeout(() => {
    renderedAimIdleTimer = 0;
    if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return;

    // If no rendered movement sample arrived for the confirmation window,
    // the visible camera is fully still. Only this confirmed full stop may
    // turn an off-target slowing stroke into BROKEN.
    renderedAimSpeed = 0;
    resolveStraightLineFullStop(attemptId, performance.now());
  }, confirmMs);
}

function scheduleLandedExitCheck() {
  if (landedExitTimer || lineState !== LINE_STATE.LANDED) return;

  const attemptId = lineAttemptId;
  const graceMs = Math.max(0, Number(CONFIG.straightLineLandedExitGraceMs) || 0);

  if (graceMs <= 0) {
    if (!isAimedAtRequiredTarget()) breakStraightLine("landed-left-target", true);
    return;
  }

  landedExitTimer = window.setTimeout(() => {
    landedExitTimer = 0;
    if (attemptId !== lineAttemptId || lineState !== LINE_STATE.LANDED) return;
    if (!isAimedAtRequiredTarget()) {
      breakStraightLine("landed-left-target", true);
    }
  }, graceMs);
}

function updateLandedValidity(timestamp, magnitude, deltaYaw, deltaPitch) {
  if (lineState !== LINE_STATE.LANDED) return;

  const now = Number.isFinite(timestamp) ? timestamp : performance.now();
  if (now <= landedAtTime) return;

  if (isAimedAtRequiredTarget()) {
    clearLandedExitTimer();
  } else {
    scheduleLandedExitCheck();
  }

  if (lineState !== LINE_STATE.LANDED) return;

  const resumeBreakSpeed = Math.max(0, Number(CONFIG.straightLineResumeBreakSpeed) || 0);
  if (magnitude > 0 && renderedAimSpeed >= resumeBreakSpeed) {
    breakStraightLine("landed-resume", true);
    return;
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  const minStep = Math.max(0, Number(CONFIG.straightLineMinStep) || 0);

  // Do not normalize microscopic movement. Near zero speed, the apparent
  // direction is numerically unstable and should not invalidate a landing.
  if (renderedAimSpeed <= settleSpeed || magnitude < minStep) return;

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;
  const dot = clamp(
    landedIncomingDirX * dirX + landedIncomingDirY * dirY,
    -1,
    1
  );
  const changeAngle = Math.acos(dot) * 180 / Math.PI;
  const breakAngle = Math.max(0, Number(CONFIG.straightLineBreakAngle) || 0);

  if (changeAngle > breakAngle) {
    breakStraightLine("landed-direction-change", true);
  }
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
  } else if (magnitude === 0) {
    renderedAimSpeed = 0;
  }

  if (!CONFIG.straightLineEnabled) return;

  if (lineState === LINE_STATE.LANDED) {
    updateLandedValidity(now, magnitude, deltaYaw, deltaPitch);
    return;
  }

  if (
    lineState !== LINE_STATE.ARMED &&
    lineState !== LINE_STATE.DEPARTURE &&
    lineState !== LINE_STATE.TRACKING
  ) return;

  // Any actual rendered motion means an active line is not fully still, even
  // when that motion is below the score/direction minimum step.
  if (lineState === LINE_STATE.TRACKING && magnitude > 0) {
    scheduleRenderedAimIdleCheck();
  }

  const minStep = Math.max(0, Number(CONFIG.straightLineMinStep) || 0);

  if (lineState === LINE_STATE.ARMED) {
    const stillOnDepartureKey = isAimedAtDepartureKey();

    // Key exit is a one-time semantic event. Do not let the ordinary min-step
    // or arm-skip filters hide a slow exit and then allow later acceleration to
    // create a line from open space.
    if (!stillOnDepartureKey) {
      if (!(magnitude >= minStep) || !(magnitude > 0)) {
        failStraightLineDeparture("invalid-start");
        return;
      }

      const dirX = deltaYaw / magnitude;
      const dirY = deltaPitch / magnitude;
      const hasArmDirection = lineArmRawDirX !== 0 || lineArmRawDirY !== 0;

      // If the boundary was crossed while rendered motion still disagreed with
      // the fresh physical input, treat that departure as residual/stale motion.
      // The key has already been left, so the attempt cannot be reconstructed.
      if (hasArmDirection) {
        const armDot = lineArmRawDirX * dirX + lineArmRawDirY * dirY;
        if (armDot < 0.5) {
          failStraightLineDeparture("residual-exit");
          return;
        }
      }

      beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now);
      return;
    }

    // Everything below is still inside the clicked key and therefore cannot
    // create or score an aim line.
    if (magnitude < minStep) return;

    if (lineArmSkipSamplesRemaining > 0) {
      lineArmSkipSamplesRemaining -= 1;
      lineOriginYaw = cameraYaw;
      lineOriginPitch = cameraPitch;
      lineStartYaw = null;
      lineStartPitch = null;
      lineEndYaw = null;
      lineEndPitch = null;
      currentLineDistance = 0;
      currentLinePoints = 0;
      return;
    }

    const dirX = deltaYaw / magnitude;
    const dirY = deltaPitch / magnitude;

    // If a new flick begins before the previous lerp tail fully settles, wait
    // until rendered motion broadly agrees with the new physical input.
    const hasArmDirection = lineArmRawDirX !== 0 || lineArmRawDirY !== 0;
    if (hasArmDirection) {
      const armDot = lineArmRawDirX * dirX + lineArmRawDirY * dirY;
      if (armDot < 0.5) {
        lineOriginYaw = cameraYaw;
        lineOriginPitch = cameraPitch;
        lineStartYaw = null;
        lineStartPitch = null;
        lineEndYaw = null;
        lineEndPitch = null;
        return;
      }
    }

    // Trusted rendered intent exists, but the crosshair is still inside the
    // clicked key. From here, movement stays irrelevant until the boundary is
    // actually crossed.
    lineState = LINE_STATE.DEPARTURE;
    lineArmRawDirX = 0;
    lineArmRawDirY = 0;
    return;
  }

  if (lineState === LINE_STATE.DEPARTURE) {
    if (isAimedAtDepartureKey()) {
      // Inside-key movement is deliberately irrelevant. It does not affect
      // start point, direction, score, distance, settle state, or line visuals.
      return;
    }

    // The key has just been left. Decide exactly once, even if this rendered
    // movement is smaller than straightLineMinStep; otherwise a slow exit could
    // be followed by later acceleration and incorrectly earn a second chance.
    if (!(magnitude > 0)) {
      failStraightLineDeparture("invalid-start");
      return;
    }

    beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now);
    return;
  }

  // TRACKING
  if (magnitude < minStep) {
    if (!lineRawFinalEvaluated && isAimedAtRequiredTarget()) {
      if (!evaluateRawFlickGateAtTargetEntry()) return;
    }
    if (lineState !== LINE_STATE.TRACKING) return;

    const gateVisible = updateRawFlickGateForTracking();
    if (lineState !== LINE_STATE.TRACKING) return;
    if (gateVisible) renderActiveLineIfAllowed();
    updateSettleCandidate(now);
    return;
  }

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;
  const dot = clamp(
    lineReferenceDirX * dirX + lineReferenceDirY * dirY,
    -1,
    1
  );
  const changeAngle = Math.acos(dot) * 180 / Math.PI;
  const breakAngle = Math.max(0, Number(CONFIG.straightLineBreakAngle) || 0);

  if (changeAngle > breakAngle) {
    breakStraightLine("direction", true);
    return;
  }

  // Only valid movement after the departure point extends the path and earns
  // points. The boundary-crossing sample itself established direction only.
  currentLineDistance += magnitude;
  currentLinePoints = currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
  lineLastValidDirX = dirX;
  lineLastValidDirY = dirY;

  // The drawn line grows with the crosshair until it reaches the target key's
  // resting edge, then stays there. Distance and points keep counting exactly
  // as before; only the drawing stops at the edge.
  if (!lineArrivalLocked) {
    const arrivalEdge = findArrivalKeyEdge(
      currentRequiredLetter(),
      lineEndYaw,
      lineEndPitch,
      cameraYaw,
      cameraPitch
    );
    if (arrivalEdge) {
      lineEndYaw = arrivalEdge.yaw;
      lineEndPitch = arrivalEdge.pitch;
      lineArrivalLocked = true;
    } else {
      lineEndYaw = cameraYaw;
      lineEndPitch = cameraPitch;
    }
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  if (renderedAimSpeed > settleSpeed) lineHasBeenAboveSettleSpeed = true;

  if (!lineRawFinalEvaluated && isAimedAtRequiredTarget()) {
    if (!evaluateRawFlickGateAtTargetEntry()) return;
  }
  if (lineState !== LINE_STATE.TRACKING) return;

  const gateVisible = updateRawFlickGateForTracking();
  if (lineState !== LINE_STATE.TRACKING) return;
  if (gateVisible) renderActiveLineIfAllowed();
  updateSettleCandidate(now);
}

function commitLandedStrokeToCurrentWord() {
  if (!CONFIG.straightLineEnabled || lineState !== LINE_STATE.LANDED) return 0;

  const basePoints = Math.max(0, landedLinePoints);
  const multiplier = chainMultiplierValue();
  const points = basePoints * multiplier;
  pendingWordPoints += points;

  const group = activeArcGroup;
  if (group) {
    clearArcGroupFadeTimer(group);
    group.startYaw = lineStartYaw;
    group.startPitch = lineStartPitch;
    group.endYaw = lineEndYaw;
    group.endPitch = lineEndPitch;
    group.bankPoints = points;
    group.basePoints = basePoints;
    group.multiplier = multiplier;
    group.committed = true;
    group.broken = false;
    group.element.classList.remove("is-broken");
    // Lets key outlines know when the eating reaches or leaves this line.
    group.lineRef = { started: false, finished: false };
    lastCommittedLineRef = group.lineRef;
    placeCommittedArc(group);
    if (!committedWordArcs.includes(group)) committedWordArcs.push(group);
    activeArcGroup = null;
  }

  return points;
}

function sequentialWordBankEntryProgress(batch, index) {
  if (!batch || !Array.isArray(batch.entries) || batch.entries.length === 0) return 1;

  const entry = batch.entries[index];
  if (!entry) return 1;

  const lengthDegrees = Math.max(0, Number(entry.lineDegrees) || 0);
  const startDegrees = Math.max(0, Number(entry.consumeStartDegrees) || 0);
  const consumedDegrees = Math.max(0, Number(batch.consumedDegrees) || 0);

  if (lengthDegrees <= 1e-9) {
    return consumedDegrees >= startDegrees ? 1 : 0;
  }

  return clamp((consumedDegrees - startDegrees) / lengthDegrees, 0, 1);
}

// Points of the lines that are fully eaten. A line that is still being eaten
// adds nothing, however far along it is, so the stack total steps at line ends.
function wordBankBatchCompletedPoints(batch) {
  if (!batch || !Array.isArray(batch.entries) || batch.entries.length === 0) return 0;

  return batch.entries.reduce((sum, entry, index) => {
    if (sequentialWordBankEntryProgress(batch, index) < 1 - 1e-9) return sum;
    return sum + Math.max(0, Number(entry.points) || 0);
  }, 0);
}

// Points that bankedScore already holds but the overall number must not show
// yet: outline points credited to active stacks, and what each drain still owes.
function computeWordBankTransferScoreOverride() {
  if (wordBankTransfers.length === 0 && scoreDrains.length === 0) {
    scoreDisplayOverride = null;
    return;
  }

  const now = performance.now();
  const held = wordBankTransfers.reduce((sum, batch) => sum + batch.outlineCredited, 0)
    + scoreDrains.reduce((sum, drain) => sum + bankDrainRemaining(drain, now), 0);

  scoreDisplayOverride = bankedScore - held;
}

function bankDrainProgress(drain, now) {
  if (drain.durationMs <= 0) return 1;
  return clamp((now - drain.startTime) / drain.durationMs, 0, 1);
}

// Linear: the stack total falls at a constant rate over the drain's length.
function bankDrainRemaining(drain, now) {
  const amount = Math.max(0, Number(drain.batch.points) || 0) + drain.batch.outlineCredited;
  const progress = bankDrainProgress(drain, now);
  return amount * (1 - progress);
}

// Rows are created once per batch (a discrete event), then only their text changes.
function createBankRowsForBatch() {
  if (!bankRowsEl) return null;
  const pair = document.createElement("div");
  pair.className = "bank-row-pair";
  const equation = document.createElement("span");
  equation.className = "bank-row-equation";
  const base = document.createElement("span");
  base.className = "bank-eq-base";
  const mult = document.createElement("span");
  mult.className = "bank-eq-mult";
  const worth = document.createElement("span");
  worth.className = "bank-eq-worth";
  equation.append(base, " × ", mult, " = ", worth);
  const stack = document.createElement("span");
  stack.className = "bank-row-stack";
  pair.append(equation, stack);
  // Newest stack first in DOM order: column-reverse puts it nearest the score.
  bankRowsEl.insertBefore(pair, bankRowsEl.firstChild);
  return {
    pair, equation, base, mult, worth, stack,
    baseText: "", multText: "", worthText: "", stackText: ""
  };
}

function removeBankRowPair(owner) {
  if (!owner || !owner.rows) return;
  owner.rows.pair.remove();
  owner.rows = null;
}

function formatBankRowNumber(value) {
  const decimals = boundedInteger(CONFIG.bankRowsDecimals, 1, 0, 4);
  return Math.max(0, Number(value) || 0).toFixed(decimals);
}

function formatBankRowMultiplier(value) {
  return String(Math.round((Number(value) || 1) * 100) / 100);
}

function setBankRowText(rows, key, text) {
  if (rows[`${key}Text`] === text) return;
  rows[`${key}Text`] = text;
  rows[key].textContent = text;
}

function setBankRowPart(rows, key, text) {
  const previous = rows[`${key}Text`];
  if (previous === text) return null;
  rows[`${key}Text`] = text;
  rows[key].textContent = text;
  return previous;
}

// The worth of a line pulses when eating reaches the end of that line.
function pulseBankRowWorth(batch) {
  if (!batch || !batch.rows) return;
  pulseBankRowElement(batch.rows.worth);
}

// Runs every frame: only sets text, and only when it changed.
function updateBankRows() {
  if (!bankRowsEl) return;
  const now = performance.now();

  wordBankTransfers.forEach((batch) => {
    if (!batch.rows) return;
    const current = batch.entries.find((entry) => entry && !entry.complete);
    // With no line left to eat, the last equation stays on screen until the drain ends.
    if (current) {
      setBankRowPart(batch.rows, "base", formatBankRowNumber(current.basePoints));
      // The multiplier pulses only when its value changes (not on first appearance).
      const replacedMultiplier = setBankRowPart(batch.rows, "mult", formatBankRowMultiplier(current.multiplier));
      if (replacedMultiplier) pulseBankRowElement(batch.rows.mult);
      setBankRowPart(batch.rows, "worth", formatBankRowNumber(current.points));
    }
    // The stack total steps up when a line (or an outline) completes, and pulses on each step.
    const replacedStack = setBankRowPart(
      batch.rows,
      "stack",
      formatBankRowNumber(wordBankBatchCompletedPoints(batch) + batch.outlineCredited)
    );
    if (replacedStack) pulseBankRowElement(batch.rows.stack);
  });

  scoreDrains.forEach((drain) => {
    if (!drain.rows) return;
    setBankRowText(drain.rows, "stack", formatBankRowNumber(bankDrainRemaining(drain, now)));
  });
}

function triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees) {
  if (!batch || !Array.isArray(batch.entries)) return;

  const previous = Math.max(0, Number(previousConsumedDegrees) || 0);
  const current = Math.max(0, Number(batch.consumedDegrees) || 0);
  const epsilon = 1e-9;

  batch.entries.forEach((entry) => {
    if (!entry || entry.bankBeatTriggered) return;

    const lineDegrees = Math.max(0, Number(entry.lineDegrees) || 0);
    const endDegrees = Math.max(0, Number(entry.consumeStartDegrees) || 0) + lineDegrees;

    // Degenerate aim lines have no meaningful consumption span and therefore
    // do not create a repeated/ambiguous completion beat.
    if (lineDegrees <= epsilon) {
      entry.bankBeatTriggered = true;
      return;
    }

    if (previous < endDegrees - epsilon && current >= endDegrees - epsilon) {
      entry.bankBeatTriggered = true;
      pulseBankRowWorth(batch);
    }
  });
}

function renderSequentialWordBankBatch(batch) {
  if (!batch || !Array.isArray(batch.entries)) return;

  batch.entries.forEach((entry, index) => {
    if (!entry || entry.complete || !entry.group) return;
    const group = entry.group;
    if (!group.inUse || !arcGroupHasGeometry(group)) return;

    // The eating has reached the start of this line.
    if (
      group.lineRef &&
      Math.max(0, Number(batch.consumedDegrees) || 0) >=
        Math.max(0, Number(entry.consumeStartDegrees) || 0) - 1e-9
    ) {
      group.lineRef.started = true;
    }

    const entryProgress = sequentialWordBankEntryProgress(batch, index);
    if (entryProgress >= 1 - 1e-9) {
      releaseArcGroup(group);
      entry.group = null;
      entry.complete = true;
      return;
    }

    // Waiting its turn: a painted line needs no work at all.
    if (entryProgress <= 1e-9) {
      if (!group.baked) renderArcGroupRange(group, 0, 1, false);
      return;
    }

    // Its turn: it leaves the plane and becomes 3D pieces while it is eaten.
    if (group.baked) unbakeArcGroup(group);
    renderArcGroupRange(group, entryProgress, 1, false, true);
  });
}

function rerenderWordBankTransferArcs() {
  wordBankTransfers.forEach((batch) => {
    // Lines still waiting their turn follow the current baking settings.
    batch.entries.forEach((entry, index) => {
      if (
        entry?.group?.inUse &&
        !entry.complete &&
        sequentialWordBankEntryProgress(batch, index) <= 1e-9
      ) {
        placeCommittedArc(entry.group);
      }
    });
    renderSequentialWordBankBatch(batch);
  });
}

function releaseWordBankTransferBatch(batch) {
  if (!batch) return;
  (batch.entries || []).forEach((entry) => {
    if (entry?.group) releaseArcGroup(entry.group);
    if (entry) {
      entry.group = null;
      entry.complete = true;
    }
  });
  batch.entries = [];
  batch.complete = true;
}

function finishAllWordBankTransfersImmediately() {
  if (wordBankTransferFrameId) {
    window.cancelAnimationFrame(wordBankTransferFrameId);
    wordBankTransferFrameId = 0;
  }
  wordBankTransferGeneration += 1;

  if (wordBankTransfers.length > 0) {
    wordBankTransfers.forEach((batch) => {
      bankedScore += Math.max(0, Number(batch.points) || 0);
      releaseWordBankTransferBatch(batch);
      removeBankRowPair(batch);
    });
    wordBankTransfers = [];
  }

  // Drains have already banked their batch points; only their rows go.
  scoreDrains.forEach((drain) => {
    removeBankRowPair(drain);
    removeBankRowPair(drain.batch);
  });
  scoreDrains = [];

  scoreDisplayOverride = null;
  updateKeyOutlineReleases();
  updateScoreDisplay();
}

function updateWordBankTransfers(timestamp) {
  wordBankTransferFrameId = 0;
  if (wordBankTransfers.length === 0 && scoreDrains.length === 0) {
    scoreDisplayOverride = null;
    updateScoreDisplay();
    return;
  }

  const completedIds = new Set();

  wordBankTransfers.forEach((batch) => {
    const previousTimestamp = Number.isFinite(batch.lastTimestamp)
      ? batch.lastTimestamp
      : timestamp;
    const deltaSeconds = Math.max(0, timestamp - previousTimestamp) / 1000;
    batch.lastTimestamp = timestamp;

    const consumeRate = Math.max(0, Number(batch.consumeRate) || 0);
    const totalDegrees = Math.max(0, Number(batch.totalDegrees) || 0);
    const previousConsumedDegrees = Math.max(0, Number(batch.consumedDegrees) || 0);

    if (consumeRate <= 0 || totalDegrees <= 1e-9) {
      batch.consumedDegrees = totalDegrees;
    } else {
      batch.consumedDegrees = Math.min(
        totalDegrees,
        previousConsumedDegrees + consumeRate * deltaSeconds
      );
    }

    triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees);
    renderSequentialWordBankBatch(batch);

    if (batch.consumedDegrees >= totalDegrees - 1e-9) {
      batch.consumedDegrees = totalDegrees;
      renderSequentialWordBankBatch(batch);
      completedIds.add(batch.id);
    }
  });

  if (completedIds.size > 0) {
    const remaining = [];

    wordBankTransfers.forEach((batch) => {
      if (!completedIds.has(batch.id)) {
        remaining.push(batch);
        return;
      }

      bankedScore += Math.max(0, Number(batch.points) || 0);
      releaseWordBankTransferBatch(batch);
      // The drain runs at a fixed rate, so its length is set once from the amount at creation.
      const amount = Math.max(0, Number(batch.points) || 0) + batch.outlineCredited;
      const rate = Number(CONFIG.bankDrainRate);
      const cap = Math.max(0, Number(CONFIG.bankDrainMaxDuration) || 0);
      let durationSeconds = 0;
      if (Number.isFinite(rate) && rate > 0) {
        durationSeconds = amount / rate;
        if (cap > 0) durationSeconds = Math.min(durationSeconds, cap);
      }
      scoreDrains.push({
        batch,
        startTime: performance.now(),
        durationMs: durationSeconds * 1000,
        rows: batch.rows
      });
      // The last line's step into the full stack total pulses once; the count-down does not.
      if (batch.rows) pulseBankRowElement(batch.rows.stack);
    });

    wordBankTransfers = remaining;
  }

  // A drain that has reached its end gives its rows back.
  const drainNow = performance.now();
  let drainFinished = false;
  scoreDrains = scoreDrains.filter((drain) => {
    if (bankDrainProgress(drain, drainNow) < 1) return true;
    removeBankRowPair(drain);
    removeBankRowPair(drain.batch);
    drainFinished = true;
    return false;
  });
  // The overall number pulses once when a stack has finished banking into it.
  if (drainFinished) triggerScoreBankBeat();

  updateKeyOutlineReleases();
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();

  if (wordBankTransfers.length > 0 || scoreDrains.length > 0) {
    const generation = wordBankTransferGeneration;
    wordBankTransferFrameId = window.requestAnimationFrame((nextTimestamp) => {
      if (generation !== wordBankTransferGeneration) return;
      updateWordBankTransfers(nextTimestamp);
    });
  }
}

function ensureWordBankTransferLoop() {
  if (wordBankTransferFrameId || (wordBankTransfers.length === 0 && scoreDrains.length === 0)) return;
  const generation = wordBankTransferGeneration;
  wordBankTransferFrameId = window.requestAnimationFrame((timestamp) => {
    if (generation !== wordBankTransferGeneration) return;
    updateWordBankTransfers(timestamp);
  });
}

// ------------------------------------------------------------
// Clicked key outlines
// Every correct click puts an outline on that key. An outline stays until the
// eating of the finished word's lines reaches it, flashes, then disappears.
// Each outline is worth keyOutlinePoints, added when it flashes.
// ------------------------------------------------------------
function keyOutlineLetterState(letter) {
  let state = keyOutlineStateByLetter.get(letter);
  if (!state) {
    state = { holds: 0, flashTimer: 0, generation: 0 };
    keyOutlineStateByLetter.set(letter, state);
  }
  return state;
}

function holdKeyOutline(letter) {
  const element = outlineKeyByLetter.get(letter);
  if (!element) return;

  const state = keyOutlineLetterState(letter);
  state.holds += 1;
  state.generation += 1;
  if (state.flashTimer) {
    window.clearTimeout(state.flashTimer);
    state.flashTimer = 0;
  }
  element.classList.remove("is-flashing");
  element.classList.add("has-outline");
}

function flashAndReleaseKeyOutline(letter) {
  const element = outlineKeyByLetter.get(letter);
  if (!element) return;

  const state = keyOutlineLetterState(letter);
  state.holds = Math.max(0, state.holds - 1);
  state.generation += 1;
  const generation = state.generation;
  if (state.flashTimer) {
    window.clearTimeout(state.flashTimer);
    state.flashTimer = 0;
  }

  const finish = () => {
    state.flashTimer = 0;
    if (generation !== state.generation) return;
    element.classList.remove("is-flashing");
    // The same key can hold more than one outline at once. It looks like one
    // outline and only disappears when the last one is released.
    if (state.holds <= 0) element.classList.remove("has-outline");
  };

  const flashMs = Math.max(0, Number(CONFIG.keyOutlineFlashMs) || 0);
  element.classList.add("is-flashing");
  if (flashMs <= 0) {
    finish();
    return;
  }
  state.flashTimer = window.setTimeout(finish, flashMs);
}

function clearAllKeyOutlineVisuals() {
  keyOutlineStateByLetter.forEach((state) => {
    if (state.flashTimer) window.clearTimeout(state.flashTimer);
    state.flashTimer = 0;
    state.holds = 0;
    state.generation += 1;
  });
  outlineKeys.forEach((element) => {
    element.classList.remove("has-outline", "is-flashing");
  });
}

function keyOutlineTokenReady(token) {
  const arrival = token.arrivalLine;
  const departure = token.departureLine;

  // The line that reached this key must be fully eaten.
  if (arrival && !arrival.finished) return false;

  // The line that leaves this key must have started being eaten. Inside a
  // word it is unknown until the next correct click.
  if (!token.departureResolved) return false;
  if (departure && !departure.started) return false;

  // No line touches this key: it goes when its word's eating is finished.
  if (!arrival && !departure) return !token.batch || token.batch.complete;
  return true;
}

function updateKeyOutlineReleases() {
  if (keyOutlineTokens.length === 0) return;

  const stillHeld = [];
  let creditedPoints = 0;
  let releasedAny = false;

  keyOutlineTokens.forEach((token) => {
    if (token.wordCompleted && keyOutlineTokenReady(token)) {
      creditedPoints += token.points;
      if (token.batch) token.batch.outlineCredited += token.points;
      releasedAny = true;
      flashAndReleaseKeyOutline(token.letter);
      return;
    }
    stillHeld.push(token);
  });

  if (!releasedAny) return;

  keyOutlineTokens = stillHeld;
  bankedScore += creditedPoints;
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
}

function finalizeCompletedWordKeyOutlines(tokens, batch) {
  tokens.forEach((token) => {
    token.wordCompleted = true;
    token.batch = batch || null;
    // The last key of the word does not wait for the next word's line. It
    // flashes away when the eating reaches it, like every other key.
    if (!token.departureResolved) {
      token.departureResolved = true;
      token.departureLine = null;
    }
  });
  updateKeyOutlineReleases();
}

function releaseAllKeyOutlines(creditCurrentWord = false) {
  let creditedPoints = 0;
  keyOutlineTokens.forEach((token) => {
    if (token.wordCompleted || creditCurrentWord) creditedPoints += token.points;
  });

  keyOutlineTokens = [];
  lastClickOutlineToken = null;
  clearAllKeyOutlineVisuals();

  if (creditedPoints > 0) bankedScore += creditedPoints;
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
}

function registerCorrectClickKeyOutline(letter, lineRef) {
  if (!CONFIG.straightLineEnabled || !CONFIG.wordBankingEnabled) {
    lastClickOutlineToken = null;
    return;
  }

  // This click settles whether the previous key got an outgoing line.
  const previousToken = lastClickOutlineToken;
  if (previousToken && !previousToken.departureResolved) {
    previousToken.departureResolved = true;
    previousToken.departureLine = lineRef || null;
  }

  const token = {
    id: nextKeyOutlineTokenId++,
    letter,
    points: Math.max(0, Number(CONFIG.keyOutlinePoints) || 0) * chainMultiplierValue(),
    arrivalLine: lineRef || null,
    departureLine: null,
    departureResolved: false,
    wordCompleted: false,
    batch: null
  };

  keyOutlineTokens.push(token);
  lastClickOutlineToken = token;
  holdKeyOutline(letter);
  updateKeyOutlineReleases();
}

function beginCompletedWordBankTransfer() {
  setChainWordCount(0);
  if (!CONFIG.wordBankingEnabled) return 0;

  const points = Math.max(0, pendingWordPoints);
  const aimLineGroups = committedWordArcs.filter((group) => group?.inUse);
  const completedWordOutlineTokens = keyOutlineTokens.filter((token) => !token.wordCompleted);

  // Detach completed-word ownership immediately so the next word can begin
  // on the existing schedule while this old word continues banking visually.
  pendingWordPoints = 0;
  committedWordArcs = [];

  if (aimLineGroups.length === 0) {
    if (points > 0) {
      bankedScore += points;
      computeWordBankTransferScoreOverride();
      updateScoreDisplay();
    }
    finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, null);
    return points;
  }

  const consumeRate = Math.max(0, Number(CONFIG.wordBankConsumeRate) || 0);

  if (consumeRate <= 0) {
    bankedScore += points;
    aimLineGroups.forEach((group) => releaseArcGroup(group));
    computeWordBankTransferScoreOverride();
    updateScoreDisplay();
    finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, null);
    return points;
  }

  let consumeStartDegrees = 0;
  const entries = aimLineGroups.map((group) => {
    const lineDegrees = Math.max(
      0,
      Math.hypot(
        Number(group.endYaw) - Number(group.startYaw),
        Number(group.endPitch) - Number(group.startPitch)
      ) || 0
    );

    const entry = {
      group,
      points: Math.max(0, Number(group.bankPoints) || 0),
      basePoints: Math.max(0, Number(group.basePoints) || 0),
      multiplier: Number(group.multiplier) || 1,
      lineDegrees,
      consumeStartDegrees,
      complete: false,
      bankBeatTriggered: false
    };

    consumeStartDegrees += lineDegrees;
    return entry;
  });

  // `pendingWordPoints` is still the authoritative completed-word total.
  // Reconcile any floating-point accumulation difference onto the newest aim
  // line so the animated score reaches that exact total with no final jump.
  const entryPointTotal = entries.reduce((sum, entry) => sum + entry.points, 0);
  const residual = points - entryPointTotal;
  if (entries.length > 0 && Number.isFinite(residual)) {
    entries[entries.length - 1].points = Math.max(0, entries[entries.length - 1].points + residual);
  }

  const totalDegrees = Math.max(0, consumeStartDegrees);

  if (totalDegrees <= 1e-9) {
    bankedScore += points;
    aimLineGroups.forEach((group) => releaseArcGroup(group));
    computeWordBankTransferScoreOverride();
    updateScoreDisplay();
    finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, null);
    return points;
  }

  const now = performance.now();
  const batch = {
    id: nextWordBankTransferId++,
    entries,
    points,
    consumeRate,
    consumedDegrees: 0,
    totalDegrees,
    lastTimestamp: now,
    complete: false,
    outlineCredited: 0,
    rows: null
  };
  batch.rows = createBankRowsForBatch();

  // The oldest aim line starts consuming first. Every newer aim line remains
  // fully visible until the fixed-rate consumed distance reaches its turn.
  renderSequentialWordBankBatch(batch);
  wordBankTransfers.push(batch);
  finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, batch);
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
  ensureWordBankTransferLoop();
  return points;
}

function consumeStraightLineForCorrectClick() {
  let earned = 0;

  if (CONFIG.straightLineEnabled && lineState === LINE_STATE.LANDED) {
    earned = Math.max(0, landedLinePoints);

    if (CONFIG.wordBankingEnabled) {
      commitLandedStrokeToCurrentWord();
    } else {
      bankedScore += earned;
      updateScoreDisplay();
      releaseActiveArcGroup();
    }
  } else {
    releaseActiveArcGroup();
  }

  // The current gameplay attempt is finished at the accepted click. In word
  // banking mode, a successful aim line has already transferred to committed
  // visual ownership and therefore remains untouched by this reset.
  lineAttemptId += 1;
  clearStraightLineStateTimers();
  resetStraightLineData();
  lineState = LINE_STATE.IDLE;
  syncRenderedAimSample();
  return earned;
}

function setAimTyperStraightLine(enabled) {
  CONFIG.straightLineEnabled = Boolean(enabled);

  if (!CONFIG.straightLineEnabled) {
    // Completed-word transfers contain already-earned points. Resolve them
    // exactly before clearing current-word line state.
    finishAllWordBankTransfersImmediately();
    pendingWordPoints = 0;
    clearCommittedWordArcs();
    // Outlines of finished words keep their earned points. Outlines of the
    // word in progress are cleared with that word's pending points.
    releaseAllKeyOutlines(false);
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
    currentWordHasMissedLink = false;
  }

  // Enabling mid-target intentionally does not create a free incoming stroke.
  // The next accepted correct click creates the next WAITING opportunity.
  resetStraightLineToIdle();
  return CONFIG.straightLineEnabled;
}

window.setAimTyperStraightLine = setAimTyperStraightLine;

function updateTargetHoverState(force = false) {
  const targetLetter = currentWord()[typed.length] || null;
  const aimed = targetLetter ? aimedLetter() : null;
  const nextHovered = aimed && aimed === targetLetter ? targetLetter : null;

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

// ------------------------------------------------------------
// Aim-line tick sound. Procedural Web Audio only. It observes the drawn active
// line and never changes gate decisions, line state, scoring, or timing.
// ------------------------------------------------------------
const SOUND_TICK_FILTER_Q = 4;
const SOUND_TICK_LEVEL_JITTER = 0.1;
const SOUND_TICK_NOISE_SECONDS = 0.06;
const SOUND_TICK_MAX_LOOKAHEAD_SECONDS = 0.08; // ticks that would play later than this are dropped, never queued.
const SOUND_TICK_LEAD_SECONDS = 0.01; // small headroom so a tick is never scheduled in the audio past.
let audioNextTickTime = 0;
let audioClockOffset = -Infinity;
let audioContext = null;
let audioMasterGain = null;
let audioTickNoise = null;
let audioUnavailable = false;

function createAudioTickNoiseBuffer(context) {
  const length = Math.max(1, Math.floor(context.sampleRate * SOUND_TICK_NOISE_SECONDS));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

function ensureAudio() {
  if (audioUnavailable || !CONFIG.soundEnabled) return null;

  if (!audioContext) {
    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioMasterGain = audioContext.createGain();
      audioMasterGain.connect(audioContext.destination);
      audioTickNoise = createAudioTickNoiseBuffer(audioContext);
    } catch (error) {
      audioUnavailable = true;
      audioContext = null;
      audioMasterGain = null;
      audioTickNoise = null;
      return null;
    }
  }

  if (audioContext.state === "suspended") {
    const resumed = audioContext.resume();
    if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
  }
  return audioContext;
}

// AudioContext.currentTime only advances in audio-block steps (often 10-20 ms),
// so scheduling straight from it makes evenly spaced ticks land unevenly. This
// follows the high-resolution clock instead, locked to the freshest audio time
// seen, so ticks keep their real spacing.
function audioClockNow() {
  const perfSeconds = performance.now() / 1000;
  audioClockOffset = Math.max(audioClockOffset, audioContext.currentTime - perfSeconds);
  return perfSeconds + audioClockOffset;
}

function playAimLineTick(startTime) {
  const context = audioContext;
  if (!context || !audioMasterGain || !audioTickNoise) return;

  const pitchVariation = clamp(Number(CONFIG.soundTickPitchVariation) || 0, 0, 0.9);
  const pitchSpread = 1 + (Math.random() * 2 - 1) * pitchVariation;
  const levelSpread = 1 + (Math.random() * 2 - 1) * SOUND_TICK_LEVEL_JITTER;
  const peak = clamp(Number(CONFIG.soundVolume) || 0, 0, 1) * levelSpread;
  const decaySeconds = positiveNumber(CONFIG.soundTickDecayMs, 22, 2) / 1000;
  const start = Math.max(startTime, context.currentTime);

  const source = context.createBufferSource();
  source.buffer = audioTickNoise;

  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = positiveNumber(CONFIG.soundTickPitchHz, 2400, 100) * pitchSpread;
  filter.Q.value = SOUND_TICK_FILTER_Q;

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(peak, start);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + decaySeconds);

  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(audioMasterGain);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    envelope.disconnect();
  };
  source.start(start);
  source.stop(start + decaySeconds + 0.01);
}

// Places one tick on the audio timeline. Never closer than soundTickMinGapMs to
// the previous tick, and dropped (not queued) if it would play past the lookahead.
function scheduleAimLineTick(start) {
  const minGapSeconds = positiveNumber(CONFIG.soundTickMinGapMs, 20, 1) / 1000;
  const scheduled = Math.max(start, audioNextTickTime + minGapSeconds);
  if (scheduled > audioClockNow() + SOUND_TICK_LEAD_SECONDS + SOUND_TICK_MAX_LOOKAHEAD_SECONDS) return;
  audioNextTickTime = scheduled;
  playAimLineTick(scheduled);
}

// Rate-driven ticker: the smoothed drawn-line speed sets how often ticks occur,
// and a phase accumulator places them evenly. Distance crossings are not used.
function playAimLineTicks() {
  if (!CONFIG.soundEnabled || !CONFIG.straightLineEnabled) return;
  if (lineState !== LINE_STATE.TRACKING && lineState !== LINE_STATE.LANDED) return;
  if (!hasStraightLineGeometry()) return;

  const lineLength = Math.hypot(lineEndYaw - lineStartYaw, lineEndPitch - lineStartPitch);
  const now = performance.now();

  // First call for a stroke plays one reveal tick. The length that appeared with
  // the line is not replayed, and speed is measured from the next call on.
  if (lineTickLastTime === 0) {
    lineTickLastLength = lineLength;
    lineTickLastTime = now;
    lineTickSpeed = -1;
    lineTickPhase = 0;
    if (!ensureAudio()) return;
    scheduleAimLineTick(audioClockNow() + SOUND_TICK_LEAD_SECONDS);
    return;
  }

  const dtMs = clamp(now - lineTickLastTime, 4, 50);
  const growth = Math.max(0, lineLength - lineTickLastLength);
  const rawSpeed = growth / (dtMs / 1000);
  lineTickLastLength = lineLength;
  lineTickLastTime = now;

  if (lineTickSpeed < 0) {
    lineTickSpeed = rawSpeed;
  } else {
    const smoothingMs = positiveNumber(CONFIG.soundTickSpeedSmoothingMs, 60, 1);
    const blend = 1 - Math.exp(-dtMs / smoothingMs);
    lineTickSpeed += (rawSpeed - lineTickSpeed) * blend;
  }

  // Slow tail: below the cutoff the line is silent and the phase restarts.
  const minSpeedValue = Number(CONFIG.soundTickMinSpeedDegPerSec);
  const minSpeed = Number.isFinite(minSpeedValue) && minSpeedValue >= 0 ? minSpeedValue : 20;
  if (lineTickSpeed < minSpeed) {
    lineTickPhase = 0;
    return;
  }

  const spacing = positiveNumber(CONFIG.soundTickSpacingDegrees, 3, 0.1);
  const minGapMs = positiveNumber(CONFIG.soundTickMinGapMs, 20, 1);
  const rate = Math.min(lineTickSpeed / spacing, 1000 / minGapMs);
  const phaseStart = lineTickPhase;
  lineTickPhase += rate * dtMs / 1000;
  if (lineTickPhase < 1) return;

  if (!ensureAudio()) return;

  // Each tick sits where the phase crossed a whole number inside this frame, so
  // ticks are evenly spaced at the current rate (one frame of latency).
  const base = audioClockNow() + SOUND_TICK_LEAD_SECONDS;
  let k = 1;
  while (lineTickPhase >= 1) {
    lineTickPhase -= 1;
    const offsetSeconds = (k - phaseStart) / rate;
    scheduleAimLineTick(base + offsetSeconds);
    k += 1;
  }
}

// Camera look: rotate ONE world around the viewer position.
// The keyboard, active-key overlay, and enclosure all inherit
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

  CONFIG.aimLerpEnabled = nextEnabled;

  // Toggling either direction preserves the camera's current visible angle.
  targetCameraYaw = cameraYaw;
  targetCameraPitch = cameraPitch;

  if (changed) {
    if (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) {
      breakStraightLine("lerp-toggle", true);
    } else if (lineState === LINE_STATE.ARMED || lineState === LINE_STATE.DEPARTURE) {
      resetArmedAttemptToWaiting();
    } else {
      syncRenderedAimSample();
    }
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
  const overlayKeys = [
    activeKeyByLetter.get(letter),
    outlineKeyByLetter.get(letter)
  ];

  overlayKeys.forEach((overlayKey) => {
    if (!overlayKey) return;
    overlayKey.style.setProperty("--warp-z", `${z}px`);
    overlayKey.style.setProperty("--warp-pitch", `${pitch}deg`);
    overlayKey.style.setProperty("--warp-yaw", `${yaw}deg`);
  });
}

// Key geometry comes from CONFIG and the viewport (computeKeyLayout), never from
// measuring the page. The CSS still receives the same warp values as custom properties.
function warpKeys() {
  // innerWidth is 0 while the browser pane is hidden. Keep the previous layout
  // and recompute on the next resize.
  if (!(window.innerWidth > 0)) return;

  const layout = computeKeyLayout(window.innerWidth).keys;

  letterKeys.forEach((key) => {
    const letter = key.dataset.key;
    const geometry = layout.get(letter);
    if (!geometry) return;

    keyGeometryByLetter.set(letter, geometry);

    key.style.setProperty("--warp-z", `${geometry.warpZ}px`);
    key.style.setProperty("--warp-pitch", `${geometry.pitch}deg`);
    key.style.setProperty("--warp-yaw", `${geometry.yaw}deg`);

    copyWarpToOverlays(letter, geometry.warpZ, geometry.pitch, geometry.yaw);
  });

  // Restore the current active/preview states using the freshly calculated
  // local normals.
  keyPopStates.forEach((state) => { state.settled = false; });
  updateKeyDimming();
  layoutBakedLinePlane();
}

function applyConfig() {
  const root = document.documentElement;
  const nextWordBankingEnabled = Boolean(CONFIG.wordBankingEnabled);

  // CONFIG owns the resting score position/brightness. Cancel any in-flight
  // bank beat so reapplication cannot leave stale animated values behind.
  resetScoreBankBeatVisual(true);

  if (appliedWordBankingEnabled && !nextWordBankingEnabled) {
    finishAllWordBankTransfersImmediately();
    if (pendingWordPoints > 0) {
      bankedScore += pendingWordPoints;
      pendingWordPoints = 0;
    }
    clearCommittedWordArcs();
    // Banking is off: nothing waits to be eaten, so every outline pays out now.
    releaseAllKeyOutlines(true);
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
    scoreDisplayOverride = null;
    updateScoreDisplay();
  } else if (!appliedWordBankingEnabled && nextWordBankingEnabled) {
    pendingWordPoints = 0;
    clearCommittedWordArcs();
    releaseAllKeyOutlines(false);
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
  }
  appliedWordBankingEnabled = nextWordBankingEnabled;

  // Turning stacking off while a perfect word is being held: eat it now.
  const nextPerfectWordStacking = Boolean(CONFIG.perfectWordStackingEnabled);
  if (appliedPerfectWordStacking && !nextPerfectWordStacking) {
    // A chain only exists while stacking is on, so the multiplier drops to x1.
    setChainWordCount(0);
  }
  if (appliedPerfectWordStacking && !nextPerfectWordStacking && heldWordAwaitingConnector) {
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
    if (nextWordBankingEnabled) beginCompletedWordBankTransfer();
  }
  appliedPerfectWordStacking = nextPerfectWordStacking;

  root.style.setProperty("--perspective", `${CONFIG.perspective}px`);
  root.style.setProperty("--camera-z", `${CONFIG.perspective}px`);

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
    "--key-outline-flash-opacity",
    String(clamp(CONFIG.keyOutlineFlashOpacity, 0, 1))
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
  root.style.setProperty("--bank-rows-font-size", `${Math.max(1, Number(CONFIG.bankRowsFontSize) || 18)}px`);
  root.style.setProperty("--bank-rows-gap", `${Number(CONFIG.bankRowsGap) || 0}px`);
  root.style.setProperty("--bank-rows-opacity", String(clamp(Number(CONFIG.bankRowsOpacity) || 0, 0, 1)));
  root.style.setProperty(
    "--score-bank-origin-x",
    `${Number(CONFIG.scoreBankBeatOriginX) || 0}px`
  );
  root.style.setProperty(
    "--score-bank-origin-y",
    `${Number(CONFIG.scoreBankBeatOriginY) || 0}px`
  );
  root.style.setProperty(
    "--score-brightness",
    String(clamp(CONFIG.scoreBrightness, 0, 1))
  );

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
  applyFlickDebugConfig();
  ensureStraightLineArcGroupPool();
  rerenderCommittedWordArcs();
  rerenderWordBankTransferArcs();
  if (
    activeArcGroup &&
    (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
    hasStraightLineGeometry() &&
    rawFlickGateVisible()
  ) {
    renderActiveLineIfAllowed();
  } else if (activeArcGroup) {
    hideArcGroupVisual(activeArcGroup, true);
  }
  warpKeys();
  applyView();
  syncRenderedAimSample();
}

// Nearest key under the crosshair, with each key at its current pop.
function hitKeyAtOrientation(yawDegrees, pitchDegrees, now) {
  const perspective = Number(CONFIG.perspective) || 600;
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);
  const dx = cosPitch * Math.sin(yaw);
  const dy = Math.sin(pitch);
  const dz = -cosPitch * Math.cos(yaw);
  let bestLetter = null;
  let bestT = Infinity;

  keyGeometryByLetter.forEach((geometry, letter) => {
    const m = geometry.hitModel;
    const pop = keyPopDistanceAt(letter, now);
    const cx = m.cx + m.nx * pop;
    const cy = m.cy + m.ny * pop;
    const cz = m.cz + m.nz * pop;
    const denominator = m.nx * dx + m.ny * dy + m.nz * dz;
    if (denominator >= -1e-9) return; // Back of the key: CSS uses backface-visibility: hidden.
    const t = (m.nx * cx + m.ny * cy + m.nz * (cz - perspective)) / denominator;
    if (!(t > 0) || t >= bestT) return;
    const hitX = t * dx - cx;
    const hitY = t * dy - cy;
    const hitZ = perspective + t * dz - cz;
    const across = hitX * m.ux + hitY * m.uy + hitZ * m.uz;
    const down = hitX * m.vx + hitY * m.vy + hitZ * m.vz;
    if (Math.abs(across) > m.halfWidth || Math.abs(down) > m.halfHeight) return;
    bestT = t;
    bestLetter = letter;
  });

  return bestLetter;
}

function aimedLetter(now = performance.now()) {
  return hitKeyAtOrientation(cameraYaw, cameraPitch, now);
}

function perfectWordStackingActive() {
  return Boolean(
    CONFIG.perfectWordStackingEnabled &&
    CONFIG.straightLineEnabled &&
    CONFIG.wordBankingEnabled
  );
}

// A same-key transition where the crosshair never left the departure key is
// connected without an aim line. Leaving and returning still follows the normal
// line rules because the state has moved past WAITING/ARMED/DEPARTURE.
function isSameKeyStay(letter) {
  return Boolean(
    CONFIG.straightLineEnabled &&
    letter &&
    lineDepartureKeyLetter === letter &&
    (lineState === LINE_STATE.WAITING ||
      lineState === LINE_STATE.ARMED ||
      lineState === LINE_STATE.DEPARTURE)
  );
}

function fireAtCrosshair() {
  const aimed = aimedLetter();
  if (!aimed) return;

  const requiredLetter = currentWord()[typed.length] || null;
  const isCorrectTarget = aimed === requiredLetter;

  // Every clicked key flashes the configured hit color. Scoring/word progress
  // still only respond to the required target.
  flashKey(aimed);

  if (!isCorrectTarget) return;

  const clickedLetter = aimed;
  const stackingActive = perfectWordStackingActive();
  const isFirstLetterOfWord = typed.length === 0;
  const stayedOnSameKey = isSameKeyStay(clickedLetter);
  if (stayedOnSameKey) recordFlickDebugStroke("STAY");
  lastCommittedLineRef = null;
  consumeStraightLineForCorrectClick();
  const committedLineRef = lastCommittedLineRef;
  lastCommittedLineRef = null;
  const result = pressLetter(clickedLetter);

  if (!result.correct) return;

  if (stackingActive) {
    if (isFirstLetterOfWord) {
      // This click settles the connector line from the previous word.
      currentWordHasMissedLink = false;
      if (heldWordAwaitingConnector) {
        heldWordAwaitingConnector = false;
        // No straight connector and no same-key stay: the held word was not
        // perfect after all, so the whole held stack is eaten now as one
        // connected set. This click starts fresh, so its outline is added after
        // the stack is handed off.
        if (!committedLineRef && !stayedOnSameKey) {
          beginCompletedWordBankTransfer();
        } else {
          setChainWordCount(chainWordCount + 1);
        }
      }
    } else if (!committedLineRef && !stayedOnSameKey) {
      currentWordHasMissedLink = true;
    }
  }

  // Every correct click leaves an outline on that key.
  registerCorrectClickKeyOutline(clickedLetter, committedLineRef);

  if (result.completed) {
    if (stackingActive && !currentWordHasMissedLink) {
      // Every letter in this word was joined by a straight line or a same-key
      // stay. Keep it, and everything stacked before it, on screen until the
      // connector is known.
      heldWordAwaitingConnector = true;
    } else if (CONFIG.wordBankingEnabled) {
      // Eats this word together with any stack held before it.
      beginCompletedWordBankTransfer();
      heldWordAwaitingConnector = false;
    }
    // The next word may only create an aim-line opportunity if the crosshair
    // is still occupying this exact clicked key when that word appears.
    pendingNextWordDepartureKeyLetter = clickedLetter;
  } else {
    beginStraightLineOpportunity(clickedLetter);
  }
}

// Mouse-look only. Physical keyboard input is intentionally unused.
document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== scene) return;

  // A new target waits for fresh physical input so residual lerp motion from
  // the previous flick cannot accidentally start the next scoring line.
  armStraightLineFromFreshInput(event);
  recordRawFlickMovement(event);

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
  ensureAudio();

  if (document.pointerLockElement !== scene) {
    scene.requestPointerLock();
    return;
  }

  fireAtCrosshair();
});

function handleStraightLineInterruption(reason) {
  if (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) {
    breakStraightLine(reason, true);
    return;
  }

  if (lineState === LINE_STATE.ARMED || lineState === LINE_STATE.DEPARTURE) {
    resetArmedAttemptToWaiting();
    return;
  }

  // IDLE, WAITING, and BROKEN keep their semantic state. Just clear stale
  // sampling/timer information so no discontinuity appears on resume.
  clearStraightLineStateTimers();
  syncRenderedAimSample();
}

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === scene) {
    syncRenderedAimSample();
    scheduleTargetHoverUpdate(true);
    return;
  }

  handleStraightLineInterruption("pointer-lock-loss");
});

window.addEventListener("blur", () => {
  handleStraightLineInterruption("window-blur");
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    handleStraightLineInterruption("tab-hidden");
  } else {
    syncRenderedAimSample();
  }
});

let resizeFrameId = 0;

window.addEventListener("resize", () => {
  window.cancelAnimationFrame(resizeFrameId);
  resizeFrameId = window.requestAnimationFrame(() => {
    warpKeys();
    applyView();
    rerenderCommittedWordArcs();
    rerenderWordBankTransferArcs();
    updateStraightLineVisual();
    scheduleTargetHoverUpdate(true);
  });
});

renderWord();
applyConfig();
