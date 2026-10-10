# aim_typer — Spherical Arc Line Rendering Plan

## Status
**Implemented in aim_typer 0.0.2. Second-pass plan completed and regression-checked.**

This pass was checked against the current `0.0.2-landing-resolution` build and its actual line-rendering path, including:

- `aimWorldPointForOrientation()`
- `lineFacingBasis()`
- `renderStraightLineSegment()`
- `updateStraightLineVisual()`
- `lineStartWorld`
- `lineEndWorld`
- TRACKING / LANDED / BROKEN behavior
- line fade/reset behavior
- the shared `world` camera transform
- the current CSS 3D line layer

The central correction from the first draft is important:

> **Do not use endpoint SLERP as the primary interpolation.**

The gameplay defines a "straight" stroke in **yaw/pitch movement space**. Therefore the visual should interpolate linearly through yaw/pitch and map those intermediate orientations onto the fixed-radius 3D aim shell.

That produces the desired curved world-space line while making the visual correspond exactly to the same angular coordinate system used by the gameplay logic.

---

# 1. Goal

Replace the current single straight 3D chord:

```text
START •────────────• END
```

with a segmented world-space curve that follows the player-centered fixed-radius aim shell:

```text
START •╮
       ╰─────╮
             ╰──• END
```

The curve should become visibly curved across long movements while remaining naturally almost straight for short movements.

The gameplay meaning remains:

```text
clean straight movement in rendered yaw/pitch space
```

The visual meaning becomes:

```text
that straight angular movement mapped onto a 3D sphere around the player
```

---

# 2. Preserve all current gameplay behavior

Do not alter:

- `IDLE → WAITING → ARMED → TRACKING → LANDED/BROKEN`
- fresh raw-input gating
- residual old-lerp-tail protection
- arm sample skipping
- raw input being used only to arm a new attempt
- post-lerp rendered yaw/pitch as the gameplay source
- fixed-reference direction-break logic
- `straightLineBreakAngle`
- settle confirmation timing
- settle-on-target → LANDED
- settle-off-target → BROKEN
- one attempt per target
- LANDED target-hold checks
- LANDED same-direction resume break
- LANDED changed-direction break
- BROKEN terminal behavior
- score accumulation
- `straightLinePointsPerDegree: 1`
- score freezing at LANDED
- key brightness logic
- hover-white target logic
- blue hit flash
- keyboard curvature
- local-normal key pop
- score counter
- enclosure box/sphere
- confetti
- word progression
- repeated letters
- crosshair
- pointer-lock behavior
- aim lerp feel/defaults
- version `0.0.2`

This implementation must be a rendering-only change.

---

# 3. Preserve the one-authoritative-world rule

The keyboard, line, score, and related world-space elements must continue to inherit the existing shared world transform.

Current camera transform:

```text
world rotates by rendered cameraYaw / cameraPitch
```

Do not create:

- a second camera
- a second perspective root
- a second independently rotated world
- a screen-space line overlay
- a keyboard-local line world

The curved line must remain inside the current shared 3D `world`.

---

# 4. Preserve the current camera pivot / shell center exactly

The current line mapping is centered around the CSS camera/player pivot:

```text
(0, 0, CONFIG.perspective)
```

Do not silently change the origin to `(0, 0, 0)`.

The current mapping is effectively:

```js
relativeX = radius * cos(pitch) * sin(yaw)
relativeY = radius * sin(pitch)
relativeZ = -radius * cos(pitch) * cos(yaw)

worldPoint = {
  x: relativeX,
  y: relativeY,
  z: CONFIG.perspective + relativeZ
}
```

Every generated arc point must preserve this exact convention.

---

# 5. Do not use generic endpoint SLERP as the primary curve

The first-pass plan proposed:

```text
SLERP(startDirection, endDirection)
```

That creates a great-circle path between the endpoints.

That is mathematically valid on a sphere, but it is not always the same path as a straight movement in the game's current yaw/pitch coordinate system.

Example:

```text
same pitch
large horizontal yaw movement
```

A great-circle interpolation can change pitch between endpoints.

But the gameplay's straight horizontal movement is:

```text
pitch stays constant
yaw changes linearly
```

The visual should reflect the gameplay definition.

---

# 6. Correct interpolation model: linear yaw/pitch → spherical mapping

Store the stroke's start and end orientations:

```js
lineStartYaw
lineStartPitch
lineEndYaw
lineEndPitch
```

For each sample `t` from 0 to 1:

```js
yaw = lerp(lineStartYaw, lineEndYaw, t)
pitch = lerp(lineStartPitch, lineEndPitch, t)
```

Then map that interpolated orientation through the existing shell function:

```js
point = aimWorldPointForOrientation(yaw, pitch)
```

This guarantees:

- every point remains on the same spherical shell
- horizontal angular movement remains horizontal in yaw/pitch
- vertical angular movement remains vertical in yaw/pitch
- diagonal movement follows the same straight angular relation the gameplay evaluates
- the line still visibly curves in 3D space

---

# 7. Why orientation interpolation is the strongest match

The game currently judges straightness using:

```text
(deltaYaw, deltaPitch)
```

A clean movement means its direction in that 2D angular space remains approximately constant.

Therefore the idealized visual stroke between the start and end should also be:

```text
a straight segment in yaw/pitch space
mapped onto the sphere
```

This keeps:

```text
gameplay geometry
and
visual geometry
```

conceptually aligned.

---

# 8. The curve is on the sphere, but is not required to be a great circle

Terminology in code/docs should be precise.

Call it:

```text
spherical aim arc
```

or:

```text
orientation-space arc
```

Do not claim every path is a great-circle geodesic.

The important invariant is:

```text
all visual samples lie on the fixed-radius aim shell
```

---

# 9. Preserve `straightLineWorldDistance`

Keep:

```js
straightLineWorldDistance: 600
```

Meaning:

```text
radius of the invisible player-centered shell used for line rendering
```

This value affects visual placement only.

It must never change:

- score
- movement validity
- break angle
- settle timing
- banking
- line state

---

# 10. Replace world-point-only state with orientation state

The current build stores:

```js
lineStartWorld
lineEndWorld
```

For the curved renderer, add authoritative orientation state:

```js
lineStartYaw
lineStartPitch
lineEndYaw
lineEndPitch
```

World points become derived render data.

Recommended ownership:

```text
orientation values = authoritative geometry state
sampled world points = derived visual geometry
```

This makes re-rendering after resize/config changes reliable.

---

# 11. Keep `lineStartWorld` / `lineEndWorld` only if other logic needs them

If no gameplay code depends on these after the arc refactor, remove them from authoritative state.

If retaining them for compatibility/debugging:

```text
lineStartWorld = shell point for lineStartYaw/lineStartPitch
lineEndWorld   = shell point for lineEndYaw/lineEndPitch
```

Do not maintain two independently mutable geometry representations.

Orientation must remain the source of truth.

---

# 12. Critical start-orientation rule

The current build deliberately moves:

```js
lineOriginYaw
lineOriginPitch
```

forward while skipped residual samples are ignored.

That behavior must be preserved.

When ARMED finally becomes TRACKING:

```text
lineStartYaw   = lineOriginYaw
lineStartPitch = lineOriginPitch
```

Do **not** set the start orientation to the current camera orientation after the first accepted movement sample.

Otherwise the first valid part of the stroke would disappear from the visual.

---

# 13. TRACKING endpoint rule

When TRACKING begins:

```text
lineEndYaw   = cameraYaw
lineEndPitch = cameraPitch
```

During every later valid TRACKING sample:

```text
lineEndYaw   = cameraYaw
lineEndPitch = cameraPitch
```

Only valid movement may update the endpoint.

---

# 14. Invalid direction samples must not update endpoint

Current behavior correctly breaks before awarding invalid movement.

Preserve that for the arc.

If:

```text
changeAngle > straightLineBreakAngle
```

then:

- do not update `lineEndYaw`
- do not update `lineEndPitch`
- do not add score
- do not generate the curve through the invalid sample
- fade the last valid arc geometry

---

# 15. Off-target settle endpoint must be captured

At confirmed settle:

```text
lineEndYaw   = cameraYaw
lineEndPitch = cameraPitch
```

before target evaluation.

Then:

```text
on target  → freeze arc as LANDED
off target → freeze same settled arc, then BROKEN/fade
```

This keeps the visual endpoint exactly where the movement ended.

---

# 16. LANDED freezes orientation, not a screen projection

At LANDED:

freeze:

```js
lineStartYaw
lineStartPitch
lineEndYaw
lineEndPitch
```

