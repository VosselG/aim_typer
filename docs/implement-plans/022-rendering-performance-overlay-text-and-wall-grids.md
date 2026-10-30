# 022 — Rendering performance: overlay key text and wall grids

**Status:** implemented for aim_typer `0.5.1`. This document is the implementation record.
**Current project version:** `0.5.1`.
**Implementation version:** `0.5.1` — performance fix. No gameplay, scoring, line, input, or timing behavior changes. Change B has a small visual side effect that needs the user's approval (see 5.5).
**Builds on:** `0.5.0` (plan 021).

---

## 1. Goal

Lower the work done on every frame while the camera moves. Make two changes, and nothing else:

- **A.** Remove the hidden letter text from the three overlay keyboard copies (`outlineKeyboard`, `confettiKeyboard`, `activeKeyboard`).
- **B.** Draw each box wall's interior grid as one SVG background on the wall element, instead of about 25 separate line elements per wall.

Neither change touches the keyboard world's perspective, transform origin, curvature, `preserve-3d` chain, pop motion, hit testing, aim lines, confetti logic, or camera math.

---

## 2. Why

The game costs almost nothing while the camera is still: about 0.12 CPU cores in total across all browser processes. While the camera moves, the browser redraws the whole 3D scene every frame. Most of that work happens in Chromium's GPU process, where the display compositor sorts and draws the 3D layers, and some in the page's renderer process. The game's own JavaScript is about 1 ms per frame and is not the problem.

The browser renders as many frames as it can, up to the display's refresh limit. That makes plain CPU % misleading: a lighter scene simply renders more frames with the same CPU. The fair metric is the **frame rate reached while the camera keeps moving**, or CPU time per frame.

### 2.1 Measurement setup

- **Browser:** the Claude desktop app's built-in browser (Chromium 152), with the viewport emulated at 1600×900. The frame cap in that setup was 240 fps.
- **Camera motion:** a debug console loop changes `cameraYaw` / `cameraPitch` every animation frame and calls `applyView()` and `sampleRenderedAim()`, with aim lerp off. This is the same work the real `mousemove` path does.
- **Variants:** applied with a temporary injected `<style>` element, or a temporary DOM edit, and removed afterward. No project file was changed.
- **Metrics:**
  - Frame rate is counted with `requestAnimationFrame` over 2.5–3 s, averaged over two runs.
  - CPU time comes from Windows process counters for each browser process.
- **Noise:** runs vary by about ±10 fps.

### 2.2 Results

| Variant (camera moving) | Frame rate | Notes |
| --- | --- | --- |
| Current game (baseline) | **142–159** | About 2.2 cores, roughly 14–15 ms of CPU per frame. Cannot reach the cap. |
| A: overlay copies' hidden text removed | **205–208** | Looks identical. |
| B: one exact SVG grid per wall | **172** | Distant grid lines look slightly different (5.5). |
| **A + B** | **219–232** | About 2.4 cores at about 220 fps, roughly 11 ms of CPU per frame (about 25% less work per frame). |
| Grid lines hidden entirely (reference only) | 206–231 | Shows how much the grid line elements cost. |
| Word and score only (floor reference) | 240 (cap) | About 0.6 cores. |

At a fixed refresh rate (for example 144 Hz), A + B should mean noticeably less CPU and GPU load. On high-refresh displays it should mean fewer dropped frames.

### 2.3 Tried and rejected — do not retry these as fixes

| Idea | Result |
| --- | --- |
| Crosshair `mix-blend-mode: normal` | No change (157). |
| `will-change: auto` on keys | No change (153). |
| Removing unused aim-line segment elements (`display: none`) | No change (147). |
| Flattening idle overlay keys (`transform: none`, `transform-style: flat`) | **Worse** (110). |
| Key letters `::after` laid out as `display: block` instead of `grid` | **Worse** (88). |
| Removing the keys' 3D transforms | No change. Measurement only; this is forbidden by the curvature rules anyway. |
| Score `filter: none` | No change. |
| Mouse polling rate (simulated 8 camera updates per frame) | No change. Chromium already merges `mousemove` to about once per frame. |
| Grid as a repeating gradient tile, or a repeating SVG tile | 181–183, but a repeating tile also draws lines on the wall boundaries, which double-draws the cube edges. Rejected in favor of one exact SVG per wall. |

---

## 3. Source audit

### 3.1 Overlay copies

At startup the three overlay keyboards are filled with a copy of the base keyboard's markup (`script.js:186-188`):

