# 034 — Move the whole game from CSS 3D to WebGL

**Status:** proposed, not started. Implement one step at a time, and only when the user asks for that step.
**Current project version:** `0.12.1`.
**Implementation version:** per step; see section 5.
**Builds on:** plan 032 (baked lines) and plan 033 (WebGL prototype and measurement tools).

This is the master plan for all nine steps. **Each Haiku session does one step only.** Read sections 1–5 and the one step you were given.

---

## 1. Goal and limits

Replace how the game draws, with no change to how it plays. Today the browser's CSS 3D engine draws the game. Afterward, one `<canvas>` draws it with WebGL2.

**"OpenGL" here means WebGL2.** WebGL2 is OpenGL ES 3.0 for browsers. The game stays plain HTML, CSS and JavaScript, with no build step, and still opens by double-clicking `index.html`.

### Must not change
- Scoring, multipliers, outline points, bank accounting
- Line lifecycle, flick gate, settle, landing and break rules
- Mouse handling, sensitivity, smoothing, pointer lock
- Sound
- Word logic, eating order and rate
- CONFIG names and defaults (except the ones removed in step 9)
- The look of the game, except where section 2.3 says otherwise

### Must not be added
No libraries, build tools, ES modules (they fail on `file://`), new features, or ideas from `docs/ideas.txt`.

### Rule on doubt
If this plan and the code disagree, or the plan seems wrong, stop and tell the user. Do not improvise. The hard parts of this game are small timing rules, and a "reasonable" guess can quietly change how it feels.

---

## 2. What we know

### 2.1 Measured results (plan 033, Firefox 159, 240 Hz, 1280×843)

CPU counts the page and graphics processes. 100% is one core.

| Camera moving | Game CPU | WebGL CPU | Game GPU | WebGL GPU |
| --- | --- | --- | --- | --- |
| 60 updates/s, no lines | 36% | 19% | 27% | 18% |
| 240 updates/s, no lines | 129% | 67% | 30% | 27% |
| 240 updates/s, 100 lines | 140% | 67% | 30% | 38% |

- **The saving is a best case.** The prototype skips eating, outlines, bank rows and game logic.
- **GPU use rose with lines on screen.** That also makes heat and fan noise, so step 5 tests it.
- **Step 9 decides.** If a real session doesn't save enough, the user can stay on CSS and lose only the time.

### 2.2 What the prototype got wrong

Reuse its shaders and buffer setup (`prototypes/webgl-033/script.js`), but **do not copy these**:

| Prototype | The game actually does | Fixed in |
| --- | --- | --- |
| Pop uses `1 - (1-t)^3` | CSS `ease-out`, which is `cubic-bezier(0, 0, 0.58, 1)`, with CSS reversal rules | Step 2 |
| Key letters are about 12 px (22 px font in a 32 px cell, drawn in an 18 px quad) | 18 px font, centered | Step 5 |
| Fixed 820 px layout | Different layout at 720 px wide and below, and a narrower world on small windows | Step 2 |
| Hover tests only the target key | Every key tested, nearest wins | Step 3 |
| One draw per rAF, no ordering with game logic | One master frame loop | Step 4 |
| Lines are separate quads | Connected strips, so joins don't double-blend | Step 6 |

### 2.3 Visual changes that are allowed

Only these, and step 9 asks the user to approve them:
- **Fewer bright dots on lines:** CSS segments overlap and leave small dots at their joins on the line being drawn or eaten.
- **Far grid lines:** antialiasing may draw them slightly differently.
- **Text edges:** the browser's text rendering won't be matched exactly.
- **After a resize:** keys jump to the new layout rather than animating there, and the curve no longer drifts slightly (step 2).

Anything else that looks different is a bug.

### 2.4 Traps: what CSS and the DOM do for free today

These are the things a port tends to lose. Each is handled in the step shown.

| What the browser does today | Where | Step |
| --- | --- | --- |
| Pop easing and transition reversal | `.key { transition: transform }` | 2 |
| Layout: flex rows, percent padding, `@media (max-width: 720px)` | `style.css`, read by `warpKeys()` | 2 |
| Which key is under the crosshair, including mid-pop and overlaps | `elementFromPoint` in `aimedKey()` | 3 |
| Ordering of draws within a frame | Browser renders after all rAF callbacks | 4 |
| Each new line segment fades in over 0.15 s | `.straight-line-segment { transition: opacity }` | 6 |
| Broken line goes grey at once, then fades linearly | Same transition, plus `.is-broken` | 6 |
| Depth sorting of keys, outlines, score, rows | `preserve-3d` | 5–8 |
| Score beat and row pulses | `element.animate()` with `ease-out` and `ease` | 8 |
| Text layout, kerning, letter spacing, line height | Browser | 5, 8 |
| Crosshair inversion | `mix-blend-mode: difference` | 5 |
| Screen reader names and live word | `aria-label`, `aria-live` | 5 |
| Survival after GPU resets | Browser | 5 |
| Resizing and browser zoom | Browser | 5 |

---

## 3. Target design

### 3.1 Files

Classic script tags only, in this order:

```html
<script src="render-css.js"></script>
<script src="render-webgl.js"></script>
<script src="script.js"></script>
```

- `script.js`: game logic, CONFIG, layout, hit test, pop timing, and the frame loop. **It never touches the 3D DOM or GL directly.**
- `render-css.js`: today's drawing, moved. Deleted in step 9.
- `render-webgl.js`: the new drawing.
- `tools/`: test tools, never loaded by the game.

### 3.2 Choosing a renderer

`CONFIG.renderer`: `"css"` or `"webgl"`. A `?renderer=webgl` URL query overrides it, so two tabs can sit side by side. The choice is made once at page load. There is **no live switching**, because keeping two renderers in sync is extra code that gets thrown away.

### 3.3 Camera

Same model as today: the camera sits at `(0, 0, perspective)` and only rotates. `cameraYaw` and `cameraPitch` remain the single source of truth. Use `viewProjection()` from plan 033 section 3.3, but read `CONFIG.perspective` instead of the hard-coded 600.

### 3.4 Coordinates

Same as CSS: pixels, `x` right, `y` down, `z` toward the player, origin at the world center.

---

## 4. How every step is tested

Tools live in `tools/` and are created in step 1. **Run these in every code step.**

| Check | What it proves | When |
| --- | --- | --- |
| `node --check` on each `.js` | It parses | Every step |
| **Golden replay** (4.1) | Game logic gives identical results | From step 3's end onward |
| Hit shadow test (4.2) | Math matches the browser's hit test | Step 3 |
| **Firefox measurement** (`run.ps1`) | CPU and GPU | Steps 4, 5, 6, 8, 9 |
| Poses (4.3) | Looks right against CSS | Steps 5–9 |
| Real mouse play by the user | Feel | Every step |

### 4.1 Golden replay

A bot plays a scripted session on a fake clock and logs every game event. Any logic change shows up as a difference in the log. **If a step changes the log, that step is wrong, even if the game looks fine.** Only step 3 may create or replace the golden files, and any later change to them needs the user's approval.

**Fake clock (`tools/replay/pre.js`, injected before `script.js`):** replaces `performance.now`, `requestAnimationFrame`, `cancelAnimationFrame`, `setTimeout`, `clearTimeout`, and `Math.random` (seeded generator from plan 033). `advance(ms)` runs due timers and rAF callbacks in time order, at 1000/240 ms per frame, awaiting a microtask after each callback so `queueMicrotask` work runs. Keep the real `setTimeout` for yielding to the browser.

**Bot (`tools/replay/replay.js`, injected after `script.js`):**
- Fake pointer lock: `Object.defineProperty(document, "pointerLockElement", { get: () => scene })`.
- Input: `new MouseEvent("mousemove", { movementX, movementY })`. **Set `timeStamp` on each event to the fake clock**, with `Object.defineProperty(event, "timeStamp", { value: performance.now() })`, because `rawEventTime()` reads it. Clicks call `document.dispatchEvent` with a `mousedown`.
- `CONFIG.soundEnabled = false`.
- Aim: look up the target's direction from `keyGeometryByLetter` and generate mouse deltas toward it.
- Run about 300 clicks per configuration, picking from this seeded list of behaviors:
  - clean flick, landing near the center
  - flick landing near a key edge
  - slow drag (fails the gate)
  - curved path (breaks the angle)
  - overshoot then correct
  - click before settling
  - wrong key click
  - stay on a double letter
  - leave and return on a double letter
  - fake lock loss (dispatch `pointerlockchange` with the getter returning null) and `blur`

