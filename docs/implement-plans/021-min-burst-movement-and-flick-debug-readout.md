# 021 — Minimum burst movement and flick debug readout

**Status:** implemented for aim_typer `0.5.0`. This document is the implementation record.
**Current project version:** `0.5.0`.
**Implementation version:** `0.5.0` — minimum burst movement, debug readout, and the related docs/version update.
**Builds on:** `0.4.1`, where plan 019's burst-shape gate and plan 020's pointer-lock removal are implemented.
**Supersedes:** only plan 019's view-degree **speed floor**. The 150 ms window, 0.75 share rule, sample-count guard, target-entry final, visibility/landing behavior, and same-key exemption remain.

---

## 1. Goal

Make three requested changes, and nothing else:

1. Replace the speed floor with a plain **minimum burst movement** in view degrees.
2. Add a plain-text **debug readout** of the last five flick-gate strokes, off by default.
3. Update the project rules, plan 019's status note, and the implementation version.

The shape rule itself does not change:

- fastest raw window: `straightLineFlickBurstWindowMs: 150`
- required share inside that window: `straightLineFlickBurstRatio: 0.75`

The minimum is only a tiny-nudge filter. Fast versus slow is still decided by the share rule.

---

## 2. Why

The current speed floor is:

```text
burstViewSpeed = (maxWindowRawDistance * mouseSensitivity) / 0.150
```

The fixed 150 ms denominator makes `straightLineFlickBurstSpeed: 30` behave as a minimum movement of:

```text
30 deg/s * 0.150 s = 4.5 view degrees
```

That means a fast, short hop can fail even when it is a genuine flick. Reported simulated-input evidence at `mouseSensitivity: 0.1`:

| Input | Share | Current speed | Current result |
| --- | --- | --- | --- |
| 3.5° hop in 60 ms | 100% | 23 | FAIL |
| single 4.4° event | 100% | 29.3 | FAIL |
| 4.5° hop in 60 ms | 100% | 30 | PASS |
| single 4.6° event | 100% | 30.7 | PASS |

Adjacent keys are about 8° apart center-to-center, but a hop that starts near the shared edge can be only 1–3°. Those hops fail even when the hand movement is very fast. That is the near-key streak break the user wants fixed.

The current code also has these problems:

- **A. Zero cannot disable the floor.** `rawBurstSpeed()` returns `30` for any value that is not finite or is `<= 0`, so setting the config to `0` still leaves a 30 deg/s floor.
- **B. The name is misleading.** The value is used as a movement floor after multiplying by the fixed window, not as a speed over the movement's real duration.
- **C. The player cannot tune what they cannot see.** Mouse movement has no on-screen degree readout.

The requested fix is to compare the threshold directly against burst movement in view degrees. A 1° minimum rejects a 0.8° nudge while allowing a 1.5° hop. The share rule still rejects a slow 15° drag.

---

## 3. Source-of-truth audit: prompt versus code

The prompt's description matches the committed `0.4.1` code. No functional contradiction was found.

The current names and sites are:

- `CONFIG.straightLineFlickBurstWindowMs` (`150`), `CONFIG.straightLineFlickBurstRatio` (`0.75`), `CONFIG.straightLineFlickBurstSpeed` (`30`), and `CONFIG.straightLineFlickRequired` (`true`) in `script.js`.
- `rawBurstWindowMs()`, `rawBurstRatio()`, `rawBurstSpeed()`, and `rawSensitivity()`.
- `lineRawBurstViewSpeed` in the raw-gate state, reset in `resetRawFlickGate()`, and written by `recordRawFlickMovement()`.
- `rawFlickEligible()` is shared by `updateRawFlickGateForTracking()` and `evaluateRawFlickGateAtTargetEntry()`.
- Running qualification has the `lineRawSampleCount >= 2` guard in both `recordRawFlickMovement()` and `updateRawFlickGateForTracking()`. The final check has no sample-count guard, which is what allows a genuine one-event jump to pass at target entry.
- `lineRawMaxWindowDistance` is the largest trailing-window distance; `lineRawBurstRatio` is that distance divided by `lineRawTotalDistance`.
- `isSameKeyStay(letter)` is evaluated in `fireAtCrosshair()` as the local `stayedOnSameKey`; it is not a line gate event.
- There is no `flickDebugEnabled`, no debug readout element, no debug history, and no `straightLineFlickMinBurstDegrees`.

Clarifications rather than disagreements:

- `rawBurstSpeed()` uses `if (!Number.isFinite(numeric) || numeric <= 0) return 30;`, which is equivalent to the prompt's `numeric > 0 ? numeric : 30`.
- The prompt's 10 px/degree, 47 px, and 8° figures are evidence about feel, not constants in the code. The plan uses only the actual converted view-degree amounts in tests.
- The prompt calls the current field a speed. The implementation plan renames it to say it is a movement.
- The prompt says the final check may accept a single event. That is true in the current code and is preserved.

No code was changed during this audit; this plan is the only artifact.

---

## 4. Exact new gate definition

### 4.1 Raw shape window remains unchanged

Keep the existing raw sample pipeline in `recordRawFlickMovement()`:

- samples are appended while the raw gate is active;
- timestamps are monotonic;
- the sampling container remains bounded/head-indexed;
- `lineRawTotalDistance`, `lineRawWindowDistance`, and `lineRawMaxWindowDistance` keep their current meanings;
- `lineRawBurstRatio = lineRawMaxWindowDistance / lineRawTotalDistance`;
- the window is still `150` ms and the required share is still `0.75`.

Do not change the share rule. Do not use raw mouse units as a threshold.

### 4.2 Burst movement in view degrees

Replace the fixed-window speed calculation with:

```js
lineRawBurstViewDegrees = lineRawMaxWindowDistance * rawSensitivity();
```

`rawSensitivity()` keeps its current meaning: `CONFIG.mouseSensitivity`, with `0` for a missing/invalid/non-positive value.

This is the movement inside the fastest burst window, converted by the same `mouseSensitivity` used by the camera. It is not divided by 150 ms and is not a speed.

### 4.3 Minimum burst movement

Add:

```js
straightLineFlickMinBurstDegrees: 1
```

Validation in `rawBurstMinDegrees()`:

```js
function rawBurstMinDegrees() {
  const value = CONFIG.straightLineFlickMinBurstDegrees;
  if (typeof value !== "number") return 1;
  if (!Number.isFinite(value) || value < 0) return 1;
  return value;
}
```

Rules:

- `0` is valid and disables the minimum.
- A negative number, `NaN`, `Infinity`, `null`, a string (including `"0"`), a boolean, an array, an object, or any other non-number value falls back to `1`.
- The minimum has no upper clamp; it is a tuning value in view degrees.

Eligibility becomes:

```js
function rawFlickEligible() {
  return (
    lineRawTotalDistance > 0 &&
    lineRawBurstRatio >= rawBurstRatio() &&
    lineRawBurstViewDegrees >= rawBurstMinDegrees()
  );
}
```

The `lineRawTotalDistance > 0` check remains so an empty window cannot pass on a zero minimum.

### 4.4 Same two application points

The condition is applied in exactly the current two places:

1. **Running:** `updateRawFlickGateForTracking()` calls `rawFlickEligible()` after the `lineRawSampleCount >= 2` guard. A line that qualified and later falls below the gate breaks through `failRawFlickGate("raw-flick-drop", lineRawWasVisible)`.
2. **Final:** `evaluateRawFlickGateAtTargetEntry()` calls `rawFlickEligible()` without a sample-count guard. A single big event can still pass at target entry.

`recordRawFlickMovement()` may continue to set `lineRawQualified` when the two-sample guard and `rawFlickEligible()` pass. It does not need to change its guard.

### 4.5 Removed speed calculation and names

Remove completely, with no alias and no migration:

- `CONFIG.straightLineFlickBurstSpeed`
- `rawBurstSpeed()`
- `lineRawBurstViewSpeed`
- the `lineRawBurstViewSpeed = lineRawMaxWindowDistance * rawSensitivity() / (windowMs / 1000)` assignment

Rename:

| Old | New |
| --- | --- |
| `rawBurstSpeed()` | `rawBurstMinDegrees()` |
| `lineRawBurstViewSpeed` | `lineRawBurstViewDegrees` |

Update every reference, including:

- `resetRawFlickGate()`
- `recordRawFlickMovement()`
- `rawFlickEligible()`
- any debug code added by this plan
- docs, tests, and plan text

`lineRawBurstRatio`, `lineRawMaxWindowDistance`, `lineRawTotalDistance`, `lineRawSampleCount`, `lineRawSamples`, `lineRawWindowStartIndex`, and `lineRawWindowDistance` keep their names.

### 4.6 What the new threshold means

- A **0.8°** burst fails at the default minimum of `1`.
- A **1.5°** burst passes at the default and at `0`.
- A **4.4°** single event passes at the default and at `0`; the final check allows it.
- A **fast 15°** flick passes.
- A **slow 15° drag over 1000 ms** still fails the share rule, even with the minimum at `0`.
- A **tiny twitch, pause, then flick** passes if the flick dominates the fastest window.
- A **fast flick followed by a small slow correction** passes if the correction does not pull the share below `0.75`.

The minimum is not a speed test. Do not add a duration denominator back into the gate.

### 4.7 Exact CONFIG block

After implementation, the relevant `CONFIG` lines should read:

```js
straightLineFlickRequired: true, // true = enforce the raw physical flick gate. false = no flick gate.
straightLineFlickBurstWindowMs: 150, // ms. Fastest raw movement window used for the burst shape.
straightLineFlickBurstRatio: 0.75,   // 0-1. Fraction of total raw distance required inside the fastest window.
straightLineFlickMinBurstDegrees: 1, // view degrees. Minimum movement inside the fastest window; 0 disables it.
flickDebugEnabled: false,            // true = show the last five flick strokes; false = no debug work or history.
straightLineMinStep: 0.01,           // minimum rendered angular movement (degrees) to count.
```

`straightLineFlickBurstSpeed` must not remain anywhere in `CONFIG`.

---

## 5. Debug readout design

### 5.1 Element and placement

Add one static element to `index.html`, after the closing `</main>` and before `<div id="confettiScreen"...>`:

```html
<pre id="flickDebugReadout" class="flick-debug-readout" aria-hidden="true" hidden></pre>
```

It is a **body-level sibling** of `#scene`, not a descendant of `#scene`, `.world`, `#keyboard`, or any keyboard layer. That is the safety boundary:

- It is outside the CSS 3D perspective world.
- It cannot affect keyboard perspective, curvature, or transforms.
- It is outside all key layers and hit-testing flow.
- `pointer-events: none` means `document.elementFromPoint()` and clicks ignore it.
- `position: fixed` keeps it out of layout and away from pointer lock.
- It has no effect on the existing stacking order inside `#world`.

The static shell exists so the enabled readout has a deterministic body-level placement. On the first `applyConfig()`, resolve it with `document.getElementById("flickDebugReadout")` before deciding what to do. `applyConfig()` handles the off state once:

- If `flickDebugEnabled` is false, it removes the resolved static shell and clears history. After initialization no readout element and no debug history exist, and no further debug work is done.
- If debug is enabled, it keeps the shell (or recreates the same `<pre>` at the same body position if it was previously removed) and shows it.
- This is one-time configuration work, not per-frame work. No node is created during an animation frame. When debug is off after initialization, there is no readout node at all.

