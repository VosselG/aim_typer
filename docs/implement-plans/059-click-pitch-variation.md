# 059 — Click pitch variation, and a sensitivity setting on the pause screen

**Status:** approved by the user, ready to implement. (One plan for both parts, by the user's choice: part A is small, part B is the larger one.)
**Current project version:** `0.37.0`.
**Implementation version:** `0.38.0` (minor: new settings). Bump it once, for both parts.
**Touches:**
- Part A: `src/20-sound.js` (the function `playCorrectClickSound` and its comment only), `src/01-config.js` (one new line next to the other `soundClick*` lines).
- Part B: `index.html`, `style.css`, `src/01-config.js` (one new line next to `mouseSensitivity`), `src/25-input.js` (pause/resume, the mousedown handler, the pointerlockchange handler), a **new** file `src/27-pause-settings.js`.
- Both: `docs/project_rules.txt`, `info.txt`.

**Do not touch:** anything else. In particular **do not change the values the user tuned** in `src/01-config.js` (`soundClickVolume`, `soundClickPitchHz`, `soundClickDecayMs`, `mouseSensitivity`), the aim-line tick code, `soundTickPitchVariation`, `src/23-fire.js`, the game clock and timers in `src/03`, goldens (never re-record), `tools/replay/*`, `tools/measure/*`, or any plan file other than this one.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** If a step seems to need an external browser, stop and report.

---

# PART A — Pitch variation for the correct-click sound

## A1. Goal

The aim-line tick already has a setting for random pitch variation (`soundTickPitchVariation`). The user wants the same for the correct-click thud, so repeated clicks do not sound identical if they choose. The new setting defaults to **0**, so the click sounds exactly as it does now until the user changes it.

## A2. Changes

### A2.1 `src/01-config.js`
Add one line directly after the `soundClickPitchHz` line (keep the alignment style of its neighbors; do not touch any other line):
```
  soundClickPitchVariation: 0,  // 0-1. Random +/- spread of the correct-click cutoff on every click (0.1 = up to 10% higher or lower). 0 = every click identical.
```

### A2.2 `src/20-sound.js` — `playCorrectClickSound`
1. Replace the line
   ```js
   const cutoffHz = positiveNumber(CONFIG.soundClickPitchHz, 800, 100);
   ```
   with
   ```js
   const pitchVariation = clamp(Number(CONFIG.soundClickPitchVariation) || 0, 0, 0.9);
   const pitchSpread = 1 + (Math.random() * 2 - 1) * pitchVariation;
   const cutoffHz = positiveNumber(CONFIG.soundClickPitchHz, 800, 100) * pitchSpread;
   ```
   (the same formula the aim-line tick uses in `playAimLineTick`). Both low-pass filters keep using `cutoffHz`, so they stay matched. Nothing else in the function changes.
2. In the comment above the function, replace the words `Fixed pitch, no random variation.` with `Fixed pitch unless soundClickPitchVariation is set (default 0).`

**Important:** `Math.random()` must be called only inside this function, so the replay tool's seeded `Math.random` is not consumed in any new place during replays. (Replays disable sound and return before this line with `soundEnabled = false`, so the goldens cannot change; check 3 proves it.)

### A2.3 `docs/project_rules.txt` — CORRECT CLICK SOUND section
- In the bullet that says it is fixed pitch / no random variation (bullet 1), change that part to say: fixed pitch by default; `soundClickPitchVariation` (default 0) adds a random +/- spread to the low-pass cutoff on every click, like `soundTickPitchVariation` does for the aim-line tick.
- In the Values bullet add `soundClickPitchVariation` to the list of names. Change nothing else.

---

# PART B — Sensitivity setting on the pause screen (this game / CS2 / Valorant)

## B1. Goal

The pause screen (plan 055) gets **one setting: mouse sensitivity**, laid out like aiming.pro: a dropdown to choose which game's sensitivity you are typing in, and a number box. Whatever is typed is **converted to this game's own sensitivity** (`CONFIG.mouseSensitivity`, degrees per mouse movement unit) and applied at once. Games in the dropdown: **this game**, **CS2**, **Valorant**. Switching the dropdown does not change the sensitivity; it only re-shows the current sensitivity in that game's units.

Three supporting changes are needed:
1. **The mouse must be free while paused**, so the pause releases the pointer lock (cursor visible, settings clickable). A right click anywhere on the pause screen resumes and takes the lock again.
2. **A calibration factor `mouseInputScale`** (CONFIG). In Firefox on Windows the browser's pointer-lock movement is scaled by the Windows pointer-speed setting (the user's is 3 of 11, about 0.125x), while aiming.pro and CS2 use raw input. So this game turns the view `mouseSensitivity * mouseInputScale` degrees per real mouse count, and the conversions to and from other games must divide by that scale. Default `0.125` (the user's measured setup: this game at 0.10 felt equal to CS2 0.57, and 0.10 * 0.125 / 0.022 = 0.57). With the default pointer speed the user would set it to `1`.
3. **The chosen value is saved** in `localStorage` so it survives a reload (the game is opened from `file://`).

## B2. The conversion (exact)

- Degrees of view per raw mouse count at sensitivity 1: **CS2 = 0.022**, **Valorant = 0.07**.
- "This game" is the unit of `CONFIG.mouseSensitivity` itself.
- `factor(game) = 1` for this game; `factor(game) = yaw(game) / mouseInputScale` for CS2 and Valorant. It is how many this-game units one unit of that game is.
- typed value `v` in game `g` → `CONFIG.mouseSensitivity = clamp(v * factor(g), 0.0005, 2)`.
- shown value in game `g` → `CONFIG.mouseSensitivity / factor(g)`, rounded to 4 decimals with trailing zeros dropped (`String(Number(x.toFixed(4)))`).
- With the defaults (`mouseSensitivity` 0.10, scale 0.125): this game shows `0.1`, CS2 shows `0.5682`, Valorant shows `0.1786`.

## B3. Changes

### B3.1 `src/01-config.js`
Directly after the `mouseSensitivity` line (line 12) add (same alignment style):
```
  mouseInputScale: 0.125,   // how much the browser scales mouse movement (Windows pointer speed 3 of 11 = 0.125, default speed = 1). Only used to convert sensitivities from other games on the pause screen.
```
Do not change `mouseSensitivity`.

### B3.2 `index.html`
Replace the pause screen line with:
```html
  <div id="pauseScreen" class="pause-screen" aria-hidden="true">
    <div class="pause-title">paused.</div>
    <div id="pausePanel" class="pause-panel">
      <label class="pause-row" for="sensValue">sensitivity</label>
      <select id="sensGame" aria-label="sensitivity game">
        <option value="game">this game</option>
        <option value="cs2">CS2</option>
        <option value="valorant">Valorant</option>
      </select>
      <input id="sensValue" type="number" step="any" min="0" aria-label="sensitivity value" />
    </div>
  </div>
```
After the `src/26-startup.js` script line add `  <script src="src/27-pause-settings.js"></script>`.

### B3.3 `style.css`
Replace the whole `.pause-screen` and `.pause-screen.is-visible` rules (the plan-055 block) with:
```css
/* The pause screen (plan 055, settings in plan 059): dims the game, shows one word and the sensitivity setting. Hidden unless the game is paused. */
.pause-screen {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 28px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  pointer-events: none;
}

.pause-screen.is-visible {
  display: flex;
  pointer-events: auto;
  cursor: default;
}

.pause-title {
  font-size: 32px;
}

.pause-panel {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(0, 0, 0, 0.5);
  font-size: 14px;
}

.pause-panel select,
.pause-panel input {
  font: inherit;
  color: #fff;
  background: #111;
  border: 1px solid rgba(255, 255, 255, 0.3);
  padding: 6px 8px;
}

.pause-panel input {
  width: 110px;
}
```
(Keep the rule that the page cursor is hidden elsewhere: only the visible pause screen sets `cursor: default`.)

### B3.4 `src/25-input.js`
Make exactly these edits (nothing else in the file):

1. Next to `const pauseScreen = ...` add `const pausePanel = document.getElementById("pausePanel");`.
2. In `pauseGame()`: replace `if (pauseScreen) pauseScreen.classList.add("is-visible");` with
   ```js
     if (pauseScreen) {
       pauseScreen.classList.add("is-visible");
       pauseScreen.setAttribute("aria-hidden", "false");
     }
     refreshSensitivityInput();
     // Free the mouse so the settings can be used. The pointerlockchange handler ignores this while paused.
     if (document.pointerLockElement) document.exitPointerLock();
   ```
3. In `resumeGame()`: replace `if (pauseScreen) pauseScreen.classList.remove("is-visible");` with
   ```js
     if (pauseScreen) {
       pauseScreen.classList.remove("is-visible");
       pauseScreen.setAttribute("aria-hidden", "true");
     }
   ```
4. Replace the whole `mousedown` listener with:
   ```js
   document.addEventListener("mousedown", (event) => {
     // Without WebGL2 there is no game to play: the page only shows the message.
     if (renderer.kind !== "webgl") return;

     // Paused: the mouse is free and the settings panel works like a normal page (its clicks are not cancelled).
     // A right click anywhere resumes and takes the pointer lock again. Nothing else on the screen does anything.
     if (gamePaused) {
       if (event.button === 2) {
         event.preventDefault();
         resumeGame();
         scene.requestPointerLock();
       } else if (!(pausePanel && pausePanel.contains(event.target))) {
         event.preventDefault();
       }
       return;
     }

     event.preventDefault();
     ensureAudio();

     if (document.pointerLockElement !== scene) {
       scene.requestPointerLock();
       return;
     }

     // The right button pauses. It never fires at a key.
     if (event.button === 2) {
       pauseGame();
       return;
     }

     fireAtCrosshair();
   });
   ```
   (`toggleGamePause` is no longer used by anything: delete that function.)
5. In the `pointerlockchange` listener, after the "gained" branch and before `handleStraightLineInterruption("pointer-lock-loss");` add:
   ```js
     // The pause releases the lock on purpose, and the game is frozen: do not break the aim line for that.
     if (gamePaused) return;
   ```
Leave the `contextmenu`, `mousemove`, `blur`, `visibilitychange` and resize code as they are (`mousemove` already ignores everything while paused).

### B3.5 New file `src/27-pause-settings.js`
Create it with exactly this content:
```js
// The pause screen's one setting (plan 059): mouse sensitivity, typed in this game's units or in CS2 / Valorant units.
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
```
Only the pause screen reads the setting; no other file needs to know about it (`rawSensitivity()` and the mousemove handler already read `CONFIG.mouseSensitivity` at event time).

### B3.6 `docs/project_rules.txt`
- Line 15 (`...src/01 to src/26...`): make it `src/01 to src/27`. In the file topics list, after the `26 startup` line add `  - 27 pause settings: the sensitivity setting on the pause screen`. In the `25 input` topic keep the plan-055 wording.
- "Current 3D parameters" (line ~120): after `- mouseSensitivity: 0.10` add `- mouseInputScale: 0.125`.
- PAUSE section: replace the last bullet (`While paused the screen is dimmed ... only takes the lock again.`) with these bullets:
  - `- While paused the screen is dimmed and shows the word `paused.` and one setting, mouse sensitivity (below).`
  - `- Pausing releases the pointer lock so the mouse cursor is visible and the setting can be used. A right click anywhere on the pause screen resumes and takes the pointer lock again. Other clicks outside the settings panel do nothing. Losing the pointer lock while paused does not break the aim line.`
  - `- Sensitivity setting (src/27): a dropdown (this game, CS2, Valorant) and a number box, like aiming.pro. Whatever is typed is converted to this game's CONFIG.mouseSensitivity (degrees per mouse movement unit) and applied at once; changing the dropdown only re-shows the current sensitivity in that game's units. CS2 is 0.022 and Valorant is 0.07 degrees per count at sensitivity 1, divided by CONFIG.mouseInputScale (the browser's movement scale, default 0.125 for the user's Windows pointer speed; 1 for default pointer speed). Invalid or non-positive input is ignored; the stored value is clamped to 0.0005-2 (this game's units).`
  - `- The chosen sensitivity is saved in localStorage (key aim_typer.mouseSensitivity) and applied at page load, overriding the CONFIG default. If storage is blocked the setting lasts until reload. Deleting that key returns to the CONFIG value.`
Change nothing else.

---

# Version
`info.txt`: `version: 0.38.0` (once, for both parts).

# Checks (built-in browser only; keep it short)

1. `node --check` on every file in `render/`, `src/` (including the new one) and `tools/replay/`.
2. Grep: `soundClickPitchVariation` appears in `src/01-config.js`, `src/20-sound.js` and `docs/project_rules.txt`; `playCorrectClickSound` has one definition and one call; the tuned `soundClickVolume`, `soundClickPitchHz`, `soundClickDecayMs` and `mouseSensitivity` values are exactly as they were before your edit (report them; do not change them); `toggleGamePause` appears nowhere; `src/27-pause-settings.js` is the only place that writes `localStorage`; `index.html` has the `27` script tag after `26`.
3. **Goldens** (neither part is used by replays, so nothing may change): first make sure the test origin has no saved sensitivity (`localStorage.removeItem("aim_typer.mouseSensitivity")` on the 127.0.0.1 test page), then run the five golden replays as in `docs/testing.txt` and compare each with `node tools/replay/compare_golden.js` (all fields `same` except `ua`). Do not re-record.
4. **Part A behavior** (normal game page on the test server, `resize_window` 1280x843 first, loading screen done). With `javascript_tool`, wrap `audioContext.createBiquadFilter` once to record each created filter's `frequency.value`, and play 30 clicks per case:
   - `CONFIG.soundClickPitchVariation = 0`: every click's two filters have exactly `CONFIG.soundClickPitchHz`. Report min and max.
   - `CONFIG.soundClickPitchVariation = 0.2`: every filter value lies within `pitchHz * 0.8` and `pitchHz * 1.2`, the two filters of one click are equal, and the values differ between clicks. Report min, max and the number of distinct values.
   - Restore the original value (0) and remove the wrapper afterwards.
5. **Part B behavior** (same page). Fake the lock as `tools/replay/replay.js` does: `Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => scene });`. Spy on `document.exitPointerLock` and `scene.requestPointerLock` (count calls, keep them harmless). Then report each reading:
   - Right `mousedown` (`button: 2`, bubbles, cancelable): `gamePaused` true, `exitPointerLock` called once, `getComputedStyle(pauseScreen).display` is `flex`, `pointer-events` is `auto`, `aria-hidden` is `false`; screenshot: dimmed game, `paused.` and the panel (`sensitivity`, dropdown, number box) in the middle.
   - Number box shows `0.1` for "this game"; set the dropdown to `cs2` (dispatch `change`): shows `0.5682`; `valorant`: shows `0.1786`.
   - With `cs2` selected set the box to `1` and dispatch `input`: `CONFIG.mouseSensitivity` is `0.176` (1 * 0.022 / 0.125, report the exact number); `localStorage.getItem("aim_typer.mouseSensitivity")` is the same; switch the dropdown to `game`: the box shows `0.176`.
   - Invalid input: set the box to `""`, then `"0"`, then `"-3"` (dispatch `input` each time): `CONFIG.mouseSensitivity` unchanged each time. Set `cs2` and `"9999"`: `CONFIG.mouseSensitivity` is `2` (clamped); dispatch `change` on the box: it shows the clamped value in CS2 units (`11.3636`).
   - Set it back to `0.1` in "this game" units (box `0.1`, dropdown `game`).
   - Paused clicks: left `mousedown` dispatched on the number box: `defaultPrevented` false. Left `mousedown` dispatched on the scene element: `defaultPrevented` true, `typed` unchanged, `requestPointerLock` not called, `gamePaused` still true. A `pointerlockchange` event dispatched with the fake lock removed while paused: count calls of `handleStraightLineInterruption` (wrap it): 0.
   - Right `mousedown` again (this time dispatched on the number box): `gamePaused` false, overlay gone (`display` `none`), `aria-hidden` `true`, `requestPointerLock` called once, `gameNow()` kept running from where it froze.
   - After resume, with the fake lock back and `CONFIG.mouseSensitivity = 0.1` (set `CONFIG.aimLerpEnabled = false` for this reading), dispatch `mousemove` with `movementX: 100`: `cameraYaw` changed by `10` degrees (100 * 0.1); then set the sensitivity to `0.2` through the box on a pause/resume round and repeat: the change is `20` degrees. Then dispatch `pointerlockchange` unpaused with the lock removed: `handleStraightLineInterruption` is called once (existing behavior kept).
   - Reload the page after storing `0.176` through the box: `CONFIG.mouseSensitivity` is `0.176` at load. Then remove the key and reload: it is `0.1` again.
6. `read_console_messages`: no errors or warnings.
7. List what you could not verify. Known: the sound by ear; the real pointer lock release and re-lock in Firefox (the lock is faked here); the pointer-speed scale in Firefox (the user checks the feel against aiming.pro); the look of the panel in Firefox; `file://` storage behavior; Firefox at 240 Hz.

## Cleanup (required)
Remove the saved key on the test origin (`localStorage.removeItem("aim_typer.mouseSensitivity")`) and reset `CONFIG.mouseSensitivity` by reloading, remove every spy/wrapper (reload the page), `resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

## Report
Add a `## Verification` section at the end of this plan with real numbers: node checks, the greps, the five golden compare results, every reading from checks 4 and 5, the console result, skipped checks, deviations, and a line saying no external browser was started.

---

# For the user when you play

**Click pitch variation:** nothing sounds different until you raise `soundClickPitchVariation` in `src/01-config.js` (it starts at 0). Try 0.05 to 0.15: each click then lands a little higher or lower, so a run of clicks does not sound mechanical. The value is a fraction of the cutoff (0.1 = up to 10% either way, maximum 0.9).

**Pause sensitivity:** right-click to pause: the cursor appears and you can pick `this game`, `CS2` or `Valorant` and type a sensitivity. The game converts it to its own sensitivity right away; switching the dropdown just shows the same sensitivity in another game's units. Right-click anywhere on the pause screen to resume (the game grabs the mouse again). The value is remembered between sessions.

Two things to try in Firefox: (1) type your Valorant or aiming.pro sensitivity and check it feels the same as aiming.pro; if everything is consistently too fast or too slow by the same factor, tell me the factor (or change `mouseInputScale` in `src/01-config.js`: raise it if the game feels too slow, lower it if too fast). (2) Check that pausing and resuming gets the mouse back correctly: I could only simulate the pointer lock here, so a real right-click pause and resume in Firefox is the test that matters.

## Verification

Done on 2026-11-10 at version 0.38.0. Nothing committed. No external browser was started, stopped or closed; `tools/measure/run.ps1` was not run; no golden was re-recorded.

**Check 1 — node --check:** every file in `render/` (8), `src/` (27 files, including the new `src/27-pause-settings.js`) and `tools/replay/` (3) passed. 0 failures.

**Check 2 — greps:**
- `soundClickPitchVariation` appears in `src/01-config.js:83`, `src/20-sound.js:117` (and the comment at :106) and `docs/project_rules.txt:353, 356`.
- `playCorrectClickSound`: one definition (`src/20-sound.js:108`) and one call (`src/23-fire.js:74`).
- Tuned values unchanged: `soundClickVolume: 0.8`, `soundClickPitchHz: 750`, `soundClickDecayMs: 24`, `mouseSensitivity: 0.10`.
- `toggleGamePause`: no matches anywhere.
- `localStorage`: only in `src/27-pause-settings.js` (lines 33 and 42).
- `index.html`: `src/26-startup.js` at line 63, `src/27-pause-settings.js` at line 64.

**Check 3 — goldens (replay tool, built-in browser, `clicks=300&seed=4242`):** `compare_golden.js` printed `RESULT: all keys same except ua` and exit 0 for all five:
- default: exit 0
- aimLerpEnabled-false: exit 0
- perfectWordStackingEnabled-false: exit 0
- straightLineFlickRequired-false: exit 0
- wordBankingEnabled-false: exit 0

Every field (including `clickLog`, `log`, `scoreLog`, `counts`, `fakeMs`) read `same`. Only `ua` differs, as expected for the built-in browser.

**Check 4 — Part A (normal page, `playCorrectClickSound()` called 30 times per case, `createBiquadFilter` wrapped on the live audio context):**
- `soundClickPitchVariation = 0`: 30 clicks, 60 filters. Min 750, max 750, 1 distinct value, each click's two filters equal.
- `soundClickPitchVariation = 0.2`: 30 clicks, 60 filters. Min 605.2984 Hz, max 891.6376 Hz (band 600–900), 30 distinct values, each click's two filters equal, every value inside 0.8×750 to 1.2×750.
- Restored to 0 and the wrapper removed.

**Check 5 — Part B (page with a faked pointer lock, `document.exitPointerLock` and `scene.requestPointerLock` spied):**
- Right `mousedown` on the scene: `gamePaused` true; `exitPointerLock` called 1 time; overlay `display` `flex`; `pointer-events` `auto`; `aria-hidden` `false`; box shows `0.1`; `defaultPrevented` true.
- Screenshot (0.6 scale): dimmed game, `paused.` and the panel (`sensitivity`, `this game`, `0.1`) in the middle.
- Dropdown `cs2` shows `0.5682`; `valorant` shows `0.1786`.
- `cs2`, box `1`, `input`: `CONFIG.mouseSensitivity` = `0.176` (exact string `0.176`); stored `0.176`. Switching the dropdown to `game` shows `0.176`.
- Invalid input (`""`, `"0"`, `"-3"`): `CONFIG.mouseSensitivity` stayed `0.176` each time.
- `cs2`, `9999`: `CONFIG.mouseSensitivity` = `2` (clamped); `change` shows `11.3636`.
- Reset to `game`, `0.1`: `CONFIG.mouseSensitivity` = `0.1`.
- Paused clicks: left `mousedown` on the number box `defaultPrevented` false; left `mousedown` on the scene `defaultPrevented` true, `mouseSensitivity` unchanged `0.1`, `requestPointerLock` calls 0, `gamePaused` still true.
- `pointerlockchange` with the lock removed while paused: `handleStraightLineInterruption` calls 0.
- Right `mousedown` on the number box (resume): `gamePaused` false; `display` `none`; `aria-hidden` `true`; `requestPointerLock` calls 1.
- Game clock while paused: `gameNow()` read 25999.9 at pause and still 25999.9 at resume (frozen); 26000.3 right after resume (within the same call).
- Look with `aimLerpEnabled` = false, `mousemove` `movementX` 100 (the event reported `movementX` 100): at sensitivity 0.1 the view changed by 10 (0 → 10); after a pause, box `0.2` (`game`), resume: sensitivity 0.2, view changed by 20 (10 → 30).
- `pointerlockchange` with the lock removed while unpaused: `handleStraightLineInterruption` calls 1 (existing behavior kept).
- Saved value: `0.176` stored, reload, `CONFIG.mouseSensitivity` = `0.176` at load. Key removed, reload: `0.1` at load, key `null`.

**Check 6 — console:** `read_console_messages` returned "No console logs" (no errors, no warnings) on the test page after all checks.

**Check 7 — not verified:**
- The sound by ear (Part A was checked through the filter values only).
- The real pointer lock release and re-lock in Firefox (the lock was faked here).
- The pointer-speed scale `mouseInputScale` in Firefox: the user should check the feel against aiming.pro.
- The look of the panel in Firefox (only the built-in browser was used).
- `file://` storage behavior.
- Firefox at 240 Hz.

**Deviations:**
- Part A: the 30 clicks were made by calling `playCorrectClickSound()` directly, not by hitting real correct words. The code path is the same; the real hit path (`src/23-fire.js`) was not exercised.
- `docs/project_rules.txt` line 11 still says the scripts load "in number order (01 to 26)". The plan does not list that line and says to change nothing else, so it was left as is.
- Part B: the pointer lock is faked, so the real Firefox release/re-lock path is untested (see check 7).

**Cleanup:** saved key removed and the page reloaded (`CONFIG.mouseSensitivity` 0.1); test patches cleared by reload; viewport reset to desktop; the one built-in tab I opened was closed; my replay and test servers were stopped (task stop); `netstat` shows no listener on 8765, 8766 or 8767; my temp files (`empty.js`, `empty-result.json`, and the six `result-*.json` files) were deleted. Older files in the scratchpad from earlier plans were left as they were.
