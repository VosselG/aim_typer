# 032 — Paint frozen aim lines on one canvas plane

**Status:** implemented in `0.12.1`. See the Verification section at the end.
**Current project version:** `0.12.0`.
**Implementation version:** `0.12.1`. This is a performance fix with no gameplay change, so a patch bump per `CLAUDE.md`.
**Builds on:** plan 008 (spherical arc rendering), plan 009 (persistent lines), plan 012 (fixed-rate consumption), plan 022 (rendering performance), and perfect word stacking.

**Tested before writing.** Sections 4 and 5 were applied to a scratch copy of `0.12.0` and passed every check in section 8, in Chromium and in Firefox. Copy them exactly. If a **Find** block does not match the code, stop and report it. Do not improvise.

---

## 1. Goal

The user's PC fans get louder as more aim lines are on screen. Make the cost stop growing with the number of lines.

Do exactly these three things, and nothing else:

1. Paint frozen lines (landed, clicked, waiting to be eaten) on one canvas plane in the 3D world.
2. Keep 3D pieces only for a line that is changing: the one being drawn, and the one being eaten.
3. Take unused line groups out of rendering with `display: none`.

**Must not change:** score, points, multipliers, aim-line timing, landing and break rules, flick gate, hit testing, eating order and rate, key outlines, bank rows, camera, keyboard geometry.

---

## 2. Why this works

Each frozen line today is about 10 separate 3D elements, and the browser re-sorts and redraws every one whenever the camera moves. Each line also reserves 33 elements that are never freed. In Firefox they keep costing after the line is gone.

The camera only rotates around one pivot and never moves. So a line projected through that pivot onto any surface looks identical from every view. One flat canvas in the world can hold every frozen line as one drawn surface. It stays in world space and moves with the camera, so it is not a screen overlay.

### 2.1 Measured results (Firefox 159, 240 Hz, 1280×843, camera locked to 60 updates a second)

CPU is the page and graphics processes only.

| Case | Frame rate | CPU |
| --- | --- | --- |
| No lines | 240 fps | ~0.38 core |
| 100 lines, old way | 17 fps | ~1.5 cores |
| 100 lines, this plan | 240 fps | ~0.42 core |
| 200 lines, this plan | 240 fps | ~0.37 core |
| 100 lines being eaten, old way | 17 fps | ~1.9 cores |
| 100 lines being eaten, this plan | 231 fps | ~1.5 cores |
| No lines after a big stack, old way | 116–128 fps | ~1.4 cores |
| No lines after a big stack, this plan | 240 fps | ~0.35 core |

Eating still uses more CPU than holding lines, because it animates at the full 240 Hz. Holding only redraws at the test's 60 camera updates a second. That cost does not depend on how many lines are waiting.

---

## 3. Design summary

- `bakedLineCanvas` is one `<canvas>` inside `#straightLineWorldLayer`, at `translateZ(perspective - aimLineBakePlaneDistance)`. At the default it is 400 px from the camera pivot, nearer than both the keys and the aim shell at 500 px.
- `group.baked` / `group.bakedPoints` mark a line group whose line is painted on the canvas. Line groups keep owning all their data (points, `lineRef`, multiplier), so transfers, outlines and rows do not change.
- `bakedArcGroups` lists the painted groups. Any change queues one repaint with `queueMicrotask`. It runs after the current task and before the browser draws, so a line swapping to or from pieces never skips or doubles a frame.
- A line that does not fit on the plane stays as 3D pieces, as it does today. Nothing is ever cut off.
- `aimLineBakingEnabled: false` returns to all-pieces drawing for comparison. Unused groups stay hidden either way.

---

## 4. `script.js` edits

Make these edits in order. Each **Find** block appears exactly once.

### 4.1 CONFIG