Do not update them afterward.

Because the arc is regenerated into the same shared 3D world, it remains spatially stable while camera perspective changes naturally.

---

# 17. Curved line is idealized, not historical

Do not store the actual per-frame path.

Do not render a breadcrumb/history polyline.

The arc is reconstructed from:

```text
start orientation
end orientation
```

using the straight yaw/pitch interpolation.

This means a valid stroke remains visually clean rather than exposing micro-jitter.

---

# 18. Do not use the curve to judge gameplay

The arc renderer is visual only.

Never derive:

- break angle
- score
- settle speed
- landing validity
- movement speed

from the segment geometry.

Gameplay continues to use the existing rendered yaw/pitch sampling.

---

# 19. Segment pool architecture

Replace the one current:

```html
<div id="straightLineVisual">
```

with a fixed reusable pool of short 3D segment elements.

Conceptually:

```html
<div id="straightLineWorldLayer" class="straight-line-world-layer">
  <div class="straight-line-segment"></div>
  <div class="straight-line-segment"></div>
  ...
</div>
```

No segment is created or destroyed during gameplay.

---

# 20. Keep the existing world layer

Reuse:

```html
#straightLineWorldLayer
```

Do not add another world transform.

The segment children inherit the same world rotation as the keyboard.

The layer remains:

```css
transform-style: preserve-3d;
pointer-events: none;
```

---

# 21. Do not animate opacity on the parent world layer

CSS opacity on a 3D parent can introduce flattening/compositing behavior.

Keep opacity transitions on the individual line-segment elements.

A parent class may control them via selectors, but the parent itself should remain fully opaque.

Example:

```css
.straight-line-world-layer.is-hidden .straight-line-segment {
  opacity: 0;
}
```

rather than:

```css
.straight-line-world-layer {
  opacity: 0.5;
}
```

---

# 22. Refactor the current segment renderer

The existing:

```js
lineFacingBasis(start, end)
```

already contains useful 3D orientation math.

Preserve/reuse it.

Refactor:

```js
renderStraightLineSegment()
```

into a lower-level helper conceptually like:

```js
render3DSegment(element, startWorld, endWorld)
```

The helper should:

1. compute start→end vector
2. compute length
3. compute camera-facing basis
4. create the same matrix3d orientation
5. set width
6. set transform
7. set visibility/opacity as directed by the arc renderer

Do not rewrite proven segment orientation math unnecessarily.

---

# 23. Preserve camera-facing strip behavior per segment

The current line rectangle is oriented so its thin face remains readable from the camera.

Continue to calculate this independently for each small arc segment.

This means each short rectangular strip:

```text
follows the curve direction
while facing the player as much as possible
```

This is acceptable even if neighboring strip roll angles differ slightly.

---

# 24. Avoid visible segment joints

Segmented curves may expose tiny cracks.

Preferred fix:

```text
slightly extend each segment beyond its mathematical endpoint
```

Add:

```js
straightLineArcSegmentOverlap: 0.75
```

Unit: world/CSS px.

Each rendered segment may use:

```text
visualLength = exactLength + overlap
```

Do not alter the sampled points themselves.

---

# 25. Default arc resolution should be adaptive

A fixed 16 segments is acceptable, but a second pass suggests a better balance:

```js
straightLineArcMaxSegments: 32,
straightLineArcDegreesPerSegment: 3
```

Determine approximate angular span in the same coordinate space:

```js
angularSpan = hypot(
  lineEndYaw - lineStartYaw,
  lineEndPitch - lineStartPitch
)
```

Then:

```js
activeSegmentCount = clamp(
  ceil(angularSpan / straightLineArcDegreesPerSegment),
  1,
  straightLineArcMaxSegments
)
```

This gives:

- short strokes → few segments
- long strokes → smoother arcs
- fixed bounded DOM cost

---

# 26. Preallocate the maximum pool

At setup/config application:

```text
create straightLineArcMaxSegments segment elements once
```

During gameplay:

- first `activeSegmentCount` are used
- remaining elements are hidden

Do not resize the DOM pool every frame.

---

# 27. Runtime CONFIG changes

If:

```js
straightLineArcMaxSegments
```

changes through CONFIG before `applyConfig()`:

- rebuild pool only if the required maximum differs from the existing pool size

Do not rebuild merely because:
- stroke endpoint changes
- angle changes
- active segment count changes

