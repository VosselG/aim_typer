# aim_typer — 3D Enclosure (Box / Sphere) Implementation Plan

Status: implemented.

## Goal

Replace the current volumetric diagnostic lattice with a lightweight 3D enclosure that gives the player a stable spatial reference without filling the whole scene with thousands of DOM line elements.

The existing gameplay area (word + curved keyboard + confetti + crosshair interaction) should sit inside a spatial boundary that can be rendered in either of two modes:

1. **Box** — an open-front 3D room/box with gridded wall surfaces.
2. **Sphere** — a wireframe-like spherical shell made from latitude/longitude rings.

Both modes must share the same authoritative world/camera transform as the keyboard so they reveal perspective/orientation changes without altering the accepted perspective themselves.

## Required cleanup first

Completely remove the previous volumetric diagnostic grid implementation before adding the enclosure.

Remove:
- all `debugGrid*` CONFIG values;
- the `debugGrid` DOM node;
- all debug-grid helper functions and geometry generation code;
- all debug-grid CSS variables/classes;
- resize-time debug-grid rebuilding;
- old project-rules language that describes or requires the volumetric lattice;
- the obsolete world-grid implementation plan.

After cleanup there must be no `debugGrid`, `debug-grid`, `debugGrid*`, volumetric-lattice generation, line-budget logic, or world-grid rebuild code left in runtime files.

## Preserve exactly

Do not refactor unrelated systems while doing this.

Preserve:
- one authoritative `.world` transform;
- current perspective value and camera pivot behavior;
- mouse-look behavior and yaw/pitch limits;
- pointer lock interaction;
- centered inverse-color dot crosshair;
- keyboard curvature, per-key yaw/pitch/depth, and `preserve-3d` behavior;
- active white key, following-key state, and inactive-key dimming;
- key pop animation and timings;
- confetti behavior and current confetti CONFIG values;
- exact word-order rules and duplicate-letter behavior;
- no physical keyboard gameplay input;
- current version `0.0.2`.

## Architecture

### Single-world requirement

The enclosure must be a child of the existing `#world` element.

Mouse look continues to rotate `#world` exactly once. The enclosure, keyboard, word, confetti, and active-key overlay inherit that same transform.

Do not create a second scene, perspective container, camera transform, or mirrored world.

### Enclosure stage

Add one lightweight element:

- `#environment`
- class: `.environment-stage`
- positioned at the center of the existing world;
- `transform-style: preserve-3d`;
- pointer-events disabled;
- visually behind gameplay elements;
- centered at a configurable world-space Z offset.

JavaScript will rebuild only the small enclosure geometry when the selected shape/config changes or when `applyConfig()` runs. Mouse movement must never regenerate geometry.

## CONFIG parameters

Add a dedicated enclosure section near the current 3D parameters:

```js
environmentEnabled: true,
environmentShape: "box",       // "box" or "sphere"
environmentCenterZ: -500,       // px. World-space center of enclosure.
environmentOpacity: 0.18,       // 0-1. Boundary/grid visibility.
environmentMajorOpacity: 0.32,  // 0-1. Outer borders / major rings.
environmentLineThickness: 1,    // px.

// Box
environmentBoxWidth: 1800,      // px.
environmentBoxHeight: 1100,     // px.
environmentBoxDepth: 1900,      // px.
environmentBoxGridSize: 160,    // px. Grid spacing on each wall.

// Sphere
environmentSphereRadius: 1000,  // px.
environmentSphereLongitudes: 12,
environmentSphereLatitudes: 7
```

Values can be tuned later; implementation must clamp obviously invalid values so malformed values do not break rendering.

`environmentShape` is the primary manual switch. Changing it to `"sphere"` and reloading must render the sphere; `"box"` must render the box.

Also expose a tiny runtime helper for iteration from DevTools without reloading:

```js
setAimTyperEnvironment("box")
setAimTyperEnvironment("sphere")
```

The helper only changes the environment shape and rebuilds the enclosure. It must not touch gameplay state or camera state.

## Box mode

### Intent

The box should read as a room / open-front 3D volume around the current gameplay area, not as a volumetric lattice.

The player/camera looks through the open front toward the keyboard. The enclosure gives strong perspective references at the perimeter while keeping the center of the scene clean.

### Geometry

Create only five actual wall planes:
- back;
- left;
- right;
- ceiling/top;
- floor/bottom.

Do **not** add a front wall because it would sit between the camera and gameplay and would create occlusion/perspective artifacts. The open front is the viewing aperture into the box.

Each wall is a real CSS 3D plane using transforms and `preserve-3d`.

Approximate layout around the enclosure center:
- back at `z = -depth / 2`;
- left at `x = -width / 2`, rotated 90° around Y;
- right at `x = +width / 2`, rotated -90° around Y;
- top at `y = -height / 2`, rotated around X;
- bottom at `y = +height / 2`, rotated around X.

### Grid treatment

Each wall uses a lightweight CSS background grid (two repeating linear gradients) instead of hundreds/thousands of DOM lines.

The wall itself is true 3D geometry; the grid is a surface marking on that wall.

The grid should:
- use plain white/grey lines only;
- have no fill color other than transparent;
- use `environmentBoxGridSize` for spacing;
- use `environmentOpacity` for grid visibility;
- use `environmentMajorOpacity` for the wall perimeter/border;
- avoid shadows, glow, gradients used as decoration, or stylistic effects.

This intentionally replaces the old “grid throughout all XYZ volume” idea with “grid markings on the enclosure boundary.”

## Sphere mode

### Intent

The sphere should provide a continuous 3D spatial boundary around the same gameplay area without creating a dense DOM mesh.

