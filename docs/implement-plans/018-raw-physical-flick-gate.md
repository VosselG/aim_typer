# 018 — Raw physical flick gate

**Status:** implemented under aim_typer `0.2.0`; included in the later `0.3.0` and `0.4.0` project versions. This document remains the implementation record. Its raw-average speed metric is superseded by plan 019; the raw event window, hidden-candidate visibility, target-entry final, landing guard, and same-key exemption remain.
**Version:** initially `0.2.0`; the project was later bumped to `0.3.0` and then `0.4.0`.
**Builds on:** the current working tree, where plan 017's candidate line, short-link seed, and same-key stay work is implemented.
**Supersedes:** the rendered initial-flick speed portion of plan 017 — `straightLineStartSpeed`, `linePeakTrustedSpeed`, `noteTrustedDepartureSpeed()`, and the `DEPARTURE` rendered-speed exception. The short-link seed, same-key stay, and candidate/visibility model remain.

---

## 1. Goal

Replace the rendered-camera speed gate with a gate based on the player's **raw physical mouse movement**.

The requirement should be:

- A slow drag must not create a qualifying line, at any key distance.
- A genuine short flick between adjacent keys must qualify.
- The requirement must not depend on aim-lerp easing, key spacing, or the rendered speed at the moment the crosshair crosses a key edge.
- Raw speed is only a **quality gate**. Rendered camera data still defines line geometry, direction, distance, scoring, settle, and landing.

The current implementation still measures the eased camera. It is better than the original single exit sample, but it is the wrong quantity:

- It is distance-dependent: a short hop has little room to build rendered speed.
- It is lerp-dependent: the eased camera is already decelerating near the target.
- A peak-speed check is gameable: a fast twitch followed by a slow drag can qualify.
- Lowering the threshold to help adjacent keys lets slow drags through.

Raw mouse speed does not have those problems. A short flick and a long flick both involve a fast physical movement. A slow drag involves a slow physical movement. Key spacing and camera easing do not change that.

---

## 2. Core design

### 2.1 What is measured

Track raw mouse movement in **mouse units**:

```text
rawDistance = sum of hypot(movementX, movementY) for mousemove events in the window
elapsedSeconds = raw event time in the window
rawFlickSpeed = rawDistance / elapsedSeconds
```

The threshold is in **raw mouse units per second**, not rendered degrees per second and not degrees after `mouseSensitivity` conversion.

Using raw units deliberately makes the gate independent of `mouseSensitivity` and aim lerp. At the current `mouseSensitivity: 0.10`, a `250` units/s threshold is roughly `25` commanded degrees/s, but that equivalence is informational only; the gate itself is raw.

Initial threshold:

```js
straightLineFlickRawSpeed: 250, // mouse units/second. Average raw speed from fresh input to target entry.
```

This is a starting value, not a permanently tuned value. It should be tuned by play. The existing toggle remains:

```js
straightLineFlickRequired: true, // true = require the raw flick gate. false = no flick gate.
```

When `straightLineFlickRequired` is `false`, the raw gate is completely inactive: lines appear and land under the existing direction/settle/landing rules, exactly as if there were no flick requirement. This is the A/B comparison path.

### 2.2 What window is measured

The window runs from the moment the new target's first fresh raw mouse input arms the attempt, to the moment the crosshair first reaches the required target.

- **Start:** `WAITING -> ARMED`, using the arming `mousemove` event. The arming event itself is included in the raw distance and starts the raw clock.
- **End:** the first rendered tracking sample where `isAimedAtRequiredTarget()` is true — the same live target hit test used for clicking and landing. This is target entry, not landing/settle.
- **Time source:** `event.timeStamp` for raw events, with `performance.now()` as a fallback. Do **not** use the rendered target-entry time as the end of the measurement; that would reintroduce lerp lag into the denominator.
- **Distance source:** raw `movementX` / `movementY` only.
- **No raw events are counted after target entry or after the gate is finalized.**

This window includes movement while the crosshair is still on the departure key. That is deliberate: it measures the physical commitment of the whole outgoing stroke, including hesitation. The existing line rules still say on-key movement contributes nothing to line distance, points, geometry, or settle state. The raw flick statistic is the single exception, and it is only a gate.

A pause **between raw movement events** after arming grows the elapsed raw time while the raw distance does not, lowering the average. A pause after the final raw movement before the rendered target entry is not part of the raw traversal; the gate judges the physical movement that occurred, not camera lag after it. A player who waits before moving can do so before arming; once they start moving, the raw clock runs.

### 2.3 Running gate and final check

The raw gate is both continuous and final:

- **Running:** while tracking, compute the raw average from the start of the window to the latest raw event. The line is visible only while the average is at least the threshold.
- **Drop:** if the line has already qualified and the running average falls below the threshold before target entry, the attempt breaks. If the line was visible, it uses the existing grey fade; if it was still hidden, it fails silently with no line.
- **Final:** at target entry, evaluate the average once more using the latest raw event before entry. This is the authoritative landing gate. If the final average is below threshold, the attempt fails even if an earlier running average had qualified.
- **Single-event window:** if the measured raw interval is zero because the whole target crossing occurred in one raw event, use a `1 ms` minimum for the division. A single-event crossing is a genuine fast jump; a slow drag produces many events over a long interval and cannot hide in this case.

The final average uses the **last raw event time**, not the rendered target-entry time. A fast flick whose camera reaches the target later because of lerp is not penalized for that lag.

### 2.4 Visibility model

`lineState` remains the one authoritative lifecycle. The raw gate adds qualifying flags, not a second lifecycle:

- `lineRawQualified` means the running raw average has met the threshold.
- `lineRawFinalPassed` means the target-entry final average met the threshold.
- The current line is visible only when `!straightLineFlickRequired || lineRawQualified || lineRawFinalPassed`.
- The line is rendered from its already-computed candidate geometry only when the gate allows display.
- A hidden but tracking line still accumulates direction and distance internally. If it qualifies later, the full geometry from the departure edge to the current point is drawn; the line does not pretend to start at the qualification point.
- If it never qualifies by target entry, it fails silently: no line, no line points, no stack link.
- If it qualified and was visible, then fails at target entry, it uses the existing broken/grey fade.
- Same-key stays are exempt: they have no line and use the stay rule.

### 2.5 Failure behavior and feedback

There are two distinct raw-failure outcomes:

1. **Never visible:** the gate never qualified. At target entry or on a drop, the line is hidden, the attempt becomes `BROKEN` without rendering, and no white or grey line is shown. The correct target can still be clicked normally for zero line points and a missed stack link.
2. **Was visible:** the gate qualified and the line was drawn, then the average dropped or the final check failed. The line uses the existing grey broken fade, exactly like a direction break. It does not bank points or link the stack.

This distinction matters: a slow drag should never look like a line attempt, while a real flick that later gives up should show the grey failure feedback.

---

## 3. Raw gate data

Add a small raw-gate record near the existing straight-line state. These are qualifiers, not lifecycle states.

```js
let lineRawGateActive = false;
let lineRawDistance = 0;
let lineRawStartTime = 0;
let lineRawLastTime = 0;
let lineRawAverageSpeed = 0;
let lineRawQualified = false;
let lineRawFinalEvaluated = false;
let lineRawFinalPassed = false;
let lineRawWasVisible = false;
```

| Field | Meaning |
| --- | --- |
| `lineRawGateActive` | Raw events are being accumulated for this attempt. |
| `lineRawDistance` | Sum of raw mouse movement since the arming event, in mouse units. |
| `lineRawStartTime` | Timestamp of the arming raw event. |
| `lineRawLastTime` | Timestamp of the latest raw event included in the window. |
| `lineRawAverageSpeed` | Most recently computed raw units/second. |
| `lineRawQualified` | Running average has reached the threshold at least once. |
| `lineRawFinalEvaluated` | Target-entry final check has run. |
| `lineRawFinalPassed` | Final check met the threshold; landing may proceed. |
| `lineRawWasVisible` | The current line was actually rendered at least once while qualified. |

All fields reset in `resetStraightLineData()` through a small `resetRawFlickGate()` helper.

---

## 4. Raw event flow

### 4.1 Arming

In `armStraightLineFromFreshInput(event)`, when `WAITING -> ARMED`:

```js
lineRawGateActive = Boolean(CONFIG.straightLineFlickRequired);
if (lineRawGateActive) {
  lineRawDistance = 0;
  lineRawStartTime = rawEventTime(event);
  lineRawLastTime = lineRawStartTime;
  lineRawAverageSpeed = 0;
  lineRawQualified = false;
  lineRawFinalEvaluated = false;
  lineRawFinalPassed = false;
  lineRawWasVisible = false;
}
```

The existing early return for an already-`ARMED` attempt remains: more raw input during the same attempt does not restart the window.

### 4.2 Accumulation

Add a raw recorder and call it from the `mousemove` handler **after** `armStraightLineFromFreshInput(event)`:

```js
function recordRawFlickMovement(event) {
  if (!lineRawGateActive || lineRawFinalEvaluated) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  const distance = Math.hypot(rawX, rawY);
  if (!(distance > 0)) return;

  const eventTime = rawEventTime(event);
  lineRawDistance += distance;
  lineRawLastTime = Math.max(lineRawLastTime, eventTime);
  lineRawAverageSpeed = rawFlickSpeed();
}
```

The arming event is recorded by this same call. Its distance and start time both belong to the window. No separate first-event special case is needed.

