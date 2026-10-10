# aim_typer — Landing Resolution Logic Plan

## Status
**Implemented and regression-tested.**

This is the second-pass version of the plan, checked against the current `0.0.2-settle-3d-line` implementation.

The review specifically accounts for the current functions/state around:

- `beginStraightLineOpportunity()`
- `armStraightLineFromFreshInput()`
- `sampleRenderedAim()`
- `maybeSettleStraightLine()`
- `scheduleRenderedAimSpeedSettle()`
- `invalidateStraightLineAttempt()`
- `bankStraightLineAttempt()`
- `updateStraightLineVisual()`
- `aimedKey()`
- `fireAtCrosshair()`
- aim-lerp toggling
- word-boundary delayed reset

The goal is to make the line mechanic deterministic and remove the remaining ambiguous states.

---

# 1. Final design rule

Every target gets at most one stroke with exactly one lifecycle:

```text
no opportunity / waiting
→ fresh intent
→ one trajectory
→ one confirmed ending
→ one outcome
```

A valid stroke ends when the rendered aim **actually settles**.

That settle resolves immediately:

```text
settles on required key  → LANDED
settles anywhere else    → BROKEN
```

There is no persistent generic `SETTLED` gameplay state.

Once LANDED or BROKEN, the stroke can never return to active tracking for that target.

---

# 2. Preserve all unrelated current behavior

Do not alter:

- aim lerp feel
- `aimLerpEnabled`
- `aimLerpStrength`
- current default lerp strength
- mouse sensitivity
- camera yaw/pitch bounds
- pointer-lock interaction
- centered crosshair
- mouse-only gameplay
- keyboard curvature
- `transform-style: preserve-3d`
- local-normal key pop
- 10% / 25% / 60% / hover-white key-state behavior
- blue click flash
- repeated-letter hit-flash fix
- box/sphere enclosure
- one authoritative camera/world transform
- true CSS 3D line geometry
- fixed-radius line shell
- score counter
- `straightLinePointsPerDegree: 1`
- score only increasing
- confetti behavior/toggle
- no timers, grades, percentages, ranks, or judgment text

This pass changes only the straight-line attempt lifecycle and its transition rules.

---

# 3. Replace the current overlapping line booleans with one state

The current implementation uses combinations of:

```js
lineEligible
lineTracking
lineSettled
lineBroken
lineAwaitingFreshInput
```

That works, but the new logic is easier and safer if one enum becomes the authoritative source of truth.

Use:

```js
const LINE_STATE = {
  IDLE: "idle",
  WAITING: "waiting",
  ARMED: "armed",
  TRACKING: "tracking",
  LANDED: "landed",
  BROKEN: "broken"
};
```

Prefer removing the old lifecycle booleans rather than keeping two parallel state systems.

Small derived helpers are fine, for example:

```text
isLineVisible
isAttemptActive
```

but they should derive from `lineState`.

---

# 4. Why IDLE is required

The earlier plan omitted an explicit state for **no scoring opportunity**.

That state is necessary because the first character after page load has no incoming key-to-key stroke.

Use `IDLE` for:

- initial page load / first target
- straight-line system disabled
- enabling straight-line mode in the middle of an existing target
- the delay between completing a word and the next word actually appearing
- any case where the current target intentionally has no incoming scoring attempt

Fresh mouse movement must do nothing to the line system while IDLE.

---

# 5. Final state meanings

## IDLE

There is no scoring opportunity for the current target.

No amount of mouse movement can start a line.

## WAITING

A scoring opportunity exists, but the player has not yet made fresh physical mouse input after the previous correct click.

Residual old lerp motion is ignored.

## ARMED

Fresh physical input has occurred.

The system is waiting for uncontaminated rendered post-lerp movement to establish the new line.

Existing arm-skip and raw-direction agreement protection remain active.

## TRACKING

One valid stroke is active.

During TRACKING:

- line is live
- direction is evaluated
- angular distance accumulates
- points accumulate
- settle detection is active

## LANDED

The stroke ended correctly on the required key.

During LANDED:

- line geometry is frozen
- line points are frozen
- target is still the same target
- the game waits for the correct click
- resumed movement or leaving the target can invalidate the landing

## BROKEN

The one stroke attempt for this target is dead.

During BROKEN:

- no score can bank
- no new line can begin
- fresh mouse input cannot re-arm
- correct click still advances gameplay with zero bank

---

# 6. Final state graph

```text
INITIAL / NO OPPORTUNITY
        ↓
       IDLE

correct click creates next key-to-key opportunity
        ↓
     WAITING

WAITING
  ↓ fresh raw mouse input
ARMED

ARMED
  ↓ uncontaminated meaningful rendered movement
TRACKING

TRACKING
  ├─ direction deviation too large → BROKEN
  ├─ confirmed settle OFF target   → BROKEN
  ├─ confirmed settle ON target    → LANDED
  └─ correct click before landing  → advance with 0 → WAITING/IDLE

LANDED
  ├─ correct click                 → BANK → WAITING/IDLE
  ├─ leaves target                 → BROKEN
  ├─ changed-direction movement    → BROKEN
  ├─ strong same-direction restart → BROKEN
  └─ otherwise                     → remain LANDED

BROKEN
  ├─ wrong click → remain BROKEN
  └─ correct click → advance with 0 → WAITING/IDLE
```