### 5.2 CSS

Add to `style.css`:

```css
.flick-debug-readout {
  position: fixed;
  top: 12px;
  left: 12px;
  z-index: 100;
  margin: 0;
  padding: 0;
  color: #666;
  font-family: var(--font-family);
  font-size: 11px;
  font-weight: 400;
  line-height: 1.45;
  white-space: pre;
  pointer-events: none;
  user-select: none;
}

.flick-debug-readout[hidden] {
  display: none;
}
```

This follows the visual rules:

- black background, no box, no border, no glow, no outline, no shadow, no rounded styling;
- low-contrast plain text (`#666`);
- project font via `var(--font-family)`;
- small (`11px`);
- fixed in the top-left screen corner;
- pointer-events none;
- outside the 3D world and key layers.

`z-index: 100` sits above the scene but below the existing confetti layer (`5000`) and crosshair (`9999`). It never competes inside the 3D world.

### 5.3 Readout state

Add near the line state:

```js
const FLICK_DEBUG_MAX_STROKES = 5;
let flickDebugReadoutEl = null;
let flickDebugEntries = [];
```

Each entry is a plain snapshot:

```js
{
  outcome,             // "PASS" | "FAIL shape" | "FAIL too small" | "DROP" | "STAY"
  share,               // 0-1
  burstDegrees,        // lineRawBurstViewDegrees at the event
  totalDegrees,        // lineRawTotalDistance * rawSensitivity()
  sampleCount          // lineRawSampleCount
}
```

The history is newest first via `unshift`, capped at five with `length = 5`. Do not reset it per stroke. Clear it only when debug is disabled or the flick gate is disabled.

### 5.4 When it updates

Update **only** at these gate events:

1. **Final pass** in `evaluateRawFlickGateAtTargetEntry()`.
2. **Final fail** in `evaluateRawFlickGateAtTargetEntry()` through `failRawFlickGate("raw-flick", ...)`.
3. **Running drop** in `updateRawFlickGateForTracking()` through `failRawFlickGate("raw-flick-drop", ...)`.
4. **Same-key stay** in `fireAtCrosshair()` when `stayedOnSameKey` is true.

No debug update in `sampleRenderedAim()`, the aim-lerp loop, animation frames, or any per-frame path.

### 5.5 Final pass/fail

In `evaluateRawFlickGateAtTargetEntry()`:

- On pass, after `lineRawFinalPassed = passed`, record `PASS` before clearing the sample array.
- On fail, let `failRawFlickGate()` record the failure. The existing code clears `lineRawSamples` before calling `failRawFlickGate()`; the debug snapshot must use `lineRawSampleCount` and the numeric fields, not `lineRawSamples.length`.

Classify final failure with:

```js
function rawFlickDebugFailureOutcome() {
  if (lineRawTotalDistance <= 0 || lineRawBurstRatio < rawBurstRatio()) {
    return "FAIL shape";
  }
  return "FAIL too small";
}
```

If both shape and minimum fail, report `FAIL shape` (the shape rule is the primary gate). This is a debug label only.

### 5.6 Running drop

`failRawFlickGate(reason, wasVisible)` is the single raw-failure path:

```js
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
```

This records a drop exactly once, before the line breaks. `classifyRawFlickFailure()` must not mutate any gate state.

### 5.7 Same-key stay

In `fireAtCrosshair()`, after the existing:

```js
const stayedOnSameKey = isSameKeyStay(clickedLetter);
```

and before `consumeStraightLineForCorrectClick()` resets the raw state, call:

```js
if (stayedOnSameKey) recordFlickDebugStroke("STAY");
```

A stay has no line and may have zero raw samples; its debug entry can show `share 0%, burst 0°, total 0°, samples 0`. That is expected.

When `straightLineFlickRequired` is `false`, `recordFlickDebugStroke()` returns without touching history; the readout shows only the gate-off header.

### 5.8 Rendering and gate-off behavior

`recordFlickDebugStroke(outcome)` must:

```js
if (!CONFIG.flickDebugEnabled || !rawFlickGateRequired()) return;
if (!flickDebugReadoutEl) return;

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
```

`renderFlickDebugReadout()` uses **only** `textContent`:

```js
const gateOn = rawFlickGateRequired();
const header = `flick gate ${gateOn ? "on" : "off"} | window ${formatMs(rawBurstWindowMs())} | share ${formatPercent(rawBurstRatio())} | min ${formatDegrees(rawBurstMinDegrees())}`;
const lines = [header];

if (gateOn) {
  flickDebugEntries.forEach((entry) => {
    lines.push(
      `${entry.outcome} | share ${formatPercent(entry.share)} | ` +
      `burst ${formatDegrees(entry.burstDegrees)} | ` +
      `total ${formatDegrees(entry.totalDegrees)} | ` +
      `samples ${entry.sampleCount}`
    );
  });
}

flickDebugReadoutEl.textContent = lines.join("\n");
```

Suggested formatting:

- share: one decimal plus `%`, for example `100.0%`;
- degrees: two decimals plus `°`, for example `4.50°`;
- window: integer + `ms`;
- samples: integer.

Example readout:

```text
flick gate on | window 150ms | share 75.0% | min 1.00°
PASS | share 100.0% | burst 4.50° | total 5.00° | samples 4
DROP | share 50.0% | burst 4.50° | total 9.00° | samples 7
STAY | share 0.0% | burst 0.00° | total 0.00° | samples 0
```

Newest first. The header is always first.

### 5.9 Off and gate-off behavior

