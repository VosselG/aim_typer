# 055 — Correct-click sound, gray wrong-key flash, right-click pause (full freeze)

**Status:** approved by the user, ready to implement.
**Current project version:** `0.34.0`.
**Implementation version:** `0.35.0` (minor: new behavior).
**Touches:** `src/01-config.js`, `src/03-helpers-layout.js`, `src/04-key-pops.js`, `src/08-game-state.js`, `src/09-typing.js`, `src/10-arc-groups.js`, `src/11-straight-line-state.js`, `src/12-flick-gate.js`, `src/13-straight-line-events.js`, `src/14-aim-sample.js`, `src/15-word-bank.js` (one comment), `src/16-bank-rows.js`, `src/17-word-bank-transfers.js`, `src/18-key-outlines.js`, `src/19-word-completion.js`, `src/20-sound.js`, `src/23-fire.js`, `src/24-frame-loop.js`, `src/25-input.js`, `render/08-webgl-renderer.js`, `index.html`, `style.css`, `docs/project_rules.txt`, `info.txt`.
**Do not touch:** anything else. In particular: `src/07-loading-screen.js` and its timers, the sound scheduler's clock in `src/20-sound.js` (`audioClockNow` and the tick code keep the real `performance.now()`), `render/` constants and shaders, the goldens (never re-record), the replay tools (`tools/replay/*`), `tools/measure/*`, `docs/ideas.txt`, old plans.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane of the Claude app (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** Starting the python `ffserver.py` is allowed. If a step seems to need an external browser, stop and report.

---

## 1. Goal

Three things, asked for by the user:

1. **A distinct click sound when a correct key is clicked.** Procedural Web Audio (no audio files), clearly different from the aim-line tick (a short low "thock" with a tiny snap on top, no random pitch).
2. **Wrong keys are silent and flash gray, not blue.** Clicking a key that is not the required letter plays no sound and flashes a slight gray (`wrongKeyColor`) for `keyFlashMs`, instead of the hit blue. Correct clicks still flash blue. Scoring and word logic for wrong clicks do not change at all.
3. **Right click pauses the game, right click again resumes it.** A pause is a **full freeze**: nothing in the game moves or advances while paused (eating, drains, pulses, key pops, flashes, aim smoothing, word timers, line timers, sound tails), and everything continues from exactly where it stopped. While paused the screen is dimmed and the word `paused.` is shown in the middle. Nothing else (no menu, no buttons) for now.

Part 3 needs one shared **game clock** that stops while paused, and **pausable timers**. Without a pause the clock equals `performance.now()` exactly and the timers behave exactly like `window.setTimeout`, so **the five golden replays must stay identical** (that is the proof that nothing else changed).

## 2. Changes

### 2.1 CONFIG — `src/01-config.js`
- After `hitKeyColor` (line 33) add: `wrongKeyColor: "#4d4d4d",     // click on a wrong key: slight gray flash instead of the hit color.`
- After `hitKeyTextColor` (line 39) add: `wrongKeyTextColor: "#ffffff",`
- After `soundVolume` (line 77) add three lines:
  - `soundClickVolume: 0.08,       // 0-1. Peak loudness of the correct-click sound.`
  - `soundClickPitchHz: 420,       // Hz. Start pitch of the correct-click body; it falls to a third of it.`
  - `soundClickDecayMs: 55,        // ms. How long the correct-click sound lasts.`
Keep the file's alignment style. Nothing else in CONFIG changes.

### 2.2 Game clock and pausable timers — `src/03-helpers-layout.js`
Append this at the end of the file (it loads before the renderer and before everything that uses it, and only declares functions and literal `let`s, so it is safe at load time). Copy it exactly:

```js
// ------------------------------------------------------------
// The game clock and pausable timers (plan 055). All game time (animations, drains, pulses, flashes, line timers)
// reads gameNow(), which stands still while the game is paused. Without a pause gameNow() is performance.now() exactly.
// The sound scheduler and the loading screen keep the real clock.
// ------------------------------------------------------------
let gamePaused = false;
let gamePauseStartedAt = 0;   // performance.now() when the current pause began
let gamePausedTotalMs = 0;    // total real time spent paused, taken off every game time

// A real-clock time (performance.now(), a rAF timestamp, an event timeStamp) as game time.
function gameTime(rawMs) {
  return (gamePaused ? gamePauseStartedAt : rawMs) - gamePausedTotalMs;
}

function gameNow() {
  return gameTime(performance.now());
}

// A setTimeout whose countdown stops while the game is paused. Returns an id for gameClearTimeout (never 0).
const gameTimers = new Map(); // id -> { fn, dueAt (game time), handle }
let gameTimerNextId = 1;

function armGameTimer(id, timer, ms) {
  timer.handle = window.setTimeout(() => {
    gameTimers.delete(id);
    timer.fn();
  }, Math.max(0, ms));
}

function gameSetTimeout(fn, ms) {
  const id = gameTimerNextId;
  gameTimerNextId += 1;
  const timer = { fn, dueAt: gameNow() + (Number(ms) || 0), handle: 0 };
  gameTimers.set(id, timer);
  if (!gamePaused) armGameTimer(id, timer, ms);
  return id;
}

function gameClearTimeout(id) {
  const timer = gameTimers.get(id);
  if (!timer) return;
  if (timer.handle) window.clearTimeout(timer.handle);
  gameTimers.delete(id);
}

function pauseGameTimers() {
  gameTimers.forEach((timer) => {
    if (timer.handle) window.clearTimeout(timer.handle);
    timer.handle = 0;
  });
}

function resumeGameTimers() {
  const now = gameNow();
  gameTimers.forEach((timer, id) => {
    armGameTimer(id, timer, Math.max(0, timer.dueAt - now));
  });
}
```
Note: `window.setTimeout` / `window.clearTimeout` are looked up at call time on purpose (the replay tool replaces them before the scripts load).

### 2.3 Use the game clock — replace time reads
Replace **every** `performance.now()` with `gameNow()` in these files, and nowhere else:
- `src/04-key-pops.js` (3 places: in `renderKeyPops`, the default parameter of `keyPopsMoving`, and `updateKeyDimming`).
- `src/08-game-state.js` (`let previousRenderedSampleTime = performance.now();`).
- `src/11-straight-line-state.js` (1 place).
- `src/12-flick-gate.js`: `rawEventTime` becomes: `return Number.isFinite(timestamp) && timestamp > 0 ? gameTime(timestamp) : gameNow();`
- `src/13-straight-line-events.js` (every place: the default parameters and the three timer callbacks).
- `src/14-aim-sample.js` (2 places).
- `src/16-bank-rows.js` (1 place, `startBankDrainPause`).
- `src/17-word-bank-transfers.js` (3 places: the two in the line-end code including `hitNow`, and `drainNow`).
- `src/19-word-completion.js` (1 place).
- `src/23-fire.js` (default parameter of `aimedLetter`).
- `render/08-webgl-renderer.js`: the draw and animation reads at the lines that are `assembleMovingBuffer(performance.now())`, `rebuildScore(performance.now())`, the `const now = performance.now();` lines at about 1357, 1662 and 1681, and the two `start: performance.now(),` lines (about 1515 and 1586). **Do not change** the seed line `let pulseTiltState = ...` (about 830) and the two loading warm-up reads (about 1820 and 1831): those stay `performance.now()`.
- Comments that say `performance.now()` for game time (`src/15-word-bank.js` line 70, `src/20-sound.js` line 111 `orchHitLastPlayedAt`) now say `gameNow()`; change only that word.

Do not change `src/20-sound.js` code that schedules audio (`audioClockNow`, `playAimLineTicks`, `runOrchHitWarmSlice`) or `src/07-loading-screen.js`.