```js
confettiKeyboard.innerHTML = keyboard.innerHTML;
activeKeyboard.innerHTML = keyboard.innerHTML;
outlineKeyboard.innerHTML = keyboard.innerHTML;
```

Each copied `<button>` therefore contains its letter as a text node. `.key` sets `color: transparent` (`style.css:199`), so that text is never visible. It is still painted content, so each of the 78 overlay keys has to be drawn as a textured 3D layer on every frame.

Nothing reads the overlay keys' text content:

- **Active proxy:** draws its letter with `.key::after { content: attr(data-key) }`, which uses the attribute, not the text node.
- **Outline keys:** draw only a `::before` border.
- **Confetti keys:** hold only the invisible world anchors that `burstConfetti()` appends later.
- **Lookups:** all lookups use `data-key`.

The base keyboard's text nodes stay. They give the buttons their accessible names, and they are not part of this change.

### 3.2 Wall grids

`addBoxFaceGrid()` (`script.js:336-355`) creates one `<div>` per interior division:

- about 23 per 2400×1600 wall and 28 per 2400×2400 wall;
- about 148 line elements in total, plus 6 faces and 12 edges, so 166 elements in the environment world.

Every line is a separate flat piece in a 3D rendering context, and several of them cross the camera plane. Rules line 145 already describes the intent as "box mode uses six wall elements".

---

## 4. Change A — remove hidden text from overlay copies

### 4.1 Code

In the existing startup loop over the overlay keys (`script.js:272-275`), clear the copied text:

```js
[...confettiKeys, ...activeKeys, ...outlineKeys].forEach((key) => {
  key.tabIndex = -1;
  key.removeAttribute("aria-label");
  key.textContent = "";
});
```

No CSS change is needed.

### 4.2 Why layout is unchanged

`.key` has a fixed `height: 60px` (50px under 720px) and `flex: 1 1 0` with `min-width: 0`, so an empty button gets the same box as one containing a single letter. Overlay key boxes must still match base key boxes exactly, because `copyWarpToOverlays()` applies the same warp values. Verification step 8.2 checks this directly.

### 4.3 What does not change

- The active target's white face and black letter, the hover and hit colors, and the pop motion.
- Outline drawing, flashing, and release.
- Confetti anchor projection and masking.
- The base keyboard's hit testing (`aimedKey()` only matches `#keyboard .key`).

---

## 5. Change B — one SVG grid per wall

### 5.1 Code

Replace the line-element loop in `addBoxFaceGrid(face, width, height, cellSize)` with a single SVG background set on `face`:

- **Lines:** vertical lines at `x = column * cellSize` for `column = 1 … columns - 1`, spanning the full height. Horizontal lines at `y = row * cellSize` for `row = 1 … rows - 1`, spanning the full width. These are exactly the same divisions as today, interior only.
- **Stroke width:** the same clamped thickness used for `--environment-line-thickness`, that is `Math.max(0.25, Number(CONFIG.environmentLineThickness) || 1)`. The stroke is centered on the division, matching today's `margin-left/top: -thickness / 2`.
- **Stroke color:** `rgba(255, 255, 255, <clamped CONFIG.environmentOpacity>)`, the same value `applyConfig()` writes to `--environment-opacity`. A CSS variable cannot reach inside a data URI, so the value is read from CONFIG.
- **SVG setup:** `width`, `height`, and `viewBox` equal the face size, with `fill="none"` and `shape-rendering="crispEdges"`.
- **Face styles:**
  - `face.style.backgroundImage = url("data:image/svg+xml,<encodeURIComponent(svg)>")`
  - `backgroundSize: 100% 100%`
  - `backgroundRepeat: no-repeat`

Keep the function name and its call site in `createBoxFace()`, so the rest of `buildBoxEnvironment()` is untouched. The 12 edges (`createBoxEdge`) are unchanged.

### 5.2 When it runs

`buildEnvironment()` already runs only from `applyConfig()` and `setEnvironmentShape()`, after the CSS variables are set. The SVG is therefore rebuilt only when CONFIG is re-applied, never during mouse movement. This preserves the rule that mouse movement only rotates existing worlds.

### 5.3 CSS

Remove the now-unused `.environment-box-grid-line`, `--vertical`, and `--horizontal` rules (`style.css:513-532`). Keep `.environment-box-face` and `.environment-box-edge` as they are.

### 5.4 Rule fit

