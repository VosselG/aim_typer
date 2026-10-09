# aim_typer — Confidence Brightness + Straight-Line Banking

## Status

Implemented and regression-tested.

## Goal

Add a non-judgmental movement mechanic that reinforces calm, committed, straight aim motion without turning aim_typer into a benchmark.

The feature set consists of:

1. explicit key-state brightness/colors
2. a hover-confidence state
3. a clean straight-line movement attempt between correct target clicks
4. points accumulated only from clean rendered movement
5. banking on the next correct click
6. a simple 3D banked-points counter below the keyboard
7. configurable line and score appearance
8. a single project font

## Design constraints

Preserve all existing behavior:

- first-person mouse-look
- optional aim lerp
- keyboard curvature and local-normal key pop
- box/sphere environment
- centered inverse-color crosshair
- mouse-only interaction
- repeated letters
- confetti toggle
- existing word progression
- minimalist visual language

No timers, accuracy percentages, ranks, grades, combo judgment, or failure language.

## Confidence key states

The keyboard uses five explicit visual states, all controlled by hex parameters:

- inactive: `inactiveKeyColor`, default `#1a1a1a`
- only the immediately following letter: `futureKeyColor`, default `#404040`
- immediate target: `targetKeyColor`, default `#999999`
- immediate target under the crosshair: `hoverKeyColor`, default `#ffffff`
- clicked/hit flash: `hitKeyColor`, default `#0066ff`

Matching text-color parameters exist for every state.

Visual precedence:

```text
hit flash
> hovered immediate target
> immediate target
> future letter
> inactive
```

A repeated letter must still visibly flash even when the same physical key remains the immediate target.

## Future-letter behavior

Every distinct letter that occurs later in the remaining word receives the future color.

Only the single immediately-following character receives the 25% preview color and the existing partial pop depth. All later letters remain inactive/dark.

## Hover confidence

Hover is determined by the centered crosshair hit test, not DOM pointer hover.

Only the immediate required target may become the white hover state.

The hover state is refreshed after rendered camera movement and target changes.

## Source of movement truth

Straight-line analysis uses the actual visible camera orientation after smoothing:

```js
cameraYaw
cameraPitch
```

Do not score raw `movementX` / `movementY`.

Pipeline:

```text
raw mouse input
→ target yaw/pitch
→ aim lerp, if enabled
→ rendered camera yaw/pitch
→ straight-line analysis
```

When lerp is disabled, the same analysis naturally operates on immediate camera movement.

## Fresh-input arming

A new line opportunity begins after a correct target click, but it waits for fresh physical mouse input before analyzing movement.

This prevents residual lerp tail from the previous flick from accidentally becoming the next target's line.

Raw input is only used to arm the attempt. All direction and distance calculations still use rendered camera movement.

## Line state machine

Each target gets at most one attempt:

```text
correct click
→ ready / awaiting fresh input
→ meaningful rendered movement
→ tracking
   ├─ stays within direction tolerance → keep accumulating
   ├─ exceeds tolerance → broken + locked
   └─ correct target click → bank
```

Once broken, the attempt cannot restart until the next correct target click.

Wrong clicks do not reset or bank the attempt.

## Movement sampling

Each rendered camera update computes:

```text
deltaYaw   = cameraYaw   - previousRenderedYaw
deltaPitch = cameraPitch - previousRenderedPitch
step       = sqrt(deltaYaw² + deltaPitch²)
```

Movement smaller than `straightLineMinStep` is ignored.

Ignored motion:

- adds no points
- does not change the reference direction
- does not break the attempt

## Straightness test

The first meaningful step establishes one normalized reference direction.

Every later meaningful step is compared against that original direction using the vector dot product and angular difference.

This intentionally prevents a smooth curve from passing merely because every individual frame is close to the previous frame.

The attempt breaks when:

```text
directionChange > straightLineBreakAngle
```

Default tolerance: `8` degrees.

## Points

While the line remains valid:

```text
currentLineDistance += renderedAngularStep
currentLinePoints = currentLineDistance * straightLinePointsPerDegree
```

Default scale:

```js
straightLinePointsPerDegree: 100
```

No speed multiplier is used.

No time multiplier is used.

Stopping briefly does not break the line and earns no extra points.

## Banking

On a correct target click:

- a valid tracked line banks `currentLinePoints`
- a broken line banks `0`
- no movement banks `0`
- the total never decreases

The score is stored internally as floating point and formatted only for display.

## First target and word boundaries

The first target after page load has no incoming line opportunity.