**Log:** wrap global functions from outside, which works because top-level function declarations are global properties: `pressLetter`, `landStraightLine`, `breakStraightLine`, `commitLandedStrokeToCurrentWord`, `beginCompletedWordBankTransfer`, `flashKey`, `holdKeyOutline`, `flashAndReleaseKeyOutline`. Each entry records fake time, function, arguments, `lineState`, `bankedScore`, `pendingWordPoints`, and `chainWordCount`, with numbers at 6 decimals. Also log `formatScore(scoreDisplayOverride ?? bankedScore)` once per 100 fake ms.

**Configurations:** default; `aimLerpEnabled: false`; `wordBankingEnabled: false`; `perfectWordStackingEnabled: false`; `straightLineFlickRequired: false`.

**Output:** `tools/replay/golden-<config>.json`. Compare exactly, and print the first differing entry.

The replay drives the real game with fake time, so it can't run until hit testing no longer depends on the browser. That's why the golden files are recorded at the end of step 3, after the shadow test proves the math.

### 4.2 Hit shadow test

Step 3 only; described there.

### 4.3 Poses

`tools/poses.js`, injected after `script.js`. `pose("name")` sets the game to a named state using only game functions, then sets a named camera. Each pose must work under both renderers, so two tabs can be compared.

States: fresh word; hover on target; hit flash on a repeated letter; 12 frozen lines with outlines; a line mid-eat with the head showing; a broken line mid-fade; a drain with 3 row pairs; a score beat at its peak; a 20-line stack; sphere room.

Cameras: `(0, 0)`, `(-30, 15)`, `(45, -25)`, `(64, 32)`.

**Browser pane warning:** the Claude app's Browser pane stalls when hidden, and it reports `innerWidth` 0 until shown. A screenshot wakes it. `run.ps1` opens its own Firefox window and doesn't need the pane. If the pane won't show, say so. Don't report frame-timed results from a stalled pane.

---

## 5. Working rules for every step

- **Branch:** all work happens on `webgl-migration` (the user creates it in step 1).
- **Commits:** do not commit. The user reviews, plays, and commits each step.
- **Version:** bump `info.txt` in the same step.
  - Steps 2, 3, 4: patch (no behavior change).
  - Step 5: minor (the WebGL renderer exists, behind the switch).
  - Steps 6, 7, 8: patch.
  - Step 9: minor when WebGL becomes the default, patch when CSS is removed.
- **Rules file:** update `docs/project_rules.txt` only where a step says to.
- **Keep the default on CSS until step 9.** The game stays fully playable after every step.
- **No DOM nodes or array allocations in animation frames.** Reuse buffers.
- **Draw only when something changed.** A still screen must draw nothing.
- **Report:** add a `## Verification — step N` section at the end of this plan with real numbers, skipped checks and deviations.

**Cleanup after every step (required).** The user's PC has suffered from leftover test processes.
- Stop every server you started and close preview tabs.
- Confirm no `firefox.exe` command line contains `aim_typer_033`, and that the temp folder `%TEMP%\aim_typer_033` is gone.
- Confirm nothing listens on 8765 or 8766.
- Never stop the user's own Firefox, or any process you didn't start.

---

## 6. Step 1 — Safety baseline

**Goal:** make it possible to get back to today's game at any moment, and get the tools ready.

**No game code changes. No version bump.**

### For the user (Claude or Haiku must not run these unless told to)

```bash
git add docs/implement-plans/033-webgl-prototype-measurement.md docs/implement-plans/034-webgl-migration.md prototypes
```

```bash
git commit -m "Add WebGL prototype, measurements, and migration plan"
```

```bash
git tag css-baseline-0.12.1
```

```bash
git switch -c webgl-migration
```

### Tasks
1. **Move the measurement tools:** `prototypes/webgl-033/measure/` to `tools/measure/`. Keep `prototypes/webgl-033/index.html` and `script.js` as a reference until step 9.
2. **Extend `tools/measure/ffserver.py`:**
   - optional second script injected **before** `script.js` (for `pre.js`)
   - path handling that also finds `render-css.js` and `render-webgl.js`
3. **Extend `tools/measure/run.ps1`:**
   - `-Harness <path>`, `-Pre <path>`, `-Query "<text>"` (appended to the opened URL)
   - `-SaveJson <path>`, which saves the final result before the temp folder is deleted
   - a `-DeadlineSeconds` setting
   - make the stage table optional, because replay runs have no stages
4. **Add eating stages to `tools/measure/harness.js`,** because real play spends time there:
   - `eat-60`: 100 lines being eaten, 60 camera updates/s
   - `eat-full`: 100 lines being eaten, camera moving every frame
   - `after-eat-full`: no lines, after a large stack, camera moving every frame
5. **Create `tools/replay/pre.js` and `tools/replay/replay.js`** as in 4.1. They can't produce golden files yet, but make sure `pre.js` loads and the bot can click, using `CONFIG.aimLerpEnabled = true` and watching the log.
6. **Run `run.ps1` once on the game** and record the numbers as the baseline in this plan.

### Rules file
Add to `Project identity`: `A migration from CSS 3D to WebGL2 is in progress (plan 034). The default stays CSS until plan 034 step 9.`

### Done when
Baseline numbers are recorded, tools run, and `git status` shows only `tools/`, the moved folder and the rules line.

---

## 7. Step 2 — Calculate key geometry and pop in JavaScript

**Goal:** the game no longer asks the browser where keys are or how far they've popped. Still drawn with CSS. No visible change, except the resize notes in 2.3.

### 7.1 Layout

Add to `script.js`. This must reproduce the CSS at any viewport:

```js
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
```

**Tasks:**
1. Add it, then run it next to the existing `warpKeys()` measurement. Compare every field at viewport widths **1920, 1600, 1280, 1000, 721, 720, 500, 360**, right after a fresh load. Allowed difference: 0.05 px and 0.01 degrees. Report the largest.
2. Then change `warpKeys()` to use it, and remove `getBoundingClientRect`, `getComputedStyle`, and `restingKeyLayoutBox()`. Also remove the temporary clearing of pops and of the world transform, which are no longer needed.
3. **If `innerWidth` is 0** (hidden pane), keep the previous layout and recompute on the next `resize`.

### 7.2 Pop timing

The pop must match CSS exactly, including what happens when a pop is interrupted. Add to `script.js`:

```js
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
```

**Tasks:**
1. `updateKeyDimming()` calls `setKeyPopTarget` instead of `setKeyPopDistance`.
2. Remove `transition: transform` from `.key`, and write `--pop-x/y/z` from `keyPopDistanceAt` each frame **only while a pop is animating**, using a small rAF loop that stops itself.
3. **Active proxy keys use the same distance as their base key.** Today the proxy has its own transition starting at 0, but the base key is always at or in front of the proxy, so the proxy's motion is never visible. Check this holds on a following key becoming the target, and on repeated letters.
4. `.key` still needs `--pop-z: 0.5px` on outline keys. Don't touch those.

### 7.3 Check against the real transition

**Before removing the CSS transition,** record the browser's own values. On a key, trigger: pop out; interrupted return at 30% of the way; interrupted again. Sample `getComputedStyle(key).transform` for about 400 ms and compare to `keyPopDistanceAt`. Allowed difference: 0.5 px. Report the table.

### Rules file
- Lines beginning `Never implement pop by appending` and `Pop-out and return use ease-out`: add `Pop timing is calculated in JavaScript and follows the CSS ease-out curve and reversal rules.`
- Lines beginning `Key pop displacement must be calculated` and `When recalculating the keyboard curve`: replace the second with `Key geometry is calculated from CONFIG and the viewport, never measured from the page.`

### Done when
Layout and pop comparisons are within limits, nothing looks different in play, and `warpKeys()` reads nothing from the page.

---

## 8. Step 3 — Replace the crosshair hit test

**Goal:** the math, not the browser, decides which key the crosshair is on. **This is the highest-risk step for game feel.** Landing, breaking, departure and clicking all depend on it.

### 8.1 Add the math

```js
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
```

`keyPopDistanceAt` is calculated from the time, not cached per frame. Landing timers call the hit test between frames, and must see the true position.

### 8.2 Shadow test, before switching

Run the old and new tests together and compare. Don't change behavior yet.

**Tool:** `tools/measure/harness_hit.js`, run in Firefox with `run.ps1`, and also in Chromium if the pane works. For each case, write pops to the DOM first, so the DOM matches the math, then compare `aimedKey()?.dataset.key ?? null` with `hitKeyAtOrientation`:

