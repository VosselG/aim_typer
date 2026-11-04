# 027 — Apply the chain multiplier to points

**Status:** implemented in `0.9.0`. See the verification section at the end.
**Current project version:** `0.8.0`.
**Implementation version:** `0.9.0` — scoring behavior changes, so a minor bump per `CLAUDE.md`.
**Builds on:** plan 026 (chain multiplier display). That plan deliberately left the multiplier display-only; this plan is the "multiplies each point that comes in" step the user asked for.

---

## 1. Goal

Multiply every point that comes in by the current chain multiplier (x1, x1.2, x1.4, …), so a longer perfect-word chain pays more. Change nothing else.

Points that come in are:

1. **Aim-line points** when a landed stroke is committed to the current word.
2. **Key-outline points** when a clicked key's outline token is created.

---

## 2. Source-of-truth audit (current code, `0.8.0`)

- `chainWordCount` counts confirmed words in the held perfect-word stack. `chainMultiplierValue()` returns `1 + step × chainWordCount`. It is currently called only by the display.
- **Aim-line points.** `commitLandedStrokeToCurrentWord()` does `const points = Math.max(0, landedLinePoints); pendingWordPoints += points;` and later `group.bankPoints = points;`. The bank transfer (`beginCompletedWordBankTransfer()`) builds its entries from `group.bankPoints` and reconciles them against `pendingWordPoints`, so multiplying here is enough: the animated count-up, the per-line score beats, and the final banked total all follow.
- **Outline points.** `registerCorrectClickKeyOutline()` creates a token with `points: Math.max(0, Number(CONFIG.keyOutlinePoints) || 0)`. Those points are paid later, when the eating reaches the key (`updateKeyOutlineReleases()`, `releaseAllKeyOutlines()`), after the stack was already reset by `beginCompletedWordBankTransfer()`. The payout reads `token.points`, so the multiplier must be **locked into the token when the click happens**.
- **Immediate-banking path** (`wordBankingEnabled: false`): `consumeStraightLineForCorrectClick()` adds `earned = landedLinePoints` straight to `bankedScore`. The chain only exists while word banking and stacking are on (the count is reset to 0 whenever banking is turned off), so the multiplier is always x1 there. **Leave that path untouched.**
- **Order of events inside `fireAtCrosshair()` on a correct click** (this fixes which multiplier each point sees):
  1. `consumeStraightLineForCorrectClick()` commits the incoming aim line, if any. `chainWordCount` is still the value *before* this click.
  2. The stacking block runs. On the first letter of a word it either confirms the held word (`setChainWordCount(chainWordCount + 1)`) or eats the stack (`beginCompletedWordBankTransfer()` resets the count to 0).
  3. `registerCorrectClickKeyOutline()` creates this click's outline token. `chainWordCount` already includes step 2.

---

## 3. Design decisions (made with the user's request in mind)

1. **Which points:** aim-line points and key-outline points. Both are "points that come in".
2. **Lock at the click, not at the bank.** Each point carries the multiplier from the moment it was earned. A stack that is eaten later still pays exactly what each point was worth when earned, even though the display resets to x1 when eating starts.
3. **The connector line** (the aim line from a held word's last key into the next word's first key) is committed in step 1 above, before the held word is confirmed, so it gets the **pre-confirmation** multiplier, the same one the held word's own lines had. This matches the existing rule that the connector line is part of the stack.
4. **The first letter's outline of the new word** is registered in step 3, after the confirmation or reset, so it gets the new word's multiplier (stepped up if the connector was confirmed, x1 if the stack was eaten).
5. **Word lines and letters** typed inside a word use that word's multiplier: word k of a chain is typed at `1 + step × (k − 1)`.
6. **Consumption is untouched.** The fixed-rate eating, score count-up and beats are driven by stored per-line `bankPoints`, which now hold the multiplied values. No timing changes.
7. **`chainMultiplierEnabled: false` turns the whole feature off.** `chainMultiplierValue()` returns `1` when it is false, so the display is hidden and points are not multiplied. Update that CONFIG comment accordingly (it currently says display only).

---

## 4. Code changes (`script.js`)

1. `chainMultiplierValue()`: add an early `if (!CONFIG.chainMultiplierEnabled) return 1;` as its first line. Keep the rest.
2. `commitLandedStrokeToCurrentWord()`: change the first points line to
   ```js
   const points = Math.max(0, landedLinePoints) * chainMultiplierValue();
   ```
   Do not change `landedLinePoints` itself (it stays the unmultiplied base). `pendingWordPoints += points;` and `group.bankPoints = points;` stay as they are, so they now hold the multiplied value.
3. `registerCorrectClickKeyOutline()`: change the token's `points` to
   ```js
   points: Math.max(0, Number(CONFIG.keyOutlinePoints) || 0) * chainMultiplierValue(),
   ```
