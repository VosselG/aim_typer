# aim_typer — World-Space 3D Grid Rebuild Plan

**Pass:** 2  
**Status:** IMPLEMENTED — approved by user  
**Project version:** 0.0.2 — no version bump in this plan

## Goal

Replace the current local wire-cage debug lattice with a true world-scale 3D reference grid that fills the game's visible 3D environment and makes spatial regressions immediately obvious.

The grid is a development instrument first. It must make it easy to see:

- whether the camera pivot changed,
- whether the keyboard curvature flattened,
- whether a key moved along the wrong depth axis,
- whether an effect became screen-space instead of world-space,
- whether separate layers stopped sharing the same perspective,
- whether the world origin or transform origin shifted,
- whether depth was inverted,
- whether any future 3D change subtly changed scale or field of view.

The current grid does not do this well. It reads as a finite rectangular object surrounding the keyboard instead of the coordinate structure of the world.

---

## Pass 2 source findings

This pass is based on the current source structure rather than only the screenshot.

### Current camera/world architecture

The accepted architecture is:

```text
.scene
  CSS perspective: CONFIG.perspective
  perspective-origin: 50% 50%

└── .world
      ONE authoritative mouse-look transform
      transform-origin: 50% 50% CONFIG.perspective

      ├── #debugGrid
      └── .typer-container
          ├── word
          └── keyboard stack
              ├── base keyboard
              ├── confetti keyboard
              └── active-key keyboard
```

The mouse-look transform is currently:

```js
world.style.transform = `rotateX(${-cameraPitch}deg) rotateY(${cameraYaw}deg)`;
```

This is correct and must remain untouched by the grid rebuild.

### Current world dimensions are NOT the world

`.world` is only about the width of the keyboard:

```css
.world {
  position: relative;
  width: min(820px, 100%);
}
```

This is important.

The debug grid must not treat `.world`'s CSS box as the size of the 3D world. `.world` is only the transform carrier. Grid coordinates may extend thousands of pixels beyond its 2D layout box because absolutely positioned 3D children can exist outside that box while still inheriting the same transform.

### Current grid failure

The current grid uses:

```js
debugGridWidth: 1152
debugGridHeight: 640
debugGridDepth: 640
debugGridSpacing: 80
debugGridCenterZ: -120
```

That causes three problems:

1. **The grid volume is keyboard-sized.** Its boundaries are visible.
2. **The spacing is too dense for a volumetric lattice.** It becomes a visual cage.
3. **The grid is centered near the content instead of being designed around the viewer's allowed view envelope.**

The current line-generation method itself is valid 3D geometry. The main problem is scale, placement, density, and boundary visibility—not that the lines are mathematically 2D.

---

## Locked behavior — do not modify

The following are considered accepted baseline behavior and are outside the scope of this rebuild.

### Camera / aim

```js
perspective: 600,
mouseSensitivity: 0.10,
maxYaw: 64,
maxPitch: 32,
```

Do not modify:

- pointer lock,
- crosshair position,
- mouse sensitivity,
- yaw/pitch limits,
- `.scene` perspective,
- `.scene` perspective origin,
- `.world` transform origin,
- `applyView()`.

### Keyboard curvature

```js
horizontalWarp: 35,
verticalWarp: 5,
horizontalDepth: 42,
verticalDepth: 10,
curvePower: 1.7,
```

Do not modify:

- `warpKeys()`,
- key transform order,
- key transform origins,
- `transform-style: preserve-3d` anywhere in the keyboard chain,
- row spacing,
- key dimensions,
- keyboard stack structure.

### Target depth / animation

```js
followingLetterOpacity: 0.45,
keyPopDepth: 28,
followingPopRatio: 0.5,
keyPopDuration: 0.25,
```

Do not modify target/following-key behavior while working on the grid.

### Confetti

Do not modify confetti position, motion, layering, timing, symbols, colors, or world-locking while working on the grid.

### Rendering architecture

There must remain exactly **one authoritative 3D world transform**.

Do not:

- add a second `.world`,
- duplicate camera transforms,
- put the grid in a separate perspective scene,
- flatten keyboard layers,
- use screen-space positioning to fake the grid,
- move gameplay elements to make the grid easier to render.