### 2.4 Use pausable timers
Replace `window.setTimeout(` with `gameSetTimeout(` and `window.clearTimeout(` with `gameClearTimeout(` in exactly these places (the arguments stay as they are):
- `src/09-typing.js`: `nextWord` timer in `pressLetter`, and the whole of `flashKey`.
- `src/10-arc-groups.js`: `clearArcGroupFadeTimer` and the fade timer (line ~233).
- `src/11-straight-line-state.js`: the three `clear...Timer` functions.
- `src/13-straight-line-events.js`: the three `window.setTimeout` timers (settle candidate, rendered-aim idle, landed exit).
- `src/18-key-outlines.js`: all the `window.clearTimeout` calls and the `window.setTimeout(finish, flashMs)`.
After this, `grep` must find **no** `window.setTimeout` or `clearTimeout` left in `src/` except in `src/03-helpers-layout.js` (the clock code), `src/07-loading-screen.js` and `src/20-sound.js` (none there). Report the grep.

### 2.5 Wrong-key flash
**`src/09-typing.js`, `flashKey`:** at the top, after `if (!letter) return;`, add
```js
  // A click on a key that is not the required letter flashes gray instead of the hit color.
  const wrong = letter !== (currentWord()[typed.length] || null);
```
and change `renderer.setKeyFlash(letter, true);` to `renderer.setKeyFlash(letter, true, wrong);`. Keep the signature `flashKey(letter)` (the replay tool wraps it and logs its arguments, so the call in `src/23-fire.js` must stay `flashKey(aimed)` and no second function may be added). `flashKey` is called before `pressLetter`, so `typed` is still the state before the click. Update the comment above it so it says wrong clicks flash gray.

**`render/08-webgl-renderer.js`:**
- Line ~48: `const keyFlashed = new Array(26).fill(0);` (0 = none, 1 = hit, 2 = wrong).
- In `updateKeyColors`: add to the `face` table `wrong: webglHexToRgb(validHexColor(CONFIG.wrongKeyColor, "#4d4d4d"))` and to the `text` table `wrong: webglHexToRgb(validHexColor(CONFIG.wrongKeyTextColor, "#ffffff"))`. In `pick`, replace `if (keyFlashed[i]) return table.hit;` with `if (keyFlashed[i] === 2) return table.wrong;` followed by `if (keyFlashed[i] === 1) return table.hit;`. Update the "Priority" comment: flash (hit or wrong), then hover, ...
- `setKeyFlash(letter, on, wrong)`: `const next = on ? (wrong ? 2 : 1) : 0; if (index < 0 || keyFlashed[index] === next) return; keyFlashed[index] = next;` then the same `updateKeyColors(); markDirty();`.
Nothing else in the renderer changes for this part.

### 2.6 Correct-click sound — `src/20-sound.js` and `src/23-fire.js`
Add this function to `src/20-sound.js`, right after `playAimLineTick` (before the "One orchestra hit" comment block):

```js
// The correct-click sound (plan 055): a short low "thock" (a sine that falls to a third of its pitch) with a tiny
// high-passed noise snap on top. No random pitch, so it stays recognizable and clearly unlike the aim-line tick.
function playCorrectClickSound() {
  if (!CONFIG.soundEnabled) return;
  const context = ensureAudio();
  if (!context || !audioMasterGain || !audioTickNoise) return;
  const peak = clamp(Number(CONFIG.soundClickVolume) || 0, 0, 1);
  if (peak <= 0) return;
  const decaySeconds = positiveNumber(CONFIG.soundClickDecayMs, 55, 5) / 1000;
  const bodyHz = positiveNumber(CONFIG.soundClickPitchHz, 420, 40);
  const start = context.currentTime;

  const body = context.createOscillator();
  body.type = "sine";
  body.frequency.setValueAtTime(bodyHz, start);
  body.frequency.exponentialRampToValueAtTime(bodyHz / 3, start + decaySeconds);
  const bodyEnvelope = context.createGain();
  bodyEnvelope.gain.setValueAtTime(peak, start);
  bodyEnvelope.gain.exponentialRampToValueAtTime(0.0001, start + decaySeconds);
  body.connect(bodyEnvelope);
  bodyEnvelope.connect(audioMasterGain);
  body.onended = () => {
    body.disconnect();
    bodyEnvelope.disconnect();
  };
  body.start(start);
  body.stop(start + decaySeconds + 0.01);

  const snap = context.createBufferSource();
  snap.buffer = audioTickNoise;
  const snapFilter = context.createBiquadFilter();
  snapFilter.type = "highpass";
  snapFilter.frequency.value = 3000;
  const snapEnvelope = context.createGain();
  snapEnvelope.gain.setValueAtTime(peak * 0.5, start);
  snapEnvelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.012);
  snap.connect(snapFilter);
  snapFilter.connect(snapEnvelope);
  snapEnvelope.connect(audioMasterGain);
  snap.onended = () => {
    snap.disconnect();
    snapFilter.disconnect();
    snapEnvelope.disconnect();
  };
  snap.start(start);
  snap.stop(start + 0.02);
}
```
In `ensureAudio` (same file) change `if (audioContext.state === "suspended") {` to `if (audioContext.state === "suspended" && !gamePaused) {` (a paused game keeps its audio suspended).

