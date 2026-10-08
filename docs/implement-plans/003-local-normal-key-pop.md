# aim_typer — Local-Normal Key Pop Plan

## Status

Implemented and validated in aim_typer 0.0.2.

## Goal

Change the current key pop behavior so the active key no longer moves along one shared/global forward axis.

Instead, each key should bulge outward along its own local facing direction — effectively along the outward normal of that key face.

Because the keyboard is curved, this means:

- center keys pop mostly straight toward the player
- left-side keys pop diagonally toward the player from the left
- right-side keys pop diagonally toward the player from the right
- upper and lower rows also inherit their vertical curvature
- the preview key uses the same directional logic at partial depth

The result should feel like each key is physically protruding from the curved keyboard surface rather than sliding forward through world Z.

---

# 1. Preserve the current working scene

This task must not alter:

- camera perspective
- camera yaw/pitch behavior
- keyboard curvature
- enclosure geometry
- box/sphere switching
- crosshair behavior
- word progression
- click detection
- confetti behavior
- active-key color treatment
- preview-key opacity
- easing duration
- current 3D transform hierarchy

This is a focused change to **how pop displacement is calculated**.

Do not restructure unrelated systems.

---

# 2. Current behavior to replace

The current pop behavior conceptually behaves like:

```text
translateZ(keyPopDepth)
```

or another equivalent movement along one shared parent/world Z axis.

That creates a direction problem:

- outer keys are rotated toward the player
- but their pop translation still moves along the same global forward direction
- therefore they do not bulge perpendicular to their own faces

This makes the motion feel like the entire keyboard shares one extrusion direction.

That is what must change.

---

# 3. Desired behavior

Each key should move along its own outward-facing normal.

Conceptually:

```text
popPosition =
basePosition +
(localOutwardNormal * popDistance)
```

The local outward normal must be derived from the same horizontal and vertical rotations already used to orient each key toward the player.

For a key with no curvature rotation:

```text
normal ≈ (0, 0, +1)
```

For a left-side key rotated inward:

```text
normal ≈ (+X component, 0, +Z component)
```

For a right-side key:

```text
normal ≈ (-X component, 0, +Z component)
```

For vertically warped rows, the normal also receives a Y component.

The exact sign must match the project's existing coordinate system rather than being assumed.

---

# 4. Use the existing key curvature as the source of truth

The keyboard already calculates per-key values for:

- horizontal position
- vertical position
- horizontal warp / Y rotation
- vertical warp / X rotation
- horizontal depth
- vertical depth
- curve power

Do not create a second independent curve model for pop direction.

The pop normal must come from the same orientation data that already determines how the key face is rotated.

This avoids mismatches where:

- the key visually faces one direction
- but its pop moves in another

---

# 5. Recommended transform model

For every key, maintain or derive three concepts separately:

1. **Base curved position**
2. **Base curved rotation**
3. **Pop displacement along local normal**

Conceptually:

```text
final position =
base curved position
+
local normal * currentPopDistance
```

and:

```text
final rotation =
base curved rotation
```

The pop should change only position.

It should not add extra rotation unless a later feature explicitly requests that.

---

# 6. Deriving the local outward normal

## Preferred approach

Use the key's existing rotation angles to calculate the normal numerically.

If the key's face starts with a local forward vector:

```text
forward = (0, 0, 1)
```

apply the same X/Y rotations used by that key.

The resulting vector becomes the key's outward normal.

### Rotation order

The normal calculation must use the same effective rotation order as the visual CSS transform.

This matters because:

```text
rotateX(...) rotateY(...)
```

is not generally equivalent to:

```text
rotateY(...) rotateX(...)
```

The implementation must inspect the existing transform order and mirror it exactly.

Do not guess the order.

---

# 7. Coordinate-system verification

Before coding the final displacement, verify:

- which Z direction points toward the player
- which X sign corresponds to left/right
- which Y sign corresponds to up/down
- whether CSS transform order is right-to-left in the current implementation

Use one temporary diagnostic key if needed.

Do not leave debug code behind.

The sign convention must be confirmed empirically against the current working build.

---

# 8. Pop distance behavior

Keep the existing parameters:

```js
keyPopDepth: 28,
followingPopRatio: 0.5,
keyPopDuration: 0.25,
```

Interpret them as:

- `keyPopDepth`: full displacement magnitude along the key's local outward normal
- `followingPopRatio`: fraction of that same magnitude
- `keyPopDuration`: unchanged timing for both outward and return animation

No new user-facing parameter is required unless implementation proves one is genuinely useful.

---

# 9. Current target behavior