The grid adapts to the current world architecture. The world architecture does not adapt to the grid.

---

# Selected design for Pass 2

## Build a sparse world-volume lattice around the viewer's playable view envelope

The replacement grid will remain pure HTML/CSS/JS and remain inside the existing `.world`.

It will be a real volumetric lattice:

- X-running lines,
- Y-running lines,
- Z-running lines,
- distributed throughout a much larger 3D volume.

The grid will no longer be sized relative to the keyboard. It will be sized relative to the **camera pivot, viewport, perspective, and maximum aim angles**.

The result should feel like the keyboard exists inside a much larger coordinate field rather than inside a wireframe box.

---

## Core visual requirement

At neutral view, moderate yaw/pitch, and the configured maximum yaw/pitch, the player should not be able to identify a nearby rectangular edge of the grid volume.

The visual target is:

```text
GRID EXISTS THROUGHOUT THE VIEWABLE WORLD

not:

[ small debug box ]
       keyboard
```

The grid may technically remain finite internally, but its finite boundaries must sit outside the useful visible view and must not read as a box.

---

# Coordinate model

## Camera pivot

Treat the effective viewer/camera pivot as:

```text
camera X = center of .world / scene alignment
camera Y = center of .world / scene alignment
camera Z = CONFIG.perspective
```

This matches the current transform origin:

```css
transform-origin: 50% 50% var(--camera-z);
```

where:

```text
--camera-z = CONFIG.perspective
```

No new camera abstraction should be introduced.

## Axis convention

Use the existing CSS 3D coordinate convention:

```text
X = left / right
Y = down / up in DOM coordinate space
Z = toward / away from the viewer
```

The keyboard's neutral region remains close to `z = 0` with curved keys moving toward the viewer using positive Z.

The grid must be generated in this exact same coordinate system.

---

# Grid coverage strategy

## 1. Stop centering the grid on the keyboard

The old parameter:

```js
debugGridCenterZ
```

should be removed.

The new system should describe the grid in relation to the viewer/camera pivot and allowed look envelope.

## 2. Cover a much deeper world

The lattice should span from close to the viewer's forward space to far behind the keyboard.

Initial tuning target only:

```text
near forward distance from camera: ~200–300 px
far distance from camera: ~3500–5000 px
```

These are not final values. They exist only to establish the correct scale.

The keyboard sits roughly one perspective-distance in front of the camera pivot, so a several-thousand-pixel depth creates a world rather than a keyboard cage.

## 3. Make X/Y coverage wide enough for the allowed yaw/pitch

Do not pick X/Y extents by eye.

Derive a conservative visible-world envelope from:

- `window.innerWidth`,
- `window.innerHeight`,
- `CONFIG.perspective`,
- `CONFIG.maxYaw`,
- `CONFIG.maxPitch`,
- chosen far depth.

Useful base FOV relationships:

```js
halfHorizontalFov = Math.atan((viewportWidth / 2) / perspective);
halfVerticalFov   = Math.atan((viewportHeight / 2) / perspective);
```

The grid must cover more than the neutral frustum because the world rotates by yaw/pitch around the viewer.

Use a safety multiplier rather than trying to make the boundary exact.

The implementation should intentionally over-cover the view envelope.

## 4. Do not expose a hard rectangular boundary

Even with large extents, the final rows/columns of the lattice must not create a strong visible box edge.

Rules:

- no special border line at the outer extent,
- no thicker outer frame,
- all lines are ordinary lattice lines,
- extents end far beyond normal visual focus,
- if a far boundary is still visible, increase coverage before adding visual tricks.

Do not hide an undersized grid with a black mask, screen-space fade, or vignette.

---

# Density strategy

## Current 80 px spacing is far too dense

A world-scale volumetric grid at 80 px spacing becomes visual noise and creates the "dookie cage" effect seen in the current build.

Start dramatically coarser.

Suggested first tuning range:

```text
spacing: 240–400 px
major line every: 4th grid coordinate
```

The exact chosen value should be driven by readability, not by preserving the current grid's density.

## One spacing value on all axes

Use the same base spacing for X, Y, and Z so the cells represent actual cubes in world coordinates.

Do not use:

```text
X spacing != Y spacing != Z spacing
```

unless explicitly requested later.