`straightLineArcDegreesPerSegment` may change without rebuilding.

---

# 28. Suggested defaults

Add:

```js
straightLineArcMaxSegments: 32,       // maximum reusable 3D segment elements
straightLineArcDegreesPerSegment: 3,  // target angular span per segment
straightLineArcSegmentOverlap: 0.75   // px. Hides tiny joints
```

Preserve:

```js
straightLineWorldDistance: 600,
straightLineThickness: 2,
straightLineColor: "#ffffff",
straightLineBrokenColor: "#555555",
straightLineOpacity: 1.0,
straightLineFadeDuration: 0.15
```

---

# 29. Arc point generation

For:

```text
segmentCount = N
```

generate:

```text
N + 1 sample points
```

For `i = 0 ... N`:

```js
t = i / N

yaw = lineStartYaw + (lineEndYaw - lineStartYaw) * t
pitch = lineStartPitch + (lineEndPitch - lineStartPitch) * t

point[i] = aimWorldPointForOrientation(yaw, pitch)
```

Then each segment connects:

```text
point[i] → point[i + 1]
```

---

# 30. All generated points must remain on the shell

For debugging, verify each point relative to camera pivot:

```text
pivot = (0, 0, CONFIG.perspective)

distance(point, pivot)
≈ straightLineWorldDistance
```

Allow small floating-point error only.

This test confirms the arc never cuts inward like the old chord.

---

# 31. Why the new visual will actually look curved

The old renderer connects only:

```text
start world point → end world point
```

which forms a chord through the sphere.

The new renderer samples many intermediate orientations and maps each one to the spherical surface.

Therefore the polyline follows the outer shell.

Across large angular movement, the difference becomes visually obvious.

---

# 32. Short movements should still look almost straight

For adjacent keys, angular span may be only a few degrees.

A spherical shell curve over that short span is naturally close to a straight chord.

Do not artificially exaggerate curvature.

No:

```js
curveStrength
```

parameter should be added.

---

# 33. Long horizontal sweep behavior

For a horizontal stroke:

```text
startPitch ≈ endPitch
yaw changes substantially
```

Intermediate pitch remains approximately fixed because orientation interpolation uses:

```text
lerp(startPitch, endPitch)
```

The line should visibly wrap around the player-centered shell without artificially bowing vertically.

This is one of the reasons orientation interpolation is preferable to endpoint SLERP here.

---

# 34. Long vertical sweep behavior

For:

```text
yaw approximately fixed
pitch changes substantially
```

the arc should wrap vertically along the shell.

No horizontal deviation should be introduced by the renderer.

---

# 35. Diagonal sweep behavior

For a clean diagonal:

```text
yaw and pitch both change linearly
```

the rendered curve should preserve that same angular relation while mapping it onto the 3D shell.

It will appear curved in perspective, but it should not acquire arbitrary extra curvature.

---

# 36. Keep yaw-wrap logic simple under current limits

Current camera yaw is clamped to approximately:

```text
±64°
```

So there is no ±180° wrap crossing.

Normal numeric interpolation is safe.

Do not add generalized longitude-wrap code unless camera limits change later.

---

# 37. Arc renderer helper

Add a pure visual helper conceptually:

```js
renderStraightLineArc(broken = false)
```

Responsibilities:

1. verify line is renderable
2. calculate yaw/pitch span
3. choose active segment count
4. generate shell points
5. call `render3DSegment()` for each adjacent pair
6. hide unused pool elements
7. apply normal/broken class/state consistently
8. set opacity to configured line opacity

It should not mutate gameplay state.

---

# 38. TRACKING render behavior

During TRACKING:

1. update valid `lineEndYaw` / `lineEndPitch`
2. update score/gameplay state exactly as current code does
3. call:

```js
renderStraightLineArc(false)
```

The arc grows live.

---

# 39. LANDED render behavior

During LANDED:

- orientation endpoints remain frozen
- `updateStraightLineVisual()` may safely call:

```js
renderStraightLineArc(false)
```

after resize/config changes

because it regenerates the same frozen geometry.

This is better than freezing only CSS transforms.

---

# 40. Resize behavior improves with orientation state

Current resize handling calls:

```js
updateStraightLineVisual()
```

With authoritative yaw/pitch endpoints:

- resize can rebuild the arc correctly
- changes to perspective/world-distance can be re-rendered from orientation
- no stale world-point dependency is required

This is a reason to keep orientations as the source of truth.

---

# 41. BROKEN from TRACKING

On a direction break:

- invalid sample does not update endpoint
- current endpoint remains last valid orientation
- render broken arc from start to last valid endpoint
- fade all active segments

The failed movement should not appear in the arc.

---

# 42. BROKEN from LANDED

When a frozen landing becomes invalid:

- use frozen start/end orientations
- set arc segments to broken color
- fade
- do not update endpoint toward the invalidating motion

This preserves the completed stroke as the visual that failed.

---

# 43. BROKEN from off-target settle

At settle resolution:

- capture current rendered end orientation
- render the complete settled arc
- transition to BROKEN
- fade that exact geometry

No snapping backward.

---

# 44. Hide/reset helper must operate on the whole pool

Replace single-element behavior such as:

```text
width = 0
opacity = 0
remove broken class
```

with arc-pool behavior.

Immediate hide must:

- clear line fade timer
- set all segment opacity to 0
- hide/reset unused/all segment widths
- remove broken visual class/state
- set active segment count to 0

---

# 45. Fade behavior must be synchronized

All currently active segments should:

- change to broken color together when needed
- begin opacity transition together
- finish hiding together

Use one shared fade timer.

Do not start one timeout per segment.

---

# 46. Prevent stale fade from affecting a later stroke

Current code already clears the single line fade timer when immediately hiding/reusing the line.

Preserve that discipline.

Before a new arc becomes visible:

```text
clear pending fade timer
reset segment opacity/class
```

A stale broken-line fade callback must never hide a newer stroke.

If current cleanup proves insufficient after refactor, add a small visual generation ID.

Do not add it unnecessarily if one shared timer + mandatory cleanup already guarantees safety.

---

# 47. CSS segment class

Replace `.straight-line-visual` with something like:

```css
.straight-line-segment
```

Each segment should preserve:

```css
position: absolute;
left: 0;
top: 0;
height: var(--straight-line-thickness);
background: var(--straight-line-color);
opacity: 0;
transform-origin: 0 0;
transform-style: preserve-3d;
backface-visibility: visible;
pointer-events: none;
will-change: width, transform, opacity;
transition: opacity var(--straight-line-fade-duration) linear;
```

---

# 48. Broken styling

Prefer controlling broken style from the world layer:

```css
.straight-line-world-layer.is-broken .straight-line-segment {
  background: var(--straight-line-broken-color);
}
```

Normal:

```css
.straight-line-segment {
  background: var(--straight-line-color);
}
```

The layer class changes style only.

Do not put opacity on the 3D parent.

---

# 49. Active/unused segments

Unused pool segments should have:

```text
width: 0
opacity: 0
```

or equivalent hidden state.

Do not use `display: none` if toggling it causes unnecessary layout/state churn.

No segment should retain visible stale transforms beyond `activeSegmentCount`.

---

# 50. Segment overlap implementation

When rendering segment `i`:

```text
exactLength = distance(A, B)
visualLength = exactLength + straightLineArcSegmentOverlap
```

Keep start transform anchored at the mathematical start point.

For the final segment, overlap may still be applied because a sub-pixel overshoot is negligible.

If it visibly overshoots target endpoints, omit overlap on the final segment.

Test visually before choosing.

---

# 51. Do not let overlap affect point positions or score

Overlap is visual only.

Never:
- alter sample points
- alter line endpoint
- alter score
- alter break logic

---

# 52. `lineFacingBasis()` midpoint camera vector remains valid

For each short segment, the current helper computes a midpoint and points the rectangle toward the camera.

This can continue to use:

```text
camera pivot z = CONFIG.perspective
```

No new camera-facing math is required.

---

# 53. Near-zero segment handling

At very small spans, some sampled segment lengths may approach zero.

`render3DSegment()` should:

- safely hide a near-zero segment
- never generate invalid matrices
- not throw
- not leave stale visible width

---

# 54. No SLERP antipodal complexity is needed

Because the revised plan uses yaw/pitch interpolation, the implementation no longer needs:

- dot-product SLERP singularity handling
- antipodal vector fallback
- great-circle orthogonal-axis selection

This simplifies the implementation and better matches gameplay.

Remove those requirements from the first-pass plan.

---

# 55. No historical allocation