For the active target:

```text
currentPopDistance = keyPopDepth
```

The key should:

- turn white
- use black lettering
- move outward along its own local normal
- preserve existing easing
- preserve existing hit detection

The movement direction must update correctly for every key across the curved keyboard.

---

# 10. Preview key behavior

For the following/preview key:

```text
previewPopDistance =
keyPopDepth * followingPopRatio
```

The preview key should use the **same normal vector calculation** as if it were the active key.

Only the displacement magnitude differs.

This means the preview key should visually sit halfway along the same natural bulge direction.

Do not approximate preview movement with global Z.

---

# 11. Return animation after a correct click

When the active key is clicked correctly:

- it should return from its current local-normal displacement back to its base curved position
- it should use the existing ease-out return behavior
- the next active key should begin moving outward along its own normal

The retract path must be the exact inverse of the protrusion path.

No diagonal shortcut or global-axis return.

---

# 12. Repeated-letter handling

Words with repeated letters must remain correct.

Examples:

```text
purple
apple
letter
coffee
```

If the same physical key remains active for two consecutive characters:

- it must still require two clicks
- after the first click, its animation/state must transition correctly
- it may retract and re-extend depending on current logic
- the second activation must reuse the same local normal
- no transform accumulation is allowed

Repeated activation must not add pop displacement twice.

---

# 13. Avoid transform accumulation

Do not build the final transform by repeatedly appending new `translate(...)` strings to the existing style.

Instead, compute each frame/state from base values.

Preferred model:

```text
base transform data
+
current pop state
=
final transform
```

This prevents:

- cumulative drift
- duplicated transforms
- repeated-letter errors
- rounding accumulation

---

# 14. CSS transition compatibility

The current pop animation uses CSS transitions/easing.

Preserve that behavior if possible.

A safe approach is to update final `translate3d(x, y, z)` values while keeping rotations stable.

Example conceptual transform:

```text
translate3d(finalX, finalY, finalZ)
rotateX(baseRotateX)
rotateY(baseRotateY)
```

or whatever exact transform order the current code already uses.

Do not change transform order merely to simplify the implementation.

---

# 15. Transform-order safeguard

This is critical.

CSS transforms are order-sensitive.

Changing from:

```text
translate(...) rotateX(...) rotateY(...)
```

to:

```text
rotateX(...) rotateY(...) translate(...)
```

can radically change where the key moves.

The implementation must preserve the existing working transform semantics.

The local-normal vector should be calculated in JavaScript rather than relying on reordering CSS transforms to achieve the motion implicitly.

This minimizes risk to perspective and curvature.

---

# 16. Enclosure independence

The surrounding box/sphere environment must not affect the pop calculation.

The enclosure is world geometry only.

Do not derive key normals from:

- box wall orientation
- sphere orientation
- camera yaw/pitch
- enclosure center

The pop direction belongs to the key's own curved keyboard geometry.

---

# 17. Camera independence

The pop direction should be stable in world/keyboard space.

It should not continuously recalculate based on current camera yaw/pitch.

If the player looks around while a key is popped:

- the key remains protruded from its own face
- the entire keyboard/world rotates under the camera as before

Do not make the pop chase the crosshair or camera orientation.

---

# 18. "Toward the player" interpretation

The intended meaning is geometric, not literal homing.

A key should not recalculate a vector from its current position directly to the camera every frame.

Instead:

- the keyboard curvature already makes each key face generally toward the player
- the key should pop along that face normal

This preserves a stable curved-surface extrusion.

A literal camera-targeted vector would create inconsistent motion and could make keys skew unnaturally as the camera rotates.

---

# 19. Outer-key validation

The most important visual tests are the highly curved outer keys.

Test:

- `Q`
- `P`
- `A`
- `L`
- `Z`
- `M`

Expected:

- left keys move inward/rightward + toward player according to their face
- right keys move inward/leftward + toward player
- no outer key simply moves straight forward in shared Z

The displacement should visibly follow each key's orientation.

---

# 20. Vertical-warp validation

Test keys on:

- top row
- middle row
- bottom row

Expected:

- top and bottom rows receive subtle vertical pop direction according to their existing `verticalWarp`
- center row remains closer to horizontal-only behavior

The effect should be subtle because `verticalWarp` is only `5`.

---

# 21. Center-key validation

Test near-center keys such as:

- `F`
- `G`
- `H`
- `J`

These should still pop mostly straight toward the player.

The new system should not make center keys move sideways unnecessarily.

---

# 22. Preview/active relationship

For a given key orientation:

```text
base
→ preview
→ active
```

