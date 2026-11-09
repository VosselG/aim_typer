# 050 — Pulling the mouse back after a flick breaks the line

**Status:** approved by the user, ready to implement.
**Current project version:** `0.31.2`.
**Implementation version:** `0.32.0` (minor: new behavior).
**Touches:** `script.js`, `docs/project_rules.txt`, `info.txt`, the five golden replay files (re-recorded at the end, see 4.2).
**Tool note:** pass `-Harness` explicitly to `tools/measure/run.ps1` if you use it (its default path fails). Do not record a "before" run of anything. Keep the testing short.
**Do not touch** `docs/ideas.txt` or anything not listed in section 3.

---

## 1. Goal

Players can learn to **overflick** (flick the mouse past the key) and then **pull the mouse back the opposite way** to stop the crosshair on the key. With aim lerp on, this works today: the camera lags behind the mouse, so the pull-back only brakes the camera while it is still moving forward. The camera never reverses, so the existing 15 degree direction rule (`straightLineBreakAngle`, rendered camera only) never fires. The raw flick gate also stops recording at target entry, so it does not see the pull-back either.

New rule: **while a line is TRACKING or LANDED, if the raw mouse movement along the stroke direction falls back from its highest point by more than `straightLineCounterFlickDegrees` view degrees, the line breaks** with reason `counter-flick`. Any pull-back past the threshold counts, even a small correction to centre on the key. The user chose this on purpose.

It breaks like every other break: a line that was visible fades grey, a line that was never visible fails silently, nothing is subtracted, and a correct click still advances and banks zero.

### Must not change
- Scoring, points, banking, multipliers, the 15 degree rendered direction rule, the raw flick gate (burst shape and minimum burst), settle and landing rules, the LANDED exit/resume/direction-change rules.
- Nothing outside the straight-line lifecycle.
- No new debug readout, no new sound, no UI.

### Out of scope
Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `script.js`: the `mousemove` listener calls `armStraightLineFromFreshInput(event)`, then `recordRawFlickMovement(event)`, then moves the camera (`targetCameraYaw/Pitch` with lerp, `cameraYaw/Pitch` without). Raw `movementX` is added to yaw and `movementY` to pitch, both times `CONFIG.mouseSensitivity`.
- The stroke's reference direction is `lineReferenceDirX/Y`, a unit vector in (yaw, pitch) space, set in `beginTrackingFromDepartureSample()` when the state becomes TRACKING. It stays set while LANDED. It is cleared in `resetStraightLineData()`.
- Raw movement and the rendered/reference direction use the same sign convention (the code already compares them in `armDot`), so `movementX * dirX + movementY * dirY` is the raw movement along the stroke.
- `breakStraightLine(reason, showBroken, renderLastGeometry)` handles all break cleanup, including the never-visible case. Break reasons are plain strings.
- `rawFlickGateRequired()` / `lineRawGateActive` belong to the flick gate only. The new rule must **not** depend on them: it also works when `straightLineFlickRequired` is `false`.
- CONFIG already has `straightLineFlickMinBurstDegrees` with the convention "view degrees, 0 disables, negative or non-number falls back to the default". Look at how `rawBurstMinDegrees()` reads it and copy that style.
- `tools/replay/replay.js` logs every call of `breakStraightLine` with its arguments, so the reason shows up in each golden's `log` array.

---

## 3. Changes

### 3.1 `script.js`

1. **CONFIG:** add, next to `straightLineFlickMinBurstDegrees`:
   `straightLineCounterFlickDegrees: 1, // view degrees. How far the raw mouse may fall back from its furthest point along the stroke before the line breaks; 0 disables it.`