### Geometry

Use a small number of CSS 3D ring elements:

**Longitudes**
- full-diameter circular rings;
- centered on the sphere;
- each ring lies in a vertical plane;
- rotate around Y by evenly distributed angles;
- count controlled by `environmentSphereLongitudes`.

**Latitudes**
- horizontal circular rings;
- each ring is placed at an evenly distributed Y position between the poles (excluding the exact poles);
- local radius for each latitude is calculated from the sphere equation:
  `latitudeRadius = sqrt(radius^2 - y^2)`;
- rotate the ring into the XZ plane;
- count controlled by `environmentSphereLatitudes`.

All rings are children of the same environment stage and inherit the same world/camera transform.

### Visual hierarchy

Use `environmentOpacity` for normal rings.

Use `environmentMajorOpacity` for a small number of major reference rings (for example the equator and principal longitudes) so orientation remains readable without adding more geometry.

No sphere surface fill should be rendered; only rings/outlines.

## Layering

Desired order:

1. black page background;
2. 3D enclosure;
3. base keyboard + word;
4. confetti layer;
5. white active-key layer;
6. fixed crosshair.

The enclosure is reference geometry only and must never intercept clicks or pointer lock.

It should not occlude the keyboard with an opaque surface. All enclosure walls/rings remain transparent except for their lines/borders.

## Performance requirements

This change specifically exists because the volumetric grid was extremely laggy.

Performance rules:
- zero per-frame enclosure DOM creation;
- zero enclosure rebuilds in `mousemove`;
- box mode: exactly five wall elements (plus no more than trivial wrappers);
- sphere mode: approximately 10–30 ring elements depending on configured counts;
- no thousands-of-elements grid;
- no canvas/WebGL dependency required;
- no animation loop just for the enclosure;
- camera movement only updates the existing single world transform.

## Resize behavior

The enclosure uses explicit world-space dimensions and therefore does not need to rebuild on every resize.

On resize:
- keep existing `warpKeys()` call because keyboard geometry depends on layout measurements;
- keep `applyView()`;
- do not rebuild the enclosure unless a future enclosure dimension is viewport-derived.

This avoids unnecessary work.

## Runtime shape switching

Implement:

```js
function setEnvironmentShape(shape) { ... }
```

Behavior:
- normalize input to lowercase;
- accept only `"box"` or `"sphere"`;
- reject invalid strings without changing the current mode;
- update `CONFIG.environmentShape`;
- rebuild only the enclosure;
- return the active shape so DevTools use is obvious.

Expose as:

```js
window.setAimTyperEnvironment = setEnvironmentShape;
```

No visible UI toggle is required in this pass; keep the screen minimal.

## Documentation updates

Update `docs/project_rules.txt`:
- remove the old “3D diagnostic grid” section entirely;
- remove references to a diagnostic grid from the world/layer architecture section;
- add a new “3D environment enclosure” section;
- document box/sphere modes, single-world inheritance, performance limits, open-front box behavior, and CONFIG-driven switching;
- explicitly prohibit reintroducing a volumetric DOM lattice unless the user asks for it later.

Keep `AGENTS.md` unchanged unless needed; it already points agents to project rules.

## Validation checklist

### Static/code checks
- `node --check script.js` passes.
- no runtime references remain for `debugGrid`, `debug-grid`, or any `debugGrid*` config.
- old grid plan is removed.
- new plan lives under `docs/implement-plans/`.

### Box mode visual checks
- default mode loads as box;
- keyboard perspective is unchanged from before the enclosure change;
- keyboard still visibly curves in 3D;
- back/left/right/top/bottom surfaces read as one coherent box;
- front is open;
- wall grid spacing is regular;
- wall lines stay spatially fixed when looking around;
- no obvious frame-rate regression.

### Sphere mode visual checks
- switching `environmentShape` to `"sphere"` renders a spherical shell;
- longitude rings rotate around the common sphere center;
- latitude rings shrink correctly near poles;
- sphere remains fixed in world space while looking around;
- keyboard perspective/curvature remains unchanged;
- no obvious frame-rate regression.

### Gameplay regression checks
- pointer lock still works;
- center crosshair still inverts;
- aiming/clicking keys still works;
- only correct next letter advances;
- duplicate letters still require repeated clicks;
- active/following dim states remain correct;
- key pop motion remains correct;
- confetti still emits from correct active key;
- physical keyboard still does not type.

## Implementation order

1. Remove all old volumetric-grid runtime code/CSS/HTML/docs.
2. Add enclosure CONFIG values.
3. Add `#environment` stage to the existing world.
4. Add common enclosure CSS.
5. Implement box face builder.
6. Implement sphere ring builder.
7. Implement `buildEnvironment()` and runtime shape switch helper.
8. Call enclosure builder from config initialization only.
9. Keep resize path lightweight (keyboard warp + view only).
10. Update project rules.
11. Run static checks and grep for old grid identifiers.
12. Render/test both box and sphere modes in Chromium.
13. Package as the same project version, `0.0.2`.

## Implementation validation result

Implemented and checked in this pass:
- old volumetric diagnostic-grid runtime code removed;
- old grid plan removed;
- `node --check script.js` passes;
- box mode creates exactly 5 enclosure wall elements;
- sphere mode creates 19 ring elements with the default 12 longitude / 7 latitude settings;
- runtime DevTools switching between box and sphere works without page errors;
- keyboard retains 26 letter keys and its existing world transform;
- neutral-view screenshots and yaw/pitch screenshots were rendered for both modes during validation;
- mouse-look path does not rebuild enclosure geometry;
- resize path only re-warps keyboard geometry and reapplies the view.