1. **Grid:** yaw −64 to 64 and pitch −32 to 32, at 0.25-degree steps, with the target and following keys at rest pop. About 130,000 points. Split across yields, and give the deadline enough time.
2. **Mid-pop:** repeat near popped keys at 0.1-degree steps, at pops of 0%, 25%, 50%, 75%, and 100%.
3. **Overlap:** a popped key beside a resting key, at the extreme yaw angles, where the popped one should cover its neighbor.
4. **Viewports:** 1920, 1280 and 700 wide (load the page at each size).

For each disagreement, record the distance from the point to the nearest key edge.

**Pass:** every disagreement is within **1.5 px** of a key edge. The browser rounds the crosshair to pixels, so a small band is expected. **Any disagreement further inside a key is a bug.** Find out why before going on. Report the counts, the largest distance, and one example of each kind.

The DOM test can also return null because the word element blocks a key. If that shows up, report it. The new test deliberately ignores the word, and the user should decide if that matters.

### 8.3 Switch

1. Replace `aimedKey()` with `aimedLetter()` in `isAimedAtRequiredTarget`, `isAimedAtDepartureKey`, `updateTargetHoverState` and `fireAtCrosshair`.
2. `flashKey()` takes a letter instead of an element.
3. Remove `aimedKey()` and any shadow code from the game.
4. Keep `aimInsideKeyBase()` and the edge-finding functions as they are. They use resting faces on purpose.

### 8.4 Record the golden replay

Finish `tools/replay/` and record all five configurations. Run each one twice: **the two runs must be byte-identical,** or something still depends on real time. Find it before going on.

Report click counts, how many landed, how many broke, and final scores. Check that every behavior in the bot's list actually happened at least once.

### 8.5 User check

The user plays for a few minutes on `webgl-migration` and compares with the tagged baseline: aim at key edges, flick between neighbors, and do double letters. **Don't go past this step until the user says it feels the same.**

### Rules file
Replace the line beginning `Landing/final-stop checks use the direct current crosshair hit-test` so that it says the hit test is `aimedLetter()`, a ray against each key's current popped face, nearest wins. In the `AIM LINE EDGES` section, replace `not with the live DOM hit test` with `not with the live hit test`.

---

## 9. Step 4 — Separate game logic from drawing

**Goal:** all drawing goes through one small interface, and all per-frame work runs in one loop. **Nothing changes on screen, and the golden replay must stay identical.**

### 9.1 The frame loop

Today there are separate rAF loops: `updateAimLerp`, `updateWordBankTransfers`, `scheduleTargetHoverUpdate`, and the pop loop from step 2.

**Why this matters:** a draw requested from inside a rAF callback would run on the *next* frame, adding a frame of input lag. One loop, in a fixed order, avoids that.

```text
frame(timestamp):
  1. aim smoothing (the body of updateAimLerp, including sampleRenderedAim)
  2. word bank transfers and drains (the body of updateWordBankTransfers)
  3. pop animation
  4. hover state
  5. renderer.draw(), only if something is dirty
```

- `requestFrame()` asks for one rAF if none is pending. Each part reports whether it needs another frame. If nothing does, the loop stops, so a still screen does no work.
- `mousemove` with smoothing off still updates the camera and samples right in the event, as today, then calls `requestFrame()`.
- **Keep every generation check and early return** in the transfer loop. Keep `lastAimLerpTime` handling and the 100 ms delta cap. These are timing rules.

### 9.2 The interface

`renderer` is an object from `createCssRenderer()` or `createWebglRenderer()`. Move each DOM touch into `render-css.js`:

| Method | Replaces |
| --- | --- |
| `setCamera(yaw, pitch)` | `applyView()`'s two style writes |
| `applyConfig()` | the CSS variable block in `applyConfig()` |
| `setLayout(layout)` | `--warp-*` writes in `warpKeys()` and `copyWarpToOverlays()` |
| `setKeyState(letter, state)` | `next-letter`, `following-letter`, `dimmed`, and `hover-target` classes. `state` is `"inactive"`, `"following"`, `"target"` or `"hover"` |
| `setKeyFlash(letter, on)` | the `active` class in `flashKey()` |
| `setKeyPop(letter, distance)` | `setRawPopOffset()` |
| `setKeyOutline(letter, mode)` | `has-outline` and `is-flashing`. `mode` is `"none"`, `"normal"` or `"flash"` |
| `setWord(typed, remaining)` | `wordEl.innerHTML` |
| `setScoreText(text)`, `setScoreVisible(on)` | `scoreValueEl.textContent`, `is-hidden` |
| `playScoreBeat()`, `resetScoreBeat()` | `triggerScoreBankBeat()`, `resetScoreBankBeatVisual()` |
| `createRowPair()` returns a handle | `createBankRowsForBatch()` |
| `setRowPart(handle, part, text)` | `setBankRowText()`, `setBankRowPart()` writes |
| `pulseRowPart(handle, part)` | `pulseBankRowElement()` |
| `removeRowPair(handle)` | `removeBankRowPair()` |
| `drawLineRange(group, fromT, toT, broken, showHead)` | `renderArcGroupRange()` |
| `fadeLine(group, broken)` | the opacity loop in `hideArcGroupVisual()` |
| `clearLine(group)` | `clearArcGroupSegments()` |
| `freezeLine(group)` returns true or false | `bakeArcGroup()` |
| `unfreezeLine(group)` | `unbakeArcGroup()` |
| `rebuildEnvironment()` | `buildEnvironment()` and its helpers |
| `showDebugOriginDot(on)` | `scoreOriginVisualizerEl` |
| `draw()` | nothing for CSS; drawn by the browser |

**Stays in `script.js`:**
- Line groups as plain data (`startYaw`, `bankPoints`, `lineRef`, `committed`, `baked` and so on), including the pool, the fade timer, and `visualGeneration`. Segment elements, the head, and the canvas plane move to `render-css.js`.
- Row text caching (`baseText` and so on) and the rule that the multiplier and stack pulse when their text changes.
- `updateBankRows`, the flick debug readout (plain page text), audio, and all line logic.

**`setChainWordCount`, `flashKey`'s timer map, and outline `holds` and generations stay in game code;** only the visual calls move.

**Pointer lock stays on `scene`.** `render-css.js` keeps using `#world` and its children. `index.html` keeps the same structure in this step.

### 9.3 Afterward

Check that `script.js` has no `classList`, `style.`, `createElement`, `innerHTML`, `getComputedStyle`, or `.animate(` left, except for the flick debug readout and the pointer lock and event listeners. List any exceptions in the report.

### Verify
- Golden replay is **identical**.
- `run.ps1` numbers are within about 15% of the step 1 baseline.
- The user plays and sees no difference.

### Rules file
Add under `Project identity`: `Game logic lives in script.js. All drawing goes through the renderer interface in render-css.js or render-webgl.js.`

---

## 10. Step 5 — WebGL base scene

**Goal:** `?renderer=webgl` shows the camera, keys, letters, pop, hover, flash colors, room, word and crosshair. Lines, outlines, score and rows are missing until later steps. That's expected: **the bot and the game still work, because logic doesn't depend on drawing.** Keep the methods as safe no-ops for now.

### Tasks

1. **Add `CONFIG.renderer: "css"`** and the `?renderer=` override (3.2). When WebGL is chosen, hide `#world` and `#environmentWorld` with `display: none`, and do not build their contents.

2. **Canvas:** one `<canvas id="glCanvas">` inside `#scene`, `position: fixed; inset: 0`, with `aria-hidden="true"`. Keep `#scene` as the pointer lock target. Hide `.crosshair`.

3. **Context:**
   ```js
   canvas.getContext("webgl2", { antialias: CONFIG.webglAntialias, alpha: false, powerPreference: CONFIG.webglPowerPreference });
   ```
   Add `webglAntialias: true` and `webglPowerPreference: "default"` to CONFIG (see task 11).

4. **Sizing:** backing size `innerWidth/innerHeight × devicePixelRatio`. Recompute on resize. Browser zoom fires resize too. Use `viewProjection` with CSS pixels, as in plan 033.

5. **Keys:** one static buffer of faces from `computeKeyLayout`, rebuilt only in `setLayout`. Per-key uniforms `uKeyOffset[26]` (pop along its normal), `uKeyFace[26]`, and `uKeyText[26]`. Colors come from CONFIG, read through `validHexColor`. Priority: flash, then hover, then target, then following, then inactive.

