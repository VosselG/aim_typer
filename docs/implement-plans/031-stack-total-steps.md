# 031 — Stack total steps up per line (experiment)

**Status:** implemented in `0.12.0`. See the verification section at the end.
**Current project version:** `0.11.0`.
**Implementation version:** `0.12.0` — visible behavior change (how the stack total moves), so a minor bump per `CLAUDE.md`.
**Builds on:** plans 028–030 (bank equation rows, drain by rate, targeted pulses).

This is an **experiment**: the user wants to see how it looks and may revert it. Keep it small and easy to undo. Change nothing else.

---

## 1. What the user asked for

The middle number in the rows (the **stack total**) currently climbs smoothly while a line is eaten. Instead it should **hold still during a line and step up, with a pulse, when the eating reaches the end of that line**, adding that line's worth. The `= worth` number in the equation row already pulses at that moment, so the worth appears to flow into the stack total.

Everything else stays exactly as it is.

---

## 2. Source-of-truth audit (current code, `0.11.0`)

- `updateBankRows()` sets the stack row of each active stack to `formatBankRowNumber(wordBankBatchPartialPoints(batch) + batch.outlineCredited)`. `wordBankBatchPartialPoints(batch)` adds each entry's `points × sequentialWordBankEntryProgress(batch, index)`, which is why it climbs smoothly.
- The stack row is written with `setBankRowText(rows, "stack", text)` (no pulse). `setBankRowPart(rows, key, text)` returns the previous text when the text changed (and `null` when unchanged), which is how the multiplier pulse detects a change.
- `pulseBankRowElement(element)` runs the row pulse (`bankRowPulseScale`, `bankRowPulseInDuration`, `bankRowPulseOutDuration`). It restarts rather than stacks.
- A line's completion moment is already detected in `triggerNewlyCompletedAimLineBeats()`, which calls `pulseBankRowWorth(batch)`.
- When a batch completes, `updateWordBankTransfers()` does `bankedScore += batch.points`, releases the batch, and pushes a drain that **shares the batch's `rows`**. The drain branch of `updateBankRows()` then writes the stack row from `bankDrainRemaining(drain, now)`, which at progress 0 equals the full amount (all lines plus credited outlines).
- `batch.outlineCredited` grows when outline tokens release (discrete steps), already included in the stack row.

---

## 3. Design

### 3.1 Stack total counts completed lines only

Add `wordBankBatchCompletedPoints(batch)`: the sum of `entry.points` over entries whose consumption is complete, where complete means `sequentialWordBankEntryProgress(batch, index) >= 1 - 1e-9` (the same test the renderer uses). Entries not yet complete contribute nothing, however far along they are.

In `updateBankRows()` change the stack row for active stacks to:

```text
formatBankRowNumber(wordBankBatchCompletedPoints(batch) + batch.outlineCredited)
```

Result: the stack total is flat while a line is eaten and steps up by that line's worth when the eating reaches its end. Outline points (already discrete) step it too; a line end and the outline flash at the same key land at the same moment, so they show as one step.

If `wordBankBatchPartialPoints` is no longer used anywhere after this change (search first), remove it. Keep `sequentialWordBankEntryProgress`.

### 3.2 Pulse the stack row whenever it steps up

In `updateBankRows()`, for active stacks, write the stack text with `setBankRowPart` instead of `setBankRowText`. If it returns a non-empty previous text (the text changed and it is not the first appearance), call `pulseBankRowElement(batch.rows.stack)`. So:

- first appearance (empty → `0.0`): no pulse;
- every increase during eating: a pulse (the same rule covers line completions and outline credits; two arriving together restart the one pulse);
- unchanged text: no pulse.

Make sure `pulseBankRowElement` works on the stack span the same way it does on the equation parts: the stack span needs `display: inline-block` and `transform-origin: 50% 50%` in `style.css` (the same treatment the equation parts got in plan 030), so the scale does not move the layout.

### 3.3 The last line's step

When the last line is eaten, the batch completes in the same frame and turns into a drain whose stack row starts at the full amount. That jump (previous completed total → full total) is the last line's addition and must also pulse. In `updateWordBankTransfers()`, where the drain is created for a completed batch, call `pulseBankRowElement(batch.rows.stack)` once (guard for missing rows). The drain's own counting down does **not** pulse.

### 3.4 Unchanged

- The drain (rate, cap, linear count-down), the overall number, point accounting, the multiplier maths, the equation row and its pulses, the overall pulse at drain end, line consumption, the consumption head, and outline flashes.
- No new CONFIG: the stack pulse reuses `bankRowPulseScale`, `bankRowPulseInDuration` and `bankRowPulseOutDuration`.

---

## 4. Behavior example

A stack with lines worth 10, 20 and 15, then a break, and 3 outlines worth 1 each credited at the keys:

| Moment | Stack row | Pulses |
| --- | --- | --- |
| Stack starts eating, first line shown | `0.0` | none |
| Partway through line 1 | `0.0` (flat) | none |
| End of line 1 (+ first outline) | `11.0` | `= worth` and stack |
| Partway through line 2 | `11.0` (flat) | none |
| End of line 2 (+ outline) | `32.0` | `= worth` and stack |
| End of line 3, last line: batch completes, drain starts | `48.0` | last `= worth` and stack |
| Drain | counts down to `0.0` smoothly | none on the stack; overall pulses at the end |

---

## 5. Documentation and version

1. `docs/project_rules.txt`:
   - `WORD BANK TRANSFER`: in the bullet describing the rows, change "its lines' partial points plus its outline points credited so far" to "the points of its fully eaten lines plus its outline points credited so far, which steps up when the eating reaches the end of each line".
   - `BANK ROWS`: replace the wording that the stack total climbs with: the stack total holds still during a line and steps up by that line's worth when the eating reaches the end of that line (outline points step it too). It pulses on every increase using the row pulse values. The last line's step pulses when the stack turns into a drain. The drain still counts down smoothly with no pulse.
   - `SCORE BANK COMPLETION BEAT`: if it still says the stack total climbs continuously, reword it to match.
2. `docs/implement-plans/028-bank-equation-rows.md`: add one sentence to its `**Status:**` line: `The stack total now steps per line (plan 031, 0.12.0).` Edit nothing else in plan 028 or other older plans.
3. `info.txt`: `0.11.0` → `0.12.0`.
4. At the end of this file, add a short `## Implementation verification` section with the real results from section 6, and update the `**Status:**` line.

Do not edit `docs/ideas.txt` or any other historical plan.

---

## 6. Tests

Report real results for each. Do not claim a pass without evidence.

### 6.1 Static

- `node --check script.js` passes.
- The lines that add to `bankedScore` are unchanged. `git diff` touches only `script.js`, `style.css`, `info.txt`, `docs/project_rules.txt`, plan 028 (one sentence) and this plan file.

### 6.2 Real-pipeline test

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Use the shims from plan 024 section 8.3. Wrap `Element.prototype.animate` to log calls. Play a perfect chain of at least three words, then break it so the stack is eaten and drains. You may set `CONFIG.straightLineFlickRequired = false` and overwrite entries of the `words` array in the page console for testing only. Do not edit the project's word list. Sample the stack row text every 30 ms. Required:

- **Flat during a line:** between line completions the stack row text does not change.
- **Steps at line ends:** the stack row increases only at line-completion moments (within one frame), each step equal to that line's `entry.points` plus any outline points credited at that moment. Report the list of steps.
- **At the end:** the stack row equals the sum of every line's points plus all credited outline points (the full amount) at the moment the drain starts.
- **Pulses:** the number of animate calls on the stack span during eating equals the number of increases of its text (plus one at the last line's step), none on first appearance, and none during the drain. Two increases within one frame produce one pulse.
- **Equation pulses unchanged:** the worth and multiplier pulses behave as in plan 030, and the overall total still pulses once per drain end.
- **Drain unchanged:** same linear count-down and same duration as before (`amount / bankDrainRate`, capped); the overall holds still during eating and ends equal to `formatScore(bankedScore)`.
- **Accounting unchanged:** the plan 027 exact bookkeeping check still passes (banked difference equals the sum of logged multiplied points, tolerance 1e-6).
- **No DOM growth in frames** and no console errors.

### 6.3 Look

Take a screenshot mid-line (stack flat) and one right after a line end. Say what a still image cannot show (the animation).

### 6.4 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is listening on the ports you used.
- The python processes for the `godot-ai` MCP server (ports 8001 and 8002) belong to the session. Do not stop them and do not count them as leftovers.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 7. Out of scope

- Any change to point accounting, the multiplier maths, the drain, the overall number, the equation row, or the other pulses.
- A quick roll-up for the step, a delay between the worth pulse and the stack pulse, or any other tuning (possible later tidy-ups).
- Any other feature, refactor, or file.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are.
- Committing anything.

---

## 8. Risks

1. **It may not look good.** That is expected. The change is small and isolated to the stack row text and one pulse hook, so it is easy to revert.
2. **Long lines feel static.** A long line leaves the stack flat for a while. That is the intent.
3. **Same-moment pulses.** The worth and the stack pulse together. If it reads as simultaneous noise, the follow-up is a short delay on the stack pulse.
4. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 9. Approval checklist

- [ ] The stack total counts only fully eaten lines plus credited outline points, so it is flat during a line and steps at line ends.
- [ ] The stack row pulses on every increase (not on first appearance, not during the drain); the last line's step pulses when the drain starts.
- [ ] Drain, overall number, equation row, other pulses and accounting are unchanged; the plan 027 bookkeeping test still passes.
- [ ] No new CONFIG; rules updated; plan 028 gets one sentence; `info.txt` is `0.12.0`.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.12.0`. Tested on the page served over local HTTP at 1280×800, with the plan 024 shims, `CONFIG.straightLineFlickRequired = false`, and the page's `words` array overwritten (`["ri","ve"]`). The project's word list was not edited. `Element.prototype.animate` was wrapped before play, and the stack text was sampled every 30 ms. For the screenshots only, `wordBankConsumeRate` was lowered to 6. It was restored to 20 afterwards.

**Static (6.1):**
- `node --check script.js` passes.
- The lines that add to `bankedScore` are unchanged (no `bankedScore +=` line appears in this turn's `git diff`).
- `wordBankBatchPartialPoints` had no other callers, so it was removed. `wordBankBatchCompletedPoints` replaces it. `sequentialWordBankEntryProgress` is kept.
- Changed files: `script.js`, `style.css`, `docs/project_rules.txt`, `info.txt`, plan 028 (one sentence) and this plan file.

**Real-pipeline test (6.2):** one three-word perfect chain (`ri`, `ve`, `ri`), then a broken `ve`.

Steps of the stack total while eating, with the 30 ms sampler (time in ms from the page's clock):

| Time | Stack total | Step | What it is |
| --- | --- | --- | --- |
| first appearance | 1.0 | — | first outline credited; no pulse |
| 27440 | 26.8 | +25.8 | first line (24.755) + one outline (1.0) |
| 28160 | 44.7 | +17.9 | second line (16.729) + one outline (1.2) |
| 28910 | 70.2 | +25.5 | line 3 (19.321) + connector (3.63) + outlines |
| 30141 | 106.4 | +36.2 | line 5 (34.809) + one outline (1.4) |
| 30849 | 133.8 | +27.4 | last line (24.168) + two outlines (1.6 + 1.6): the drain starts |

- The sampler shows four steps during eating. The fifth step came from two separate line completions about 17 ms apart (28884 and 28901 ms), which the 30 ms sampler merged into one reading.
- **Flat during a line:** between steps the stack text was constant. For example it held at `107.2` for more than 900 ms during the mid-line screenshot.
- **Steps at line ends:** each step matches the line's points plus the outline points credited in that same frame.
- **Full amount at drain start:** `133.8`. That equals the sum of every line's points (123.41) plus all credited outline points (10.4), which is 133.81.
- **Drain:** `drainStartAmount` 133.812, planned length 3000 ms (`133.812 / 40` = 3.35 s, capped at 3 s). The stack total's mean fall was 0.04464 per ms against the formula's 0.0446 per ms. The sampled values are rounded to one decimal, so the per-sample fall varies by up to half the display step; I did not get a cleaner linearity figure at this sampling rate.
- **Overall held during eating:** the overall read `0` in every eating sample. During the drain it rose monotonically, from 0 to 133. The final value `134` equals `formatScore(bankedScore)`.

**Pulse counts (animate calls):**
- `.bank-row-stack`: **6** calls. Five were eating steps, one at each text increase (27419, 28145, 28884, 28901, 30136 ms). The sixth (30849 ms) was the drain-start pulse.
- None on the first appearance, and none after the drain started (`stackAnimsAfterDrainStart` = 0).
- `.bank-eq-worth`: 6 (equal to the 6 lines in the stack, connectors included).
- `.bank-eq-mult`: 2 (the multiplier went `1` → `1.2` → `1.4`).
- `#scoreValue`: 1 (at drain end, unchanged from plan 030).
- No animate calls on `#score` or `.bank-rows` / `.bank-row-pair`.

**Bookkeeping (plan 027 check):** banked difference 133.81223670906266 = sum of logged points 123.41223670906268 (commits) + 10.4 (tokens). **Absolute error 2.8e-14.** Overall final `134` = `formatScore`.

**Rows and nodes:** `pairsAdded` 1 = `batchesCreated` 1. No row nodes were created during the frames. No console errors.

**Look (6.3), 1280×800, camera at yaw 0 and pitch 0:**
- **Right after a line end:** the stack total reads `26.7` and the equation `17.7 × 1 = 17.7` (the next line). The overall `134` is centred.
- **Mid-line:** the stack total held at `107.2` for more than 900 ms, with the equation `17.4 × 1.4 = 24.4` for the line in progress. The overall `134` is centred.
- A still image cannot show the pulse: the stack row's scale movement lasts 380 ms, and a still frame only shows the values. It also cannot show whether the step looks right, or how it sits against the worth pulse at the same moment.
- The screenshots are 800×600 (earlier 800×500), because the pane size changed between runs.

**Deviations and gaps**
1. **Pulse timing against consumption not compared.** The pulses were counted and matched to the steps, but I did not compare each pulse's exact frame with the consumed-degrees value at that line's end.
2. **Linearity of the drain only checked by its mean rate.** The 30 ms sampling of a one-decimal display is too coarse for a tight residual, so I report the mean rate only.
3. **Not run:** a visual check by eye of the step and pulse together. The plan calls this an experiment, so that check is yours.