A diagnostic grid should make proportions trustworthy.

---

# Grid geometry

## Keep real line geometry

Do not replace the lattice with:

- a background image,
- one CSS grid plane,
- a perspective-transformed 2D texture,
- a screen-space overlay,
- decorative fake perspective lines.

The grid must continue to contain lines located at distinct X/Y/Z coordinates.

## Three line families

For coordinates:

```text
xs[]
ys[]
zs[]
```

build:

```text
X-running lines at every selected (y, z)
Y-running lines at every selected (x, z)
Z-running lines at every selected (x, y)
```

This keeps the grid volumetric.

## Do not draw a special enclosing box

There should be no explicit 12-edge cuboid around the lattice.

If the user can perceive a box, that means the volume is too small or too dense—not that it needs better styling.

---

# Major / minor hierarchy

Only add hierarchy after the world coverage is correct.

### Minor lines

- faint,
- 1 CSS pixel,
- neutral white/grey,
- no glow,
- no shadow.

### Major lines

Every Nth world coordinate:

- slightly stronger opacity,
- same thickness unless stronger thickness proves genuinely useful,
- still visually subordinate to gameplay.

### Axes

The central X/Y/Z axes may be more visible, but should not be colored yet.

Do not use red/green/blue axis colors unless explicitly requested.

---

# Proposed CONFIG replacement

Replace the current grid parameters with world-oriented parameters whose names say exactly what they control.

```js
// debug grid

debugGridEnabled: true,

// world volume / coverage
debugGridNearDistance: 240,    // distance forward from camera before first usable depth region
debugGridFarDistance: 4200,    // depth of world coverage away from camera
debugGridCoverageScale: 1.35,  // extra X/Y safety coverage beyond calculated view envelope

// lattice
debugGridSpacing: 320,         // cubic cell spacing on X/Y/Z
debugGridMajorEvery: 4,        // every Nth coordinate is major

// appearance
debugGridMinorOpacity: 0.08,
debugGridMajorOpacity: 0.16,
debugGridAxisOpacity: 0.28,
debugGridLineThickness: 1,
```

These numbers are **starting values only**.

Do not retain:

```js
debugGridWidth
debugGridHeight
debugGridDepth
debugGridCenterZ
```

because those parameters encourage thinking of the grid as a local box.

---

# Extent calculation plan

Create a pure calculation helper that returns the world extents without mutating the DOM.

Conceptually:

```js
function calculateDebugGridBounds() {
  // read viewport, perspective, yaw/pitch limits and grid far distance
  // return xMin/xMax/yMin/yMax/zNear/zFar
}
```

The function should:

1. use the current viewport dimensions,
2. use the configured perspective,
3. account for yaw and pitch limits,
4. apply `debugGridCoverageScale`,
5. snap extents outward to exact multiples of `debugGridSpacing`,
6. return stable world coordinates.

Snapping matters because the lattice should remain aligned to a fixed world origin.

Do not generate arbitrary half-cells at the boundary.

---

# Resize behavior

Because coverage depends on viewport dimensions, rebuild the debug grid on resize.

Current resize behavior already calls:

```js
warpKeys();
applyView();
```

The future resize handler may additionally request a grid rebuild.

Requirements:

- rebuild only after resize settles into the next animation frame,
- do not rebuild on mouse movement,
- do not rebuild every frame,
- do not alter camera yaw/pitch during rebuild,
- do not alter keyboard geometry.

A grid rebuild must be independent from `warpKeys()` except that both may occur in the same resize frame.

---

# Performance budget

A larger world volume can create many DOM lines. Calculate line count before appending anything.

For counts:

```text
Nx = number of X coordinates
Ny = number of Y coordinates
Nz = number of Z coordinates
```

line count is:

```text
X-running = Ny × Nz
Y-running = Nx × Nz
Z-running = Nx × Ny
TOTAL     = NyNz + NxNz + NxNy
```

## Target budget

Preferred:

```text
<= 2000 line elements
```

Acceptable after testing:

```text
<= 3000 line elements
```

If the calculation exceeds the budget:

1. increase spacing,
2. reduce unnecessary safety overscan slightly,
3. re-evaluate far depth,
4. only then consider architectural alternatives.

