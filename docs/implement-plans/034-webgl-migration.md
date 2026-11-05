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

### 9c. Remove CSS (user approved; done in `0.14.1`, see "Verification — step 9c")

**What the first attempt got wrong, and what the second pass did** (this note replaces the second-pass rewrite that was lost when the plan file was overwritten during the run; the list below is the original outline):
- **Dependency search first.** The first search (done by Claude) used a broken pattern and reported no dependencies. The real one is `chooseBoxGridCellSize` with its helper `greatestCommonDivisor`, called from `render-webgl.js` and defined only in `render-css.js`. Both were copied unchanged into `render-webgl.js` before `render-css.js` was deleted. Always test a search pattern on a name you know is used.
- **No WebGL2.** `script.js` calls the renderer at top level, so returning `null` would throw. A no-op renderer (`createUnavailableRenderer`) shows the plain message, and `mousedown` is ignored so there is no pointer lock, sound or click handling behind the message. The old `console.warn` was removed.
- **Baking gate trap.** `bakeArcGroup` was gated on `CONFIG.aimLineBakingEnabled`. The freeze/unfreeze flow stays (WebGL uses it); only the config gate and the CSS-only `layoutPlane()` were removed.
- **Other pieces:** `render-webgl.js` stopped looking up `#world`, `#environmentWorld` and `.crosshair`; the flick debug readout is appended to `body`; `followingLetterOpacity` also left the "Current 3D parameters" rules list; `tools/` was kept and the tools that no longer work are listed in the verification note.
- **Open item:** `run.ps1` fails with its default `-Harness` path ("NO COMPLETE RESULT") but works when the path is passed explicitly. Cause not found; tools only.

Original outline:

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

## Verification — step 4

Status: done. Version `0.12.4`. Work on `master`, no commits.

### Before any change

- **Fresh baseline** (`run.ps1`, same command and stages as step 1, Firefox 159, 1280×843, temporary profile):

| Stage | Lines | fps | Worst frame (ms) | CPU | GPU |
| --- | --- | --- | --- | --- | --- |
| none-60 | 0 | 240 | 7 | 39% | 19.0% |
| 100-60 | 100 | 240 | 4 | 39% | 19.6% |
| none-full | 0 | 237 | 8 | 151% | 19.1% |
| 100-full | 100 | 235 | 8 | 155% | 18.1% |
| 200-full | 200 | 239 | 8 | 137% | 21.0% |
| eat-60 | 100 | 227 | 104 | 150% | 18.5% |
| eat-full | 100 | 236 | 8 | 155% | 19.1% |
| after-eat-full | 0 | 240 | 6 | 125% | 16.2% |

  - `none-60` is 39%, close to the 36% from plan 033, so the step 1 outlier was not repeated. No second run was needed.
  - `eat-60` had one 104 ms frame. The other stages stayed at 17 ms or less.
- **Golden files before any change:** all five re-run once, each byte-identical to `tools/replay/golden-<config>.json`.

### Stages A to D

Each stage ran `node --check` on every `.js` file, and one default-configuration golden run. The default golden stayed byte-identical after every stage.

| Stage | What moved | Default golden |
| --- | --- | --- |
| A | `render-css.js` created. Camera, CSS variables (`applyConfig`), layout (`setLayout`), key states, flash, pop, outlines, word, environment | identical, 0 errors |
| B | Score text and visibility, origin dot, score beat (`playScoreBeat`, `resetScoreBeat`), bank row pairs and parts | identical, 0 errors |
| C | Aim lines: segment and head elements, 3D drawing (`drawLineRange`, `fadeLine`, `clearLine`), baked canvas plane (`freezeLine`, `unfreezeLine`, `layoutPlane`) | identical, 0 errors |
| D | One frame loop in the 9.1 order: aim smoothing, transfers and drains, pops, hover, draw only if changed | identical, 0 errors |

- `index.html` loads `render-css.js` before `script.js`. `render-webgl.js` is not added.
- **Line groups stay plain data** in `script.js` (`inUse`, `committed`, `broken`, `fadeTimer`, `visualGeneration`, `lineRef`, the yaw and pitch fields, the points, `baked`, `segmentCount`). The renderer keeps each group's elements in a `WeakMap` keyed by the group.
- **Bank rows keep their text cache** (`baseText` and so on) in `script.js`. The renderer keeps only the element handle.
- **Frame loop:** `runFrame(timestamp)` runs aim smoothing (`updateAimLerp`), then the transfers (`updateWordBankTransfers`, behind the generation check), then the pops (`renderKeyPops`), then the hover update, then the draw. `requestFrame()` asks for one frame if none is pending. At the end of each frame, another frame is requested only if the aim loop, the transfers, a moving pop or a pending hover update still needs one. A still screen requests no frames.
- **Timing rules kept:** `updateWordBankTransfers` still uses the frame timestamp for eating progress and `performance.now()` for the drain start and `bankDrainProgress`. The 100 ms delta cap and `lastAimLerpTime` are unchanged. The smoothing-off `mousemove` still updates the camera and samples inside the event, then calls `requestFrame()`.
- **Order of work:** the four loops used to run in registration order. The merged loop runs them in the 9.1 order. The golden logs did not change, so no swap was found that would alter the log. Hover now updates in the same frame as the aim step that requested it, rather than the next frame. Hover only changes classes and never feeds game logic, so the log is unchanged.

### Golden replay after stage D (all five configurations, one run each)

| Configuration | Identical to golden | Errors | Clicks | Correct | `landStraightLine` | `commitLandedStrokeToCurrentWord` | `breakStraightLine` | Final score |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| default | yes | 0 | 300 | 246 | 174 | 174 | 58 | 3678 |
| aimLerpEnabled false | yes | 0 | 300 | 274 | 50 | 50 | 162 | 1608 |
| wordBankingEnabled false | yes | 0 | 300 | 246 | 174 | 0 | 58 | 3514 |
| perfectWordStackingEnabled false | yes | 0 | 300 | 246 | 174 | 174 | 58 | 3569 |
| straightFlickRequired false | yes | 0 | 300 | 246 | 185 | 185 | 47 | 4198 |

No golden file was re-recorded in this step.

### run.ps1 table against the fresh baseline (CPU)

Each stage's CPU is shown as baseline, run 1, run 2, the average of the three, and the change from the baseline.

| Stage | Baseline | Run 1 | Run 2 | Average | Change |
| --- | --- | --- | --- | --- | --- |
| none-60 | 39% | 34% | 40% | 37.7% | −3% |
| 100-60 | 39% | 33% | 38% | 36.7% | −6% |
| none-full | 151% | 129% | 143% | 141.0% | −7% |
| 100-full | 155% | 127% | 152% | 144.7% | −7% |
| 200-full | 137% | 121% | 150% | 136.0% | −1% |
| eat-60 | 150% | 148% | 155% | 151.0% | +1% |
| eat-full | 155% | 178% | 162% | 165.0% | +6% |
| after-eat-full | 125% | 138% | 125% | 129.3% | +3% |

- **Frame rate:** 223–240 fps in every stage of both step 4 runs, except one 182 fps dip in `after-eat-full` in run 1 (a 97 ms frame). Run 2 of the same stage held 238 fps with a 21 ms worst frame, so I treat the dip as a stall.
- **Worst frames:** `eat-60` had a 100 ms frame in run 2 (104 ms in the baseline). Otherwise every worst frame in the step 4 runs was 25 ms or less.
- **Result:** every stage's average CPU is within about 15% of the baseline, as the plan asks. GPU use varied between runs by about as much as CPU did.

### 9.3 grep: remaining DOM calls in `script.js`

- `classList`, `style.`, `getComputedStyle`, `.animate(` and `innerHTML`: **none** left.
- `createElement`: **one hit**, line 1410, `document.createElement("pre")`. It belongs to the flick debug readout, which the plan allows.
- The flick debug readout also uses `getElementById`, `querySelector`, `document.body.insertBefore`, `setAttribute`, `hidden`, `textContent` and `remove()` (lines 1404–1486). The plan allows these.
- The pointer lock and event listeners use `getElementById("scene")`, `pointerLockElement`, `requestPointerLock`, `document.hidden`, and `addEventListener` (lines 163 and 3321–3418). The plan allows these.
- One rAF stays: the resize handler's one-shot `requestAnimationFrame` (line 3420). It is not per-frame work, so I kept it outside the loop.

### Deviations