- `flickDebugEnabled: false` (default):
  - `applyFlickDebugConfig()` removes the static shell and sets `flickDebugReadoutEl = null`;
  - `textContent` is irrelevant because there is no element;
  - `flickDebugEntries` is empty;
  - `recordFlickDebugStroke()` returns before reading gate data;
  - no debug updates occur.
- `flickDebugEnabled: true`, `straightLineFlickRequired: true`:
  - the shell is present and visible;
  - header plus last five strokes.
- `flickDebugEnabled: true`, `straightLineFlickRequired: false`:
  - the shell is present and visible;
  - show only the header with `gate off`;
  - keep no stroke history;
  - `recordFlickDebugStroke()` returns immediately because the gate is off.

`applyConfig()` calls `applyFlickDebugConfig()` once to remove or ensure the shell, clear history, and render the header. It does not run per frame or per stroke.

`renderFlickDebugReadout()` must return harmlessly when `flickDebugReadoutEl` is `null`; `recordFlickDebugStroke()` must also return when there is no element.

### 5.10 Readout is a pure observer

The debug code must:

- never change `rawFlickEligible()`, `lineRawQualified`, `lineRawFinalPassed`, or any line state;
- never alter gate thresholds;
- never call `breakStraightLine()`, `landStraightLine()`, or rendering;
- never touch score, timing, queue order, pointer lock, or key hit testing;
- only snapshot numbers after the gate decision has been made.

If the readout is removed entirely, gate results must be identical.

---

## 6. State and lifecycle changes

### 6.1 Added state

Add:

```js
const FLICK_DEBUG_MAX_STROKES = 5;
let flickDebugReadoutEl = null;
let flickDebugEntries = [];
```

`flickDebugReadoutEl` is the current `#flickDebugReadout` element or `null` when debug is off. It is not recreated per frame. `flickDebugEntries` is the five-entry history.

Add a small `ensureFlickDebugReadoutEl()` helper for the enabled path: if `flickDebugReadoutEl` is still connected, reuse it; otherwise create the same `<pre>` and insert it immediately before `#confettiScreen` (or append to `<body>` if that anchor is absent). Call it only from `applyFlickDebugConfig()` during configuration, never from an animation frame or gate event.

### 6.2 Renamed state

- `lineRawBurstViewSpeed` becomes `lineRawBurstViewDegrees`.
- Reset it to `0` in `resetRawFlickGate()`.

No semantics beyond the rename and conversion change.

### 6.3 Removed state/config

- `CONFIG.straightLineFlickBurstSpeed`
- `rawBurstSpeed()`
- `lineRawBurstViewSpeed`
- the fixed-window division in `recordRawFlickMovement()`

Do not leave aliases or comments that imply the old speed still exists.

### 6.4 Reset behavior

`resetRawFlickGate()`:

- sets `lineRawBurstViewDegrees = 0`;
- does not clear `flickDebugEntries` (history spans strokes);
- does not clear the debug element.

`applyConfig()`/`applyFlickDebugConfig()`:

- first resolve `flickDebugReadoutEl` from `document.getElementById("flickDebugReadout")` if it is still null;
- if `flickDebugEnabled` is false: remove the shell, clear history, set the element reference to `null`;
- if true and gate off: ensure the shell, clear history, show header only;
- if true and gate on: ensure the shell, show header and existing history.

`resetStraightLineData()`, `armStraightLineFromFreshInput()`, `beginStraightLineOpportunity()`, `resetArmedAttemptToWaiting()`, `breakStraightLine()`, `landStraightLine()`, `consumeStraightLineForCorrectClick()`, and `setAimTyperStraightLine()` keep their current raw-gate reset/deactivation behavior. Debug history is not part of line state.

### 6.5 Exact debug event hooks

- `evaluateRawFlickGateAtTargetEntry()`: on pass, record `PASS`; on fail, let `failRawFlickGate("raw-flick", ...)` record `FAIL shape` or `FAIL too small`.
- `updateRawFlickGateForTracking()`: when it calls `failRawFlickGate("raw-flick-drop", ...)`, record `DROP`.
- `fireAtCrosshair()`: after `stayedOnSameKey` is captured and before `consumeStraightLineForCorrectClick()`, record `STAY`.
- No other call sites.

---

## 7. Documentation and version changes

### 7.1 `docs/project_rules.txt` lines that must change

Use the current `0.4.1` line numbers; re-check before editing because line numbers can drift.

**Line 213** — currently the burst angular speed bullet. Replace with:

```text
- The burst movement is the raw movement inside the fastest window converted to view degrees with `mouseSensitivity` (`lineRawBurstViewDegrees`). It must meet `straightLineFlickMinBurstDegrees`, a plain minimum movement. Current default: 1 view degree. `0` disables the minimum; a negative or non-number value falls back to 1. This is only a tiny-nudge filter; the 75%/150ms shape rule decides fast versus slow.
```

**Line 214** — keep `straightLineFlickRequired`; no change is required unless the wording needs to mention that the minimum is also skipped when the gate is off. If edited, state that the disabled gate skips both the share and minimum checks.

**Line 215** — replace the running/final wording:

```text
- A line enters TRACKING before the raw gate is final. It is hidden until the running burst shape and minimum burst movement both pass. If a qualified line's shape/minimum falls below the thresholds before target entry, the attempt breaks. At target entry, the final shape/minimum check is authoritative and landing requires it to pass.
```

**Line 223** — replace `burst-shape and view-degree flick statistic` with `burst-shape and minimum-burst-movement statistic`.

**Line 260** — replace `raw flick metrics` with `burst-shape and minimum-burst-movement metrics`.