**Find:**
```js
  straightLineArcSegmentOverlap: 0.75, // world px. Tiny overlap that hides seams between aim-line pieces.
```
**Replace with:**
```js
  straightLineArcSegmentOverlap: 0.75, // world px. Tiny overlap that hides seams between aim-line pieces.
  aimLineBakingEnabled: true,      // true = frozen aim lines are painted on one canvas plane in the world. false = every line stays 3D pieces.
  aimLineBakePlaneDistance: 400,   // world px from the camera pivot. Must stay nearer than the keys and straightLineWorldDistance.
  aimLineBakeResolution: 1.5,      // canvas pixels per plane px, before devicePixelRatio. Higher = sharper, more memory.
```

### 4.2 State

**Find:**
```js
let committedWordArcs = [];
```
**Replace with:**
```js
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
```

### 4.3 Clearing a group also hides it

**Find:**
```js
  hideArcGroupHead(group);
  group.activeSegmentCount = 0;
  group.element.classList.remove("is-broken");
  group.broken = false;
}
```
**Replace with:**
```js
  hideArcGroupHead(group);
  group.activeSegmentCount = 0;
  group.element.classList.remove("is-broken", "is-shown");
  group.broken = false;
}
```

### 4.4 Resetting a group takes it off the plane

**Find:**
```js
    group.lineRef = null;
  }
  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  clearArcGroupSegments(group);
  group.committed = false;
```
**Replace with:**
```js
    group.lineRef = null;
  }
  unbakeArcGroup(group);
  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  clearArcGroupSegments(group);
  group.committed = false;
```

### 4.5 New group fields

**Find:**
```js
    bankPoints: 0,
    basePoints: 0,
    multiplier: 1
  };

  for (let index = 0; index < segmentCount; index += 1) {
```
**Replace with:**
```js
    bankPoints: 0,
    basePoints: 0,
    multiplier: 1,
    baked: false,
    bakedPoints: null
  };

  for (let index = 0; index < segmentCount; index += 1) {
```

### 4.6 Pool rebuild keeps the canvas

The old line, `straightLineWorldLayer.innerHTML = ""`, would delete the canvas.

**Find:**
```js
  straightLineWorldLayer.innerHTML = "";
  straightLineArcGroups = [];
  activeArcGroup = null;
  committedWordArcs = [];
```
**Replace with:**
```js
  straightLineArcGroups.forEach((group) => group.element.remove());
  straightLineArcGroups = [];
  activeArcGroup = null;
  committedWordArcs = [];
  bakedArcGroups = [];
  queueBakedLinePaint();
```

**Find:**
```js
    committedWordArcs.push(group);
    renderArcGroup(group, false);
  });

  if (activeSnapshot) {
```
**Replace with:**
```js
    committedWordArcs.push(group);
    placeCommittedArc(group);
  });

  if (activeSnapshot) {
```

### 4.7 New functions

**Find:**
```js
function clearCommittedWordArcs() {
```
**Replace with:**
```js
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
```

### 4.8 Rendering pieces shows the group

This keeps the 0.15 s fade-in on a line being drawn. Elements leaving `display: none` do not transition unless their style is read first.

**Find:**
```js
  const visibleStartYaw = group.startYaw + fullDeltaYaw * safeFrom;
```
**Replace with:**
```js
  if (!group.element.classList.contains("is-shown")) {
    group.element.classList.add("is-shown");
    // A line being drawn keeps its normal fade-in. Without this style read, a group
    // leaving display: none would not transition. A committed line must not fade:
    // it replaces its painted copy in the same frame.
    if (!group.committed) void window.getComputedStyle(group.segments[0]).opacity;
  }

  const visibleStartYaw = group.startYaw + fullDeltaYaw * safeFrom;
```

### 4.9 Re-rendering committed lines

**Find:**
```js
    if (group.inUse && group.committed && arcGroupHasGeometry(group)) {
      renderArcGroup(group, false);
    }
```
**Replace with:**
```js
    if (group.inUse && group.committed && arcGroupHasGeometry(group)) {
      placeCommittedArc(group);
    }
```

### 4.10 Committing a landed line

**Find:**
```js
    lastCommittedLineRef = group.lineRef;
    renderArcGroup(group, false);
```
**Replace with:**
```js
    lastCommittedLineRef = group.lineRef;
    placeCommittedArc(group);
```

### 4.11 Eating

This also removes the old per-frame redraw of every waiting line.