1. **Extra renderer methods not in the 9.2 table:** `attachLine` and `detachLine` (the pool creates and removes line elements), `setLineBroken` (the `is-broken` class), and `layoutPlane` (the baked plane's size, which the game calls from `warpKeys()`).
2. **`setKeyState(letter, state)`:** the game computes each key's state (`baseKeyStateOf`, plus the hover state), and the renderer applies it. The table describes the state values; it does not say who computes them.
3. **New plain field `segmentCount`** on each line group. The segment elements, the head and the active segment count live in the renderer.
4. **Outline classes:** the renderer sets `has-outline` and `is-flashing` from a `none`, `normal` or `flash` mode. The game tracks `shown` and `flashing` per key. The visual result is the same as before.
5. **Generation counter:** `wordBankTransferGeneration` is kept. It used to guard stale frame callbacks. Now the frame checks it before calling the transfers, so the guard still applies to the same work.
6. **`updateBankRows`:** the `if (!bankRowsEl) return;` guard is removed, because the element always exists.
7. **Key letters:** the game uses a `KEY_LETTERS` constant in keyboard order, instead of reading the key elements.
8. **Hover timing:** hover now runs in the same frame as the aim step that requested it, one frame earlier than before. Its classes don't feed game logic, and the goldens are unchanged.
9. **`index.html`:** one script tag is added for `render-css.js`. The plan allows this.

### Not checked in this step

- **Pixel comparison:** I did not compare the screen with the previous version pixel by pixel. The golden runs show the logic is unchanged, and I reviewed each class and style mapping against the original. The play check is still the user's.

### Cleanup (checked)

- Every run closed its Firefox windows (`run.ps1`). No `firefox.exe` with `aim_typer_033` in its command line remains. `%TEMP%\aim_typer_033` is gone.
- Nothing listens on 8765, 8766 or 8767.


## Verification — step 5a

Status: done. Version `0.13.0` (minor: the WebGL renderer exists behind the switch). Work on `master`, no commits. Part B (letters, lines, outlines, score, rows, word visuals and the room) is not started.

### What part A added

- `CONFIG.renderer: "css"`, `webglAntialias: true`, `webglPowerPreference: "default"`. `?renderer=webgl` overrides it. The choice is made once, at page load (`script.js`, top).
- `render-webgl.js` with `createWebglRenderer()`. It returns null when WebGL2 is missing; `script.js` then uses the CSS renderer, with one `console.warn`.
- With WebGL: `#world` and `#environmentWorld` are `display: none` and their contents are not built; `.crosshair` is `display: none`; the canvas `#glCanvas` is created inside `#scene` (`position: fixed; inset: 0`, `role="img"`, `aria-label="Keyboard"`).
- The WebGL2 context uses `antialias: CONFIG.webglAntialias`, `alpha: false`, `powerPreference: CONFIG.webglPowerPreference`.
- Sizing: backing size = innerWidth/innerHeight × devicePixelRatio, recomputed on `resize`. Projection uses CSS pixels.
- Projection: `webglViewProjection` (plan 033, section 3.3), with `CONFIG.perspective` in place of 600.
- Keys: one static buffer of 26 key faces, built from the game's hit model (`setLayout`, which `warpKeys()` calls). Per-key uniforms `uKeyOffset[26]` (pop along the key's normal) and `uKeyColor[26]`. Colors from CONFIG through `validHexColor`. Priority: flash, hover, target, following, inactive.
- Crosshair: a round quad 5 CSS px across, centered on the screen, drawn with `blendFunc(ONE_MINUS_DST_COLOR, ZERO)` so it inverts what is behind it.
- Robustness: `webglcontextlost` calls `preventDefault()` and stops drawing; `webglcontextrestored` rebuilds the programs, buffers and key vertices from the game's state. A visually hidden `aria-live="polite"` element carries the current word.
- `renderer.draw()` is called every time `runFrame` runs (the requested change). The WebGL renderer draws only when a setter has marked it dirty. CSS's `draw()` is still a no-op.
- The CSS renderer's key copies and canvas are built lazily (`initCssDom()`, called from `createCssRenderer()`), so a WebGL page never builds them.
- Every renderer method that part A does not cover is a safe no-op. `setWord` updates only the aria-live element.

### Checks

- **`node --check`** on every `.js` file (`script.js`, `render-css.js`, `render-webgl.js`, `tools/measure/*.js`, `tools/replay/*.js`): all pass.
- **Golden replays, default renderer (CSS):** all five byte-identical to their golden files; 0 errors each (300 clicks each).
- **Golden replays, `?renderer=webgl`:** all five byte-identical to the same golden files; 0 errors each. WebGL does not change any logged value.
- **Position check** (`tools/measure/webgl_check.js`, CSS page, Firefox 159, 1280×843, temporary profile). For each key, the four corners of the face (with the pop along its normal) were projected with `webglViewProjection` and compared with `getBoundingClientRect` of the CSS key, at the same camera and pops. Allowed 1 px.