Do not allocate/store an ever-growing path.

Only the current generated:

```text
N + 1 shell points
```

are needed per render.

They can be:
- a small temporary array
- or reused point storage

No frame history.

---

# 56. Performance target

Default maximum:

```js
straightLineArcMaxSegments: 32
```

Worst case per rendered movement update:

```text
33 shell-point calculations
32 short segment transforms
```

This should be lightweight.

Do not perform within the segment loop:

- `getBoundingClientRect()`
- DOM queries
- style reads that force layout
- node creation
- environment rebuilds

Only write transforms/width/opacity as needed.

---

# 57. Build segment references once

Store:

```js
straightLineSegments = [...]
```

Do not repeatedly call:

```js
querySelectorAll(...)
```

inside the animation loop.

---

# 58. Arc color/thickness CONFIG remains live

`applyConfig()` should continue setting:

```text
--straight-line-color
--straight-line-broken-color
--straight-line-thickness
--straight-line-opacity
--straight-line-fade-duration
```

All segment elements consume the same CSS variables.

No per-segment color calculation is needed.

---

# 59. Arc segment-count CONFIG application

`applyConfig()` should also ensure the pool matches:

```js
straightLineArcMaxSegments
```

If pool already matches, do nothing.

This keeps configuration centralized.

---

# 60. `straightLineWorldDistance` re-render behavior

If CONFIG is reapplied and radius changes:

- TRACKING or LANDED arc can be regenerated from stored orientations
- score remains unchanged

This is cleaner than storing immutable world endpoints alone.

---

# 61. Crosshair remains HUD-only

No change.

The line endpoint is derived from:

```js
cameraYaw
cameraPitch
```

not from:

- `crosshair.getBoundingClientRect()`
- center screen pixels
- DOM mouse position

---

# 62. Do not map arc onto keyboard curvature

The keyboard has its own:

```text
horizontalWarp
verticalWarp
horizontalDepth
verticalDepth
```

None of these affect the line arc.

The arc represents aim space around the player, not keyboard surface geometry.

---

# 63. Preserve line render depth/layering

Keep the current line world layer location unless testing shows a concrete depth problem.

Do not solve visibility by:

- flattening the keyboard
- moving to screen space
- creating another world
- disabling `preserve-3d`

The existing line is already spatially stable; only its shape changes.

---

# 64. Primary visual test: reproduce the user's screenshot

Create a long horizontal stroke similar to the screenshot where the current white line looks ruler-straight.

Expected after implementation:

- the line visibly follows the shell
- curvature is clearly perceptible
- no artificial vertical bow
- line remains anchored in 3D

This is the primary acceptance image.

---

# 65. Direct old-vs-new debug comparison

During implementation only, temporarily render:

```text
old straight chord
new spherical aim arc
```

for identical endpoints.

This makes verification obvious.

Remove the old chord before final delivery.

Do not ship both.

---

# 66. Short-stroke test

Use nearby keys.

Expected:

- line is almost straight
- no exaggerated curve
- no obvious polygon joints
- adaptive renderer may use only 1–3 segments

---

# 67. Long horizontal test at center pitch

Expected:

- smooth equatorial-style arc
- clearly curved on long sweep
- start remains fixed
- endpoint follows valid rendered aim

---

# 68. Long horizontal test away from center pitch

This specifically validates the second-pass interpolation correction.

Expected:

- approximate pitch remains consistent across the interpolation
- line wraps around shell
- no great-circle-induced vertical bow

---

# 69. Long vertical test

Expected:

- smooth vertical shell curve
- no sideways bow
- no transform flipping

---

# 70. Long diagonal test

Expected:

- yaw/pitch relation remains linear
- projected 3D path looks smoothly curved
- no staircase/jagged joints

---

# 71. Segment smoothness test

At default:

```js
straightLineArcMaxSegments: 32
straightLineArcDegreesPerSegment: 3
```

The user should not perceive individual straight pieces under normal play.

If joints remain visible:

1. confirm overlap works
2. reduce degrees per segment to 2
3. only then consider increasing max pool

Do not jump to a huge segment count.

---

# 72. Shell-radius invariant test

For sampled points:

```text
distance from (0, 0, perspective)
```

must remain approximately:

```text
straightLineWorldDistance
```

Test:
- horizontal
- vertical
- diagonal
- extreme yaw/pitch