In `src/23-fire.js`, `fireAtCrosshair`: directly after `if (!isCorrectTarget) return;` add `playCorrectClickSound();` (so it plays only for a correct key, once per accepted click, and nothing plays for a wrong key). Nothing else changes in that file besides 2.3.

### 2.7 Frame loop — `src/24-frame-loop.js`
In `runFrame`: right after `frameRequestId = 0;` add
```js
  // Paused: the game does not advance. Draw only (a resize still needs a draw) and do not ask for another frame.
  if (gamePaused) {
    renderer.draw();
    return;
  }
```
and after `frameRunning = true;` add `const gameTimestamp = gameTime(timestamp);`, then pass `gameTimestamp` instead of `timestamp` to `updateAimLerp(...)` and `updateWordBankTransfers(...)`. Update the header comment with one sentence about the pause. Nothing else changes.

### 2.8 Pause control and input — `src/25-input.js`
Add near the top of the file (before the mousemove listener):

```js
// Pause (plan 055): a full freeze. Right click toggles it. See PAUSE in the rules.
const pauseScreen = document.getElementById("pauseScreen");

function pauseGame() {
  if (gamePaused) return;
  gamePauseStartedAt = performance.now();
  gamePaused = true;
  pauseGameTimers();
  if (audioContext && audioContext.state === "running") {
    const suspended = audioContext.suspend();
    if (suspended && typeof suspended.catch === "function") suspended.catch(() => {});
  }
  if (pauseScreen) pauseScreen.classList.add("is-visible");
}

function resumeGame() {
  if (!gamePaused) return;
  gamePausedTotalMs += performance.now() - gamePauseStartedAt;
  gamePaused = false;
  if (pauseScreen) pauseScreen.classList.remove("is-visible");
  audioClockOffset = -Infinity; // the audio clock stood still, so the locked offset must be measured again
  if (audioContext && audioContext.state === "suspended") {
    const resumed = audioContext.resume();
    if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
  }
  resumeGameTimers();
  requestFrame();
}

function toggleGamePause() {
  if (gamePaused) resumeGame();
  else pauseGame();
}
```
Then:
- In the `mousemove` listener, add `if (gamePaused) return;` as the first line after the pointer-lock check (no aim movement while paused).
- Replace the `mousedown` listener with:
```js
document.addEventListener("mousedown", (event) => {
  // Without WebGL2 there is no game to play: the page only shows the message.
  if (renderer.kind !== "webgl") return;
  event.preventDefault();
  ensureAudio();

  if (document.pointerLockElement !== scene) {
    scene.requestPointerLock();
    return;
  }

  // The right button pauses and resumes. It never fires at a key.
  if (event.button === 2) {
    toggleGamePause();
    return;
  }

  if (gamePaused) return;
  fireAtCrosshair();
});

// The right click must not open the browser's menu.
document.addEventListener("contextmenu", (event) => {
  if (renderer.kind === "webgl") event.preventDefault();
});
```
(A right click while the pointer is not locked only asks for the lock, like any other click.) Nothing else in the file changes.

### 2.9 Pause screen — `index.html` and `style.css`
- `index.html`: after the `loadingScreen` line (line 14) add `<div id="pauseScreen" class="pause-screen" aria-hidden="true">paused.</div>`.
- `style.css`: after the loading screen rules add:
```css
/* The pause screen (plan 055): dims the game and shows one word in the middle. Hidden unless the game is paused. */
.pause-screen {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: none;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: 32px;
  pointer-events: none;
}

.pause-screen.is-visible {
  display: flex;
}
```
Also fix the stale comment `(render-webgl.js)` on the `.scene` rule only if you are already editing that area (do not hunt for it).