6. **Letters: new atlas, not the prototype's.**
   - Draw each glyph at 64 px or higher into a 2D canvas, cell sized from `measureText` so nothing clips. Record each glyph's cell UVs and advance.
   - Letter quads must come out at the true font size: **an 18 px glyph on an 18 px font** (14 px at 720 wide and below).
   - Use mipmaps with `LINEAR_MIPMAP_LINEAR`, plus `EXT_texture_filter_anisotropic` when available, because keys are seen at an angle.
   - Characters: `a–z`, `0–9`, `.`, `×`, `=`, space.
   - Atlases per family and weight: the game needs 400 and 700, and `scoreFontFamily` can differ from `fontFamily`.
   - Rebuild when `document.fonts.load` settles and when `applyConfig` changes a font. Draw with fallback until then, and never block.
   - Offset letters 0.5 px along the key's normal, and center them. Compare against CSS at pose `(0, 0)`, and add a small named vertical nudge constant if needed.

7. **Room, both shapes,** matching `buildBoxEnvironment` and `buildSphereEnvironment`:
   - **Box:** same `chooseBoxGridCellSize`, interior lines only plus the 12 edges drawn once, thickness and opacity from CONFIG, offset by `environmentCenterX/Y/Z`. Quads flat on the wall. Keep the wall-corner rule: no double-drawn seams.
   - **Sphere:** longitudes and latitudes as in the code, including the same angles and major-ring rule. Each ring is a flat band with outer radius `r` and inner radius `r - thickness`, in the same plane as the CSS ring, with 256 segments.
   - `environmentEnabled: false` draws no room. `setAimTyperEnvironment()` still works.
   - Drawn first with depth test off, so it's always behind gameplay, like the separate CSS world.

8. **Word:** typed part `#707070`, remaining part white, at `z = 0`, font size `wordHeight` from the layout, letter spacing `0.08em` after each character, and centered **including the trailing spacing**, as CSS does.

9. **Crosshair:** 5 CSS px round dot (scale by `devicePixelRatio`), at the screen center, depth off, `blendFunc(ONE_MINUS_DST_COLOR, ZERO)`, which inverts against what's behind it. Note: `gl_PointSize` rounds, and the dot may need a quad to stay exactly centered at odd sizes.

10. **Robustness:**
    - `webglcontextlost`: call `preventDefault()` and stop drawing. `webglcontextrestored`: rebuild programs, buffers and textures from game state, then draw. Test with `WEBGL_lose_context`.
    - No WebGL2: fall back to the CSS renderer and log one console warning.
    - Accessibility: give the canvas `role="img"` and an `aria-label`, and keep a visually hidden `aria-live` element updated with the word.

11. **Test the GPU cost.** Measure with `run.ps1 -Query "renderer=webgl"`, with these settings as query overrides for this test only: antialias on and off; power preference `default` and `high-performance`. Report CPU, GPU, and how far grid lines and key edges look worse without antialiasing. Don't decide; leave the defaults and report to the user. **This number matters for the fans.**

### Verify
- Golden replay identical under both renderers. It reads no pixels, so this confirms WebGL doesn't touch logic.
- Poses compare at all four cameras: keys in the same place, within 1 px. Use the two-tab setup, or overlay screenshots.
- Pop motion: flick between keys side by side, with no visible curve difference.
- Hover turns white at exactly the same aim as the CSS version, across edges.
- Still screen: draw count stops when nothing changes (add a debug counter in the test, not the game).
- Lost-context test passes.
- Resize, browser zoom at 125%, and a 700 px window all look right.

### Rules file
Add a `WEBGL RENDERER` section with the settings in this step. The CSS sections stay until step 9.

---

## 11. Step 6 — Aim lines in WebGL

**Goal:** all line states drawn in WebGL.

**Shape:** connected ribbon, not separate quads. Reuse `aimWorldPointForOrientation()` for points. The sideways direction at each vertex follows `lineFacingBasis()`: perpendicular to the line and to the direction toward the camera pivot. The width in world px is `straightLineThickness`, on the `straightLineWorldDistance` shell. Steps come from `straightLineArcDegreesPerSegment` and `straightLineArcMaxSegments`. **Same straight-in-yaw-and-pitch interpolation. Never replace it with a great circle** (project rules).

**Two buffers:**
- **Frozen buffer:** all lines where `freezeLine()` returned true. Rebuild once when the set changes, during `draw()`, using a dirty flag. It costs nothing while idle, however many lines exist. Grow capacity by doubling, so normal play never reallocates.
- **Moving buffer:** the active line and any being eaten. Preallocated and rewritten only when changed. **No allocation per frame.**

**States to match:**

| State | Behavior |
| --- | --- |
| Active, growing | **Each segment fades in on its own,** linearly over `straightLineFadeDuration`, from when that segment index first became active. Store birth times per segment index, and reset them when the line is cleared. Don't restart a fade when a segment's position updates |
| Broken | Turns `straightLineBrokenColor` at once, then the whole line fades linearly from its current opacity over `straightLineFadeDuration`. The game's timer then calls `clearLine` |
| Committed | Moves to the frozen buffer in the same frame with no fade and no gap |
| Waiting to be eaten | Stays frozen, no per-frame work |
| Being eaten | `unfreezeLine`, then `drawLineRange(group, progress, 1, false, true)`. No fade-in. Only the remaining sub-range is drawn, as yaw and pitch from `startYaw`, `endYaw` and so on. Frozen source endpoints never change |
| Head | Length `consumptionHeadLength` degrees from the visible start, `consumptionHeadOpacity`, in `straightLineColor`, drawn over the line |
| Speck | Below a span of `1e-4` degrees nothing is drawn, as in `renderArcGroupRange` |

**Depth:** test on, write off, after keys. The shell is nearer than the keys at default settings. Changing `straightLineWorldDistance` must work the same as in CSS. **Never let visuals touch score.**

**`freezeLine` in WebGL always returns true** unless `arcGroupHasGeometry` fails. No plane and no fit check.

**Sound:** tick logic reads drawn-line length from game state. Make sure nothing in that path depended on the removed DOM.

### Verify
- Golden replay identical.
- Poses: 12 frozen lines at four cameras, lines landing on the same points as CSS; mid-eat with head; broken fade.
- Frame recording in Firefox or the pane: commit, and start of eating, with **no one-frame gap or double-bright frame** at either moment. Read the moving and frozen buffer counts per frame in a test to confirm a line is never in both or neither.
- `tools/measure/run.ps1 -Query "renderer=webgl"`: `100-full` and `eat-full`. Compare with the baseline. **Report them to the user.**
- 500-line stress test: frame rate and CPU stay flat, and committing one line doesn't cause a visible hitch. Report the worst frame gap.

---

## 12. Step 7 — Key effects in WebGL

**Goal:** outlines. Flash and hover colors were done in step 5; check them again here with lines present.

**Outlines:**
- One static ring per key at its **resting** position, with `z + 0.5` (CSS `--pop-z: 0.5px` moves it in world z, not along the normal). It never pops.
- The ring is the key's box with a border of `straightLineThickness` drawn **inside** it (`box-sizing: border-box`). Four flat quads, square corners, no joins showing.
- Color `straightLineColor`, opacity `straightLineOpacity`, flashing at `keyOutlineFlashOpacity`. Per-key uniform `uOutlineAlpha[26]`. **No fades.** It appears and goes instantly.
- Depth test on, write off, drawn after key faces. A popped key in front covers its own resting outline, as in CSS.
- Holds, generations, release rule and points are game logic and don't change. Only `setKeyOutline` changes.

**Hit flash:** `setKeyFlash` overrides everything, including on a repeated letter that stays the target. Re-flashing restarts the timer, which is game logic.

### Verify
- Golden replay identical.
- Poses: outlines at four cameras; same-key double outlines look like one; the flash just before release; a line connecting two outlines at their edges, with no gap.
- Hit flash on repeated letters.

---

## 13. Step 8 — Score and bank rows in WebGL

**Goal:** all text and pulses. **After this step the WebGL version is complete.**

**Text system:** one dynamic buffer of glyph quads from the atlases. Rebuild only when text changes or a pulse is running. **No per-frame canvas-to-texture uploads.** Numbers change every frame during eating and drains, which is why a character sheet is used, not re-uploaded text images.

**Score number:**
- Center: `x = scoreOffsetX`, `y = worldHeight / 2 + scoreOffsetY + scoreFontSize / 2`, `z = scoreOffsetZ`. Bold, `scoreColor`, `scoreBrightness`.
- `scoreEnabled: false` hides it and the rows.
- Rounding stays in `formatScore`.