4. `CONFIG`: change the `chainMultiplierEnabled` comment to "true = show the chain multiplier next to the score and multiply incoming points by it." and the `chainMultiplierStep` comment to remove "Display only for now."
5. Nothing else. In particular do not touch `consumeStraightLineForCorrectClick()`, `beginCompletedWordBankTransfer()` (apart from the existing reset), the transfer loop, `updateKeyOutlineReleases()`, `releaseAllKeyOutlines()`, `formatScore()`, or the score beat.

The plan-026 static-search rule ("the chain names appear in no scoring function") no longer applies. The new, only allowed uses are the two `chainMultiplierValue()` calls above.

---

## 5. Behavior examples

Assume each aim line is worth 10 and each outline 1, and a chain of three perfect words with straight connectors.

| Point | Earned at | Multiplier it carries |
| --- | --- | --- |
| Word 1 lines and outlines | `chainWordCount = 0` | x1 |
| Connector line from word 1 into word 2 | click on word 2's first letter, before the confirmation | x1 (same as word 1) |
| Word 2's first-letter outline | after the confirmation, `chainWordCount = 1` | x1.2 |
| Word 2 lines and outlines | `chainWordCount = 1` | x1.2 |
| Connector line from word 2 into word 3 | before the confirmation | x1.2 |
| Word 3 lines and outlines | `chainWordCount = 2` | x1.4 |
| Chain breaks, stack is eaten | display resets to x1 | the points already earned keep their locked multipliers |
| New word after a failed connector | its first-letter outline registers after the reset | x1 |

---

## 6. Documentation and version

1. `docs/project_rules.txt`, section `CHAIN MULTIPLIER`:
   - Replace the bullet that says the multiplier is display only (and that it must not be applied to points until asked) with:
     ```text
     - The multiplier is applied to every point that comes in: aim-line points when a landed stroke is committed to the word, and key-outline points when the outline is created. Each point carries the multiplier it had when it was earned (locked at the click), so eating or resetting the chain later never changes what a point is worth.
     - The connector line from a held word into the next word's first key is committed before that word is confirmed, so it carries the pre-confirmation multiplier, the same as the held word's own lines. The next word's first-letter outline is created after the confirmation or reset, so it carries the new word's multiplier.
     - The immediate-banking mode (`wordBankingEnabled: false`) is never multiplied: the chain only exists while banking and stacking are on.
     - `chainMultiplierEnabled: false` turns the feature off completely: nothing is shown and no point is multiplied.
     ```
   - Keep the other bullets in that section.
2. `docs/project_rules.txt`, `CLICKED KEY OUTLINES`: change "Each outline is worth `keyOutlinePoints` (default 1)." so it ends "…and is multiplied by the chain multiplier at the moment of the click."
3. `docs/implement-plans/026-chain-multiplier-display.md`: add one sentence to its `**Status:**` line: `Applied to points by plan 027 in 0.9.0.` Edit nothing else in plan 026.
4. `info.txt`: `0.8.0` → `0.9.0`.
5. At the end of this file, add a short `## Implementation verification` section with the real results from section 7, and update the `**Status:**` line.

Do not edit `docs/ideas.txt` or any other historical plan.

---

## 7. Tests

Report real results for each. Do not claim a pass without evidence.

### 7.1 Static

- `node --check script.js` passes.
- Search `script.js` for `chainMultiplierValue(`. It must appear exactly in: its definition, `updateChainMultiplierDisplay()`, `commitLandedStrokeToCurrentWord()`, and `registerCorrectClickKeyOutline()`. Anywhere else is a failure.
- `git diff` touches only `script.js`, `docs/project_rules.txt`, `docs/implement-plans/026-chain-multiplier-display.md`, `info.txt` and this plan file.

