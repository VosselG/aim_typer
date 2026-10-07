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
const letterKeys = [...document.querySelectorAll("[data-key]")];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function currentWord() {
  return words[currentIndex];
}

function updateKeyDimming() {
  // Only keep keys bright if that letter still appears somewhere
  // in the untyped portion of the current word.
  //
  // Example: "purple"
  // - Before typing: P stays bright because two P's are still needed.
  // - After the first P: P stays bright because another P is still ahead.
  // - After the second P: P dims because no P's remain.
  const remainingLetters = new Set(currentWord().slice(typed.length).split(""));

  letterKeys.forEach((key) => {
    const letter = key.dataset.key;
    key.classList.toggle("dimmed", !remainingLetters.has(letter));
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

// Camera look:
// The world rotates around the viewer position, not around the keyboard.
// This makes the view behave like standing in front of the keyboard and looking around.
function applyView() {
  world.style.transform = `rotateX(${-cameraPitch}deg) rotateY(${cameraYaw}deg)`;
}

function warpKeys() {
  // Remove the previous warp before measuring the flat keyboard.
  letterKeys.forEach((key) => {
    key.style.transform = "none";
  });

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

    // Right-side keys rotate left; left-side keys rotate right.
    // Top keys tilt down; bottom keys tilt up.
    // Together, every key face points toward the viewer in front of the keyboard.
    const keyYaw = -nx * CONFIG.horizontalWarp;
    const keyPitch = ny * CONFIG.verticalWarp;

    // Concave toward the viewer: edges come forward instead of receding backward.
    const xDepth = Math.pow(Math.abs(nx), CONFIG.curvePower) * CONFIG.horizontalDepth;
    const yDepth = Math.pow(Math.abs(ny), CONFIG.curvePower) * CONFIG.verticalDepth;
    const z = xDepth + yDepth;

    key.style.transform = `translateZ(${z}px) rotateX(${keyPitch}deg) rotateY(${keyYaw}deg)`;
  });
}

function applyConfig() {
  document.documentElement.style.setProperty("--perspective", `${CONFIG.perspective}px`);
  document.documentElement.style.setProperty("--camera-z", `${CONFIG.perspective}px`);
  warpKeys();
  applyView();
}

function aimedKey() {
  const x = window.innerWidth / 2;
  const y = window.innerHeight / 2;
  const element = document.elementFromPoint(x, y);
  return element ? element.closest(".key") : null;
}

function fireAtCrosshair() {
  const key = aimedKey();
  if (!key) return;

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
  window.requestAnimationFrame(warpKeys);
});

renderWord();
applyConfig();