**Score beat,** matching the keyframes in `triggerScoreBankBeat()`:
- Out leg: `scoreBankBeatInDuration` with `ease-out`. Back leg: `scoreBankBeatOutDuration` with `ease` (`cubicBezierEase(0.25, 0.1, 0.25, 1, t)`). Peak at the same moment for all three values.
- Scale: 1 to `scoreBankBeatScale`, around the number's center plus `scoreBankBeatOriginX/Y`.
- Depth: 0 to `scoreBankBeatDepth` on world z.
- Brightness: from `scoreBrightness` to `scoreBankFlashBrightness`, reached as `scoreBrightness × scoreBankFlashBrightness / scoreBrightness`, clamped at white. If `scoreBrightness` is 0, the flash is skipped.
- A new beat restarts it from rest; it never stacks.
- `scoreBankBeatOriginVisualizerEnabled` draws a 7 px green dot at the origin.

**Rows,** matching `.bank-rows` CSS:
- Anchored with their bottom at the score number's top, centered on `scoreOffsetX`, same z. **Newest pair nearest the score,** older pairs going up, with `bankRowsGap` between pairs.
- Each pair: equation row on top, stack row below. Line height `1.15 × bankRowsFontSize`.
- Bold (inherited from `.score`). Final opacity: `bankRowsOpacity`, with color at `scoreBrightness`, because the container's brightness filter applies to the rows as well.
- Equation text: `base × mult = worth`, with spaces, as five parts.
- **Pulses:** `bankRowPulseScale`, `ease-out` over `bankRowPulseInDuration`, `ease` over `bankRowPulseOutDuration`. Scale each part around its own center without moving its neighbors, as `inline-block` does. A new pulse restarts. Only the part given is touched.
- A pair's position updates at once when one is removed, with no animation.
- Depth test on, so keys in front cover rows, as in CSS. Rows sit at z = `scoreOffsetZ`.

### Verify
- Golden replay identical.
- Poses: 3 row pairs in a drain; a beat at its peak (freeze the clock with `pre.js`); pulses at their peak.
- Numbers stay in step with CSS in two tabs running the same replay: same text at the same fake times.
- Monospaced digits don't shift the row when numbers change length, beyond what CSS does.
- `tools/measure/run.ps1 -Query "renderer=webgl"`: full table. **Report to the user.**

---

## 14. Step 9 — Verify, decide, remove CSS

### 9a. Rule-by-rule check

Fill in this table in the report, with how each was checked and the result. Mark logic sections "golden replay" only if the replay actually exercises them.

| Rules section | Check |
| --- | --- |
| Visual direction | Poses; dot inverts on white key and black background |
| Core interaction | Play: pointer lock, firing, no keyboard input |
| Words and typing logic | Replay |
| 3D key motion | Pop comparison; repeated letters don't drift |
| Current 3D parameters | Change each in CONFIG, `applyConfig()`, compare with CSS |
| 3D environment enclosure, grid cell termination | Poses, both shapes; `setAimTyperEnvironment` |
| Aim lerp | Replay; toggle mid-line |
| Hit-flash rule | Repeated letter; restart timer |
| Confidence key states | Poses, each color from CONFIG |
| Straight-line banking, minimum burst, line candidate | Replay; visible-only-after-gate on screen |
| Flick debug readout | `flickDebugEnabled: true`, still sits over the canvas |
| Score counter, font | Poses; `scoreFontFamily` override; font not loaded |
| Tick sound | Play; replay logs no difference |
| Word-level banking, bank transfer, consumption head | Replay and poses |
| Score bank completion beat, bank rows | Step 8 checks |
| Baked aim lines | Replaced; see 9c |
| Clicked key outlines, aim line edges | Poses; lines meet outlines |
| Same-key links, perfect word stacking, chain multiplier | Replay; on screen |

**CONFIG sweep:** set every visual CONFIG value to a different value, one at a time, and run `applyConfig()`. List any that do nothing in WebGL. Every one that works in CSS must work in WebGL.

### 9b. Decide

Run `run.ps1` under both renderers, three times each, with the full stage table. **Also** record CPU and GPU during a real play session of about 2 minutes per renderer, by the user, using Windows counters.

Give the user:
- the CSS and WebGL table, including GPU
- the list of visual differences, against section 2.3
- any failed rows from 9a

**The user decides, not Haiku.** If WebGL isn't worth it, stop here. Keeping the CSS default costs nothing, since both renderers work.

**If yes:** set `CONFIG.renderer: "webgl"`, bump the minor version, and the user plays for a few days before 9c. Don't rush removal: this is the last easy way back.

### 9c. Remove CSS (only when the user says so, in a separate session)

1. Delete `render-css.js` and its script tag.
2. Remove from `index.html`: `#environmentWorld`, `#world`, the keyboard markup, `.crosshair`.
3. Remove from `style.css` everything not used by the canvas, `#scene`, and the flick debug readout.
4. Remove `CONFIG.renderer`, the `?renderer=` override, the fallback (replace it with a plain message saying WebGL2 is required), `aimLineBakingEnabled`, `aimLineBakePlaneDistance`, `aimLineBakeResolution`, `straightLineArcSegmentOverlap`, and `followingLetterOpacity` if nothing reads it.
5. Delete `prototypes/`. **Ask the user** whether to keep `tools/`.
6. Update the flick debug readout anchor in `ensureFlickDebugReadoutEl()` (it looks for `.crosshair`).
7. **Rewrite these rule sections for WebGL:**
   - `Project identity`: WebGL2; remove the migration note
   - `3D world and visual layer architecture`: all five lines
   - `3D environment enclosure`: lines about SVG backgrounds, separate worlds and element counts
   - `3D curvature preservation`: replace `transform-style` lines with the geometry rule
   - `GRID CELL TERMINATION`: SVG mention
   - `RENDERING PERFORMANCE`: CSS-specific lines go; keep "measure in Firefox as well as Chromium"
   - `The visible aim line`, `Aim-line segment resolution`, `Current aim-line segment defaults`
   - `Multiple visible aim lines`, `Geometry-group`, `No DOM nodes`, `Each reusable aim-line group owns`
   - `BAKED AIM LINES`: replace with the frozen buffer rule
   - `Outlines are drawn in their own layer`
8. Run everything again: golden replay, poses, and the measurement.

---

## 15. Risks

| Risk | Handling |
| --- | --- |
| **Game feel changes** | Golden replay and hit shadow test protect logic. Only the user can judge the rest, so every step ends with play |
| **Saving is smaller than the prototype suggests** | Step 9 is a real decision; CSS stays available |
| **GPU heat rises** | Step 5 tests antialiasing and power preference; step 9 reports GPU |
| **Input lag** | One frame loop (step 4). Compare side by side |
| **Text looks worse** | Large atlas, mipmaps, anisotropic filtering; user compares |
| **Thin grid lines shimmer** | Antialiasing test in step 5; thickness is in CONFIG |
| **Replay misses a case** | Report which rules it exercises. Replay plus play, never replay alone |
| **Other features land during migration** | They go through the renderer interface. New visuals must be added to both renderers until 9c |
| **Haiku improvises in a hard step** | Section 1's rule on doubt; one step per session; steps 3 and 6 reviewed by Claude before the user commits |

---

## 16. Out of scope

Frame-rate caps, stack limits, new visuals, desktop OpenGL, anything in `docs/ideas.txt`. Existing issues found along the way are reported, not fixed. Two known ones:
- `snapshotArcGroup()` doesn't copy `basePoints` or `multiplier` (plan 032 section 9).
- The rules say `wordBankConsumeRate` defaults to 30, while CONFIG has 20.

## Verification — step 1

Date: 2026-11-04. Version stays `0.12.1` (no game code changed, no bump). Nothing committed.

### Tasks done

| Task | Result |
| --- | --- |
| 1. Move measurement tools | `prototypes/webgl-033/measure/` is now `tools/measure/`. `prototypes/webgl-033/index.html` and `script.js` are kept as the reference. |
| 2. `ffserver.py` | Optional 4th argument is a script served at `/__pre.js` and injected before `script.js`. Path handling already serves any file under the game folder, so `render-css.js` and `render-webgl.js` need no change. |
| 3. `run.ps1` | `-Harness`, `-Pre`, `-Query` (appended to the URL), `-SaveJson` (copied before the temp folder is deleted), `-DeadlineSeconds` (default 130). The stage table is optional: a result with no stages prints one summary line and exits 0. |
| 4. `harness.js` | Added `eat-60`, `eat-full` and `after-eat-full` (game only). Each stage records `eating` (batches still being eaten) and `committedArcs` at its end. |
| 5. `tools/replay/` | `pre.js` is the fake clock. `replay.js` is the bot, with the ten behaviours from 4.1. Test-only query options: `?clicks=N` and `?seed=N`. |
| Rules | `docs/project_rules.txt`: migration line added under `Project identity`. |

### Checks run

