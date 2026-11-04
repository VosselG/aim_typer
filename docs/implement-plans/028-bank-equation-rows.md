# 028 — Bank equation rows and drain (barebones)

**Status:** implemented in `0.10.0`. The drain was changed from a fixed duration to a fixed rate by plan 029 (0.10.1). Pulses were retargeted by plan 030 (0.11.0). The stack total now steps per line (plan 031, 0.12.0). See the verification section at the end.
**Current project version:** `0.9.0`.
**Implementation version:** `0.10.0` — new display and a changed score count-up, so a minor bump per `CLAUDE.md`.
**Builds on:** plans 026 and 027 (chain multiplier, applied to points). This plan replaces plan 026's badge beside the score with the display below.

This is deliberately **barebones**. The user wants to see and feel it, then tidy it later. Do not polish, animate beyond what is listed, or add anything not listed.

---

## 1. What the user wants (decisions already made)

- **While playing and chaining words, no multiplier is shown.** Everything looks as it did before.
- **When a finished word or stack starts banking (being eaten), a small area appears under the keyboard** showing the points flowing in. For each stack being eaten it shows two rows:
  ```text
        10.0 × 1.2 = 12.0       ← the line being eaten right now: base points × its multiplier = what it is worth
              36.0              ← stack total: climbs as the stack is eaten
            1,240               ← overall total: the existing score, unchanged position
  ```
- **The overall total holds still while the stack is eaten.** It only moves during the drain.
- **The drain.** When the last line of a stack is consumed, the stack total counts **down** while the overall total counts **up** by the same amount, then the rows disappear.
- **Lines in one stack are eaten one at a time**, so the top row just follows the current line.
- **Several stacks can be eaten at once** (a new word can finish while an old one is still being eaten). Each active stack gets its own pair of rows, stacked on top of each other. Each drains into the overall total independently and disappears when done.
- **Outline points** just add quietly into the stack total. They do not take over the top row.
- **The multiplier is a property of each line**, not a number beside the sum. The old badge beside the score (plan 026) is removed.

"Freezes" means only that the overall number holds still. There is no limit and no counting of freezes.

---

## 2. Key design: display only, accounting untouched

The true score (`bankedScore`) and every place that adds to it **stay exactly as they are**: batch completion adds `batch.points`, outline flashes add `token.points`, force-finish adds the same. Nothing about how points are earned, multiplied, locked, or banked changes.

The new display is a lens on top of that accounting:

- `bankedScore` is the true total at any moment.
- For the display, some of it is **held back** until a drain finishes. The overall number shown is:

  ```text
  shown overall = bankedScore − (outline points already credited by active batches) − (remaining amount of every running drain)
  ```

- The stack total shown for an **active** batch is `(its lines' partial points) + (its outline points credited so far)`. For a **draining** batch it is its remaining amount.

Check of the invariant (the shown overall never jumps):

- While batch `b` is eaten: `bankedScore = base + b.outlineCredited`, so shown overall `= base` (frozen). ✓
- At batch completion: `bankedScore += b.points`, and a drain starts with amount `F = b.points + b.outlineCredited`. Shown overall `= base + F − F = base`. ✓
- During the drain: remaining falls from `F` to 0, so shown overall rises from `base` to `base + F`, and the stack total falls from `F` to 0. ✓
- When there are no active batches and no drains, shown overall `= bankedScore`.

Because accounting is untouched, force-finishing (toggles, straight-line off) cannot lose points: it just clears the drains and the display snaps to `bankedScore`.

---

## 3. Source-of-truth audit (current code, `0.9.0`)

