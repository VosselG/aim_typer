# aim_typer — Full-Stop Off-Target Settle Plan

## Status
Implemented in version 0.1.0.

## Goal

Fix the end-of-flick edge case where an aim line can be declared BROKEN while the rendered cursor is still finishing a small amount of residual movement.

Current problematic sequence:

```text
fast flick
→ rendered speed drops below straightLineSettleSpeed
→ low-speed confirmation finishes
→ crosshair is still barely off the target edge
→ TRACKING resolves to BROKEN
→ tiny remaining rendered motion would have entered the target, but the attempt is already dead
```

Required behavior:

```text
fast flick
→ rendered speed becomes low
→ if the crosshair is already on the required key, normal landing may still resolve
→ if the crosshair is still off-target, do NOT break yet
→ keep the aim line alive while any rendered movement continues
→ only after rendered aim has actually stopped moving for the confirmation window
→ check the final crosshair position
→ on target: LANDED
→ off target: BROKEN
```

The key distinction is that a low-speed off-target sample is no longer treated as the final endpoint. Off-target failure requires a confirmed full stop.

---

## 1. Preserve the existing lifecycle

Keep the authoritative states unchanged:

```text
IDLE
WAITING
ARMED
TRACKING
LANDED
BROKEN
```

Do not add a new lifecycle state or parallel boolean such as `IS_SETTLING`.

The change belongs entirely inside the existing TRACKING settle-resolution path.

---

## 2. Preserve successful low-speed landing behavior

`straightLineSettleSpeed` remains useful.

A stroke that:

- had a genuine moving phase above `straightLineSettleSpeed`,
- traveled at least `straightLineMinSettleDistance`,
- remains below the settle-speed threshold for `straightLineSettleConfirmMs`, and
- is currently aimed at the required target

may still resolve immediately to LANDED.

Do not require a perfectly motionless cursor before accepting a successful landing.

This change is specifically about preventing an early off-target BROKEN result.

---

## 3. Off-target low-speed settle must no longer break

Today the shared settle resolver does this:

```text
confirmed low speed
→ target? LANDED : BROKEN
```

Change the low-speed resolver to:

```text
confirmed low speed
→ target? LANDED : remain TRACKING
```

If still off-target, leave:

- line state as TRACKING,
- the attempt alive,
- current points intact,
- last valid geometry intact,
- pending timers generation-safe.

No retry is created; it is still the same single attempt.

---

## 4. Add a distinct confirmed-full-stop resolution path

Use the existing rendered-idle timer concept to represent a genuine stop.

A full stop means:

```text
no further rendered aim movement sample has occurred for straightLineSettleConfirmMs
```

At confirmed full stop:

1. verify attempt ID still matches,
2. verify state is still TRACKING,
3. verify the stroke had a genuine above-settle-speed moving phase,
4. verify minimum settle distance was reached,
5. set `renderedAimSpeed = 0`,
6. capture the current rendered yaw/pitch as the true endpoint,
7. render the final aim-line endpoint,
8. directly hit-test the current required key,
9. if aimed at target → LANDED,
10. otherwise → BROKEN with the normal broken-line visual/fade.

This is the only path that may convert an off-target slowing stroke into BROKEN because it stopped off-target.

---

## 5. Reset the full-stop timer on every actual rendered movement sample

The current idle timer is mainly rescheduled after movement at or above `straightLineMinStep`.

That is not sufficient for this edge case because the final residual motion can be smaller than `straightLineMinStep` while still moving the crosshair across a target boundary.

While TRACKING:

```text
if rendered magnitude > 0
→ reset/reschedule the rendered-idle/full-stop timer
```

Do this before the `straightLineMinStep` early return.

Therefore even microscopic rendered motion postpones off-target failure.

Important:

- movement below `straightLineMinStep` still does not earn points,
- it still does not alter direction-break scoring logic,
- it only prevents the system from claiming the cursor is fully stopped while it is visibly still moving.

---

## 6. Do not make raw mouse input authoritative

Full-stop detection remains based on rendered aim motion, not raw pointer motion.

Do not use:

```text
movementX == 0
movementY == 0
```

