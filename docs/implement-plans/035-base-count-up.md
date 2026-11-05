# 035 — Count up the equation's base number while its line is eaten

**Status:** approved, ready to implement. Plan 034 is finished (WebGL only, `0.14.1`); there is no CSS renderer any more, so this plan touches only `script.js` and `render-webgl.js`.
**Current project version:** `0.14.1`.
**Implementation version:** `0.15.0` (minor: behavior change).
**Tool note:** pass `-Harness` explicitly to `tools/measure/run.ps1` (its default path fails for an unknown reason). Most old comparison tools in `tools/measure` no longer work; write the new check against the WebGL renderer only.
**Builds on:** plan 034 (WebGL renderer, bank rows) and the BANK ROWS rules.

---

## 1. Goal

While a finished word or stack is eaten, the equation row under the keyboard shows `base × multiplier = worth`. The **base** is the points of the aim line being eaten (its angular length times `straightLinePointsPerDegree`, before the multiplier).

Today `base` shows that line's full points the whole time the line is eaten. Change it so that:

- `base` starts at **0** when the eating reaches the start of a line.
- It **counts up in step with the consumption** of that line, reaching the line's full base points exactly when the line is fully eaten.
- It **resets to 0** when the next line begins to be eaten, and counts up again.

It follows the *fraction of the line eaten*, not a fixed time. A long line counts slowly and a short line quickly, because eating runs at the fixed `wordBankConsumeRate`.