- `node --check` on `tools/measure/harness.js`, `tools/replay/pre.js` and `tools/replay/replay.js`: OK.
- Python `ast.parse` on `tools/measure/ffserver.py`: OK. PowerShell parser on `tools/measure/run.ps1`: no errors.
- Bot, first test (30 clicks, seed 4242), Browser pane: 27 clicks, then 30 clicks on the next run; 22 correct presses; 0 errors; 23 108 fake ms. The first attempt aimed at nothing, because the pane was 0 px wide (`innerWidth` 0). After the pane was shown and the page reloaded, aiming worked.
- Bot, 300 clicks, seed 4242, two runs:
  - Each run: 301 clicks (the last behaviour can add two), 218 correct presses, banked 2383.794954, 0 errors, 1260 log entries.
  - The two logs match on every entry, and the two click records match on every entry (0 differences).
  - Behaviour counts (run 1): clean-flick 32, edge-flick 31, slow-drag 20, curved-path 21, overshoot 27, click-early 34, wrong-key 23, stay-double 32, leave-return-double 27, lock-loss-blur 31. All ten occurred.
- Log coverage (30-click run): `flashKey` 28, `pressLetter` 22, `holdKeyOutline` 22, `flashAndReleaseKeyOutline` 16, `landStraightLine` 11, `commitLandedStrokeToCurrentWord` 10, `breakStraightLine` 9, `beginCompletedWordBankTransfer` 4. Score samples every 100 fake ms.
- **Caveat:** two matching runs do not prove determinism. The game still hit-tests with the DOM (`aimedKey()`), and CSS transitions run on real time. Step 3 is where the logs must match by design.

### 6. Baseline: `run.ps1` on the game (one run, Firefox 159, 1280×843, temporary profile)

Command: `run.ps1 -Root <game folder> -Label game-baseline-step1 -DeadlineSeconds 220 -SaveJson <scratchpad>aseline-game.json`. All eight stages reported. Nothing was re-run.

| Stage | Lines | Batches being eaten at end | Committed arcs at end | fps | Worst frame (ms) | CPU | GPU |
| --- | --- | --- | --- | --- | --- | --- | --- |
| none-60 | 0 | 0 | 0 | 239 | 21 | 95% | 13.9% |
| 100-60 | 100 | 0 | 100 | 240 | 8 | 46% | 27.4% |
| none-full | 0 | 0 | 0 | 240 | 8 | 126% | 42.0% |
| 100-full | 100 | 0 | 100 | 238 | 13 | 135% | 40.3% |
| 200-full | 200 | 0 | 200 | 239 | 10 | 134% | 36.1% |
| eat-60 | 100 | 1 | 0 | 233 | 14 | 151% | 31.0% |
| eat-full | 100 | 1 | 0 | 230 | 17 | 163% | 39.7% |
| after-eat-full | 0 | 0 | 0 | 236 | 16 | 133% | 37.6% |

- **Eating works as the stages intend.** `eat-60` and `eat-full` each end with one batch still being eaten and no committed arcs. `after-eat-full` starts with no batches and no lines.
- **`none-60` CPU is an outlier.** It reads 95%, against 36% in the plan 033 runs. It is the first stage after a fresh profile, and its worst frame is 21 ms. The later stages look normal. One run is not enough to use this as the comparison point, so the step needs a repeat before step 4 compares against it.
- **Frame rate is capped at 240 Hz,** as in plan 033, so fps does not separate the stages. CPU and GPU are the useful columns.
- **Not exercised here:** `-Pre` and `-Query` in a real Firefox run. `-SaveJson` worked. The replay bot was run through the same server path in the Browser pane, not through `run.ps1`.

**Cleanup (checked after the run):** no `firefox.exe` with `aim_typer_033` in its command line; `%TEMP%im_typer_033` is gone; nothing listens on 8765, 8766 or 8767. The user's own Firefox was not stopped.

### Deviations and choices

1. `document.pointerLockElement` returns `lockOn ? scene : null`, not `() => scene`. Lock loss needs the getter to return null.
2. The bot's settle check uses the rendered camera, and each approach may run up to 240 frames. At 240 Hz the lerp takes roughly 200 ms to settle, so 60 frames was not enough.
3. `after-eat-full` raises `CONFIG.wordBankConsumeRate` to 5000 degrees/s for the moment the batch starts, then restores it at once. This clears 200 lines in seconds rather than minutes. It is harness-only; the game default is unchanged.
4. The eating stages are game-only. Prototype runs keep their original five stages.
5. `pre.js` does not replace `Date.now`, because `script.js` does not call it.
6. Test-only query options `?clicks=` and `?seed=` were added to the bot. They were not in the plan.
7. The Browser pane 0 px width problem appeared again. It affects only the pane, not the game.

### Cleanup (checked)

- The replay server on port 8766 is stopped. Nothing listens on 8765, 8766 or 8767.
- The Browser preview tab is closed, so the pane is closed too.
- No `firefox.exe` with `aim_typer_033` in its command line is running. `%TEMP%\aim_typer_033` does not exist.
- The user's own Firefox was not touched. No other process was stopped.


## Verification — step 2

Status: **done, except the `innerWidth` 0 check and the user's play check.** Version `0.12.2` (patch, no visible change intended). Nothing committed.

### Done

- **7.1 task 1, layout comparison (before the switch):** `computeKeyLayout` added, copied exactly from section 7.1. Compared with the DOM measurement from the old `warpKeys()` at eight viewport widths, after a fresh load. Each run compares 26 letters × 20 fields (520 comparisons).
- **7.1 task 2:** `warpKeys()` now uses `computeKeyLayout`. `restingKeyLayoutBox()` is removed. `warpKeys()` no longer calls `getBoundingClientRect` or `getComputedStyle`, and no longer clears pops or unrotates the world. It still writes the `--warp-*` values, because the CSS renderer still draws keys.
- **7.1 task 3:** `warpKeys()` returns early when `innerWidth` is 0. Not tested; see Not done.
- **Rules file:** the line for "Key geometry is calculated from CONFIG and the viewport, never measured from the page" replaces "When recalculating the keyboard curve…".

### 7.1 result: DOM `warpKeys()` vs `computeKeyLayout(innerWidth)`

Tolerance: 0.05 px and 0.01°.

| Viewport (innerWidth × innerHeight) | Worst difference | Field and letter |
| --- | --- | --- |
| 1920 × 1080 | 0.0111 px | `hit.cx`, a |
| 1600 × 900 | 0.0111 px | `hit.cx`, a |
| 1280 × 843 | 0.0111 px | `hit.cx`, a |
| 1000 × 800 | 0.0111 px | `hit.cx`, a |
| 721 × 800 | 0.0056 px | `hit.cx`, l |
| 720 × 800 | 0.0069 px | `hit.cx`, m |
| 500 × 800 | 0.0050 px | `hit.cx`, l |
| 360 × 740 | 0.0106 px | `hit.cx`, a |

- **Largest difference by field, across all eight widths:** position fields 0.0111 px (`hit.cx`); `hit.cy` 0.0019 px; `warpZ` and `hit.cz` 0.0077 px; yaw 0.0025°; pitch 0°; normals 0.00004 or less.
- **Within limits:** every field is inside 0.05 px and 0.01°.
- **1920, 1600, 1280 and 1000 are the same geometry.** The world width is capped at 820 px, so these four widths test one layout. The narrow widths test the 720 px breakpoint and the narrower world.
- **Pane sizes were exact:** `innerWidth` matched each requested width.

### 7.3 Pop against the browser's own transition (before the CSS transition was removed)

- **Run:** `tools/measure/pop_check.js` through `run.ps1 -Harness`, in Firefox 159, 1280×843, temporary profile. The fourth Firefox run is the valid one. Earlier runs in the Browser pane and the first two Firefox runs are not reported: the pane's frames arrive irregularly, and in my first sequences the interruptions were placed wrongly.
- **Method:** the CSS transition is read from `getComputedStyle` (translation projected on the key normal). The JS model is `keyPopDistanceAt`, started at the transition's own `startTime`. Each change waits for the frame where its transition starts.
- **"Interrupted at 30%"** means 30% of the duration (time), measured from the change that starts the motion to the interrupting change.
- **Allowed:** 0.5 px.

| Key | Phase | Samples | Max difference (px) | Interrupted at |
| --- | --- | --- | --- | --- |
| g | pop out | 96 | 0.0015 | |
| g | return, before interruption | 17 | 0.0021 | |
| g | return interrupted, pop out | 17 | 0.1150 | 0.308 |
| g | pop out interrupted, return | 96 | 0.0428 | 0.300 |
| q | pop out | 94 | 0.0016 | |
| q | return, before interruption | 17 | 0.0014 | |
| q | return interrupted, pop out | 17 | 0.2298 | 0.300 |
| q | pop out interrupted, return | 48 | 0.1325 | 0.300 |