Forbidden transitions for the same target:

```text
LANDED → TRACKING
LANDED → ARMED
BROKEN → TRACKING
BROKEN → ARMED
BROKEN → WAITING
```

---

# 7. Fresh-input behavior remains exactly as intended

Preserve the existing architecture:

```text
correct click
→ next target becomes WAITING
→ old rendered lerp tail continues but is ignored
→ new physical mouse input occurs
→ ARMED
→ rendered post-lerp movement defines the stroke
```

Raw mouse input must continue to be used only for **arming**.

Raw input must never determine:

- score
- angular distance
- line direction
- direction break
- settle speed
- landing position
- post-landing movement validity
- 3D line endpoint

Those all remain based on rendered camera motion.

---

# 8. Preserve the current arming contamination protection

Keep:

```js
straightLineArmSkipSamples: 1
```

and the current broad raw-direction agreement check.

When ARMED:

1. ignore the configured number of meaningful rendered samples
2. move the future origin forward through skipped residual motion
3. do not score skipped motion
4. do not display a line yet
5. only start TRACKING when rendered movement broadly agrees with the new physical input direction

This continues to solve the old-lerp-tail bug.

---

# 9. TRACKING direction rule remains fixed-reference

During TRACKING:

- first accepted rendered movement establishes the line reference direction
- later meaningful movement compares against that original line reference
- do not compare only against the previous frame

This preserves the existing rule that a gradual curve cannot slowly rotate its way around the break threshold.

Keep:

```js
straightLineBreakAngle: 15
```

unless later playtesting changes it.

---

# 10. Do not perform direction math on negligible movement

Direction normalization near zero motion is unstable.

Preserve the current significance gate before direction calculations.

If the rendered step is below the current meaningful-movement threshold:

```text
do not normalize it
do not update direction
do not break from angle
do not add path distance
```

This remains especially important around landing.

---

# 11. A stroke must actually have a moving phase before it can settle

The previous plan allowed a theoretical edge case where an extremely slow creep could enter TRACKING and immediately qualify as settled.

Prevent that.

Add runtime state:

```js
lineHasBeenAboveSettleSpeed
```

It starts false for every attempt.

While TRACKING:

```text
if renderedAimSpeed > straightLineSettleSpeed
→ lineHasBeenAboveSettleSpeed = true
```

A settle may resolve only if:

```text
lineHasBeenAboveSettleSpeed == true
```

This guarantees the shape is:

```text
movement
→ slowdown
```

rather than:

```text
slow creep from the beginning
→ "landing"
```

No new CONFIG parameter is needed for this rule.

---

# 12. Minimum travel before landing remains required

Keep:

```js
straightLineMinSettleDistance: 0.25
```

A settle may resolve only if:

```text
currentLineDistance >= straightLineMinSettleDistance
```

This prevents microscopic movements from becoming valid landings.

Final minimum requirements before settlement can resolve:

```text
lineState == TRACKING
lineHasBeenAboveSettleSpeed == true
currentLineDistance >= straightLineMinSettleDistance
```

---

# 13. Do not resolve settlement from a single low-speed frame

A one-frame speed dip can happen because of frame timing or interpolation.

A settle should be **confirmed**, not triggered by one sample.

Add:

```js
straightLineSettleConfirmMs: 35
```

Recommended default: 35 ms.

Meaning:

```text
rendered speed must remain at/below straightLineSettleSpeed
for approximately straightLineSettleConfirmMs
before the stroke ends
```

This is short enough to feel immediate but prevents accidental one-frame settlement.

---

# 14. Settle confirmation must work even when the lerp RAF stops

The current build uses a timeout to settle rendered speed to zero when rendered movement stops.

The new confirmation logic must still resolve if:

- the camera reaches its target
- the aim lerp loop stops producing frames
- the player is now stationary

Implementation may use:

- a low-speed timestamp plus a timeout, or
- a dedicated settle-confirm timer

but it must satisfy both:

```text
continuous low speed for the confirmation duration
AND
settlement can finish even when no further animation frame occurs
```

Do not rely solely on "wait for the next RAF frame."

---

# 15. Async settle callbacks must be attempt-safe

The current implementation contains timers.

A stale timer must never resolve a newer target's stroke.

Add an attempt generation/token, for example:

```js
lineAttemptId
```

Increment it whenever the attempt lifecycle is reset or a new opportunity begins.

Any settle/idle timeout captures the current ID.

Before acting, callback verifies:

```text
capturedAttemptId == lineAttemptId
AND
lineState == TRACKING
```

Otherwise it exits.

This prevents delayed callbacks from touching a later target.

---

# 16. Settle candidate cancellation

If speed rises above:

```js
straightLineSettleSpeed
```

before the confirmation period completes:

- cancel the settle candidate/timer
- remain TRACKING
- continue normally

The settle event only occurs after one uninterrupted confirmed low-speed period.