### Must not change
- Scoring, points, multipliers, outline points, bank accounting, banking order. This is display only.
- `mult` (the multiplier, including its pulse when its value changes).
- `worth` (stays at the line's full worth from the start; it still pulses when eating reaches the end of the line). The user may make `worth` count up later; do not do it now.
- The stack total row (steps up when a line completes, pulses on each step) and the drain.
- The score number, the beat, the golden replay output.
- CONFIG names and defaults. No new CONFIG value.

### Out of scope
`worth` counting up; a hold on the final value between lines; sound; anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `updateBankRows()` in `script.js` runs every frame while a batch is being eaten (called from `updateScoreDisplay()`, which the transfer loop calls after `renderSequentialWordBankBatch(batch)`).
- For each batch, `current` is the first entry with `!entry.complete`. It sets `base` to `formatBankRowNumber(current.basePoints)`, `mult` to `formatBankRowMultiplier(current.multiplier)` and `worth` to `formatBankRowNumber(current.points)`.
- When no entry is left (all lines eaten) `current` is undefined and the rows keep their last text until the drain ends.
- `sequentialWordBankEntryProgress(batch, index)` already returns each entry's eaten fraction (0 to 1) from `batch.consumedDegrees`, `entry.consumeStartDegrees` and `entry.lineDegrees`. It returns 0 or 1 for a line of zero length.
- `setBankRowPart(rows, key, text)` skips the renderer call when the text has not changed.
- In `render-webgl.js`, `rebuildScore()` lays the equation out centered on `scoreOffsetX` as `base`, ` × `, `mult`, ` = `, `worth`. Every part's width comes from its text, so a growing `base` would move the whole row.

---

## 3. Changes

### 3.1 `script.js`: `updateBankRows()`

For each batch with rows:

1. Find the index of `current` (the first entry that is not complete). Call it `currentIndex`.
2. If `current` exists:
   - `progress = sequentialWordBankEntryProgress(batch, currentIndex)`.
   - `base` text = `formatBankRowNumber(current.basePoints * progress)`.
   - Also set a new row part `baseFull` (see 3.2) to `formatBankRowNumber(current.basePoints)`.
   - `mult` and `worth` stay exactly as they are now (full values, same pulse rules).
3. If no entry is left (all lines are eaten): set `base` to the **full** `basePoints` of the last entry that was eaten, and `baseFull` to the same, so the equation that stays on screen during the drain shows the finished line's full number, not the last in-between value. Find the last entry with `batch.entries[batch.entries.length - 1]` (entries stay in the array after they complete; if it can be missing, report it instead of guessing).
4. The stack row code is unchanged.

Notes:
- There is no hold: on the frame a line completes, `current` moves to the next line and `base` goes to that line's progress (about 0). The last value seen for the finished line is one frame before full. This is intentional and imperceptible at 240 Hz. The final line is the exception (step 3 above).
- A line of zero length shows 0, then its full value once the eating passes its start.
- Use the same `formatBankRowNumber` so `bankRowsDecimals` still applies. At progress 1 the text must equal today's text exactly.

### 3.2 `render-webgl.js`: keep the row from shifting

Because `base` grows from `0.0` to for example `12.3` while the row is centered, the digits added would push the whole equation sideways (`9.9` to `10.0` adds a character). Prevent that:

- Add a new row part `baseFull` to the row handle (`parts: { base, baseFull, mult, worth, stack }`) and let `setRowPart(handle, "baseFull", text)` set it. It is never drawn.
- In `rebuildScore()`, lay the equation out as if `base` were `baseFull` wide (use `measureRun(p.baseFull || p.base, ...)` for the slot width), and draw the `base` text **right-aligned inside that slot**, so the digits next to ` × ` stay put and `×`, `mult`, `=` and `worth` never move while it counts.
- If `baseFull` is empty, behave exactly as today (use `base`).
- The glyph budget (`glyphs += ...`) already counts `p.base.length`; `baseFull` is not drawn, so it adds nothing.
- Rebuild only when a part's text changes (already the case). `base` will change almost every frame during eating; that must not allocate or upload textures (it does not today for the same reason).

### 3.3 Rules file (`docs/project_rules.txt`)

In `BANK ROWS`, after the bullet that defines the equation row, add:
`- The base in the equation row counts up from 0 to the line's full base points in step with that line's eating (the fraction of the line eaten), and resets to 0 when the next line begins to be eaten. The worth and the multiplier show their full values for the whole line. The last line's full base stays on screen while the stack drains. Display only: it never changes how points are earned, multiplied, locked or banked.`

Also add one sentence to the same section: `The base number is drawn right-aligned inside a slot as wide as its final text, so the rest of the equation does not move while it counts.`

---

## 4. Checks

Use the existing tools (`tools/replay`, `tools/measure/run.ps1`) and Firefox only through `run.ps1`'s temporary profile. Add one tool, `tools/measure/base_countup_check.js`.

1. `node --check` on every `.js` file that still exists.
2. **Golden replay:** all five configurations byte-identical to the current golden files. The golden logs the overall score text and game events, not the row text, so any change here means logic was touched; stop and report.
3. **Count-up check** (`base_countup_check.js`, through `run.ps1` with the fake clock if convenient, otherwise real time): build a stack of three lines of clearly different lengths through the game's own functions, then sample the row text of `base`, `mult`, `worth` and `stack` every frame while it is eaten. Report for each line:
   - `base` never decreases within the line, starts at or very near `0.0`, and the last sample before the line ends is within one display step (10^-decimals) of its full points.
   - At each sampled frame, `base / basePoints` equals the eaten fraction of that line within one display step.
   - `base` resets to near 0 when the next line starts.
   - After the last line, `base` equals that line's full points and stays so until the drain ends.
   - `mult`, `worth` and `stack` show exactly the same sequence of texts as before the change (record the "before" sequence with the same tool **before you edit any game file**, save it in the scratchpad, then compare after the change), and `worth` still pulses at each line end.
4. **No shifting:** read `renderer.debugScoreRuns()` each frame during the count-up and confirm the x positions of ` × `, `mult`, ` = ` and `worth` do not change by more than 0.001 px, and the right edge of `base` stays at the same x.
5. **Edge cases:** a one-line stack; a line of zero length (if you can build one); `bankRowsDecimals` 0 and 2; `chainMultiplierEnabled` false; two stacks eaten at the same time, each row pair following its own line.
6. **Cost:** run `run.ps1` (WebGL, the full stage table, two runs) and compare the eating stages (`eat-60`, `eat-full`, `after-eat-full`) with the latest recorded numbers. Report CPU and GPU. Flag any rise above about 10%.
7. **Still screen:** after the eating and the drain end, zero draws over 2 seconds.
8. Console clean at 1280 and 700 wide.
9. List anything you could not verify without looking at the screen.

### Cleanup (required, as in plan 034 section 5)
Stop every server you started and close preview tabs. Confirm no `firefox.exe` command line contains `aim_typer_033`, `%TEMP%\aim_typer_033` is gone, and nothing listens on 8765, 8766 or 8767. Never stop the user's own Firefox or any process you did not start.

### Report
Add a `## Verification` section at the end of this plan with real numbers, skipped checks and deviations.

---

## 5. For the user when you play

Eat a stack of a few lines of different lengths. Check that:
- The left number counts up smoothly with the line disappearing and resets for the next line.
- The `×`, multiplier, `=` and worth do not wiggle sideways while it counts.
- The last line's full number stays while the stack drains.
- `worth` is unchanged: it shows the full value from the start and pulses at the line end. If you want it to count up the same way, that is a small follow-up (it can reuse the same fraction).