After the first correct click, line opportunities begin.

When a word completes, the next line is not armed until the next word actually appears. This avoids scoring arbitrary motion during `nextWordDelayMs` when no target is available.

## Repeated letters

For adjacent repeated letters:

- first hit flashes normally
- the same key may remain target
- a fresh line opportunity is created
- if the player clicks again without rendered movement, zero points bank
- the second click still flashes and advances correctly

No transforms or scores accumulate incorrectly.

## Aim-lerp changes

Changing aim-lerp mode during an active attempt invalidates the unbanked attempt.

Banked total remains unchanged.

The camera still preserves its current visible orientation when lerp is toggled.

Current defaults:

```js
aimLerpEnabled: true,
aimLerpStrength: 0.075
```

## Focus / pointer lock

Losing pointer lock, browser focus, or tab visibility invalidates an active unbanked attempt and resynchronizes rendered camera samples.

This prevents stale deltas from creating artificial lines or points.

## Line visualization

Use exactly one reusable visible line element.

Do not spawn a DOM node every frame.

The line origin is represented by an invisible point in the gameplay world corresponding to the camera orientation when the attempt starts.

As the world rotates, that anchor projects away from screen center.

The visible line compositor connects:

```text
projected world-space start anchor
→ centered crosshair
```

This makes the line represent the actual rendered angular displacement without introducing a second camera or modifying the keyboard's CSS 3D context.

The line:

- is pointer-events disabled
- appears above the normal scene but below confetti/crosshair
- uses configurable thickness, color, opacity, break color, fade duration, and depth offset
- fades after banking or breaking

## Score counter

Add one plain number below the keyboard inside the gameplay 3D world.

It inherits the same camera transform as the keyboard.

It is not a fixed HUD element.

Configurable values:

```js
scoreEnabled
scoreColor
scoreFontSize
scoreFontFamily
scoreOffsetX
scoreOffsetY
scoreOffsetZ
scoreRounding
```

No score label is shown by default.

## Font

The default project font is JetBrains Mono.

Use the same default font for:

- word
- key labels
- score
- confetti text

Expose:

```js
fontFamily
scoreFontFamily
```

`assets/fonts/` exists as the project's font-assets location.

The packaged build requests JetBrains Mono through Google Fonts and falls back to Consolas / Courier New / generic monospace when unavailable.

## Primary CONFIG additions

```js
inactiveKeyColor: "#1a1a1a",
futureKeyColor: "#404040",
targetKeyColor: "#999999",
hoverKeyColor: "#ffffff",
hitKeyColor: "#0066ff",

inactiveKeyTextColor: "#666666",
futureKeyTextColor: "#ffffff",
targetKeyTextColor: "#ffffff",
hoverKeyTextColor: "#000000",
hitKeyTextColor: "#ffffff",

straightLineEnabled: true,
straightLineColor: "#ffffff",
straightLineBrokenColor: "#555555",
straightLineThickness: 2,
straightLineOpacity: 1.0,
straightLineBreakAngle: 8,
straightLineMinStep: 0.01,
straightLinePointsPerDegree: 100,
straightLineFadeDuration: 0.15,
straightLineDepth: 0,

scoreEnabled: true,
scoreColor: "#ffffff",
scoreFontSize: 32,
scoreFontFamily: "JetBrains Mono",
scoreOffsetX: 0,
scoreOffsetY: 90,
scoreOffsetZ: 0,
scoreRounding: 0,

fontFamily: "JetBrains Mono"
```

## Runtime tuning

Straight-line scoring can be toggled in DevTools without resetting the banked total:

```js
setAimTyperStraightLine(true)
setAimTyperStraightLine(false)
```

## Regression checks completed

Verified:

- JavaScript parses successfully
- aim lerp defaults to ON at `0.075`
- inactive target state resolves to `#1a1a1a`
- immediate target resolves to `#999999`
- crosshair-on-target resolves to white
- repeated-letter target remains blue during hit flash
- a clean 2.5-degree simulated rendered line accumulated 250 points at 100 points/degree
- banking increased the score display to 250
- a 90-degree direction change broke the attempt and banked zero
- line uses one reusable element
- score is positioned inside the 3D keyboard world
- keyboard curvature, enclosure, pop geometry, and confetti architecture remain untouched

## Acceptance result

Implemented behavior satisfies the requested design:

```text
gentle flick
→ straight rendered travel
→ target hover confidence
→ click
→ bank upward
```

without adding benchmarking or evaluative feedback.
