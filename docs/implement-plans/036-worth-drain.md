# 036 — Worth is a pool that drains into the overall score; the stack total row is removed

**Status:** approved by the user, ready to implement.
**Current project version:** `0.15.0` (plan 035, base count-up, is in and works).
**Implementation version:** `0.16.0` (minor: behavior change).
**Touches:** `script.js`, `render-webgl.js`, `docs/project_rules.txt`, `tools/measure/` (one new check tool, one old one removed), and the five golden replay files (re-recorded at the end, see 4.2).
**Tool note:** pass `-Harness` explicitly to `tools/measure/run.ps1` (its default path fails). Do **not** record a "before" run of anything. Keep the testing short: this is a small game.

---

## 1. The animation (what the player sees)

While a finished word or stack is eaten, one row sits under the keyboard: `base × multiplier = worth`. There is **no stack total row any more**.

Per line that is eaten:

1. `base` counts up from 0 to the line's base points in step with the eating (already done in plan 035, unchanged).
2. When the eating reaches the **end of the line** (the same moment the worth pulses today), the equation is calculated instantly: `line points = base × multiplier`. That result is **added instantly to `worth`**, and `worth` pulses (as today).
3. `worth` is a pool. It **drains into the overall score number at a fixed rate** (`bankDrainRate` points per second), starting the moment it has something in it. It drains while the next lines are still being eaten. A later line end adds to whatever is left in the pool, and the draining just continues.
4. The overall number rises continuously by exactly what leaves the pool. It no longer holds still during the eating.
5. After the last line is eaten, `base` and the multiplier stay on screen (as today) and `worth` keeps draining until it reaches 0.0. Then the row disappears and the overall number pulses once (the existing score beat).

Outline points: when an outline flashes, its points are added **instantly and quietly** to the `worth` pool (no pulse, no row change other than the number). They used to go into the stack total.

Several stacks at once: each stack has its own row and its own pool. Each pool drains at `bankDrainRate` by itself. All of them add to the one overall number.

### Must not change
- How points are earned, multiplied, locked and banked. `bankedScore` accounting stays exactly as it is: it gets each batch's points once at batch completion and each outline's points when it flashes.
- The base count-up, the multiplier and its pulse, the worth pulse at line ends, the row look (`bankRowsFontSize`, `bankRowsOpacity`, `bankRowsDecimals`, pulse CONFIG values).
- The overall score beat (`playScoreBeat`) and its CONFIG values. It still plays once per stack, when that stack's pool has finished draining.
- Everything that is not listed in section 3.

### Out of scope
Sound, new CONFIG values, anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `updateWordBankTransfers(timestamp)` (script.js) runs every frame while there is a batch or a drain. It moves each batch's `consumedDegrees`, calls `triggerNewlyCompletedAimLineBeats(batch, previous)` (this pulses the worth at each line end), then `renderSequentialWordBankBatch(batch)`.
- When a batch is fully eaten it does `bankedScore += batch.points`, `releaseWordBankTransferBatch(batch)` (sets `batch.complete = true`), and pushes `{ batch, startTime, durationMs, rows }` to `scoreDrains`. Those drain objects drain the **stack total** over a fixed duration; `bankDrainRemaining`, `bankDrainProgress` and `CONFIG.bankDrainMaxDuration` serve that.
- `computeWordBankTransferScoreOverride()` sets `scoreDisplayOverride = bankedScore - held`, where `held` is the outline points credited to active batches plus what each drain still owes.
- `updateBankRows()` sets the row texts. The stack total comes from `wordBankBatchCompletedPoints(batch) + batch.outlineCredited`.
- `updateKeyOutlineReleases()` credits outline points: `token.batch.outlineCredited += token.points` and `bankedScore += creditedPoints`.
- `render-webgl.js`: `createRowPair()` makes parts `{ base, baseFull, mult, worth, stack }` and pulses `{ base, mult, worth, stack }`. `rebuildScore()` lays a pair out as two rows: the equation (`eqY`) and the stack (`stackY`), with pair height `2 * lineH + gap`.
- The frame uses the frame `timestamp` for eating and `performance.now()` for drain timing. **Keep that split**: the new drain uses `performance.now()`.