- **Batch creation:** `beginCompletedWordBankTransfer()` builds `entries` (one per committed aim-line group, from `group.bankPoints`), then `batch = { id, entries, points, consumeRate, consumedDegrees, totalDegrees, lastTimestamp, complete }`, pushes it onto `wordBankTransfers`, calls `finalizeCompletedWordKeyOutlines(tokens, batch)`, `computeWordBankTransferScoreOverride()`, `updateScoreDisplay()`, `ensureWordBankTransferLoop()`. When a word has no lines (or `consumeRate <= 0`, or zero length) it banks immediately with no batch; those paths stay as they are and get no rows.
- **Per-frame loop:** `updateWordBankTransfers(timestamp)` advances `batch.consumedDegrees`, fires the per-line beats, renders the shrinking lines, and for completed batches does `bankedScore += batch.points; releaseWordBankTransferBatch(batch)`, then `updateKeyOutlineReleases()`, `computeWordBankTransferScoreOverride()`, `updateScoreDisplay()`, and requeues itself while `wordBankTransfers.length > 0`.
- **Score shown:** `updateScoreDisplay()` writes `formatScore(scoreDisplayOverride ?? bankedScore)`. `computeWordBankTransferScoreOverride()` currently sets the override to `bankedScore + (sum of each batch's partial line points)`. Both are called from many places, so changing the body of `computeWordBankTransferScoreOverride()` and adding a hook in `updateScoreDisplay()` covers every site.
- **Per-entry progress:** `sequentialWordBankEntryProgress(batch, index)` and `wordBankBatchPartialPoints(batch)`.
- **Outline credit:** `updateKeyOutlineReleases()` adds `token.points` to `bankedScore` when a token is ready; `token.batch` is the batch the token belongs to (or `null` for a word that had no lines, which pays immediately). `releaseAllKeyOutlines()` credits directly during config changes.
- **Force finish:** `finishAllWordBankTransfersImmediately()` banks every batch and clears `wordBankTransfers` and `scoreDisplayOverride`.
- **Line data:** a committed group stores `bankPoints` (the multiplied points, from plan 027). The base points and the multiplier it used are not stored. `resetArcGroup()` and `createStraightLineArcGroup()` both initialize `bankPoints: 0`.
- **Beat:** `triggerScoreBankBeat()` pulses `#score` / `#scoreValue` once per completed line. **Leave it exactly as it is** (see risks).
- **Plan 026 pieces to remove:** the `#chainMultiplier` span in `index.html`, the `.chain-multiplier` rules in `style.css`, `chainMultiplierEl`, `chainMultiplierShownText`, `updateChainMultiplierDisplay()`, and the three CONFIG values `chainMultiplierFontSize`, `chainMultiplierGap`, `chainMultiplierOpacity` with their CSS variables.

---

## 4. Changes

### 4.1 Store base points and multiplier on each line (`script.js`)

- In `commitLandedStrokeToCurrentWord()`, capture `const basePoints = Math.max(0, landedLinePoints);` and `const multiplier = chainMultiplierValue();`, keep `const points = basePoints * multiplier;` and everything else, and also set `group.basePoints = basePoints;` and `group.multiplier = multiplier;` next to `group.bankPoints = points;`.
- Initialize `basePoints: 0` and `multiplier: 1` in `createStraightLineArcGroup()`, and reset them to those values in `resetArcGroup()` (next to `bankPoints`).
- In `beginCompletedWordBankTransfer()` where `entries` are built, copy them onto each entry: `basePoints: Math.max(0, Number(group.basePoints) || 0)` and `multiplier: Number(group.multiplier) || 1`. The entry's `points` stays `bankPoints` (with the existing residual reconciliation).

### 4.2 Batch bookkeeping

- Add `outlineCredited: 0` and `rows: null` to the `batch` object.
- In `updateKeyOutlineReleases()`, when a token is credited and `token.batch` is set, also do `token.batch.outlineCredited += token.points`. Keep the existing `bankedScore += creditedPoints`. Do the same for any other place that credits a batch-owned token (`releaseAllKeyOutlines()` credits during config changes after batches were already cleared, so it needs no change).

### 4.3 Drains

