# 051 — Stacked equation rows push the overall number down (with a slide)

**Status:** approved by the user, ready to implement.
**Current project version:** `0.32.0`.
**Implementation version:** `0.33.0` (minor: behavior change).
**Touches:** `render-webgl.js` (layout and animation only), `script.js` (two CONFIG values only), `docs/project_rules.txt`, `info.txt`, one new check tool in `tools/measure/`.
**Tool note:** pass `-Harness` explicitly to `tools/measure/run.ps1` if you use it (its default path fails). Do not record a "before" run of anything. Keep the testing short.
**Do not touch** `docs/ideas.txt` or anything not listed in section 3.

---

## 1. Goal

Each stack that is being eaten has its own equation row. Today the rows sit above the overall number and each older row is one row higher, so with several stacks at once the oldest rows climb up and disappear behind the keyboard.

New behavior: the first row appears exactly where it does today and the number stays where it is today. Every additional row that exists at the same time **pushes the overall number down by one row** (`step = lineH + gap`, the same spacing the rows already use). The oldest row stays where it is; newer rows are below it; the newest row is nearest the number. When a row goes away, the number (and the rows that move) slide back.

The movement is a **slide**: default 1 second, ease-out-expo, both configurable.

### Must not change
- Scoring, banking, drains, pulses, glow, the street-font worth, slots, row spacing (`bankRowsGap`), `bankRowsOffsetY`, the score beat, any gameplay.
- Where things are when there is 0 or 1 row: identical to today.
- The five golden replays: this is a drawing change only, so they must stay **byte-identical** (do not re-record them).

### Out of scope
Fading rows in or out, clamping at the bottom of the screen, anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

In `render-webgl.js`, `rebuildScore()`:
- `cy = layoutInfo.worldHeight / 2 + scoreOffsetY + size / 2` is the overall number's center y. `top = cy - size / 2`.
- `scoreRowPairs` is newest first (`createRowPair()` does `unshift`, removal does `splice`).
- For list index `k`: `rowTop = top - k * (lineH + gap)` and `eqY = rowTop - 1.5 * lineH + bankRowsOffsetY`. So older rows get a smaller y (higher on screen) and run toward the keyboard.
- The number is written with `cy + beatDepth` etc.; the beat origin is `cy + originY`; the debug dot uses `cy + originY`.
- `rebuildScore()` receives `now`, sets `animating = true` while a pulse or beat runs, and ends with `scoreAnimating = animating` so frames keep coming until it ends. Use the same mechanism.
- `debugScoreRuns()` exposes the runs of the last rebuild (box and scale).

---

## 3. Changes

### 3.1 `script.js` CONFIG

Add next to `bankRowsOffsetY`:
- `bankRowsSlideDuration: 1, // seconds. How long the overall number and the rows slide when the number of rows changes; 0 = no slide (they jump).`
- `bankRowsSlideEasing: "easeOutExpo", // "easeOutExpo", "easeOutCubic", "easeInOutCubic" or "linear". The curve of that slide.`

Read them in the renderer with the usual tolerance: duration not a finite number or negative falls back to 1; `0` means instant. An easing name that is not one of the four falls back to `"easeOutExpo"`.

### 3.2 `render-webgl.js`