as the landing endpoint test.

The project rule remains:

```text
raw input arms intent
rendered post-lerp aim defines gameplay
```

This is especially important with aim lerp enabled because the rendered cursor may still be moving after the physical mouse has stopped.

---

## 7. No new CONFIG parameter is required

Reuse:

```js
straightLineSettleConfirmMs: 35
```

for the confirmed-full-stop idle window.

Do not add a separate still-speed threshold or stillness duration unless later requested.

This keeps the change minimal and avoids two nearly identical timing controls.

The definition becomes:

- low-speed successful settle confirmation duration, and
- no-rendered-motion full-stop confirmation duration for off-target failure.

---

## 8. Preserve `straightLineMinStep`

Keep:

```js
straightLineMinStep: 0.01
```

exactly as its current gameplay meaning:

```text
minimum rendered angular step that participates in score/direction analysis
```

Do not lower it simply to make the endpoint detection more sensitive.

Tiny movement below this threshold should reset the full-stop timer but should not:

- add angular distance,
- add points,
- redefine the reference direction,
- create direction-break noise.

---

## 9. Preserve the genuine-movement requirement

A slow creep that never exceeded `straightLineSettleSpeed` must still not become a valid landing merely because it eventually stops.

Both low-speed landing and full-stop resolution must require:

```js
lineHasBeenAboveSettleSpeed === true
```

and:

```js
currentLineDistance >= straightLineMinSettleDistance
```

No near-zero exploit is introduced.

---

## 10. Preserve direction-break behavior during the extra tail

While the off-target aim line remains TRACKING, meaningful movement still follows normal direction validation.

If a later movement sample at/above `straightLineMinStep` exceeds:

```js
straightLineBreakAngle
```

then the attempt becomes BROKEN immediately for the existing direction-break reason.

The new full-stop grace is not protection from actual directional correction.

It only prevents low-speed off-target endpoint resolution while the original movement is still finishing.

---

## 11. Aim-line endpoint handling

During tiny movement below `straightLineMinStep`, existing score/geometry rules may continue to ignore the step.

At the final full-stop resolution, explicitly capture:

```js
lineEndYaw = cameraYaw;
lineEndPitch = cameraPitch;
```

before landing/break evaluation.

Therefore if tiny residual motion carried the crosshair onto the edge of the required key, the final frozen LANDED geometry uses the actual final rendered endpoint.

If it stopped off-target, the broken aim line likewise ends at the actual final rendered endpoint before fading.

---

## 12. Direct hit-test remains authoritative

At both:

- low-speed successful settle, and
- confirmed full-stop resolution

use the direct current hit test:

```js
isAimedAtRequiredTarget()
```

which itself uses:

```js
aimedKey()
```

Do not use cached hover classes or asynchronously updated target styling.

---

## 13. Timer generation safety

Preserve `lineAttemptId` protection.

The full-stop timer callback must verify:

```js
attemptId === lineAttemptId
lineState === LINE_STATE.TRACKING
```

before doing anything.

A callback from an old target must never:

- land a new target,
- break a new target,
- rewrite a newer aim line.

Existing interruption/correct-click/reset functions must continue clearing the timer.

---

## 14. Aim-lerp RAF completion

The implementation must still work when aim lerp reaches its target and stops requesting animation frames.

Expected sequence:

```text
final rendered movement sample
→ full-stop timer is scheduled/reset
→ aim lerp RAF stops
→ no more rendered movement samples occur
→ confirmation window elapses
→ final endpoint resolves
```

Do not require another explicit zero-speed animation frame.

---

## 15. No effect on LANDED validity

Once LANDED, preserve current behavior:

- target-exit grace,
- resume-speed break,
- direction-change break,
- frozen score,
- frozen aim-line geometry.

This plan only changes TRACKING → BROKEN endpoint timing.

---

## 16. No effect on word banking

Do not alter:

- `wordBankingEnabled`,
- pending word points,
- persistent successful aim lines,
- sequential oldest-to-newest consumption,
- fixed-rate aim-line consumption,
- score bank beats,
- score scaling/brightness/depth behavior.

A stroke still has to reach LANDED before a click can contribute points.