```js
function rawEventTime(event) {
  const timestamp = Number(event?.timeStamp);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : performance.now();
}

function rawFlickSpeed() {
  const elapsedMs = Math.max(1, lineRawLastTime - lineRawStartTime);
  return lineRawDistance / (elapsedMs / 1000);
}

function rawFlickThreshold() {
  const numeric = Number(CONFIG.straightLineFlickRawSpeed);
  if (!Number.isFinite(numeric) || numeric <= 0) return 250;
  return numeric;
}
```

The `1 ms` floor is only for the one-event/instantaneous case. A normal drag spans many milliseconds, so the floor does not help it.

`rawFlickThreshold()` returns the `250` default for missing, zero, malformed, or non-positive values. This prevents a bad config from accidentally qualifying every stroke.

### 4.3 Qualification helper

The running gate is evaluated in the rendered tracking path, not directly inside the raw event handler. Raw events update the metrics; the next rendered sample decides visibility.

```js
function rawFlickGateRequired() {
  return CONFIG.straightLineFlickRequired !== false;
}

function rawFlickGateVisible() {
  return !rawFlickGateRequired() || lineRawQualified || lineRawFinalPassed;
}

function updateRawFlickGateForTracking() {
  if (!rawFlickGateRequired()) return true;
  if (!lineRawGateActive && !lineRawFinalEvaluated) return false;
  if (lineRawFinalEvaluated) return lineRawFinalPassed;

  lineRawAverageSpeed = rawFlickSpeed();

  if (lineRawAverageSpeed >= rawFlickThreshold()) {
    lineRawQualified = true;
    return true;
  }

  if (lineRawQualified) {
    // It was already visible; this is a real flick that slowed down too much.
    failRawFlickGate("raw-flick-drop", lineRawWasVisible);
    return false;
  }

  return false;
}
```

If the gate is disabled, the function returns `true` and the line behaves normally.

### 4.4 Target-entry final helper

```js
function evaluateRawFlickGateAtTargetEntry() {
  if (!rawFlickGateRequired()) return true;
  if (lineRawFinalEvaluated) return lineRawFinalPassed;

  lineRawFinalEvaluated = true;
  lineRawGateActive = false;
  lineRawAverageSpeed = rawFlickSpeed();

  const passed = lineRawAverageSpeed >= rawFlickThreshold();
  lineRawFinalPassed = passed;

  if (!passed) {
    failRawFlickGate("raw-flick", lineRawWasVisible);
    return false;
  }

  lineRawQualified = true;
  if (!lineRawWasVisible && lineState === LINE_STATE.TRACKING && hasStraightLineGeometry()) {
    renderStraightLineArc(false);
    lineRawWasVisible = true;
  }

  return true;
}
```

The final check must be idempotent. It runs once per target.

`rawFlickThreshold()` is the shared non-negative threshold reader defined with the raw helpers; a malformed config value must not accidentally qualify every stroke.

### 4.5 Target-entry detection

Call the final helper when the crosshair is first on the required target:

- At the end of `beginTrackingFromDepartureSample()` after the tracking geometry is published, if `isAimedAtRequiredTarget()` is already true. This is the one-step/short-link case.
- In the `TRACKING` branch of `sampleRenderedAim()`, **before the `straightLineMinStep` early return**, if `isAimedAtRequiredTarget()` is true. A small below-min-step movement can be the sample that finally enters the target, so it must still finalize the gate before returning.
- As a safety check in `resolveStraightLineLowSpeedSettle()`, `resolveStraightLineFullStop()`, and `landStraightLine()` if the target is aimed and the final has not been evaluated.

If the final helper fails, it breaks the attempt and returns `false`; the caller must not render, land, or continue settle analysis.

The final decision happens at **target entry**, not at the click. The player still has to satisfy the existing settle/full-stop and click rules after the line reaches the target.

---

## 5. Visibility integration

### 5.1 Tracking render

In the `TRACKING` branch of `sampleRenderedAim()`:

- Update distance, direction, and arrival edge as today.
- Before rendering, run `updateRawFlickGateForTracking()`.
- If the gate helper broke the attempt, return.
- If the gate allows visibility, call `renderStraightLineArc(false)` and set `lineRawWasVisible = true`.
- If the gate does not allow visibility, do not render. The line remains a hidden candidate; distance and direction continue to accumulate.
- Then run `updateSettleCandidate(now)` and the existing tracking logic. The final landing guard keeps an unqualified line from banking.

The line may become visible partway through a stroke. When that happens, it draws from the departure edge to the current endpoint, not from the moment of qualification. This preserves the candidate model.

### 5.2 `updateStraightLineVisual()` and `applyConfig()`

The active-line rerender paths must respect the gate:

- `updateStraightLineVisual()` should render the active line only when `rawFlickGateVisible()` (or the gate is disabled). If the gate does not allow display, hide the active group without breaking so a stale visible line cannot survive a resize.
- The active-line branch in `applyConfig()` should do the same; if the gate does not allow display, hide the active group rather than revealing a stroke that has not qualified.
- Committed word arcs and transfer arcs are unaffected: they are already banked/committed lines and must keep rendering regardless of the current raw gate.

Introduce one small helper for active-line rendering, for example:

```js
function renderActiveLineIfAllowed() {
  if (!rawFlickGateVisible()) return false;
  renderStraightLineArc(false);
  lineRawWasVisible = true;
  return true;
}
```

Use it from the tracking path, `updateStraightLineVisual()`, the active-line branch in `applyConfig()`, and any other place that would otherwise paint the current candidate line. The pre-break render inside `resolveStraightLineFullStop()` must also be gated or removed; otherwise a hidden candidate could paint a white line for one frame immediately before a break.

### 5.3 Landing guard

Landing must require the final raw gate:

```js
function rawFlickGateAllowsLanding() {
  return !rawFlickGateRequired() ||
    (lineRawFinalEvaluated && lineRawFinalPassed);
}
```

Use it in:

- `canResolveStraightLineSettle()` or in `landStraightLine()` as a hard guard.
- `resolveStraightLineLowSpeedSettle()` and `resolveStraightLineFullStop()` after the target is aimed.
- `landStraightLine()` before freezing points and transitioning to `LANDED`. Its final render must set `lineRawWasVisible` if it paints the line.

If target entry is aimed and the final check has not run, evaluate it first. If it fails, the attempt is already `BROKEN`; do not land.

Target entry must be checked **before** the `straightLineMinStep` early return in the `TRACKING` branch. A small below-min-step movement can be the sample that finally enters the target; it must still finalize the raw gate. The same ordering applies to the target-entry safety checks in the settle/landing paths.

### 5.4 Breaking the gate

`breakStraightLine()` currently renders the last geometry whenever the state and geometry look visible. A hidden raw-gate candidate must not suddenly draw a line, regardless of why it breaks.

Extend the break path with a render-control parameter and make it gate-aware:

```js
breakStraightLine(reason, showBroken = true, renderLastGeometry = true)
```

The visibility decision for the last geometry becomes:

```js
const gateRequired = rawFlickGateRequired();
const mayRenderLast =
  renderLastGeometry && (!gateRequired || lineRawWasVisible);
const hadVisibleLine =
  mayRenderLast &&
  (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
  hasStraightLineGeometry();
```

This applies to **all** breaks of the current candidate, not only raw-speed failures:

- A never-qualified hidden candidate that breaks for direction, off-target settle, or raw-speed failure must fail silently: no white line and no grey line.
- A candidate that was actually rendered at least once may use the existing grey fade on failure, including direction breaks, landed-exit breaks, and raw-speed failures.
- When the raw gate is disabled, `!gateRequired` preserves the existing behavior.

A raw-gate failure can be expressed with a small helper:

```js
function failRawFlickGate(reason, wasVisible) {
  setRawGateInactive();
  breakStraightLine(reason, wasVisible, wasVisible);
}
```

Because `breakStraightLine` also checks `lineRawWasVisible` when the gate is required, passing `wasVisible` twice is belt-and-braces; the important behavior is that a hidden candidate cannot be painted at failure time.

The pre-break render in `resolveStraightLineFullStop()` must be removed or guarded by `rawFlickGateVisible()`. If the candidate is hidden, it should go straight to the hidden break path without rendering the last geometry.

### 5.5 What is not rendered

- No white line for a never-qualified slow drag.
- No grey line for a never-qualified slow drag, even if the stroke later breaks for direction or off-target reasons.
- Grey fade only for a candidate that was actually rendered while qualified and then failed or broke.
- Committed lines from earlier successful strokes are untouched.

---

## 6. Lifecycle and reset behavior

`lineState` remains the single source of truth. Raw gate flags are qualifiers, not a second lifecycle.

Add resets:

- `resetStraightLineData()` calls `resetRawFlickGate()`.
- `beginStraightLineOpportunity()` resets through `resetStraightLineData()`, then leaves the gate inactive until fresh input arms it.
- `armStraightLineFromFreshInput()` initializes the raw window on `WAITING -> ARMED`.
- `resetArmedAttemptToWaiting()` resets through `resetStraightLineData()`; if the crosshair is still on the departure key, the next fresh input starts a new raw window.
- `breakStraightLine()` deactivates the raw gate.
- `landStraightLine()` deactivates the raw gate.
- `consumeStraightLineForCorrectClick()` resets through `resetStraightLineData()`.
- `setAimTyperStraightLine()` resets through `resetStraightLineToIdle()`.
- Pointer lock, blur, tab hide, and aim-lerp interruptions keep their existing state semantics. Any reset to `WAITING` discards the old raw window; the next fresh input starts a new one.