- Add `let scoreDrains = [];`. A drain is `{ batch, startTime, durationMs, rows }`.
- In `updateWordBankTransfers()`, where a completed batch currently does `bankedScore += batch.points; releaseWordBankTransferBatch(batch);`, **keep both lines** and additionally push a drain `{ batch, startTime: timestamp, durationMs: bankDrainDuration * 1000, rows: batch.rows }`. The drain's amount is **live**: `drain.batch.points + drain.batch.outlineCredited`, so an outline credited a moment after completion is still included. Its remaining amount is `amount × (1 − progress)`, where `progress = clamp((now − startTime) / durationMs, 0, 1)`. Use ease-out for the progress (for example `1 − (1 − p)^2`) so the drain starts fast and settles.
- A drain with `bankDrainDuration` of `0` finishes immediately (progress is 1 on its first update).
- A drain is removed when its progress reaches 1. At that moment remove its rows from the DOM.
- The per-frame loop must keep running while `scoreDrains.length > 0` even if `wordBankTransfers` is empty. Update the loop's early return and requeue conditions accordingly, and make `ensureWordBankTransferLoop()` also start it when there are drains.
- `finishAllWordBankTransfersImmediately()`: also clear `scoreDrains` and remove every drain's rows and every active batch's rows from the DOM, then refresh the display. The display snaps to `bankedScore`.

### 4.4 Shown overall number

Rewrite the body of `computeWordBankTransferScoreOverride()`:

```text
if there are no active batches and no drains: scoreDisplayOverride = null; return.
held = Σ over active batches of batch.outlineCredited
     + Σ over drains of remaining(drain)
scoreDisplayOverride = bankedScore − held
```

`updateScoreDisplay()` stays as it is (it already prefers the override). Because of this change the overall number no longer counts up while lines are eaten; it only moves when a drain runs. This replaces the old "bankedScore + partial line points" behavior.

### 4.5 Rows (`index.html`, `style.css`, `script.js`)

- `index.html`: inside `#score`, add one container after `#scoreOriginVisualizer`, replacing the `#chainMultiplier` span:

  ```html
  <div id="bankRows" class="bank-rows" aria-hidden="true"></div>
  ```

- `style.css`: remove the `.chain-multiplier` rules. Add:

  ```css
  .bank-rows {
    position: absolute;
    left: 50%;
    bottom: 100%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column-reverse;   /* newest stack nearest the score; older ones stack upward */
    align-items: center;
    gap: var(--bank-rows-gap);
    font-size: var(--bank-rows-font-size);
    line-height: 1.15;
    opacity: var(--bank-rows-opacity);
    white-space: nowrap;
    pointer-events: none;
  }

  .bank-row-pair {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  ```

  The container is absolutely positioned above the score text, so it adds no width or height to `#score` and the score number stays exactly where it is.

- `script.js`: when a batch is created, build its row pair (a `.bank-row-pair` holding two spans: the equation row and the stack row) and append it to `#bankRows`; store it in `batch.rows`. This is a discrete event, so creating DOM nodes there is fine. **Do not create or remove nodes inside the per-frame update except when a drain finishes** (removal). Every frame only sets `textContent` on the existing spans, and only when the text changed.
- Add `updateBankRows()`, called from `updateScoreDisplay()`:
  - For each active batch: find the current entry (the first entry that is not complete). Equation row text: `${base} × ${multiplier} = ${worth}` where `base` is `entry.basePoints`, `multiplier` is `entry.multiplier` formatted without trailing zeros (1 → `1`, 1.2 → `1.2`, 1.4 → `1.4`), and `worth` is `entry.points`. Stack row text: `batch partial line points + batch.outlineCredited`.
  - For each draining batch: hide the equation row (empty it) and show the stack row as the drain's remaining amount.
  - Numbers in the rows use `bankRowsDecimals` decimals (default 1); the overall number keeps using `formatScore`/`scoreRounding`.
  - Hide the whole `#bankRows` container when `scoreEnabled` is false.