---

## 17. No effect on scoring

Keep:

```js
straightLinePointsPerDegree: 1
```

and all current angular-distance calculations.

Tiny tail movement below `straightLineMinStep` does not add score merely because it delays off-target failure.

---

## 18. Required code-shape change

Refactor the current settle logic into two semantic paths.

Suggested naming:

```js
resolveStraightLineLowSpeedSettle(...)
resolveStraightLineFullStop(...)
```

or equivalent names matching the existing code style.

Low-speed resolver:

```text
valid settle prerequisites
+ on target
→ LANDED

off target
→ do nothing; remain TRACKING
```

Full-stop resolver:

```text
valid settle prerequisites
+ final direct target test
→ LANDED or BROKEN
```

Do not duplicate large blocks of endpoint-capture code if a small shared helper keeps behavior consistent.

---

## 19. Project-rules update

After implementation, update `docs/project_rules.txt` so it no longer states that the first confirmed low-speed settle off-target immediately becomes BROKEN.

Record these permanent rules:

- confirmed low-speed settle may resolve LANDED when already on the required target,
- low-speed off-target status remains TRACKING while rendered movement continues,
- off-target endpoint failure requires confirmed rendered full stop,
- any nonzero rendered motion sample resets the full-stop confirmation timer, including movement below `straightLineMinStep`,
- below-min-step movement still earns no points and does not participate in direction analysis,
- final full-stop resolution uses the direct current crosshair hit test.

---

## 20. Regression tests

### Edge-entry test

```text
flick toward target
→ cursor slows while just outside/at edge
→ tiny residual rendered motion continues onto key
```

Expected:

- aim line does not disappear early,
- attempt remains TRACKING during residual motion,
- once on target, low-speed settle or final stop resolves LANDED,
- line remains available for correct-click banking.

### True off-target stop

```text
flick
→ slow near target
→ never enter target
→ rendered cursor fully stops
```

Expected:

- line stays alive until stop,
- after full-stop confirmation it becomes BROKEN,
- normal broken fade occurs.

### Slow pass across target

If crosshair becomes stably aimed at the target during the existing low-speed confirmation window:

Expected:

- successful LANDED may still occur without waiting for perfect zero motion.

### Meaningful correction

While waiting near the edge, make a meaningful direction change beyond break angle.

Expected:

- normal direction break happens immediately,
- new stillness rule does not protect the correction.

### Tiny movement does not score

Move only sub-`straightLineMinStep` amounts at the tail.

Expected:

- full-stop timer keeps resetting while movement continues,
- score/distance do not increase from those tiny samples.

### Aim lerp enabled

Expected:

- physical mouse can stop first,
- rendered lerp tail keeps the attempt alive,
- endpoint resolves only after rendered motion finishes if still off-target.

### Aim lerp disabled

Expected:

- mousemove events continue resetting full-stop timer,
- after physical/rendered movement ends, final endpoint resolves normally.

### Old timer safety

Click/advance or interrupt before a pending full-stop callback fires.

Expected:

- old callback cannot affect the new target.

### Existing successful center landing

Expected:

- ordinary clean target landings still feel the same,
- no unnecessary extra delay is introduced for already-on-target low-speed settles.

---

## 21. Acceptance criteria

Implementation is complete when:

- an off-target low-speed settle no longer immediately breaks the aim line,
- the aim line remains TRACKING while any rendered tail movement continues,
- movement below `straightLineMinStep` resets full-stop confirmation without earning score,
- already-on-target low-speed settles can still become LANDED with existing timing,
- confirmed full stop performs the final on-target/off-target decision,
- full stop on target becomes LANDED,
- full stop off target becomes BROKEN,
- the final endpoint uses current rendered yaw/pitch,
- direct current hit-testing remains authoritative,
- genuine-movement and minimum-distance requirements remain intact,
- direction-break behavior remains intact,
- attempt-generation timer safety remains intact,
- aim lerp stopping its RAF still resolves correctly,
- word banking/consumption/score effects are unchanged,
- no new UI, sound, visual styling, or unrelated feature is added,
- version remains `0.1.0`.