**Layout model (target positions).** With `n = scoreRowPairs.length` and `step = lineH + gap`:
- Row at list index `k` has target slot `j = n - 1 - k` (0 = the oldest, topmost row).
- The overall number has target slot `max(0, n - 1)`.
- Positions from slots: row `eqY = top0 - 1.5 * lineH + bankRowsOffsetY + slot * step`, where `top0 = cyBase - size / 2` and `cyBase = worldHeight / 2 + scoreOffsetY + size / 2` (the number's un-pushed position). The number's center is `cy = cyBase + numberSlot * step`.
- Check against today: with one row both slots are 0, so the row is at `top0 - 1.5 * lineH + offset` and the number at `cyBase`. Same as today. With two rows (slots 0 and 1, number slot 1) the newest row sits relative to the number exactly as the single row does now.
- Everything that used `cy` (the number's run, the beat origin `cy + originY`, the debug dot) uses the **animated** `cy`. Everything that used `top` for rows uses the un-pushed `top0` as above.

**Animation.** Slots are animated numbers, not integers:
- Each row pair gets a field `slot` = `{ cur, from, to, start }` (create it in `createRowPair()` with `to = null`; no allocation later). The renderer keeps one more of the same for the number (`numberSlot`).
- At every rebuild, for each of these: compute the target slot. If the field has no `to` yet (a new row) set `cur = from = to = target` (a new row appears at once at its place; it is not slid in). Otherwise, if `target !== to`: `from = value at now` (the current animated value), `to = target`, `start = now`. A change in the middle of a slide therefore continues from where it is, with no jump.
- Value at `now`: `d = duration * 1000`; if `d <= 0` or `now - start >= d` the value is `to`; else `from + (to - from) * ease((now - start) / d)`.
- While any slot is not yet at its `to`, set `animating = true` so the rebuild keeps running every frame until the slide ends (then it stops, and the still screen draws nothing).
- Add a small `slideEase(t)` function with the four curves, `t` in 0..1 and returning 1 at `t >= 1`: `easeOutExpo` = `t >= 1 ? 1 : 1 - 2 ** (-10 * t)`; `easeOutCubic` = `1 - (1 - t) ** 3`; `easeInOutCubic` = `t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2`; `linear` = `t`. No allocation per frame.
- A removed row simply disappears at once (as today). The rows and the number that remain get new targets and slide.
- `bankRowsSlideDuration` 0: every slot value equals its target at once.

**Known, accepted:** when a new row appears at its final place, the number is still one step above its own final place for a moment, so the new row briefly touches the top of the number at the start of the slide (the slide is fast at first, so it clears quickly). Do not add fades to hide it.

**Test getter:** if `debugScoreRuns()` does not already give each run's y, make sure the box it returns includes it (read-only, tests only).

### 3.3 `docs/project_rules.txt`

- BANK ROWS, replace the sentence `newer stacks sit nearest the score and older ones one row higher` in the "Each active stack gets its own row and its own pool" bullet with: `the oldest row stays where it is, newer rows sit below it, and the newest row is nearest the overall number. Every extra row that exists at the same time pushes the overall number down by one row step (the row height plus bankRowsGap), so the rows never climb behind the keyboard. With one row, or none, nothing is pushed.`
- Add a new BANK ROWS bullet: `When the number of rows changes, the overall number and the rows slide to their new places over bankRowsSlideDuration seconds (default 1; 0 = no slide) along bankRowsSlideEasing (default easeOutExpo; also easeOutCubic, easeInOutCubic, linear). A new row appears at its place at once. A change during a slide continues from the current position.`
- BANK ROWS CONFIG list: add `bankRowsSlideDuration` and `bankRowsSlideEasing`.
- WEBGL RENDERER, the `Bank rows:` bullet: replace `The newest row is nearest the score, with bankRowsGap between rows.` with `The oldest row is topmost and the newest is nearest the overall number, with bankRowsGap between rows; the overall number sits one row step lower for every row beyond the first (see BANK ROWS).`

---

## 4. Checks

Keep this short.

1. **`node --check`** on every `.js` file that still exists.
2. **Goldens:** run the five replay configurations. All five must be **byte-identical** to the current golden files, compared by a script (this change draws only). If any differs, stop and report. Do not re-record.
3. **Slide check** — one new script `tools/measure/row_slide_check.js`, run through the same harness the other tools use, reading `renderer.debugScoreRuns()` (and the CONFIG values) every frame. Build rows with the game's own row functions or by creating stacks as the other tools do. Report real numbers for:
   - 0 and 1 row: the number's y equals `worldHeight / 2 + scoreOffsetY + scoreFontSize / 2` and the row's y equals `top0 - 1.5 * lineH + bankRowsOffsetY` (computed from CONFIG), within 0.01 px.
   - 2 rows, default CONFIG: the number moves down by exactly `step = 1.15 * bankRowsFontSize + bankRowsGap` over about 1 second, never overshoots, and ends exactly at `cyBase + step`. The older row's y never changes; the newer row's y is `older + step` from the first frame. Report the number's y at 0.05 s, 0.1 s, 0.3 s and 1.0 s: with `easeOutExpo` it must be about 29%, 50%, 87.5% and 100% of the way (within a few percent).
   - Removing the older of two rows: the remaining row slides up by `step` and the number slides up by `step`, over the same duration.
   - Adding a third row in the middle of a slide: no frame jumps (the biggest frame-to-frame change of the number's y stays below one step), and it ends at `cyBase + 2 * step`.
   - `bankRowsSlideDuration: 0`: the number and rows are at their targets in the same frame.
   - Each of the four `bankRowsSlideEasing` values runs, ends at the right place, and an unknown name behaves like `easeOutExpo`. `bankRowsSlideDuration: -1` and `"abc"` behave like 1 second.
   - The overall number's beat origin still follows the number (`debugScoreRuns` runs of the number move together with the beat; just report the y values), and the origin dot (if enabled) moves with the number.
   - After the slide ends, **zero draws over 2 seconds** (the renderer stops animating).
4. **Console** clean at 1280 wide.
5. List anything you could not verify without looking at the screen (how the slide looks, the brief touch of the new row on the number).

### Cleanup (required)
Stop every server you started and close preview tabs. Confirm no `firefox.exe` command line contains `aim_typer_033`, `%TEMP%\aim_typer_033` is gone, and nothing listens on 8765, 8766 or 8767. Never stop the user's own Firefox or any process you did not start.

### Version
Set `version: 0.33.0` in `info.txt`.

### Report
Add a `## Verification` section at the end of this plan with real numbers, skipped checks and deviations. Do not claim two files match unless a script compared them.

---

## 5. For the user when you play

- Eat one stack: nothing looks different from before.
- Finish a second word while the first is still draining: a second row appears below the first and the big number slides down one row over a second (fast at the start, easing out).
- When the older stack finishes, the rows and the big number slide back up.
- To change the feel: `bankRowsSlideDuration` (seconds, 0 = jump) and `bankRowsSlideEasing`.

## Verification

Implemented as version `0.33.0` (`info.txt`). No "before" run was recorded. Checks run on Firefox 159 with the fake clock (`tools/replay/pre.js`), 1280×843.

**Goldens (byte-identical, compared with `cmp` against the existing files; none re-recorded):**

| Golden | Output bytes = golden bytes | SHA-256 (first 16 hex) |
|---|---|---|
| default | 304044 = 304044, identical | 69218ac342b4a7c0 |
| aimLerpEnabled-false | 239274 = 239274, identical | 7bf4d510352832b6 |
| perfectStacking-false | 304794 = 304794, identical | ba8bdedc88d86eda |
| straightFlickRequired-false | 305540 = 305540, identical | 4c802da58d9875ba |
| wordBankingEnabled-false | 199810 = 199810, identical | cb50048c77c562d0 |

Each `cfg` key was checked against `CONFIG` in `script.js` before the runs.

**Slide check** (`tools/measure/row_slide_check.js`, run with `tools/measure/run.ps1 -Harness tools/measure/row_slide_check.js -Pre tools/replay/pre.js`). Layout from CONFIG: worldHeight 291.2, cyBase 211.6, step 24.7 (lineH 20.7 + gap 4), row0 174.55. Every result was read from `renderer.debugScoreRuns()` on each frame, built with the game's `createBankRowsForBatch` / `setBankRowText` / `removeBankRowPair`.

- 0 and 1 row: number − cyBase = 0 (both); row − row0 = 0; 0 rows and 1 row as expected. Pass.
- 2 rows (default): newer − older = 24.7 from the first frame (max deviation from step 0); older never moved (deviation 0). Number moved from cyBase to cyBase + step, never past 1.0 step, and ended exactly on target. Fractions of the step at 0.05 s / 0.1 s / 0.3 s / 1.0 s: 0.292893 / 0.5 / 0.875 / 1.0 (easeOutExpo, expected values identical). Pass.
- Removing the older of two rows: the row count stayed 1; the remaining row moved from row0 + step to row0 with fractions 0.292893 / 0.5 / 0.875 / 1.0 at the same times; the number ended at cyBase. Pass.
- Third row added at 0.4 s into a slide: largest frame-to-frame change of the number 0.747 px = 0.030 step (below one step); the number ended at cyBase + 2·step (error 0); the three rows ended at row0 + 2·step, row0 + step, row0 (error 0). Pass.
- `bankRowsSlideDuration: 0`: number, newer row and older row were at their targets in the first frame after the change (error 0). Pass.
- Easings (fractions at 0.05 / 0.1 / 0.3 / 1.0 s, measured = expected to 6 decimals):
  - easeOutExpo 0.292893 / 0.5 / 0.875 / 1.0
  - easeOutCubic 0.142625 / 0.271 / 0.657 / 1.0
  - easeInOutCubic 0.0005 / 0.004 / 0.108 / 1.0
  - linear 0.05 / 0.1 / 0.3 / 1.0
  - an unknown name ("not-a-curve") gave the easeOutExpo values. Pass.
- `bankRowsSlideDuration: -1` and `"abc"`: both gave 0.875 at 0.3 s, 0.998995 at 239 frames, 1.0 at 240 frames, i.e. a 1-second slide. Pass.
- Origin dot during the two-row slide: 241 samples with the dot written; largest |dot centre − (number + scoreBankBeatOriginY)| = 0.000008 px (Float32 precision). The beat origin Y offset is 0 in the current CONFIG, so the dot sits on the number's centre.
- Zero draws over 2 s after the slide: `drawArrays` count 0; the number unchanged.
- Console: no console errors and no fake-clock errors at 1280 wide.

**Deviations and notes**
- The slide check is a new file, `tools/measure/row_slide_check.js`, as planned. It reads the dot by wrapping the WebGL2 `bufferSubData` and `drawArrays` on the prototype (no change to the renderer for this).
- No getter was added: `debugScoreRuns()` already returned each run's box, whose centre gives y.
- Frame timing is quantised to the 240 Hz frame grid (4.17 ms), so "0.05 s" means 12 frames, and so on.
- The temp profile and server were removed by `run.ps1`; afterwards no test Firefox process, no `%TEMP%\aim_typer_033`, and nothing listening on 8765–8767.

**Not verified (needs looking at the screen):** how the slide looks in motion (easing feel); the brief touch of a new row on the number at the start of the slide (accepted in the plan); the beat origin's visual position; the bank rows' look at other widths.
