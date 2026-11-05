# 041 — Worth pulse: street font and random tilt

**Status:** approved, second pass done, ready for implementation. No code changed yet.
**Current project version:** `0.26.0` (read from `info.txt`).
**Implementation version:** `0.27.0` (minor: new visual behavior, new CONFIG values).
**Touches:** `script.js` (CONFIG only), `render-webgl.js` (the worth pulse state, the worth draw in `rebuildScore()`, glyph rotation in `writeRun()` and `putGlyph()`, the font load), `index.html` (one font request), `docs/project_rules.txt` (one BANK ROWS rule and the CONFIG list), `info.txt` (version). No scoring, pool, drain, pause, or timing code. The whole-game font does not change.
**Builds on:** plan 028 (bank equation rows), plan 034 (WebGL renderer and glyph atlas), plan 037 (fixed slots), and the worth pulse with its white glow (`docs/project_rules.txt`, BANK ROWS).

---

## 1. Goal

Each worth pulse (the pulse that runs each time a line finishes being eaten) also does two things for a short window:

- **Tilt:** the worth is rotated by a random angle, chosen fresh for every pulse.
- **Font:** the worth is drawn in a heavy street font, Bowlby One, instead of the row's normal font.

Both hold for `bankRowPulseStyleDuration` (0.5 s), then the worth snaps back to upright and to the normal font. The existing pulse scale and white glow keep working on top of this.

### Decisions (approved in chat)
1. **Font:** Bowlby One, weight 400 only. It has a single weight, so the atlas uses 400 and no faux bold is applied.
2. **Tilt:** a random angle between −15° and +15° (`bankRowPulseStyleTiltDegrees`), picked for each pulse. The worth turns around its own text center. The angle is held for the whole window and then snaps back to 0. No easing.
3. **Duration:** one value, `bankRowPulseStyleDuration` (default 0.5 s), controls both the font and the tilt.
4. **Scope:** the worth only. The base and the multiplier keep their current look.
5. **Layout:** the slots use the row's normal font, exactly as today. The street-font text is centered on the normal worth's center. Its width never feeds the slot record (`pair.maxW.worth`), so nothing else in the row moves.
6. **Overlap:** a new worth pulse restarts the window and picks a new angle, as the existing pulse already restarts.
7. **Randomness:** the angle comes from a small private generator in `render-webgl.js`, not from `Math.random`. Gameplay uses `Math.random` for word choice (`script.js` lines 166 and 553), and the replay tool (`tools/replay/pre.js`) replaces `Math.random` with a seeded generator. A new call to `Math.random` would change the replays.
8. **Glow and scale:** unchanged. The white glow and the scale pulse still run on the street-font text.

### Must not change
- Scoring, points, multipliers, the pool, the drain, the pause (plan 038), and the worth pulse's timing, scale, and white glow.
- The row layout from plan 037: slot widths, gaps, centering, and the grow-only rule.
- The base and multiplier pulses.
- The whole-game font: `fontFamily` stays `JetBrains Mono`, and the score number stays as it is.
- Existing CONFIG names and defaults. Only the three new values below are added.
- When the window is 0 or the tilt is 0, the draw path must be the same as today. With an angle of 0, the glyph coordinates must be the same numbers as now.

### Out of scope
- Changing the whole-game font or `scoreFontFamily`.
- Any style on the base, the multiplier, the overall number, or the outline points.
- Changing the glow color, the drain, the pause, or any pulse timing.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `pulseBankRowWorth(batch)` (`script.js` line 2187) calls `renderer.pulseRowPart(handle, "worth")`. That is the only worth pulse.
- `pulseRowPart(handle, part)` (`render-webgl.js` line 2064) creates the pulse object: `start`, `inMs`, `outMs`, `fadeMs`, `lifeMs`, `peak`, and `glow`. A new pulse replaces the old one.
- `pulseScaleAt`, `pulseRunning`, and `pulseGlowAt` (lines 1427–1449) read that object.
- `rebuildScore(now)` (line 1453) draws the rows. The worth is drawn in lines 1568–1578 with `writeRun(p.worth, worthX, eqY, cz, rowSize, worthScale, worthX + wWorth / 2, eqY, …, atlas)`. `atlas` is the score atlas (`atlasFor(CONFIG.scoreFontFamily, 700)`, line 1456), and the widths come from `measureRun` on that atlas.
- `writeRun` (line 1391) places each glyph and calls `putGlyph` (line 1361). `putGlyph` writes an axis-aligned quad from a center and half sizes.
- `atlasFor(family, weight)` (line 967) builds an atlas lazily and caches it by `family|weight`. `rebuildAtlases()` (line 974) deletes all atlases and rebuilds the game font's.
- `requestFontLoad()` (line 987) loads the game font at 400 and 700, then calls `rebuildAtlases()`. It does not load any other family.
- `rebuildScore` keeps frames coming while `pulseRunning` is true (`animating`), using `lifeMs`.
- The Google Fonts link in `index.html` line 9 requests only `JetBrains Mono` (400, 700).
- `cssFontFamily(name)` (`script.js` line 605) builds the CSS font stack from a family name.

---

## 3. Changes

### 3.1 `script.js`: new CONFIG values

Add next to the other `bankRowPulse…` values, directly after `bankRowPulseFlashFadeDuration` (line 126):

- `bankRowPulseStyleFontFamily: "Bowlby One"`: the font the worth uses during the pulse window.
- `bankRowPulseStyleDuration: 0.5`: seconds. The window for both the font and the tilt. `0` means no font swap and no tilt.
- `bankRowPulseStyleTiltDegrees: 15`: degrees. The largest tilt on either side. `0` means no tilt.