---

# 17. Define the exact settle moment

"First settle" means:

```text
the first confirmed low-speed period
```

not the first instantaneous threshold crossing.

At the end of that confirmation period:

1. verify this is still the same attempt
2. verify state is still TRACKING
3. verify minimum distance
4. verify a moving phase occurred
5. verify rendered speed is still at/below settle threshold
6. directly hit-test the current required target
7. resolve to LANDED or BROKEN

That resolution is final.

---

# 18. Use the direct current crosshair hit-test at settlement

Do not use cached:

```js
hoveredTargetLetter
```

for landing resolution.

The hover state is scheduled asynchronously for visuals and can be one update behind.

Use the same direct hit-test path as the click system:

```js
aimedKey()
```

Then compare:

```text
aimed key's data-key
vs
current required letter
```

This makes visual click targeting and landing targeting agree.

---

# 19. Settle ON target → LANDED

At the confirmed settle moment:

```text
if aimedKey() is the immediate required target
→ LANDED
```

The transition must be atomic.

Capture all completed-stroke data before changing state.

---

# 20. Settle OFF target → BROKEN

At the confirmed settle moment:

```text
if aimedKey() is not the immediate required target
→ BROKEN
```

This is final.

The player may not:

- creep onto the target afterward
- re-arm
- start another line
- recover the same attempt

The correct target can still be clicked later to advance with zero points.

---

# 21. Off-target break visual should end exactly where settlement happened

Before transitioning to BROKEN because of off-target settlement:

1. compute/capture the current world-space line endpoint
2. render the line through that endpoint
3. logically disconnect the attempt
4. allow the existing broken-line fade

The logical break is immediate.

The visual may fade for `straightLineFadeDuration`.

Do not let the line visually jump backward to an older endpoint.

---

# 22. Introduce a persistent world-space line endpoint

The current 3D renderer stores only:

```js
lineStartWorld
```

and recomputes the endpoint from current yaw/pitch every render.

For LANDED behavior, add:

```js
lineEndWorld
```

During TRACKING:

- update `lineEndWorld` from current rendered yaw/pitch
- render start → end

At LANDED:

- stop changing `lineEndWorld`

This gives the completed stroke a true frozen world-space endpoint.

---

# 23. Refactor line rendering into "render stored geometry"

Prefer a rendering helper whose inputs are explicit world points, for example conceptually:

```text
renderStraightLineSegment(lineStartWorld, lineEndWorld)
```

Then:

### TRACKING
Update `lineEndWorld`, then render stored points.

### LANDED
Do not update points; render the frozen stored points.

### BROKEN
Fade the last stored geometry without recomputing from the current camera aim.

This decouples line geometry from line state and makes freezing reliable.

---

# 24. LANDED freezes the stroke permanently

When entering LANDED, capture:

```js
landedLinePoints
lineEndWorld
landedIncomingDirX
landedIncomingDirY
landedAtTime
```

After that:

- no path distance is added
- no points are added
- no line endpoint is updated
- no original trajectory direction is modified

The completed stroke is immutable.

---

# 25. Freeze the score at the exact landing moment

At LANDED:

```js
landedLinePoints = currentLinePoints;
```

Only this frozen value may later be banked.

The click must not read the live `currentLinePoints`.

This prevents:

- post-landing jitter changing the payout
- tiny camera motion increasing the score
- future line-render changes affecting score

---

# 26. Freeze the 3D line at the exact landing moment

At LANDED:

- preserve `lineStartWorld`
- preserve `lineEndWorld`
- leave the line visible
- stop recalculating the endpoint from `cameraYaw/cameraPitch`

The shared world transform still rotates normally, so the frozen line remains truly anchored in the same 3D space as the keyboard.

---

# 27. Passing over the target while moving has no meaning

Do not transition simply because the crosshair enters the target.

While TRACKING:

```text
crosshair on target + still moving
→ continue TRACKING
```

Only confirmed settlement resolves the stroke.

Example:

```text
pass across target
→ continue past it
→ settle outside
→ BROKEN
```

This is intentional.

---

# 28. LANDED is a latch

Once LANDED:

```text
never return to TRACKING
never return to ARMED
```

Allowed results are only:

```text
LANDED → correct click / BANK
LANDED → BROKEN
```

This is a core invariant.

---

# 29. Bank only from LANDED

Make the banking rule definitive:

```text
only LINE_STATE.LANDED can bank points
```

Correct click from any other state banks zero.

This makes the older:

```js
straightLineBankMaxSpeed
```

redundant.

Remove `straightLineBankMaxSpeed` from active gameplay CONFIG and project rules.

Do not leave a second, overlapping bank-speed gate.

The settle threshold is now the speed requirement.

---

# 30. Correct click from LANDED

On correct click while LANDED:

```text
bankedScore += landedLinePoints
```

Then:

- blue hit flash
- confetti if enabled
- advance character/word
- immediately disconnect/hide the completed line
- clear frozen line data
- create the next opportunity according to word state

Do not leave the old frozen line fading into the next active stroke because the line system intentionally uses one reusable line element.

---

# 31. Correct click before LANDED

