// The pause screen's sensitivity setting (plan 059): mouse sensitivity, typed in this game's units or in CS2 / Valorant units.
// Whatever is typed is converted to this game's CONFIG.mouseSensitivity (degrees per mouse movement unit) and applied at once.
const SENSITIVITY_STORAGE_KEY = "aim_typer.mouseSensitivity";
const SENSITIVITY_MIN = 0.0005;
const SENSITIVITY_MAX = 2;
// Degrees of view per raw mouse count at a sensitivity of 1. "game" is this game's own unit (no entry).
const SENSITIVITY_GAME_YAW = { cs2: 0.022, valorant: 0.07 };

const sensGameSelect = document.getElementById("sensGame");
const sensValueInput = document.getElementById("sensValue");

// How many of this game's sensitivity units one unit of the chosen game is.
function sensitivityFactor(gameKey) {
  const yaw = SENSITIVITY_GAME_YAW[gameKey];
  if (!yaw) return 1;
  return yaw / positiveNumber(CONFIG.mouseInputScale, 1, 0.001);
}

function formatSensitivity(value) {
  return String(Number(value.toFixed(4)));
}

// Shows the current sensitivity in the chosen game's units. Called when the game pauses and when the dropdown changes.
function refreshSensitivityInput() {
  if (!sensGameSelect || !sensValueInput) return;
  sensValueInput.value = formatSensitivity(CONFIG.mouseSensitivity / sensitivityFactor(sensGameSelect.value));
}

// gameSensitivity is in this game's units.
function applySensitivity(gameSensitivity) {
  CONFIG.mouseSensitivity = clamp(gameSensitivity, SENSITIVITY_MIN, SENSITIVITY_MAX);
  try {
    window.localStorage.setItem(SENSITIVITY_STORAGE_KEY, String(CONFIG.mouseSensitivity));
  } catch (error) {
    // Storage can be blocked: the setting then lasts until the page is reloaded.
  }
}

function loadSavedSensitivity() {
  let saved = NaN;
  try {
    saved = Number(window.localStorage.getItem(SENSITIVITY_STORAGE_KEY));
  } catch (error) {
    return;
  }
  if (Number.isFinite(saved) && saved >= SENSITIVITY_MIN && saved <= SENSITIVITY_MAX) {
    CONFIG.mouseSensitivity = saved;
  }
}

if (sensGameSelect && sensValueInput) {
  // Changing the game only re-shows the same sensitivity in that game's units.
  sensGameSelect.addEventListener("change", refreshSensitivityInput);
  sensValueInput.addEventListener("input", () => {
    const typed = Number(sensValueInput.value);
    // Empty, zero, negative or invalid: keep the current sensitivity.
    if (!Number.isFinite(typed) || typed <= 0) return;
    applySensitivity(typed * sensitivityFactor(sensGameSelect.value));
  });
  // When the box is left, show the stored value (it may have been clamped).
  sensValueInput.addEventListener("change", refreshSensitivityInput);
}

loadSavedSensitivity();

// Lifetime score (plan 061): every point ever banked, across sessions, shown on the pause screen.
const LIFETIME_STORAGE_KEY = "aim_typer.lifetimeScore";
const lifetimeScoreText = document.getElementById("lifetimeScore");
// What earlier sessions saved, read once at load. The lifetime total is this plus the number the score counter shows now.
let lifetimeScoreBase = 0;

// The same value the score counter draws, so the lifetime total can never read lower than the counter.
function currentLifetimeScore() {
  return lifetimeScoreBase + Math.max(0, Number(scoreDisplayOverride ?? bankedScore) || 0);
}

function loadLifetimeScore() {
  let saved = NaN;
  try {
    saved = Number(window.localStorage.getItem(LIFETIME_STORAGE_KEY));
  } catch (error) {
    return;
  }
  // A missing key reads as 0. Anything invalid or negative is ignored.
  if (Number.isFinite(saved) && saved >= 0) lifetimeScoreBase = saved;
}

function saveLifetimeScore() {
  try {
    window.localStorage.setItem(LIFETIME_STORAGE_KEY, String(currentLifetimeScore()));
  } catch (error) {
    // Storage can be blocked: the lifetime total then only lasts until the page is closed.
  }
}

// Shows the lifetime score and saves it. Called when the game pauses.
function refreshLifetimeScore() {
  if (lifetimeScoreText) lifetimeScoreText.textContent = formatScore(currentLifetimeScore());
  saveLifetimeScore();
}

window.addEventListener("pagehide", saveLifetimeScore);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveLifetimeScore();
});

loadLifetimeScore();