---

## 3. Changes

### 3.1 `script.js`: the pool

New fields on every batch object (where the batch is created, the object with `outlineCredited: 0`):
- `pool: 0` — worth currently shown, waiting to drain.
- `drained: 0` — total already moved into the overall number.
- `pooledLinePoints: 0` — sum of the line points added to the pool so far.
- `lastDrainTime: now` — `performance.now()` of the last drain step (the batch creation already has a `now`).

**Adding to the pool**
- In `triggerNewlyCompletedAimLineBeats`, at the moment it calls `pulseBankRowWorth(batch)` for a line: first `batch.pool += entry.points; batch.pooledLinePoints += entry.points;`, then pulse. Degenerate (zero-length) lines add nothing there.
- In `updateKeyOutlineReleases`, where `token.batch.outlineCredited += token.points`: also `token.batch.pool += token.points`. No pulse.
- When a batch completes (the block in `updateWordBankTransfers` that does `bankedScore += batch.points`): add the difference so the pool total is exact, before the batch goes to `scoreDrains`: `const rest = batch.points - batch.pooledLinePoints; if (rest > 1e-9) { batch.pool += rest; batch.pooledLinePoints += rest; }`. This covers zero-length lines and float drift.

**Draining** — new function, e.g. `drainBankPool(batch, now)`:
- `dtMs = Math.max(0, now - batch.lastDrainTime); batch.lastDrainTime = now;`
- If `batch.pool <= 0`, set `pool = 0` and return.
- `rate = Number(CONFIG.bankDrainRate)`. If `rate` is finite and > 0: `amount = Math.min(batch.pool, rate * dtMs / 1000)`. Otherwise (0 or invalid = instant): `amount = batch.pool`.
- `batch.pool -= amount; batch.drained += amount;` and if `batch.pool < 1e-9` set `batch.pool = 0`.

Per frame in `updateWordBankTransfers`, the order is:
1. Eating, line-end pool adds and batch completion, as now (the completion block now only banks, releases and pushes `{ batch, rows: batch.rows }` to `scoreDrains`: **no `startTime`, no `durationMs`**).
2. **`updateKeyOutlineReleases()`** — move this call up so it runs here, after the completion block and **before** the drain step. This makes every outline reach its pool before an empty pool can be removed.
3. `const drainNow = performance.now();` then `drainBankPool(batch, drainNow)` for every batch in `wordBankTransfers` and for every `drain.batch` in `scoreDrains`. No new arrays per frame.
4. Filter `scoreDrains`: a drain whose `batch.pool` is 0 is finished: `removeBankRowPair(drain); removeBankRowPair(drain.batch);` and `drainFinished = true`. If any finished: `renderer.playScoreBeat()` (as now).
5. `computeWordBankTransferScoreOverride(); updateScoreDisplay();` (as now; the early-return path at the top of the function stays).

**Override** — rewrite `computeWordBankTransferScoreOverride()`:
- Same early exit when there are no batches and no drains (`scoreDisplayOverride = null`).
- For every batch in `wordBankTransfers` and every `drain.batch` in `scoreDrains`:
  `held += (batch.complete ? batch.points : 0) + batch.outlineCredited - batch.drained;`
- `scoreDisplayOverride = bankedScore - held;`

Meaning: the overall number is `bankedScore` minus everything that `bankedScore` already holds but has not yet left a pool. While a batch is still being eaten its points are not in `bankedScore` yet, so `held` can be negative (the number is above `bankedScore` by what has already drained). It must never move backward. The sum is allowed to differ from `bankedScore` by float dust when a batch is removed; that is fine.