Do not silently generate 10,000+ DOM elements.

## No frame-time geometry work

Mouse movement must continue to do only the existing camera rotation.

Never rebuild, reposition, or recalculate grid lines inside the mousemove path.

---

# DOM construction plan

## Dedicated document fragment

Build all line elements into a `DocumentFragment`, then append once.

Do not append thousands of lines one-by-one directly into the live DOM if avoidable.

## Store metadata as classes only when needed

Possible classes:

```text
debug-grid-line
debug-grid-line--minor
debug-grid-line--major
debug-grid-line--axis
```

Do not store unnecessary data attributes on every line.

## Keep line transforms simple

X-running line:

```text
translate3d(xStart, y, z)
```

Y-running line:

```text
translate3d(x, yStart, z) rotateZ(90deg)
```

Z-running line:

```text
translate3d(x, y, zStart) rotateY(-90deg)
```

The rebuilt grid should not introduce nested transforms per line unless required.

---

# Layering

The grid is diagnostic world geometry and should sit behind gameplay.

Desired perceptual order:

```text
active white key / confetti / keyboard / word
world grid
global black background
```

But preserve-3D depth must remain authoritative for keyboard internals.

Rules:

- the grid container may have a lower stacking role than `.typer-container`,
- do not flatten keyboard descendants to enforce this,
- do not duplicate the keyboard into another world,
- do not move the grid out of `.world`,
- do not give the grid pointer events.

If CSS stacking and 3D depth interact unexpectedly, solve the grid placement first. Do not alter the accepted keyboard chain.

---

# Visual readability rules

The grid must be useful while remaining secondary.

Required:

- black background remains visible,
- word remains clearly readable,
- target key remains dominant,
- inactive keys remain readable enough for aiming,
- grid lines do not cluster into a bright central mass,
- no glow,
- no blur,
- no gradient styling,
- no decorative sci-fi treatment,
- no labels or axis numbers yet.

The grid should look like a development coordinate reference, not an aesthetic effect.

---

# Implementation order

## Step 0 — create a baseline capture set

Before changing source:

Capture screenshots of the accepted current game **with the existing grid disabled** at:

1. yaw 0 / pitch 0,
2. moderate left yaw,
3. moderate right yaw,
4. moderate up pitch,
5. moderate down pitch,
6. diagonal yaw + pitch.

These become the visual baseline for keyboard curvature and perspective.

Do not use the broken current lattice as the baseline.

## Step 1 — remove old grid code only

Remove/disable:

- old width/height/depth/centerZ grid CONFIG values,
- old `buildDebugGrid()` output,
- old line styling if it depends on the local box assumptions.

Do not modify any gameplay or 3D camera code.

Run the game with no grid.

Expected result: it matches the baseline screenshots.

If it does not, stop immediately.

## Step 2 — add bounds calculation only

Implement the pure bounds calculation helper.

Temporarily log only:

```text
xMin, xMax
yMin, yMax
zNear, zFar
Nx, Ny, Nz
predicted total line count
```

Do not render the new grid yet.

Verify values on:

- 16:9 desktop,
- wide desktop,
- narrower browser window.

The calculated world should be much larger than the keyboard.

## Step 3 — render an intentionally coarse lattice

Use a very large spacing first, even if visually too sparse.

Purpose:

- validate placement,
- validate camera pivot,
- validate whole-world coverage,
- validate that boundaries are not obvious.

Do not polish opacity yet.

## Step 4 — extreme-angle coverage test

Test at:

```text
yaw  = -64, 0, +64
pitch = -32, 0, +32
```

and diagonal extremes.

At every angle ask:

- does the grid still occupy the visible 3D environment?
- can I see a nearby outer edge?
- does it still feel centered around the viewer/world rather than keyboard?

If an edge is visible, change **coverage math**, not styling.

## Step 5 — tune spacing for readability

Reduce spacing gradually until depth is easy to judge without recreating the cage effect.

Do not jump directly back to dense spacing.

Choose the coarsest grid that still makes depth obvious.

## Step 6 — add major/minor hierarchy

Once geometry is correct:

- classify every Nth coordinate as major,
- add central axes,
- tune opacity.

Do not change geometry while tuning appearance.

## Step 7 — use the grid to validate keyboard curvature