If the correct key is clicked from:

```text
IDLE
WAITING
ARMED
TRACKING
BROKEN
```

bank:

```text
0
```

but still:

- accept the correct click
- flash blue
- advance normally
- set up the next target correctly

No failure text or penalty.

---

# 32. Word-boundary behavior

The current build delays the next word using `nextWordDelayMs`.

Preserve that behavior explicitly.

If a correct click completes the current word:

```text
current line resolves
→ lineState = IDLE during the delay
→ next word appears
→ begin next key-to-key opportunity as WAITING
```

Do not arm a line against the old completed word during the delay.

---

# 33. Initial target behavior

At first page load:

```text
lineState = IDLE
```

The first character has no incoming line.

After that first correct click:

- if word continues → next target becomes WAITING
- if word completed → remain IDLE until next word appears, then WAITING

This preserves the existing project rule.

---

# 34. LANDED target-hold rule

Landing on the correct key is not enough if the player then drifts away before clicking.

While LANDED:

```text
crosshair must remain on the same required key
```

If the rendered aim leaves that key for long enough:

```text
LANDED → BROKEN
```

---

# 35. Use time-based target-exit grace, not frame count

Do not use:

```js
straightLineLandedExitFrames
```

because 2 frames means different real time at 30 Hz, 60 Hz, 144 Hz, etc.

Use:

```js
straightLineLandedExitGraceMs: 35
```

Recommended default: 35 ms.

Behavior:

- first frame/time observed off target → start exit timer
- if target is reacquired before grace expires → cancel/reset timer
- if still off target when grace expires → BROKEN

This protects against tiny hit-test edge jitter while remaining frame-rate independent.

---

# 36. Direct hit-test for LANDED target hold

As with settlement, use:

```js
aimedKey()
```

for the actual validity check.

Do not use cached hover class/state.

The hover visuals may continue using their existing asynchronous update path.

---

# 37. One-frame landing grace

Do not evaluate LANDED break rules on the same rendered sample that created LANDED.

Record:

```js
landedAtTime
```

Post-landing validity starts on a later frame/tick.

This prevents a single movement sample from both:

```text
creating LANDED
and
immediately breaking LANDED
```

---

# 38. Capture the incoming direction at landing

For post-landing direction checks, do **not** compare against the original line reference direction.

Capture the last meaningful valid movement direction immediately before settlement:

```js
landedIncomingDirX
landedIncomingDirY
```

Why:

- TRACKING uses original reference direction to prevent gradual curves
- after landing, the relevant question is whether the player begins moving in a **different direction from the direction they arrived**

This better matches "change direction after landing breaks it."

---

# 39. Same-direction restart rule after landing

Keep:

```js
straightLineResumeBreakSpeed: 8
```

While LANDED:

```text
if renderedAimSpeed >= straightLineResumeBreakSpeed
→ BROKEN
```

This happens even if resumed movement is perfectly aligned with `landedIncomingDirection`.

That preserves the requested rule:

```text
settle
→ speed back up in the same direction
→ break
```

---

# 40. Changed-direction movement can break below resume speed

A player may begin moving away in another direction at a moderate speed below 8°/s.

That should still break.

While LANDED, if:

```text
renderedAimSpeed > straightLineSettleSpeed
```

then the movement is meaningful enough to evaluate direction.

Compare current direction against:

```text
landedIncomingDirection
```

If angle difference exceeds:

```js
straightLineBreakAngle
```

then:

```text
BROKEN
```

This gives two distinct post-landing break paths:

```text
same direction + strong restart → resume-speed break
changed direction + meaningful motion → direction break
```

No extra CONFIG parameter is needed.

---

# 41. Do not direction-test tiny post-landing jitter

If:

```text
renderedAimSpeed <= straightLineSettleSpeed
```

while LANDED:

- do not normalize a direction vector
- do not run angle comparison
- do not break from direction alone

Target-exit logic still applies if the crosshair actually leaves the key.

This avoids unstable angle math near zero speed.

---

# 42. Priority of LANDED break checks

On a later frame while LANDED, use a deterministic order:

1. **target exit grace**
2. **strong resume-speed break**
3. **meaningful changed-direction break**

Any break transition ends further LANDED processing for that frame.

Reason:
- target hold is the most direct validity condition
- strong restart is unambiguous
- direction is only evaluated on meaningful motion

---

# 43. BROKEN is terminal for that target

Once BROKEN:

- no fresh input can arm
- no line can appear
- no score can accumulate
- no landing can occur
- wrong clicks do nothing to the state
- only the correct target click advances to the next opportunity

This must be enforced for every break reason.

---

# 44. Use one break helper

Prefer a single helper conceptually:

```js
breakStraightLine(reason, visualMode)
```

Responsibilities:

- transition to BROKEN exactly once
- cancel settle-confirm timer
- cancel landing-exit timer
- freeze/stop score
- stop tracking
- prevent re-arming
- preserve last line geometry for fade when appropriate
- trigger broken color/fade when a visible line exists
- keep total banked score untouched
- optionally record debug reason

Possible internal reasons:

```text
direction
settled-off-target
landed-resume
landed-direction-change
landed-left-target
focus-loss
lerp-toggle
```

Do not expose reasons to the player.

---

# 45. Use one landing helper

Prefer a single atomic helper conceptually:

```js
landStraightLine()
```

Responsibilities:

- cancel settle-confirm timer
- transition TRACKING → LANDED
- freeze points
- freeze world-space endpoint
- capture incoming direction
- record landing time
- clear landing-exit candidate
- stop further tracking accumulation

This reduces partial-state bugs.

---

# 46. Correct-click reset helper

Prefer one reset path after every accepted correct click.

It should:

- cancel all line timers
- clear frozen landing data
- hide/disconnect old line immediately
- increment attempt generation
- reset rendered sampling baseline
- choose IDLE or WAITING for the next target based on whether a target currently exists

This avoids duplicated reset behavior between landed, broken, and early-click paths.

---

# 47. Focus / pointer-lock interruption rules

Tighten interruption logic according to whether a stroke has actually begun.

## If state is IDLE
Remain IDLE.

## If state is WAITING
Remain/reset to WAITING after interaction resumes.

No stroke has been consumed.

## If state is ARMED
Reset to WAITING.

A valid rendered stroke has not begun yet.

## If state is TRACKING or LANDED
Mark the current attempt BROKEN.

The player already used the one stroke attempt.

Do not grant a second attempt for the same target.

## If state is BROKEN
Remain BROKEN.

Always:

- cancel stale timers
- sync previous rendered yaw/pitch
- preserve banked score

---

# 48. Aim-lerp toggle rules

Apply the same lifecycle distinction.

If toggling lerp while:

```text
IDLE → remain IDLE
WAITING → reset WAITING
ARMED → reset WAITING
TRACKING → BROKEN
LANDED → BROKEN
BROKEN → remain BROKEN
```

This is stricter and more internally consistent than granting a fresh attempt after an already-started stroke.

Preserve visible camera orientation when toggling, as the current build already does.

---

# 49. Straight-line enable/disable rules

If straight-line mode is disabled:

```text
lineState = IDLE
```

- hide line
- clear timers/state
- preserve score

If it is enabled in the middle of an existing target:

```text
remain IDLE for that target
```

The next correct click creates the next WAITING opportunity.

Do not let enabling mid-target create a free incoming stroke.

---

# 50. Repeated-letter behavior

Repeated adjacent letters remain valid.

Example:

```text
letter
coffee
apple
```

After a correct click:

- old stroke is completely reset
- if next character uses the same physical key, it is still a new target opportunity
- state becomes WAITING
- no movement means no new line
- immediate repeated click banks zero
- moving away and returning may create the one new stroke
- blue hit flash still occurs on every correct click

No line state may leak across the repeated key boundary.

---

# 51. Wrong-click behavior

Wrong click:

- never banks
- never advances
- never resets the line lifecycle
- never grants another attempt

Specific states:

```text
TRACKING + wrong click → remain TRACKING
LANDED + wrong click   → remain LANDED
BROKEN + wrong click   → remain BROKEN
WAITING/ARMED + wrong click → unchanged
```

Normal movement after the wrong click can still cause whatever state transition would otherwise occur.

---

# 52. Landing hover visual

Do not add a new landed color.

When LANDED, because the crosshair is still on the immediate target:

- existing hover state remains white
- line remains frozen
- no extra success badge/text appears

If the crosshair leaves, normal hover visual may change immediately even though the break uses the small exit grace.

That visual flicker is acceptable and acts as subtle feedback.

---

# 53. Blue hit flash remains highest click-state priority

On the correct click:

- blue hit flash still wins visually
- repeated-letter behavior remains correct
- new target state is recalculated afterward

Do not let the frozen LANDED state prevent the existing hit flash.

---

# 54. Score calculation remains unchanged

While TRACKING:

```text
stepDistance = sqrt(deltaYaw² + deltaPitch²)
currentLineDistance += stepDistance
currentLinePoints = currentLineDistance * straightLinePointsPerDegree
```

Keep:

```js
straightLinePointsPerDegree: 1
```

At LANDED:

```text
landedLinePoints = currentLinePoints
```

After LANDED:

```text
no further score mutation
```

Changing `straightLineWorldDistance` must still have zero effect on points.

---

# 55. Invalid movement frame does not earn points

Preserve current behavior:

If a meaningful movement sample itself exceeds the direction break angle:

- break before adding that sample's distance
- do not extend the line through the invalid movement
- do not award points for the invalid movement

The displayed/broken line ends at the last valid point.

---

# 56. Settle endpoint does earn the final valid movement

If a valid TRACKING sample contributes to distance and then the stroke begins/finishes its low-speed settle:

- that valid movement remains part of the stroke
- its points remain included
- the eventual frozen line ends at the actual settled rendered aim position

---

# 57. 3D line visual lifecycle

Use one reusable line element.

```text
IDLE     → hidden
WAITING  → hidden
ARMED    → hidden
TRACKING → visible and live
LANDED   → visible and frozen
BROKEN   → last valid geometry fades, then hidden
```

