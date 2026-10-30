# aim_typer — Enclosure Wrap + Confetti Layering Plan

## Status

Implemented and regression-tested in aim_typer 0.0.2. Confetti was removed in 0.7.0 by plan 025.

## Goal

Refine the current 3D environment so the player, keyboard, and all interactable elements clearly exist inside a surrounding 3D enclosure rather than in front of a shallow background surface.

At the same time, fix the confetti issue where some particles still render behind inactive dark-grey keys.

Preserve:
- current first-person camera feel
- current keyboard curvature
- current target-key pop animation
- current word/letter progression
- current crosshair behavior
- current minimalist visual style
- current performance characteristics

---

## 1. Environment must fully surround the player

### Current problem
The current box/sphere treatment reads mostly as front-facing scenery. It does not strongly communicate that the player is inside a bounded 3D volume.

### Desired result
The enclosure must surround:
- the camera/player
- the keyboard
- the space behind the player
- the space above and below the player
- the full horizontal look range

Looking left, right, up, down, diagonally, toward the keyboard, or away from it should always reveal coherent enclosure geometry.

The keyboard and all interactable elements must remain comfortably inside the enclosure.

---

## 2. One authoritative world/camera transform

The enclosure, keyboard, confetti, and active key must all use the same authoritative camera/world transform.

Do not:
- create a second camera simulation
- create independent perspective calculations for different layers
- flatten any 3D children to force render order

Conceptually:
- camera/player = world origin reference
- keyboard = positioned in front of the player
- enclosure = centered around the player or configured world center
- yaw/pitch affect all world-space objects together

The enclosure remains stationary in world space while the player looks around inside it.

---

## 3. Box enclosure

Build a true six-sided room:
1. front
2. back
3. left
4. right
5. ceiling
6. floor

The camera and keyboard must both sit inside the room.

### Suggested config
- `environmentBoxWidth`
- `environmentBoxHeight`
- `environmentBoxDepth`
- `environmentBoxCenterX`
- `environmentBoxCenterY`
- `environmentBoxCenterZ`

Defaults should leave generous space around the player and keyboard.

### Wall construction
Use one lightweight element per wall.

Preferred grid rendering:
- CSS layered linear-gradients
- no thousands of individual line nodes

This keeps DOM count low and avoids the lag of the previous world-grid implementation.

### Grid orientation
Each wall must show a grid aligned to its own local plane:
- floor / ceiling: X-Z
- left / right: Y-Z
- front / back: X-Y

### Appearance
Keep it plain:
- dark background
- thin grey lines
- lower-opacity minor lines
- slightly stronger major lines
- optionally stronger box edges
- no glow
- no decorative sci-fi styling

Suggested config:
- `environmentGridSpacing`
- `environmentGridMajorEvery`
- `environmentGridMinorOpacity`
- `environmentGridMajorOpacity`
- `environmentEdgeOpacity`

The room must be visible from the inside.

---

## 4. Sphere enclosure

The sphere must fully surround the player.

Use a lightweight shell made from:
- latitude rings
- longitude rings

Do not create a dense volumetric sphere.

### Suggested config
- `environmentSphereRadius`
- `environmentSphereLatitudeSegments`
- `environmentSphereLongitudeSegments`

Keep segment counts deliberately low enough for smooth performance.

Target default range:
- roughly 8–12 latitude rings
- roughly 12–20 longitude rings

The sphere must still read as genuine 3D from the full yaw/pitch range.

The player and keyboard remain inside the sphere.

---

## 5. Environment switching

Required modes:
- `"box"`
- `"sphere"`

Optional:
- `"none"`

Suggested config:
- `environmentEnabled`
- `environmentShape`

Changing shape at runtime should:
- preserve camera state
- preserve current word state
- preserve keyboard state
- remove/hide the previous environment cleanly
- not reset gameplay
- not leave duplicate geometry active

---

## 6. Containment