**Line 262** — replace `running burst ratio and view-degree burst speed both pass` with `running burst ratio and minimum burst movement both pass`.

**Line 263** — the final target-entry requirement remains true; no wording change is required except ensuring it says `raw gate pass`, not a speed pass.

**Unchanged lines to leave alone:** the shape window/ratio lines (212), the pause line (216), the silent-candidate line (217), and the landing/settle rules.

### 7.2 New `MINIMUM BURST MOVEMENT` section

Insert after the straight-line low-speed/landing bullets, before `LINE CANDIDATE AND VISIBILITY`:

```text
MINIMUM BURST MOVEMENT
----------------------
- `straightLineFlickMinBurstDegrees` is the minimum movement inside the fastest burst window, expressed in view degrees after the `mouseSensitivity` conversion. Current default: 1.
- `0` is valid and disables the minimum. Negative, non-finite, null, boolean, or non-numeric values fall back to 1.
- The minimum is a tiny-nudge filter only. It is not a speed and must not be divided by a duration.
- The minimum is applied inside `rawFlickEligible()`, which is shared by the running gate and the final target-entry check.
- Running visibility still requires `lineRawSampleCount >= 2`; the final check may accept a genuine single-event jump.
- No raw mouse-unit threshold is allowed. Thresholds are unitless share, milliseconds, and view degrees only.
```

### 7.3 New `FLICK DEBUG READOUT` section

Insert after `LINE CANDIDATE AND VISIBILITY` and before `SCORE COUNTER`:

```text
FLICK DEBUG READOUT
-------------------
- `flickDebugEnabled` defaults to `false`. When false, the readout is hidden and empty, keeps no history, and does no work.
- The readout is a read-only observer. It must never change gate decisions, line behavior, scoring, or timing.
- It shows a header with the active window in milliseconds, required share as a percent, minimum burst degrees, and gate on/off.
- It shows the last five strokes newest first. Each stroke shows outcome, burst share as a percent, burst movement in view degrees, total movement in view degrees, and raw sample count.
- It updates only at final target-entry pass/fail, a running drop, and a same-key stay. It never updates per frame.
- It uses `textContent` and creates no DOM nodes during animation frames. The element is a fixed body-level plain-text overlay outside the 3D world and key layers, with `pointer-events: none` and no box or decoration.
- When `straightLineFlickRequired` is `false`, show only a `gate off` header and no stroke history.
```

### 7.4 Plan 019 status

Add **one short sentence** to plan 019's `**Status:**` line only:

```text
Its view-degree speed floor is superseded by plan 021; the burst ratio/window and all other behavior remain.
```

Do not edit any other part of plan 019. Do not edit plans 017, 018, or 020 for this work.

### 7.5 Version

`info.txt` moves from `0.4.1` to `0.5.0` at implementation time, per `AGENTS.md` (new feature + behavior change). The plan itself is documentation-only and does not change `info.txt` now.

---

## 8. Implementation steps

### Step 1 — Config and names

- Remove `straightLineFlickBurstSpeed` from `CONFIG`.
- Add `straightLineFlickMinBurstDegrees: 1` and `flickDebugEnabled: false` exactly as in section 4.7.
- Rename `rawBurstSpeed()` to `rawBurstMinDegrees()` and implement the validation in section 4.3.
- Rename `lineRawBurstViewSpeed` to `lineRawBurstViewDegrees` in declaration, reset, and all uses.
- Do not add an alias for the old names.

### Step 2 — Gate math

- In `recordRawFlickMovement()`, replace the fixed-window division with:

```js
lineRawBurstViewDegrees = lineRawMaxWindowDistance * rawSensitivity();
```

- In `rawFlickEligible()`, compare `lineRawBurstViewDegrees >= rawBurstMinDegrees()`.
- Keep `lineRawTotalDistance > 0` and `lineRawBurstRatio >= rawBurstRatio()`.
- Do not change the 150 ms window, the 0.75 share, the sample-count guard, or the target-entry call sites.

### Step 3 — Debug DOM and CSS

- Add the static `<pre id="flickDebugReadout" ... hidden>` to `index.html` after `</main>`.
- Add the CSS from section 5.2 to `style.css`.
- Do not add any other debug markup, boxes, buttons, or toggles.

### Step 4 — Debug state and rendering

- Add `FLICK_DEBUG_MAX_STROKES`, `flickDebugReadoutEl`, and `flickDebugEntries`.
- Add `applyFlickDebugConfig()` and call it from `applyConfig()`.
- On the first call, resolve the static shell with `document.getElementById("flickDebugReadout")`; if debug is off, remove it; if debug is on, keep/create it and show the header.
- Add `recordFlickDebugStroke(outcome)`, `renderFlickDebugReadout()`, and `rawFlickDebugFailureOutcome()`.
- Use `textContent` only.
- Make the off and gate-off behavior exactly as in section 5.9.

### Step 5 — Hook the four events

- Final pass: record `PASS` in `evaluateRawFlickGateAtTargetEntry()`.
- Final fail: record through `failRawFlickGate("raw-flick", ...)`.
- Running drop: record through `failRawFlickGate("raw-flick-drop", ...)`.
- Same-key stay: record `STAY` in `fireAtCrosshair()` after `stayedOnSameKey` and before `consumeStraightLineForCorrectClick()`.
- Do not add debug updates anywhere else.

### Step 6 — Documentation and version

- Make the `docs/project_rules.txt` changes from section 7.
- Add the one-sentence status note to plan 019 only.
- Bump `info.txt` to `0.5.0`.
- Mark plan 021 implemented when complete.
- Do not edit `docs/ideas.txt`.

### Step 7 — Verification

Run the static, headless, deterministic, readout, and regression checks in section 10, then the Firefox manual checks.