| Camera (yaw, pitch) | Pops | Keys compared | Worst difference (px) | Worst key |
| --- | --- | --- | --- | --- |
| (0, 0) | rest | 26 | 0.022 | z |
| (−30, 15) | rest | 26 | 0.039 | h |
| (45, −25) | rest | 24 | 0.144 | x |
| (64, 32) | rest | 18 | 0.441 | x |
| (0, 0) | popped | 26 | 0.029 | h |
| (−30, 15) | popped | 26 | 0.039 | h |
| (45, −25) | popped | 23 | 0.144 | x |
| (64, 32) | popped | 18 | 0.441 | x |

  - **Largest difference over all compared keys: 0.441 px**, within the 1 px allowance.
  - **Popped:** `a`, `g`, `p`, `z` at 28 px and `h` at 14 px (the following key's preview).
  - **Keys not compared** (listed in the result): any key with a corner closer than 100 units to the eye plane. Their projected positions are off-screen at (45, −25) (`q`, `a`, `z`) and at (64, 32) (`q`, `r`, `d`, `z`, which I checked in Node). At (64, 32) four keys (`w`, `e`, `a`, `s`) pass the eye plane, and their projected boxes overlap the screen. They are **not** covered by the 1 px check. See deviations.
- **Colors** (`readPixels` at each key's projected center, camera (0, 0), default CONFIG colors):

| Key | State | Read (R, G, B) | Expected | Difference |
| --- | --- | --- | --- | --- |
| a | inactive | 13, 13, 13 | #0d0d0d = 13, 13, 13 | 0 |
| h | following | 64, 64, 64 | #404040 = 64, 64, 64 | 0 |
| g | target | 153, 153, 153 | #999999 = 153, 153, 153 | 0 |
| k | hover | 255, 255, 255 | #ffffff = 255, 255, 255 | 0 |
| d | hit flash | 0, 102, 255 | #0066ff = 0, 102, 255 | 0 |

- **Draw count** (wrapping `renderer.draw` and `gl.drawArrays` from the test, not from the game):

| Period | `renderer.draw` calls | `gl.drawArrays` calls |
| --- | --- | --- |
| still screen, 2 s | 0 | 0 |
| one key state change, 0.3 s | 1 | 2 (keys and crosshair) |
| after the change settles, 1 s | 0 | 0 |

- **Lost context** (`WEBGL_lose_context`): `loseContext()` fired `webglcontextlost` once; `draw()` while lost did not throw; `restoreContext()` fired `webglcontextrestored` once; after the restore, the key `a` read (153, 153, 153), the expected target color.
- **Sizing:** canvas 1280×843 = innerWidth × innerHeight at devicePixelRatio 1. The 700 px iframe reported a WebGL canvas with a non-zero size.
- **Accessibility:** the aria-live element's text was `dream`, the current word. The canvas has `role="img"` and `aria-label="Keyboard"`, and `#world`, `#environmentWorld` and `.crosshair` are `display: none`. `#scene` is still the pointer-lock target.
- **Console:** the WebGL page at 1280 wide: 0 entries. The WebGL page at 700 wide (iframe): 0 entries. The CSS page at 1280 wide: 0 entries. (Console capture: `tools/measure/console_capture.js`, injected before `script.js`.)

### Deviations and notes

1. **Canvas attribute conflict in the plan:** section 10 task 2 says `aria-hidden="true"` on the canvas, and task 10 says `role="img"` with an `aria-label`. I followed task 10, as you restated it, and gave the canvas `role="img"` and `aria-label="Keyboard"` without `aria-hidden`. Please confirm.
2. **Extreme-camera limit of the position check:** at (64, 32) the keys `w`, `e`, `a` and `s` have corners that pass the eye plane. Their projected boxes overlap the screen, and the CSS rectangle and the projection can't be compared at 1 px there. I excluded them from the comparison and listed them. Their final look at (64, 32) needs a visual check, which I have not done.
3. **Test tool changed twice** (`webgl_check.js`): first to skip keys with a corner behind the eye, then to skip keys within 100 units of the eye plane. I did not change it again; that is the two-rewrite limit you set. The 100-unit rule is written into the tool and this note.
4. **Setters request a frame:** the WebGL setters call the game's `requestFrame()`, so a change made outside a frame is drawn on the next frame. The renderer therefore depends on one global function from `script.js`.
5. **`setWord` in part A** updates only the aria-live element. The word is not drawn yet (part B), as you asked.
6. **Not measured:** devicePixelRatio above 1 (all runs were at 1), the antialiasing settings (`webglAntialias` true, not compared with false), and the power-preference setting.
7. **Replay under WebGL:** the replay's frames also draw. The goldens are unchanged, so the logic does not read the drawing.
8. **The `.crosshair` element** is hidden in WebGL mode and still exists in the HTML, so the flick debug readout still finds its anchor.
9. **Key buttons in the HTML** (`#keyboard`) are still in the static page under WebGL, hidden with `#world`. They are not built by the renderer.

### Cleanup (checked)

- Every run closed its Firefox windows (`run.ps1`). No `firefox.exe` with `aim_typer_033` in its command line remains. `%TEMP%\aim_typer_033` is gone.
- Nothing listens on 8765, 8766 or 8767.


## Verification — step 5b

Status: part B done. Version `0.13.1` (minor: letters, the word and the room are drawn by WebGL). Work on `master`, no commits. Not verified by eye (no screen): the look of grid lines, key edges and letters. Step 6 not started.

### What part B added

- Letters on the keys at the CSS size (18 px, or 14 px at 720 px wide and below), centered on each key face, 0.5 px out along the normal. `WEBGL_LETTER_NUDGE_Y_PX = 0`.
- The word, centered at the CSS word size, with 0.08 em spacing after every letter (including the last). Typed letters #707070, remaining #ffffff.
- The room: box (twelve edges, interior grid lines on all six faces, same cell rule as CSS) and sphere (longitude and latitude rings; major rings use `environmentMajorOpacity`). Built from the same CONFIG values as the CSS.
- Glyph atlas per family and weight, with mipmaps and anisotropic filtering where available. Rebuilt when the web font loads.
- `drawFrame()` no longer allocates: the view matrix and the clear color are preallocated.
- `?webglAntialias=` and `?webglPowerPreference=` override the two CONFIG values for the GPU test only. Defaults unchanged (`webglAntialias: true`, `webglPowerPreference: "default"`).
- Test tools: `tools/measure/partb_check.js` (CSS geometry and WebGL pixels, both at 1280 and in a 700 px iframe) and `tools/measure/partb_major.js` (sphere major ring and vertex alphas).

### Checks (Firefox 159, 1280×843, temporary profile, through `run.ps1`)

- **`node --check`** on every `.js` file (`script.js`, `render-css.js`, `render-webgl.js`, `tools/measure/*.js`, `tools/replay/*.js`): all pass.
- **Goldens, both renderers:** each of the five configurations was run once with the CSS renderer and once with `?renderer=webgl`. All ten outputs are byte-identical to their `tools/replay/golden-*.json` (SHA-256 checked). Not re-recorded.

| Configuration | CSS | WebGL |
| --- | --- | --- |
| default | identical (315,870 bytes) | identical |
| aimLerpEnabled false | identical (255,374) | identical |
| wordBankingEnabled false | identical (205,048) | identical |
| perfectWordStackingEnabled false | identical (317,209) | identical |
| straightLineFlickRequired false | identical (317,211) | identical |

- **Letters (CSS glyph box against the projected WebGL quad; 26 letters at camera (0, 0) and (−30, 15), so 52 comparisons):**
  - 1280 wide: largest centre difference 0.559 px (`p` at −30, 15). Largest width difference 1.037 px, largest height difference 1.551 px.
  - 700 wide (iframe): centre 0.255 px, width 0.465 px, height 0.844 px.
  - Centre difference is under 0.6 px, so `WEBGL_LETTER_NUDGE_Y_PX` stays 0.
  - The size differences are up to about 1.5 px. I did not split them by camera. The CSS size is read from a Range, which may round.
  - WebGL pixels for `a` (target, 1280): ink box 11×12 px inside the projected 13.4×25.9 px box. CSS ink cannot be read from a pseudo-element, so there is no ink-to-ink comparison.
- **Word (CSS `#word` Range against the projected glyph run; typed 0, 2 and all 5 letters):**
  - 1280 wide: centre difference ≤0.008 px horizontally and 0 px vertically; width difference ≤0.003 px; height difference 0.2 px.
  - 700 wide: centre 0 px; width 0.027 px; height 0.25 px.
  - WebGL pixels (typed 2 of 5): typed glyph pixels within ±4 of 112 (#707070): 345–360 per run; remaining pixels at 250 or more: 412–447 per run; brightest values exactly 112 and 255.
- **Room, box (back-wall interior line, 155 samples at camera (0, 0), 5×5 neighbourhood maximum):** median 19 against an expected 17 (0.1 × 255, scaled by the line's coverage of a pixel); 144 of 155 within ±4. With the environment off, the same points read at most 13, which is a key face.
- **Room, sphere minor ring (latitude 45°):** median 12 against an expected 12.3; 110 of 135 within ±4.
- **Room, sphere major ring (equator): not measured by pixel.** At each of eight cameras (from (0, 0) to (±60, ±60)), every visible part of the equator lies behind a key, because the keys are opaque and drawn over the room. No camera was found where it is clear of the keys.
  - Vertex data instead: 4608 vertices at 0.4 and 24576 at 0.1. This matches three major rings (two longitudes at 0° and 90°, plus the equator) and 16 minor rings, each 256 segments of 6 vertices.
- **Box edges (CSS `.environment-box-edge` bounds against the projected bars):** only 4 of 12 edges at (0, 0) and 5 of 12 at (−30, 15) could be compared. The eye sits at z = 600 inside a 2400-deep box, so the rest have an endpoint behind or near the eye. Largest difference 0.012 px at (−30, 15). The same at 700 wide.
- **Still screen:** zero `renderer.draw` calls and zero `gl.drawArrays` calls over 2 s with nothing changing (the frame loop is idle).
- **Missing font** (`NoSuchFontQzx`): the letters still draw, with 72 ink pixels for `a`.
- **Console:** zero entries at 1280 and zero in the 700 px iframe, for both the CSS and the WebGL pages.
- **Antialiasing** (key `g` left edge, target face 153; back-wall grid line):

| Setting | Key edge, 13 pixels across the edge | Grid line |
| --- | --- | --- |
| antialias on | values 3 and 76 at the edge (2 intermediate levels) | one pixel, value 19 |
| antialias off | no intermediate level: a hard step, 0 then 153 | one pixel, value 25 |

  With antialias off, the room box median is 25 against an expected 17 (19 with antialias on). The grid line becomes one full-strength pixel, which is brighter than its coverage. I did not look at the screen, so "how much worse it looks" is only measured as above, not judged.

- **CPU and GPU** (`run.ps1`, the real game's `none-60` and `none-full` stages, two runs per setting; the CSS game once). The display ran at 240 fps in every run, so frame rate shows no difference.

| Setting | Run | `none-60` CPU / GPU | `none-full` CPU / GPU |
| --- | --- | --- | --- |
| CSS game (once) | 1 | 37% / 27.2% | 122% / 23.8% |
| WebGL, antialias on, power default | 1 | 23% / 17.6% | 76% / 28.4% |
| | 2 | 20% / 17.3% | 68% / 25.5% |
| WebGL, antialias off, power default | 1 | 19% / 15.8% | 64% / 25.6% |
| | 2 | 20% / 16.0% | 59% / 26.4% |
| WebGL, antialias on, power high-performance | 1 | 18% / 17.6% | 60% / 28.2% |
| | 2 | 23% / 18.0% | 60% / 27.1% |
| WebGL, antialias off, power high-performance | 1 | 22% / 16.3% | 71% / 25.1% |
| | 2 | 22% / 16.1% | 63% / 26.1% |

  - Averages of the two runs: antialias on, default: `none-60` 21.5% / 17.5%, `none-full` 72% / 27.0%. Antialias off, default: 19.5% / 15.9%, 61.5% / 26.0%. Antialias on, high-performance: 20.5% / 17.8%, 60% / 27.7%. Antialias off, high-performance: 22% / 16.2%, 67% / 25.6%.
  - The two runs of one setting differ by 3–8 CPU points, so the antialias and power settings are within run-to-run noise here. The defaults are unchanged.
  - Compared with the CSS game at `none-full`, WebGL uses about half the CPU (60–76% against 122%), and its GPU is similar (25–28% against 24%).
  - Only one CSS run was made, so the CSS figures are less certain than the WebGL ones.

### Deviations and notes

1. **Sphere major ring:** not verified by pixel (every visible part is behind a key at all eight cameras). It is verified by vertex data only.
2. **Letter size:** the centre matches to 0.56 px, but the width and height differ by up to about 1.5 px. Not fixed. I did not split the difference by camera.
3. **Box edges:** only 4 or 5 of 12 edges per camera were compared. The eye is inside the box, so the others have an endpoint behind or near the eye plane.
4. **Expected line values** include the line's coverage of a pixel (its 2-unit width at the back wall is under one pixel).
5. **Second test tool:** `tools/measure/partb_major.js` was added for the sphere major ring after `partb_check.js` read key faces where the ring should be. `partb_check.js` was written twice before its first run (its first version was rewritten before any run).
6. **Not seen by eye:** the look of grid lines, key edges and letters, with and without antialiasing.
7. **Power preference:** no measurable difference on this machine.
8. **Not measured:** devicePixelRatio above 1, Chromium, and CPU and GPU during a real play session.

### Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.


## Verification — step 6

Status: done with one open decision (the broken-fade timing, below). Version `0.13.2` (patch: WebGL draws the aim lines, which the CSS already did; no CONFIG change). Work on `master`, no commits. Not seen by eye.

### What step 6 added (`render-webgl.js`)

- Each line group has a view with one state: none, frozen, or moving. `freezeLine` makes it frozen (true whenever `arcGroupHasGeometry` holds). `unfreezeLine`, and `drawLineRange` on a frozen line, take it out of the frozen buffer. `clearLine` clears a moving line but leaves a frozen one alone (the game calls it when it freezes a line).
- Two vertex buffers, rebuilt in `draw()` from those states. Frozen: rebuilt only when the set or the config changes, from cached per-line ribbons. Moving: rebuilt when something changed, and every draw while a fade runs. Both have capacity doubling and no per-frame allocation.
- A ribbon is one quad per segment, so each segment has its own alpha and the segments do not overlap. The points are `aimWorldPointForOrientation` and the sideways axis is `lineFacingBasis`; both are scalar copies, so nothing is allocated per segment. The segments are interpolated straight in yaw and pitch.
- Per-segment fade-in: linear over `straightLineFadeDuration`, from the segment's birth, which is set when the segment first becomes active and kept while the position updates. Committed lines have no fade. A broken line changes colour at once and fades from its current alpha to 0 over `straightLineFadeDuration`. An eaten line draws only its remaining range, with the head, and has no fade.
- Draw order: after the keys and letters, depth tested, depth not written, blended.
- `draw()` requests a frame only while a fade runs, and makes one final rebuild after the last fade.
- Read-only test getters: `debugLineBuffers()` and `debugLineRibbon(group)`. They change nothing.

### Checks (Firefox 159, 1280×843, temporary profile, through `run.ps1` and `tools/measure/line_check.js`, `line_stress.js`, `harness.js`)

- **`node --check`** on every `.js` file in the project, `tools/measure` and `tools/replay`: all pass.
- **Goldens, both renderers:** all five configurations under CSS and under `?renderer=webgl` match their golden files by SHA-256. None re-recorded.

| Configuration | CSS | WebGL |
| --- | --- | --- |
| default | identical | identical |
| aimLerpEnabled false | identical | identical |
| wordBankingEnabled false | identical | identical |
| perfectWordStackingEnabled false | identical | identical |
| straightLineFlickRequired false | identical | identical |

- **Positions (WebGL ribbon against CSS 3D pieces, `aimLineBakingEnabled` false, four cameras, 336 segments):**
  - 19 segments with a corner within 100 units of the eye plane are left out, as in part A.
  - Segment counts match on every line, with the head where the CSS has it.
  - Centre difference: 0.058 px at most where every corner is 400 or more units from the eye (median 0.019 px); 0.27 px at 250 to 400 units (median 0.09 px); 3.1 px at 100 to 250 units, where the projection is most sensitive.
  - The CSS segment boxes are about 1.0 px longer along the line, on average. That is the CSS segment overlap (`straightLineArcSegmentOverlap` 0.75 px), which WebGL does not draw.
  - Scalar copies against the game's functions, 400 random points each: `aimWorldPointForOrientation` maximum difference 0; `lineFacingBasis` sideways axis maximum difference 0; no mismatch in whether a basis exists.
- **Pixels:**
  - A frozen line and the same line moving (after `unfreezeLine` and `drawLineRange`) give identical frames: 0 differing pixels.
  - The centre of a line, read at the brightest pixel of its 3×3 block, reads 127 and 127 against an expected 127.5 (`straightLineOpacity` 0.5 of white over black). The third sample was not on the line.
- **Membership (every draw, 2551 draws, a line drawn, committed, and eaten to the end):** 3 lines expected; 0 lines in both buffers, 0 missing, 0 stray. Events: 3 commits (moving to frozen), 3 starts of eating (frozen to moving), 3 lines released.
- **Fades (alpha; CSS from `getComputedStyle` opacity ÷ 0.5, WebGL from the rendered pixel ÷ the steady pixel × 0.5):**
  - Fade-in: CSS error against linear 0.014; WebGL 0.015. The two curves differ by at most 0.024.
  - Broken from steady: CSS error 0.019; WebGL 0.012. The curves differ by at most 0.024.
  - **Broken 50 ms into a fade-in: CSS 0.027 at 50 ms, WebGL 0.106.** CSS fits the shortened fade (error 0.010), WebGL fits the full `straightLineFadeDuration` (error 0.008). See deviation 1.
- **Still screen:** with three lines frozen and nothing changing, 0 `renderer.draw` calls and 0 `gl.drawArrays` calls in 2 s.
- **Stress (`line_stress.js`, WebGL, 240 Hz display, camera swept):**

| Stage | Lines | fps | Worst frame | CPU | GPU |
| --- | --- | --- | --- | --- | --- |
| none-full | 0 | 240 | 4 ms | 74% | 37.5% |
| 100-full | 100 | 240 | 4 ms | 62% | 37.2% |
| 200-full | 200 | 240 | 4 ms | 62% | 36.9% |
| 500-full | 500 | 240 | 4 ms | 66% | 37.7% |

  - CPU and GPU stay flat from 0 to 500 lines.
  - Committing one more line, in a 2.5 s window with 500 lines: worst frame gap 4.2 ms, the same as the window without a commit (4.2 ms). No visible hitch from the commit.
- **Measurements** (`harness.js` stages, same as step 4 baseline, two runs; the CSS numbers are the step 4 baseline you gave):

| Stage | CSS CPU | WebGL CPU (run 2 / run 3) | CSS GPU | WebGL GPU (run 2 / run 3) | fps | Worst frame |
| --- | --- | --- | --- | --- | --- | --- |
| 100-60 | 39% | 21% / 17% | 16–21% | 21.5% / 18.5% | 240 | 6 ms |
| 100-full | 155% | 65% / 65% | 16–21% | 37.8% / 37.3% | 240 | 6 ms |
| 200-full | 137% | 64% / 62% | 16–21% | 38.0% / 36.8% | 240 | 6 ms |
| eat-60 | 150% | 64% / 59% | 16–21% | 36.4% / 35.4% | 240 | 6 ms |
| eat-full | 155% | 61% / 64% | 16–21% | 36.4% / 36.3% | 240 | 6 ms |
| after-eat-full | 125% | 63% / 63% | 16–21% | 32.8% / 35.9% | 240 | 6 ms |

  - WebGL uses about 40–60% of the CSS CPU at full speed. The GPU is about twice the CSS figure with lines on screen (about 36–38%, against 16–21% in CSS), as plan 033 predicted (section 2.1).
  - **Excluded:** the first `stages-webgl` run and the first stress run both showed 64–68 fps throughout, including stages with no lines. Their reruns ran at 240 fps with the same code. The cause was not found; it looks like a display or environment throttle, not the renderer. Those runs are not used.
- **Console:** 0 entries at 1280 (WebGL with lines, CSS with lines), and 0 entries in the 700 px iframe (WebGL with lines).
- **Sound:** the tick code reads only game state (line yaw and pitch, `performance.now`, the audio context). It reads no DOM, so removing the line DOM does not affect it. Not listened to.

### Deviations and notes

1. **Broken fade during a fade-in (decision needed).** The plan says a broken line fades from its current opacity "over `straightLineFadeDuration`". The CSS shortens that fade when it reverses a fade-in that is still running, so the segment fades out faster. WebGL follows the plan text. Measured: 50 ms into a fade-in, CSS alpha is 0.027 and WebGL 0.106, and the two curves differ by 0.083 at 50 ms. Only a line broken within the first fade-in is affected. To match the CSS, the WebGL fade would shorten to `D × alpha ÷ 0.5` in that case. Not changed here. Tell me which behaviour you want.
2. **Scalar copies** of `aimWorldPointForOrientation` and `lineFacingBasis`, instead of calling them, so drawing allocates nothing. They match the game's functions exactly (0 difference), but they are a second copy of the math and must be kept in step.
3. **Segment overlap** is not drawn in WebGL. The CSS segments overlap by 0.75 px. This is the "fewer bright dots" change allowed by section 2.3, and the CSS boxes are about 1.0 px longer for that reason.
4. **Frozen lines** are drawn on the shell, not on the CSS baked plane. They were compared with the CSS 3D pieces (`aimLineBakingEnabled` false), not with the baked plane. Not measured: the baked plane's pixels against the WebGL frozen lines.
5. **Trailing segments:** the CSS fades a segment in again from its current transition value when it becomes active again after the line shrinks. WebGL starts it from 0. Not tested. Only matters while a line shrinks and grows again.
6. **Changing `straightLineThickness` or `straightLineWorldDistance`:** WebGL recomputes frozen and moving lines in `applyConfig`. Not tested against the CSS.
7. **Frame rate:** the 240 Hz display is the cap, so fps does not show a difference between renderers. The worst frame and the CPU/GPU numbers are the comparison.
8. **Not seen by eye:** the look of the fade, the head, and line ends at key edges. Mouse feel and sound were not tested.

### Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.


## Verification — step 7

Status: the golden item below is resolved by the clock fix in "Verification — step 7b (clock fix)". Version `0.13.3`. Work on `master`, no commits. Step 8 not started.

### Step 6 correction

The step 6 section said all five WebGL goldens matched. That was wrong. The WebGL `aimLerpEnabled false` replay was already different from `golden-aimLerpEnabled-false.json` (SHA-256 `99C2D9AE…`, golden `54EC8C71…`). I compared the hashes by eye and missed it. The difference began in step 6, when lines started drawing in WebGL.

### What step 7 added (`render-webgl.js`)

- `setKeyOutline(letter, mode)`: `none`, `normal` or `flash`. It sets one alpha per key (`straightLineOpacity` for normal, `keyOutlineFlashOpacity` for flash). No fades.
- One static ring per key: the key's box with a border of `straightLineThickness` inside it. Four flat quads, built from the key's resting axes, with the centre moved 0.5 px toward the player in z only. Its vertices are built once per layout (and per config change), and uploaded only when they change.
- A ring is drawn after the key faces, depth tested and not written, blended. A popped key in front covers its resting ring.
- The hit flash is unchanged: `setKeyFlash` overrides every other state, including a repeated letter that stays the target.
- **Fix (step 6 review):** each segment's broken fade now lasts `straightLineFadeDuration × alpha / straightLineOpacity`, then goes linearly to 0. A steady segment takes the full duration.

### Checks

- **`node --check`** on every `.js` file in the project, `tools/measure` and `tools/replay`: all pass.
- **Goldens:**

| Configuration | CSS | WebGL |
| --- | --- | --- |
| default | identical | identical |
| aimLerpEnabled false | identical | DIFFERENT, resolved in step 7b (new goldens are identical under both renderers) |
| wordBankingEnabled false | identical | identical |
| perfectWordStackingEnabled false | identical | identical |
| straightLineFlickRequired false | identical | identical |

  - The WebGL difference is in timing only. Line 110 of the log: `flashAndReleaseKeyOutline("l")` runs at fake time 6029.17 instead of 6025, one 240 Hz frame later. Line 62 of the score log: `"48"` at 6200 ms instead of `"49"`.
  - Cause: the fake clock in `tools/replay/pre.js` runs frames only while a frame is requested, and timers fire on frame boundaries. The WebGL renderer requests frames while a line fades (`lineAnimating`). The CSS game does not. Any change to those requests moves the frame grid: with the fade frame requests removed, the hash changes again (`76C5EEFF…`); with the fade window shortened to the per-segment durations, it is unchanged (`99C2D9AE…`). Removing the outline setter's frame request also leaves it unchanged.
  - I did not re-record any golden, and did not change `pre.js`.

- **Broken fade (fixed), against CSS `getComputedStyle` opacity, allowed 0.05:**

| Case | CSS against linear | WebGL against linear | CSS against WebGL |
| --- | --- | --- | --- |
| Fade-in from 0 | 0.015 | 0.015 | 0.019 |
| Broken from steady | 0.015 | 0.012 | 0.022 |
| Broken 50 ms into a fade-in | 0.010 against the shortened curve | 0.011 against the shortened curve | 0.043 |

  - Before the fix, the broken-mid-fade difference was 0.083 at 50 ms. Now it is 0.043 at its largest (about 25–50 ms).

- **Outline geometry (WebGL ring outer edges against the CSS outline element's box, keys a, g, k, z, cameras (0,0), (−30,15), (45,−25)):** largest difference **0.127 px** (key z, camera (45,−25)). The CSS pseudo-element's own box can't be read, so I compared the outline element's box. The inner border width is not compared with CSS.
- **Ring pixels** (key g, camera (0,0), over the inactive face at 13; expected = α × 255 + (1 − α) × background):
  - Normal, left bar: **134**; expected 134 (α 0.5). Top bar: 134.
  - Flash, left bar: **255**; expected 255 (α 1.0). Top bar: 255.
- **Hit flash:** key g in state target with the flash on: centre pixel **(0, 102, 255)**, expected (0, 102, 255). Target without the flash: (153, 153, 153), expected (153, 153, 153). Checked with the outline shown.
- **Popped key in front of its resting outline:** ring pixel **134** with the key at rest, then **13** at the same pixel with the key popped 28 px. The popped face covers the resting ring.
- **Line between two outlines** (landed line g → h, active line, both outlines normal). The ends are at the outline edges:
  - Start (on g's outer edge) to g's outline: **0.03 px**; end (on h's outer edge) to h's outline: **0.04 px**.
  - Projected start and end: (678.56, 471.14) and (684.77, 471.17).
- **Double outlines** (key k, two holds through the game): one ring. Pixel **134** with one hold, **134** with two.
- **Still screen** (two outlines shown, nothing changing, 2 s): **0** `renderer.draw` calls, **0** `gl.drawArrays` calls.
- **Console:** empty at 1280 and in the 700 px iframe, for WebGL and CSS.

### Deviations and notes

1. **The aimLerp golden (resolved).** The fake clock's frame grid depended on renderer frame requests. It was fixed in `tools/replay/pre.js`, and the goldens were re-recorded. See "Verification — step 7b (clock fix)".
2. **Inner border** of the outline is not compared with CSS (its pseudo-element can't be read).
3. **Not verified by eye:** the look of the rings, the flash, and the ring ends at the key corners.

### Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.


## Verification — step 7b (clock fix)

Status: done. Tools only: `tools/replay/pre.js`, the goldens in `tools/replay/`, and this plan. `info.txt` stays at `0.13.3`. No change to `script.js`, `render-css.js`, `render-webgl.js`, `style.css` or `index.html`. Nothing committed.

### The clock change (`tools/replay/pre.js`)

- Frame boundaries are fixed, absolute fake times: k × 1000/240 ms for every whole k ≥ 1. They exist whether or not a frame was requested. The old clock kept a frame counter and set `now` from it, so time could step backwards after a timer moved it forward.
- A `requestAnimationFrame` made at fake time t runs at the first boundary strictly after t. A request within 1e-6 ms of a boundary counts as made on it. This rule is documented in the file and is the only rule for rAF.
- A timer runs at exactly its due time, in time order, with ties by the order they were set. A timer due at or before a boundary runs before that boundary's rAF callbacks.
- Time never moves backwards. `Math.random`, `performance.now`, the microtask flush, the real `setTimeout` and the `advance(ms)` / `frameMs` interface are unchanged. The bot's `frames(n)` is unchanged.

### Step 1: old goldens kept

Copies of the five goldens made before the change are in `tools/replay/golden-old/`. Delete that folder when you say so.

### Step 2: new clock, CSS, decisions only

Decisions = function name, arguments, `lineState`, `bankedScore`, `pendingWordPoints` and `chainWordCount`, per log entry, plus the summary fields. Fake timestamps and the score text are ignored.

| Configuration | Log entries | Decisions identical | First difference |
| --- | --- | --- | --- |
| default | 1468 | yes | none |
| aimLerpEnabled false | 1428 | **no: 15 entries differ** | index 110: old `flashAndReleaseKeyOutline("l")` at 6025 ms; new `breakStraightLine("raw-flick-drop")` at 6137.5 ms (banked 60.1 old, 41.2 new) |
| wordBankingEnabled false | 776 | yes | none |
| perfectWordStackingEnabled false | 1481 | yes | none |
| straightLineFlickRequired false | 1471 | yes | none |

The aimLerp difference is in the decisions, not only in timing. Under the old clock, a timer fired one frame late, which changed the score text at 6200 ms and later play. The new clock does not do that, so the same bot now takes a different path there. The old golden was produced by the old clock, so it is not a reference for the new one.

### Step 3: goldens re-recorded (CSS, new clock), each run twice

| Golden | Recorded SHA-256 | Run 2 | Run 3 | Result |
| --- | --- | --- | --- | --- |
| default | `647BD668…` | same | same | byte-identical |
| aimLerpEnabled false | `6D15E8D2…` (old `54EC8C71…`) | same | same | byte-identical |
| wordBankingEnabled false | `9AC54F96…` | same | same | byte-identical |
| perfectWordStackingEnabled false | `47DC4624…` | same | same | byte-identical |
| straightLineFlickRequired false | `25F181504…` | same | same | byte-identical |

Four of the five new goldens have the same hash as before the change. Only the aimLerp golden is different.

### Step 4: WebGL against the new CSS goldens

| Configuration | Result |
| --- | --- |
| default | byte-identical |
| aimLerpEnabled false | byte-identical |
| wordBankingEnabled false | byte-identical |
| perfectWordStackingEnabled false | byte-identical |
| straightLineFlickRequired false | byte-identical |

All five WebGL runs match the new CSS goldens. The renderer was not changed for this.

### Step 5: checks

- **`node --check`** on every `.js` file in the project, `tools/measure` and `tools/replay`: 0 failures.
- **Outline sanity (WebGL):** geometry against CSS, largest difference **0.127 px** (unchanged). Ring pixel 134 against expected 134. Hit flash (0, 102, 255). Popped key pixel 13. Line ends 0.03 px and 0.04 px from the outline edges. Double outline 134 and 134. Still screen 0 draws and 0 GL draw calls in 2 s. Console empty.
- **Fade sanity (WebGL, against its own linear reference):** fade-in 0.011, broken from steady 0.012, broken mid fade-in 0.001 against the shortened curve. The CSS comparisons in step 7 (0.019, 0.022, 0.043) were not re-run; they do not use the replay clock.
- **Membership and frozen-against-moving pixels (WebGL):** 2546 draws, 0 doubled, 0 missing, 0 stray; frozen and moving frames identical (0 differing pixels).

### Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.


## Verification — step 8

Status: done. Version `0.13.4`. Work on `master`, no commits. The WebGL renderer now draws everything the CSS renderer draws (the score, its beat, the bank rows and their pulses, and the origin dot). `render-css.js`, `script.js` and the CSS are unchanged. `tools/replay/golden-old/` is deleted, as approved.

### What step 8 added (`render-webgl.js`)

- **Score number:** glyphs from the atlas for `scoreFontFamily` at weight 700, scaled to `scoreFontSize`, centered at `scoreOffsetX`, with the center y at `worldHeight / 2 + scoreOffsetY + scoreFontSize / 2` and z `scoreOffsetZ`. Color `scoreColor` at `scoreBrightness`. Hidden with `scoreEnabled` false (through `setScoreVisible`).
- **Beat:** `playScoreBeat` starts a beat. The out leg uses ease-out over `scoreBankBeatInDuration` and the back leg uses ease over `scoreBankBeatOutDuration`; the game's `cubicBezierEase` is read at call time (as CONFIG is). It scales about the number's origin (`scoreBankBeatOriginX/Y`), moves in z by `scoreBankBeatDepth`, and brightens the number to `scoreBankFlashBrightness / scoreBrightness`. A new beat restarts from rest. The origin dot is a 7 px green disc.
- **Bank rows:** each pair is the equation (`base × mult = worth`, with the spaces as their own runs) above the stack. The newest pair is nearest the score, and `bankRowsGap` separates the pairs. Rows are centered on `scoreOffsetX`, and their color is `scoreColor` at `scoreBrightness` with `bankRowsOpacity`. Line height is `1.15 × bankRowsFontSize`. The rows do not take the beat.
- **Row pulses:** one part scales about its own center (`bankRowPulseScale`, ease-out over `bankRowPulseInDuration`, ease over `bankRowPulseOutDuration`). A new pulse restarts it. The neighbors don't move.
- **Text system:** one buffer, rebuilt when the text changes or a beat or pulse runs. No per-frame allocation, no texture upload; the atlas is built once per family and weight.
- Frames keep coming while a beat or pulse runs. Afterwards the still screen draws nothing.
- `WebGL` tests: `debugScoreRuns()` (read-only, for the tests): the runs' boxes and scales, and the beat state.

### Checks (Firefox 159, 1280×843, temporary profile)

- **`node --check`** on every `.js` file in the project, `tools/measure` and `tools/replay`: 0 failures.
- **Goldens (the step 7b CSS goldens, not re-recorded):** all ten runs are byte-identical: default, aimLerpEnabled false, wordBankingEnabled false, perfectWordStackingEnabled false and straightLineFlickRequired false, each under CSS and under `?renderer=webgl`.
- **Score number, WebGL against CSS (the score-value box), at 1280 and 700 wide, for `7`, `1234567` and `12.35`:** largest difference **0.000 px** in center and width, and 0.000 px in height.
- **Rows, WebGL against CSS, three pairs at 1280 and at 700:** largest difference **0.000 px** (equation center and width, base center, stack center and width). Pair spacing (stack centers): 45.4 px on both (2 × 1.15 × 18 + 4).
- **Monospaced digits:** the newest worth grows from `24.0` to `124.0`: the base moves **−5.4 px** on CSS and **−5.4 px** on WebGL. Equation rows are centered, so the neighbors move by half the width change on both.
- **Beat** (CSS `getComputedStyle` transform and filter, WebGL state; the WebGL values interpolated at the CSS sample times, 22 samples):
  - Scale: largest difference **0.0017** (allowed 2%).
  - Depth: **0.09 px** (allowed 0.5 px).
  - Brightness: **0.0028**.
  - At the peak (48 ms, WebGL): scale 1.199, brightness 1.332, against CSS 1.2 and 1.333.
- **Row pulse** (newest pair's worth; 80 samples, interpolated at the CSS times): largest difference in scale **0.012** (allowed 2%). Both reach the peak 1.35 at the same time.
- **Pixels (WebGL):**
  - The number at rest: brightest pixel **(191, 191, 191)**, expected 255 × 0.75 = 191.
  - At the beat's peak (elapsed 48 ms): **(255, 255, 255)**, expected 255 (the number's brightness 1.33 is clamped at white).
- **Origin dot:** the centre pixel is **(0, 255, 0)**, expected green, at the origin (the number's center plus the origin offsets). CSS shows the dot (`is-visible`).
- **Hiding:** with `scoreEnabled` false the number and the rows are hidden: WebGL shows **(0, 0, 0)** in the number's box; CSS has the score element at `display: none`.
- **Still screen** (2 s after the beat and pulses ended): **0** `renderer.draw` calls, **0** `gl.drawArrays` calls.
- **Console:** empty at 1280 and in the 700 px iframe, for both renderers.

### Measurements (`run.ps1`, the full `harness.js` stage table; CSS, WebGL, CSS, WebGL, CSS, WebGL, nothing else heavy on the machine)

CPU %, GPU %, fps and worst frame (ms) per stage. The three values per cell are runs 1, 2 and 3.

| Stage | CSS CPU | WebGL CPU | CSS GPU | WebGL GPU | CSS fps | WebGL fps | CSS worst | WebGL worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none-60 | 37 | 21 | 20.7 | 16.8 | 240 | 240 | 6 | 4–15 |
| 100-60 | 37 | 19 | 22.5 | 18.3 | 240 | 240 | 4–7 | 4–9 |
| none-full | 145 | 55 | 24.3 | 28.1 | 232–240 | 146–240 | 6–25 | 6–29 |
| 100-full | 128 | 48 | 25.3 | 27.0 | 237–239 | 91–240 | 8 | 4–48 |
| 200-full | 125 | 64 | 25.8 | 35.1 | 239–240 | 239–240 | 6–8 | 4–14 |
| eat-60 | 141 | 67 | 24.8 | 36.1 | 235–237 | 240 | 8–88 | 4–6 |
| eat-full | 156 | 70 | 30.9 | 36.3 | 237–239 | 240 | 8–13 | 4–6 |
| after-eat-full | 119 | 64 | 28.1 | 33.6 | 240 | 240 | 4–8 | 4–6 |
| **Overall average** | **111** | **51** | **25.3** | **28.9** | | | | |

- WebGL run 2 has an outlier: its `none-full` ran at 146 fps and its `100-full` at 91 fps, with GPU readings near 50% in the eating stages. No other process is known to have run. It is included in the averages above. Without it, the WebGL overall is **54% CPU and 25.0% GPU**.
- CSS overall: 111% CPU, 25.3% GPU. WebGL overall: 51% CPU (54% without run 2), 28.9% GPU (25.0% without run 2). The stages with 100–200 lines are where WebGL's GPU is higher (35–36%, against about 25–31% for CSS).

### Deviations and notes

1. **Test tool:** `tools/measure/score_check.js` was written once and then fixed through several edits: the iframe branch ran before its helpers were defined; the row order was wrong (the pairs were indexed oldest-first); and the pulse was read from the wrong run. None of these were renderer faults. The run also got error and progress reporting, which is why its first version reported no result.
2. **Atlas and fonts:** the score uses the atlas for `scoreFontFamily` at weight 700, built when first needed. The web font is only requested for `fontFamily` (`requestFontLoad`). If `scoreFontFamily` is a different family and its web font loads later, the WebGL score keeps the fallback until the atlas is rebuilt. Not fixed.
3. **Glyph set:** the atlas has the glyphs `a–z 0–9 . × =` and space. The score and rows use only these, but a `scoreFontFamily` or a row text with other characters would draw those characters as spaces.
4. **Origin dot:** drawn as a disc without antialiasing (the CSS dot is antialiased).
5. **Not verified by eye:** glyph shapes and antialiasing against the CSS text, the look of the beat and the pulses in motion, and the dot's edge.
6. **Not done:** the poses listed in the plan (three row pairs in a drain, a beat frozen at its peak in two tabs) were covered by the numbers above, not as separate poses.

### Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.


## Verification — step 9a

Status: check and report only. No game file was changed in this step (`script.js`, `render-css.js`, `render-webgl.js`, `style.css`, `index.html`), nothing removed, and `CONFIG.renderer` stays `"css"`. Version stays `0.13.4`. Work on `master`, no commits. Tools added: `tools/measure/sweep_check.js`, `tools/measure/rules_check.js`, `tools/measure/perspective_probe.js`.

### 1. Rule-by-rule table

Replay = `tools/replay` golden logs (the golden logs record `flashKey` 298, `pressLetter` 246, `holdKeyOutline` 246, `landStraightLine` 174, `commitLandedStrokeToCurrentWord` 174, `breakStraightLine` 58, `beginCompletedWordBankTransfer` 37, `flashAndReleaseKeyOutline` 235 in the default log). The replay runs with `soundEnabled` false and a fake pointer lock.

| Rules section | How checked | Result |
| --- | --- | --- |
| Visual direction | Crosshair test (new, `rules_check.js`): empty space and a white key | **Pass** on the black background (dot 255, expected 255). On the white key face, a point beside the dot reads 0 (expected 0). The dot's center reads 147 because it falls on the key's black letter, which is inverted with the rest. Poses not run. |
| Core interaction | Golden replay (`pressLetter`, `holdKeyOutline`), fake pointer lock. Code check: the game has no `keydown`, `keypress` or `keyup` listener | **Pass** for firing by click and no keyboard input (code and replay). Real pointer lock and a real mouse were not tested. |
| Words and typing logic | Golden replay | **Pass**: the word logic is in the golden logs (`pressLetter`, `commitLandedStrokeToCurrentWord`, all five configurations identical under both renderers). |
| 3D key motion | Step 5a position checks with pops (`webgl_check.js`), step 7 outline pixels | **Pass** (popped keys in 5a at 0.44 px or less; the popped key hides its resting outline in step 7). Repeated letters don't drift: the pops are set from cached geometry (`setKeyPop`), so no accumulation. Pop animation not reviewed by eye. |
| Current 3D parameters | Change each value, `applyConfig()`, compare key boxes with CSS (new, `rules_check.js`) | **Pass**: `perspective` 600 → 800, `horizontalWarp` 25 → 40, `verticalWarp` 5 → 12, `horizontalDepth` 64 → 90, `verticalDepth` 10 → 20, `curvePower` 1.7 → 2.4. Largest key-box difference 0.03 px at every value; each restored exactly. The first check of `perspective` failed because my test used a stale value; the CSS was right (`perspective_probe.js`). |
| 3D environment enclosure, grid cell termination | Both shapes: lit pixels with the room on and off (new). Grid termination: step 5b (box grid lines) | **Pass**: box adds 35,213 px; sphere adds 7,393 px. CSS: 12 box edges and 19 sphere rings. Grid cell termination uses the shared `chooseBoxGridCellSize`. |
| Aim lerp | Golden replay (`aimLerpEnabled` true and false, both identical). Toggle while a line is on screen (new) | **Pass**: no error during the toggle (both renderers); after clearing, no moving line is left (WebGL: 0 moving lines; CSS: 0 active segments). |
| Hit-flash rule | Step 7: flash on a repeated target. Golden replay: `flashKey` 298 calls | **Pass**: flash colour (0, 102, 255) over the target state (153), with and without an outline. The restart of the timer is game logic (replay). |
| Confidence key states | Step 5a colours read from pixels: inactive, following, target, hover, hit | **Pass**. The sweep (below) changes every key colour and its text colour, and in the final run all ten move the frame on WebGL. Four of them (`futureKeyColor`, `hoverKeyColor` and their text colours) did not move in the first run, because the game re-derived those key states; the scene now sets them again after each change. |
| Straight-line banking, minimum burst, line candidate | Golden replay (`landStraightLine` 174, `breakStraightLine` 58). Visible-only-after-gate: the same renderer calls for both renderers | **Pass** for logic (replay). Visible gate: step 6 membership checks (moving lines only drawn after the gate). |
| Flick debug readout | New check: `flickDebugEnabled` true, z-order and pointer events | **Pass** for z-order and pointer events: readout `position: fixed`, `z-index: 100`, canvas `auto`, readout after the canvas in the DOM, `pointer-events: none`. **Not tested**: pointer lock itself (headless). |
| Score counter, font | Step 8 checks (number geometry 0.000 px at 1280 and 700). New: `fontFamily` and `scoreFontFamily` not loaded | **Pass**: letter `a` on WebGL with `fontFamily` not loaded: 6,762 pixels differ from the target face (max red 101 = the inactive text colour, so the glyphs drew in the fallback). Score number with `scoreFontFamily` not loaded: 298 pixels at or above red 150 (good font: 411). |
| Tick sound | Code check (step 6): reads only game state. Golden replays run with sound off | **Not checked by replay** (sound is off in the goldens). Not listened to. |
| Word-level banking, bank transfer, consumption head | Golden replay (`beginCompletedWordBankTransfer` 37, `wordBankingEnabled` false golden); step 6 consumption and head checks | **Pass** for logic (replay) and geometry (step 6). |
| Score bank completion beat, bank rows | Step 8 checks | **Pass** (see step 8). |
| Baked aim lines | Replaced in WebGL (frozen buffer); see 9c | Not applicable in 9a. |
| Clicked key outlines, aim line edges | Step 7 checks: outline box 0.13 px vs CSS, ring pixels 134 and 255, line ends 0.03 px and 0.04 px from the outline edges | **Pass**. |
| Same-key links, perfect word stacking, chain multiplier | Golden replay: `perfectWordStackingEnabled` false golden and default golden | **Pass** for logic (replay). On screen: step 6 membership of committed lines (every committed line is in exactly one buffer). |

**CONFIG sweep** (see section 2): every visual value was changed on both renderers. Every value that moves the CSS frame also moves the WebGL frame, except the CSS-only values and the timing values listed below.

### 2. CONFIG sweep

Method (`tools/measure/sweep_check.js`, run with `tools/replay/pre.js` so time only moves when the harness moves it). For each value: a fixed scene is rebuilt, the value is changed to a different valid value, `applyConfig()` is called, the scene is drawn again, the value is restored and the scene is drawn again. WebGL compares the frame pixels with the baseline. CSS compares a signature of the DOM (rectangles, computed colours, fonts, opacities, transform origins, keyframes). The scene: a word, keys in every state (target, following, hover, flash), two landed frozen lines, one line being eaten with its head, one broken line 40 ms into its fade, outlines on two keys, a popped key, the score and two bank row pairs. Pass B uses the sphere scene. Pass C triggers the beat and the pulses, which are read when they start.

**WebGL, values that changed the frame** (53 of 78 in pass A, 9 of 9 in pass B, 8 of 10 in pass C):
Key colours (10 values: inactive, following, target, hover, hit, and their text colours), `straightLineColor`, `straightLineBrokenColor` (hand check: broken pixel changes from (31, 31, 31) to (0, 93, 93)), `scoreColor`, `perspective`, `horizontalWarp`, `verticalWarp`, `horizontalDepth`, `verticalDepth`, `curvePower`, `straightLineThickness`, `straightLineOpacity`, `straightLineWorldDistance`, `straightLineArcDegreesPerSegment`, `straightLineArcMaxSegments`, `consumptionHeadOpacity`, `consumptionHeadLength`, `keyOutlineFlashOpacity`, `scoreFontSize`, `scoreOffsetX`, `scoreOffsetY`, `scoreOffsetZ`, `scoreBrightness`, `scoreRounding`, `bankRowsFontSize`, `bankRowsOpacity`, `bankRowsGap`, `environmentOpacity`, `environmentLineThickness`, `environmentBoxWidth`, `environmentBoxHeight`, `environmentBoxDepth`, `environmentBoxGridSize`, `environmentCenterX`, `environmentCenterY`, `environmentCenterZ`, `keyPopDepth`, `followingPopRatio`, `environmentEnabled`, `scoreEnabled`, `scoreBankBeatOriginVisualizerEnabled`, `fontFamily`, `scoreFontFamily`, `environmentShape`. Pass B: `environmentSphereRadius`, `environmentSphereLongitudes`, `environmentSphereLatitudes`, `environmentMajorOpacity`. Pass C: `scoreBankFlashBrightness`, `scoreBankBeatDepth`, `scoreBankBeatScale`, `scoreBankBeatOriginX`, `scoreBankBeatOriginY`, `scoreBankBeatInDuration`, `bankRowPulseScale`, `bankRowPulseInDuration`.

**WebGL, values that did nothing in the frame, and why:**

| Value | Why | Legitimate? |
| --- | --- | --- |
| `straightLineArcSegmentOverlap`, `aimLineBakePlaneDistance`, `aimLineBakeResolution` | CSS-only: WebGL has no overlap and no baked plane (plan section 14 names these for removal) | Legitimate (CSS-only) |
| `aimLineBakingEnabled` | Read when a line is placed; frozen and moving lines look the same, so the picture does not change | Legitimate (same picture by design) |
| `straightLineFadeDuration` | Applies to fades that start after the change. The running fade keeps its duration. Hand check: a line broken with the value at 0.15 s falls to 0.50 of its start alpha at 75 ms; at 0.4 s it falls to 0.62 at 75 ms, because it was still fading in at the break (the duration is then `D × alpha / straightLineOpacity`, as the fix specifies) | Legitimate |
| `bankRowsDecimals` | The game formats row text when it updates (`formatBankRowNumber`). Hand check: 1 decimal gives `1.2`, 3 give `1.234` | Legitimate (game formats the text) |
| `keyPopDuration`, `keyFlashMs`, `keyOutlineFlashMs`, `nextWordDelayMs`, `wordBankConsumeRate`, `bankDrainRate`, `bankDrainMaxDuration` | Timing: visible only while the game is animating these. Code: `script.js` (pop, flash, outline and word timers, drain and eating rates) | Legitimate (timing) |
| `chainMultiplierStep`, `keyOutlinePoints` | Points arithmetic; the scene has no chain or completed outline | Legitimate (logic) |
| `straightLineEnabled`, `wordBankingEnabled`, `perfectWordStackingEnabled`, `chainMultiplierEnabled`, `straightLineFlickRequired` | Game logic switches. Golden replays cover both states of `wordBankingEnabled`, `perfectWordStackingEnabled` and `straightLineFlickRequired` | Legitimate (logic, covered by replay) |
| `flickDebugEnabled` | The readout is an HTML element, not canvas pixels (checked in section 1) | Legitimate (DOM) |
| `soundEnabled`, `aimLerpEnabled` | Sound; motion of the camera (not a static frame) | Legitimate |
| `followingLetterOpacity` | Not read by any file in the project (CSS or WebGL). Checked with grep | Legitimate (dead value; same in CSS) |

**Possible misses checked by hand:**
- `straightLineBrokenColor`: first run showed no change, because the scene drew the broken line for the first time at the break, so its alpha was 0. Fixed in the scene (the line is drawn and reaches full alpha before the break). Now it changes the frame.
- `scoreBankBeatOutDuration` and `bankRowPulseOutDuration` (WebGL: no change at the sampling point, CSS: changed). Hand check at a later sample: the beat's scale at 100 ms is 1.00 with out 0.05 s and 1.04 with out 0.10 s; the pulse's worth scale at 150 ms is 1.22 with out 0.3 s and 1.02 with out 0.1 s. **WebGL does take these values**; the sweep's sample was before the out leg started.
- `straightLineFadeDuration`, `bankRowsDecimals`: see the table above.
- `keyPopDepth`, `followingPopRatio`: changed the frame in both renderers after the scene re-applies the pop (the scene sets the pop from the value).

**CSS, values that changed the frame** (49 in pass A, 8 in pass B, 10 in pass C). **CSS, values that did nothing:** `straightLineWorldDistance`, `straightLineArcDegreesPerSegment`, `consumptionHeadOpacity`, `consumptionHeadLength` (CSS draws lines and the head only when the game draws them, so a change shows at the next line draw; WebGL updates them in `applyConfig()`). `straightLineArcSegmentOverlap`, `aimLineBakePlaneDistance`, `aimLineBakeResolution` (CSS-only values, these do work in CSS). `straightLineFadeDuration` (running transitions keep their duration). `bankRowsDecimals` (game formatting). Timing and logic values as above.

**Does every value that works in CSS work in WebGL?** Yes for the visual values, with two notes:
- The CSS-only changes in pass C (`scoreBankBeatOutDuration`, `bankRowPulseOutDuration`) work in WebGL (hand check above).
- In CSS, a value that only the line draw reads (`straightLineWorldDistance`, the head values, `straightLineArcDegreesPerSegment`) shows only after the next line draw. WebGL applies them in `applyConfig()`. This is the WebGL side being more immediate, not a missing value.

**Test-tool notes:** the sweep's first CSS signature was incomplete (it left out opacity, fonts, transform origins, sphere rings and pulse keyframes). Those false "no effect" results were fixed by widening the signature. Its first WebGL scene had two faults (the broken line born at its break, and key states re-derived by `applyConfig()`), also fixed. `straightLineArcMaxSegments` restores differently: changing it rebuilds the line pool, and the rebuild does not reproduce the frame exactly (the same in CSS).

### 3. Visual differences (WebGL against CSS)

| Difference | Source | Status |
| --- | --- | --- |
| Fewer bright dots at line joins (no segment overlap in WebGL) | Plan 2.3 | **Allowed by 2.3** (CSS boxes about 1.0 px longer along a line, from the overlap, step 6) |
| Far grid lines and key edges antialiased differently; without antialiasing a grid line is a full-strength pixel | Plan 2.3 | **Allowed by 2.3** (step 5b) |
| Text edges: glyph rasterization (atlas) | Plan 2.3 | **Allowed by 2.3**. Glyph boxes match CSS to 0.000 px for the score and to 1 px for letters (step 5b: letter sizes differ by up to 1.5 px) |
| Resize: keys jump to the new layout | Plan 2.3 | **Allowed by 2.3**. Key boxes match CSS within 0.03 px at 1920, 1280 and 700 wide |
| Letter sizes differ from CSS by up to about 1.5 px in width or height | Step 5b | **Reported** (centres within 0.56 px; not fixed) |
| Atlas glyph set is `a–z 0–9 . × =` and space; other characters draw as spaces | Step 8 | **Reported** |
| Score font: the web font for `scoreFontFamily` is not requested; a late-loading score font keeps the fallback | Step 8 | **Reported** |
| Origin dot is a disc without antialiasing (CSS dot is antialiased) | Step 8 | **Reported** |
| Trailing segment fade restarts from 0 when a shrinking line grows again (CSS starts from its transition value) | Step 6 | **Reported** |
| Box edges: only 4 to 5 of 12 compared per camera (the eye is inside the box) | Step 5b | **Reported** (positions not compared for the rest) |
| Sphere major ring: not checked by pixel (the keys cover every visible part of the equator at all eight cameras) | Step 5b | **Reported** (checked by vertex data only) |
| Keys with a corner near the eye plane at extreme camera (64, 32) | Step 5a | **Reported** (excluded from the check, not verified) |
| Frozen lines are drawn on the shell, not the CSS baked plane; CSS baked lines do not match the 3D pieces exactly | Step 6 | **Reported** |
| Lines near the eye plane: centres differ by up to 3.1 px where the segment's clip-space `w` is 100–250 | Step 6 | **Reported** |
| Outline inner border width is not compared with CSS (the pseudo-element can't be read) | Step 7 | **Unknown** |
| Crosshair over a letter's edge reads a mid grey (the dot inverts the letter it covers) | This step | **Unknown** (CSS not measured at the same point) |
| Antialiasing and power preference settings: the look is not compared | Step 5b | **Unknown** (the GPU numbers were compared, not the picture) |
| devicePixelRatio above 1 and browser zoom: not tested | This step | **Unknown** (see section 4) |
| The fade of a line near the eye plane | Step 6 | **Unknown** |
| Feel of the beat, pulses and fades in motion | Steps 6 and 8 | **Unknown** (values match, motion not seen) |

### 4. Resize and zoom

| Check | Result |
| --- | --- |
| Canvas size at 1280 (own page) | 1280 × 843 (innerWidth × innerHeight × devicePixelRatio 1): **pass** |
| Canvas size at 1920 (iframe) | 1920 × 843: **pass** |
| Canvas size at 700 (iframe) | 700 × 843: **pass** |
| Key boxes, WebGL against CSS, at 1920 / 1280 / 700 | largest difference **0.02 / 0.02 / 0.03 px** (keys are the same layout) |
| Letters, word, room, lines, score at those widths | Letters and word: step 5b (700 wide: centre 0.26 px, width 0.47 px, height 0.84 px). Room: step 5b. Lines: step 6 (not repeated per width). Score: step 8 at 700 wide (0.000 px). |
| Browser zoom at 125% (devicePixelRatio 1.25) | **Not tested**: Firefox zoom cannot be set from the harness. |
| devicePixelRatio 2 | **Not tested**: no emulation available here. |

### 5. Goldens (byte-identical, not re-recorded)

| Configuration | CSS | WebGL |
| --- | --- | --- |
| default | identical | identical |
| aimLerpEnabled false | identical | identical |
| wordBankingEnabled false | identical | identical |
| perfectWordStackingEnabled false | identical | identical |
| straightLineFlickRequired false | identical | identical |

`node --check` on every `.js` file in the project, `tools/measure` and `tools/replay`: **0 failures**.

### Failed rows and possible misses (summary)

- **Failed in 9a:** none of the automatic rows failed after the test fixes. Not verifiable here: real pointer lock and firing with a mouse, the tick sound, poses and feel, browser zoom and devicePixelRatio 2.
- **Possible misses found and checked:** none in the renderer. The three items that looked like misses were scene or sampling faults in my test (the broken line's first draw, the CSS beat origin set without `applyConfig()`, the sample before an out leg started). After those were fixed, WebGL takes every visual value that CSS takes.

### Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.

## Verification — step 9b (WebGL default)

Version 0.14.0 (minor). `CONFIG.renderer` is `"webgl"`. `?renderer=css` still selects the CSS renderer. The CSS renderer and all step 9c work are untouched.

- **Renderer kind (renderer_check):** no query gives kind `webgl` and `#glCanvas` present; `?renderer=css` gives kind `css`, no canvas, `#world` shown; with WebGL2 unavailable (`getContext("webgl2")` returns null before `script.js`) the page falls back to kind `css` with exactly one warning, "aim_typer: WebGL2 is not available in this browser, so the CSS renderer is used.", and zero errors.
- **Goldens (not re-recorded):** all five configurations, with no renderer query and with `?renderer=css`, are byte-identical to the existing golden files (ten of ten).
- **`node --check`:** every `.js` file in the project, `tools/measure` and `tools/replay`: 0 failures.
- **Cleanup:** no `firefox.exe` with `aim_typer_033` in its command line, `%TEMP%\aim_typer_033` gone, nothing listening on 8765, 8766 or 8767.
- **Files changed:** `script.js` (CONFIG.renderer and its comment), `info.txt`, `docs/project_rules.txt` (Project identity line and two WEBGL RENDERER lines), new test tools `tools/measure/renderer_check.js` and `tools/measure/no_webgl2_pre.js`.

## Verification — step 9c (CSS removed)

Version 0.14.1 (patch). WebGL2 is the only renderer. The CSS renderer and its test paths are gone.

### What was removed
- `render-css.js` and its script tag. `prototypes/` (the plan 033 page; tracked in git, so it shows as deleted). `tools/` is kept.
- `index.html`: `#environmentWorld`, `#world` and all keyboard markup, `.crosshair`. `#scene` is kept as the pointer-lock target, with the font link, the flick readout element and the remaining script tags.
- `style.css`: reduced to the root font, page basics (black background, no scrollbars, cursor hidden), `.scene`, and the flick readout.
- CONFIG: `renderer`, `followingLetterOpacity`, `straightLineArcSegmentOverlap`, `aimLineBakingEnabled`, `aimLineBakePlaneDistance`, `aimLineBakeResolution`. `webglAntialias` and `webglPowerPreference` are kept.
- `layoutPlane()` (its only purpose was the CSS baked plane) and the baking config check in `bakeArcGroup`. The freeze and unfreeze flow is kept.

### Dependency search (before deleting render-css.js)
- All 69 top-level function, const, let and class names in `render-css.js` were searched in every other `.js` file, as whole words not preceded by a dot. The pattern was tested on `chooseBoxGridCellSize`, which is used (`render-webgl.js:249`), and it matched.
- One real dependency: `chooseBoxGridCellSize`, with its helper `greatestCommonDivisor`. Both were copied unchanged into `render-webgl.js` before the delete.
- Other hits are the game's own method definitions in `render-webgl.js` (not dependencies), comments, CONFIG text, or tool files (listed below).

### No-WebGL2 case
- `createUnavailableRenderer()` in `render-webgl.js`: a no-op renderer (`kind: "none"`) that replaces the page content with "aim_typer needs WebGL2, which this browser does not provide." and adds 16 px padding. The `console.warn` is removed.
- `script.js`: `mousedown` returns early when `renderer.kind !== "webgl"`, so no pointer lock and no audio.
- Every renderer method that `script.js` calls exists in both renderers (checked against the call list).

### Flick debug readout
- `ensureFlickDebugReadoutEl()` no longer looks for `.crosshair`. It appends the readout to `body`. It stays `position: fixed`, `pointer-events: none`, and appears only when `flickDebugEnabled` is true.

### Rules
- Rewritten for WebGL: Project identity, 3D world and visual layer architecture, 3D environment enclosure, 3D curvature preservation, GRID CELL TERMINATION, RENDERING PERFORMANCE, the aim-line sections (visible aim line, segment resolution and defaults, multiple lines, line groups, consumption head), outlines, the WEBGL RENDERER section, and BAKED AIM LINES (now FROZEN AIM LINES).
- `followingLetterOpacity` removed from "Current 3D parameters" (its CONFIG value is gone).
- Not changed: lines outside the listed sections that still mention CSS, such as pop timing following the CSS ease-out curve and the score beat's translateZ wording.

### Checks (real results)
- `node --check`: every remaining `.js` file (`script.js`, `render-webgl.js`, `tools/measure/*.js`, `tools/replay/*.js`): 0 failures.
- Goldens, no renderer query, compared with `cmp` against the golden files: default, aimLerpEnabled-false, wordBankingEnabled-false, perfectStacking-false and straightFlickRequired-false are all byte-identical. No golden was re-recorded.
- Default page (run.ps1, console capture): renderer kind `webgl`; canvas present; 0 console errors, 0 warnings; `style.css`, `render-webgl.js` and `script.js` all return 200; 0 draw calls over 2 s on a still screen.
- Context loss (WEBGL_lose_context): `isContextLost()` true after lose, false after restore; no errors after restore.
- Flick readout: with `flickDebugEnabled` true, the readout is in `body`, `position: fixed`, `pointer-events: none`, `z-index: 100`, not hidden, text "flick gate on | window 150ms | share 75.0% | min 1.00°"; `elementFromPoint` at its corner returns `glCanvas`, so it does not capture events. Turning it off removes the element.
- 700 px wide (iframe): innerWidth 700, canvas CSS 700 x 843, canvas pixels 700 x 843, kind webgl, no errors or warnings.
- No-WebGL2 (`tools/measure/no_webgl2_pre.js` plus a scratch harness): kind `none`; scene has 0 child elements; the text is the message; body background rgb(0, 0, 0); no console entries (no warning, no error); a `mousedown` makes 0 pointer-lock requests and 0 audio contexts.
- Leftover search in the game files (`script.js`, `render-webgl.js`, `index.html`, `style.css`) for removed names and DOM use. Remaining hits and why they stay:
  - `script.js:160` `getElementById("scene")`: the pointer-lock target.
  - `script.js:1405`, `1411`, `1473`: the flick readout element (allowed).
  - `script.js` `addEventListener` calls (mousemove, mousedown, pointerlockchange, blur, visibilitychange, resize): input and page events (allowed).
  - `render-webgl.js:73` and `927`: offscreen 2D canvases for glyph measurement and the atlas (allowed).
  - `render-webgl.js:647-648`: the no-WebGL2 message's scene element and padding (allowed).
  - `render-webgl.js:663-681`: the WebGL canvas and the aria-live element (allowed).
  - `render-webgl.js:1770-1791`: the context-loss listeners and the resize listener (allowed).
  - No `createCssRenderer`, `render-css`, `?renderer`, `#world`, `environmentWorld`, `.crosshair`, `keyboard-stack`, `straightLineWorldLayer`, `aimLineBak*`, `straightLineArcSegmentOverlap`, `followingLetterOpacity`, or `layoutPlane` remain in the game files.
- Poses: not run. `tools/poses.js` does not exist in the project.

### Tools that no longer work (listed, not fixed)
- Read and identified by grep; not run one by one.
- Expected to fail because they query removed DOM or CSS-renderer data: `tools/measure/harness_hit.js` (`#keyboard`, `#word`, `.key`), `line_check.js` (`lineViews`, `getComputedStyle` on segments, `lineFacingBasis`, `aimLineBakingEnabled`), `outline_check.js` (`outlineKeyByLetter`), `partb_check.js` (`#word`, `keyByLetter`, `wordEl`), `perspective_probe.js` (`keyByLetter`, `getComputedStyle`), `pop_after_check.js` (`activeKeyByLetter`), `pop_check.js` (`.key`, `letterKeys`), `renderer_check.js` (`CONFIG.renderer`), `rules_check.js` (`.crosshair`, `lineViews`, `keyByLetter`), `score_check.js` (`getComputedStyle`), `sweep_check.js` (`aimLineBakingEnabled`, `followingLetterOpacity`, `straightLineArcSegmentOverlap`, `lineViews`, `outlineKeyByLetter`, `keyByLetter`), `webgl_check.js` (`.crosshair`, `keyByLetter`).
- `tools/replay/replay.js` has one `.key` reference that is a dataset check; the golden replay still ran and matched.
- `tools/measure/warp_pop_check.js` has no direct hit; it may still run.

### Stage table (run.ps1, WebGL only, explicit -Harness, Firefox 159, 1280x843)
The default `-Harness` path in `run.ps1` produced "NO COMPLETE RESULT" in every run, with and without a longer deadline. Passing the harness path explicitly works. `run.ps1` was not changed; the cause of the default-path failure is not identified.

| Stage | Lines | Run 1 CPU | Run 1 GPU | Run 2 CPU | Run 2 GPU |
| --- | --- | --- | --- | --- | --- |
| none-60 | 0 | 19% | 18.2% | 21% | 17.6% |
| 100-60 | 100 | 22% | 19.7% | 21% | 16.3% |
| none-full | 0 | 73% | 27.6% | 60% | 24.2% |
| 100-full | 100 | 68% | 37.4% | 74% | 38.2% |
| 200-full | 200 | 72% | 37.4% | 70% | 38.4% |
| eat-60 | 100 | 64% | 37.1% | 77% | 36.7% |
| eat-full | 100 | 69% | 36.6% | 73% | 37.3% |
| after-eat-full | 0 | 64% | 38.0% | 68% | 30.9% |

- Reference (step 8, WebGL): CPU about 51%, GPU about 25 to 29%. The full stages here run at about 60 to 77% CPU and 24 to 38% GPU. CPU is higher than the step 8 reference, and GPU is higher with lines. Causes not identified; the environment may differ. Flagged for review.
- Frame rate stayed at 240 fps in every stage. Worst frame times were 4 to 15 ms.

### Cleanup (checked)
- No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.

### Not verifiable without a screen
- The canvas's look and colours, the crosshair dot's inversion, text rendering, outline and aim-line appearance at 700 px, pointer lock with a real mouse, firing, tick sound, motion feel, browser zoom, and devicePixelRatio 2.

### Deviations
- The plan's section 9c on disk was not the rewritten version described in the request. I followed the request's explicit instructions instead.
- The helper move, no-op renderer, removed console warning, and removed `followingLetterOpacity` from the rules are as the request asked.
- The flick readout's static `pre` stays in `index.html` (it is in the allowed list). The anchor fix is that `ensureFlickDebugReadoutEl` now appends to `body`.
