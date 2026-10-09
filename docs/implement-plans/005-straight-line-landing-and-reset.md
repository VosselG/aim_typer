# aim_typer — Straight-Line Landing + Reset Fix Plan

## Status
Implemented in aim_typer 0.0.2.

## Goal
Refine the straight-line banking system so:
- the player must slow below a configurable rendered aim speed before banking
- the straightness tolerance is more lenient
- `inactiveKeyColor` defaults to `#0d0d0d`
- residual post-click lerp movement can never become the next scoring line
- raw mouse input only arms a fresh attempt
- all actual line analysis remains based on rendered post-lerp `currentYaw/currentPitch`

---

## 1. Preserve current behavior
Do not change:
- aim lerp feel
- mouse sensitivity
- camera yaw/pitch limits
- keyboard curvature
- local-normal key pop
- target preview behavior
- enclosure box/sphere
- crosshair behavior
- repeated-letter handling
- word progression
- confetti behavior
- score counter placement
- mouse-only input
- upward-only score

This is a focused refinement of the current line system.

---

## 2. New defaults

```js
inactiveKeyColor: "#0d0d0d",

straightLineBreakAngle: 15,
straightLineBankMaxSpeed: 8,
straightLineArmSkipSamples: 1,
straightLinePointsPerDegree: 1,
```

`straightLineBankMaxSpeed` is in degrees per second.

Preserve the existing line parameters unless testing requires a change:
- `straightLineMinStep`
- `straightLinePointsPerDegree`
- `straightLineThickness`
- `straightLineColor`
- `straightLineOpacity`
- `straightLineFadeDuration`
- `straightLineDepth`

---

## 3. Banking requires a slow landing

A clean line does not bank merely because the correct key is clicked.

At click time, banking requires:

```text
line is currently valid
AND
line has not broken
AND
rendered aim speed <= straightLineBankMaxSpeed
AND
clicked key is correct
```

If all are true:
```text
bankedScore += currentLinePoints
```

If the click is correct but aim speed is still above the threshold:
```text
bankedScore += 0
```

The click must still:
- succeed
- flash the hit color
- advance the word
- activate the next target
- start the next movement cycle

No penalty or failure text.

---

## 4. Rendered aim speed calculation

Use the same post-lerp camera movement already used for line analysis.

Each animation frame:

```text
deltaYaw   = currentYaw   - previousYaw
deltaPitch = currentPitch - previousPitch
```

Angular step distance:

```text
stepAngle = sqrt(deltaYaw² + deltaPitch²)
```

Rendered speed:

```text
renderedAimSpeed = stepAngle / deltaTimeSeconds
```

Units:

```text
degrees per second
```

Example:

```text
stepAngle = 0.12°
deltaTime = 0.0167 s

renderedAimSpeed ≈ 7.19°/s
```

With:

```js
straightLineBankMaxSpeed: 8
```

that click would be eligible to bank.

---

## 5. No complete-stop requirement

The player should only need to slow down.

Do not require:

```text
renderedAimSpeed == 0
```

The intended motion is:

```text
gentle flick
→ approach
→ settle
→ click
```

The threshold remains configurable so the feel can be tuned later.

---

## 6. Preserve the existing point model

Keep:

```js
straightLinePointsPerDegree
```

Meaning:

Points are based on the angular distance that the rendered camera travels while the line remains valid.

Per valid frame:

```text
stepDistance = sqrt(deltaYaw² + deltaPitch²)
```

Accumulate:

```text
currentLineDistance += stepDistance
```

Then:

```text
currentLinePoints =
currentLineDistance * straightLinePointsPerDegree
```

Example:

```text
movement = 4.5°
straightLinePointsPerDegree = 1

points = 4.5
```

Do not switch scoring to:
- raw mouse pixels
- physical mouse distance
- elapsed time
- velocity

Only rendered angular movement should determine distance points.

---

## 7. Make direction detection more lenient

Change the default:

```js
straightLineBreakAngle: 8
```

to:

```js
straightLineBreakAngle: 15
```

The current movement direction is still compared against the line's established reference direction.

Small natural curvature under 15° remains valid.

Obvious correction or reversal still breaks the line.

---

## 8. Root cause of the next-line bug

Current sequence:

```text
player flicks toward target
→ lerped camera is still catching up
→ player clicks correct key
→ new target becomes active
→ line system immediately becomes eligible
→ previous flick's remaining lerp tail continues
→ system mistakes it for the new line
```

This consumes or breaks the next target's line attempt before the player has actually made a new movement.

---

## 9. Add a WAITING_FOR_NEW_INPUT state

After every correct click:

```text
lineState = WAITING
```

During WAITING:
- ignore all rendered camera movement for line creation
- do not display a line
- do not accumulate points
- do not establish a reference direction
- do not break an attempt

The previous lerp tail is therefore harmless.

---

## 10. Raw input only arms the next attempt

The next line should not become eligible until the player physically moves the mouse again.

Use raw pointer input only as a fresh-intent trigger.

For example:

```text
movementX != 0
OR
movementY != 0
```

When fresh raw input is detected while WAITING:

```text
lineState = ARMED
```

Important:

Raw mouse input must NOT determine:
- scoring distance
- line direction
- break angle
- banking speed
- displayed line geometry

It only says:

```text
"a new intentional movement has begun"
```

---

## 11. Rendered movement still defines the line

After the system is ARMED, wait for meaningful rendered post-lerp movement.

Once:

```text
rendered step magnitude >= straightLineMinStep
```

the line may begin.

At that point:

```text
lineState = TRACKING
```

and the first valid rendered direction establishes the reference vector.

So the final model is:

```text
RAW INPUT
    ↓
arms new attempt

RENDERED POST-LERP MOTION
    ↓
defines direction
defines distance
defines speed
defines line geometry
```

---

## 12. Prevent contamination from the old lerp tail

Fresh input can arrive before the old camera tail has fully settled.

Therefore the first rendered sample immediately after arming may still contain some previous-tail motion.

Use:

```js
straightLineArmSkipSamples: 1
```

Meaning:
- after fresh raw input arms the attempt
- ignore the first meaningful rendered movement sample
- use the next meaningful rendered sample to establish the reference direction

This should remove most residual contamination without adding a complicated filter.

If testing proves one skipped sample insufficient, keep the parameter tunable rather than hardcoding additional logic.

---

## 13. Do not wait for the old lerp to fully stop

Do NOT require:

```text
currentYaw == targetYaw
currentPitch == targetPitch
```

before allowing the next attempt.

That would make rapid key-to-key motion feel delayed.

Fresh raw input should arm the new attempt immediately.

The skipped-sample safeguard handles remaining tail contamination.

---

## 14. Recommended line state machine

Use explicit states:

```js
const LINE_STATE = {
  WAITING: "waiting",
  ARMED: "armed",
  TRACKING: "tracking",
  BROKEN: "broken"
};
```

### WAITING
- entered after every correct click
- residual lerp tail ignored
- waits for fresh raw input

### ARMED
- fresh raw input has occurred
- waits for clean rendered movement
- skips configured initial rendered samples

### TRACKING
- reference direction established
- line visible
- points accumulate
- break-angle test active

### BROKEN
- attempt is locked
- no new line may begin
- waits for next correct click

This is preferable to overlapping booleans if it fits the current code cleanly.

---

## 15. State transitions

```text
CORRECT CLICK
    ↓
WAITING

WAITING
    ↓ fresh raw mouse input
ARMED

ARMED
    ↓ valid rendered sample(s)
TRACKING

TRACKING
    ↓ deviation > break angle
BROKEN

TRACKING
    ↓ correct click + slow enough
BANK → WAITING

TRACKING
    ↓ correct click + too fast
NO BANK → WAITING

BROKEN
    ↓ correct click
NO BANK → WAITING
```

---

## 16. One attempt per target remains mandatory

If a line breaks:

```text
lineState = BROKEN
```

The player may continue aiming and click the correct key, but:

- no second line may start
- fresh raw input must not re-arm it
- no points can bank for that target

Only the next correct click resets the state to WAITING for the following target.

---

## 17. Line visual behavior

### WAITING
No line visible.

### ARMED
No line visible yet.

### TRACKING
Line visible and updating.

### BROKEN
Current line may fade according to existing line fade behavior.

No replacement line may appear.

This directly fixes the phantom-line issue.

---

## 18. Correct-click processing order

On a correct click:

1. capture current `renderedAimSpeed`
2. inspect current `lineState`
3. determine whether the line is valid
4. determine whether speed is below `straightLineBankMaxSpeed`
5. bank points or zero
6. update score display if needed
7. trigger blue hit flash
8. process confetti if enabled
9. advance the word/character
10. recalculate key states
11. set line state to WAITING
12. clear current unbanked line data
13. ignore remaining old lerp tail

Do not reset line state before evaluating bank eligibility.

---

## 19. Speed sampling safety

Store frame time from the existing animation loop.

If:

```text
deltaTimeSeconds <= epsilon
```

do not divide.

Avoid:
- NaN
- Infinity
- giant false speed readings

On such a frame, preserve the last valid speed or skip the speed update.

---

## 20. Stationary behavior

If rendered movement falls below `straightLineMinStep`:

- do not add points
- do not update line direction
- do not break the line
- allow the line to remain valid

This allows:

```text
straight movement
→ settle
→ click
```

---

## 21. Reversal behavior

A reversal should still break the line.

Example:

```text
rightward movement
→ leftward correction
```

The directional difference approaches 180°, exceeding the 15° tolerance.

The more lenient threshold should not permit obvious reversal.

---

## 22. Repeated letters

Words like:

```text
letter
apple
coffee
```

must work correctly.

After the first correct click:
- score may bank
- hit flashes blue
- line state becomes WAITING
- if the next required character is the same physical key, no previous line carries forward

If the player clicks the repeated key again without moving:
- no new line exists
- zero points bank
- click still succeeds
- blue hit flash still appears

If the player deliberately moves away and back:
- fresh input arms a new attempt
- rendered movement is analyzed normally

---

## 23. Wrong clicks

Keep behavior unchanged:

Wrong click:
- does not bank
- does not advance
- does not subtract score
- does not reset the line
- does not grant another attempt

Movement remains the thing being evaluated.

---

## 24. Lerp toggle behavior

If aim lerp is toggled during a line attempt:

```text
lineState = WAITING
```

Preserve banked score.

Then require fresh raw mouse input before the next attempt begins.

This prevents the discontinuity from the toggle from becoming line movement.

---

## 25. Pointer-lock loss / window blur

On:
- pointer-lock loss
- tab switch
- window blur

Do:

```text
lineState = WAITING
renderedAimSpeed = 0
previousRenderedYaw = currentYaw
previousRenderedPitch = currentPitch
```

Preserve:
- banked score
- current word progress

This prevents stale deltas from generating a false line on resume.

---

## 26. Camera-limit behavior

At a yaw/pitch clamp:

- raw input may continue
- rendered camera movement may become zero

Because scoring uses rendered movement:
- no points accumulate
- no fake speed appears
- no line extension occurs

This is correct.

---

## 27. No new feedback UI

Do not add:
- speed meter
- "too fast"
- failure message
- green/red banking state
- accuracy indicator
- judgment text

The player's feedback remains:
- line behavior
- whether the number increases

Keep the experience non-evaluative.

---

## 28. Optional temporary debug information

During implementation only, it may be useful to expose:

```text
lineState
renderedAimSpeed
currentLinePoints
angle difference
fresh input detected
arm samples remaining
```

Remove or disable this before the final build.

---

## 29. Primary regression test — old lerp tail

Steps:
1. enable lerp
2. flick toward a target
3. click before the lerp completely settles
4. do not physically move the mouse afterward