- With `wordBankingEnabled` false, or when the word banks immediately, no batch exists, so no rows are ever shown.

### 4.6 Remove the plan 026 badge (`script.js`)

- Delete `chainMultiplierEl`, `chainMultiplierShownText`, `updateChainMultiplierDisplay()`. Keep `chainMultiplierValue()`, `chainWordCount`, `setChainWordCount()` (it now only sets the count), and the formatter helper if the rows reuse it; otherwise delete `formatChainMultiplier()` too.
- Remove the `updateChainMultiplierDisplay()` call in `applyConfig()` and the three `--chain-multiplier-*` CSS variable lines.
- No multiplier is shown while words are being typed or held.

### 4.7 CONFIG (`script.js`)

Remove `chainMultiplierFontSize`, `chainMultiplierGap`, `chainMultiplierOpacity`. Keep `chainMultiplierEnabled` (it now means: multiply points, and show the multiplier in the rows) and `chainMultiplierStep`. Add, grouped with the score values:

```js
bankRowsFontSize: 18,      // px. Text size of the equation and stack rows under the keyboard.
bankRowsOpacity: 0.85,     // 0-1.
bankRowsGap: 4,            // px between stacked row pairs.
bankRowsDecimals: 1,       // decimals shown in the equation and stack rows.
bankDrainDuration: 0.5,    // seconds. How long the stack total drains into the overall total. 0 = instant.
```

Set the matching CSS variables in `applyConfig()` (`--bank-rows-font-size`, `--bank-rows-opacity`, `--bank-rows-gap`). When `chainMultiplierEnabled` is false the multiplier is 1 and the rows show `× 1`.

### 4.8 What does not change

- All point earning, multiplying, locking, banking, outline payout rules, and `bankedScore` accounting.
- Aim-line consumption speed, the shrinking lines, the consumption head, the per-line beat, the outline flashes.
- The score number's position, font and rounding.
- Chain counting, confirming, and resetting from plan 026.

---

## 5. Behavior example

Word 1 and word 2 form a chain; the next word breaks it. Lines are 10° and 20° in word 1, a 15° connector, and 10° and 10° in word 2; each word has three outlines of 1 point.

| Moment | Equation row | Stack row | Overall |
| --- | --- | --- | --- |
| Typing and chaining | (nothing shown) | (nothing) | unchanged |
| Stack starts to be eaten, first line | `10.0 × 1 = 10.0` | climbs 0 → 10 | held at old value |
| Second line | `20.0 × 1 = 20.0` | continues to climb | held |
| Connector | `15.0 × 1 = 15.0` | continues | held |
| Word 2's first line | `10.0 × 1.2 = 12.0` | climbs faster per degree | held |
| Last line done | (row empties) | drain starts at about 75.6 | rises as the stack falls |
| Drain finished | rows removed | gone | old value + 75.6 |

---

## 6. Documentation and version

1. `docs/project_rules.txt`:
   - `WORD BANK TRANSFER`: replace the two bullets that say the visible score contribution and the visible score equal `bankedScore` plus the partial line points with: "While a completed word or stack is being eaten, the overall score number holds still. A stack total (its lines' partial points plus its outline points credited so far) climbs in rows under the keyboard. When the last line is eaten, the stack total drains into the overall total over `bankDrainDuration`. `bankedScore` accounting is unchanged: it still receives each batch's exact points once at completion and each outline's points when it flashes. The displayed overall number is `bankedScore` minus the points still held back for display."
   - `SCORE BANK COMPLETION BEAT`: replace "The score continues incrementing continuously while each aim line is consumed." with "The stack total climbs continuously while each aim line is consumed; the overall score only moves during the drain."
   - `CHAIN MULTIPLIER`: remove the bullets about the number shown beside the score and the three removed CONFIG names. Add: "No multiplier is shown while words are typed or held. While a stack is eaten, each line's equation row shows its base points, its own multiplier and what it is worth, followed by the stack total; the multiplier belongs to the line, never to the sum. The overall total is never multiplied." Update the CONFIG list bullet to `chainMultiplierEnabled`, `chainMultiplierStep`.
   - Add a short `BANK ROWS` section: the two rows per stack, the drain, one pair per active stack, outline points added quietly, display only, and the five CONFIG names.
   - `SCORE COUNTER`: the last bullet's exception text: replace "The chain multiplier text next to the score is the explicitly requested exception." with "The bank equation rows under the keyboard are the explicitly requested exception."