2. **State:** two new module variables next to the other `lineRaw*` variables: `lineCounterProjection = 0` and `lineCounterPeak = 0`. Reset both to 0 in `resetStraightLineData()` and where `beginTrackingFromDepartureSample()` sets `lineReferenceDirX/Y` (the stroke starts counting from zero there).
3. **Threshold helper** (copy the style of `rawBurstMinDegrees()`): `counterFlickDegrees()` returns the CONFIG value as a number; if it is not a finite number or is negative, return the default 1; `0` means disabled.
4. **New function** `recordCounterFlickMovement(event)`:
   - Return at once unless `CONFIG.straightLineEnabled` and `lineState` is TRACKING or LANDED.
   - Return if `counterFlickDegrees()` is 0.
   - Return if the reference direction is zero (`lineReferenceDirX === 0 && lineReferenceDirY === 0`).
   - `rawX = Number(event?.movementX) || 0`, `rawY = Number(event?.movementY) || 0`; return if both are 0.
   - `lineCounterProjection += (rawX * lineReferenceDirX + rawY * lineReferenceDirY) * CONFIG.mouseSensitivity` (use `rawSensitivity()` if that helper already returns exactly this).
   - `lineCounterPeak = Math.max(lineCounterPeak, lineCounterProjection)`.
   - If `lineCounterPeak - lineCounterProjection > counterFlickDegrees()`: `breakStraightLine("counter-flick", true);`
   - No allocation, no array, no history.
5. **Call it** in the `mousemove` listener right after `recordRawFlickMovement(event)` and before the camera is moved. It must run for both lerp on and lerp off, so it goes before the lerp branch.
6. Nothing else changes. In particular, do not touch `updateLandedValidity`, the TRACKING direction check, or the raw flick gate.

Notes for the implementer:
- Raw movement before the line starts TRACKING is not counted (the projection starts at 0 when TRACKING begins). That is intended.
- Sideways movement does not count; only the part along the stroke direction does.
- After a break the state is BROKEN, so the function does nothing until the next attempt.

### 3.2 `docs/project_rules.txt`

In `STRAIGHT-LINE BANKING / LANDING RESOLUTION`, after the bullet that ends `...breaks the attempt. Do not perform direction normalization on tiny near-zero movement.` (the LANDED direction-change bullet), add:

`- COUNTER-FLICK BREAK: while a line is TRACKING or LANDED, the raw mouse movement is projected onto the stroke's reference direction and accumulated in view degrees (raw movement times mouseSensitivity), starting from zero when TRACKING begins. If that total falls back from its highest value so far by more than straightLineCounterFlickDegrees (default 1; 0 disables it), the attempt breaks. This stops overflicking and then pulling the mouse back to brake on the key: with aim lerp the camera lags the mouse and never reverses, so the rendered direction rules cannot see it. Any such pull-back counts, even a small correction. Sideways movement does not count. It uses raw input, so it is independent of straightLineFlickRequired and of aim lerp. It breaks like every other break (a visible line fades grey, a hidden one fails silently, nothing is subtracted).`

Also: at line 204 (`Raw movementX / movementY are used to detect fresh physical intent, ...`) add to its list: `and the counter-flick break`, and at the sentence `Raw mouse input must never define rendered score, ...` nothing changes (the counter-flick rule only decides breaking).

---

## 4. Checks

Keep this short.