- **Worst:** 0.2298 px, within the 0.5 px limit. The sideways residual was at most 0.0001 px.
- **Reversals** (the two interrupted phases) show the largest differences. Both are still inside the limit.

### 7.2 The switch to JavaScript pop

- `updateKeyDimming()` calls `setKeyPopTarget` for each letter. The active proxy no longer has its own target. It takes its base key's offset in `renderKeyPops()`.
- `renderKeyPops()` writes `--pop-x/y/z` only for keys that are moving, and once more for each key after its pop settles. It stops its own `requestAnimationFrame` loop when nothing moves. It also runs once directly from `updateKeyDimming()`, so a target change shows on the same call.
- `.key { transition: transform }` is removed. Its root variable `--key-pop-duration` and the `applyConfig()` line that set it are removed too, since nothing reads them. `clearKeyPopOffsets()` is removed; nothing calls it after the `warpKeys()` change.
- Rules: the pop rule line is added (`Pop timing is calculated in JavaScript…`).

### 7.3 After the switch (Firefox, `tools/measure/pop_after_check.js`, one valid run)

Same sequence as before, with the writer checked against the model at each sample.

| Key | Phase | Max difference (px) |
| --- | --- | --- |
| g | pop out | 0 |
| g | return interrupted at 30%, pop out | 0 |
| g | pop out interrupted at 30%, return | 0.1613 |
| q | pop out | 0 |
| q | return interrupted at 30%, pop out | 0 |
| q | pop out interrupted at 30%, return | 0.0593 |

- **Interruptions:** at 0.308, 0.300, 0.300, 0.316 and 0.300 of the duration.
- **CSS transitions left on the keys:** 0 for both keys.
- **Frame loop:** running while a pop moves, stopped after it settles.
- **Offset after settling:** 0 for both keys.
- **Active proxy minus base key offset:** 0 for both keys.
- **Likely cause of the 0.16 px:** the writer and the sampler each read `performance.now()`, so they can be one clock tick apart. On the final return the offset changes by about 0.16 px per ms. I have not confirmed the timer resolution, so this is a likely explanation, not a verified one. It is inside the 0.5 px limit.

### Layout after the switch (Firefox, `tools/measure/layout_check.js`)

- `warpKeys()` output equals `computeKeyLayout(innerWidth)` exactly at 1280×843 (worst difference 0, 520 comparisons). The before-switch comparison above is the proof of equivalence to the old DOM measurement.

### Not done

- **`innerWidth` 0 check:** not run. The Browser pane is closed, and the Firefox window has a non-zero width.
- **Play check:** the user should play the CSS build and compare the pop feel and repeated letters with the previous version.
- **Golden replay:** not applicable until step 3.

### Deviations and notes

1. The 7.3 test was rewritten four times. The valid run is the last one, and only its numbers are reported.
2. The after-switch check replaces the transition comparison, which no longer applies. It checks the writer against the model directly.
3. The active proxy now follows its base key's offset, as task 3 asks. The proxy only draws when it is the next letter, so no visible change is expected.
4. `--key-pop-duration` and `clearKeyPopOffsets()` were removed as unused.

### Cleanup (checked)

- The run.ps1 Firefox windows were closed by the script. No `firefox.exe` with `aim_typer_033` remains, and `%TEMP%im_typer_033` is gone.
- Nothing listens on 8765, 8766 or 8767. The pane is closed and its viewport reset.
- The user's own Firefox was not touched.

## Verification — step 3

Status: **done** (8.1–8.4), with the shadow test's two deep disagreements explained in "Investigation" below. Version `0.12.3`. Nothing committed.

### Step 2 fix (in `warpKeys()`) and its check

- Added `keyPopStates.forEach((state) => { state.settled = false; });` directly before `updateKeyDimming()` in `warpKeys()`, as written in the review note.
- **Check** (`tools/measure/warp_pop_check.js`, Firefox 159, 1280×843, temporary profile): the next target key `s` is popped to 28 px and settled. `CONFIG.horizontalWarp` goes from 25 to 40, then `applyConfig()` is called.
  - Before: written (7.3438, 0, 27.0198), expected from its normal: the same. Difference 0.
  - After: written (11.5351, 0, 25.5136), expected from its new normal: the same. Difference 0.
  - The normal changed by 4.19 px, so the offset did move.
- A first attempt popped `g`, which is not the next target. `updateKeyDimming()` returned it to rest during the warp change, so the check was meaningless. I corrected the check to use the next target and did not count the first attempt.
- I did not run the check without the fix, so I have not shown the old behaviour directly.

### Section 8.1: `hitKeyAtOrientation` and `aimedLetter`

- Added after `aimedKey()`, copied exactly from the plan. Not yet used by the game, so no behaviour changes.

### `run.ps1` with `-Harness`, `-Pre`, `-Query`, `-SaveJson` (Firefox)

- Command: `run.ps1 -Harness tools/replay/replay.js -Pre tools/replay/pre.js -Query "clicks=30&seed=4242" -SaveJson <file>`.
- Result: all four parameters worked without any change to `run.ps1`. The replay bot ran on the fake clock, played 30 of 30 clicks (23 correct presses), had no errors, and wrote the saved file.

### Section 8.2: shadow test — **STOPPED: two disagreements deeper than 1.5 px**

Run: `tools/measure/harness_hit.js` through `run.ps1`, Firefox 159, temporary profile. Viewports 1920 and 700 ran in iframes of that width, at 0.5° steps. The 1280 grid ran at 0.25°.

| Case | Points | Agree | Disagree | Within 1.5 px | Deeper than 1.5 px | Largest distance (px) |
| --- | --- | --- | --- | --- | --- | --- |
| grid 1280, 0.25° | 131,841 | 131,723 | 118 | 118 | 0 | 0.43 |
| grid 1920, 0.5° | 33,153 | 33,072 | 81 | 81 | 0 | 0.51 |
| grid 700, 0.5° | 33,153 | 33,000 | 153 | 153 | 0 | 0.49 |
| mid-pop g 0% | 3,721 | 3,719 | 2 | 0 | **2** | **2.44** |
| mid-pop g 25% | 3,721 | 3,703 | 18 | 18 | 0 | 0.11 |
| mid-pop g 50% | 3,721 | 3,721 | 0 | 0 | 0 | 0 |
| mid-pop g 75% | 3,721 | 3,721 | 0 | 0 | 0 | 0 |
| mid-pop g 100% | 3,721 | 3,660 | 61 | 61 | 0 | 0.07 |
| mid-pop a 0–100% (5 cases) | 18,605 | 18,539 | 66 | 66 | 0 | 0.10 |
| mid-pop q 0–100% (5 cases) | 18,605 | 18,557 | 48 | 48 | 0 | 0.10 |
| overlap p over o | 3,721 | 3,692 | 29 | 29 | 0 | 0.34 |
| overlap q over w | 3,721 | 3,698 | 23 | 23 | 0 | 0.32 |
| **Total** | **261,404** | **260,815** | **589** | **587** | **2** | **2.44** |

- **The two deep disagreements** are at the bottom edge of key `g` (resting, pop 0%), at yaw −1.4°, pitch 7.326°. The DOM test returns no key there (it hits the keyboard container). The math says `g`, and the point is 2.44 px inside `g`'s face. Both deep points are in this one case.
- **The rest of the disagreements** are all within 0.5 px of a key edge. The DOM test and the math split on the edge in both directions.
- **Word element:** the word covers the crosshair in the DOM test at 1,948 grid points at 1280, 440 at 1920 and 147 at 700. At those points the DOM returns no key. The run does not separate which of them the math resolved to a key, so I cannot say how many of the 71 "DOM none, math key" disagreements came from the word.
- **Not done:** section 8.3 (the switch) and the rules-file lines are not started. Section 8.4 (golden replay) is not started. Version is `0.12.3`, since the step-2 fix and the 8.1 code changed the game. Nothing committed.

**Why it stopped:** the plan's rule is that any disagreement deeper inside a key than 1.5 px is a bug to find before going on. The two points are 2.44 px inside `g` according to the math, so I have not switched to the new hit test.

### Cleanup (checked)

- The shadow-test Firefox windows closed on their own (run.ps1). No `firefox.exe` with `aim_typer_033` remains, and `%TEMP%\aim_typer_033` is gone.
- Nothing is listening on 8765, 8766 or 8767.

### Investigation of the two deep disagreements (no game change)

Diagnostic harnesses (all in `tools/measure/`, run through `run.ps1`, Firefox 159, 1280×843, temporary profile):