---

# 73. TRACKING test

Expected:

- arc grows only on valid movement
- invalid movement does not extend it
- score continues unchanged from existing logic
- adaptive active segment count updates without stale segments

---

# 74. LANDED freeze test

After a valid landing:

- line points stop changing
- orientations stop changing
- arc shape remains fixed
- score remains frozen
- shared camera/world transform may still change perspective naturally

---

# 75. LANDED target-exit test

If landing later becomes BROKEN because aim leaves target:

- arc remains the frozen landed curve
- broken color/fade applies to that curve
- invalidating motion does not extend it

---

# 76. LANDED same-direction restart test

If resume-speed break occurs:

- frozen arc switches to broken/fades
- no new arc points appear
- gameplay outcome remains unchanged from current build

---

# 77. LANDED direction-change test

Same expectation:

- frozen landed arc is what fades
- changed-direction movement is not added visually

---

# 78. Off-target settle test

Expected:

- final valid settled endpoint is included
- full curved shell path reaches that endpoint
- then broken fade begins
- no backward snap

---

# 79. Direction-break test

Expected:

- invalid sample not included
- last-valid endpoint remains authoritative
- last-valid curved arc fades

---

# 80. Residual lerp-tail test

After correct click without fresh mouse input:

- no segments become visible
- no stale old transform flashes
- active segment count remains zero

---

# 81. Immediate next-flick test

After fresh input:

- arming protection still works
- line start comes from the current protected `lineOriginYaw/pitch`
- arc begins at the correct post-tail origin

This test specifically catches accidentally using current camera orientation as the start.

---

# 82. Repeated-letter test

On repeated physical key:

- old arc disappears immediately at accepted click
- next opportunity starts clean
- no old segment stays visible
- no stale fade hides future arc

---

# 83. Word-boundary test

During next-word delay:

- state remains IDLE
- all arc segments hidden
- no residual segment pool state visible

When next word appears:
- normal WAITING behavior resumes

---

# 84. Resize test

Resize during TRACKING and LANDED.

Expected:

- keyboard warp rebuild remains unaffected
- arc re-renders correctly from stored orientation endpoints
- no screen-coordinate drift

---

# 85. Box environment test

Expected:

- shared perspective remains correct
- curved line remains independent from wall geometry
- no clipping introduced by arc pool parent

---

# 86. Sphere environment test

Expected:

- environment sphere and line aim shell remain separate systems
- line uses `straightLineWorldDistance`
- environment uses `environmentSphereRadius`
- neither alters the other

---

# 87. Extreme camera-angle test

Near max yaw/pitch:

- every point remains finite
- no matrix explosion
- no reversed/inside-out segment
- no sudden orientation discontinuity

---

# 88. Thickness/readability test

At 2 px default:

- joints should remain visually connected
- camera-facing basis keeps strips readable
- perspective thickness variation is acceptable

Do not add screen-space thickness compensation unless user later requests it.

---

# 89. Fade test

Trigger BROKEN.

Expected:

- all active segments change color together
- all active segments fade together
- unused pool elements remain invisible
- one shared timer cleans up all widths/state

---

# 90. Fade-race test

Steps:

1. break line
2. quickly click correct target
3. begin next target
4. create new line before old fade would have finished

Expected:

- accepted click immediately cancels old fade
- old timeout cannot hide new line
- no broken color leaks into new arc

---

# 91. CONFIG invariant test

Change:

```js
straightLineWorldDistance
```

Expected:
- visual radius changes
- score identical

Change:

```js
straightLineArcDegreesPerSegment
```

Expected:
- smoothness changes
- gameplay identical

Change:

```js
straightLineArcMaxSegments
```

Expected:
- maximum visual resolution changes
- gameplay identical

---

# 92. Remove the old chord path completely

After verification:

Remove/replace:

```js
renderStraightLineSegment(broken)
```

as the top-level line renderer.

It may survive only as the lower-level:

```js
render3DSegment(element, start, end)
```

helper.

Do not leave two competing gameplay render paths.

---

# 93. Update comments/names

Replace comments that say:

```text
straight 3D segment
```

when referring to the full gameplay visual.

Use:

```text
spherical aim arc
segmented 3D arc
orientation-space arc
```

Keep "segment" only for the individual short DOM pieces.

---

# 94. Project-rules update after implementation

Update:

```text
docs/project_rules.txt
```

Add/replace:

- the line visual follows the fixed-radius player-centered aim shell
- the full visual is a segmented spherical aim arc, not one direct chord
- arc interpolation is linear in yaw/pitch because gameplay straightness is defined in yaw/pitch space
- each intermediate orientation is mapped through the existing world-shell function
- arc rendering is visual only
- score remains rendered angular distance
- arc radius/resolution never affects score
- no historical mouse-path polyline
- use one preallocated reusable segment pool
- all segment pieces inherit the one authoritative world/camera transform
- TRACKING updates only the valid endpoint
- LANDED freezes orientation endpoints and thus freezes the whole arc
- BROKEN fades last-valid/frozen arc
- current `lineOriginYaw/pitch` protection determines arc start after residual-tail skipping

Mark plan `008` implemented only after all regression tests pass.

---

# 95. Recommended implementation order

1. Back up the current `0.0.2-landing-resolution` build.
2. Add orientation endpoint state:
   - `lineStartYaw`
   - `lineStartPitch`
   - `lineEndYaw`
   - `lineEndPitch`
3. Populate start orientation from protected `lineOriginYaw/pitch`.
4. Populate/update end orientation only on valid movement.
5. Refactor current one-element segment math into `render3DSegment(element, start, end)`.
6. Add arc CONFIG values.
7. Replace the single line child with a preallocated segment pool.
8. Add/reuse pool construction inside config/setup.
9. Add orientation interpolation helper.
10. Generate intermediate shell points through `aimWorldPointForOrientation()`.
11. Add adaptive segment-count calculation.
12. Render adjacent point pairs using `render3DSegment`.
13. Add tiny segment overlap.
14. Replace TRACKING top-level chord rendering with arc rendering.
15. Replace LANDED top-level chord rendering with frozen arc rendering.
16. Update BROKEN rendering to use last-valid/frozen orientations.
17. Refactor hide/fade helpers to operate on the whole pool.
18. Ensure fade timer cleanup is race-safe.
19. Remove old top-level chord renderer.
20. Test the original long-horizontal screenshot case.
21. Test horizontal movement away from center pitch.
22. Test vertical movement.
23. Test diagonal movement.
24. Test short movements.
25. Test TRACKING invalid-direction endpoint preservation.
26. Test LANDED freeze.
27. Test LANDED invalidation.
28. Test off-target settlement.
29. Test residual-tail arming.
30. Test repeated letters.
31. Test word boundaries.
32. Test resize.
33. Test box environment.
34. Test sphere environment.
35. Test extreme yaw/pitch.
36. Test fade race.
37. Verify radius/resolution do not affect score.
38. Run performance check.
39. Update project rules.
40. Mark plan implemented.

---

# 96. Acceptance criteria

Implementation is ready only when:

- the current one-chord visual is replaced by a visibly curved shell-following line
- interpolation is linear in yaw/pitch, not generic endpoint SLERP
- every generated point uses the existing player-centered shell mapping
- every generated point stays at `straightLineWorldDistance` from the camera pivot
- horizontal strokes do not gain artificial vertical great-circle bow
- vertical strokes do not gain artificial horizontal bow
- diagonal strokes preserve their yaw/pitch relationship
- small movements remain naturally almost straight
- long movements visibly curve
- `lineStartYaw/pitch` comes from protected `lineOriginYaw/pitch`
- only valid movement updates `lineEndYaw/pitch`
- invalid direction samples do not extend the arc
- off-target settlement captures its true final endpoint
- LANDED freezes both endpoint orientations
- BROKEN from LANDED does not extend into invalid movement
- the arc uses a preallocated reusable segment pool
- no per-frame DOM creation occurs
- no historical point trail is stored
- no screen-space projection is used to construct the curve
- no keyboard curvature is applied to the arc
- the existing `lineFacingBasis()` math is reused for each short segment where practical
- segment seams are not visibly distracting
- fade/reset behavior is synchronized across the pool
- stale fade callbacks cannot affect a later stroke
- the line remains inside the one authoritative 3D world
- score remains exactly unchanged at 1 point per rendered angular degree
- arc radius and visual resolution have no gameplay effect
- all landing/break/settle/fresh-input behavior remains unchanged
- repeated letters remain correct
- no unrelated keyboard, enclosure, crosshair, confetti, or aim behavior regresses