- **Grid cells:** complete square cells, one shared snapped cell size, and no boundary lines (the edges are still drawn once, separately). The geometry is identical to today's.
- **No gradient:** an SVG path is used, not a CSS gradient, so the "no gradients" visual rule is not touched.
- **Sphere mode:** not affected.

### 5.5 Visual difference — needs user approval

At native resolution, the SVG grid keeps distant grid lines visible. With the current line elements, thin distant lines thin out or drop away near the vanishing area. Up close, the two look the same. The user must compare both in their own browser before this lands.

If the user does not like it, there are two options:

- **(a)** Ship only change A, which by itself takes about 155 → 205 fps.
- **(b)** Tune `environmentOpacity` / `environmentLineThickness` for the SVG look.

No other grid technique is part of this plan.

---

## 6. Out of scope

- **Base key letters.** Hiding them entirely reached about 196–200 fps, so they cost something. No look-identical alternative was found: an attempt using the button's own text was invalid, because `::before` paints over in-flow text. This needs its own investigation if wanted.
- **Hit-test caching.** `aimedKey()` costs about 0.3 ms per call and runs 1–4 times per frame during an active line. That is real but small, and it is tied to the rule that landing uses the same hit test as clicking.
- **Rendering architecture.** No canvas or WebGL rendering, no changes to the keyboard world or the environment world split, and no frame-rate caps.

---

## 7. Documentation and version changes

### 7.1 `docs/project_rules.txt`

- **Line 138:** replace with: `Box wall grid markings are drawn as one SVG background per wall element (interior divisions only); they are not a volumetric world lattice and not one element per line.`
- **Line 139:** keep the meaning. The edges are still drawn exactly once and the face grids still avoid the wall boundaries. Change "Box face grids are offset away from wall boundaries" to "Box face grids draw interior divisions only, never the wall boundaries".
- **Line 145:** already says six wall elements. No change.
- **Line 182** (GRID CELL TERMINATION): keep. Optionally add "(the per-wall SVG contains interior divisions only)".
- **New short section** `RENDERING PERFORMANCE`:
  - The overlay keyboard copies carry no text content; overlay visuals use `data-key` / pseudo-elements only.
  - Do not reintroduce per-line DOM grid elements.
  - Changes in 2.3 were measured and rejected; do not reapply them as performance fixes without new measurements.

### 7.2 Version

Set `info.txt` to `version: 0.5.1`.

---

## 8. Implementation steps and verification

### Step 1 — Change A

Make the one-line addition in 4.1.

### Step 2 — Change B

Rewrite `addBoxFaceGrid()` as in 5.1, then remove the CSS in 5.3.

### Step 3 — Docs and version

Make the changes in 7.1 and 7.2.

### 8.1 Static checks

- `script.js` has no remaining references to `environment-box-grid-line`, and `style.css` has no orphaned rules.
- `addBoxFaceGrid()` creates no child elements.

### 8.2 Page checks (local static server, `.claude/launch.json` → `aim_typer-static`)

- **Overlay box parity:** with `world.style.transform = "none"` and pop offsets cleared, every overlay key's `getBoundingClientRect()` equals its base key's within 0.01 px. Restore the transform afterward.
- **Element count:** `#environment` contains 18 elements in box mode (6 faces + 12 edges), down from 166.
- **Visual comparison:** take screenshots of the active white key with its letter, the hover state, the hit flash, a repeated-letter flash, a clicked-key outline and its flash, and (with `setAimTyperConfetti(true)`) confetti masked behind the active key. Each must match the pre-change look.
- **Config rebuild:** `setAimTyperEnvironment("sphere")` then `setAimTyperEnvironment("box")` rebuilds correctly. Changing `CONFIG.environmentOpacity` / `environmentLineThickness` and calling `applyConfig()` updates the SVG grid.
- **Performance re-measure:** run the camera-sweep frame-rate measurement from 2.1. Expected: baseline about 150, after A + B about 220 or higher (or at the display cap).

### 8.3 User check

The user plays in their own browser and compares the wall grid (5.5) and the overall feel before accepting change B.

---

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| An empty overlay button changes size | Fixed height plus `flex: 1 1 0` makes this unlikely. The parity check in 8.2 catches it. |
| SVG grid looks different far away | Explicit user approval. Change A can ship alone. |
| SVG raster looks soft very close to a wall | Seen as fine at native resolution in testing. Check at the user's real resolution. |
| Gains differ in the user's own browser or GPU | The relative ranking should hold. Re-measure there if needed. |