When the gate is disabled:

- `lineRawGateActive` is false.
- No raw accumulation is needed.
- `rawFlickGateVisible()` and `rawFlickGateAllowsLanding()` return true.
- The line behaves exactly like the current build with `straightLineFlickRequired: false`.

Same-key stays:

- `isSameKeyStay()` is unchanged.
- A stay draws no line and is exempt from the raw gate.
- The stay still counts as connected for perfect stacking and as a cross-word connector.
- A player can click a repeated letter slowly; that is the stay rule, not a flick. This plan does not add a speed requirement to stays.

Short links:

- The short-link seed and popped-target fallback from plan 017 remain unchanged.
- The raw gate is evaluated at target entry. A fast short flick can be hidden until the gate qualifies, then draws its tiny bridge; a slow short drag never draws.
- A one-step short hop evaluates at tracking start. If the raw average passes, the bridge is allowed; if not, it fails silently.

---

## 7. Removing the rendered speed gate

This plan removes, rather than layers under, the rendered speed logic:

- Remove `straightLineStartSpeed` from `CONFIG`.
- Remove the `linePeakTrustedSpeed` state variable and all of its resets.
- Remove `noteTrustedDepartureSpeed()` and its calls.
- Remove the rendered speed comparison from `beginTrackingFromDepartureSample()`.
- Remove the `departureSpeed` parameter from `beginTrackingFromDepartureSample()` and both call sites.
- Remove the on-key rendered-speed recording from the `ARMED`/`DEPARTURE` branches.
- Restore the `DEPARTURE` comment to say inside-key movement is irrelevant to score, direction, geometry, settle state, and visuals. Raw on-key movement still feeds the raw gate through separate raw events.
- Remove the old arm-direction peak-reset line that only existed for `linePeakTrustedSpeed`.

`straightLineFlickRequired` stays and now means: require the raw physical flick gate.

`beginTrackingFromDepartureSample()` still does everything else it does today:

- builds candidate geometry,
- computes the short-link seed/fallback,
- sets the tracking reference direction,
- publishes the line fields,
- schedules the settle/idle checks.

The line can now enter `TRACKING` while the raw gate is still hidden. That is intentional: direction/distance analysis continues, but no white line is shown until the physical flick qualifies.

---

## 8. Config

Replace:

```js
straightLineStartSpeed: 30, // rendered deg/s
```

with:

```js
straightLineFlickRequired: true, // true = require the raw physical flick gate.
straightLineFlickRawSpeed: 250,  // mouse units/second, averaged from fresh input to target entry.
```

No CSS, HTML, DOM, font, asset, or version change.

No runtime setter is added. The existing project pattern is to edit `CONFIG` and reload for tuning; a DevTools setter can be added later if requested.

---

## 9. Implementation steps

### Step 1 — Config and state

- Replace `straightLineStartSpeed` with `straightLineFlickRawSpeed`.
- Keep `straightLineFlickRequired`.
- Add the raw-gate fields from section 3 near the existing line state.
- Add `resetRawFlickGate()` and call it from `resetStraightLineData()`.

### Step 2 — Remove the rendered speed gate

- Remove `linePeakTrustedSpeed`, `noteTrustedDepartureSpeed()`, and all calls/resets.
- Remove the speed comparison and `departureSpeed` parameter from `beginTrackingFromDepartureSample()`.
- Update both call sites to pass only `(deltaYaw, deltaPitch, magnitude, now)`.
- Restore the `DEPARTURE` branch comment and the old on-key comments.
- Remove the `straightLineStartSpeed` documentation references.

### Step 3 — Raw input recording

- Add `rawEventTime()`, `rawFlickSpeed()`, and `recordRawFlickMovement()`.
- In `armStraightLineFromFreshInput()`, initialize the raw gate on `WAITING -> ARMED`.
- In the `mousemove` handler, after `armStraightLineFromFreshInput(event)`, call `recordRawFlickMovement(event)`.
- Do not record raw movement when the gate is disabled, finalized, or inactive.
- Do not count raw events after target entry.

### Step 4 — Running qualification and visibility

- Add `rawFlickGateRequired()`, `rawFlickGateVisible()`, `updateRawFlickGateForTracking()`, `evaluateRawFlickGateAtTargetEntry()`, and `renderActiveLineIfAllowed()`.
- Add `lineRawWasVisible` updates wherever the active line is actually rendered: the tracking path, the final target-entry pass, `landStraightLine()` after the final pass, `updateStraightLineVisual()`, and the active-line branch in `applyConfig()`. Use `renderActiveLineIfAllowed()` for these active-line renders where possible.
- In the `TRACKING` branch, evaluate target entry **before** the `straightLineMinStep` early return, then update the running gate before rendering and settling.
- Render the active line only through `renderActiveLineIfAllowed()`.
- Guard `updateStraightLineVisual()`, the active-line branch in `applyConfig()`, and the pre-break render in `resolveStraightLineFullStop()` with the same visibility rule.
- Do not touch committed line rendering or transfer consumption.

