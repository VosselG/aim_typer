// ------------------------------------------------------------
// aim_typer parameters
// Change these values to tune the 3D aimer.
// ------------------------------------------------------------
const CONFIG = {
  perspective: 600,          // px. Camera distance / field of view. Lower = stronger perspective.
  mouseSensitivity: 0.10,   // degrees per mouse movement unit.
  maxYaw: 64,                // max camera look left/right in degrees.
  maxPitch: 32,              // max camera look up/down in degrees.

  horizontalWarp: 35,        // degrees. Outer keys rotate inward toward the viewer.
  verticalWarp: 5,           // degrees. Top/bottom rows rotate inward toward the viewer.
  horizontalDepth: 42,       // px. Outer keys move TOWARD the viewer.
  verticalDepth: 10,         // px. Top/bottom rows move TOWARD the viewer.
  curvePower: 1.7,           // curvature shape. Higher = flatter center, stronger edges.

  followingLetterOpacity: 0.45, // 0-1. Brightness of the letter after the current target.
  keyPopDepth: 28,           // px. How far the current target pops toward the viewer.
  followingPopRatio: 0.5,    // 0-1. How far the following letter sits between base and current target.
  keyPopDuration: 0.25,      // seconds. Ease-out duration for popping out and returning.

  confettiCount: 3,          // symbols released per click.
  confettiShootDistance: 128, // px. Initial sideways burst distance.
  confettiShootDuration: 0.18, // seconds. Ease-out burst duration.
  confettiFloatDistance: 34, // px. How far symbols drift downward afterward.
  confettiFloatDuration: 0.85, // seconds. Slow fall + fade duration.
  confettiFontSize: 64,      // px. Symbol size.
  confettiSymbols: ["*"],
  confettiColors: ["#c9f7c5", "#fff3b0", "#bfe8ff"], // pale green, yellow, blue only.

  debugGridEnabled: true,     // true/false. True 3D lattice made from X/Y/Z lines.
  debugGridWidth: 1152,       // px. Total X span.
  debugGridHeight: 640,       // px. Total Y span.
  debugGridDepth: 640,        // px. Total Z span.
  debugGridSpacing: 80,       // px. Distance between lattice lines.
  debugGridCenterZ: -120,     // px. Moves the entire lattice forward/back.
  debugGridOpacity: 0.14,     // 0-1. Regular lattice line opacity.
  debugGridAxisOpacity: 0.42, // 0-1. X/Y/Z center-axis opacity.

  keyFlashMs: 90,            // red flash duration.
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

const scene = document.getElementById("scene");
const world = document.getElementById("world");
const wordEl = document.getElementById("word");
const keyboard = document.getElementById("keyboard");
const confettiKeyboard = document.getElementById("confettiKeyboard");
const activeKeyboard = document.getElementById("activeKeyboard");
const debugGrid = document.getElementById("debugGrid");

const letterKeys = [...keyboard.querySelectorAll("[data-key]")];

// Duplicate only the keyboard geometry. All three layers sit inside ONE world,
// so camera perspective is calculated once and remains identical for all of them.
confettiKeyboard.innerHTML = keyboard.innerHTML;
activeKeyboard.innerHTML = keyboard.innerHTML;

const confettiKeys = [...confettiKeyboard.querySelectorAll("[data-key]")];
const activeKeys = [...activeKeyboard.querySelectorAll("[data-key]")];
const confettiKeyByLetter = new Map(confettiKeys.map((key) => [key.dataset.key, key]));
const activeKeyByLetter = new Map(activeKeys.map((key) => [key.dataset.key, key]));

[...confettiKeys, ...activeKeys].forEach((key) => {
  key.tabIndex = -1;
  key.removeAttribute("aria-label");
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function centeredPositions(span, spacing) {
  const safeSpan = Math.max(0, Number(span) || 0);
  const safeSpacing = Math.max(4, Number(spacing) || 4);
  const half = safeSpan / 2;
  const values = [0];

  for (let distance = safeSpacing; distance <= half + 0.001; distance += safeSpacing) {
    values.push(distance, -distance);
  }

  values.sort((a, b) => a - b);
  return values;
}

function addGridLine(axis, a, b, start, length, isAxis = false) {
  const line = document.createElement("span");
  line.className = `debug-grid-line${isAxis ? " axis" : ""}`;
  line.style.width = `${Math.max(1, length)}px`;

  if (axis === "x") {
    // X line: starts at x=start, positioned at y=a, z=b.
    line.style.transform = `translate3d(${start}px, ${a}px, ${b}px)`;
  } else if (axis === "y") {
    // Y line: local X axis is rotated so it extends downward through Y.
    line.style.transform = `translate3d(${a}px, ${start}px, ${b}px) rotateZ(90deg)`;
  } else {
    // Z line: local X axis is rotated so it extends forward through Z.
    line.style.transform = `translate3d(${a}px, ${b}px, ${start}px) rotateY(-90deg)`;
  }

  debugGrid.appendChild(line);
}

function buildDebugGrid() {
  debugGrid.replaceChildren();

  const width = Math.max(0, Number(CONFIG.debugGridWidth) || 0);
  const height = Math.max(0, Number(CONFIG.debugGridHeight) || 0);
  const depth = Math.max(0, Number(CONFIG.debugGridDepth) || 0);
  const spacing = Math.max(4, Number(CONFIG.debugGridSpacing) || 4);
  const centerZ = Number(CONFIG.debugGridCenterZ) || 0;

  const xs = centeredPositions(width, spacing);
  const ys = centeredPositions(height, spacing);
  const zsLocal = centeredPositions(depth, spacing);
  const zs = zsLocal.map((z) => z + centerZ);

  const xStart = -width / 2;
  const yStart = -height / 2;
  const zStart = centerZ - depth / 2;

  // Actual 3D lattice: lines run along all three axes throughout the volume.
  // This is not a textured 2D plane tilted in 3D.
  for (const y of ys) {
    for (let zi = 0; zi < zs.length; zi += 1) {
      const z = zs[zi];
      addGridLine("x", y, z, xStart, width, y === 0 && zsLocal[zi] === 0);
    }
  }

  for (const x of xs) {
    for (let zi = 0; zi < zs.length; zi += 1) {
      const z = zs[zi];
      addGridLine("y", x, z, yStart, height, x === 0 && zsLocal[zi] === 0);
    }
  }

  for (const x of xs) {
    for (const y of ys) {
      addGridLine("z", x, y, zStart, depth, x === 0 && y === 0);
    }
  }
}

function currentWord() {
  return words[currentIndex];
}

function updateKeyDimming() {
  const word = currentWord();
  const nextLetter = word[typed.length] || null;
  const followingLetter = word[typed.length + 1] || null;

  letterKeys.forEach((key) => {
    const letter = key.dataset.key;
    const isNext = letter === nextLetter;
    const isFollowing = !isNext && letter === followingLetter;

    key.classList.toggle("next-letter", isNext);
    key.classList.toggle("following-letter", isFollowing);
    key.classList.toggle("dimmed", !isNext && !isFollowing);

    const activeProxy = activeKeyByLetter.get(letter);
    if (activeProxy) {
      activeProxy.classList.toggle("next-letter", isNext);
    }
  });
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
}

function pressLetter(letter) {
  const word = currentWord();

  if (typed.length >= word.length) return;
  if (letter !== word[typed.length]) return;

  typed += letter;
  renderWord();

  if (typed === word) {
    window.setTimeout(nextWord, CONFIG.nextWordDelayMs);
  }
}

function flashKey(key) {
  key.classList.add("active");
  window.setTimeout(() => key.classList.remove("active"), CONFIG.keyFlashMs);
}

function randomFrom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function burstConfetti(key) {
  const count = Math.max(0, Math.floor(CONFIG.confettiCount));
  if (count === 0) return;

  const slot = confettiKeyByLetter.get(key.dataset.key);
  if (!slot) return;

  const shootDistance = Math.max(0, CONFIG.confettiShootDistance);
  const floatDistance = Math.max(0, CONFIG.confettiFloatDistance);
  const shootDurationMs = Math.max(0, CONFIG.confettiShootDuration) * 1000;
  const floatDurationMs = Math.max(0, CONFIG.confettiFloatDuration) * 1000;
  const totalDurationMs = Math.max(1, shootDurationMs + floatDurationMs);
  const shootOffset = clamp(shootDurationMs / totalDurationMs, 0, 1);
  const sourceDepth = Math.max(0, CONFIG.keyPopDepth);

  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const sideVariation = 0.72 + Math.random() * 0.42;
    const burstX = side * shootDistance * sideVariation;
    const burstY = (Math.random() - 0.5) * shootDistance * 0.46;
    const floatX = (Math.random() - 0.5) * 24;
    const floatY = floatDistance * (0.8 + Math.random() * 0.45);
    const rotation = (Math.random() - 0.5) * 120;
    const floatRotation = side * (20 + Math.random() * 35);

    const particle = document.createElement("span");
    particle.className = "confetti-particle";
    particle.textContent = randomFrom(CONFIG.confettiSymbols);
    particle.style.color = randomFrom(CONFIG.confettiColors);
    particle.style.fontSize = `${Math.max(1, CONFIG.confettiFontSize)}px`;
    slot.appendChild(particle);

    const animation = particle.animate(
      [
        {
          transform: `translate3d(-50%, -50%, ${sourceDepth}px) rotate(0deg)`,
          opacity: 1,
          offset: 0,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)"
        },
        {
          transform: `translate3d(calc(-50% + ${burstX}px), calc(-50% + ${burstY}px), ${sourceDepth}px) rotate(${rotation}deg)`,
          opacity: 1,
          offset: shootOffset,
          easing: "ease-out"
        },
        {
          transform: `translate3d(calc(-50% + ${burstX + floatX}px), calc(-50% + ${burstY + floatY}px), ${sourceDepth}px) rotate(${rotation + floatRotation}deg)`,
          opacity: 0,
          offset: 1
        }
      ],
      {
        duration: totalDurationMs,
        fill: "forwards"
      }
    );

    const cleanup = () => particle.remove();
    animation.addEventListener("finish", cleanup, { once: true });
    animation.addEventListener("cancel", cleanup, { once: true });
  }
}

// Camera look: rotate ONE world around the viewer position.
// The keyboard, active-key overlay, confetti overlay, and debug grid all inherit
// this exact transform instead of each calculating their own camera perspective.
function applyView() {
  world.style.transform = `rotateX(${-cameraPitch}deg) rotateY(${cameraYaw}deg)`;
}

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

    key.style.setProperty("--warp-z", `${z}px`);
    key.style.setProperty("--warp-pitch", `${keyPitch}deg`);
    key.style.setProperty("--warp-yaw", `${keyYaw}deg`);

    copyWarpToOverlays(key.dataset.key, z, keyPitch, keyYaw);
  });

  world.style.transform = previousTransform;
}

