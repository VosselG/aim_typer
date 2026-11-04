# 030 — Targeted bank pulses

**Status:** implemented in `0.11.0`. See the verification section at the end.
**Current project version:** `0.10.1`.
**Implementation version:** `0.11.0` — visible behavior change (what pulses and when), so a minor bump per `CLAUDE.md`.
**Builds on:** plans 028 (bank equation rows) and 029 (drain by rate).

---

## 1. What the user asked for

Today the whole score pulses every time the eating reaches a letter. Replace that with three separate, targeted pulses:

1. **Only the multiplier pulses, and only when it updates.** In the top equation row (`base × multiplier = worth`), the multiplier pulses when its value changes (for example `1` → `1.2` when the eating enters the second word's lines).
2. **Only the total of the top equation pulses when the eating reaches a letter.** That is the `= worth` number. It pulses each time a line is fully eaten (the same moment the old score pulse fired).
3. **The biggest number (the overall total) pulses when the number above it finishes banking into it.** That is when a stack's drain ends.

Nothing else pulses. In particular the big score no longer pulses at each line, and the rows no longer pulse when the big score pulses.

---

## 2. Source-of-truth audit (current code, `0.10.1`)

- `triggerScoreBankBeat()` animates **two** elements: `#score` (the outer container: depth `translate3d`, brightness `filter`) and `#scoreValue` (the number: `scale`). Both are cancelled and restarted by `resetScoreBankBeatVisual()`. `#bankRows` is a **child of `#score`**, so the container animation currently moves and brightens the rows too.
- `triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees)` calls `triggerScoreBankBeat()` once per line the moment its consumption span completes (`entry.bankBeatTriggered` guards repeats). This is the "reaches a letter" moment.
- A stack's rows are one `rows` object per batch: `{ pair, equation, stack, equationText, stackText }`. The equation row is **one span** whose whole text is `base × multiplier = worth`. `updateBankRows()` sets it every frame (only when text changed) from the first incomplete entry, and **blanks it for a draining stack**.
- A drain ends in the per-frame loop (`updateWordBankTransfers`), in the `scoreDrains.filter(...)` call that removes finished drains and their rows.
- `finishAllWordBankTransfersImmediately()` snaps the display and removes rows (no animation).
- Beat CONFIG already exists: `scoreBankFlashBrightness`, `scoreBankBeatDepth`, `scoreBankBeatScale`, `scoreBankBeatInDuration`, `scoreBankBeatOutDuration`, `scoreBankBeatOriginX/Y`, and `scoreBrightness` (the container's resting brightness, `filter: brightness(var(--score-brightness))` in CSS).

---

## 3. Design

### 3.1 Equation row gets parts (`script.js`, `style.css`)

Split the equation row into separate elements so the multiplier and the worth can pulse independently. In `createBankRowsForBatch()` build the equation row as a container span holding, in order:

```text
<span class="bank-eq-base"></span> × <span class="bank-eq-mult"></span> = <span class="bank-eq-worth"></span>
```

The `×` and `=` (with their spaces) are plain text between the spans. Store the three spans on the `rows` object (`base`, `mult`, `worth`) with their last text (`baseText`, `multText`, `worthText`) so text is only written when it changed. `updateBankRows()` fills them from the current entry: base = `formatBankRowNumber(entry.basePoints)`, mult = `formatBankRowMultiplier(entry.multiplier)`, worth = `formatBankRowNumber(entry.points)`. The stack row is unchanged.

CSS: `.bank-eq-mult` and `.bank-eq-worth` need `display: inline-block` and `transform-origin: 50% 50%` so a `scale` transform works and does not shift neighbors. No layout may change when they scale.

### 3.2 Keep the last equation visible during the drain

Today the equation is blanked as soon as a stack starts draining. That would hide the last line's pulse. Change: a draining stack **keeps its last equation text** (do not blank it), so the final pulse is visible. The equation disappears with the rows when the drain ends. The stack row behaves as before.

### 3.3 Pulse 1 — multiplier, when it updates

In `updateBankRows()`, when setting the multiplier text for a stack: if the previous multiplier text was non-empty **and** the new text differs, pulse the `mult` span. Do not pulse on first appearance (empty → value) and do not pulse when the text is unchanged (a new line at the same multiplier). Example: word 1 lines at `1`, then word 2's lines at `1.2`: one pulse at the switch to `1.2`; then one at `1.4`.

### 3.4 Pulse 2 — worth, when the eating reaches a letter

In `triggerNewlyCompletedAimLineBeats()`, replace the call to `triggerScoreBankBeat()` with a call that pulses that batch's `worth` span (`pulseBankRowWorth(batch)`), if the batch has rows. Everything else in the function (the epsilon logic, `bankBeatTriggered`, the degenerate-line handling) stays exactly the same. The batch's last line also pulses (the equation stays visible during the drain, see 3.2).

### 3.5 Pulse 3 — overall total, when a drain finishes

In the per-frame loop, where finished drains are removed (the `scoreDrains.filter(...)` that calls `removeBankRowPair`), call `triggerScoreBankBeat()` once per drain that finishes. A drain of length 0 (rate 0) finishes immediately and pulses too. `finishAllWordBankTransfersImmediately()` and the config-toggle paths do **not** pulse (they snap). If two drains finish in the same frame, the overall pulses once (the function restarts rather than stacks, as before).

### 3.6 The overall pulse must affect only the number

`triggerScoreBankBeat()` currently animates the `#score` container, which also moves the rows (they are its children). Rework it so it animates **only `#scoreValue`**, and never `#score` or `#bankRows`:

- `#scoreValue` keyframes: `transform: translateZ(0) scale(1)` → `translateZ(<scoreBankBeatDepth>px) scale(<scoreBankBeatScale>)` → back, with the same offsets, easing and durations as now (`scoreBankBeatInDuration` ease-out to the peak, `scoreBankBeatOutDuration` `ease` back).
- Brightness: the container keeps its resting `filter: brightness(var(--score-brightness))`. The flash must still reach `scoreBankFlashBrightness` overall, so animate the number's own filter from `brightness(1)` to `brightness(scoreBankFlashBrightness / scoreBrightness)` (guard against a zero or invalid resting brightness) and back.
- Depth: the number moves toward the player by `scoreBankBeatDepth` px via `translateZ`; the container no longer moves in depth.
- `scoreBankBeatAnimation` (the container animation) is removed. Keep one animation reference for the number. `resetScoreBankBeatVisual()` now only cancels that animation and clears `#scoreValue`'s inline `transform` and `filter`; it must stop touching `#score`'s inline style.
- Remove `scoreTransformAtDepth()` and `scoreBrightnessFilter()` if they become unused (search first; keep any that are still used).
- The scale origin variables (`--score-bank-origin-x/y`) and the origin visualizer keep working unchanged.

### 3.7 Row pulses (implementation)

`pulseBankRowElement(element)` runs a Web Animations `scale` pulse on a row part:

- keyframes `transform: scale(1)` → `scale(bankRowPulseScale)` at the in/out split → `scale(1)`, in-leg ease-out over `bankRowPulseInDuration`, out-leg `ease` over `bankRowPulseOutDuration`;
- cancels any animation already running on that element first (so a new pulse restarts, never stacks), keeps a per-element animation reference, and clears it on finish;
- does nothing if `element.animate` is not a function or the element is gone (rows removed).

This is a discrete event, so it creates no DOM nodes.

### 3.8 CONFIG

Add, grouped with the other bank values:

```js
bankRowPulseScale: 1.35,       // multiplier. Peak scale of the multiplier and worth pulses in the equation row.
bankRowPulseInDuration: 0.08,  // seconds. Ease-out up to the peak.
bankRowPulseOutDuration: 0.3,  // seconds. Ease back to rest.
```

Defaults are starting values to tune by eye (the user found things too fast before). The existing `scoreBankBeat*` values now control only the overall total's pulse; update their CONFIG comments to say so ("on the overall total when a stack finishes banking into it").

### 3.9 What does not change

- All point accounting, the multiplier maths, locking, the drain timing, the line consumption, the consumption head, the outline flashes, and the chain counting.
- Which rows exist, their layout, and their position.

---

## 4. Behavior example

A chain of word 1 (lines at x1, then a connector at x1) and word 2 (lines at x1.2), then a break:

| Moment | What pulses |
| --- | --- |
| Stack starts eating, first line shown (`× 1`) | nothing |
| Eating reaches the end of line 1 | the `= worth` number |
| Eating reaches the end of the connector; row switches to word 2's first line (`× 1.2`) | the `= worth` number, and the multiplier (it changed from `1` to `1.2`) |
| Eating reaches the end of each word 2 line | the `= worth` number each time (multiplier unchanged, no pulse) |
| Last line eaten, drain starts | the last `= worth` (row stays visible during the drain) |
| Drain finishes, rows disappear | the overall total (the big number), once |

---

## 5. Documentation and version

1. `docs/project_rules.txt`, `SCORE BANK COMPLETION BEAT`: rewrite the section so it says:
   - The overall score number (and only it) pulses once when a stack's drain finishes, i.e. when the stack total has finished banking into it. The pulse is the existing flash/depth/scale animation (`scoreBankFlashBrightness`, `scoreBankBeatDepth`, `scoreBankBeatScale`, `scoreBankBeatInDuration`, `scoreBankBeatOutDuration`), applied to the number only, never to the rows.
   - It no longer pulses at each aim line.
   - Keep the bullets on boldness, resting brightness (`scoreBrightness`), restart-not-stack behavior, and the origin visualizer, adjusting wording that mentions the container owning depth and brightness.
2. `docs/project_rules.txt`, `BANK ROWS`: add: the equation row is `base × multiplier = worth`. The multiplier pulses only when its value changes (not on first appearance). The worth pulses each time the eating reaches the end of a line. A draining stack keeps its last equation visible until the drain ends. Row pulses use `bankRowPulseScale`, `bankRowPulseInDuration` and `bankRowPulseOutDuration`, and restart rather than stack. Add those three names to the CONFIG list bullet.
3. `docs/implement-plans/028-bank-equation-rows.md`: add one sentence to its `**Status:**` line: `Pulses were retargeted by plan 030 (0.11.0).` Edit nothing else in plan 028 or in older plans (013, 014 describe the old beat and stay as history).
4. `info.txt`: `0.10.1` → `0.11.0`.
5. At the end of this file, add a short `## Implementation verification` section with the real results from section 6, and update the `**Status:**` line.

Do not edit `docs/ideas.txt` or any other historical plan.

---

## 6. Tests

Report real results for each. Do not claim a pass without evidence.

### 6.1 Static

- `node --check script.js` passes.
- Search `script.js` for `triggerScoreBankBeat(`: it must be called from exactly one place besides its definition (the drain-finish site). `scoreEl.animate` and `scoreEl.style.transform` / `scoreEl.style.filter` must no longer appear.
- `git diff` touches only `index.html` (only if needed), `script.js`, `style.css`, `info.txt`, `docs/project_rules.txt`, plan 028 (one sentence) and this plan file. The lines that add to `bankedScore` are unchanged.

### 6.2 Animation log (real-pipeline test)

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Use the shims from plan 024 section 8.3. Before playing, wrap `Element.prototype.animate` to log, for each call: the element (id or class), the keyframes' `transform`/`filter` summary, and a timestamp. Play a perfect chain of at least three words (word 2 at x1.2, word 3 at x1.4), then break it so the stack is eaten and drains. You may set `CONFIG.straightLineFlickRequired = false` and overwrite entries of the `words` array in the page console for testing only. Do not edit the project's word list. Required:

- **Container and rows are never animated by the overall pulse:** no `animate` call on `#score` or on `.bank-rows` / `.bank-row-pair` at any time.
- **Worth pulses once per completed line:** the number of animate calls on `.bank-eq-worth` elements equals the number of lines in the stack (including connectors), each at the moment that line's consumption finished.
- **Multiplier pulses only on change:** the number of animate calls on `.bank-eq-mult` equals the number of times the displayed multiplier changed (for the example chain: `1`→`1.2`, `1.2`→`1.4`), and none on first appearance or on a new line at the same multiplier.
- **Overall pulses once per drain end:** exactly one animate call on `#scoreValue` per finished drain, at the drain-finish moment, and none during eating. Inspect its keyframes: they contain a `translateZ(...)` depth, a `scale(...)`, and a brightness `filter`.
- **No pulse on snap:** `setAimTyperStraightLine(false)` (or a config toggle) mid-eat causes no animate calls.
- **Last equation stays during the drain:** during a drain `.bank-eq-*` text still shows the last line's values; at drain end the rows are gone.
- **Two stacks:** two stacks each pulse their own worth/multiplier spans; each finished drain pulses the overall once.
- **Restart, not stack:** triggering the same pulse twice quickly leaves one running animation on that element.
- **Accounting unchanged:** the plan 027 exact bookkeeping check still passes (banked difference equals the sum of logged multiplied points, tolerance 1e-6).
- **No DOM growth in frames:** nodes are created in `#bankRows` only per batch.
- No console errors.

### 6.3 Look

Take a screenshot mid-eat and one mid-drain at 1280×800. Confirm the layout is unchanged and the score is still centered. Say what a still image cannot show (the animation).

### 6.4 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is listening on the ports you used.
- The python processes for the `godot-ai` MCP server (ports 8001 and 8002) belong to the session. Do not stop them and do not count them as leftovers.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 7. Out of scope

- Any change to point accounting, the multiplier maths, the drain timing, or the rows layout.
- Sounds, new effects, or pulses on anything not listed (the stack row, the base number, the outlines).
- Stacking or "recoil memory" for pulses.
- Any other feature, refactor, or file.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are.
- Committing anything.

---

## 8. Risks

1. **Where the worth pulse lands.** At a line's completion the row switches to the next line's values in the same frame, so the pulse is on the new line's worth. This reads as "the number ticks over". If the user wants the finished line's value to pulse before switching, that is a small follow-up.
2. **Brightness maths.** The number's flash is relative to the container's resting brightness. If `scoreBrightness` is `0` the ratio is guarded and the flash is skipped.
3. **Depth on a child.** The depth move now happens on the number, not the container. It should look the same, but this is the one visual detail to check by eye.
4. **Defaults are guesses.** The three new pulse values are starting values to tune by eye.
5. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 9. Approval checklist

- [ ] The multiplier pulses only when its value changes; the worth pulses at each completed line; the overall number pulses only when a drain finishes.
- [ ] The overall pulse affects only `#scoreValue`; `#score` and the rows are never animated by it.
- [ ] The equation row is split into base, multiplier and worth parts; a draining stack keeps its last equation until the drain ends.
- [ ] Snaps (force-finish, config toggles) do not pulse.
- [ ] Accounting unchanged; the plan 027 bookkeeping test still passes.
- [ ] Three new CONFIG values; the old beat CONFIG comments updated.
- [ ] Rules updated; plan 028 gets one sentence; `info.txt` is `0.11.0`.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.11.0`. Tested on the page served over local HTTP at 1280×800, with the plan 024 shims, `CONFIG.straightLineFlickRequired = false`, and the page's `words` array overwritten (`["ri","ve"]`). The project's word list was not edited. `Element.prototype.animate` was wrapped before play to log every call (element, keyframes, time). A 50 ms sampler recorded the equation parts and the overall text. Test-only settings: `wordBankConsumeRate` was lowered for the screenshots and `bankDrainRate` and `bankDrainMaxDuration` were changed for one screenshot. All were restored to 20, 40 and 3.

**Static (6.1):**
- `node --check script.js` passes.
- `triggerScoreBankBeat(` appears once besides its definition: the drain-finish site (`if (drainFinished) triggerScoreBankBeat();`). The call in `triggerNewlyCompletedAimLineBeats()` is now `pulseBankRowWorth(batch)`.
- No `scoreEl.animate`, `scoreEl.style.transform` or `scoreEl.style.filter` remain. The container is never touched by the beat. `scoreTransformAtDepth` and the container/generation state were removed. `scoreBrightnessFilter` stays, because the number's filter uses it.
- The lines that add to `bankedScore` are unchanged (`git diff` shows no change to any of them in this turn).

**Animation log (6.2):** one chain of three perfect words (`ri`, `ve`, `ri`), then a broken `ve`.
- Animate calls by element: `#scoreValue` 1, `.bank-eq-mult` 2, `.bank-eq-worth` 6.
- `#score`, `.bank-rows` and `.bank-row-pair`: **0** calls, at any time.
- **Worth:** the stack had 6 lines (connectors included) and the worth span was animated 6 times, once per completed line.
- **Multiplier:** the displayed multiplier went `1` → `1.2` → `1.4`, and the multiplier span was animated 2 times. There was no call on first appearance (the stack's first `1`), and none on lines at the same multiplier.
- **Overall:** one call on `#scoreValue`, at 32058 ms. The sampler saw the drain end at 32086 ms (within one 50 ms sample). None occurred during eating.
- **Overall keyframes** (duration 100 ms, 50 ms in and 50 ms out):
  - offset 0: `transform: translateZ(0px) scale(1)`, `filter: brightness(1)`
  - offset 0.5: `transform: translateZ(10px) scale(1.2)`, `filter: brightness(1.3333333333333333)` (flash 1 ÷ rest 0.75)
  - offset 1: `transform: translateZ(0px) scale(1)`, `filter: brightness(1)`
- **Last equation during the drain:** 60 draining samples still showed the last line's worth; the rows were removed when the drain ended (`rowsAfter` 0).
- **Bookkeeping (plan 027 check):** banked difference 134.8336076523855, sum of logged points 124.43360765238552 + 10.4. **Absolute error 2.8e-14.**
- **Row nodes:** `pairsAdded` 1 = `batchesCreated` 1. No row nodes are created in frames.
- Overall final `135` = `formatScore(134.83)`. **No console errors.**

**Two stacks:** a long stack, then a second word finished with a missed link while the first was still eating.
- Two pairs were on screen together (maximum 2).
- Animate calls: `#scoreValue` 2 (at 74333 ms and 80559 ms, against drain ends observed at 74333 ms and 80585 ms), `.bank-eq-worth` 7 (equal to the 7 commits across both stacks), `.bank-eq-mult` 2 (stack A's `1` → `1.2` → `1.4`; stack B's single `1` did not pulse).
- No animate call on the container or the rows.
- Bookkeeping: banked difference 139.60841072311888, sum 127.2084107231189 + 12.4, **error 2.8e-14**. Final `544` = `formatScore`.

**Snaps (no pulse):**
- `setAimTyperStraightLine(false)` mid-eat: 0 animate calls in the 300 ms after the snap. Rows removed, overall `270` = `formatScore`.
- `wordBankingEnabled = false` mid-eat with `applyConfig()`: 0 animate calls. Rows removed, overall `404` = `formatScore`.

**Restart, not stack:** two `pulseBankRowElement` calls on the same element left **1** running animation on it, and the element holds one reference to it.

**Look (6.3), 1280×800, camera at yaw 0 and pitch 0:**
- Mid-eat (eating slowed for the shot): the row reads `17.6 × 1 = 17.6` with stack total `30.1`, and the overall `544` is centred. The row sits in the gap between the keyboard and the score.
- Mid-drain (drain slowed and uncapped for the shot): the row keeps its last equation `17.3 × 1.4 = 24.2`, the stack total reads `123.6`, and the overall `690` is centred.
- In the mid-drain frame the key labelled `i` drew without its letter. I did not investigate it. The capture was also 800×600, where the earlier ones were 800×500.
- A still image cannot show the pulses: the scale, the depth move and the brightness flash all happen over 100 ms (the row pulses over 380 ms), so the shots show only the layout and the values.

**Deviations and gaps**
1. **Visual feel not checked.** The depth move now happens on the number, not the container (the plan's risk 3). I could only check the keyframes and the counts. Someone should look at it by eye.
2. **Pulse timing not compared with consumption.** The worth pulses were counted per completed line, but I did not compare each pulse's time with the consumed-degrees value at that line's end.
3. **Removed `scoreBankBeatGeneration` and `scoreBankScaleAnimation`.** The plan asks for one animation reference for the number. A finish callback now only clears the reference when it is still the current one, which replaces the generation counter.
4. **Not run:** a live check of two drains finishing in the same frame. The code pulses once in that case, but I did not force it.