### Step 5 — Target entry and landing

- Detect target entry via `isAimedAtRequiredTarget()` at tracking start, in the tracking branch **before the min-step early return**, and as a safety check in settle/landing resolution.
- Run the final gate at target entry.
- Add `rawFlickGateAllowsLanding()` and require it in `landStraightLine()` and the settle/full-stop paths.
- Deactivate the raw gate when landing finalizes.
- If the final gate fails, break the attempt; never land or bank.

### Step 6 — Failure rendering

- Extend `breakStraightLine()` with a render-last-geometry control and a gate-aware visibility check.
- A never-qualified hidden candidate must not paint a white or grey line for **any** break reason (direction, off-target, raw-speed).
- A candidate that was actually rendered may use the existing grey fade.
- Add `failRawFlickGate(reason, wasVisible)`.
- Remove or gate the pre-break render in `resolveStraightLineFullStop()`.
- Confirm no stale fade timer can hide a newly acquired line.
- Deactivate the raw gate on every break, not only raw-speed failures, so no later raw event can mutate a broken attempt.

### Step 7 — Documentation

Update `docs/project_rules.txt`:

1. Replace the initial-flick speed section with the raw physical gate:
   - raw mouse units/second,
   - window from fresh input to target entry,
   - running and final check,
   - `straightLineFlickRawSpeed`,
   - `straightLineFlickRequired`.
2. Restore/clarify on-key movement:
   - It contributes no distance, points, direction, settle distance, geometry, or visuals.
   - It feeds only the raw flick statistic.
3. Update LINE CANDIDATE AND VISIBILITY:
   - The line can enter TRACKING hidden.
   - It becomes visible only when the running raw gate qualifies.
   - A visible line that drops below the threshold grey-fades; a hidden line fails silently.
   - Target entry runs the final gate.
4. Update landing:
   - Landing requires the final raw gate pass.
   - Existing settle/full-stop rules are otherwise unchanged.
5. Update same-key stays:
   - Stays are exempt from the raw gate.
6. Update the config parameter list:
   - Remove `straightLineStartSpeed`.
   - Add `straightLineFlickRequired: true` and `straightLineFlickRawSpeed: 250`.
7. Update plan 017's status/revision notes to say the rendered speed gate is superseded by plan 018. Do not rewrite plan 017's other decisions.

Do not change `docs/ideas.txt`, `info.txt`, or the version.

### Step 8 — Verification

Run the checks in section 11 and the manual matrix in section 10.

---

## 10. Behavior matrix

| Scenario | Raw gate | Line | Points / stack |
| --- | --- | --- | --- |
| Fast short flick, adjacent keys | Average meets threshold early or at entry | Bridge appears when qualified; lands normally | Normal short-link points; connected |
| Slow drag, adjacent keys | Average never meets threshold | No line, no grey line | Zero line points; normal outline point still paid; missed stack link |
| Fast long flick | Meets threshold | Normal live line | Normal points; connected |
| Slow drag, long keys | Never meets threshold | No line | Zero line points; normal outline point; missed |
| Fast flick, then slow drag before target | Qualifies early; average drops below threshold | White line shows, then grey-fades before target | Zero line points; normal outline point; missed |
| Slow drag that curves or settles off-target | Hidden candidate breaks for direction/off-target | No line and no grey line | Zero line points; normal outline point; missed |
| Visible line that later breaks direction | Qualified and rendered | Grey fade | Zero; missed |
| Slow start, then fast finish | Qualifies late | Line appears late and draws the accumulated geometry | Points if it lands; connected |
| One-step short jump | Final evaluated at tracking start | Bridge allowed or silent | Short-link points if passed |
| Same-key double letter | Exempt | No line, outline only | Outline point; connected stay |
| Cross-word same-key connector | Exempt | No line | Held word confirmed; no connector line |
| Cross-word adjacent short link | Raw gate applies | Tiny bridge | Held word confirmed |
| Gate disabled | Inactive | Existing behavior | Slow drags pass, as chosen |
| Click before target entry/landing | Not finalized | No commit | Zero; missed |
| Pointer lock/blur/lerp interruption during ARMED/DEPARTURE | Window reset to WAITING (if on departure key) | No stale line | Existing interruption semantics |
| Pointer lock/blur/lerp interruption during TRACKING/LANDED | Gate inactive; attempt breaks | Grey (if visible) or hidden | Existing |

---

## 11. Test plan

### 11.1 Static