On a correct click from any state:
- disconnect/hide old line immediately before the next active stroke can begin

This prevents one reusable element from trying to fade the old line while also drawing a new one.

---

# 58. BROKEN from LANDED must fade the frozen line

If LANDED becomes BROKEN:

- do not recompute `lineEndWorld` from the new aim position
- use the already frozen landed geometry
- switch it to broken color if configured
- fade it

The failed post-landing motion must not visually rewrite the completed stroke.

---

# 59. BROKEN from off-target settlement uses settlement endpoint

If TRACKING settles off target:

- capture current endpoint at the confirmed settle moment
- then break/fade that exact geometry

This makes the visual disconnection correspond to where the motion actually ended.

---

# 60. Timer cleanup rules

Every lifecycle-resetting operation must cancel:

- rendered-idle/settle timer
- settle-confirm timer
- landed-target-exit timer
- old line fade timer when reusing the line element

Relevant operations include:

- correct click
- word change
- enable/disable line system
- pointer-lock loss
- blur
- tab hide
- lerp toggle
- new attempt generation

No timer from an old attempt may mutate a new attempt.

---

# 61. Frame/update order

Recommended high-level order for rendered aim updates:

1. update rendered `cameraYaw/cameraPitch`
2. apply shared world transform
3. calculate rendered yaw/pitch delta
4. calculate rendered aim speed
5. update line state according to current state

### ARMED
- apply skip / direction-agreement logic
- possibly transition to TRACKING

### TRACKING
- ignore negligible direction samples
- test direction break
- add valid distance/points
- update `lineEndWorld`
- render live 3D line
- update moving-phase flag
- update/cancel settle-confirm candidate

### LANDED
- never update points or endpoint
- after landing-frame grace, evaluate target hold / resume / direction-break rules

### BROKEN / WAITING / IDLE
- no scoring geometry updates

6. schedule hover visual update as currently done

Landing hit-tests themselves use direct `aimedKey()`.

---

# 62. Atomic settle resolution order

When confirmed settle resolves:

1. verify timer belongs to current attempt
2. verify `lineState == TRACKING`
3. verify moving phase occurred
4. verify minimum distance
5. verify speed remains at/below settle threshold
6. capture current `lineEndWorld`
7. directly call `aimedKey()`
8. compare against immediate required letter
9. on target → `landStraightLine()`
10. off target → `breakStraightLine("settled-off-target")`
11. return immediately; do not run more TRACKING logic

---

# 63. Atomic correct-click order

When the centered key is correct:

1. snapshot current `lineState`
2. if LANDED, add frozen `landedLinePoints`
3. otherwise add zero
4. disconnect/hide old line
5. cancel line timers
6. flash clicked key blue
7. run confetti if enabled
8. advance typed character
9. update word/key visuals
10. if word completed:
    - set line state IDLE during next-word delay
11. otherwise:
    - create new WAITING opportunity
12. sync rendered sampling baseline
13. old lerp tail is ignored until fresh physical input

---

# 64. CONFIG after this pass

Keep:

```js
straightLineEnabled: true,
straightLineColor: "#ffffff",
straightLineBrokenColor: "#555555",
straightLineThickness: 2,
straightLineOpacity: 1.0,

straightLineBreakAngle: 15,
straightLineMinStep: 0.01,
straightLineSettleSpeed: 3,
straightLineResumeBreakSpeed: 8,
straightLineMinSettleDistance: 0.25,
straightLineSettleConfirmMs: 35,

straightLineArmSkipSamples: 1,
straightLinePointsPerDegree: 1,
straightLineFadeDuration: 0.15,
straightLineWorldDistance: 600,

straightLineLandedExitGraceMs: 35
```

Remove from active CONFIG:

```js
straightLineBankMaxSpeed
```

because only LANDED may bank, and LANDED already requires confirmed settling.

---

# 65. Runtime state after this pass

Suggested state variables:

```js
lineState
lineAttemptId

lineReferenceDirX
lineReferenceDirY
lineLastValidDirX
lineLastValidDirY
lineHasBeenAboveSettleSpeed

currentLineDistance
currentLinePoints
landedLinePoints

lineOriginYaw
lineOriginPitch

lineStartWorld
lineEndWorld

landedIncomingDirX
landedIncomingDirY
landedAtTime

settleCandidateTimer
settleCandidateAttemptId

landedExitTimer
landedExitAttemptId

lineArmSkipSamplesRemaining
lineArmRawDirX
lineArmRawDirY

previousRenderedYaw
previousRenderedPitch
previousRenderedSampleTime
renderedAimSpeed
```

Do not keep redundant settled/broken/tracking booleans if `lineState` replaces them.

---

# 66. Primary regression — settle off target

Steps:

1. begin clean stroke
2. move enough to satisfy minimum distance
3. have a real moving phase above settle speed
4. slow and remain below settle threshold for confirmation duration
5. be outside the required key

Expected:

- BROKEN
- line visually disconnects/fades from actual settlement endpoint
- points cannot bank
- moving onto target later cannot recover
- fresh input cannot start another line
- correct target click advances with zero

---