### 2.10 Rules — `docs/project_rules.txt`
- Core interaction (line 85): `Clicking while pointer lock is active fires at the key under the center crosshair.` becomes `Left clicking (any button except the right one) while pointer lock is active fires at the key under the center crosshair. The right button never fires: it pauses and resumes (see PAUSE).`
- Hit-flash rule (after line 221): add `- A click on a key that is not the required letter flashes `wrongKeyColor` / `wrongKeyTextColor` (default #4d4d4d / #ffffff, a slight gray) for `keyFlashMs` instead of the hit color. It makes no sound and changes no game state.`
- CONFIDENCE KEY STATES (line 229): `- Hit flash has highest visual priority and uses `hitKeyColor` / `hitKeyTextColor`.` becomes `- Flash has highest visual priority: a correct click uses `hitKeyColor` / `hitKeyTextColor`, a wrong click uses `wrongKeyColor` / `wrongKeyTextColor`.`
- New section after ORCHESTRA HIT ON WORTH PULSE (before WORD-LEVEL BANKING):
```
CORRECT CLICK SOUND
-------------------
- Every accepted correct click plays one short low "thock" (a falling sine with a tiny high-passed noise snap), made with Web Audio. No audio files. It is deliberately unlike the aim-line tick: fixed pitch, no random variation.
- A click on a wrong key plays no sound.
- Values: `soundClickVolume`, `soundClickPitchHz`, `soundClickDecayMs`. The master `soundEnabled` also controls it. It reads game state only and never affects scoring or timing.
```
- New section after BANK ROWS (before LOADING SCREEN):
```
PAUSE
-----
- A right click (while the pointer is locked) pauses the game; a right click again resumes it. The right button never fires at a key and the browser's context menu does not open.
- A pause is a full freeze: no mouse look, no clicks, and no game time passes. Eating, drains, pulses, key pops and flashes, aim smoothing, word timers and aim-line timers all stand still and continue exactly where they stopped. Sound is suspended and resumes with the game.
- This works through the game clock: all game time reads `gameNow()` (the real clock minus the time spent paused) and all game timers are `gameSetTimeout` / `gameClearTimeout` (src/03). Without a pause `gameNow()` equals `performance.now()`. The sound scheduler and the loading screen keep the real clock. New game code must use `gameNow()` and `gameSetTimeout`, never `performance.now()` or `window.setTimeout`, for anything that must stop while paused.
- While paused the screen is dimmed and the word `paused.` is shown in the middle (plain text, nothing else yet). Losing the pointer lock while paused keeps the game paused; the next click only takes the lock again.
```
- FILE LAYOUT topics: `03 helpers layout: small helpers, computeKeyLayout` becomes `03 helpers layout: small helpers, computeKeyLayout, the game clock and pausable timers`; `25 input: counter-flick, mouse, click, blur, resize listeners` becomes `25 input: counter-flick, mouse, click, pause, blur, resize listeners`.
Change nothing else in the rules.

### 2.11 Version
`info.txt`: `version: 0.35.0`.

## 3. Checks (built-in browser only; keep it short)

