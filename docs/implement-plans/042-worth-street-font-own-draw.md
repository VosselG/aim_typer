# 042 — Fix: the worth's street font is drawn with its own texture

**Status:** approved, second pass done, ready for implementation. No code changed yet.
**Current project version:** `0.27.0` (plan 041, the worth's street font and tilt, is in).
**Implementation version:** `0.27.1` (patch: fixes plan 041's wrong glyphs; no new behavior, no new CONFIG).
**Touches:** `render-webgl.js` only (the worth draw in `rebuildScore()`, the pending-style fields in `createRowPair()`, the score draw at the end of the render pass), and `info.txt` (version). No CONFIG, no HTML, no rules change, no scoring or timing code.
**Builds on:** plan 041 (worth street font and tilt), plan 034 (WebGL renderer and atlas), plan 037 (fixed slots).

---

## 1. Goal

When the worth is in its street-font window, its glyphs must be drawn from the Bowlby One atlas. Today they are not: the whole score batch is drawn with one texture, the game font's atlas, so the Bowlby glyph positions and sizes are used with the JetBrains Mono pictures. The result is the wrong characters, overlapping and mis-spaced digits (see the screenshot in the chat).

After this fix:
- The worth's street-font glyphs are drawn with the Bowlby One atlas, so the font actually changes and the digits are the right shapes.
- Everything else (the score number, the base, the multiplier, the separators, the worth outside the window, the origin dot) is drawn exactly as today, with the game font's atlas.
- The tilt, the scale pulse, the white glow, the timing, and the slot layout all stay as plan 041 defines them.

### Cause (read before editing)

- `rebuildScore()` writes every glyph into one buffer, `scoreCpu`, with `putGlyph` and `writeRun`.
- The render pass draws that buffer in one call, `gl.drawArrays(gl.TRIANGLES, 0, scoreCount)`, with `scoreTex` bound (`render-webgl.js` lines 1824–1832).
- Plan 041's worth draw (lines 1619–1632) calls `writeRun(…, styleAtlas, tiltRad)`. The glyph positions and sizes come from `styleAtlas.metrics`, and the picture comes from the texture bound for the whole batch, `scoreTex` (the game font's atlas). That is why the font did not change and the digits overlapped.

### Must not change
- The layout and geometry from plan 041: the centering on the normal worth's center, the tilt, the scale pulse, and the white glow.
- The normal worth (outside the window) and all other glyphs.
- `putGlyph`, `writeRun` signatures and their rotation math (plan 041). Their output is not changed; only where the output is written, and the order, change.
- Slot widths and the grow-only rule (plan 037). The street-font width never feeds `pair.maxW.worth`.
- Scoring, the pool, the drain, the pause, timing, and all CONFIG names and defaults.

### Out of scope
- Changing the look of the street font, the tilt range, or the duration.
- A second vertex buffer or a second shader program. One buffer and one shader stay.
- Any change to the whole-game font.
- Anything in `docs/ideas.txt`.

---

## 2. Approach (decided)

One buffer, two draw calls.

1. `rebuildScore()` writes all the normal glyphs first, exactly as today, and records how many vertices they take (`scoreNormalCount`).
2. Then it writes the street-font worth glyphs for every pair whose style window is on, at the end of the buffer, and records their texture (`scoreStyleTex`, the Bowlby atlas texture) and how many vertices they take (`scoreStyleCount`).
3. The render pass draws the first range with `scoreTex`, then, if there are style glyphs, binds `scoreStyleTex` and draws the second range.

Why this way: the buffer upload stays the same (one `bufferSubData`), the shader is the same, and each draw is one texture. The only ordering change is that the street-font glyphs are written after all the normal glyphs, which does not change how any glyph looks.

**Pending style data without allocation:** each row pair gets one reused object, `pair.style`, created once in `createRowPair()`. In the row loop, the worth section fills `pair.style` (`on`, `x`, `y`, `scale`, `pivotX`, `r`, `g`, `b`, `a`, `atlas`, `angle`) when the window is on, and sets `on = false` otherwise. The renderer's comment says "No allocation", so no object is made per frame.

---

## 3. Changes

### 3.1 `render-webgl.js`: the pair's style record

In `createRowPair()` (line 2095), add to the handle, after `maxW`:

`style: { on: false, x: 0, y: 0, scale: 1, pivotX: 0, pivotY: 0, r: 0, g: 0, b: 0, a: 0, atlas: null, angle: 0 }`

### 3.2 `render-webgl.js`: the worth draw in `rebuildScore()`

In the worth style branch (lines 1619–1632 as of plan 041):

- When the window is on, do not write the glyphs there. Instead fill `pair.style` with the values the current call uses: `on = true`, `x = styleCx − wStyle / 2`, `y = eqY`, `scale = worthScale`, `pivotX = styleCx`, `pivotY = eqY`, the worth color (`worthR`, `worthG`, `worthB`), `a = rowAlpha`, `atlas = styleAtlas`, `angle = worthPulse.tiltRad`. Keep `animating = true` as today.
- When the window is off, set `pair.style.on = false`, and keep the normal `writeRun(p.worth, worthX, …, atlas)` call where it is today.
- Keep the `pair.style` fields in sync every frame, even when the window is off.

### 3.3 `render-webgl.js`: write the street-font glyphs last

In `rebuildScore()`, after the row loop ends (its closing brace is line 1633), and before the origin-dot section (line 1635):

1. Record `scoreNormalCount = scoreWrite / SCORE_FLOATS_PER_VERT` (vertices written so far).
2. For each pair in `scoreRowPairs` with `pair.style.on`, call `writeRun(p.worth, s.x, s.y, cz, rowSize, s.scale, s.pivotX, s.pivotY, s.r, s.g, s.b, s.a, s.atlas, s.angle)`. Here `p` is `pair.parts`, and `rowSize` and `cz` are the same values used in the row loop. Use the pair's current `parts.worth` text.
3. Record `scoreStyleCount = scoreWrite / SCORE_FLOATS_PER_VERT − scoreNormalCount`. Every street-font run uses the same family (`CONFIG.bankRowPulseStyleFontFamily`), so they share one atlas. Set `scoreStyleTex` to that atlas's `tex` (the `s.atlas.tex` of any pair written). If no pair was written, set `scoreStyleTex = null`.
4. `scoreCount` stays the total (`scoreWrite / SCORE_FLOATS_PER_VERT`), as today, so the upload is unchanged.

Keep the `scoreRunBox` recording in `writeRun` as it is.

### 3.4 `render-webgl.js`: draw the two ranges

In the score draw (lines 1824–1832):

- Draw `[0, scoreNormalCount)` with `scoreTex`, as today. Only draw this range if `scoreNormalCount > 0`.
- If `scoreStyleCount > 0 && scoreStyleTex`, bind `scoreStyleTex` to `TEXTURE0` (the same uniform `uScoreAtlas` = 0) and draw `[scoreNormalCount, scoreNormalCount + scoreStyleCount)` with `gl.drawArrays(gl.TRIANGLES, scoreNormalCount, scoreStyleCount)`.
- The old condition `scoreCount > 0 && scoreTex` still guards the whole block.

### 3.5 `render-webgl.js`: the state for the ranges

Add three module-level variables next to `scoreCount` (line 759): `scoreNormalCount = 0`, `scoreStyleCount = 0`, `scoreStyleTex = null`. The early return in `rebuildScore()` (lines 1499–1503, `if (!scoreVisible)`) must also set `scoreNormalCount = 0`, `scoreStyleCount = 0` and `scoreStyleTex = null`, next to its existing `scoreCount = 0`. Every frame that writes the buffer sets them again in section 3.3.

### 3.6 `info.txt`

Set `version` to `0.27.1`.

---

## 4. Testing

1. Eat a stack. At each worth pulse, the worth must show the Bowlby One digits (heavy, round shapes, not the thin game-font shapes), tilted, with no overlapping or mis-spaced digits. Compare against a screenshot of the normal worth.
2. After 0.5 s the worth snaps back to upright and to the game font, with the same digits and spacing as before the pulse.
3. The score number, the base, the multiplier, and the separators look and move exactly as before the change. Check during a pulse and between pulses.
4. Set `bankRowPulseStyleDuration` to 0. The worth must draw as before plan 041 (game font, no tilt, no swap).
5. Two stacks eaten close together, so two worth windows overlap. Both worths must show the street font correctly.
6. Check in Chromium and in Firefox.
7. Golden replays are not part of this plan. The change is in the renderer only.
8. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The visual checks need a person to look at the screen.