---

## 9. Behavior matrix

| Scenario | Share | Burst degrees | Default min 1 | Min 0 |
| --- | --- | --- | --- | --- |
| 0.8° hop in 60 ms | 100% | 0.8 | FAIL too small | PASS |
| 1.5° hop in 60 ms | 100% | 1.5 | PASS | PASS |
| 2.5° hop in 60 ms | 100% | 2.5 | PASS | PASS |
| 3.5° hop in 60 ms | 100% | 3.5 | PASS | PASS |
| 4.5° hop in 60 ms | 100% | 4.5 | PASS | PASS |
| 5° hop in 60 ms | 100% | 5.0 | PASS | PASS |
| 6° hop in 60 ms | 100% | 6.0 | PASS | PASS |
| 8° hop in 60 ms | 100% | 8.0 | PASS | PASS |
| Single event 1.5° | 100% | 1.5 | PASS at final | PASS at final |
| Single event 3° | 100% | 3.0 | PASS at final | PASS at final |
| Single event 4.4° | 100% | 4.4 | PASS at final | PASS at final |
| Single event 4.6° | 100% | 4.6 | PASS at final | PASS at final |
| Fast 15° flick | high | 15.0 | PASS | PASS |
| Slow 15° drag over 1000 ms | ~15% | ~2.25 | FAIL shape | FAIL shape |
| Tiny twitch + 1 s pause + flick | high | >= 1.5 | PASS | PASS |
| Fast flick + small slow correction | high | >= 1.5 | PASS | PASS |
| Same-key stay | 0% or current | 0/current | STAY (no line) | STAY (no line) |
| Gate disabled | — | — | Header only; no entries | Header only; no entries |
| Debug disabled | — | — | Hidden/empty; no history | Hidden/empty; no history |

---

## 10. Test plan

### 10.1 Static

- `node --check script.js` passes.
- No references remain to:
  - `straightLineFlickBurstSpeed`
  - `rawBurstSpeed`
  - `lineRawBurstViewSpeed`
- The new names exist:
  - `straightLineFlickMinBurstDegrees`
  - `rawBurstMinDegrees`
  - `lineRawBurstViewDegrees`
  - `flickDebugEnabled`
- No pointer-lock changes are part of this plan.
- `info.txt` is `0.5.0` after implementation.

### 10.2 Headless page checks

Load the actual page in headless Chrome and confirm:

- no runtime or console errors;
- 26 keys in each keyboard layer;
- the new CONFIG values exist with defaults `1` and `false`;
- the old speed config/function/field names are absent;
- `#flickDebugReadout` is absent when debug is off (default) and present outside `#scene` when debug is on;
- no readout history or debug element exists after the default load;
- the shape-gate helpers can be called with synthetic raw events without errors.

### 10.3 Deterministic gate tests

Use `mouseSensitivity: 0.1`, window 150 ms, ratio 0.75, and start timestamps well above zero (for example `1000` ms). All degrees below are view degrees after conversion.

Run every case at the default minimum of `1` and at `0`:

1. **Quick hops:** 0.8, 1.5, 2.5, 3.5, 4.5, 5, 6, and 8 degrees, finished in 60 ms, with two or more raw samples.
   - Default: 0.8 fails `FAIL too small`; 1.5 and above pass.
   - Min 0: all pass the minimum; the share is 100%.
2. **Single event jumps:** 1.5, 3, 4.4, and 4.6 degrees, one raw event each.
   - Default and min 0: all pass at the final target-entry check.
   - Optional extra: a single 0.8° event fails at 1 and passes at 0.
3. **Fast 15° flick:** all movement inside the window.
   - Pass at both settings.
4. **Slow 15° drag over 1000 ms:** evenly spread.
   - Expected share around 15%; fail shape at both settings, even with min 0.
5. **Tiny twitch + pause + flick:** 0.2° twitch, 1000 ms pause, 3.5° flick within 60 ms.
   - The flick's window dominates; pass at both settings.
6. **Fast flick + small slow correction:** 4.5° fast burst, then 0.5° spread over 500 ms.
   - Expected share about 90%; pass at both settings.
   - If a deliberately larger correction pulls share below 75%, both settings fail shape.
7. **Running drop:** qualify a line with a fast burst, then add slow distance until the share falls below 0.75.
   - The line breaks, `DROP` is recorded once, and no duplicate entry is added.
8. **One-event final:** confirm the final check accepts a genuine single event at 1.5°+ while the running gate would require two samples.
9. **Same-key stay:** confirm no line is created, the stack connection is unchanged, and one `STAY` entry is recorded.
10. **Gate disabled:** confirm no gate failures, no history entries, and only the `gate off` header.
11. **Malformed timestamps:** confirm monotonic clamping still prevents an inverted window.
12. **Empty window:** total distance `0` fails without division by zero.

### 10.4 DPI check

Multiply every raw movement by `2` and divide `mouseSensitivity` by `2`.

- The share must be identical.
- `lineRawBurstViewDegrees` must be identical.
- Pass/fail must be identical.

This validates that the threshold is view-degree movement, not raw units.

### 10.5 Minimum-value checks

- `straightLineFlickMinBurstDegrees: 0` returns `0`; a 0.8° hop passes the minimum.
- `-1`, `NaN`, `Infinity`, `"0"`, `"abc"`, `null`, `""`, `"   "`, `true`, `[]`, and `{}` return `1`.
- The default `undefined` returns `1`.
- Only the numeric value `0` returns `0`; strings and other types do not.
- A value of `0` does not disable the share rule; a slow 15° drag still fails shape.

### 10.6 Readout checks