1. `node --check` on every file in `render/`, `src/` and `tools/`.
2. **Grep audit (report the output):** in `src/` and `render/` list every remaining `performance.now`, `window.setTimeout`, `setTimeout(` and `clearTimeout`. Allowed leftovers only: `src/03` (the clock itself), `src/07-loading-screen.js`, `src/20-sound.js` (audio scheduler and warm-up only), `render/08-webgl-renderer.js` lines for the tilt seed and the loading warm-up. Anything else: fix it or report it.
3. **Goldens:** run the five golden replays in the built-in browser as in `docs/testing.txt` and compare each with `node tools/replay/compare_golden.js`. Every field must be `same` except `ua`. This proves the clock and timer changes do nothing without a pause, and that the replay's `flashKey` log is unchanged. Do not re-record.
4. **Behavior, in the built-in browser** (start `ffserver.py` with an empty harness file in your temp dir and no `pre.js`, `resize_window` 1280x843, open the normal game page, wait for the loading screen to finish). In the page, with `javascript_tool`, fake the lock the way `tools/replay/replay.js` does: `Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => scene });`. Use `CONFIG.keyFlashMs = 600` so a flash can be seen. Then:
   - **Wrong key:** count calls: `let clicks = 0; const realClick = playCorrectClickSound; playCorrectClickSound = () => { clicks += 1; realClick(); };`. Pick `const need = currentWord()[typed.length]; const wrong = KEY_LETTERS.find((l) => l !== need && l !== currentWord()[typed.length + 1]);` then `aimedLetter = () => wrong; fireAtCrosshair();`. Take a screenshot at once: that key is a slight gray (not blue). `clicks` is 0 and `typed` is unchanged.
   - **Correct key:** `aimedLetter = () => need; fireAtCrosshair();` then a screenshot: that key flashes blue; `clicks` is 1; `typed` grew by one letter.
   - **Pause:** set `CONFIG.keyFlashMs = 1500`, fire a correct click (flash starts), then dispatch `document.dispatchEvent(new MouseEvent("mousedown", { button: 2, bubbles: true, cancelable: true }))`. Confirm `gamePaused === true`, the screenshot shows the dimmed game with `paused.` in the middle, and `gameNow()` read twice 1 s apart is identical. After the 1 s wait the key is **still flashing** (its timer froze). Dispatch a mousemove with `movementX: 500` and a left mousedown (`button: 0`): `cameraYaw` is unchanged, `typed` and `clicks` are unchanged. Dispatch `new MouseEvent("contextmenu", { cancelable: true, bubbles: true })`: `defaultPrevented` is true.
   - **Resume:** dispatch the right mousedown again. `gamePaused === false`, the overlay is gone, the flash ends within about the time it had left (not 1 s early, not 1.5 s late), `gamePausedTotalMs` is about the paused time (within 100 ms), and `gameNow()` kept running from where it froze (it did not jump by the paused time). A left click after the resume fires again (`clicks` counts).
   - Report each reading. If any reading disagrees, stop and report; do not tune.
5. **Console clean:** `read_console_messages`: no errors or warnings.
6. List what you could not verify. Known: the sound itself cannot be heard here (only that it is triggered once for a correct click and never for a wrong one); real pointer lock, Firefox at 240 Hz and `file://` are not covered; a pause in the middle of a long eating/drain is covered only through the shared clock, not by eye (the user will check it by feel).