For box mode:
- camera position must lie inside all six walls

For sphere mode:
- camera position must remain inside the sphere radius

The enclosure dimensions must account for:
- keyboard width
- keyboard curvature
- target key pop depth
- preview key depth
- word display
- confetti travel
- full camera yaw/pitch limits

No interactable element should clip through the enclosure during normal play.

---

## 7. Confetti occlusion — likely root cause

The current issue is most likely true 3D depth ordering.

Because the keyboard curves:
- some inactive keys sit physically closer to the camera
- some confetti particles travel farther away in Z
- those nearer grey/dark-grey keys can naturally occlude the particles

This explains why only some particles disappear behind some inactive keys.

### Confirmation test before implementation
Temporarily:
1. exaggerate confetti Z offset
2. see whether hidden particles become visible
3. flatten keyboard curvature
4. see whether the occlusion disappears

If both tests confirm the behavior, remove the debug changes and treat depth ordering as the root cause.

---

## 8. Required confetti render rule

The visual order must always be:

```text
ACTIVE WHITE KEY
        above
CONFETTI
        above
ALL GREY / DARK-GREY KEYS
```

This must remain true regardless of:
- keyboard curvature
- which key is active
- camera yaw
- camera pitch
- particle position

Confetti must still:
- originate from the clicked key
- remain anchored in world space
- move with the camera/world
- never behave like HUD/screen-space particles

---

## 9. Preferred render architecture

Keep one shared world transform, but separate render groups:

```text
world
├── enclosure
├── inactive-key layer
├── confetti layer
└── active-key layer
```

These layers share exactly the same camera/world transform.

The difference is render priority only.

Do not use separate 3D worlds with separate perspective calculations.

---

## 10. Inactive-key layer

All non-active keys live here.

Includes:
- dark-grey inactive keys
- grey keys
- the half-bright preview key

This layer must preserve the existing true 3D keyboard geometry:
- `translateZ`
- `rotateX`
- `rotateY`
- `transform-style: preserve-3d`

Do not flatten this layer.

---

## 11. Confetti layer

Confetti lives in a dedicated world-space layer.

### Spawn behavior
On a correct click:
1. identify the active key
2. get its current local/world-space position
3. spawn particles from that location
4. preserve any necessary local orientation
5. animate outward, then downward/fade as now

The confetti layer should be compositionally above inactive keys, so their curvature cannot occlude it.

It must still follow the shared camera/world transform.

---

## 12. Active-key layer

The current white target key renders above the confetti.

Preserve:
- its exact 3D position
- curvature transform
- pop-out depth
- easing
- hit detection

When the active target changes:
1. previous active key returns to normal layer/state
2. new active key is promoted visually
3. no visible positional jump is allowed

Layer changes must be visually invisible to the player.

---

## 13. Preview key

The half-bright next key should stay in the inactive-key layer.

It keeps:
- intermediate opacity
- intermediate pop depth

Confetti is allowed to render above it.

Only the fully white active key may cover confetti.

---

## 14. Hit detection

Environment and confetti must never intercept aiming/clicks.

Use non-interactive behavior for:
- enclosure
- confetti
- purely visual duplicates

Only the intended key interaction surface should participate in hit testing.

If the active key is visually duplicated, only one instance may remain interactive.

Prefer reusing/moving the real key node over maintaining two interactive copies.

---

## 15. Protect the current perspective

Before implementation, document the current transform hierarchy responsible for:
- perspective
- world yaw/pitch
- keyboard curvature
- per-key orientation
- active-key pop depth

Do not alter this chain unless absolutely necessary.

Critical invariants:
- perspective distance unchanged
- perspective origin unchanged
- parent transform order unchanged
- `preserve-3d` unchanged
- per-key transforms unchanged

Render-order fixes must not change the apparent perspective.

---

## 16. Performance constraints

The previous dense world grid was too expensive.