function applyConfig() {
  document.documentElement.style.setProperty("--perspective", `${CONFIG.perspective}px`);
  document.documentElement.style.setProperty("--camera-z", `${CONFIG.perspective}px`);
  document.documentElement.style.setProperty(
    "--following-letter-opacity",
    String(clamp(CONFIG.followingLetterOpacity, 0, 1))
  );
  document.documentElement.style.setProperty(
    "--key-pop-depth",
    `${Math.max(0, CONFIG.keyPopDepth)}px`
  );
  document.documentElement.style.setProperty(
    "--following-pop-depth",
    `${Math.max(0, CONFIG.keyPopDepth) * clamp(CONFIG.followingPopRatio, 0, 1)}px`
  );
  document.documentElement.style.setProperty(
    "--key-pop-duration",
    `${Math.max(0, CONFIG.keyPopDuration)}s`
  );

  document.documentElement.style.setProperty("--debug-grid-opacity", String(clamp(CONFIG.debugGridOpacity, 0, 1)));
  document.documentElement.style.setProperty("--debug-grid-axis-opacity", String(clamp(CONFIG.debugGridAxisOpacity, 0, 1)));
  debugGrid.classList.toggle("is-hidden", !CONFIG.debugGridEnabled);
  buildDebugGrid();

  warpKeys();
  applyView();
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

  const isWhiteTarget = key.classList.contains("next-letter");
  if (isWhiteTarget) burstConfetti(key);

  flashKey(key);
  pressLetter(key.dataset.key);
}

// Mouse-look only. Physical keyboard input is intentionally unused.
document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== scene) return;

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

  applyView();
});

document.addEventListener("mousedown", (event) => {
  event.preventDefault();

  if (document.pointerLockElement !== scene) {
    scene.requestPointerLock();
    return;
  }

  fireAtCrosshair();
});

window.addEventListener("resize", () => {
  window.requestAnimationFrame(() => {
    warpKeys();
    applyView();
  });
});

renderWord();
applyConfig();