- `node --check script.js` passes.
- No stale references to `straightLineStartSpeed`, `linePeakTrustedSpeed`, `noteTrustedDepartureSpeed`, or `departureSpeed` remain.
- No new dependencies or project files.

### 11.2 Headless page checks

Load the actual page in headless Chrome (as used for plan 017 verification) and confirm:

- No runtime or console errors.
- 26 keys in each keyboard layer.
- `CONFIG.straightLineFlickRequired` and `CONFIG.straightLineFlickRawSpeed` exist with expected values.
- The old rendered speed config/function references are gone.
- Synthetic raw movement can be fed through the raw recorder without errors.

### 11.3 Deterministic raw-gate tests

Using a headless page and direct state setup, test:

1. **Fast short link:** arm, feed a high raw speed across an adjacent-key traversal, enter tracking, reach target entry. Expect qualified, visible, final passed, landing allowed.
2. **Slow short drag:** arm, feed a low raw speed over a long time, enter tracking, reach target entry. Expect never visible, final failed, `BROKEN`, no landing.
3. **Fast flick then slow drag:** qualify early, then feed slow raw events until the average drops below threshold. Expect a visible line that breaks/grey-fades before entry.
4. **Slow start then fast finish:** feed slow events, then fast; expect qualification when the average crosses and a line that can land if it settles.
5. **One-step short link:** target entry at tracking start; expect final evaluation and correct pass/fail.
6. **Gate disabled:** feed a slow drag; expect no raw gate, visible line, and landing under existing rules.
7. **Same-key stay:** confirm the raw gate is not required and the stack link is connected.
8. **Single-event window:** confirm the 1 ms floor does not crash and a single fast event can pass.
9. **Interruptions:** pointer lock loss, blur, lerp toggle, and tab hide mid-attempt; confirm raw metrics reset and no stale line appears.
10. **Threshold boundary:** raw speed just below/above the configured threshold; confirm the running/final behavior.
11. **Hidden direction/off-target break:** a never-qualified candidate that breaks for direction or off-target settle must not render a white or grey line. A previously visible candidate that breaks for the same reason must grey-fade.
12. **Full-stop path:** a hidden candidate that reaches a confirmed full stop off-target must not paint the last geometry immediately before breaking.
13. **Below-min-step target entry:** a small movement that enters the target must finalize the raw gate rather than being skipped by the min-step early return.
14. **Rerender paths:** resize, `applyConfig()`, and `updateStraightLineVisual()` must not reveal a hidden candidate line, and must not hide a qualified visible line.

### 11.4 Manual play

- Tune `straightLineFlickRawSpeed` by playing both short and long links.
- Test with aim lerp on and off.
- Test both `straightLineFlickRequired` values.
- Confirm a slow drag never shows a line or perfects a word.
- Confirm a short adjacent flick feels possible and does not require exaggerated motion.
- Confirm a fast flick followed by a slow adjustment fails/fades as intended.
- Confirm double letters and same-key connectors still work.
- Confirm score/outlines/stack behavior otherwise unchanged.

---

## 12. Risks and open decisions

1. **Starting the raw window at fresh input includes on-key movement and pauses between raw events.** That is deliberate: it measures the physical commitment of the whole outgoing stroke. A pause after the final raw movement before the rendered target entry is not counted, because the gate uses raw timestamps rather than the lerped entry time. If the on-key portion feels too strict, an alternative is to start the clock at the first outside-key raw movement, but that requires a one-step fallback and allows a pause before the flick. This plan chooses the stricter, simpler whole-stroke average.
2. **Raw units are DPI/OS dependent.** A high-DPI mouse produces more raw units for the same hand movement. The threshold is tunable, and the game's `mouseSensitivity` already changes aim mapping. If this becomes a problem, a future plan can normalize the gate; it is out of scope here.
3. **A very fast burst can carry a subsequent slow drag above the average for a while.** The running drop check catches a long enough slowdown; the final target-entry check is authoritative. A short fast burst followed by a moderate drag may still pass because the overall stroke was fast. This includes fast movement while still on the departure key, which is part of the window; a quick jiggle followed by a slow gap drag can inflate the average. Direction rules catch a non-straight jiggle, but a straight fast burst followed by a slow continuation can pass if the average stays above the threshold. Exact policing of every segment would require a rolling minimum-speed rule and may punish the intended gentle landing.
4. **The rendered settle rule is unchanged.** A raw-fast stroke that never exceeds `straightLineSettleSpeed` in rendered space may still fail to land. That is existing landing behavior; this plan does not replace the settle rule with raw speed. If play-testing shows raw-fast short flicks cannot settle, that is a separate landing-rule plan.
5. **The line can appear mid-stroke.** A slow start then fast finish qualifies late and draws the accumulated geometry at that point. This follows the candidate model; it is not a historical trail.
6. **A never-qualified line is silent.** A slow drag gets no white or grey line, only a missed stack link and zero line points. This is the desired anti-drag feedback. A previously visible line that fails gets grey fade.
7. **One-event windows use a 1 ms floor.** This is an approximation for an instantaneous jump. A slow drag cannot cross in one event; a deliberate fast flick can. A tiny one-event jitter can also look instantaneous; the line's geometry, target distance, and settle rules still constrain it, but if that becomes exploitable, a minimum raw distance is a likely follow-up. If raw event timestamps behave poorly, the floor may need adjustment.
8. **Removing `straightLineStartSpeed` changes the config surface.** The new config is explicit about raw units. No external API depends on the old value.
9. **Raw gate and double letters.** Stays remain exempt, so repeated letters can be clicked slowly. The anti-drag challenge applies to actual line transitions, not stays.
10. **A failed line still advances the word and pays its outline point.** Every correct click keeps its normal outline and `keyOutlinePoints`; the raw gate removes only the line points and the perfect-stack connection. If a slow drag should also lose the outline point or fail to advance the word, that is a separate rule change and is out of scope here.
11. **The gate is line-only.** It does not display a timer, score penalty, or judgement; it simply prevents a slow drag from producing a qualifying line. This preserves the project's no-benchmark direction.