### Box target
- about 6 wall elements
- grid pattern generated with CSS backgrounds
- no thousands of DOM nodes

### Sphere target
- tens of ring elements
- never hundreds/thousands by default

### Confetti
Keep current values:
- `confettiCount: 3`
- `confettiShootDistance: 128`
- `confettiShootDuration: 0.18`
- `confettiFloatDistance: 34`
- `confettiFloatDuration: 0.85`
- `confettiFontSize: 64`
- `confettiSymbols: ["*"]`
- colors:
  - `#c9f7c5`
  - `#fff3b0`
  - `#bfe8ff`

Particles must be removed from the DOM after animation completes.

---

## 17. Suggested environment config

Add only parameters that are useful for iteration:

- `environmentEnabled`
- `environmentShape`
- `environmentColor`
- `environmentBackgroundColor`
- `environmentGridSpacing`
- `environmentGridMajorEvery`
- `environmentGridMinorOpacity`
- `environmentGridMajorOpacity`
- `environmentEdgeOpacity`
- `environmentBoxWidth`
- `environmentBoxHeight`
- `environmentBoxDepth`
- `environmentBoxCenterX`
- `environmentBoxCenterY`
- `environmentBoxCenterZ`
- `environmentSphereRadius`
- `environmentSphereLatitudeSegments`
- `environmentSphereLongitudeSegments`

Keep names plain and obvious.

---

## 18. Visual rules

The enclosure exists to communicate 3D space, not to become decoration.

Rules:
- black remains dominant
- grid lines remain subdued
- no glow
- no bloom
- no animated environment
- no decorative textures
- no colored accents in the enclosure
- white active key remains the strongest visual element
- word remains readable
- enclosure stays visually secondary

---

## 19. Box validation

Test:
- center view
- maximum left yaw
- maximum right yaw
- maximum upward pitch
- maximum downward pitch
- all four diagonal extremes

Verify:
- keyboard perspective unchanged
- enclosure surrounds the player
- rear wall becomes visible when expected
- ceiling/floor appear naturally
- no wall seams/gaps
- no clipping
- no transform mismatch

---

## 20. Sphere validation

Verify:
- sphere clearly surrounds the player
- rings remain continuous
- no large blank regions appear at look extremes
- shell remains spatially coherent
- camera remains visibly inside the sphere
- keyboard perspective remains unchanged

---

## 21. Confetti validation

Test targets across:
- center keys
- far-left keys
- far-right keys
- top row
- middle row
- bottom row

For every test:
1. correct key turns white
2. clicking it spawns confetti
3. particles appear from behind the white key
4. particles emerge around the sides
5. particles remain above every non-white key
6. particles remain below the white key while appropriate
7. particles remain world-anchored while camera moves
8. particles fall and fade correctly
9. particles never intercept aiming/clicks

Focus especially on highly curved outer keys.

---

## 22. Full regression checklist

Before accepting implementation, verify:
- physical keyboard input remains disabled
- mouse aiming still works
- cursor remains hidden during play
- crosshair remains centered
- crosshair inversion still works
- keyboard remains curved in true 3D
- outer keys still face the player
- current target remains white with black lettering
- active target still pops outward
- preview target still has intermediate brightness/depth
- clicked target eases back
- repeated letters still work correctly
- only the correct next key advances the word
- word progression is unchanged
- confetti parameters are unchanged
- no hover effects return
- no borders/outlines return
- minimalist style remains intact

---

## 23. Documentation updates after implementation

After implementation only, update `docs/project_rules.txt` with permanent rules:

- environments must surround the player, not behave as front-facing scenery
- all 3D gameplay visuals use one authoritative camera/world transform
- environmental geometry must remain lightweight
- no dense DOM-based volumetric grids
- inactive keys may never occlude confetti
- only the active white key may visually render above confetti
- layering changes must preserve keyboard curvature and perspective

Then mark this plan as implemented.

---