# 67. Primary regression — settle on target

Steps:

1. begin clean stroke
2. move enough
3. enter required key
4. slow and remain below settle threshold for confirmation duration

Expected:

- LANDED
- points freeze
- 3D line freezes
- target remains hover-white
- no score is banked yet
- system waits for click or invalidation

---

# 68. Primary regression — valid LANDED click

From LANDED:

Expected:

- exact frozen points bank once
- line disconnects immediately
- blue hit flash occurs
- target advances
- next opportunity becomes WAITING
- old lerp tail cannot create the next line

---

# 69. Primary regression — settle outside then creep in

Steps:

1. settle off target
2. very slowly move onto target

Expected:

- state stays BROKEN
- no line returns
- no bank possible

This is a core finality test.

---

# 70. Primary regression — target pass-through

Steps:

1. pass over target while still moving
2. continue beyond target
3. settle outside target

Expected:

- crossing target does nothing
- settlement off target breaks attempt

---

# 71. Primary regression — same-direction restart after landing

Steps:

1. LANDED correctly
2. accelerate in the same incoming direction
3. cross `straightLineResumeBreakSpeed`

Expected:

- BROKEN
- frozen line fades as broken
- no bank possible

---

# 72. Primary regression — changed direction after landing

Steps:

1. LANDED correctly
2. begin meaningful movement above settle speed but below resume-break speed
3. change direction more than `straightLineBreakAngle` relative to the incoming landing direction

Expected:

- BROKEN

This verifies direction-change invalidation is independent of the strong restart threshold.

---

# 73. Primary regression — tiny LANDED jitter

Steps:

1. LANDED
2. allow very small rendered movement at/below settle speed

Expected:

- no direction angle calculation
- no speed break
- remain LANDED
- target-exit logic only breaks if crosshair actually remains outside beyond grace

---

# 74. Primary regression — target edge jitter

Steps:

1. LANDED near target edge
2. hit-test briefly leaves target for less than `straightLineLandedExitGraceMs`
3. returns to target

Expected:

- remain LANDED

Then remain off target beyond grace.

Expected:

- BROKEN

---

# 75. Primary regression — slow creep from the beginning

Steps:

1. arm a new attempt
2. move only at/below settle speed
3. travel more than minimum settle distance without ever having a real above-settle moving phase

Expected:

- must not become LANDED
- must not resolve a valid settle

This verifies `lineHasBeenAboveSettleSpeed`.

---

# 76. Primary regression — transient one-frame slowdown

Steps:

1. TRACKING at normal speed
2. rendered speed briefly dips below settle threshold for less than confirmation time
3. returns above threshold

Expected:

- remain TRACKING
- settle candidate cancels
- no LANDED/BROKEN resolution occurs

---

# 77. Primary regression — complete stop with no further RAF

Steps:

1. TRACKING
2. player/camera comes fully to rest
3. no additional lerp animation frames continue

Expected:

- settle confirmation still completes through timer logic
- target is evaluated
- resolves to LANDED or BROKEN

---

# 78. Residual-tail regression

After a correct click:

1. do not physically move mouse
2. let previous lerp tail finish

Expected:

- state remains WAITING
- no line
- no points
- no settle candidate
- no break

---

# 79. Immediate next-flick regression

After click:

1. immediately make fresh physical movement

Expected:

- WAITING → ARMED
- existing skip/direction-agreement logic absorbs previous-tail contamination
- new rendered movement becomes TRACKING
- line begins from the correct new origin

---

# 80. Direction break before landing

While TRACKING:

1. exceed 15° from original reference direction

Expected:

- BROKEN before invalid sample earns points
- no later settle
- no second attempt

---

# 81. Click before landing

Click correct target from TRACKING before confirmed settlement.

Expected:

- correct click succeeds
- bank 0
- next target lifecycle begins normally
- no punishment UI

---

# 82. Repeated-letter regression

Use words with adjacent repeats.

Verify:

- every correct click flashes blue
- each target boundary gets a clean state reset
- repeated same physical key still begins WAITING after prior click
- no movement + repeated click banks zero
- previous LANDED/BROKEN geometry never leaks

---

# 83. Word-boundary regression

On final letter:

- bank only if current state was LANDED
- line disconnects
- state becomes IDLE during delay
- random next-word selection occurs normally
- when next word actually renders, state becomes WAITING
- residual motion during the delay cannot score

---

# 84. Focus/pointer-lock regression

Test interruption from each state.

Expected:

```text
IDLE     → IDLE
WAITING  → WAITING
ARMED    → WAITING
TRACKING → BROKEN
LANDED   → BROKEN
BROKEN   → BROKEN
```

No banked score changes.

No stale timers act afterward.

---

# 85. Aim-lerp toggle regression

Test toggling from each state.

Expected state rules are identical to interruption rules:

```text
IDLE     → IDLE
WAITING  → WAITING
ARMED    → WAITING
TRACKING → BROKEN
LANDED   → BROKEN
BROKEN   → BROKEN
```

Camera must not jump.

---

# 86. 3D line freeze regression

After LANDED:

- move camera slightly without immediately invalidating
- verify stored line start/end do not change
- verify line remains anchored in world space
- perspective changes naturally because shared world transform changes
- geometry itself does not rewrite

---

# 87. Broken-from-LANDED visual regression

After LANDED:

1. trigger a valid break
2. inspect line

Expected:

- broken fade uses the frozen landed geometry
- line does not snap toward the new movement
- no second line appears

---

# 88. Score regression

Keep:

```js
straightLinePointsPerDegree: 1
```

Verify:

- only TRACKING movement contributes
- invalid direction sample contributes zero
- LANDED freezes exact current score
- post-landing motion contributes zero
- BROKEN contributes zero bank
- world-line radius has no score effect
- total banked score never decreases

---

# 89. Performance requirements

No new heavy rendering.

Keep:

- one reusable line element
- no path-history array
- no per-frame DOM node creation
- no second camera
- no canvas/WebGL dependency
- simple scalar/vector/timer state only

The state cleanup should reduce ambiguity without meaningfully increasing frame cost.

---

# 90. Documentation update after implementation

After implementation and successful testing, update:

```text
docs/project_rules.txt
```

Permanent rules to add/replace:

- line lifecycle uses one authoritative enum state
- first page-load target is IDLE / has no incoming scoring line
- fresh raw input only arms; rendered post-lerp motion defines all gameplay measurements
- a stroke must have a genuine moving phase before it may settle
- settlement requires a short confirmed low-speed period, not one low-speed frame
- first confirmed settle resolves immediately
- settle on required key → LANDED
- settle off required key → BROKEN
- only LANDED may bank score
- `straightLineBankMaxSpeed` is obsolete and removed
- LANDED freezes score and 3D geometry
- LANDED may only bank or break
- leaving required key beyond grace breaks LANDED
- strong same-direction restart breaks LANDED
- meaningful changed-direction movement breaks LANDED relative to the incoming landing direction
- BROKEN cannot re-arm for the same target
- asynchronous timers must be attempt-generation safe
- focus/lerp interruptions after TRACKING begins consume/break the attempt
- word-boundary delay is IDLE until the next word exists

Mark this plan implemented only after all regressions pass.

---

# 91. Recommended implementation order

1. Make a known-good backup of the current build.
2. Introduce `LINE_STATE` including IDLE.
3. Replace lifecycle booleans with `lineState`.
4. Preserve current fresh-input arming behavior.
5. Preserve current arm-skip/direction-agreement behavior.
6. Add attempt generation ID.
7. Add moving-phase flag.
8. Add settle-confirm duration/config.
9. Replace generic persistent SETTLED transition with confirmed settle resolution.
10. Use direct `aimedKey()` at resolution.
11. Add LANDED.
12. Route off-target settle directly to BROKEN.
13. Add persistent `lineEndWorld`.
14. Refactor line render helper to render stored start/end geometry.
15. Freeze line endpoint at LANDED.
16. Freeze score at LANDED.
17. Capture last valid incoming direction.
18. Remove `straightLineBankMaxSpeed` from banking logic/config.
19. Make only LANDED bank.
20. Add time-based landed target-exit grace.
21. Add same-direction resume-speed break.
22. Add changed-direction LANDED break using incoming direction.
23. Ensure tiny LANDED movement is not angle-tested.
24. Make BROKEN terminal.
25. Make correct-click reset atomic.
26. Handle IDLE during word delay.
27. Tighten blur/pointer-lock rules.
28. Tighten aim-lerp toggle rules.
29. Validate all async timer cleanup/generation checks.
30. Run every regression test in this document.
31. Update project rules.
32. Mark plan implemented.

---

# 92. Acceptance criteria

The implementation is ready only when all of the following are true:

- one enum is the authoritative line lifecycle state
- IDLE exists and protects the first target / word delay / disabled mode
- fresh input still solves old lerp-tail contamination
- a stroke must have genuinely moved above settle speed before it can settle
- settlement cannot trigger from one transient low-speed frame
- settlement still resolves if RAF stops because the camera becomes stationary
- stale timers cannot affect another target
- first confirmed settlement is final
- settle on required key becomes LANDED
- settle off required key becomes BROKEN
- crossing the target while moving does not count as landing
- BROKEN cannot recover or re-arm
- LANDED cannot return to TRACKING
- only LANDED may bank
- `straightLineBankMaxSpeed` is removed as redundant
- LANDED freezes points
- LANDED freezes 3D start/end geometry
- correct click banks the frozen value exactly once
- leaving the target beyond a short time-based grace breaks LANDED
- same-direction acceleration above resume threshold breaks LANDED
- meaningful direction change after landing breaks relative to the incoming landing direction
- tiny near-zero movement does not produce unstable direction breaks
- correct click before landing still advances with zero bank
- repeated letters still work
- word boundaries still wait for the next word before creating a new opportunity
- focus/lerp interruptions cannot create retries after a stroke has begun
- line remains true world-space 3D geometry
- one reusable line element remains sufficient
- score remains angular-distance based at 1 point per degree
- no unrelated aim, keyboard, enclosure, crosshair, or visual behavior changes
