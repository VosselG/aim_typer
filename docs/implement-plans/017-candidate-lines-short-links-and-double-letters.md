# 017 — Candidate lines, short links, and double-letter links

**Status:** implemented under aim_typer `0.2.0`; included in the later `0.3.0` and `0.4.0` project versions. This document remains the implementation record. Its rendered initial-flick speed gate was superseded by plan 018, then by plan 019; the short-link and same-key work remains current.
**Version:** initially `0.2.0`; the project was later bumped to `0.3.0` and then `0.4.0`.
**Builds on:** the current working tree, which contains the uncommitted perfect-word-stacking, clicked-key-outline, consumption-head, and edge-locked-aim-line work. This plan does not commit, refactor, or reinterpret that existing work.

---

## 1. Goal

Fix the two cases where a perfect-word streak breaks for reasons the player cannot see or control:

1. **Double letters.** A doubled letter (for example `apple`'s `pp`) can never be joined by an aim line because the player is already on the same physical key. The word can therefore never count as perfect.
2. **Nearby keys.** A short hop between adjacent or near-adjacent keys often produces no line because the initial-flick speed check is performed at the exact moment the crosshair leaves the departure key, which is the slowest part of a short eased flick. The short link then fails before it can exist.

At the same time, adopt the user's requested model:

> The line rules go from "these rules create the line" to "these rules show the line that is already created."

A correct click still starts a link candidate. The candidate records the outgoing stroke. The existing straight-line rules become qualification/visibility gates over that candidate instead of being the thing that brings the geometry into existence. A candidate that never qualifies remains silent. A qualified line that later breaks keeps the existing grey fade.

The user has also approved:

- A same-key transition where the player stays on the key counts as connected, draws no line, and earns only the key outline's point.
- A short link may draw only a tiny bridge between two outlines and may score very little; that is fine.
- A toggle for the initial flick requirement. **Default `true` means the requirement is enforced** (current behavior). Flipping it to `false` removes only the speed gate so it can be tested.
- No change to the existing landing/settle rules, line visuals, score display, outlines, word banking, or stacking visuals beyond the above.

---

## 2. Current behavior and root causes

### 2.1 Double letters

`fireAtCrosshair()` decides whether a transition was joined by looking at `committedLineRef`, which is only non-null when the incoming stroke was `LANDED` and committed. A same-key stay has no departure to another key, so it can never produce that ref. The stacking branch then either sets `currentWordHasMissedLink = true` or, at the first letter of the next word, eats the held stack as a failed connector. The word can never be perfect.

There is no geometry problem here. There is simply no representation of "connected with no line."

### 2.2 Nearby keys

The current order of operations is:

1. The next target begins in `WAITING`.
2. Fresh raw mouse input arms `ARMED`.
3. When the rendered crosshair leaves the departure key, `beginTrackingFromDepartureSample()` checks `renderedAimSpeed` against `straightLineStartSpeed` (currently `30` deg/s).
4. Only if that passes does `TRACKING` begin and the line appear.
5. The boundary-crossing sample contributes no score; `currentLineDistance` starts at `0`.
6. The line must then settle or reach a confirmed full stop before a click can commit it.

For an adjacent key, the crosshair has very little distance to travel after leaving the departure key, and the eased aim is already decelerating as it approaches the target. The exit sample can be around `19` deg/s even for a deliberate short flick. The check fails silently: no line, no warning, and the word's perfection is lost. This matches the reported near-key behavior.

There is a second, less obvious short-hop problem. With a single rendered step, the first sample outside the departure key can already be inside the target. Because that boundary sample earns no distance, the line can start with `currentLineDistance = 0`. If the player then stops and clicks, `straightLineMinSettleDistance` may never be reached, so the stroke cannot land even though the candidate geometry exists. This matters most when aim lerp is off and one mouse event jumps the crosshair across the gap.

### 2.3 What is not the cause

- It is not a rendering/layering problem. The aim-line world, outlines, and pool are working.
- It is not the double-letter stacking code being wrong; there was simply no "connected without a line" input for it.
- It is not a request to remove the normal landing rules. A normal stroke must still leave cleanly, stay straight, settle, and land before the click; clicking while tracking still banks nothing.

---

## 3. Decisions and constraints

1. **Keep `lineState` as the single authoritative lifecycle.** Do not add a second set of lifecycle booleans. The candidate model is a description of the existing records, plus one numeric speed statistic. `WAITING`, `ARMED`, `DEPARTURE`, `TRACKING`, `LANDED`, and `BROKEN` keep their current meanings.
2. **Preserve landing/settle.** No click-time landing, no removing `straightLineSettleSpeed`, `straightLineSettleConfirmMs`, `straightLineMinSettleDistance`, or the full-stop endpoint logic. A click while the line is still `TRACKING` is still not a banked line.
3. **Same-key stay only when the key was never left.** If the player leaves the same key and returns, the normal aim-line rules apply. A landed return line connects the link. A failed return does not silently become a stay.
4. **Cross-word same-key connectors use the same stay rule.** If a word ends on a key and the next word starts on that same key, staying on it counts as a straight connector, with no line. This is included because otherwise a perfect chain can break at a word boundary with no player action. It is flagged for approval in section 8.
5. **Short-link edge distance is limited to the case that needs it.** When the first outside-key sample already lies on the target, the drawn bridge from the departure edge to the arrival edge is the line's initial scored distance. If the target is still popped and its resting arrival edge cannot be found, the fallback seeds the departure-edge-to-current distance instead. Otherwise scoring starts after the first outside sample exactly as today, so scores for lines that already qualified do not change.
6. **Flick check uses the fastest trusted departure speed, not only the exit sample.** This is the direct fix for short hops. It can be disabled with the new config toggle.
7. **No new DOM, CSS, HTML, font, asset, library, build step, or version change.** The change is in `script.js` plus the matching rule documentation.
8. **No change to the between-word IDLE rule.** The candidate still begins when the next word actually appears. Movement during `nextWordDelayMs` is not reconstructed. Cross-word links still require the crosshair to be on the previous word's last key when the next word appears, exactly as today.

---

## 4. Design

### 4.1 Candidate-first framing

The existing globals already hold most of a line candidate:

- `lineDepartureKeyLetter`, `lineOriginYaw/Pitch`
- `lineStartYaw/Pitch`, `lineEndYaw/Pitch`
- `currentLineDistance`, `currentLinePoints`
- `lineReferenceDirX/Y`, `lineHasBeenAboveSettleSpeed`
- `lineState` as the authoritative lifecycle

The only missing pre-qualification datum is the fastest trusted departure speed. Add one numeric stat:

```js
let linePeakTrustedSpeed = 0; // deg/s. Fastest trusted rendered movement since fresh input (ARMED direction guard, DEPARTURE state trust).
```

No new boolean state flags. No new lifecycle enum.

The visibility model remains:

| State | Candidate exists? | Line visible? | What the rules do |
| --- | --- | --- | --- |
| `WAITING` | Yes, waiting for fresh input | No | Nothing is scored or shown |
| `ARMED` | Yes, fresh input accepted | No | Trusted speed and direction are established |
| `DEPARTURE` | Yes, crosshair still on the departure key | No | Inside-key movement is preparation only |
| `TRACKING` | Yes, key has been left | Yes, grows live | Direction/distance/settle rules apply |
| `LANDED` | Yes, endpoint confirmed | Yes, frozen | Click may commit |
| `BROKEN` | No | No (or the existing grey fade if it had qualified) | Candidate is terminal for this target |

The table describes the gating state. Actual paint still happens on the existing tracking-sample or landing-confirmation render path, so a one-step short link appears when its landing confirms.

The create→show inversion is implemented where it matters for this bug: when the crosshair leaves the departure key, **compute the candidate geometry first**, then apply the flick speed gate, then publish it into the line globals and enter `TRACKING`. The pre-existing arm-direction and min-step guards keep their current position before this preparation; only the flick comparison moves behind the geometry. A failed speed gate discards the candidate without ever showing it. This makes the flick rule a visibility gate over a stroke that already exists, while preserving today's visible behavior for every normal line.

### 4.2 Same-key stay rule

A transition is a **same-key stay** when all of these are true at the moment of the correct click:

- The clicked letter is the current required target (already guaranteed by the click path).
- `CONFIG.straightLineEnabled` is true.
- `lineDepartureKeyLetter === clickedLetter`.
- `lineState` is `WAITING`, `ARMED`, or `DEPARTURE`.

Those three states are only entered while the crosshair is on the departure key, and the click itself confirms the crosshair is still on the clicked key. If the player had left, the state would normally be `TRACKING`, `LANDED`, or `BROKEN`; none of those qualify. A leave-and-return that happens entirely between rendered samples can still be misclassified as a stay; that is an accepted limitation (section 8).

Behavior of a stay:

- No aim line is created, drawn, scored, consumed, or added to `committedWordArcs`.
- `committedLineRef` stays `null`.
- The key still receives its normal clicked-key outline through `registerCorrectClickKeyOutline()`.
- The outline still pays `keyOutlinePoints` (default `1`) at its existing release point, with no score beat. A stay has no arrival line; its departure line is resolved by the next click as usual. If the next transition is a normal line, the outline releases when that outgoing line starts being eaten. If nothing leaves the key, it waits for its word/stack eating to finish.
- For perfect-word stacking, the stay counts as a joined transition: it must not set `currentWordHasMissedLink`, and it must not eat a held stack at a word connector.
- If the same key was left and returned, the stay rule is false. A landed return line connects the link; a non-landed return click is a missed link, as today.

The same rule is applied on the first letter of a new word when a held word is waiting for its connector. A same-key connector confirms the held word and joins the stack with no connector line. For a cross-word connector, the stay observation starts when the next word appears; a leave-and-return entirely during `nextWordDelayMs` is not observable, so being back on the key at word appearance is treated as a stay.

### 4.3 Short links

A short link is not a new state. It is either of these cases at tracking start:

- The first rendered outside-key orientation is already inside the target key's resting face, so `findArrivalKeyEdge()` returns an arrival edge and `lineArrivalLocked` is true immediately.
- The live crosshair is already on the required target even though the popped active target is covering its resting face, so the resting arrival edge cannot be found. This uses the existing edge fallback plus the seed described below.

In both cases the line starts already at the target rather than in open space. Geometry is unchanged in the preferred case: the line starts on the departure key's resting edge and ends on the target key's resting edge, producing a tiny bridge between the two outlines. The user has approved that look. In the fallback case the end is the current orientation until a later sample finds the resting edge.

Scoring change, limited to this case:

- Compute the angular length of that bridge:
  `hypot(arrivalEdge.yaw - departureEdge.yaw, arrivalEdge.pitch - departureEdge.pitch)`.
- Seed `currentLineDistance` with that value and `currentLinePoints` with `distance * straightLinePointsPerDegree`.
- This makes a one-step short hop score its small visible length instead of `0`, and gives the settle rule a real distance to work with.
- If the first outside sample is not already on the target (the normal case, including an adjacent hop whose first outside sample is in the gap), keep the existing zero start. Scores for lines that already qualified are untouched.
- If the first outside sample is on the target by the live hit test but the resting arrival edge cannot be found (the popped active target can cover its resting face), seed the distance from the departure edge to the current orientation and leave the line end at the current orientation. This is the existing edge fallback plus a short-link seed. It only applies when the crosshair is already on the target, so normal lines are unaffected. Later samples can find and lock the resting arrival edge if the camera moves far enough into it.
- Later tracking samples still add rendered path distance exactly as today, including movement inside the target after the endpoint is locked.
- The line's visible bridge can be shorter than its final points if the player keeps moving inside the target; that is existing behavior for all lines, not a new inconsistency.

Publishing at `TRACKING` adds no new render call. As today, the line is drawn by the next tracking sample or when landing confirms; a one-step short hop therefore becomes visible when its idle confirmation lands it. If the departure or arrival edge cannot be found, the existing fallback applies. When the live crosshair is already on the target, the fallback still seeds the entry distance so the short link can settle; the line end remains the current orientation unless a later sample finds the resting arrival edge.

The flick, direction, settle, and landing rules still apply. A short link does not skip the landing requirement.

### 4.4 Initial flick check

New config:

```js
straightLineFlickRequired: true, // true = enforce straightLineStartSpeed when the departure key is left. false = no flick speed gate.
```

The name describes the requirement, not its removal. `true` preserves today's behavior. The user will flip it to `false` to experiment.

When enabled, the check uses the fastest trusted rendered speed observed from fresh input **through the boundary-crossing sample**:

- In `ARMED`, a meaningful sample is trusted when the configured arm-skip samples have been consumed and its rendered direction broadly agrees with the latest raw input direction (`dot >= 0.5`), the same guard used today.
- In `DEPARTURE`, the state is only entered after a trusted direction agreement, and raw direction is deliberately cleared on entry. Meaningful rendered movement while the crosshair remains on the departure key is therefore trusted without re-checking `lineArmRawDir` (which is zero in that state).
- The boundary-crossing sample is included as `Math.max(linePeakTrustedSpeed, renderedAimSpeed)`. From `ARMED` it already passes the arm-direction guard; from `DEPARTURE` it becomes the new tracking reference.

Untrusted residual lerp motion in `ARMED` does not contribute. When the existing arm-direction guard rejects a sample, reset `linePeakTrustedSpeed` to `0` so a stale earlier peak cannot qualify a later movement.

This is not a guarantee that every short hop passes while the flick requirement is on. A genuinely slow move can still fail by design; the toggle is for experimenting with a no-flick feel.

Peak speed is only the initial-flick gate. It does not feed `lineHasBeenAboveSettleSpeed`, settle distance, direction reference, landing, or scoring; those keep their existing rendered-speed and distance sources.

When disabled:

- The speed comparison is skipped.
- The departure still has to be a real movement (`magnitude > 0`) and pass the existing arm-direction guard where that guard applies. `DEPARTURE` was itself entered only after that trust was established.
- Direction, distance, settle, landing, and break rules are unchanged.
- A slow departure that never exceeds `straightLineSettleSpeed` will still not become a valid landing, because the settle rule still requires a genuine moving phase. This is intentional.

### 4.5 What stays exactly the same

- All seven lifecycle states and their interruption semantics.
- `straightLineStartSpeed` default (`30` deg/s) when the flick requirement is enabled.
- `straightLineBreakAngle`, `straightLineMinStep`, `straightLineSettleSpeed`, `straightLineSettleConfirmMs`, `straightLineMinSettleDistance`, `straightLineResumeBreakSpeed`, `straightLineLandedExitGraceMs`.
- The rule that only `LANDED` may bank points.
- The silent/explicit broken-line distinction: failures before a line is visible are silent; a qualified line that breaks keeps the grey fade.
- Arc rendering, segment pooling, endpoint edges, consumption head, score beats, word-bank transfers, outline release rules, perfect-stack eating.
- Aim lerp, camera transform, environment, confetti, score display, outlines' visual treatment.
- Between-word timing and the "no reconstruction from open space" opportunity rule.
- The current uncommitted stacking/outline/head implementation.

---

## 5. Implementation steps

### Step 1 — Config

In `CONFIG`, beside `straightLineStartSpeed`:

```js
straightLineFlickRequired: true, // true = enforce the initial-flick speed check; false = no speed gate.
```

No `applyConfig()` change is needed. The value is read at departure time. No CSS property, HTML, or version change.

### Step 2 — Add the one speed stat and reset points

Add near the other line state:

```js
let linePeakTrustedSpeed = 0;
```

Reset it in `resetStraightLineData()`:

```js
linePeakTrustedSpeed = 0;
```

Also reset it when a fresh input turns `WAITING` into `ARMED` in `armStraightLineFromFreshInput()`, before arming the new attempt. Do not reset it again while the same attempt stays `ARMED` and more raw input arrives; that is still the same outgoing stroke.

Reset it to `0` in the `ARMED` still-on-departure-key branch when the existing arm-direction guard rejects a sample (`armDot < 0.5`). That branch already clears the candidate geometry; clearing the stale peak keeps the next trusted window honest.

Update the existing `DEPARTURE` branch comment in `sampleRenderedAim()` (currently "Inside-key movement is deliberately irrelevant...") to note the one exception: on-key movement may update `linePeakTrustedSpeed` for the initial-flick gate, while still contributing nothing to distance, points, direction reference, settle distance, or geometry.

No new booleans and no new state enum. `lineState` remains the only lifecycle source of truth.

### Step 3 — Record trusted departure speed

Add a small helper near the aim sampling helpers:

```js
function noteTrustedDepartureSpeed(magnitude, deltaYaw, deltaPitch, requireRawDirection) {
  if (!(magnitude > 0)) return;

  const minStep = Math.max(0, Number(CONFIG.straightLineMinStep) || 0);
  if (magnitude < minStep) return;

  if (requireRawDirection) {
    const hasArmDirection = lineArmRawDirX !== 0 || lineArmRawDirY !== 0;
    if (!hasArmDirection) return;

    const dirX = deltaYaw / magnitude;
    const dirY = deltaPitch / magnitude;
    if (lineArmRawDirX * dirX + lineArmRawDirY * dirY < 0.5) return;
  }

  linePeakTrustedSpeed = Math.max(linePeakTrustedSpeed, renderedAimSpeed);
}
```

Call it only in the two "still on the departure key" branches of `sampleRenderedAim()`:

- In `ARMED`: after the arm-skip count has reached zero and after the direction-agreement guard passes, call it with `requireRawDirection = true`, before switching to `DEPARTURE` and before `lineArmRawDirX/Y` are cleared.
- In `DEPARTURE`: on every meaningful sample while the crosshair is still on the departure key, call it with `requireRawDirection = false`, before the existing early return. Raw direction is intentionally zero in this state; the state itself is the trust signal.

Do not call it in `WAITING` (no fresh input), in `TRACKING`, or on the key-exit sample. The exit sample is included separately below.

On the key-exit samples, compute the value passed to tracking as:

```js
const departureSpeed = Math.max(linePeakTrustedSpeed, renderedAimSpeed);
```

Pass that value into `beginTrackingFromDepartureSample()`. This includes the boundary-crossing sample and uses the exit sample's own speed when no earlier trusted sample was recorded. Do not write the exit sample back into `linePeakTrustedSpeed`; it only participates in this comparison.

### Step 4 — Make candidate geometry first and the flick gate second

Rework `beginTrackingFromDepartureSample()` into three stages. The state/magnitude guards remain at the top. Update its signature to `beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now, departureSpeed)` and update both call sites: the `ARMED` key-exit branch and the `DEPARTURE` key-exit branch. Each call passes `Math.max(linePeakTrustedSpeed, renderedAimSpeed)`.

#### Stage 1: build candidate geometry (not yet visible)

```js
const departureEdge = findDepartureKeyEdge(
  lineDepartureKeyLetter,
  cameraYaw - deltaYaw,
  cameraPitch - deltaPitch,
  cameraYaw,
  cameraPitch
);

const candidateStartYaw = departureEdge ? departureEdge.yaw : cameraYaw;
const candidateStartPitch = departureEdge ? departureEdge.pitch : cameraPitch;
let candidateEndYaw = cameraYaw;
let candidateEndPitch = cameraPitch;

const startArrivalEdge = findArrivalKeyEdge(
  currentRequiredLetter(),
  candidateStartYaw,
  candidateStartPitch,
  cameraYaw,
  cameraPitch
);

if (startArrivalEdge) {
  candidateEndYaw = startArrivalEdge.yaw;
  candidateEndPitch = startArrivalEdge.pitch;
}

// The active target is popped, so the live hit test can enter it before its
// resting face. This fallback keeps a short link scorable without changing
// the resting-edge drawing rule.
const aimedAtTargetOnEntry = isAimedAtRequiredTarget();
const hasShortLinkSeed =
  Boolean(startArrivalEdge) || (Boolean(departureEdge) && aimedAtTargetOnEntry);
```

This is the line "already created." It uses cached resting faces, exactly as the current start/arrival edge code does.

#### Stage 2: qualification gates

The existing arm-direction and min-step guards remain in `sampleRenderedAim()` before this function is entered. Only the flick comparison moves after the geometry preparation.

```js
if (CONFIG.straightLineFlickRequired !== false) {
  const startSpeed = Math.max(0, Number(CONFIG.straightLineStartSpeed) || 0);
  if (departureSpeed < startSpeed) {
    failStraightLineInitialFlick("slow-start");
    return false;
  }
}
```

Using `!== false` keeps current behavior if the config key is ever missing during runtime iteration. A disabled gate skips only this comparison.

The existing direction/reference values are established after the gate:

```js
const dirX = deltaYaw / magnitude;
const dirY = deltaPitch / magnitude;
```

#### Stage 3: publish the candidate and enter tracking

```js
lineState = LINE_STATE.TRACKING;
lineArmSkipSamplesRemaining = 0;
lineArmRawDirX = 0;
lineArmRawDirY = 0;
lineReferenceDirX = dirX;
lineReferenceDirY = dirY;
lineLastValidDirX = dirX;
lineLastValidDirY = dirY;

lineStartYaw = candidateStartYaw;
lineStartPitch = candidateStartPitch;
lineEndYaw = candidateEndYaw;
lineEndPitch = candidateEndPitch;
lineArrivalLocked = Boolean(startArrivalEdge);

// Short-link entry distance only. Normal lines keep the old zero start.
// If the resting arrival edge is known, this is the drawn bridge length.
// Otherwise it is the departure-edge-to-current fallback distance.
if (hasShortLinkSeed) {
  currentLineDistance = Math.hypot(
    candidateEndYaw - candidateStartYaw,
    candidateEndPitch - candidateStartPitch
  );
  currentLinePoints =
    currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
} else {
  currentLineDistance = 0;
  currentLinePoints = 0;
}

const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
lineHasBeenAboveSettleSpeed = renderedAimSpeed > settleSpeed;
scheduleRenderedAimIdleCheck();
updateSettleCandidate(now);
return true;
```

The existing start-of-function resets of `currentLineDistance` and `currentLinePoints` move into this branch. The existing arrival-edge block is replaced by the stage-1/3 variables. Update the nearby comments so they describe the short-link entry seed and edge-origin scoring rather than "scoring starts at zero after the boundary."

The fallback uses the live aim hit test only to decide whether the first outside sample is already on the target. It does not change the resting-edge drawing rule or add a second hit-test path for normal scoring. If `departureEdge` is null, the fallback seed is not available and the existing behavior remains.

If the flick gate fails, none of the candidate geometry is assigned to the visible line globals, and the existing silent-failure path runs. No grey line is drawn for a pre-tracking failure, matching today.

The existing render call is not moved, so a newly published bridge is drawn by the next tracking sample or by the landing confirmation, exactly like any other line. A one-step short hop therefore shows its bridge when the idle/full-stop check lands it.

### Step 5 — Same-key stay detection

Add a helper near the stacking helpers:

```js
function isSameKeyStay(letter) {
  return Boolean(
    CONFIG.straightLineEnabled &&
    letter &&
    lineDepartureKeyLetter === letter &&
    (lineState === LINE_STATE.WAITING ||
      lineState === LINE_STATE.ARMED ||
      lineState === LINE_STATE.DEPARTURE)
  );
}
```

In `fireAtCrosshair()`, after `clickedLetter` is defined and before `consumeStraightLineForCorrectClick()` resets the line state, capture:

```js
const stayedOnSameKey = isSameKeyStay(clickedLetter);
```

Then update the stacking branch:

```js
if (stackingActive) {
  if (isFirstLetterOfWord) {
    currentWordHasMissedLink = false;
    if (heldWordAwaitingConnector) {
      heldWordAwaitingConnector = false;
      if (!committedLineRef && !stayedOnSameKey) {
        beginCompletedWordBankTransfer();
      }
    }
  } else if (!committedLineRef && !stayedOnSameKey) {
    currentWordHasMissedLink = true;
  }
}
```

No other change in `fireAtCrosshair()`. `registerCorrectClickKeyOutline(clickedLetter, committedLineRef)` still receives `null` for a stay, which is correct: no line touches the key. The outline's points and release behavior are unchanged.

The stay flag is only a local decision at the click. It is not persisted and does not add a second lifecycle.

### Step 6 — Documentation

Update `docs/project_rules.txt` in the existing sections:

1. **Straight-line lifecycle section.** Replace the "first trusted rendered sample outside the departure key performs..." bullet with the whole-departure-phase trusted-speed rule and the `straightLineFlickRequired` toggle. Clarify that on-key movement can now feed only the trusted-speed statistic; it still contributes no distance, points, direction reference, settle distance, or visible line geometry. State that the peak is used only for the flick gate and does not replace the settle-speed check.
2. **Straight-line lifecycle section.** Update the "silent slow-start" bullet to refer to the checked departure speed rather than only the first outside sample.
3. **Straight-line lifecycle section.** Update the boundary-crossing-distance bullet: the boundary sample adds no path distance, but when its orientation is already on the target, the departure-edge-to-arrival-edge bridge (or the live-target fallback distance) is the initial scored distance. Also correct the "visual/scoring start at the first outside-key rendered orientation" wording: the visible start remains the departure edge, and the short-link entry seed is the exception to the zero-distance start.
4. **Add a short "LINE CANDIDATE AND VISIBILITY" subsection** after the straight-line lifecycle section, stating:
   - `lineState` remains the one authoritative lifecycle.
   - The candidate records the outgoing stroke from fresh input.
   - Candidate geometry is prepared when the key is left; the flick speed gate is evaluated after that preparation, then the candidate is published or discarded. The existing arm-direction/min-step guards keep their current position before preparation.
   - Nothing is visible in `WAITING`/`ARMED`/`DEPARTURE`; pre-tracking failures are silent; post-tracking breaks keep the grey fade.
5. **Add a "SAME-KEY LINKS (DOUBLE LETTERS)" subsection**, stating:
   - Staying on the same key counts as connected with no line.
   - No line points; the normal key outline and its point still apply.
   - A same-key stay counts as a joined transition and as a straight word connector.
   - Leaving and returning uses normal line rules; the stay rule does not apply.
   - Detection uses the authoritative lifecycle states.
   - For a cross-word connector, stay observation starts when the next word appears; the between-word delay is not observed.
6. **Update PERFECT WORD STACKING.** In both the definition and the missed-link wording, include the same-key stay: "joined by a straight aim line or a same-key stay" and "not joined by a straight line or a same-key stay." State that a same-key connector confirms a held word with no connector line.
7. **Update CLICKED KEY OUTLINES.** Add one bullet: a same-key stay still gets an outline and pays its normal point; it draws no aim line.
8. **Update the initial-flick parameter text** to include `straightLineFlickRequired: true` and its meaning.
9. **AIM LINE EDGES.** Note that the short-link bridge uses the same departure/target edges and, in that one-step case, its angular length is also the first scored distance. If the popped target hides its resting edge, the existing fallback end applies and the seed uses the departure-edge-to-current distance.

Do not change `docs/ideas.txt`. Do not bump `info.txt`. Do not edit plans 001–016.

### Step 7 — Verification

No code is complete until the manual matrix in section 7 passes in a browser opened directly from `index.html`, with pointer lock, in both `aimLerpEnabled` states, and with the flick toggle in both positions.

---

## 6. Behavior matrix

| Scenario | Line | Points | Perfect stacking |
| --- | --- | --- | --- |
| Normal different-key link, clean flick, settles | Unchanged: grows live, edge-locked | Unchanged: existing path distance from first outside sample | Connected |
| Adjacent keys, eased flick, first outside sample in the gap | Bridge is published at tracking; drawn by the next tracking sample and grows only to the target edge | Existing path accumulation inside the target | Connected |
| Adjacent keys, one rendered step from inside departure to inside target | Bridge is published at tracking; drawn when the idle check lands it; arrival edge locked | Bridge angular length seeds the score; later movement adds | Connected |
| Adjacent target still popped; resting arrival edge not found | Fallback line end at the current orientation; entry distance seeded | Fallback entry distance; later samples add | Connected |
| Double letter, player never leaves the key | None | No line points; outline pays `keyOutlinePoints` when eaten | Connected (stay) |
| Double letter, player leaves and returns with a landed line | Normal line | Normal line points plus outline | Connected (line) |
| Double letter, player leaves and returns without a landed line | None / whatever the failed stroke leaves | Zero line points; outline still pays | Missed link (as today) |
| Cross-word same-key connector, player stays | None | No line points; outline pays | Held word confirmed; no connector line |
| Cross-word adjacent short link | Tiny bridge | Bridge/path distance | Held word confirmed |
| Slow entire departure, flick requirement on | None, silent | 0 | Missed link |
| Fast trusted motion earlier on the departure key, slow exit, direction still valid, flick requirement on | Line appears | Normal/short-link points | Connected |
| Slow departure, flick requirement off | Line may begin if the exit is a real movement | Normal points if it later settles/lands | Connected only if it lands |
| Click while line still `TRACKING` | Not committed | 0 | Missed link, as today |
| Pointer lock/blur/lerp toggle during `ARMED`/`DEPARTURE` | No stale line | Existing interruption semantics | Existing |

---

## 7. Manual test plan

Use a temporary word bank or temporarily set the current word for each case; revert the test edits before finishing. Do not commit test-only changes.

### 7.1 Baseline regression

1. A normal multi-letter word (for example `stone`, `river`) still produces live growing lines that start and end on the key outlines, settle, and bank their existing path distance.
2. For strokes that already produced a line, the per-line scoring math is unchanged. The short-link seed only applies when the first outside sample is already on the target; strokes newly accepted by the peak-speed check are intended additions.
3. A curved stroke still breaks at the configured angle and shows the existing grey fade.
4. A slow pre-departure stroke with no fast trusted movement and the flick requirement on still fails silently, with no grey line.
5. The score beat still fires when a line finishes being consumed; outlines still flash/release on the existing schedule.
6. Word banking transfers still consume oldest line first at `wordBankConsumeRate`.

### 7.2 Double letters

Force or wait for `apple`, `letter`, `screen`, `press`, `small`, or `button`.

1. Click the first of the doubled pair, then click the same key again without moving. No line appears. The outline remains. The word can be held as perfect.
2. Complete a word with a double letter and continue with a straight connector. The word joins the stack; the double-letter outline stays with the held stack.
3. Break a line elsewhere in the same word, then finish. The whole held stack is eaten as today; the double-letter outline flashes/releases with its 1 point.
4. For a double letter, leave the key and return with a landed line. This exercises the existing same-key line path: a line should appear and count as the connection. If the existing same-key return-line geometry misbehaves, treat that as a pre-existing issue rather than part of this plan.
5. For a double letter, leave and return without a landed line, then click. The transition is a missed link and the stack is eaten per the existing rules.
6. Confirm the double-letter stay contributes no line points, only the outline's point.

### 7.3 Nearby keys

1. Test horizontal neighbours (`a`/`s`, `s`/`d`, `q`/`w`, `e`/`r`) and vertical/diagonal near neighbours (`s`/`t`, `w`/`a`, `u`/`s`) using a temporary bank such as `["asdf", "qwer", "ston", "water", "mouse"]`.
2. With lerp on and the flick requirement on, a deliberate short flick that settles should now produce the tiny bridge and connect the stack. If your normal near-key movement is genuinely slow, this can still fail by design; repeat with `straightLineFlickRequired: false` to separate the speed gate from the rest.
3. With lerp off, make a single mouse movement from the departure key into the target and wait for the idle confirmation. The bridge should appear when the line lands, because the arrival edge is locked at tracking and the bridge length seeds the distance. Clicking before that confirmation still produces no line.
4. Repeat the same short link with the flick requirement off. It should still connect; verify that slow creep still does not settle unless it has a genuine moving phase.
5. Verify a short link's line points are small but nonzero, and that stacking treats the link as connected.
6. Verify a short link that is clicked before landing still does not commit. This is expected and unchanged.
7. Test a short link while the active target is still popped and its resting arrival edge is hard to reach. The link should still land and stack through the fallback seed; the visible end may be the current orientation under the target, which is the existing edge fallback.

### 7.4 Cross-word connectors

Use temporary pairs such as `["line", "earth"]`, `["table", "earth"]`, `["metal", "light"]`, or `["read", "dream"]`.

1. Same-key connector while staying on the key: the held word is confirmed, no connector line is drawn, and the stack stays on screen.
2. Same-key connector after the next word appears: leave the key and return with a landed line; the connector line confirms the held word as today.
3. Adjacent cross-word key: the short bridge confirms the held word.
4. A failed connector still eats the held stack at that click, exactly as today.
5. Confirm the between-word IDLE rule still applies: if the crosshair has left the previous word's last key and is still off it when the next word appears, the incoming opportunity is silently unavailable, as documented.

### 7.5 Interruptions and toggles

1. Toggle aim lerp during `WAITING`, `ARMED`, `DEPARTURE`, `TRACKING`, and `LANDED`. Confirm the documented reset/broken semantics and that no stale candidate speed or geometry leaks into the next target.
2. Lose pointer lock and blur the window mid-attempt. Confirm no line appears from stale speed.
3. Toggle `perfectWordStackingEnabled` off while a word is held; confirm the existing immediate-eat behavior.
4. Toggle `wordBankingEnabled` off/on; confirm outlines and pending points follow the existing rules.
5. Toggle `straightLineEnabled` off/on; confirm held state, transfers, and outlines clear/finish as documented.
6. Remove the `straightLineFlickRequired` key entirely in DevTools/CONFIG. The code should treat it as required (`!== false`), matching current behavior.

### 7.6 Technical checks

1. `node --check script.js` passes.
2. No new console errors.
3. No new DOM elements are created per animation frame; the aim-line pool, head pieces, and outline elements are unchanged.
4. `applyConfig()`/resize/curve recalculation preserves the current target state and does not regrow consumed transfer geometry.
5. Version was `0.2.0` at implementation time; the project later moved to `0.3.0` and `0.4.0`.

---

## 8. Risks and decisions for approval

1. **Peak speed is more permissive than the old exit-only check.** A stroke that was fast while still on the departure key can qualify even if the exit sample is slow. That is the intended short-hop fix. In `ARMED`, the per-sample direction-agreement guard limits false peaks; in `DEPARTURE`, raw direction is intentionally cleared, so any meaningful on-key movement after the trusted transition can contribute. If that feels too loose after testing, restrict the peak to `ARMED` samples plus the exit sample, or use the first trusted sample. This is a tuning decision, not a structural one.
2. **Click-before-settle still breaks the link.** This plan deliberately preserves the landing rules. If a short hop still feels like it breaks because the player clicks while the eased camera is settling, that is a separate landing-rule change (click-time endpoint or raw-stop confirmation) and is not included here. Test this before deciding.
3. **Cross-word same-key connector is included.** Without it, a perfect chain can break at a word boundary with no player action. If the user wants the stay rule limited to within-word double letters, remove the first-letter branch in the stacking block; it is a one-condition change.
4. **Short-link edge distance is intentionally limited.** For strokes that already produced a line, normal-line scores do not change; only the new short-link seed applies when the first outside sample is already on the target. If the popped target hides its resting arrival edge, the fallback seed uses the current orientation as the line end; the link can still land and stack, but the bridge may stop under the target rather than exactly on its outline. This inherits the existing edge fallback. If the user later wants every line to count from its departure edge, that is a broader scoring change and should be a separate plan.
5. **Short links can score fractional points.** With `scoreRounding: 0`, a sub-1-point link may not visibly change the displayed score even though its points are banked. This is existing rounding behavior, not a new bug.
6. **A bridge shorter than `straightLineMinSettleDistance` still cannot land.** The normal key gap should be larger than the default 0.25 degrees, but if a particular adjacency produces a shorter bridge, the settle rule will still reject it. Tune `straightLineMinSettleDistance` as a config value rather than inventing distance in code.
7. **A leave-and-return can be misclassified as a stay.** Detection uses the authoritative state and rendered observations. A leave-and-return entirely between rendered samples is not observable; likewise, a leave-and-return entirely during `nextWordDelayMs` before a cross-word connector is not observable, so being back on the key at word appearance is treated as a stay. Accepted for now; same class of limitation as the live DOM hit test.
8. **The between-word IDLE rule is unchanged.** The candidate does not span `nextWordDelayMs`. A cross-word link still requires the crosshair to be on the previous word's last key when the next word appears. If the user wants the candidate to cover the delay, that is a separate rule change.
9. **No stack-size limit is introduced.** The existing unbounded perfect stack and pool growth remain. The new logic adds only numeric state and no DOM growth.
10. **The peak change does not make slow near-key moves pass.** A genuine flick is still required while the toggle is true. A short hop that never exceeds `straightLineSettleSpeed` after departure still will not land, because on-key movement does not satisfy the settle moving-phase rule. If a deliberate but gentle short hop still fails, use `straightLineFlickRequired: false` to determine whether the remaining problem is the speed gate or the landing timing. Do not lower `straightLineStartSpeed` or `straightLineSettleSpeed` as part of this plan.

---

## 9. Out of scope

- Removing or changing the settle/full-stop/landing rules.
- Click-time landing or any "click always finalizes the stroke" behavior.
- Recording movement during the between-word delay or reconstructing an opportunity from open space.
- Changing aim-lerp behavior, mouse sensitivity, camera limits, or key curvature.
- New line visuals, outline visuals, score display, combos, labels, timers, accuracy ratings, ranks, or judgement language.
- New config UI or a runtime setter for the flick toggle (edit `CONFIG` and reload for now; a DevTools setter can be requested separately if wanted).
- New runtime/project files, assets, fonts, libraries, build tools, or dependencies (this plan document is the only new file).
- A version bump.
- Committing the existing uncommitted work.

---

## 10. Approval checklist

- [x] `straightLineFlickRequired: true` means the current speed check is **enforced**; set it to `false` to experiment without it.
- [x] Same-key stays are included **within words** and as **cross-word connectors**.
- [x] Short-link distance is seeded when the first outside sample is already on the target, either at the resting arrival edge or through the live-target fallback; scores for lines that already qualified stay unchanged.
- [x] The existing landing/settle rules are preserved, including the fact that clicking before landing banks nothing.
- [x] Fastest trusted departure speed — direction-guarded in `ARMED`, state-trusted in `DEPARTURE`, and including the boundary sample — is acceptable as the replacement for the single exit-sample speed check.
- [x] The flick requirement still intentionally fails genuinely slow moves; `straightLineFlickRequired: false` is the experiment path, not a lower `straightLineStartSpeed`.
- [x] Project rules are updated as described in Step 6.

---

## 11. Second-pass review notes

This plan was rechecked against the current `script.js` after the first draft, then implemented. The following corrections mattered for implementation:

- `lineArmRawDirX/Y` is zeroed when the state becomes `DEPARTURE`, and `armStraightLineFromFreshInput()` ignores `DEPARTURE`. The speed helper therefore cannot require raw-direction agreement in that state. `ARMED` samples are direction-guarded; `DEPARTURE` samples are state-trusted; the boundary sample is included through `Math.max(linePeakTrustedSpeed, renderedAimSpeed)`.
- The active target is popped, so the live hit test can say the crosshair is on it before the resting arrival edge is reachable. The short-link seed needs the live-target fallback in addition to the resting-edge bridge; otherwise some one-step short hops can still start with zero distance and never settle.
- The short-link seed is deliberately limited to the first outside sample already being on the target. Normal lines that already qualified keep their existing scoring path.
- Click-before-settle is unchanged by design. If near-key links still fail after this plan, that is the next thing to test, and it would require a separate landing-rule plan rather than a silent change here.
- Implemented in `script.js` and `docs/project_rules.txt` after this review; the project later moved to `0.3.0` and `0.4.0`.