1. **`shadow_diag.js`: edges of 12 keys, measured both ways** (top, bottom, left, right, bisection on the DOM test and on the math, all pops at rest). Top and bottom edges differ by −0.09 to −0.11 px for every key (the DOM edge sits slightly inside the math edge). Left and right differ by up to 0.45 px. No systematic offset.
2. **`shadow_curve.js`: bottom edge across the width of `g` and `h`** (yaw ±3.5° in 0.5° steps). The difference is −0.10 px for `g` and −0.11 px for `h`, the same at every yaw. The geometry agrees.
3. **`shadow_hole.js`: DOM and math around (yaw −1.4, pitch 7.326)**, a 31×31 map at 0.02° steps, reached by stepping horizontally. Every point agrees: `g` for both.
4. **`shadow_repro.js`: the same 61×61 window as the shadow test, on a fresh page, first thing.** The same two points disagree again: (±1.4, 7.326), DOM no key, math `g`. So it reproduces.
5. **`shadow_repro_synced.js`: the same window with one painted frame before each DOM test.** The same two points still disagree.
6. **`shadow_path.js`: the disputed points approached from six directions, with two painted frames at the start and at the target.** Every approach gives DOM `g`, matching the math, for both points, and for two control points.

**Conclusion:** the two deep disagreements are not in the geometry. In the shadow test the camera changes on every sample, and the DOM answer for a point can come from the camera one or more frames earlier (it depends on the previous camera position, as steps 3 and 4 show). Once the camera has been still for two frames, the DOM result agrees with the math at those points. The math is correct for the rendered camera.

**Consequence to decide before 8.3:** the current game's DOM hit test (`aimedKey()`) can use a camera one or more frames old during fast movement. The new math test (`aimedLetter()`) uses the current rendered camera. So the switch can change which key registers at a key edge during fast movement, by a frame or two. That is the change the user has to judge in play, and it is not visible in the still-camera tests above.

**Not changed:** the game code has no further edits in this investigation. Section 8.3 is not started.

### Section 8.3: the switch to `aimedLetter()` (done)

- `isAimedAtRequiredTarget`, `isAimedAtDepartureKey`, `updateTargetHoverState` and `fireAtCrosshair` now call `aimedLetter()`.
- `flashKey(letter)` takes a letter, not an element. Its one caller, `fireAtCrosshair`, passes the letter.
- `aimedKey()` is removed. The game has no other DOM hit test and no shadow code.
- `aimInsideKeyBase()` and the edge-finding functions are kept, as the plan says.
- Rules: the landing/final-stop line now names `aimedLetter()` (a ray against each key's current popped face, nearest wins). In the AIM LINE EDGES section, "not with the live DOM hit test" is now "not with the live hit test".
- The replay bot now calls the game's `aimedLetter()` instead of its own DOM helper.

### Section 8.4: golden replay

Recorded after the switch, with `run.ps1 -Harness tools/replay/replay.js -Pre tools/replay/pre.js -Query "clicks=300&seed=4242…"`, Firefox 159, 1280×843, temporary profile. Each configuration ran twice. The first run is the golden file `tools/replay/golden-<config>.json`, and the second was compared with it by SHA-256.

| Configuration | Clicks | Correct presses | `landStraightLine` calls | `breakStraightLine` calls | Banked | Final score on screen | Errors | Two runs identical | File size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| default | 300 | 246 | 174 | 58 | 3678.310027 | 3678 | 0 | yes (647BD668FE7B) | 315,870 bytes |
| aimLerpEnabled false | 301 | 278 | **0** | 109 | 276 | 276 | 0 | yes (91B870B1C264) | 210,380 bytes |
| wordBankingEnabled false | 300 | 246 | 174 | 58 | 3513.705078 | 3514 | 0 | yes (9AC54F9632E3) | 205,048 bytes |
| perfectWordStackingEnabled false | 300 | 246 | 174 | 58 | 3573.056124 | 3569 | 0 | yes (47DC46241015) | 317,209 bytes |
| straightLineFlickRequired false | 300 | 246 | 185 | 47 | 4197.769026 | 4198 | 0 | yes (25F181504C90) | 317,211 bytes |

- **Every bot behaviour happened at least once in every configuration.** The default run's counts: clean-flick 32, edge-flick 31, slow-drag 21, curved-path 22, overshoot 28, click-early 33, wrong-key 22, stay-double 33, leave-return-double 26, lock-loss-blur 30.
- **Coverage gap:** with `aimLerpEnabled` false the bot never lands a line. The camera jumps to the target, so no settle is seen. The golden file for that configuration does not test landing. I did not change the bot to fix this, because the plan does not ask for it.
- **"Landed" and "broke"** are counts of the game's `landStraightLine` and `breakStraightLine` calls in the log.
- **The first golden run is the reference.** A later change in the game's logic would show as a different file, and the plan's rule is that it is then a bug.
- **Deviation from the earlier replay numbers:** the 300-click default run before the switch banked 2,383.79 with 218 correct presses. After the switch it banks 3,678.31 with 246. The change comes from the hit test: the game now reads the rendered camera, not the DOM from a frame or more earlier.

### Changes in this step

- `warpKeys()`: `keyPopStates.forEach((state) => { state.settled = false; });` added before `updateKeyDimming()` (the step-2 fix). Checked: the popped key's offset equals its new normal times 28 after a curve change.
- `script.js`: `hitKeyAtOrientation` and `aimedLetter` added (8.1), the switch (8.3), and `aimedKey()` removed.
- `docs/project_rules.txt`: two lines updated (8.3).
- `tools/measure/`: `harness_hit.js` (8.2), `warp_pop_check.js`, and the diagnostic harnesses `shadow_diag.js`, `shadow_curve.js`, `shadow_hole.js`, `shadow_repro.js`, `shadow_repro_synced.js`, `shadow_path.js`.
- `tools/replay/`: `replay.js` reads `?cfg=` JSON; the five golden files are recorded.
- `info.txt`: `0.12.3`.

### Cleanup (checked)

- Every run closed its Firefox windows (run.ps1). No `firefox.exe` with `aim_typer_033` remains. `%TEMP%\aim_typer_033` is gone.
- Nothing listens on 8765, 8766 or 8767.

## Verification — step 3b

Tools only: no game code, no version bump (`info.txt` stays `0.12.3`). Nothing committed.

### Smoothing-off flicks in the bot

- With `CONFIG.aimLerpEnabled` false, the clean-flick and edge-flick behaviours now send the move as a bell-shaped burst: 24 to 32 small `mousemove` events, one per fake frame (about 100 to 135 fake ms), each with `timeStamp` set to the fake clock. Then the bot waits 60 fake frames (about 250 ms) before the click, so the settle timers can resolve.
- Other behaviours are unchanged. With smoothing on, every behaviour is unchanged.

### Default configuration unchanged

- Two runs with `clicks=300&seed=4242`, through `run.ps1`: both match `tools/replay/golden-default.json` byte for byte (SHA-256 `647BD668FE7B…`).

### Smoothing-off golden re-recorded

- `golden-aimLerpEnabled-false.json` recorded, then a second run compared: **byte-identical** (SHA-256 `54EC8C7169E6…`, 255,374 bytes).
- Clicks: 300 of 300 requested. Correct presses: 274. Errors: 0.
- `landStraightLine`: **50**. `commitLandedStrokeToCurrentWord`: **50**. `breakStraightLine`: **162**.
- Final score: banked 1619.08984, on screen 1608.
- All 50 landings come from the clean-flick (34) and edge-flick (16) clicks, matched to the click that followed each landing.
- All ten behaviours happened at least once: clean-flick 35, edge-flick 28, slow-drag 28, curved-path 19, overshoot 32, click-early 30, wrong-key 26, stay-double 29, leave-return-double 21, lock-loss-blur 26.
- The other four golden files are unchanged. They were not re-run.

### Tools tidied

- Deleted from `tools/measure/`: `shadow_curve.js`, `shadow_diag.js`, `shadow_hole.js`, `shadow_path.js`, `shadow_repro.js`, `shadow_repro_synced.js`. The investigation section above names them; their results stay recorded there, but the scripts are no longer in the repository.
- Kept: `harness_hit.js`, `warp_pop_check.js`, `layout_check.js`, `pop_check.js`, `pop_after_check.js`, `harness.js`, `run.ps1`, `ffserver.py`.

### Cleanup (checked)

- Every run closed its Firefox windows (run.ps1). No `firefox.exe` with `aim_typer_033` remains. `%TEMP%\aim_typer_033` is gone.
- Nothing listens on 8765, 8766 or 8767.