Expected:
- next target activates
- old camera tail may continue visually
- no new line appears
- no points accumulate
- next target's attempt remains untouched

---

## 30. Immediate-next-flick test

Steps:
1. flick to target
2. click
3. immediately move physically toward the next target

Expected:
- fresh input arms the next attempt
- one initial rendered sample is skipped
- subsequent rendered movement begins the new line
- no need to wait for the old lerp tail to fully stop
- line appears promptly and correctly

---

## 31. Slow-bank test

Steps:
1. create a valid straight line
2. approach target
3. allow rendered speed to drop below threshold
4. click

Expected:
- points bank
- total increases
- next line state becomes WAITING

---

## 32. Too-fast click test

Steps:
1. create a valid straight line
2. click while rendered speed is above threshold

Expected:
- correct click succeeds
- word advances
- line banks zero
- no penalty
- next state becomes WAITING

---

## 33. Leniency test

Test a mostly straight path with small natural curvature.

Expected:
- under 15° total deviation → remains valid

Then make an obvious correction.

Expected:
- over 15° → breaks
- remains locked until correct click

---

## 34. Stop-and-resume test

Steps:
1. move straight
2. stop
3. wait
4. continue in same direction
5. slow down
6. click

Expected:
- stop does not break line
- no points during stationary period
- continuation remains valid
- bank succeeds if speed threshold is met

---

## 35. Lerp-off test

With lerp disabled:
- fresh raw input still arms the attempt
- rendered `currentYaw/currentPitch` still define the line
- speed still uses degrees/second
- banking logic remains identical
- no separate raw-scoring path exists

---

## 36. Documentation updates after implementation

After successful testing, update:

```text
docs/project_rules.txt
```

Add:
- banking requires sufficiently low rendered aim speed
- raw mouse input only arms new attempts
- rendered post-lerp motion defines line direction, distance, speed, and score
- residual post-click lerp movement may never start the next line
- every target begins in WAITING state
- broken attempt remains locked until correct click
- inactive key default is `#0d0d0d`

Only then mark this plan implemented.

---

## 37. Recommended implementation order

1. Save a known-good build.
2. Locate existing line state logic.
3. Locate pointer movement handler.
4. Locate animation-frame camera update.
5. Change inactive key default.
6. Change break-angle default to 15.
7. Add frame-delta-based rendered speed calculation.
8. Add `straightLineBankMaxSpeed`.
9. Gate banking on speed.
10. Replace/clean up line booleans with explicit states if appropriate.
11. Force WAITING after every correct click.
12. Detect fresh raw input while WAITING.
13. Transition to ARMED.
14. Add `straightLineArmSkipSamples`.
15. Ignore residual lerp tail while WAITING.
16. Start tracking only from valid post-arm rendered movement.
17. Verify line rendering.
18. Verify break locking.
19. Verify repeated letters.
20. Verify immediate next flick.
21. Verify slow bank.
22. Verify too-fast click.
23. Verify lerp off.
24. Verify camera clamps.
25. Verify blur/pointer-lock reset.
26. Run full regression test.
27. Update project rules.
28. Mark plan implemented.

---

## Acceptance criteria

Implementation is complete only when:
- `inactiveKeyColor` defaults to `#0d0d0d`
- `straightLineBreakAngle` defaults to `15`
- banking requires speed below configurable `straightLineBankMaxSpeed`
- rendered speed is calculated from post-lerp yaw/pitch in degrees/second
- correct clicks while too fast still succeed but bank zero
- score remains upward-only
- points remain based on rendered angular distance
- residual old lerp tail cannot create the next line
- every correct click enters WAITING
- fresh physical mouse input arms the next attempt
- raw input is not used for line direction, points, break angle, speed, or geometry
- new attempts can begin promptly without waiting for old lerp to fully settle
- broken attempts remain locked until the next correct click
- repeated-letter behavior remains correct
- no new judgment/benchmark UI is introduced
- current aim feel, keyboard perspective, local-normal pop, enclosure, and crosshair remain unchanged