## 24. Recommended implementation order

1. Snapshot/document the current working transform hierarchy.
2. Build the full six-wall box around the camera.
3. Verify perspective before touching confetti.
4. Add lightweight wall grid backgrounds.
5. Validate all yaw/pitch extremes.
6. Build the surrounding sphere shell.
7. Validate sphere mode.
8. Verify runtime box/sphere switching.
9. Confirm confetti occlusion is caused by 3D depth.
10. Introduce inactive/confetti/active render grouping under one shared world transform.
11. Preserve all per-key 3D transforms.
12. Verify active-key promotion causes no positional jump.
13. Verify confetti never hides behind inactive keys.
14. Remove temporary debug changes.
15. Run the full regression checklist.
16. Update project documentation.

---

## Acceptance criteria

Complete only when:
- box mode visibly surrounds the player in all directions
- sphere mode visibly surrounds the player in all directions
- keyboard remains fully curved in true 3D
- perspective is visually unchanged from the current working build
- enclosure movement perfectly matches camera movement
- enclosure remains lightweight and smooth
- switching box/sphere does not reset gameplay
- confetti never renders behind grey or dark-grey keys
- confetti still appears to emerge from behind the active white key
- confetti remains anchored in world space
- no screen-space tracking occurs
- no hit-detection regressions occur
- all existing gameplay behavior remains unchanged


---

# Pass 2 Review — Implementation Safeguards

This section is a second-pass refinement of the plan above. It does not change the intended feature set; it makes the implementation constraints more explicit so the enclosure and confetti fixes do not regress the working 3D scene.

## A. Define the enclosure relative to the player, not the keyboard

The enclosure must be centered around the player/camera reference, not around the keyboard.

This matters because centering around the keyboard can still make the environment behave like scenery rather than a room/world.

### Box rule

The camera must begin comfortably inside the box with meaningful clearance to:

- rear wall
- front wall
- left/right walls
- ceiling
- floor

The keyboard should sit ahead of the player inside the same box.

The box should be large enough that maximum yaw/pitch never exposes empty black space outside the enclosure.

### Sphere rule

The camera should sit near the sphere's center unless a deliberate offset is later desired.

The keyboard should occupy only a small portion of the sphere's radius.

The radius should be large enough that the sphere does not feel visually glued to the keyboard.

---

## B. Determine dimensions from the actual camera envelope

Before choosing defaults, calculate or empirically verify the visible camera envelope using:

- `perspective`
- `maxYaw`
- `maxPitch`
- viewport aspect ratio
- keyboard width/depth
- active-key pop depth
- confetti travel

Defaults should be chosen to survive the most extreme supported view angles.

Do not guess enclosure size only from the centered camera view.

---

## C. Avoid clipping at enclosure boundaries

The environment should never visibly clip into the near camera plane.

For box mode:

- rear wall must remain safely behind the camera
- side/ceiling/floor planes must not pass through the camera
- front wall must sit beyond the keyboard

For sphere mode:

- camera must remain well inside the radius
- ring geometry must not intersect the near-camera region

If a wall or ring becomes too close to the camera, enlarge the enclosure instead of applying local hacks.

---

## D. Environment should be structural, not volumetric

The enclosure is the world boundary.

Do not reintroduce any internal 3D grid volume.

### Box

Only the six boundary surfaces should contain grid markings.

### Sphere

Only the spherical shell should contain latitude/longitude markings.

The space inside remains empty.

This keeps the environment readable and lightweight.

---

## E. Box grid alignment must be continuous enough to read as one room

Grid segments do not need mathematically perfect continuity across corners, but spacing should use the same world-scale value on all six walls.

Avoid:

- one wall having visibly smaller cells
- ceiling/floor using a different apparent scale
- mismatched major-line cadence

Where practical, align grid origins so adjacent wall divisions meet cleanly at edges.

---

## F. Sphere ring implementation should avoid flattened ellipses that behave like 2D overlays