---

## 13. Out of scope

- Changing the existing settle, full-stop, landing, or score rules.
- Changing short-link seed/fallback behavior, line geometry, outline release, word banking, or stack eating.
- Adding a raw-speed requirement to same-key stays.
- Changing the fact that a correct click advances the word and earns its normal outline point even when its line fails.
- Replacing the rendered settle rule with raw speed.
- New UI, labels, timers, accuracy ratings, ranks, or judgement language.
- A runtime setter for the threshold.
- Changing aim lerp, mouse sensitivity, camera limits, or key curvature.
- New files, assets, fonts, libraries, build tools, or dependencies.
- A version bump.
- Committing the existing uncommitted work.

---

## 14. Approval checklist

- [x] `straightLineFlickRawSpeed` is in **raw mouse units per second**, not rendered degrees and not scaled by `mouseSensitivity`.
- [x] The raw window runs from fresh input arming the attempt to first target entry, includes on-key movement, and uses raw event timestamps rather than rendered target-entry time.
- [x] A slow drag never shows a line; a fast short flick can qualify and show.
- [x] The line can enter `TRACKING` hidden and become visible only when the running raw average qualifies.
- [x] A visible line that slows below the gate gets the grey fade; a never-visible line fails silently for **any** break reason, including direction and off-target.
- [x] Final target-entry raw gate is required before landing.
- [x] Same-key stays remain exempt.
- [x] The rendered peak-speed gate, `straightLineStartSpeed`, and `linePeakTrustedSpeed` are removed rather than layered underneath.
- [x] Initial threshold `250` raw units/s is acceptable as a tuning starting point.
- [x] A failed slow drag still advances the word and pays its normal outline point; only line points and the perfect-stack connection are blocked.
- [x] Plan 017 is marked as superseded on this speed-gate point, and project rules are updated before implementation is considered complete.

---

## 15. Second-pass review notes

This plan was rechecked against the current `script.js`. The following points were tightened for implementation:

- Raw failure visibility now covers **all** active-line breaks, not only raw-speed failures. A hidden candidate that breaks for direction, off-target settle, interruption, or raw speed must not paint a white or grey line. This requires a gate-aware break path and a render guard in `resolveStraightLineFullStop()`.
- Target-entry finalization must run **before** the `straightLineMinStep` early return in the tracking branch, because a below-min-step movement can be the target entry.
- The final pass always sets `lineRawQualified` and renders the line if it was hidden but the final average passed. It no longer skips rendering just because the running gate had qualified earlier without a paint.
- The active-line render call sites are explicitly inventoried: tracking, `updateStraightLineVisual()`, the active branch of `applyConfig()`, `landStraightLine()`, and the removed/gated pre-break render in `resolveStraightLineFullStop()`. `lineRawWasVisible` must be set at each actual paint.
- The threshold reader falls back to `250` for missing, zero, malformed, or non-positive values so a bad config cannot qualify every stroke.
- The raw clock is based on raw event timestamps, so a pause after the last raw movement before the rendered target entry does not lower the average; pauses **between** raw movement events do. The risk notes say this explicitly.
- A failed line still advances the word and pays its normal outline point; only line points and the perfect-stack connection are blocked. This is documented so it is an intentional non-goal, not an oversight.
- The initial raw threshold is `250` units/s, lower than the old rendered `30` deg/s equivalent, specifically to avoid recreating the adjacent-key failure. It remains a tuning starting point.
- No project code was changed during this second pass; the implementation followed afterward in `script.js` and `docs/project_rules.txt`, with the project later moving to `0.3.0` and `0.4.0`.