- With `flickDebugEnabled: false`:
  - the readout element is absent (`document.getElementById("flickDebugReadout") === null`);
  - `flickDebugEntries.length === 0`;
  - gate events do not create an element or text;
  - no DOM nodes are added per frame.
- With debug on:
  - the header shows window, share, minimum, and gate state;
  - after 7 recorded strokes, exactly 5 remain, newest first;
  - each line contains outcome, share, burst degrees, total degrees, and sample count;
  - `PASS`, `FAIL shape`, `FAIL too small`, `DROP`, and `STAY` can all be produced;
  - the readout updates only at the four gate events, not during animation frames;
  - turning debug on/off does not change the same synthetic gate results;
  - the readout has no effect on line state, score, or timing.
- With debug on and `straightLineFlickRequired: false`:
  - only the `gate off` header is shown;
  - no stroke history is recorded.
- The readout uses `textContent`; no child elements are created.

### 10.7 Regression checks

- Same-key stays still connect with no line.
- Short-link seeding from plan 017 still works.
- Perfect word stacking still holds/eats correctly.
- Clicked-key outlines still appear and pay their points.
- Departure/arrival edge geometry still starts and ends on the key edges.
- Banking/consumption/outline release behavior is unchanged.
- The line still enters `TRACKING` hidden and uses the existing target-entry final/landing guard.
- No pointer-lock behavior changes.

### 10.8 Manual play in Firefox

Use the readout to observe the numbers. Do not judge by feel alone.

1. Quick neighbor hops, including edge-shared 1–2° hops.
2. Long flicks.
3. Slow drags.
4. A pause before a flick.
5. A fast flick followed by fine correction.
6. Repeated-letter same-key stays.
7. Confirm the debug readout is plain, low-contrast, fixed in the corner, and never blocks aiming or clicking.

Tuning guide:

- **Real flicks fail and `burst` is below `min`:** lower `straightLineFlickMinBurstDegrees`; `0` disables the minimum. Keep the default `1` if 1.5° hops work.
- **Real flicks fail and `share` is below 75%:** the shape rule is rejecting them. The shape levers are increasing `straightLineFlickBurstWindowMs` or lowering `straightLineFlickBurstRatio`; this plan keeps the 150 ms/0.75 defaults, so record the readout and decide separately whether to tune them.
- **Slow drags pass:** the minimum is not the cause; a large slow drag can have `burst` above 1°. Do not raise the minimum to fix a large slow drag. The only fast/slow discriminator is the share rule; increasing `straightLineFlickBurstRatio` or reducing `straightLineFlickBurstWindowMs` is the shape lever, but this plan keeps the defaults.
- **Tiny nudges link:** raise `straightLineFlickMinBurstDegrees` just above the observed nudge, but keep 1.5° hops passing.
- **Debug too noisy:** set `flickDebugEnabled: false` and reload; no history is kept.

---

## 11. Risks and open decisions

1. **A 0.8° edge hop still fails at the default minimum of 1°.** That is intentional and requested; 1.5° and above pass. A user who needs sub-1° hops can set the minimum to `0` and rely on the share rule.
2. **The minimum is not a speed test.** A 1.5° movement that happens to fit inside 150 ms can pass even if it was not a violent flick. The share rule treats it as a burst. This is the accepted consequence of removing the speed floor.
3. **A large slow drag still passes if its share is high.** The minimum cannot fix that; only the share rule can. This plan keeps the share rule fixed.
4. **The readout's fixed top-left position may overlap environment lines.** It is low-contrast and non-interactive; that is acceptable for a debug view.
5. **The readout element is removed when debug is off.** It is recreated only by `applyFlickDebugConfig()` during configuration; no node is created per frame or per stroke.
6. **The readout keeps only five strokes and only gate events.** Direction breaks, off-target breaks, and other line failures do not appear. That is intentional and keeps it a gate debugger.
7. **`STAY` has no raw burst metrics.** It may show zeros; that is expected because a stay is not a line attempt.
8. **Debug is config-only.** There is no runtime toggle or UI. Edit `CONFIG` and reload. A runtime setter would be an extra feature and is out of scope.
9. **The readout must never become a gameplay input.** It is `pointer-events: none` and outside the 3D world; no hit testing or pointer lock changes.
10. **The speed name is removed completely.** No alias means old configs with `straightLineFlickBurstSpeed` are ignored rather than silently reinterpreted.
11. **Version `0.5.0` is required.** This adds a feature and changes behavior; it is not a patch.
12. **Plan 019 gets only its status note.** Its body still describes the superseded speed floor; the note is the only revision required.

No open decisions are introduced. The off state removes the readout element and all history; the enabled state recreates the body-level element only during `applyConfig()`.

---

## 12. Out of scope

- Changing the 75% share or 150 ms window.
- Learning the player's own speed.
- Any pointer-lock or `unadjustedMovement` work.
- Changing arming, direction, settle, landing, departure/arrival edges, short-link seeding, same-key stays, outlines, perfect stacking, banking, or consumption.
- Adding any gate threshold in raw mouse units.
- Changing aim lerp, mouse sensitivity, camera limits, or key curvature.
- A runtime debug toggle, config UI, or `setAimTyper...` debug setter.
- Storing more than five debug strokes or persisting debug history across reloads.
- Additional debug metrics, graphs, timers, accuracy ratings, or judgement labels.
- New dependencies, assets, fonts, libraries, build tools, or project files.
- Bumping the major version.
- Implementing this plan before approval.

---

## 13. Approval checklist