### 7.2 Real-pipeline test with exact bookkeeping

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Use the shims from plan 024 section 8.3 (rAF on `setTimeout` 16 ms, `aimedKey` by aim geometry, fake pointer lock, stub `AudioContext`, key centers from `aimInsideKeyBase`). It is allowed to set `CONFIG.straightLineFlickRequired = false` and to overwrite entries of the `words` array in the page console for the test only (do not edit the project's word list).

Wrap two functions to log, per call:

- `commitLandedStrokeToCurrentWord`: the `landedLinePoints` before the call, `chainWordCount` before the call, and the committed group's `bankPoints` afterward.
- `registerCorrectClickKeyOutline`: after the call, `lastClickOutlineToken.points` and the `chainWordCount` at that moment.

Play a perfect chain of at least four words, then a final break. Required results:

- Every committed group has `bankPoints = landedLinePoints × (1 + 0.2 × chainWordCount before the commit)` (relative tolerance 1e-9).
- Every outline token has `points = keyOutlinePoints × (1 + 0.2 × chainWordCount at registration)`.
- **Connector rule:** for each connector line (the commit that happens on a word's first letter), the multiplier used equals the multiplier of the held word before it (count before the confirmation), not the new word's.
- **First-letter outline rule:** the first-letter outline of a word typed after a confirmed connector uses the stepped-up multiplier; after a failed connector it uses x1.
- **Exact payout:** record `bankedScore` before the chain starts and after everything has been eaten and all outlines released (wait until `wordBankTransfers` is empty and `keyOutlineTokens` is empty). The difference must equal the sum of every logged `bankPoints` plus every logged token `points` (absolute tolerance 1e-6). This proves nothing was lost or double counted and that points were locked at the click even though the display reset to x1 when eating started.
- The displayed score text equals the formatted `bankedScore` at the end.
- No console errors during the whole play-through.

### 7.3 Switches

- With `CONFIG.chainMultiplierEnabled = false`: the same kind of run produces `bankPoints = landedLinePoints` and token `points = keyOutlinePoints` exactly (x1), and `#chainMultiplier` is hidden.
- With `CONFIG.chainMultiplierStep = 0`: all multipliers are 1.
- With `CONFIG.wordBankingEnabled = false` (immediate banking): `bankedScore` rises by `landedLinePoints` exactly, with no multiplication, and no errors.
- With `CONFIG.perfectWordStackingEnabled = false`: every word is x1.

### 7.4 Look

Take one screenshot at 1280×800 mid-chain showing the multiplier next to the score. Confirm the layout from plan 026 is unchanged and the score is still centered. Say what the screenshot does and does not show.

### 7.5 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is listening on the ports you used.
- The python processes for the `godot-ai` MCP server (ports 8001 and 8002) belong to the session, not to you. Do not stop them, and do not count them as leftovers.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 8. Out of scope

- Any change to how the chain is counted, confirmed or reset (plan 026 stands).
- Changing the multiplier step, format, position, or look.
- Animation, flash or sound when the multiplier steps up or points are multiplied.
- A cap on the multiplier.
- Changing `formatScore()`, `scoreRounding`, the score beat, the fixed-rate consumption, or any timing.
- Any other feature, refactor, or file.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are.
- Committing anything.

---

## 9. Risks and open decisions

1. **Scores jump.** A long chain pays much more (word 6 is x2). That is the point of the feature, but old and new totals are no longer comparable. The step (`chainMultiplierStep`) is the tuning knob.
2. **Fractional points.** Multiplied points are not whole numbers, but the stored values stay exact and only the display rounds (`scoreRounding`, default 0). The count-up looks the same as before.
3. **Connector rule is a judgment call.** The connector pays the pre-confirmation multiplier, so the first word of a chain gets no bonus from its own connector. If the user prefers the connector to pay the new, higher multiplier, that means running the confirmation before the commit, which is a larger change to the click order and should be its own request.
4. **Display versus payout.** The shown multiplier is the one for the word being typed. Points earned earlier in the chain keep their lower multipliers, so the banked total is not simply "score × the number on screen". That is intended.
5. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 10. Approval checklist

- [ ] Aim-line points are multiplied in `commitLandedStrokeToCurrentWord()`; outline points in `registerCorrectClickKeyOutline()`; nowhere else.
- [ ] Each point's multiplier is locked when earned; later resets change nothing already earned.
- [ ] The connector line uses the pre-confirmation multiplier; the next word's first-letter outline uses the new one.
- [ ] Immediate-banking mode is untouched and never multiplied.
- [ ] `chainMultiplierEnabled: false` removes both the display and the multiplication.
- [ ] Exact bookkeeping test passes: banked difference equals the sum of logged multiplied points.
- [ ] Rules updated; plan 026 status gets one sentence; `info.txt` is `0.9.0`.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.9.0`. Tested on the page served over local HTTP at 1280×800, with the plan 024 shims, `CONFIG.straightLineFlickRequired = false`, and the page's `words` array overwritten (`["ri","ve"]`, and `["sa","ax"]` in earlier runs). The project's word list was not edited. `commitLandedStrokeToCurrentWord` and `registerCorrectClickKeyOutline` were wrapped in the page to log each commit and each outline token.

**Static (7.1):**
- `node --check script.js` passes.
- `chainMultiplierValue(` appears exactly four times: the definition (`function chainMultiplierValue()`), `updateChainMultiplierDisplay()`, `commitLandedStrokeToCurrentWord()` (`const points = Math.max(0, landedLinePoints) * chainMultiplierValue();`), and `registerCorrectClickKeyOutline()` (`points: … * chainMultiplierValue(),`). Nothing else.
- In this turn `script.js`, `docs/project_rules.txt`, `info.txt` and the two plan files were changed. `index.html` and `style.css` still show as modified in `git status` because plan 026's changes to them are not committed. This turn did not touch them.

**Bookkeeping (7.2), main run:** `ri` (first letter teleported), `ve`, `ri`, `ve`, then a broken `ri` (second letter teleported). Eight committed strokes and ten outline tokens were logged.

| Commit | Connector? | Count before | Multiplier | Landed | Logged `bankPoints` | Check |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | no | 0 | 1.0 | 24.8415 | 24.8415 | ✓ |
| 2 | yes | 0 | 1.0 | 17.6478 | 17.6478 | ✓ |
| 3 | no | 1 | 1.2 | 16.1086 | 19.3303 | ✓ |
| 4 | yes | 1 | 1.2 | 3.0107 | 3.6129 | ✓ |
| 5 | no | 2 | 1.4 | 24.8055 | 34.7277 | ✓ |
| 6 | yes | 2 | 1.4 | 17.3563 | 24.2988 | ✓ |
| 7 | no | 3 | 1.6 | 15.9856 | 25.5770 | ✓ |
| 8 | yes | 3 | 1.6 | 2.9993 | 4.7988 | ✓ |

- Every committed `bankPoints` equals `landed × (1 + 0.2 × count before the commit)` within 1e-9 relative. Connector commits (`count before` is the value before confirmation) match the rule.

| Token | Letter | Count at registration | Multiplier | Logged `points` | Check |
| --- | --- | --- | --- | --- | --- |
| 1 | r (first letter, `ri`) | 0 | 1.0 | 1 | ✓ |
| 2 | i | 0 | 1.0 | 1 | ✓ |
| 3 | v (first letter, after confirmed connector) | 1 | 1.2 | 1.2 | ✓ |
| 4 | e | 1 | 1.2 | 1.2 | ✓ |
| 5 | r (first letter) | 2 | 1.4 | 1.4 | ✓ |
| 6 | i | 2 | 1.4 | 1.4 | ✓ |
| 7 | v (first letter) | 3 | 1.6 | 1.6 | ✓ |
| 8 | e | 3 | 1.6 | 1.6 | ✓ |
| 9 | r (first letter, break word) | 4 | 1.8 | 1.8 | ✓ |
| 10 | i | 4 | 1.8 | 1.8 | ✓ |

- Every token's points equal `keyOutlinePoints × (1 + 0.2 × count at registration)`.
- **Exact payout:** banked score before 0.000 and after 168.83471112254034. Difference 168.83471112254034. Sum of logged `bankPoints` (154.83471112254034) plus sum of token points (14.000000000000002) is 168.83471112254034. **Absolute error 0**, well within 1e-6. The score text reads `169`, which equals `formatScore(bankedScore)`.
- **Connector-fail run** (`ri` held, `ve`'s first letter teleported, then `ve`, `ri` and a break): the first-letter outline of `ve` after the failed connector is `x1` (points 1). The first-letter outline of `ri` after a confirmed connector is `x1.2`. Banked difference 103.41365832606641 versus expected sum 103.41365832606631, **absolute error 9.9e-14**. The score text reads `794`.
- **Errors:** none. The `window` error and unhandled-rejection listeners recorded nothing across all runs.

**Switches (7.3):**
- **`chainMultiplierEnabled = false`:** all 8 commits have `bankPoints === landedLinePoints` exactly. All 10 tokens have `points === keyOutlinePoints` (1). `#chainMultiplier` has class `is-hidden` and `display: none`. Banked difference 132.7503906091453 versus expected sum 132.75039060914528 (difference 1.4e-14). **Pass.**
- **`chainMultiplierStep = 0`:** all 8 commits equal their landed value and all 10 tokens equal 1. The chain count still reached 3, but the multiplier stayed at 1. **Pass.**
- **`wordBankingEnabled = false` (immediate banking):** landed 24.66336694170316 before the click, and `bankedScore` rose by 24.663366941703202 on the click. Absolute error 4.3e-14, with no multiplication and no outline tokens or commits logged. **Pass.**
- **`perfectWordStackingEnabled = false`:** over `ri`, `ve`, `ri`, `ve` the display read `x1` for every word. All 7 commits and 8 tokens had count 0, and each commit's `bankPoints` equalled its landed value. **Pass.**

**Look (7.4), 1280×800, camera re-centred at yaw 0 and pitch 0:** a mid-chain state with a held `ri` and `ve` shows `794 x1.4` below the keyboard. The score is centred at X = 640.000 px, the same as in plan 026's layout check. Outline frames are visible on the recently clicked keys, along with the aim lines. The screenshot shows the layout and the text. It does not show whether the multiplied points feel right or how the count-up looks.

**Not run:**
- A before/after comparison of the score count-up animation. The plan does not require it, and I did not time it.
- The full exact check for the immediate-banking mode, beyond the single click described above.
