# aim_typer — Settle-Break + True 3D Line Plan

## Status
Implemented and regression-tested.

## Goal
Refine the straight-line mechanic in two ways:

1. Add a settle-break rule:
   - a clean movement may continue while the player is moving
   - once rendered aim speed falls below a configurable settle threshold, that movement is considered finished
   - if the player speeds up again before clicking, the line breaks even if the direction is unchanged
   - intended pattern: one clean movement → settle → click → bank

2. Replace the current line rendering with a true world-space 3D segment:
   - line start and end are points in the same 3D world as the keyboard/environment
   - points are derived from rendered `currentYaw/currentPitch`
   - the line is placed on an invisible fixed-radius aiming shell around the player
   - the line no longer drifts because of screen-space/projection-linked rendering

---

## 1. Preserve current working behavior
Do not change:
- aim lerp behavior
- current lerp defaults
- mouse sensitivity
- yaw/pitch limits
- keyboard curvature
- local-normal key pop
- target brightness system
- hover-to-white behavior
- blue hit flash
- box/sphere enclosure
- enclosure switching
- current angular-distance point scoring
- 3D score counter
- repeated-letter behavior
- fresh-input gating
- residual lerp-tail protection
- confetti behavior
- crosshair
- mouse-only interaction
- upward-only score
- non-evaluative presentation

---

## 2. Add a SETTLED line state
Extend the existing line state machine with:

```js
SETTLED
```

Recommended states:

```js
const LINE_STATE = {
  WAITING: "waiting",
  ARMED: "armed",
  TRACKING: "tracking",
  SETTLED: "settled",
  BROKEN: "broken"
};
```

Meaning:
- `WAITING`: waiting for fresh physical mouse input after a correct click
- `ARMED`: fresh input detected, waiting for valid rendered movement
- `TRACKING`: clean line is active and accumulating
- `SETTLED`: movement has slowed enough to count as finished and can be banked
- `BROKEN`: this target's one line attempt is invalid and locked until the next correct click

---

## 3. Add settle-speed threshold
Add:

```js
straightLineSettleSpeed: 3
```

Unit:

```text
degrees per second
```

Transition:

```text
TRACKING
→ renderedAimSpeed <= straightLineSettleSpeed
→ SETTLED
```

Do not require literal zero velocity.

The intended feel is:

```text
flick
→ slow/settle
→ click
```

---

## 4. Add resume-break threshold
Add:

```js
straightLineResumeBreakSpeed: 8
```

Unit:

```text
degrees per second
```

If the line is already SETTLED and rendered aim speed rises to or above this threshold:

```text
SETTLED → BROKEN
```

This must happen even if:
- movement direction is unchanged
- the player continues along the exact same line
- no reversal occurs

The mechanic is evaluating one movement burst, not multiple bursts in the same direction.

---

## 5. Use hysteresis
Do not use the same speed for entering and leaving settled state.

Recommended:

```js
straightLineSettleSpeed: 3,
straightLineResumeBreakSpeed: 8,
```

This avoids unstable state chatter when speed fluctuates near one threshold.

Example:

```text
2.8 → settled
4.0 → remain settled
7.0 → remain settled
8.2 → break
```

---

## 6. Add minimum settle distance
Prevent near-zero movement from instantly becoming bankable.

Add:

```js
straightLineMinSettleDistance: 0.25
```

Unit:

```text
degrees of rendered angular movement
```

Settle condition:

```text
currentLineDistance >= straightLineMinSettleDistance
AND
renderedAimSpeed <= straightLineSettleSpeed
```

---

## 7. Banking rule
Preferred rule:

```text
only SETTLED lines can bank
```

On correct click:

```text
if lineState == SETTLED:
    bank currentLinePoints
else:
    bank 0
```

The click still:
- succeeds
- flashes blue
- advances the word
- activates the next target
- resets the line state to WAITING

No punishment or failure text.

This makes the intended mechanic very clear:

```text
one movement → settle → click
```

---

## 8. Review existing bank-speed parameter
The current build has:

```js
straightLineBankMaxSpeed
```

This may become redundant if SETTLED itself defines bankability.

Preferred simplification:
- use `straightLineSettleSpeed`
- use `straightLineResumeBreakSpeed`
- bank only from SETTLED
- remove/deprecate `straightLineBankMaxSpeed` if no longer necessary

If keeping it, clearly document the distinction:
- settle speed = enter SETTLED
- bank max speed = allowed click speed
- resume-break speed = movement restart invalidation

Avoid overlapping parameters without a real tuning need.

---

## 9. Direction break remains unchanged
While TRACKING:
- keep current break-angle logic
- compare rendered movement direction against the established reference direction
- deviation above `straightLineBreakAngle` still causes:

```text
TRACKING → BROKEN
```

Settle-break is an additional rule, not a replacement.

A line can therefore break because:
- direction changed too much
- movement restarted after settling

---

## 10. State transitions
Target lifecycle:

```text
CORRECT CLICK
    ↓
WAITING

WAITING
    ↓ fresh raw input
ARMED

ARMED
    ↓ valid post-lerp movement
TRACKING

TRACKING
    ├── direction deviation too large → BROKEN
    ├── speed <= settle threshold AND min distance reached → SETTLED
    └── correct click before settle → NO BANK → WAITING

SETTLED
    ├── speed >= resume-break threshold → BROKEN
    ├── correct click → BANK → WAITING
    └── small motion below resume threshold → remain SETTLED

BROKEN
    ↓ correct click
NO BANK → WAITING
```

---

## 11. Do not allow re-entry from SETTLED to TRACKING
Once SETTLED:
- do not return to TRACKING
- either remain SETTLED
- bank on click
- or break if speed rises too much

This is important because SETTLED represents the end of the movement.

---

## 12. Keep fresh-input gating
Preserve the existing rule:

```text
correct click
→ WAITING
→ ignore old lerp tail
→ fresh raw physical mouse input
→ ARMED
→ rendered motion creates next line
```

Do not let residual post-click lerp motion become a new line.

---

## 13. Raw input remains only an arming signal
Raw mouse input must still only answer:

```text
"did the player begin a new intentional movement?"
```

Do not use raw input for:
- line direction
- score
- speed
- break angle
- line geometry

All actual mechanics remain based on rendered post-lerp camera motion.

---

## 14. Rendered speed remains the source of settle behavior
Compute speed from:

```js
currentYaw
currentPitch
```

Each frame:

```text
deltaYaw = currentYaw - previousYaw
deltaPitch = currentPitch - previousPitch

stepAngle = sqrt(deltaYaw² + deltaPitch²)

renderedAimSpeed = stepAngle / deltaTimeSeconds
```

Unit:

```text
degrees per second
```

Use this same value for:
- entering SETTLED
- resume-break detection

---

## 15. True 3D line goal
Replace the current line visual with a true 3D world-space segment.

The line should not be:
- screen-space
- tied to cursor pixels
- tied to the keyboard surface
- reprojected in a way that visibly drifts on long movements

It should exist in the same 3D coordinate system as the keyboard and enclosure.

---

## 16. Use an invisible aiming shell
Conceptually, place an invisible sphere around the player.

Each rendered aim direction maps to a point on that sphere.

Add:

```js
straightLineWorldDistance: 600
```

This is the shell radius in world/CSS-3D pixels.

The shell is never rendered.

Only the line between two mapped aim points is visible.

---

## 17. Convert yaw/pitch to a 3D direction
From rendered camera orientation:

```js
currentYaw
currentPitch
```

derive a normalized direction vector.

Conceptual formula:

```text
x = sin(yaw) * cos(pitch)
y = -sin(pitch)
z = cos(yaw) * cos(pitch)
```

Exact signs must be verified against the project's CSS/world coordinate system.

Validate:
- right movement moves endpoint right
- left movement moves endpoint left
- up movement moves endpoint up
- down movement moves endpoint down

Do not assume signs blindly.

---

## 18. Store line start point once
When state transitions from ARMED to TRACKING:

1. capture the current rendered yaw/pitch
2. convert to normalized direction
3. multiply by `straightLineWorldDistance`
4. offset from the player/camera world origin
5. store as `lineStartWorld`

Do not recompute this start point later.

It remains fixed for the entire attempt.

---

## 19. Update endpoint each frame
While TRACKING or SETTLED:

1. read current rendered yaw/pitch
2. convert to normalized direction
3. multiply by `straightLineWorldDistance`
4. compute `lineEndWorld`
5. update the 3D line segment from start to end

The endpoint may continue to shift slightly during SETTLED if the rendered camera still moves slightly.

That is acceptable and honest.

---

## 20. Keep scoring independent of 3D line radius
Visual line geometry and score geometry are separate.

Score remains:

```text
rendered angular distance × straightLinePointsPerDegree
```

Do not use 3D chord length for points.

Changing:

```js
straightLineWorldDistance
```

must not change score.

---

## 21. Recommended line rendering method
Preferred implementation:
- one reusable CSS 3D rectangular element
- its width represents distance between world-space endpoints
- its height uses `straightLineThickness`
- positioned/oriented in 3D to connect start and end

Do not introduce:
- WebGL
- a second camera
- per-frame DOM creation
- a large canvas system

Keep the implementation pure HTML/CSS/JS and lightweight.

---

## 22. 3D segment math
Given:

```text
A = lineStartWorld
B = lineEndWorld
```

Compute:

```text
D = B - A
length = |D|
```

Then:
- set line width to `length`
- set line thickness from CONFIG
- place line at start or midpoint
- orient local +X axis to vector D

Possible angle derivation:

```text
yaw = atan2(D.z, D.x)
pitch = atan2(D.y, sqrt(D.x² + D.z²))
```

Exact transform order must be validated against the current CSS 3D coordinate system.

Do not alter the authoritative world/camera transform.

---

## 23. Line parent
The 3D line must live in the shared 3D world.

Do not parent it to:
- a key
- keyboard curvature layer
- active key
- screen-space overlay

Place it in a dedicated world-space line layer that inherits the same camera/world transform as:
- keyboard
- enclosure
- 3D score counter

---

## 24. Crosshair remains separate
The crosshair remains screen-centered and HUD-like.

Do not attach the 3D line to crosshair DOM coordinates.

The relationship is conceptual:
- crosshair = current center ray
- line = history of that ray mapped into world space

---

## 25. Line render order
Keep the line visually secondary to targets.

Suggested order:

```text
active key / hit state
keyboard
3D line
environment
```

or, if visibility requires:

```text
active key
3D line
keyboard
environment
```

Choose the lowest-risk option during implementation.

Do not flatten the keyboard or destroy `preserve-3d` to force layering.

---

## 26. Line lifecycle
Use one reusable line element.

### WAITING
hidden

### ARMED
hidden

### TRACKING
visible and updating

### SETTLED
visible and updating subtly

### BROKEN
switch to broken color if configured, fade, then hide

### BANKED
fade/reset, then hide

Do not spawn new line elements each frame.

---

## 27. Preserve line parameters
Keep existing configurable values:
- `straightLineColor`
- `straightLineBrokenColor`
- `straightLineThickness`
- `straightLineOpacity`
- `straightLineFadeDuration`
- `straightLineBreakAngle`
- `straightLineMinStep`
- `straightLinePointsPerDegree`

Add:
- `straightLineSettleSpeed`
- `straightLineResumeBreakSpeed`
- `straightLineMinSettleDistance`
- `straightLineWorldDistance`

---

## 28. Suggested CONFIG additions
Recommended defaults:

```js
straightLineSettleSpeed: 3,          // deg/s
straightLineResumeBreakSpeed: 8,     // deg/s
straightLineMinSettleDistance: 0.25, // degrees
straightLineWorldDistance: 600       // world px
```

Keep:

```js
straightLinePointsPerDegree: 1
```

unchanged.

---

## 29. Same-direction restart test
This is the primary new behavior test.

Steps:
1. make a clean movement in one direction
2. slow enough to enter SETTLED
3. accelerate again above `straightLineResumeBreakSpeed`
4. keep moving in exactly the same direction

Expected:
- line breaks immediately
- no bank is possible
- no new line begins
- attempt remains locked until correct click

---

## 30. Valid settle-and-click test
Steps:
1. begin clean movement
2. remain within break angle
3. move at least `straightLineMinSettleDistance`
4. slow below settle threshold
5. click target before re-accelerating

Expected:
- line banks
- score increases
- hit flashes blue
- next target enters WAITING

---

## 31. Natural jitter test
After SETTLED:
- allow small motion below resume-break threshold
- click target

Expected:
- line remains valid
- bank succeeds

No false break from tiny hand/camera noise.

---

## 32. Stop-and-resume test
Steps:
1. move
2. stop/slow until SETTLED
3. wait
4. accelerate again

Expected:
- break occurs regardless of direction
- this confirms the mechanic detects a second movement burst

---

## 33. Direction-break regression
Before SETTLED:
- change direction beyond `straightLineBreakAngle`

Expected:
- break as before
- settle system must not interfere with angle-based break logic

---

## 34. Residual lerp-tail regression
After a correct click:
- do not physically move mouse

Expected:
- old lerp tail can continue visually
- state remains WAITING
- no line appears
- no settle occurs
- no points accumulate

---

## 35. Immediate next-flick regression
After click:
- immediately begin new mouse movement

Expected:
- fresh input arms the line
- existing arming skip logic still protects against old-tail contamination
- new rendered movement begins the real 3D line promptly

---

## 36. Long-distance 3D stability test
Test:
- far left → far right
- far right → far left
- top-left → bottom-right
- bottom-left → top-right

Expected:
- start point stays fixed in world space
- endpoint follows rendered aim
- line remains spatially stable
- no screen-attached drift
- perspective changes naturally

---

## 37. Box/sphere regression
Test in:
- box environment
- sphere environment

Expected:
- line shares the same authoritative camera/world transform
- no separate perspective mismatch
- line stays inside the enclosure
- environment geometry is unchanged