2. `docs/implement-plans/026-chain-multiplier-display.md`: add one sentence to its `**Status:**` line: `The badge was replaced by the bank equation rows in plan 028 (0.10.0).` Edit nothing else in plan 026.
3. `info.txt`: `0.9.0` → `0.10.0`.
4. At the end of this file, add a short `## Implementation verification` section with the real results from section 7, and update the `**Status:**` line.

Do not edit `docs/ideas.txt` or any other historical plan.

---

## 7. Tests

Report real results for each. Do not claim a pass without evidence.

### 7.1 Static

- `node --check script.js` passes.
- Search the three app files for `chainMultiplierEl`, `updateChainMultiplierDisplay`, `chain-multiplier`, `chainMultiplierFontSize`, `chainMultiplierGap` and `chainMultiplierOpacity`: zero matches.
- Confirm the accounting is untouched: `git diff` must not change the lines that add to `bankedScore` (the `+= batch.points` lines, `+= creditedPoints` in `updateKeyOutlineReleases()`, `releaseAllKeyOutlines()`, `finishAllWordBankTransfersImmediately()`), apart from the one extra line crediting `token.batch.outlineCredited`. Quote the relevant diff lines in the report.
- `git diff` touches only `index.html`, `script.js`, `style.css`, `info.txt`, `docs/project_rules.txt`, plan 026 (one sentence) and this plan file.

### 7.2 Real-pipeline test

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Use the shims from plan 024 section 8.3 (rAF on `setTimeout` 16 ms, `aimedKey` by aim geometry, fake pointer lock, stub `AudioContext`, key centers from `aimInsideKeyBase`). It is allowed to set `CONFIG.straightLineFlickRequired = false` and to overwrite entries of the `words` array in the page console for testing only. Do not edit the project's word list. Play a perfect chain of at least three words, then break it so the stack is eaten. Sample the page every 50 ms while eating and draining, recording the overall text, the stack row text, and the equation row text. Required:

- **Nothing shown while chaining:** `#bankRows` has no children and the old `#chainMultiplier` does not exist.
- **Overall holds still:** during eating, the overall text equals the value before the stack started (within display rounding) at every sample.
- **Stack climbs:** the stack row is non-decreasing, starts near 0, and ends at the stack's total.
- **Equation row follows the lines:** it shows the base × multiplier = worth of the line currently being eaten, changes line by line, and the multipliers shown are `1` for word 1 and the connector into word 2, then `1.2` for word 2's lines, `1.4` for word 3's lines, and so on.
- **Drain:** after the last line, the stack row is non-increasing to 0 while the overall text is non-decreasing to `formatScore(bankedScore)`, over about `bankDrainDuration`. The sum of the stack row and the overall text rise stays consistent (the overall rise equals the stack fall at each sample, within rounding).
- **Rows removed afterward:** `#bankRows` is empty and the overall text equals `formatScore(bankedScore)`.
- **Accounting unchanged:** repeat the exact bookkeeping check from plan 027 section 7.2 (banked difference equals the sum of every logged multiplied point, tolerance 1e-6). It must still pass.
- **No DOM growth in frames:** count nodes created in `#bankRows`; it must equal the number of batches, created at batch start only.
- No console errors during the whole play-through.