must lie on one straight local-normal line.

The preview position should be exactly between base and full pop according to:

```text
followingPopRatio
```

With the current default:

```js
followingPopRatio: 0.5
```

the preview should sit halfway between base and active positions.

---

# 23. Visual continuity during target changes

When target changes from one key to another:

- old key retracts along its own normal
- new key extends along its own normal
- preview key advances accordingly

The combined motion should reinforce the shape of the curved keyboard.

There should be no sudden sideways jump caused by swapping transform models.

---

# 24. Hitbox behavior

The visual displacement must continue to match the clickable target location.

If hit testing currently uses the transformed DOM element directly, verify it remains correct automatically.

If hit testing uses stored coordinates, those coordinates must be updated to reflect the local-normal displacement.

Do not leave the visual key in one place and the interaction target somewhere else.

---

# 25. Crosshair ray / target detection

Because the project uses a centered crosshair, verify target selection at full pop depth.

Test:

- center key
- outer key
- preview becoming active
- active key while camera is near max yaw/pitch

The crosshair must still select what visually sits beneath it.

---

# 26. Confetti origin interaction

Confetti is currently disabled by default, but its implementation must remain compatible.

If confetti is enabled:

- its spawn origin should use the popped key's actual current position
- its world-space behavior must remain unchanged
- local-normal pop must not cause confetti to spawn from the old base position

If confetti captures key position at click time, confirm that capture now uses the new final transformed position.

---

# 27. Performance

The normal calculation is trivial and should not add meaningful cost.

Recommended:

- calculate/store each key's base normal when keyboard geometry is generated
- do not recalculate normals on every mousemove
- only recalculate if curvature configuration changes

Then state updates only change:

```text
pop magnitude
```

not orientation math.

This keeps runtime cost negligible.

---

# 28. Precompute per-key geometry

Each key should ideally retain data such as:

```text
baseX
baseY
baseZ

rotateX
rotateY

normalX
normalY
normalZ
```

Then active/preview state can compute:

```text
finalX = baseX + normalX * popDistance
finalY = baseY + normalY * popDistance
finalZ = baseZ + normalZ * popDistance
```

This is easier to reason about and debug than transform-string manipulation.

---

# 29. Normal normalization

Ensure the derived normal is normalized:

```text
length(normal) = 1
```

Otherwise keys at different angles could move different total distances.

`keyPopDepth: 28` should always mean a 28 px displacement magnitude regardless of curvature.

---

# 30. Numerical precision

Use floating-point values internally.

Do not aggressively round:

- normals
- final positions
- angle conversions

CSS can handle fractional pixels.

This helps keep motion smooth and prevents subtle asymmetry.

---

# 31. Current defaults to preserve

Use these exact defaults:

```js
const CONFIG = {
  perspective: 600,          // px. Camera distance / field of view. Lower = stronger perspective.
  mouseSensitivity: 0.10,   // degrees per mouse movement unit.
  maxYaw: 64,                // max camera look left/right in degrees.
  maxPitch: 32,              // max camera look up/down in degrees.

  horizontalWarp: 25,        // degrees. Outer keys rotate inward toward the viewer.
  verticalWarp: 5,           // degrees. Top/bottom rows rotate inward toward the viewer.
  horizontalDepth: 64,       // px. Outer keys move TOWARD the viewer.
  verticalDepth: 10,         // px. Top/bottom rows move TOWARD the viewer.
  curvePower: 1.7,           // curvature shape. Higher = flatter center, stronger edges.

  followingLetterOpacity: 0.45, // 0-1. Brightness of the letter after the current target.
  keyPopDepth: 28,           // px. How far the current target pops toward the viewer.
  followingPopRatio: 0.5,    // 0-1. How far the following letter sits between base and current target.
  keyPopDuration: 0.25,      // seconds. Ease-out duration for popping out and returning.

  confettiEnabled: false,     // true/false. Enable or disable the symbol burst.
  confettiCount: 3,          // symbols released per click.
  confettiShootDistance: 64, // px. Initial sideways burst distance.
  confettiShootDuration: 0.18, // seconds. Ease-out burst duration.
  confettiFloatDistance: 34, // px. How far symbols drift downward afterward.
  confettiFloatDuration: 0.85, // seconds. Slow fall + fade duration.
  confettiFontSize: 64,      // px. Symbol size.
  confettiSymbols: ["*"],
  confettiColors: ["#c9f7c5", "#fff3b0", "#bfe8ff"], // pale green, yellow, blue only.

  environmentEnabled: true,
  environmentShape: "box",       // "box" or "sphere".
  environmentCenterX: 0,          // px. Enclosure center in world space.
  environmentCenterY: 0,          // px. Enclosure center in world space.
  environmentCenterZ: 0,          // px. Enclosure center in world space.
  environmentOpacity: 0.1,       // 0-1. Surface-grid / normal ring visibility.
  environmentMajorOpacity: 0.4,  // 0-1. Box borders / major sphere rings.
  environmentLineThickness: 2,    // px.

  environmentBoxWidth: 2400,      // px. Full enclosing box width.
  environmentBoxHeight: 1600,     // px. Full enclosing box height.
  environmentBoxDepth: 2400,      // px. Full enclosing box depth.
  environmentBoxGridSize: 160,    // px. Preferred square-cell size; snaps to a shared divisor so every wall ends on full cells.

  environmentSphereRadius: 1400,  // px. Full shell radius around the play space.
  environmentSphereLongitudes: 12,
  environmentSphereLatitudes: 7,

  keyFlashMs: 90,            // red flash duration.
  nextWordDelayMs: 180       // delay before the next word.
};
```