### Cleanup (required)
Delete `window.__` fakes by reloading or closing the tab, `resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, and delete your temp files. Do not touch any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: node check, the grep audit output, the five `compare_golden.js` outputs, every reading from check 4, skipped checks, deviations, and a line saying no external browser was started.

---

## 4. For the user when you play

Open `index.html` as always. A correct click now makes a short low click; a wrong key stays silent and lights up a dim gray instead of blue. Right-click to pause: the game dims and says `paused.`, everything stops (even a stack being eaten or the score draining), right-click again to carry on exactly where you were. If the sound is too loud or too thin, `soundClickVolume`, `soundClickPitchHz` and `soundClickDecayMs` in `src/01-config.js` are the knobs; the gray is `wrongKeyColor`.

---

## Verification

Built-in browser only. No external browser was started, stopped or closed, and `tools/measure/run.ps1` was not run. Nothing was committed.

**Version:** `info.txt` is `0.35.0`.

**Syntax:** `node --check` on every file in `render/`, `src/` and `tools/*/`: 62 files, 0 failures.

**Grep audit** (`grep -rn -E "performance\.now|window\.setTimeout|window\.clearTimeout|setTimeout\(|clearTimeout\(" src render`). Every remaining hit is one the plan allows:
- `src/03-helpers-layout.js` 131, 135, 138, 144, 152, 170, 176: the clock and timer code itself.
- `src/07-loading-screen.js` 21, 29, 46: loading screen, real clock and timers, untouched.
- `src/20-sound.js` 64, 211, 242, 478: audio scheduler and warm-up reads, kept on the real clock.
- `src/25-input.js` 28, 40: pause start and pause total, the real clock by design.
- `render/08-webgl-renderer.js` 833 (pulse tilt seed), 1824 and 1835 (loading warm-up): kept as the plan says.

No game-time read or game timer was missed.

**Goldens** (`node tools/replay/compare_golden.js`, goldens not re-recorded). Each run printed `same` for every key, `skip ua`, `RESULT: all keys same except ua`, exit 0:
- default
- aimLerpEnabled-false
- perfectStacking-false
- straightFlickRequired-false
- wordBankingEnabled-false

**Behavior** (built-in browser, 1280x843, `ffserver.py` with an empty harness and no `pre.js`, pointer lock faked as in `replay.js`):

*Deviation:* `CONFIG.keyFlashMs` was not held at 600 for every read. It was 600 for the wrong-key read, 3000 for one correct read, 60000 for the blue capture, and 1500 for the pause. The flash had already ended before some screenshots at shorter values, so a longer value was used to capture it.

| Check | Reading |
|---|---|
| Wrong key `q` (required `c`) | `clicks` 0; `typed` unchanged (`""`); screenshot shows `q` gray, not blue |
| Correct key `c` (600 ms) | `clicks` 1; `typed` `""` → `"c"`; flash timer active, but the flash had ended before the screenshot, so no blue was captured for this read |
| Correct key `i` (3000 ms) | `clicks` 1; `typed` `"c"` → `"ci"`; flash ended before the read, so no blue captured |
| Correct key `r` (60000 ms) | `clicks` 1; `typed` `"ci"` → `"cir"`; screenshot shows `r` solid blue |
| Pause (1500 ms), correct `c` click | `clicks` 1; `typed` `"cir"` → `"circ"`; flash active |
| Right mousedown → pause | `gamePaused` true; overlay `pause-screen is-visible`, display flex; `gameNow()` 64265 at pause and 64265 one second later (identical); flash still active after 1 s; screenshot shows dimmed screen, `paused.` centered, blue `c` frozen |
| Mousemove `movementX` 500 while paused | `cameraYaw` 0 → 0; `targetCameraYaw` 0 → 0. *Limit:* yaw started at 0, so no unpaused control was measured |
| Left mousedown (`button` 0) while paused | `clicks` and `typed` unchanged (`clicks` 1) |
| `contextmenu` while paused | `defaultPrevented` true |
| Right mousedown → resume | `gamePaused` false; overlay class back to `pause-screen`; `gameNow()` 64265 → 64266 (no jump); `gamePausedTotalMs` 16031.1 ms (about 16 s between tool calls; this matches the page's own raw clock difference, so it is consistent but not an independent measure) |
| Flash after resume | still active immediately after resume; ended after 1506 ms measured by polling (poll overhead included, so about 1500 ms expected) |
| Left click after resume | target `l`; `clicks` 1; `typed` `"circ"` → `"circl"` |

**Console:** one `Failed to load resource: 404` error. Not attributed. The likely source is the deliberate `http://127.0.0.1:8766/nothing.txt` navigation used to open a blank page for setup, but this is not confirmed. A `favicon` filter in the network list returned nothing, so the favicon is not the source. Unverified.

**Not verified / limits:**
- The sound was not heard. Only that the trigger runs once per correct click and never for a wrong one.
- Real pointer lock, Firefox at 240 Hz, and `file://` were not covered.
- A pause in the middle of a long eat or drain is covered only through the shared clock, not by eye. The user will check that by feel.
- Blue flash for `i` was not captured.
- Mouse-look while paused has no unpaused control (yaw started at 0).
- The 404 above is unattributed.
- Polled timings include tool overhead.

**Stale frame:** one screenshot showed a stale frame, because the renderer draws only on a frame. A later screenshot showed the correct state.

**Cleanup:**
- Tab `tab-8` resized back to preset `desktop`, then closed. It was the only tab I opened.
- The behavior `ffserver.py` was stopped.
- Ports 8765, 8766 and 8767: `netstat` shows nothing listening.
- This session's scratch files in the scratchpad (`empty-harness.js` and `run-*.json` for this plan) were deleted. Older files in that folder from earlier plans were left alone.