### 7.3 Overlap and force-finish

- **Two stacks at once:** finish a second word (not perfect, so it is eaten) while the first stack is still being eaten, with a long first stack. Two row pairs appear, each drains independently, and the final overall equals `formatScore(bankedScore)` with no point lost.
- **Force finish mid-eat:** call `setAimTyperStraightLine(false)` while rows are showing: rows are removed, the overall snaps to `formatScore(bankedScore)`, and nothing is left in `#bankRows`.
- **Config toggles mid-eat:** `CONFIG.wordBankingEnabled = false` then `applyConfig()` behaves the same way.
- **Drain duration 0:** `bankDrainDuration = 0` makes the drain instant and still ends with the correct totals.
- **`scoreEnabled = false`** hides the rows along with the score.
- **`chainMultiplierEnabled = false`:** equation rows show `× 1` and the totals are unmultiplied.

### 7.4 Look

Take screenshots at 1280×800 mid-eat (one stack, at a word-2 line, and two stacks) and mid-drain. Confirm the overall score stays centered where it was, and say how the rows sit relative to the keyboard bottom. If one row pair does not fit in the gap between the keyboard and the score at the default `scoreOffsetY` (50), raise the default `scoreOffsetY` just enough to fit, and say so in the summary. Say what the screenshots do and do not show.

### 7.5 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is listening on the ports you used.
- The python processes for the `godot-ai` MCP server (ports 8001 and 8002) belong to the session. Do not stop them and do not count them as leftovers.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 8. Out of scope

- Any change to how points are earned, multiplied, locked, banked, or when `bankedScore` changes.
- Tokens flying to the score, tags on the consumption head, receipt tapes, or any other animation beyond the climbing/draining numbers.
- Changing the per-line beat, outline flashes, aim-line consumption, or the consumption head.
- Moving the overall score (except the `scoreOffsetY` default if the screenshot shows it is required).
- A cap on the multiplier, other chain rules, or any change to plans 026/027 logic.
- Any other feature, refactor, or file.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are.
- Committing anything.

---

## 9. Risks and open decisions

1. **The beat still pulses the overall score** at each line completion even though the overall holds still. It was left alone on purpose to keep this barebones. If it reads oddly, the next tidy-up should move the pulse to the stack row.
2. **Several stacks stack upward** over the keyboard bottom. Rare; acceptable for now.
3. **Late outline credits.** An outline that flashes just after its batch completes adds to the live drain amount. A token credited after the drain fully ended makes the overall number step by that token's points. Rare and tiny.
4. **Display versus accounting.** Because the display is derived from `bankedScore`, any future change that adds to `bankedScore` outside the known paths would appear instantly in the overall number instead of through a drain. Keep new score additions inside the batch or outline paths.
5. **Fractions.** Rows show one decimal while the overall shows `scoreRounding` (default 0), so a stack total of 75.6 drains into an overall that rises by 76 after rounding. Fine for now.
6. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 10. Approval checklist