Each latitude/longitude ring must exist as a genuinely transformed 3D element inside the same world.

Do not:

- draw the entire sphere as one flat background
- use a static radial gradient
- fake the sphere with screen-space circles

At maximum yaw/pitch, ring perspective must change naturally.

---

## G. Environment render order

The environment should always render visually behind gameplay objects.

Required conceptual order:

```text
ACTIVE KEY
CONFETTI
INACTIVE / PREVIEW KEYS
WORD + GAMEPLAY WORLD ELEMENTS AS CURRENTLY INTENDED
ENVIRONMENT SHELL
BACKGROUND
```

The exact DOM structure may differ, but the enclosure must never cover the keyboard, confetti, word, or crosshair.

---

## H. Crosshair remains HUD-like

Do not place the crosshair inside the enclosure/world.

It remains centered on screen and continues using its current inversion behavior.

The enclosure should pass behind it naturally.

---

## I. Word placement must not be accidentally moved into world geometry

Unless the current implementation already treats the word as a world-space object intentionally, do not alter its transform hierarchy during this work.

The environment task should not be used as an excuse to restructure unrelated UI.

---

## J. Confetti layering needs a render-order solution, not arbitrary Z offsets

Do not solve the inactive-key occlusion by simply pushing all confetti toward the camera.

That would:

- alter perceived spawn depth
- detach particles from the clicked key
- potentially put particles in front of the white active key
- break differently at outer curved keys

The fix must enforce render priority while preserving the particle's apparent world-space origin.

---

## K. Preferred confetti implementation approach

Use one shared world transform, but separate rendering planes/groups.

A safe hierarchy is:

```text
camera/world transform
├── enclosure group
├── keyboard-base group
│   └── inactive + preview keys
├── confetti group
└── active-key group
```

All three gameplay groups inherit the exact same camera/world rotation.

The keyboard curvature remains per-key.

The render groups themselves must not flatten their children.

---

## L. Preserve exact key transforms when promoting the active key

Moving a key between render groups can cause a jump if its transform depends on parent coordinates.

Before reparenting, ensure the active key's transform is expressed in coordinates that remain valid in the destination group.

Safer options, in order of preference:

1. Keep all key geometry generated from shared transform data and render the active key in its designated group from that data.
2. If moving DOM nodes, ensure source and destination groups share identical coordinate systems.
3. Avoid screen-space cloning.

The active key must not shift even one visible pixel when it becomes active.

---

## M. Confetti spawn transform must be captured before key state changes

On a correct click:

1. capture the clicked key's current spatial transform
2. use that transform as the confetti origin
3. then allow the key to animate back toward base depth
4. spawn particles independently from the captured origin

Otherwise the confetti may appear to originate from the key after it has already started retracting.

---

## N. Repeated-letter words must remain correct during layer promotion

Words such as:

```text
purple
letter
coffee
apple
```

must not break because the same physical key becomes active again.

When the next required character is the same letter:

- the key should remain/promote correctly
- its target state should update normally
- confetti from the previous click must continue independently
- the second click must still be accepted only in sequence

---

## O. Particle lifecycle must be independent of key lifecycle

Once spawned, particles should not be children of the key element itself.

If particles remain attached to the key:

- key retraction can drag them
- key promotion/demotion can change their render context
- repeated-letter activation can affect existing particles

Spawn them into the dedicated confetti group using the key's captured position.

---

## P. Pointer-lock / camera motion test during live particles

A critical test:

1. hit a target
2. immediately move the mouse while particles are still airborne
3. verify the particles remain fixed in world space
4. verify they do not follow the crosshair
5. verify they do not stay glued to the source key

This directly checks the previous screen-space tracking regression.

---

## Q. Environment switching must not rebuild gameplay layers

`setAimTyperEnvironment("box")` / `"sphere"` should only affect environment geometry.

It must not reconstruct:

- keyboard
- active key
- confetti layer
- word state
- camera state

This reduces regression risk.

---

## R. Resize behavior

On viewport resize:

### Box
Recalculate only if necessary for enclosure sizing.

### Sphere
Recalculate radius/ring scale only if the chosen design depends on viewport dimensions.

Do not rebuild geometry on every mouse movement.

Do not create resize loops.

---

## S. Performance acceptance target

The enclosure should have negligible impact relative to the keyboard itself.

A practical goal:

- no perceptible mouse-look stutter
- no frame-rate degradation during confetti bursts
- no runaway DOM growth
- environment element count remains fixed during gameplay

The environment should not allocate new elements during normal aiming.

---

## T. Failure conditions that require reverting the implementation

Do not accept the implementation if any of these occur:

- keyboard appears flatter than before
- keyboard curvature changes
- perspective changes
- active key jumps when highlighted
- mouse-look feels different
- enclosure appears attached to the screen
- enclosure leaves gaps at supported look extremes
- confetti follows the cursor
- confetti is hidden by inactive keys
- confetti appears in front of the active white key
- performance noticeably worsens
- crosshair behavior changes

If any occur, revert the structural change that caused it before continuing.

---

## U. Final implementation sequence — revised

1. Preserve a known-good copy of the current build.
2. Document the exact existing transform hierarchy.
3. Identify camera origin and world coordinate convention.
4. Determine required enclosure dimensions from extreme yaw/pitch.
5. Implement full six-sided box only.
6. Test box from every camera extreme.
7. Add grid styling to box surfaces.
8. Re-test performance.
9. Implement sphere shell using the same environment root.
10. Test sphere from every camera extreme.
11. Confirm shape switching affects only environment geometry.
12. Diagnose confetti occlusion with temporary depth tests.
13. Build dedicated inactive/confetti/active rendering groups under the existing world transform.
14. Verify keyboard curvature has not changed.
15. Capture active-key transform before spawning confetti.
16. Spawn particles into independent confetti group.
17. Test center and extreme curved keys.
18. Test repeated-letter words.
19. Test camera motion while particles are airborne.
20. Test box mode with confetti.
21. Test sphere mode with confetti.
22. Test runtime shape switching mid-word and mid-particle animation.
23. Run the complete regression checklist.
24. Only then update `project_rules.txt`.
25. Mark this plan implemented only after all acceptance criteria pass.

---

## Pass 2 conclusion

The plan is implementation-ready if the work follows three non-negotiable constraints:

1. **One camera/world transform remains authoritative.**
2. **The enclosure is a lightweight shell surrounding the player, never an internal volumetric grid.**
3. **Confetti render priority is solved structurally while preserving true world-space motion and keyboard curvature.**


---

# Implementation notes

- The full box now uses six boundary planes instead of an open-front five-plane room.
- Box and sphere geometry render in a dedicated synchronized environment world behind gameplay. This keeps the accepted keyboard CSS perspective mathematically unchanged while still using the exact same camera yaw/pitch state.
- The box uses six lightweight DOM planes with CSS surface grids. The sphere retains the low-count latitude/longitude shell.
- The previous dense volumetric grid remains removed.
- Confetti occlusion was confirmed to come from true CSS 3D depth sorting against curved keys.
- To preserve the keyboard's exact 3D perspective, visible confetti is composited in a fixed render layer, but each glyph is driven every animation frame by an invisible world-space anchor inside the curved keyboard. Camera movement therefore reprojects the particles correctly; they do not track the cursor.
- The visible confetti compositor always renders above inactive keys. Intersection with the active white target is masked so the active key remains the only key allowed to visually occlude confetti.
- The projected-particle loop only runs while particles exist and removes both anchors and glyphs at animation completion.
- Regression testing confirmed the base keyboard key geometry/perspective remains identical to the prior working build when measured at the same camera yaw/pitch after transitions settle.