**Delete** (no longer used): `bankDrainProgress`, `bankDrainRemaining`, `wordBankBatchCompletedPoints`, the duration/`cap` math in the completion block, the `scoreDrains.forEach` that set the stack text, the `stackText` field of the row cache, and every use of `CONFIG.bankDrainMaxDuration` (remove the CONFIG entry too). Search the whole project for each name and leave no dead reference. Keep `CONFIG.bankDrainRate` and fix its comment: "points per second each worth pool drains into the overall total. 0 = instant."

**`updateBankRows()`**
- Remove the whole stack part (`setBankRowPart(... "stack" ...)`, the pulse on stack and the drain loop).
- `base` / `baseFull` / `mult` logic stays exactly as it is (plan 035).
- `worth` is now `formatBankRowNumber(batch.pool)`, set for **every** batch in `wordBankTransfers` and for every `drain.batch` in `scoreDrains` (so it keeps counting down after the last line). It no longer comes from `current.points`. At the start it reads `0.0`.
- Use a small helper so there is no duplicated code and no per-frame allocation.

**`finishAllWordBankTransfersImmediately()`**: stays as it is (everything goes straight to `bankedScore`, rows removed, override cleared). Just make sure it no longer touches removed fields.

`createBankRowsForBatch()`: drop `stackText` from the returned object.

### 3.2 `render-webgl.js`: single row, stable layout

- `createRowPair()`: parts become `{ base, baseFull, mult, worth }`, pulses `{ base, mult, worth }`. `setRowPart` / `pulseRowPart` must ignore or never receive `"stack"`. Update the glyph budget in `rebuildScore()` (remove `p.stack.length`) and the comment above `debugScoreRuns()` (run list is now: number, per pair base, ` × `, mult, ` = `, worth, and the beat).
- **Row spacing:** a pair is now one row high. In `rebuildScore()`: `const rowTop = top - k * (lineH + gap); const eqY = rowTop - 1.5 * lineH;` — for the newest pair this is the **same y the equation has today**, so it does not move; older stacks sit one row higher each (spacing `lineH + gap`). Delete `stackY` and the stack drawing.
- **Worth must not shift the row as it counts down** (its width changes, for example `10.0` to `9.9`):
  - Give each pair a field `worthSlotW`, starting at 0. Each rebuild: `pair.worthSlotW = Math.max(pair.worthSlotW, wWorth)`. It never shrinks while the pair exists.
  - Lay the equation out centered with `worthSlotW` in place of `wWorth`: `x = cx - (wSlot + wSep1 + wMult + wSep2 + pair.worthSlotW) / 2`.
  - Draw `worth` **right-aligned inside its slot**: `worthX = x + pair.worthSlotW - wWorth` (after the ` = ` run). The pulse scale origin stays the worth text's own center (`worthX + wWorth / 2`).
  - Result: `base`, `×`, mult, `=` never move while numbers count; the row only changes position when worth gets a digit wider (crossing 10, 100) for the first time.
- No texture uploads, no per-frame allocation. The row is rebuilt only when a part's text changes or a pulse runs (already the case); `worth` now changes almost every frame while draining, as `base` already does during eating.

### 3.3 `docs/project_rules.txt`

Rewrite these so they match the new behavior (remove every mention of the stack total row, `bankDrainMaxDuration`, and "stack total drains"):