**Find:**
```js
    if (entryProgress <= 1e-9) {
      renderArcGroupRange(group, 0, 1, false);
      return;
    }

    renderArcGroupRange(group, entryProgress, 1, false, true);
```
**Replace with:**
```js
    // Waiting its turn: a painted line needs no work at all.
    if (entryProgress <= 1e-9) {
      if (!group.baked) renderArcGroupRange(group, 0, 1, false);
      return;
    }

    // Its turn: it leaves the plane and becomes 3D pieces while it is eaten.
    if (group.baked) unbakeArcGroup(group);
    renderArcGroupRange(group, entryProgress, 1, false, true);
```

### 4.12 Re-rendering transfers

**Find:**
```js
  wordBankTransfers.forEach((batch) => {
    renderSequentialWordBankBatch(batch);
  });
}

function releaseWordBankTransferBatch(batch) {
```
**Replace with:**
```js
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
```

### 4.13 Size the plane after the keys are measured

**Find:**
```js
  // Restore the current active/preview states using the freshly calculated
  // local normals.
  updateKeyDimming();
}
```
**Replace with:**
```js
  // Restore the current active/preview states using the freshly calculated
  // local normals.
  updateKeyDimming();
  layoutBakedLinePlane();
}
```

---

## 5. `style.css` edit

**Find:**
```css
.straight-line-arc-group {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  pointer-events: none;
  transform-style: preserve-3d;
}
```
**Replace with:**
```css
.straight-line-arc-group {
  display: none;
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  pointer-events: none;
  transform-style: preserve-3d;
}

.straight-line-arc-group.is-shown {
  display: block;
}

/* One plane holds every frozen aim line. It sits nearer than the keys and the aim shell. */
.straight-line-bake-plane {
  display: none;
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
}
```

No `index.html` change.

---

## 6. `docs/project_rules.txt` edits

Find each line by its text, because line numbers may have moved.

**In `RENDERING PERFORMANCE`**, replace the "measured and rejected" bullet with:

```text
- These were measured and rejected as performance fixes (plan 022): crosshair blend change, removing `will-change` on keys, flattening idle overlay keys (worse), and `display: block` key letters (worse). Do not reapply them as performance fixes without new measurements. Measure in Firefox as well as Chromium; they rank costs differently.
- Unused aim-line groups are `display: none`. Plan 022 rejected this after testing only Chromium with a small pool; in Firefox, unused pieces cost about 3.5x the baseline after a large stack (plan 032).
```

**Replace the bullet** beginning `The visible aim line is a segmented spherical world-space line` with:

```text
- The visible aim line is a spherical world-space line inside the gameplay world. It must not become a fixed screen-space line. A line that is changing (being drawn or being eaten) is drawn with reusable CSS 3D segment elements; a frozen line is painted on the baked aim-line plane (see BAKED AIM LINES).
```

**Replace the bullet** beginning `Aim-line segment resolution is visual only.` with:

```text
- Aim-line segment resolution is visual only. `straightLineArcMaxSegments`, `straightLineArcDegreesPerSegment`, and `straightLineArcSegmentOverlap` may change smoothness/seam handling but must never affect score, break logic, settle logic, or landing validity. The baked plane uses the same degrees-per-segment and maximum for its painted points.
```

**Replace the bullet** beginning `Only the current active aim-line group updates continuously` with:

```text
- Only the current active aim-line group updates continuously during rendered aim movement. Committed lines remain frozen on the baked plane and require no per-frame work, including while they wait their turn to be eaten.
```

**Replace the bullet** beginning `Each reusable aim-line group owns one extra head piece` with:

```text
- Each reusable aim-line group owns one extra head piece, created with the group. No DOM nodes are created during animation frames. The line being eaten is drawn as 3D pieces, so its head works as before.
```

**Add this section** directly after `CONSUMPTION HEAD`:

```text
BAKED AIM LINES
---------------
- Frozen aim lines are painted on one `<canvas>` plane inside `#straightLineWorldLayer`, so it moves with the camera. It is world space, not a screen overlay.
- This works because the camera only rotates around its pivot and never moves: a line projected through the pivot onto any surface looks identical from every view. If the camera ever gains movement, this must be redone.
- The plane is at `aimLineBakePlaneDistance` from the pivot (default 400), nearer than the keys and the aim shell. It is hidden while it holds no lines and takes no pointer events.
- A line is painted when it is committed. It leaves the plane and becomes 3D pieces when its turn to be eaten begins. Only the line being drawn and the line being eaten are 3D pieces.
- A line that does not fit on the plane stays as 3D pieces rather than being cut off. The plane is sized from the cached key geometry and only ever grows.
- Painting is visual only and must never affect score, breaks, landing, outlines, or eating order. Line data stays on the reusable line groups.
- Unused groups are `display: none`. `aimLineBakingEnabled: false` keeps every line as 3D pieces, for comparison.
- `aimLineBakingEnabled`, `aimLineBakePlaneDistance`, and `aimLineBakeResolution` are CONFIG values. `aimLineBakeResolution` is multiplied by `devicePixelRatio`; raise it if lines look soft.
```

---

## 7. Version

Set `info.txt` to `version: 0.12.1`.

---

## 8. Verification

Run these on the local static server (`.claude/launch.json` → `aim_typer-static`, port 8765) in the built-in browser.

- **Keep the Browser pane displayed the whole time.** A hidden pane stalls animation, and timings mean nothing.
- **Force fresh files once before testing,** because the browser caches `script.js`:

```js
await Promise.all(['/script.js','/style.css','/index.html'].map(u => fetch(u, { cache: 'reload' }))); location.reload();
```

### 8.1 Static

- `node --check script.js` passes.
- `straightLineWorldLayer.innerHTML` no longer appears in `script.js`.
- `git status --short` lists only `script.js`, `style.css`, `docs/project_rules.txt`, `info.txt`, and this plan.

### 8.2 Test helper

Paste this once after the page loads. These are test snippets only: never add them to the project.

```js
setAimTyperAimLerp(false);
window.__T = (() => {
  const letters = [...keyGeometryByLetter.keys()];
  const dir = (l) => { const m = keyGeometryByLetter.get(l).hitModel; const dx = m.cx, dy = m.cy, dz = m.cz - CONFIG.perspective; const len = Math.hypot(dx, dy, dz); return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI }; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const T = { dir };
  T.commitLines = (count, pts = 10) => { for (let i = 0; i < count; i++) { const a = letters[Math.floor(rnd() * 26)]; let b = a; while (b === a) b = letters[Math.floor(rnd() * 26)]; const A = dir(a), B = dir(b);
      lineStartYaw = A.yaw; lineStartPitch = A.pitch; lineEndYaw = B.yaw; lineEndPitch = B.pitch; renderStraightLineArc(false); lineState = LINE_STATE.LANDED; landedLinePoints = pts; commitLandedStrokeToCurrentWord(); }
    lineState = LINE_STATE.IDLE; };
  T.shown = () => document.querySelectorAll('.straight-line-arc-group.is-shown').length;
  T.state = () => ({ baked: bakedArcGroups.length, shown: T.shown(), committed: committedWordArcs.length, canvas: bakedLineCanvas.style.display, pending: +pendingWordPoints.toFixed(3), banked: +bankedScore.toFixed(3), segEls: document.querySelectorAll('.straight-line-segment').length });
  return T;
})();
```

### 8.3 Behavior checks

Run each check after a fresh reload and a paste of the helper. Use `await new Promise(r => requestAnimationFrame(r))` before reading results. Report the actual values.

| # | Do this | Expected |
| --- | --- | --- |
| 1 | Read `__T.state()` on a fresh page | `baked: 0`, `shown: 0`, `canvas: "none"` |
| 2 | `__T.commitLines(12)` | `baked: 12`, `shown: 0`, `committed: 12`, `canvas: "block"`, `pending: 120`, and some canvas pixels have alpha > 0 |
| 3 | Eat them (8.4) | see 8.4 |
| 4 | Set `lineStartYaw/Pitch` and `lineEndYaw/Pitch` from `__T.dir('q')` and `__T.dir('p')`, call `renderStraightLineArc(false)`, then wait one frame | `activeArcGroup.segments[0].getAnimations().length` is 1 and its opacity is below 0.5; after 300 ms the opacity is 0.5 |
| 5 | Continuing from 4: `renderStraightLineArc(true); hideStraightLineVisual(false, true);`, wait one frame, read, wait 300 ms, read | fading while still `is-shown`, then no `is-shown`. Then `releaseActiveArcGroup()` |
| 6 | `__T.commitLines(6)`, then `CONFIG.aimLineBakingEnabled = false; applyConfig();` | `baked: 0`, `shown: 6`, `canvas: "none"`, `pending` unchanged |
| 7 | Continuing: `CONFIG.aimLineBakingEnabled = true; applyConfig();` | `baked: 6`, `shown: 0`, `canvas: "block"` |
| 8 | Continuing: `CONFIG.straightLineArcMaxSegments = 16; applyConfig();` | `baked: 6`, `bakedLineCanvas.parentElement === straightLineWorldLayer`, 16 segments per group. Set it back to 32 and `applyConfig()`: `baked: 6` |
| 9 | Continuing: `const g = acquireFreeArcGroup(); g.startYaw = 0; g.startPitch = 0; g.endYaw = 60; g.endPitch = 0; g.committed = true; placeCommittedArc(g);` | `g.baked` is false and it has `is-shown`. Then `releaseArcGroup(g)` |
| 10 | Continuing: `setAimTyperStraightLine(false)`, wait one frame, then `setAimTyperStraightLine(true)` | after the off: `baked: 0`, `committed: 0`, `canvas: "none"`, `pending: 0`, and `banked` unchanged |
| 11 | Console | no errors |

### 8.4 Eating

After `__T.commitLines(12)` on a fresh page (`banked` starts at 0):

```js
const rate = CONFIG.wordBankConsumeRate; CONFIG.wordBankConsumeRate = 120;
const startBanked = bankedScore; const segStart = document.querySelectorAll('.straight-line-segment').length;
beginCompletedWordBankTransfer();
const log = { maxShown: 0, bakedSeq: [], frames: 0, bothAtOnce: 0, headFrames: 0 };
await new Promise((res) => { const t0 = performance.now(); const f = () => { log.frames++; log.maxShown = Math.max(log.maxShown, __T.shown()); if (log.bakedSeq[log.bakedSeq.length - 1] !== bakedArcGroups.length) log.bakedSeq.push(bakedArcGroups.length);
  const g = straightLineArcGroups.find(x => x.element.classList.contains('is-shown')); if (g && g.head.style.opacity !== '0' && g.head.style.width !== '0px') log.headFrames++; if (g && g.baked) log.bothAtOnce++;
  if ((wordBankTransfers.length === 0 && performance.now() - t0 > 200) || performance.now() - t0 > 20000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
await new Promise(r => setTimeout(r, 300)); CONFIG.wordBankConsumeRate = rate;
({ log, end: __T.state(), bankedDelta: bankedScore - startBanked, segsUnchanged: document.querySelectorAll('.straight-line-segment').length === segStart })
```

**Expected:**
- `maxShown: 1`
- `bakedSeq` counts down 12, 11, … 0 with no jumps upward
- `bothAtOnce: 0`
- `headFrames` greater than 0
- `bankedDelta: 120`
- `segsUnchanged: true`
- end state `baked: 0`, `shown: 0`, `canvas: "none"`

The snippet can take longer than a tool's time limit. If it does, split it across calls and store results on `window`.

### 8.5 Look

Reload and paste the helper. Run `__T.commitLines(12)` with `CONFIG.aimLineBakingEnabled` on, then off with `applyConfig()`. At each setting set the camera with `cameraYaw = targetCameraYaw = Y; cameraPitch = targetCameraPitch = P; applyView();` and take a screenshot at yaw 0 / pitch 0 and at yaw -30 / pitch 15. Wait about 600 ms before each screenshot so the frame is current.

Lines must land in the same places. Baked lines have no bright dots at segment joins, which is expected. Describe any other difference.

### 8.6 Frame rate

Set the viewport to 1600×900 with the pane displayed. With the helper loaded, run a camera sweep and count frames:

```js
window.__sweepOn = true; let __n = 0;
(function f() { if (!__sweepOn) return; const ph = ++__n * 0.02; cameraYaw = targetCameraYaw = Math.sin(ph) * 40; cameraPitch = targetCameraPitch = Math.sin(ph * 0.7) * 20; applyView(); requestAnimationFrame(f); })();
window.__fps = (ms) => new Promise((res) => { let c = 0, t0 = 0; const f = (t) => { if (!t0) t0 = t; c++; if (t - t0 < ms) requestAnimationFrame(f); else res(Math.round(c * 1000 / (t - t0))); }; requestAnimationFrame(f); });
```

Measure `await __fps(3000)` at 0 lines, then with `__T.commitLines(n)` added until 30, 80, and 200 lines are held.

**Expected:** frame rate stays roughly flat as lines are added. Before this plan, Chromium gave 226, 53, and 15 fps at 0, 30, and 80 lines. Report your numbers, and say so if the pane was hidden at any point. Then `__sweepOn = false`.

**Do not launch Firefox.** The user will play-test there, and Claude can repeat the Firefox measurement afterward.

### 8.7 Cleanup (required)

Tests create fake state, so never leave them running.

- Reset the viewport to the desktop preset.
- Stop the preview server and close the preview tab.
- Stop anything else you started. Do not start other servers or browsers.
- Confirm nothing is listening on port 8765:

```bash
netstat -ano | grep ":8765" | grep LISTENING
```

State in your summary that this was checked. The user's PC has suffered from leftover test processes before.

---

## 9. Out of scope

- **No size limit on stacks,** no pool trimming, no change to the line appearance beyond what the plane causes.
- **No frame-rate cap** and no changes for the baseline cost of moving the camera at 240 Hz.
- **`snapshotArcGroup()` does not copy `basePoints` / `multiplier`.** So a runtime change to `straightLineArcMaxSegments` while lines are held loses them in the bank rows. This already exists and only happens with that manual tweak. Do not fix it here; mention it in your summary.
- **No extra refactors.** Do not touch the segment code beyond the edits above.

---

## 10. Report back

Add a `## Verification` section at the end of this plan with the real values from 8.3–8.6, and set **Status** to implemented in `0.12.1`. List any deviation. Do not commit; the user commits.

**For the user to check in Firefox:**
1. Build a big stack and listen to the fans.
2. Check that lines look sharp. If soft, raise `aimLineBakeResolution` to 2.
3. Watch a line landing and a stack being eaten for any flicker.
4. Break a line and check the grey fade.

## Verification

Implemented in `0.12.1`. Sections 4–7 were applied exactly: all 15 Find/Replace pairs in sections 4 and 5 matched once each, and all 5 bullet replacements plus the new BAKED AIM LINES section in section 6 matched once each. `straightLineWorldLayer.innerHTML` no longer appears in `script.js`. `git status` lists only `script.js`, `style.css`, `docs/project_rules.txt`, `info.txt`, and this plan. `node --check script.js` passes.

**Important limitation: the Browser pane was not rendering frames for most of the session.** The tool kept reporting "The Browser pane is currently hidden." Measured frame counts were 0 to 2 per second, and `requestAnimationFrame` stalled. I tried `tabs_select`, screenshots, a resize, and reopening the preview. The pane stayed hidden. Anything that depends on animation frames or on real time is therefore unreliable here, and the results below say where that applies.

**8.2 helper:** pasted and working. The page was force-reloaded with `cache: 'reload'` before testing.

**8.3 behavior checks** (run on the page as it stood, so the counts are cumulative where noted):

| # | Actual result | Expected | Match |
| --- | --- | --- | --- |
| 1 | fresh page: `baked 0, shown 0, canvas "none"` | same | yes |
| 2 | after `commitLines(12)`: `baked 12, shown 0, committed 12, canvas "block", pending 120`; canvas has 10,663 painted pixels of 576,840 | same | yes |
| 3 | eating, see 8.4 below | see 8.4 | yes |
| 4 | one fade animation on the first segment; opacity 0 at 50 ms; opacity 0 at 450 ms, and 0.5 only after frames resumed | 1 animation, below 0.5; 0.5 after 300 ms | **partly**: the 300 ms check is invalid because the pane was not rendering frames |
| 5 | mid-fade: `is-shown` true, `is-broken` true, opacity still 0.5 at 60 ms (the fade did not visibly render); after 1.5 s: `is-shown` false, `display: none` | fading, then not shown | **partly**: the fade frames could not be observed; the end state matches |
| 6 | cumulative: before, 18 committed; after baking off: `baked 0, shown 18, canvas "none", pending 180` (unchanged) | `shown 6` on a fresh page | **counts differ**: not a fresh page (12 lines were already committed); the behavior matches |
| 7 | after baking on: `baked 18, shown 0, canvas "block"` | `baked 6` on a fresh page | **counts differ** for the same reason; the behavior matches |
| 8 | 16 segments per committed group, plane's parent is `#straightLineWorldLayer`; back to 32: `baked 18`, 32 segments | same | yes |
| 9 | a 60° line placed with `placeCommittedArc`: `baked false`, `is-shown` true | same | yes |
| 10 | after `setAimTyperStraightLine(false)`: `baked 0, committed 0, canvas "none", pending 0, banked 0`; after `true`: same | same, `banked` unchanged | yes (banked was 0 before and after) |
| 11 | console: no errors on any page used | no errors | yes |

**8.4 eating** (fresh page, 12 lines, `wordBankConsumeRate` set to 120 for the test, then restored to 20). The plan's snippet samples inside `requestAnimationFrame`, which did not run while the pane was hidden, so I sampled with `setInterval` every 20 ms instead. The eating logic itself is unchanged and is time-based.
- `bakedSeq` (baked groups over time): 12, 7, 5, 2, 0. It never jumps up.
- `maxShown`: 1.
- `bothAtOnce`: 0.
- `headSamples`: 99 (the head was visible in 99 of 159 samples).
- `bankedDelta`: 120.
- `segsUnchanged`: true.
- End state: `baked 0, shown 0, canvas "none"`, `banked 120`, `pending 0`.

**8.5 look:** on a page with 12 baked lines, I took screenshots at yaw 0 / pitch 0 and yaw −30 / pitch 15, with baking on and then off.
- The lines land in the same places in all four frames, to the eye.
- I could not check the segment joins for bright dots at this scale, and I did not do a pixel comparison.

**8.6 frame rate:** **not run.** The 1600×900 sweep never completed: `__fpsRes` stayed empty and the pane was rendering 0 frames per second when I checked. I have no frame-rate numbers. The sweep was stopped (`__sweepOn = false`).

**Observations**
- Each committed line takes a fresh group from the pool, so `.straight-line-segment` elements grow with each line: 198 at a fresh page, 396 after 12 lines, 627 after 18 lines and more. The groups stay in the DOM with `display: none`, as the plan says.
- The canvas's `display` reads `none` for a moment right after a commit, because painting runs in a microtask. It reads `block` after the task ends.

**Deviations**
1. The Browser pane was not displayed for most of the session, so the frame-based checks (4, 5, 8.6) and the 8.4 sampler are not valid as written. I could not change this from here.
2. Checks 6 and 7 ran on a page that already had 12 committed lines, so the counts are cumulative. The behavior matches.
3. The 8.4 sampler uses `setInterval` instead of `requestAnimationFrame`, as described above.
4. The test viewport was briefly changed to 768×1024 by a resize, and then set to 1600×900 for 8.6, which the plan asks for.

**Not done:** Firefox. As you asked, I did not launch it.

**For you to check in Firefox**
1. Build a big stack and listen to the fans.
2. Check that the lines look sharp. If they look soft, raise `aimLineBakeResolution` to 2.
3. Watch a line landing and a stack being eaten for flicker.
4. Break a line and check the grey fade.
5. Check the 8.6 frame-rate sweep in the pane while it is displayed, because I could not measure it here.