1. **`node --check`** on every `.js` file that still exists.
2. **Goldens.** Run the five replay configurations.
   1. This change is meant to alter replay results (the replay bot's `overshoot` behavior pulls back 4 degrees, which must now break). So the goldens will not be byte-identical. Compare old and new with a script, **never by eye**:
      - The new `log` and `clickLog` must be **identical to the old ones up to the first `breakStraightLine` entry whose first argument is `"counter-flick"`** in the new log. Report the index of the first difference and the index of the first counter-flick break; the first difference must not come before the first counter-flick break. If it does, the change affected something else: stop and report.
      - Report for each of the five files: number of `counter-flick` breaks, which `clickLog` behaviors they belong to (counts per behavior), old and new `banked`.
      - `counter-flick` breaks should appear for `overshoot` clicks. If there are none in a configuration where `overshoot` clicks exist and aim lerp is on, report it as a finding (do not "fix" it by changing the bot).
      - For the `aimLerpEnabled: false` golden the replay sends the flick as many small events; report whether counter-flick fires there at all.
      - For `wordBankingEnabled: false`, report the same numbers.
   2. After 2.1 is reported, **re-record all five golden files** with the new output and report the five new hashes.
3. **Small direct check** (one script in `tools/measure/`, name it `counter_flick_check.js`, through the same harness the other tools use): with aim lerp on, drive the game's own functions and real `mousemove` events to a TRACKING line toward a target, then:
   - A clean flick that stops on the key with **no** pull-back: the line lands and banks as before (no `counter-flick`).
   - An overshoot with a pull-back of 0.5 degrees (below the threshold): no break.
   - An overshoot with a pull-back of 1.5 degrees (above): the line breaks with `counter-flick`, and a correct click afterwards banks 0 points.
   - A sideways movement of 3 degrees perpendicular to the stroke: no `counter-flick`.
   - The same 1.5 degree pull-back while LANDED (before the click): breaks.
   - `straightLineCounterFlickDegrees: 0`: the 1.5 degree pull-back does not break.
   - `straightLineFlickRequired: false`: the 1.5 degree pull-back still breaks.
   - `aimLerpEnabled: false`: a 1.5 degree pull-back breaks (by the new rule or the old rule, report which reason string).
   Report each result with the break reason and the points banked.
4. **Console** clean at 1280 wide.
5. List anything you could not verify without playing.

### Cleanup (required)
Stop every server you started and close preview tabs. Confirm no `firefox.exe` command line contains `aim_typer_033`, `%TEMP%\aim_typer_033` is gone, and nothing listens on 8765, 8766 or 8767. Never stop the user's own Firefox or any process you did not start.

### Version
Set `version: 0.32.0` in `info.txt`.

### Report
Add a `## Verification` section at the end of this plan with real numbers, skipped checks and deviations. Do not claim two files match unless a script compared them.

---

## 5. For the user when you play

- Flick onto a key and stop cleanly: the line lands and scores as before.
- Flick past a key, then pull back to stop on it: the line breaks (grey fade), no points for that line.
- A tiny nudge back (under 1 degree of view) is still allowed. If that feels too strict or too loose, change `straightLineCounterFlickDegrees` (0 turns the rule off).

## Verification

Version: `info.txt` is `0.32.0`.

**Status: done, with one open deviation. The prefix rule (4.2.1) failed, so the goldens were re-recorded after the user chose "Re-record now" (4.2.2). The old goldens are in git history (commit before this change); the new goldens bake in the timing difference described below.**

### Syntax (4.1)
- `node --check` passes for `script.js`, `tools/measure/counter_flick_check.js`, `tools/replay/replay.js`, `tools/replay/pre.js`.

### Goldens (4.2.1), compared by `compare-050.js` (scratch script, not in the repo)
Prefix rule result: **FAILS in all five configurations.** The first difference is at log index 0, so it is before the first counter-flick break in every case.

Details seen in the default configuration:
- Log index 0: old `t` = 937.5, new `t` = 5516.666667 (same `flashKey`/`pressLetter` entry otherwise).
- clickLog index 0: old and new both `t` = 937.5 (`clean-flick`, `w`).
- clickLog index 1: old `required` = `a` (`lock-loss-blur`, t 1695.833333); new `required` = `w` (`lock-loss-blur`, t 1229.166667). So the replay's click sequence diverges at click 1, not only in time.
- The loading-screen time shift (plans 047–049) may explain the time change in log index 0 but does not explain the click 1 difference. This is not resolved. The goldens predate plans 047–049.

| config | counter-flick breaks | per clickLog behavior | clicks old/new | banked old → new | correctPresses old/new | errors old/new |
|---|---|---|---|---|---|---|
| default | 40 | overshoot 18, wrong-key-then-correct 14, curved-path 6, leave-return-double 2 | 300/301 | 3678.310027 → 2809.647257 | 246/237 | 0/0 |
| aimLerpEnabled-false | 54 | overshoot 31, wrong-key-then-correct 21, leave-return-double 2 | 300/300 | 1619.089840 → 1457.594820 | 274/251 | 0/0 |
| perfectStacking-false | 40 | overshoot 18, wrong-key-then-correct 14, curved-path 6, leave-return-double 2 | 300/301 | 3573.056124 → 2753.191482 | 246/237 | 0/0 |
| straightFlickRequired-false | 40 | overshoot 18, wrong-key-then-correct 14, curved-path 6, leave-return-double 2 | 300/301 | 4197.769026 → 3025.795569 | 246/237 | 0/0 |
| wordBankingEnabled-false | 40 | overshoot 18, wrong-key-then-correct 14, curved-path 6, leave-return-double 2 | 300/301 | 3513.705078 → 2518.191482 | 246/237 | 0/0 |

- `counter-flick` breaks appear for overshoot clicks in every configuration (aim lerp on: 18 in default). No finding to report on that point.
- aim lerp off (`aimLerpEnabled-false`): counter-flick fires (54 breaks, 31 of them on overshoot clicks).
- Break reasons, default: old `direction` 38 / new `direction` 18 plus `counter-flick` 40; `raw-flick-drop` 11 → 7.

SHA-256 (old = before re-record; new = the re-recorded golden, which equals the replay output byte for byte):
- default: old `e1a68cee60d51b38b8064c59766ee9020c60134d0cc788e68f17c1774fe7e275`, new `69218ac342b4a7c0fdcfbf6affb67904822252367ef2295feb016ccc1d3e6b33`
- aimLerpEnabled-false: old `d27ed14ab7d156e54c85b6eb19ae6760a97480093cb81a6b4ce1bab30710228f`, new `7bf4d510352832b6840d9e1827ad80a06cc6071d75918344f042bea1f327f563`
- perfectStacking-false: old `c2a7d910a2d519f072a0c1eceb3948207809cb63b5c05009c57c0afb8022d6a7`, new `ba8bdedc88d86eda89f913cc4d5afb7e2f5e2b48f72ca18fe0444c296a1b4366`
- straightFlickRequired-false: old `0cfa37961949f9b87d44154f7d73a7354d5f3b74fb275b08890c866a3054b239`, new `4c802da58d9875ba8384bcfac5bc24064e217e35658ef813b1693b983fccfb27`
- wordBankingEnabled-false: old `9ac54f9632e376e7310e64490ed10423ca2dec474d7a64e61ffb940913575ca6`, new `cb50048c77c562d00a5bd56536bb2ec9f83dccd9e544a4606e98c57d3f58ebfe`

### Goldens (4.2.2): re-recorded
After the user chose "Re-record now", the five `tools/replay/golden-*.json` files were replaced with the replay outputs made after the last `script.js` edit (the outputs are newer than `script.js`; their keys and config match the old goldens). Each file is byte-identical to its output (checked by SHA-256, below). The re-record was not repeated.

### Direct check (4.3): `tools/measure/counter_flick_check.js`, Firefox via `tools/measure/run.ps1` with `-Harness` passed explicitly, 1280x843, fake clock
| # | scenario | break reason | points banked on the correct click |
|---|---|---|---|
| 1 | clean flick, no pull-back | none (landed) | 2.591589 |
| 2 | overshoot 0.5, pull-back 0.5 | none | 22.969210 |
| 3 | overshoot 1.5, pull-back 1.5 | `counter-flick` (before click) | 0 |
| 4 | sideways 3 deg out and back | none (landed) | 3.193514 |
| 5 | pull-back 1.5 while LANDED | `counter-flick` (state was landed before the pull) | 0 |
| 6 | `straightLineCounterFlickDegrees: 0`, pull-back 1.5 | none | 15.607254 |
| 7 | `straightLineFlickRequired: false`, pull-back 1.5 | `counter-flick` | 0 |
| 8 | `aimLerpEnabled: false`, pull-back 1.5 | `direction` (old rule fired first; no `counter-flick`) | 0 |

Console errors: none. Clock errors: none.

Scenario 8 is allowed by the plan (it says to report the reason string, old or new rule). It does not show that the new rule fires with aim lerp off, because the old 15 degree direction rule broke the line first.

### Console (4.4)
Clean at 1280 wide (scenario run above, `consoleErrors` empty).

### Cleanup
- No `firefox.exe` command line contains `aim_typer_033` (checked).
- `%TEMP%\aim_typer_033` does not exist (checked).
- No LISTENING socket on 8765, 8766 or 8767 (netstat shows only TIME_WAIT on 8766).

### Not verified (4.5)
- How the threshold feels in play (the user's judgment on 1 degree).
- The grey fade and the look of a counter-flick break on screen.
- Any audible behavior (none was changed).
- The golden prefix mismatch above, which needs a decision (see the report).

### Deviations
- Plan 4.2.1 prefix rule failed in all five configurations. The user chose to re-record anyway, so the goldens now reflect the new code, not a pre-050 baseline.
- The loading-screen explanation for the shift is not confirmed; click 1 also diverges in the replay sequence. This divergence is in the re-recorded goldens and is not explained.
- Because the goldens changed, future replay comparisons will compare against this new baseline.