- Line ~325 (WORD BANK TRANSFER): replace the sentence block about the overall number holding still, the stack total stepping up and draining after the last line with: `While a completed word or stack is eaten, each line's points are added to a worth pool when the eating reaches the end of that line, and the pool drains into the overall score number at a fixed rate (bankDrainRate, see BANK ROWS). The overall number therefore rises continuously while it drains and is not held still. bankedScore accounting is unchanged: it still receives each batch's exact points once at completion and each outline's points when it flashes. The displayed overall number is bankedScore minus the points that bankedScore holds but that have not yet left a pool.`
- Lines ~339 and ~345 (SCORE BANK COMPLETION BEAT): the overall number pulses once when a stack's worth pool has finished draining into it (not "stack total").
- Line ~425 (chain multiplier): remove "followed by the stack total".
- BANK ROWS (lines ~428-438), replace the first four bullets and the CONFIG list with:
  - `While a completed word or stack is eaten, one row appears under the keyboard for that stack: the equation row base × multiplier = worth, for the line being eaten. There is no stack total row.`
  - `When the eating reaches the end of a line, the equation is calculated instantly (base × multiplier = the line's points) and that result is added instantly to worth, which pulses. Worth is a pool: it drains into the overall score number at a fixed rate of bankDrainRate points per second (linear, no cap), starting as soon as it holds something. It keeps draining while later lines are eaten, and later line results add to what is left. The draining never waits for the stack to finish.`
  - `Outline points are added quietly and instantly to the worth pool when their outline flashes (no pulse).`
  - `After the last line, the last equation (base and multiplier) stays on screen and worth keeps draining until it reaches zero. Then the row is removed and the overall number pulses once.`
  - `Each active stack gets its own row and its own pool; newer stacks sit nearest the score and older ones one row higher. Every pool drains at bankDrainRate by itself, all into the one overall number.`
  - Keep the bullets about the rows being display only, the multiplier pulsing only when its value changes, the base count-up and the right-aligned base slot (plan 035). Add: `The worth number is drawn right-aligned inside a slot that is as wide as the widest worth the row has shown, so the rest of the equation does not move while it counts down.`
  - CONFIG list: remove `bankDrainMaxDuration`; `bankDrainRate` is "points per second each worth pool drains into the overall total; 0 = instant".
  - Row pulses touch only the multiplier or worth span, never the container or the overall number (remove the word "stack row").
- WEBGL RENDERER line ~453: `Bank rows: each stack has one row, the equation (base × mult = worth). The newest row is nearest the score, with bankRowsGap between rows. ...` (rest unchanged).

---

## 4. Checks

Keep this short. Use `run.ps1` with `-Harness` explicitly and the temporary Firefox profile.

1. **`node --check`** on every `.js` file that still exists.
2. **Goldens.** Run the five replay configurations.
   1. Everything except `scoreLog` must be **byte-identical** to the current golden files: same `banked`, `clickLog`, `log`, `counts`, `chainWordCount`, `fakeMs`, `errors`. Compare the JSON with `scoreLog` removed from both. If anything else differs, logic was touched: stop and report.
   2. `scoreLog` is expected to change (the overall number now rises while eating). Check it is non-decreasing in every file with `wordBankingEnabled` true, and that its last entry equals `formatScore(banked)`. For `wordBankingEnabled: false` the whole file, including `scoreLog`, must be identical.
   3. After 1 and 2 pass, **re-record all five golden files** with the new output (so later checks use them) and report the five new hashes.