Do not silently change these values during implementation.

---

# 32. Debugging aid during implementation

Temporary debugging may visualize the normal of one selected key.

For example:

- a short line extending from the center of the key face
- active only in development
- clearly removed before final build

Use this only if needed to verify sign/order.

Do not add a permanent debug visual unless requested.

---

# 33. Regression checklist

After implementation, confirm:

- keyboard curvature unchanged
- enclosure unchanged
- box grid unchanged
- sphere unchanged
- perspective unchanged
- camera feel unchanged
- crosshair unchanged
- active key remains white/black
- preview brightness unchanged
- active pop duration remains 0.25 s
- preview ratio remains 0.5
- repeated letters still work
- only correct next letter advances
- confetti remains disabled by default
- confetti toggle still works
- physical keyboard input remains disabled
- mouse-only interaction remains intact
- no borders/hover effects reappear

---

# 34. Specific test matrix

## Horizontal extremes

Test:
- Q
- P
- A
- L
- Z
- M

Verify outward-normal movement.

## Center

Test:
- F
- G
- H
- J

Verify near-straight movement.

## Vertical

Compare:
- Q vs A vs Z
- T vs G vs B
- P vs L vs M

Verify subtle vertical direction changes.

## Repeated letters

Test words with:
- double consonants
- repeated letters separated by other letters
- same key becoming active twice in succession if word bank contains such case

## Camera angles

Test at:
- center
- max left yaw
- max right yaw
- max up pitch
- max down pitch
- diagonal extremes

The key must remain extruded from its own face in all views.

---

# 35. Acceptance criteria

Implementation is complete only when:

- every key pops along its own local outward normal
- outer keys visibly move diagonally according to curvature
- center keys remain mostly forward
- vertical warp contributes correctly
- preview and active positions lie on the same local-normal line
- pop displacement magnitude is consistent for all keys
- return animation retraces the same path
- repeated letters do not accumulate transforms
- hit detection remains aligned
- camera rotation does not change the underlying pop direction
- keyboard curvature and perspective are visually unchanged
- current CONFIG defaults remain exactly as specified

---

# 36. Recommended implementation order

1. Save a known-good copy of the current build.
2. Inspect the current per-key transform order.
3. Confirm coordinate-system signs.
4. Isolate the existing base position/rotation calculations.
5. Add per-key normal derivation from existing rotation data.
6. Normalize and cache those normals.
7. Replace global-Z pop displacement with normal-based XYZ displacement.
8. Apply the same logic to preview depth.
9. Verify center keys first.
10. Verify left/right outer keys.
11. Verify top/bottom rows.
12. Verify return animation.
13. Verify repeated-letter words.
14. Verify crosshair hit detection.
15. Enable confetti temporarily and verify spawn origin.
16. Test all camera extremes.
17. Run full regression checklist.
18. Update `docs/project_rules.txt` only after successful testing.
19. Mark this plan implemented only after all acceptance criteria pass.


---

## Implementation result

- Active and preview keys now move along each key face's cached local outward normal.
- The normal is derived from the exact existing `rotateX(...) rotateY(...)` curvature orientation.
- Pop magnitude stays constant across the keyboard: 28 px active, 14 px preview with current defaults.
- Curvature measurement explicitly clears pop offsets first so active state cannot feed back into keyboard geometry.
- Confetti spawn geometry remains compatible because its world-space anchor already extrudes along the proxy key's local +Z axis.
- Repeated-letter sequencing, active overlay alignment, environment switching, and default-disabled confetti were validated after the change.