Read them the same way as the other bank-row values. The duration is `Math.max(0, Number(CONFIG.bankRowPulseStyleDuration) || 0)`, and the tilt is `clamp(Number(CONFIG.bankRowPulseStyleTiltDegrees) || 0, 0, 90)`. If the font name is empty, use `CONFIG.fontFamily`.

### 3.2 `render-webgl.js`: a private random generator

Add a small generator, `pulseTiltRandom()`, inside the renderer's closure next to `pulseRowPart`. Use xorshift32 with its own state, seeded once from `performance.now()`. It returns a number in [0, 1). It must not call `Math.random`.

### 3.3 `render-webgl.js`: the worth pulse carries the style

In `pulseRowPart(handle, part)` (line 2064):

- Only for `part === "worth"`, compute `styleMs = Math.max(0, Number(CONFIG.bankRowPulseStyleDuration) || 0) * 1000` and `tiltRad`. `tiltRad` is `(pulseTiltRandom() * 2 − 1) × tiltDegrees × π / 180`, or 0 when the tilt is 0. Other parts get `styleMs: 0` and `tiltRad: 0`. The `pulseRowPart` object literal at line 2071 gets these two new fields.
- Set `lifeMs = Math.max(inMs + Math.max(outMs, fadeMs), styleMs)`, so `pulseRunning` keeps frames coming for the whole window.
- Keep the early return only when there is no scale, no fade, and no style: `if (inMs + Math.max(outMs, fadeMs) <= 0 && styleMs <= 0) return;`.

### 3.4 `render-webgl.js`: rotation in the glyph writer

- Signatures: `putGlyph(x, y, z, hw, hh, uv, i, r, g, b, a, angle = 0)` and `writeRun(str, x, cy, z, size, scale, pivotX, pivotY, r, g, b, a, atlas, angle = 0)`. The new argument is last, so every existing call (lines 1520, 1555, 1558, 1564, 1567, 1578) keeps working unchanged.
- In `writeRun`, for each glyph, `dx = gx − pivotX` and `dy = cy − pivotY`. Rotate them: `rx = dx·cos(angle) − dy·sin(angle)`, `ry = dx·sin(angle) + dy·cos(angle)`. Then `px = pivotX + scale·rx` and `py = pivotY + scale·ry`. `hw` and `hh` are scaled as today.
- In `putGlyph`, when `angle` is 0, use the existing corner code unchanged. Otherwise, each corner is the glyph center plus the half-size offsets rotated by `angle`. The glyph turns with the text, about its own center.
- `scoreRunBox` (the test record) keeps its current unrotated box.

### 3.5 `render-webgl.js`: the worth draw in `rebuildScore()`

In the worth section (lines 1568–1578):

- `now` inside the window: `el = now − pulse.start`, and the window is on while `el < styleMs`. When it is on, use `styleAtlas = atlasFor(CONFIG.bankRowPulseStyleFontFamily || CONFIG.fontFamily, 400)`, measure the worth in that atlas (`wStyle`), and write it centered on the normal worth's center: `styleX = (worthX + wWorth / 2) − wStyle / 2`. Pass `tiltRad` as the angle, with the pivot at the normal worth's center, and the same scale, glow, and color as now.
- Outside the window, the draw is exactly as today.
- The slot record (`pair.maxW.worth`) and `worthX` are computed from the normal font only, as now.

### 3.6 `render-webgl.js`: load the street font

- In `requestFontLoad()` (line 987), also load `400 64px` with the stack for `CONFIG.bankRowPulseStyleFontFamily`. When both loads finish, call `rebuildAtlases()` even if the game font has not changed, so the street atlas is rebuilt from the loaded face. Then set `scoreDirty = true` (`rebuildAtlases()` does not set it on its own), so the score and rows redraw with the loaded face. Keep the existing guard for the game font's rebuild, and set `scoreDirty` in both cases.
- `requestFontLoad()` already runs at startup and when the game font changes. The street font loads at the same times.

### 3.7 `index.html`

On line 9, add Bowlby One to the Google Fonts request, with no weight suffix because it has one weight:

`https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Bowlby+One&display=swap`

### 3.8 `docs/project_rules.txt`

In the BANK ROWS section, after the worth glow rule (line 453), add one rule:

- The worth pulse also switches font and tilts. For `bankRowPulseStyleDuration` (default 0.5 s) after each worth pulse, the worth is drawn in `bankRowPulseStyleFontFamily` (default Bowlby One) and turned by a random angle within ±`bankRowPulseStyleTiltDegrees` (default 15°), chosen for each pulse. Both snap back when the window ends. The worth stays centered on its slot, and the row does not move. The base and the multiplier are not affected.

In the CONFIG list at line 454, add `bankRowPulseStyleFontFamily`, `bankRowPulseStyleDuration` and `bankRowPulseStyleTiltDegrees`.

### 3.9 `info.txt`

Set `version` to `0.27.0`.

---

## 4. Testing

1. Eat a stack. At each worth pulse, the worth must tilt, switch to the street font, and hold both for about 0.5 s. Then it must snap back to upright in the normal font. The tilt should differ from pulse to pulse and stay within ±15°.
2. During the window, the separators, the multiplier, the base, and the worth's center must not move. Only the worth's glyphs change.
3. Set `bankRowPulseStyleDuration` to 0. Each pulse must match today: no font swap, no tilt.
4. Set `bankRowPulseStyleTiltDegrees` to 0. The font must still swap, but nothing tilts.
5. Two worth pulses close together: the second must restart the 0.5 s window with a new angle.
6. Check in Chromium and in Firefox that Bowlby One actually appears (not the fallback), and that the digits are readable at the row size.
7. Golden replays are not part of this plan. The change is in the renderer only.
8. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The visual checks need a person to look at the screen.