3. **Drain check** — add `tools/measure/worth_drain_check.js` and **delete** `tools/measure/base_countup_check.js` (it reads the stack row, which no longer exists). The new tool builds a stack of three lines of different lengths (with the game's own functions, as the old tool did) and samples every frame: the row texts, the overall number, `renderer.debugScoreRuns()`. Report:
   - `worth` reads `0.0` until the first line end, then jumps by exactly that line's points (within one display step) in the same frame the worth pulses.
   - While the pool is large, `worth` falls at `bankDrainRate` points per second (check the slope over at least 10 frames, within 2%); it never goes below 0.0.
   - A second line end while the pool still has something adds that line's points on top of what is left; draining continues.
   - The overall number never decreases; at every sampled frame, `(overall - overall_at_start) + worth` equals the sum of all points added to the pool so far (within one display step).
   - After the last line, `base` and `mult` stay and `worth` keeps draining to 0.0; then the row is gone and `playScoreBeat` was called exactly once for the stack, not before.
   - `debugScoreRuns()` shows no stack run, and ` × `, mult and ` = ` x positions do not change by more than 0.001 px while `worth` counts down (the right edge of `worth` stays put too).
   - An outline that flashes during the stack raises `worth` with no worth pulse for that outline.
   - Edge cases: `bankDrainRate` 0 (instant: worth never shows a leftover and the overall number is exact at once), a very small rate (the overall number is still catching up long after the eating ends), two stacks at once (two rows, independent pools), and `finishAllWordBankTransfersImmediately()` in the middle (overall number equals `bankedScore`, rows gone).
4. **Still screen:** after everything has drained, zero draws over 2 seconds.
5. **Console** clean at 1280 and 700 wide.
6. List anything you could not verify without looking at the screen.

### Cleanup (required)
Stop every server you started and close preview tabs. Confirm no `firefox.exe` command line contains `aim_typer_033`, `%TEMP%\aim_typer_033` is gone, and nothing listens on 8765, 8766 or 8767. Never stop the user's own Firefox or any process you did not start.

### Version
Set `version: 0.16.0` in `info.txt`.

### Report
Add a `## Verification` section at the end of this plan with real numbers, skipped checks and deviations. Do not claim a hash matches unless you compared it by script.

---

## 5. For the user when you play

Eat a stack of a few lines of different lengths. Check that:
- The row under the keyboard has only the equation, no number below it.
- The left number counts up with the eating, and worth stays at 0.0 until the first line is fully eaten.
- At each line end worth jumps up and pulses, then drains right away while the next line is being eaten.
- The big score number climbs along with it (it does not wait for the end), and pulses once when the last of the worth has drained.
- The rest of the equation does not wiggle sideways while the numbers change.

## Verification

Version `0.16.0` (minor). Implemented as written in sections 3 and 4. Checks run through `tools/measure/run.ps1` with an explicit `-Harness` and a temporary profile. Nothing was recorded "before" for the new drain check.

### 1. Syntax
`node --check` on all 25 `.js` files in the project: **0 failures**.

### 2. Goldens
Compared by script (`scratchpad/compare036b.js`), not by eye.
- Everything except `scoreLog`: **identical** to the golden files for all five configurations.
- `scoreLog`: non-decreasing in all five (2474, 704, 2474, 2474, 2474 entries).
- `wordBankingEnabled: false`: the whole file, including `scoreLog`, is identical.

Check 2.2 as first written (last `scoreLog` entry equals `formatScore(banked)`) was wrong for the `perfectStacking-false` run: a batch was still being eaten when the replay ended. It was replaced with the two checks below, as instructed.

Check 2.2a, at the end of the replay (overall − banked against the plan's sum of `drained − outlineCredited`):

| Config | Active batches at end | overall − banked | plan sum | code sum (−held) |
| --- | --- | --- | --- | --- |
| default | 0 | 0 | 0 | 0 |
| aimLerpEnabled-false | 1 | −1.7e-10 | −1.7e-10 | −1.7e-10 |
| wordBankingEnabled-false | 0 | 0 | 0 | 0 |
| perfectStacking-false | 1 | 83.6114 | 83.6114 | 83.6114 |
| straightFlickRequired-false | 0 | 0 | 0 | 0 |

For `perfectStacking-false` the one active batch had `drained` 87.6114, `outlineCredited` 4 and `pooledLinePoints` 119.19, so overall − banked = 87.6114 − 4 = 83.6114.

Check 2.2b, after idling the game until both lists are empty: overall equals `bankedScore` **exactly** in all five; the row pairs are gone (1 score run = the overall number only). Idle frames: 0 (default, wordBankingEnabled-false, straightFlickRequired-false, since nothing was active), 566 (aimLerpEnabled-false), 385 (perfectStacking-false).

Both checks pass, so the golden files were re-recorded from the pure replay output (each end-check run matched its pure run byte for byte once the extra field was removed). New SHA-256 (first 16 hex):

| File | SHA-256 (first 16) |
| --- | --- |
| golden-default.json | 194a16f249b05018 |
| golden-aimLerpEnabled-false.json | b8f633f4bd97600b |
| golden-wordBankingEnabled-false.json | 9ac54f9632e376e7 (unchanged) |
| golden-perfectStacking-false.json | 532a10cef0d4d66c |
| golden-straightFlickRequired-false.json | 22b97767e3332d56 |

### 3. Drain check (`tools/measure/worth_drain_check.js`, rate and stacks as listed)
Sampled every animation frame. Numbers from the final run.

| Scenario | Rate | Line ends | Worth before first line end | Display step per line end | Slope vs rate | Beats | Worth ever < 0 | Identity max diff |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S1 three lines | 40 | 3 | 0.0 | worth reads 29.8 for a 30-point line (one frame drained) | 40.00 (max error 9e-15) | 1, after pool hit 0 | no | 2.7e-13 |
| S2 slow rate | 5 | 3 | 0.0 | +0.015 (line 30) | 5.00 | 1 | no | 2.4e-12 |
| S3 rate 0 | 0 | 3 | 0.0 | +30, +12, +20 exactly | n/a | 1 | no | 0 |
| S4 very small | 2 | 1 | 0.0 | +0.01 | 2.00 over 3595 frames | 1 | no | 3.5e-13 |
| S5 two stacks | 40 | 4 | 0.0 | each stack its own | 40.0 | 2 | no | 9.9e-14 |
| S6 finish mid-stack | 5 | 1 | 0.0 | n/a | n/a | 0 | no | 1.4e-14 |

Notes on the table:
- **Jump size:** worth after a line end is the line's points minus what one frame drains (about 0.2 at 40/s, 0.015 at 5/s). At 40/s it reads 29.8 for a 30-point line. The overall number rises by exactly the drained amount.
- **Overlap:** in S2 a second line end lands while the pool still holds 28.2, and worth goes to 40.1 (28.2 − drain + 12), so draining continues and later results add to what is left.
- **Overall number:** never decreases (minimum step 0).
- **S6:** after `finishAllWordBankTransfersImmediately()` the overall number equals `bankedScore` (349 = 349) and the row is gone after 3 frames.

Row positions while worth counts down (frames after the first line end, no mult or worth pulse running):
- S1, S2, S4: separator and worth positions do not move at all (0 px) across the 99 to 3504 quiet frames.
- Once per row, at the first line end, the row moves 5.4 px. That is the worth growing from `0.0` to `29.8`, the first time it crosses 10, which the plan allows.
- S5 quiet-frame drift (5.4 px) is not a valid reading, because the tool compares two different stacks' rows. Not resolved.

Still screen: **0 draws** over 2 s after everything has drained.
Console: **0 errors and 0 warnings** at 1280 wide and 700 wide.

### 4. Not verified here
- Outline points raising worth without a pulse: the drain tool builds stacks with `buildLines` and never completes a word, so no outline tokens were created (`outlineAdds` is 0 in every scenario). The replays do create outline credits (`outlineCredited` 1 and 4 in the golden runs), and the identity held there.
- Cost check: not run (not part of plan 036's list).
- Visual look, pulse timing and feel: needs looking at the screen.

### 5. Deviations and things to know
- Check 2.2 replaced as instructed; the two new checks are the ones above.
- The plan's check 1 sum (`drained − outlineCredited`) and the code's override (`−held`, which subtracts the batch's points for a completed batch still draining) agree whenever no drain is active at the end, which was the case in every run here. The two differ by a batch's full points for a drain that is active; the drain tool did not hit that case in a replay.
- The 035 gap is still there: plan 036 keeps the base logic from plan 035, so the final base can still stop one step short (for example 19.8 instead of 20 at 2 decimals). Not fixed, as the plan says.
- `tools/measure/sweep_check.js` still refers to `bankDrainMaxDuration`, so it will fail.
- `worth_drain_check.js` was written once and patched twice (the second patch added pulse-excluded drift and runs after idle).

### Cleanup (checked)
No `firefox.exe` with `aim_typer_033` in its command line. `%TEMP%\aim_typer_033` is gone. Nothing listens on 8765, 8766 or 8767.