---

## 38. Camera-angle regression
Test near:
- max left yaw
- max right yaw
- max up pitch
- max down pitch
- diagonal extremes

Expected:
- 3D line orientation remains correct
- no transform flips
- no sudden line inversion
- no NaN/Infinity geometry

---

## 39. Repeated-letter regression
Use words such as:
- `letter`
- `apple`
- `coffee`

Expected:
- each correct click resets to WAITING
- previous line never leaks into repeated key
- no movement means no new line
- moving away/back creates a fresh attempt
- blue flash occurs every click

---

## 40. Wrong-click behavior
Keep current behavior:
- wrong click does not bank
- wrong click does not reset attempt
- wrong click does not subtract score
- wrong click does not create a second line chance

If SETTLED, a wrong click leaves it SETTLED unless subsequent movement triggers resume-break.

---

## 41. Aim-lerp toggle
Keep current behavior:
- toggling lerp invalidates current unbanked attempt
- reset to WAITING
- preserve total score
- require fresh physical input

Do not carry TRACKING or SETTLED across a lerp mode switch.

---

## 42. Blur/pointer-lock loss
On:
- window blur
- tab switch
- pointer-lock loss

Do:
- hide line
- reset unbanked state to WAITING
- reset rendered speed state safely
- preserve banked score
- sync previous yaw/pitch to current values

---

## 43. Performance requirements
The implementation should remain extremely light.

Requirements:
- one reusable line DOM element
- simple vector math per frame
- no point-history array
- no new elements per frame
- no canvas scene redraw
- no new camera system
- no WebGL dependency

---

## 44. Documentation updates after implementation
Update `docs/project_rules.txt` with:
- a settled movement is considered complete
- speeding up again after settling breaks the line even in the same direction
- settle/resume logic uses rendered post-lerp speed
- straight-line visual is true world-space 3D geometry
- line points are mapped on a fixed invisible radius around the player
- changing world-line radius must not change score
- the line shares the authoritative world/camera transform
- only one reusable line visual is allowed

Mark this plan implemented only after regression tests pass.

---

## 45. Recommended implementation order
1. Save a known-good build.
2. Inspect current line state machine.
3. Add SETTLED state.
4. Add settle speed.
5. Add resume-break speed.
6. Add minimum settle distance.
7. Make bank require SETTLED.
8. Test settle behavior before touching line rendering.
9. Test same-direction restart break.
10. Verify residual lerp-tail protection.
11. Verify repeated letters.
12. Inspect current line rendering path.
13. Add yaw/pitch-to-direction helper.
14. Add `straightLineWorldDistance`.
15. Create one dedicated world-space line element.
16. Store start world point when TRACKING begins.
17. Update end world point each frame.
18. Add CSS 3D segment orientation math.
19. Remove old screen/projection-linked line path.
20. Test long-distance line stability.
21. Test box environment.
22. Test sphere environment.
23. Test max camera angles.
24. Verify score remains angular and unchanged by line radius.
25. Run performance test.
26. Update project rules.
27. Mark plan implemented.

---

## Acceptance criteria
Implementation is complete only when:
- line can enter SETTLED after enough clean movement
- settle uses rendered post-lerp speed
- speeding up again above threshold after SETTLED breaks the line
- this happens even if direction stays exactly the same
- minor speed fluctuations do not cause false breaks
- minimum settle distance prevents zero-length banking
- banking follows: one movement → settle → click
- fresh-input gating still works
- residual old lerp tail cannot start the next line
- line is a true 3D world-space segment
- line start point remains fixed in world space
- endpoint follows current rendered aim direction
- line no longer drifts as a screen-space/projection artifact
- line shares the same world/camera transform as keyboard/environment
- `straightLineWorldDistance` does not affect score
- scoring remains rendered angular distance × `straightLinePointsPerDegree`
- repeated letters remain correct
- current aim feel, keyboard curvature, enclosure, and crosshair remain unchanged


## Implementation result
- Added settled-state behavior with `straightLineSettleSpeed: 3`.
- Added same-direction restart breaking with `straightLineResumeBreakSpeed: 8`.
- Added `straightLineMinSettleDistance: 0.25`.
- Banking now requires a settled line; the existing `straightLineBankMaxSpeed: 8` remains as a final speed safety cap.
- Replaced the fixed screen-space line with one reusable true CSS 3D segment inside the gameplay world.
- Added `straightLineWorldDistance: 600`; scoring remains angular and independent of this visual radius.
- Preserved fresh-input arming and residual-lerp-tail protection.
- Regression tests covered zero-length settle prevention, valid settle/bank, same-direction resume break, residual-tail waiting, and long-distance 3D rendering.