- [ ] No multiplier shown while typing or holding words; the plan 026 badge and its CONFIG values are gone.
- [ ] Each active stack shows an equation row (base × multiplier = worth, following the line being eaten) and a stack row that climbs.
- [ ] The overall number holds still while eating and only moves during the drain; the drain moves the stack total down and the overall up by the same amount, then the rows disappear.
- [ ] Several stacks at once get independent row pairs and independent drains.
- [ ] Outline points are added into the stack total without taking over the equation row.
- [ ] `bankedScore` accounting is unchanged; the plan 027 exact bookkeeping test still passes.
- [ ] Force-finish and config toggles clear rows and snap the display with no lost points.
- [ ] Rules updated; plan 026 gets one sentence; `info.txt` is `0.10.0`.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.10.0`. Tested on the page served over local HTTP at 1280×800, with the plan 024 shims, `CONFIG.straightLineFlickRequired = false`, and the page's `words` array overwritten (`["ri","ve"]`). The project's word list was not edited. The 50 ms sampler used `setInterval(…, 50)`, so actual gaps can be a little longer under load. For the screenshots only, `wordBankConsumeRate` was lowered to 8 and `bankDrainDuration` raised to 8. Both were restored to 30 and 0.5 afterwards.

**Static (7.1):**
- `node --check script.js` passes.
- Zero matches for `chainMultiplierEl`, `updateChainMultiplierDisplay`, `chain-multiplier`, `chainMultiplierFontSize`, `chainMultiplierGap` and `chainMultiplierOpacity` in `index.html`, `script.js` and `style.css`. `chainMultiplierValue`, `chainWordCount` and `setChainWordCount` remain.
- Accounting lines, unchanged: `bankedScore += Math.max(0, Number(batch.points) || 0);` (batch completion and the force-finish loop); `bankedScore += creditedPoints;` (outline credit in `updateKeyOutlineReleases()`); `if (creditedPoints > 0) bankedScore += creditedPoints;` (`releaseAllKeyOutlines()`); `bankedScore += points;` and `bankedScore += earned;` (immediate and no-line paths); `bankedScore += pendingWordPoints;` (`applyConfig()`).
- The one added accounting-related line is `if (token.batch) token.batch.outlineCredited += token.points;` in `updateKeyOutlineReleases()`.
- The only diff lines that mention `bankedScore` are the rewritten override: `-  scoreDisplayOverride = bankedScore + partial;` and `+  scoreDisplayOverride = bankedScore - held;`.
- Changed files this turn: `index.html`, `script.js`, `style.css`, `docs/project_rules.txt`, `info.txt`, plan 026 (one sentence) and this plan file.

**Real-pipeline sampling (7.2):** main run, a three-word perfect chain (`ri`, `ve`, `ri`) and a broken `ve`. 348 samples in total.
- **Nothing while chaining:** `#bankRows` had 0 children during the chain, and none of the 117 chain-phase samples had a pair. `#chainMultiplier` does not exist.
- **Overall holds still while eating:** 62 eating samples. The overall read `0` (the value before the stack started) in every one: maximum deviation 0.
- **Stack climbs:** 1.5 at the start of eating, 129.8 at the last eating sample, non-decreasing throughout.
- **Equation rows:** distinct values in order: `24.7 × 1 = 24.7`, `17.6 × 1 = 17.6` (connector), `16.0 × 1.2 = 19.2`, `24.9 × 1.4 = 34.8`, `17.4 × 1.4 = 24.4` (connector). Multipliers are 1 for word 1 and its connector, 1.2 for word 2, and 1.4 for word 3. Two very short lines fell between 50 ms samples and do not appear.
- **Drain:** 10 draining samples over about 446 ms. The stack total went from 125.7 to 0.7 (non-increasing). The overall went from 9 to 134 (non-decreasing). The first draining sample was already about 17 ms into the drain.
- **Rise versus fall (fails as written):** between the last eating sample and the first draining sample, the overall rose 9 while the stack row fell 4.1 (129.8 → 125.7). The 4.8 gap is outline points credited after the batch completed (total outline points 10.4, of which 5.6 had been credited at completion). Those late credits enter the drain amount, so they show up in the overall rise and not in the stack row. The plan accepts this as risk 3, but here it is 4.8 points, not tiny: the last keys' outlines flash after the final line ends. Over the whole drain the rise (134.6) and the stack total (124.2 + 10.4) agree.
- **Rows removed afterwards:** `#bankRows` empty. The overall read `135`, equal to `formatScore(134.625)`.
- **Accounting (plan 027 check):** banked difference 134.62501725569243 = sum of logged `bankPoints` 124.22501725569245 + sum of token points 10.4. **Absolute error 2.8e-14.**
- **DOM growth:** `pairsAdded` equals `batchesCreated` (1 = 1 in the main run, 2 = 2 in the overlap run). No row nodes were created in frames.
- **Errors:** none in any run.