- [x] `straightLineFlickBurstSpeed` is removed completely, with no alias.
- [x] `straightLineFlickMinBurstDegrees` defaults to `1`; `0` disables it; negative/non-number values fall back to `1`.
- [x] `rawBurstSpeed()` is renamed to `rawBurstMinDegrees()`.
- [x] `lineRawBurstViewSpeed` is renamed to `lineRawBurstViewDegrees`.
- [x] The minimum is applied in `rawFlickEligible()` for both running and final checks.
- [x] The running `lineRawSampleCount >= 2` guard and single-event final behavior are preserved.
- [x] The 75%/150 ms shape rule is unchanged.
- [x] `flickDebugEnabled: false` is added.
- [x] The debug readout is a fixed body-level plain-text overlay outside the 3D world, with `pointer-events: none` and no box.
- [x] The readout shows the header and last five strokes newest first.
- [x] The readout updates only at final pass/fail, running drop, and same-key stay.
- [x] Debug off removes the readout element, creates no entries/history, and does no work; gate off shows only the header.
- [x] The readout cannot change any gate decision or line behavior.
- [x] `docs/project_rules.txt` changes are specified line by line.
- [x] Plan 019 gets exactly one short status note.
- [x] `info.txt` moves to `0.5.0` at implementation.
- [x] Implementation is complete, verified, and this plan is marked implemented.

---

## 14. Second-pass review notes

This plan was rechecked against the committed `0.4.1` code, project rules, plans 017–020, and the rendered DOM/CSS. The following corrections were made; the plan is ready for approval.

- **Prompt/code audit:** no functional contradiction. `rawBurstSpeed()` uses the equivalent `!Number.isFinite(numeric) || numeric <= 0` fallback, the `lineRawSampleCount >= 2` guard is in both the recorder and the running update, and the final check deliberately has no sample guard. The reported pixel/degree figures are evidence, not code constants.
- **Minimum validation tightened:** `rawBurstMinDegrees()` accepts only a numeric value. Numeric `0` disables the minimum; `"0"`, other strings, `null`, booleans, arrays, objects, `NaN`, and `Infinity` all fall back to `1`. This matches the prompt's “negative or non-number” requirement rather than the project’s looser numeric-string helpers.
- **Debug off state corrected:** the static `<pre>` is resolved and removed when `flickDebugEnabled` is false, so after the default load there is no readout element and no history. The enabled path recreates the same body-level element only during `applyConfig()`; no node is created during animation frames. This resolves the earlier hidden-shell ambiguity.
- **Static shell resolution:** `applyFlickDebugConfig()` must look up `#flickDebugReadout` before the off check; otherwise the initial static shell would never be removed.
- **Failure snapshot timing:** `evaluateRawFlickGateAtTargetEntry()` currently clears `lineRawSamples` before `failRawFlickGate()`. The debug entry must therefore use `lineRawSampleCount` and the numeric fields, not `lineRawSamples.length`.
- **Event hooks centralized:** `failRawFlickGate()` records final `FAIL`/`DROP` before breaking; the final pass records `PASS` before clearing samples; `STAY` is recorded in `fireAtCrosshair()` after `stayedOnSameKey` and before `consumeStraightLineForCorrectClick()` resets the raw data.
- **Readout cap/order:** five entries maximum, `unshift` newest first, header first, `textContent` only, no child elements.
- **Docs references checked:** the rule edits target the current burst-speed bullet, running/final visibility bullets, raw-input statistic, line-candidate metric, and add the two requested rule sections. Plan 019 gets only the one-line speed-floor status note.
- **Tests checked:** the 0.8° hop fails at minimum `1` and passes at `0`; 1.5° and above pass at the default; single events pass at the final check; the slow 15° drag still fails the share; DPI scaling preserves share and burst degrees.
- **Remaining tuning facts:** a large slow drag passing is a share-rule issue, not a minimum issue; raising the minimum must not be used to fix it. The shape rule remains fixed at 75%/150 ms.
- **No open decisions.** The off state has no readout element/history; the enabled readout is a fixed body-level plain-text overlay. No project code was changed during this second pass; only this plan file was edited. Implementation followed afterward.

---

## 15. Implementation verification

Implementation is complete at `0.5.0`. Headless Chrome loaded the actual page with no runtime or console errors.

- Default load: `debugElement: false`, `flickDebugEntries.length === 0`, 26 keys in each of the four keyboard layers, and no pointer-lock helper regression.
- Gate math at `mouseSensitivity: 0.1`:
  - 0.8° hop: `degrees 0.8`, eligible false.
  - 1.5°, 3.5°, 4.5°, 8° hops: eligible true.
  - 0.8° hop at `min 0`: eligible true.
  - single 1.5° and 4.4° events: eligible true at final; running `lineRawQualified` remains false with one sample.
  - fast 15°: eligible true; slow 15° over 1000 ms: share `0.133`, eligible false.
  - twitch + pause + flick: share `0.946`, eligible true.
  - flick + small correction: share `0.900`, eligible true.
  - DPI simulation: base and doubled-raw/halved-sensitivity both report share `1` and `3.00°`.
- Minimum validation: numeric `0` → `0`; `-1`, `NaN`, `Infinity`, `"0"`, `"abc"`, `null`, `""`, `true`, `[]`, and `{}` → `1`.
- Debug readout:
  - Enabling debug creates/shows the element outside `#scene` with the header `flick gate on | window 150ms | share 75.0% | min 1.00°`.
  - Seven events cap at five entries, six text lines (header + five), zero child elements.
  - Gate off shows only the `flick gate off` header and clears history.
  - Debug off removes the element and clears history.
- Gate-event hooks:
  - Final pass records `PASS`.
  - Final shape failure records `FAIL shape`.
  - Final too-small failure records `FAIL too small`.
  - Running drop records `DROP`.
- Manual Firefox feel testing is still pending; the headless checks above are logic/readout verification, not a feel test.