With the new grid visible, inspect the key surface.

Required visual cues:

- outer keys visibly move toward the viewer,
- outer key faces rotate inward,
- the keyboard is not one flat plane,
- key pop occurs along true depth,
- following-key depth is visibly intermediate.

If the grid makes any of these appear changed compared with the no-grid baseline, verify source transforms before assuming it is only optical.

## Step 8 — validate confetti world locking

Fire confetti and rotate view while particles are active.

Confirm:

- particles remain at the clicked key's world location,
- particles do not follow the crosshair,
- particles do not expose a second perspective,
- grid and confetti respond to the same world rotation.

Do not change confetti during this step.

## Step 9 — resize validation

Resize the browser several times.

Confirm:

- grid rebuilds to adequate world coverage,
- keyboard curvature remains unchanged,
- camera rotation remains unchanged,
- no stale duplicate grid remains,
- DOM line count remains within budget.

---

# Regression tripwires

Implementation must stop immediately if any of these happen.

## Perspective tripwires

- keyboard appears closer/farther with grid enabled,
- yaw feels different,
- pitch feels different,
- vanishing point moves,
- grid rotates around a different pivot than keyboard,
- grid appears screen-locked.

## Keyboard tripwires

- keyboard becomes flatter,
- outer keys lose Z depth,
- outer keys stop facing the viewer,
- active key pop direction changes,
- following key depth changes.

## Layout tripwires

- `.world` width/height changes because of the grid,
- keyboard position shifts,
- word position shifts,
- crosshair moves,
- pointer hit detection changes.

## Grid tripwires

- visible nearby rectangular boundary,
- dense central spiderweb,
- grid visually attached to keyboard dimensions,
- grid becomes a screen-space background,
- grid requires separate camera transforms.

When a tripwire occurs:

1. revert that step,
2. restore the accepted no-grid baseline,
3. identify the structural cause,
4. redesign the grid step.

Do not patch over a 3D regression with compensating transforms.

---

# Acceptance tests

The rebuild is complete only when all are true.

## World coverage

- [ ] Grid visibly fills the useful 3D view at neutral aim.
- [ ] Grid remains present at full allowed yaw.
- [ ] Grid remains present at full allowed pitch.
- [ ] Grid remains present at diagonal extremes.
- [ ] No nearby outer grid box is apparent.
- [ ] Grid reads as world structure, not an object around the keyboard.

## True 3D

- [ ] X-running lines exist at multiple Y/Z coordinates.
- [ ] Y-running lines exist at multiple X/Z coordinates.
- [ ] Z-running lines exist at multiple X/Y coordinates.
- [ ] Depth can be judged without relying only on perspective-transformed 2D planes.

## Baseline preservation

- [ ] Keyboard curvature matches the accepted no-grid build.
- [ ] Camera perspective matches the accepted no-grid build.
- [ ] Mouse look matches the accepted no-grid build.
- [ ] Active-key pop matches the accepted no-grid build.
- [ ] Following-key depth matches the accepted no-grid build.
- [ ] Confetti behavior is unchanged.
- [ ] Crosshair behavior is unchanged.

## Performance

- [ ] Grid geometry is created only on init/rebuild.
- [ ] Mousemove does not rebuild grid geometry.
- [ ] Total grid line count stays within the agreed budget.
- [ ] No visible hitch during normal aiming.

## Toggle behavior

- [ ] `debugGridEnabled: false` removes the grid completely.
- [ ] Disabling the grid does not change layout, perspective, keyboard curvature, or gameplay.

---

# Things explicitly deferred

Do not add these during this rebuild:

- grid settings UI,
- keyboard-relative grid snapping,
- animated grid,
- color-coded axes,
- coordinate labels,
- floor-only grid,
- horizon line,
- dynamic grid following the crosshair,
- camera translation,
- WebGL/Three.js,
- canvas renderer,
- shader grid,
- aesthetic world design.

Those can be considered later only if the plain world-volume lattice proves insufficient.

---

# Final implementation principle

The grid is not allowed to become another 3D system.

It is only geometry inside the existing system.

The accepted camera, world transform, keyboard curvature, target motion, and confetti behavior are the source of truth. The grid's only job is to make that existing spatial structure easier to see.