**Overlap, force-finish, toggles, drain 0, switches (7.3):**
- **Two stacks:** a long stack eating, and a short one (a word that finished with a missed link while the first was still eating). The rows showed two pairs in 11 samples (maximum 2), ordered newest nearest the score. The short stack drained (overall 135 → 139) while the long one still ate. Final overall `274` = `formatScore`. Banked difference 139.63945010864083 = sum 127.23945010864082 + 12.4, **error 0**.
- **Force finish mid-eat** (`setAimTyperStraightLine(false)` 900 ms into the eat): before, 1 row, 1 batch, overall `274` (held base) with banked 276.26. After, 0 rows, 0 batches, 0 drains, overall `409` = `formatScore(409.07)`. Banked difference 134.80548046882 = sum 134.80548046882, **error 0**.
- **Config toggle mid-eat** (`wordBankingEnabled = false` + `applyConfig()`): 0 rows afterwards, overall `544` = `formatScore`. Banked difference 134.8376197236969 = sum 134.8376197236969, **error 5.7e-14**.
- **`bankDrainDuration = 0`:** 0 samples with a drain, 1 pair added, 0 rows afterwards, overall `679` = `formatScore`. Banked difference 135.10459957328374, expected 135.10459957328368, **error 5.7e-14**.
- **`scoreEnabled = false` mid-eat:** `#score` `display: none`, and the rows box is 0 × 0. Re-enabled: `#score` `display: block`, 1 row again. **Pass** (see deviation 1).
- **`chainMultiplierEnabled = false`:** equation rows read `24.8 × 1 = 24.8`, `17.7 × 1 = 17.7`, `16.1 × 1 = 16.1`, `3.3 × 1 = 3.3`, `17.2 × 1 = 17.2`. Every commit equalled its landed value and every token was 1. Banked difference 111.90207160323587, expected 111.90207160323581, **error 5.7e-14**. Overall `926` = `formatScore`.

**Look (7.4), 1280×800, camera at yaw 0 and pitch 0:**
- **Mid-eat, one stack:** the pair sits between the bottom of the keyboard and the score: equation row `24.8 × 1.4 = 34.8` above stack total `86.5`. The overall `926` is centred at X = 640 px. It fits in the gap at the default `scoreOffsetY` (50), so I did not change it. The row caught was a word-3 line, not the word-2 line I was polling for. The screenshot shows layout only.
- **Two stacks, one draining (mid-drain):** the upper pair (equation `17.6 × 1 = 17.6`, stack `28.0`) is partly covered by the `v` key of the bottom row. The lower pair (empty equation, stack `2.9`) is the draining one. The overall `1354` is centred. With two pairs the stack climbs over the keyboard, which is risk 2 in the plan. The plan raises `scoreOffsetY` only when one pair does not fit, and one pair does fit, so I left it at 50.
- **Not captured:** two stacks both eating in the same frame. The short stack's lines eat too quickly to catch that state.

**Deviations from the plan**
1. **`#bankRows` is not hidden separately when `scoreEnabled` is false.** The plan asks for a separate hide. The rows are inside `#score`, whose existing `is-hidden` rule already hides them, so I did not add a second toggle. The test confirms they are not rendered.
2. **Late outline credits break the strict "rise equals fall" check.** See the sampling section. The plan accepts this as risk 3, but in this run the late credits were 4.8 points, more than "tiny". This needs your decision.
3. **Rules text left as written:** the CHAIN MULTIPLIER bullet "nothing is shown and no point is multiplied" is still in `docs/project_rules.txt`, because the plan did not list it. With `chainMultiplierEnabled: false` the rows still show `× 1`, so that bullet is slightly out of date.

**Not run:** a timing comparison of the score count-up and beat against the pre-change build. The plan does not require it.
