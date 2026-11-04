# 026 — Chain multiplier (display only)

**Status:** implemented in `0.8.0`. Applied to points by plan 027 in 0.9.0. The badge was replaced by the bank equation rows in plan 028 (0.10.0). See the verification section at the end.
**Current project version:** `0.7.0`.
**Implementation version:** `0.8.0` — new feature, so a minor bump per `CLAUDE.md`.
**Builds on:** perfect word stacking (`perfectWordStackingEnabled`) and the score counter.

---

## 1. What the user asked for

> Add a multiplier that increases for each word in the chain. x 1, then x 1.2, then x 1.4, and so on. It multiplies each point that comes in. For now just keep the score as it is, then show the x 1.2 number while keeping the text centered.

### 1.1 Reading of the request (confirm before implementing)

- **"The chain"** is the stack from perfect word stacking: words whose letters are all joined by straight lines or same-key stays, and whose connector to the next word is also straight or a same-key stay. A word counts toward the chain only once it is **confirmed** (the next word's first correct click lands a straight connector or is a same-key stay).
- **The multiplier** for the word being typed is `1 + step × (number of confirmed words in the stack)`, with `step = 0.2`. A fresh word is x1; after one confirmed word the next word is x1.2; after two, x1.4; and so on.
- **A break resets it to x1.** Whenever the stack is eaten, the count goes back to zero.
- **This plan is display only.** The multiplier is **not** applied to any points yet. Scoring, banking, consumption and the score value stay exactly as they are. The multiplier number is shown next to the score, and the score number stays **centered exactly where it is today**.
- **A later step** will apply the multiplier to incoming points. This plan prepares one function that returns the multiplier value for that step, but does not call it from any scoring code.

---

## 2. Source-of-truth audit (current code, `0.7.0`)

- **Stacking state** in `script.js`: `heldWordAwaitingConnector`, `currentWordHasMissedLink`, `appliedPerfectWordStacking`.
- **Stacking logic** is in `fireAtCrosshair()`:
  - on the first letter of a word, if `heldWordAwaitingConnector` is true, it sets it false, then either calls `beginCompletedWordBankTransfer()` (no straight connector and no same-key stay: the held stack is eaten) or does nothing more (connector confirmed: the held word joins the stack);
  - on word completion, a word with no missed link is held (`heldWordAwaitingConnector = true`); otherwise, if word banking is on, `beginCompletedWordBankTransfer()` eats the word and the held stack.
- **Other places that clear the held state** (each has `heldWordAwaitingConnector = false`): `setAimTyperStraightLine()` when disabling, and in `applyConfig()` when word banking is turned off, when it is turned on, and when stacking is turned off while a word is held.
- **`beginCompletedWordBankTransfer()`** is the single function that eats a completed word plus any held stack. Every "stack eaten" event goes through it.
- **Score DOM** (`index.html`): `<div id="score" class="score" aria-label="Banked points"><span id="scoreValue" class="score-value">0</span><span id="scoreOriginVisualizer" ...></span></div>`.
- **Score CSS** (`style.css`): `.score` is `position: absolute; left: 50%; top: 100%` with `transform: translate3d(calc(-50% + offsetX), offsetY, offsetZ)`, so it centers on its own width. `.score-value` is an `inline-block`; the beat scales only that inner span. `.score-origin-visualizer` is already an absolutely positioned child, so a child can be added without changing the container's width.
- **CONFIG → CSS variables** for the score are set in `applyConfig()` (`--score-font-size`, `--score-color`, and so on).
- **Rules** (`docs/project_rules.txt`, `SCORE COUNTER`): "no labels, badges, combo text… unless explicitly requested". This request is that explicit request, so that bullet is amended (section 8).

---

## 3. Design

### 3.1 State and helpers (`script.js`)

Add near the other stacking state:

```js
let chainWordCount = 0;   // confirmed words currently held in the perfect-word stack.
let chainMultiplierEl = null;
let chainMultiplierShownText = "";
```

Add, near `updateScoreDisplay()`:

```js
function chainMultiplierValue() {
  const step = Number(CONFIG.chainMultiplierStep);
  const safeStep = Number.isFinite(step) && step >= 0 ? step : 0.2;
  return 1 + safeStep * chainWordCount;
}

function formatChainMultiplier(value) {
  // 1 -> "x1", 1.2 -> "x1.2", 2 -> "x2". Rounded to 2 decimals to hide float noise.
  return `x${Math.round(value * 100) / 100}`;
}

function updateChainMultiplierDisplay() {
  if (!chainMultiplierEl) return;
  chainMultiplierEl.classList.toggle("is-hidden", !CONFIG.chainMultiplierEnabled);
  const text = formatChainMultiplier(chainMultiplierValue());
  if (text === chainMultiplierShownText) return;
  chainMultiplierShownText = text;
  chainMultiplierEl.textContent = text;
}

function setChainWordCount(count) {
  chainWordCount = Math.max(0, Math.floor(count));
  updateChainMultiplierDisplay();
}
```

`chainMultiplierValue()` is the single value a later step will use to scale incoming points. **In this plan it is called only by `updateChainMultiplierDisplay()`.** It must not be referenced from any scoring, banking, or consumption function.

### 3.2 When the count changes

- **Increase by one when a held word is confirmed.** In `fireAtCrosshair()`, in the first-letter block, inside `if (heldWordAwaitingConnector) { … }`, after `heldWordAwaitingConnector = false;`: if the connector is confirmed (that is, the existing condition `!committedLineRef && !stayedOnSameKey` is **false**), call `setChainWordCount(chainWordCount + 1)`. Do not change the existing eat logic. Write it as an `else` of the existing `if`.
- **Reset to zero whenever the stack is eaten.** At the very top of `beginCompletedWordBankTransfer()`, **before** the `if (!CONFIG.wordBankingEnabled) return 0;` early return, call `setChainWordCount(0)`. This covers all three eat paths (connector failed, word finished with a missed link, stacking turned off while held) and the non-stacking mode where every word is eaten at once.
- **Reset to zero where the held state is cleared outside `fireAtCrosshair()`.** Search `script.js` for every `heldWordAwaitingConnector = false` outside `fireAtCrosshair()` and add `setChainWordCount(0)` next to it: `setAimTyperStraightLine()` (when disabling), and `applyConfig()` (word banking off, word banking on, stacking off while held). If the stacking-off branch calls `beginCompletedWordBankTransfer()` the reset already happens, but add the explicit call anyway so the count is cleared even when word banking is off.
- **Initial value** is `0`, so the display starts at `x1`.

The count therefore always equals the number of confirmed words in the held stack. A word that has just finished and is waiting for its connector is **not** counted until the next word's first click confirms it, so the display never jumps up and then back down.

### 3.3 Display element (`index.html`)

Add one span inside `#score`, after `#scoreOriginVisualizer`:

```html
<span id="chainMultiplier" class="chain-multiplier" aria-hidden="true">x1</span>
```

In `script.js`, next to the other element lookups: `chainMultiplierEl = document.getElementById("chainMultiplier");`. Call `updateChainMultiplierDisplay()` once from `applyConfig()` (so CONFIG changes and the first load render it).

### 3.4 Centering (`style.css`)

The multiplier must not change the score's position. Position it **absolutely** to the right of the score container, so it adds no width to `.score` and `translateX(-50%)` keeps centering the score text exactly as before:

```css
.chain-multiplier {
  position: absolute;
  left: calc(100% + var(--chain-multiplier-gap));
  top: 50%;
  transform: translateY(-50%);
  font-size: var(--chain-multiplier-font-size);
  line-height: 1;
  opacity: var(--chain-multiplier-opacity);
  pointer-events: none;
}

.chain-multiplier.is-hidden {
  display: none;
}
```

Color, font family and weight are inherited from `.score`. The multiplier therefore follows the score's world depth and brightness (it moves and flashes with the bank beat) but is **not** scaled by the beat, because the beat scales only `.score-value`. This is intended.

### 3.5 CONFIG (`script.js`) and CSS variables

Add after the score values, with one-line comments in the existing style:

```js
chainMultiplierEnabled: true,   // true = show the chain multiplier next to the score.
chainMultiplierStep: 0.2,       // multiplier added per confirmed word in the chain (x1, x1.2, x1.4, ...). Display only for now.
chainMultiplierFontSize: 20,    // px.
chainMultiplierGap: 14,         // px between the score number and the multiplier.
chainMultiplierOpacity: 0.6,    // 0-1.
```

In `applyConfig()`, next to the `--score-*` variables:

```js
root.style.setProperty("--chain-multiplier-font-size", `${Math.max(1, Number(CONFIG.chainMultiplierFontSize) || 20)}px`);
root.style.setProperty("--chain-multiplier-gap", `${Number(CONFIG.chainMultiplierGap) || 0}px`);
root.style.setProperty("--chain-multiplier-opacity", String(clamp(Number(CONFIG.chainMultiplierOpacity) || 0, 0, 1)));
```

(Use the existing validation helpers where they fit. `0` is a valid opacity.)

The defaults are starting values to tune by eye.

### 3.6 What does not change

- No change to `bankedScore`, `pendingWordPoints`, `landedLinePoints`, `bankPoints`, `keyOutlinePoints`, banking, consumption, the score beat, or `formatScore()`.
- No new animation or flash on the multiplier. It is plain text that changes.
- Stacking, outlines, aim lines, sound and word flow behave exactly as before.

---

## 4. Behavior examples

| Moment | Stack | Display |
| --- | --- | --- |
| Page load | empty | x1 |
| Word 1 completed, all letters joined | word 1 held, not yet confirmed | x1 |
| Word 2's first letter clicked with a straight connector | word 1 confirmed | x1.2 |
| Word 2 completed perfectly, word 3's first letter clicked with a straight connector | words 1–2 confirmed | x1.4 |
| Word 3's first letter clicked with no straight connector | stack eaten | x1 |
| A letter in word 4 has no straight line | word 4 finishes, stack eaten | x1 |
| `perfectWordStackingEnabled` turned off mid-chain | held word eaten | x1 |

---

## 5. Implementation steps

1. `script.js`: add the CONFIG values (3.5), state and helpers (3.1), the element lookup, and the `applyConfig()` variables and display call.
2. `script.js`: add the increase hook and the reset hooks (3.2).
3. `index.html`: add the span (3.3).
4. `style.css`: add the two rules (3.4).
5. Docs and version (section 8).
6. Test (section 6) and clean up.

---

## 6. Tests

Report real results for each. Do not claim a pass without evidence.

### 6.1 Static

- `node --check script.js` passes.
- Search `script.js` for `chainWordCount`, `chainMultiplierValue` and `setChainWordCount`. Confirm they appear **only** in: the new helper functions, the increase hook in `fireAtCrosshair()`, the reset hooks, and `beginCompletedWordBankTransfer()`'s single reset call. In particular, confirm **none** appears inside any function that reads or writes `bankedScore`, `pendingWordPoints`, `landedLinePoints`, `bankPoints` or `keyOutlinePoints` except the one `setChainWordCount(0)` at the top of `beginCompletedWordBankTransfer()`.
- `git diff` shows changes only in `index.html`, `script.js`, `style.css`, `info.txt`, `docs/project_rules.txt` and this plan file.

### 6.2 Page load and layout

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Confirm:

- no console errors;
- `#chainMultiplier` exists inside `#score` and reads `x1`;
- the **score number stays centered**: measure `#scoreValue.getBoundingClientRect()` with the multiplier hidden (`CONFIG.chainMultiplierEnabled = false; applyConfig()`) and with it shown at `x1` and at `x2` (set `chainWordCount` directly via `setChainWordCount(5)` for the test). The horizontal center of `#scoreValue` must be identical in all three cases (within 0.5 px);
- the multiplier sits to the right of the score number: its left edge is at least `chainMultiplierGap` px right of the score value's right edge, and it is vertically centered on it;
- with `CONFIG.scoreEnabled = false` the multiplier is hidden along with the score.

### 6.3 Chain behavior (real-pipeline test)

Use the shims from plan 024 section 8.3 (rAF on `setTimeout` 16 ms, `aimedKey` by aim geometry, fake pointer lock, stub `AudioContext`, key centers from `aimInsideKeyBase`). For this test it is allowed to set `CONFIG.straightLineFlickRequired = false` so flicks reliably land; the chain counter does not depend on the flick gate. It is also allowed to overwrite entries of the `words` array in the page console to build the chains below (test only; do not edit the project's word list). Play by `mousemove` flicks and `fireAtCrosshair()`:

- **Perfect run:** the display goes `x1` → `x1.2` (after word 2's first click) → `x1.4` (after word 3's first click).
- **Break mid-word:** one letter without a straight line. At that word's completion the stack is eaten and the display shows `x1`.
- **Connector fail:** finish a perfect word, then click the next word's first letter with no line. The display goes to `x1` at that click.
- **Same-key stay as connector:** a word ending in `a` followed by a word starting with `a`, clicked without leaving the key, counts as confirmed (display steps up).
- **Mid-chain config toggles:** with a chain at `x1.4`, set `CONFIG.perfectWordStackingEnabled = false` and call `applyConfig()`; set `CONFIG.wordBankingEnabled = false` and `applyConfig()`; call `setAimTyperStraightLine(false)`. Each leaves the display at `x1`.
- **Multiplier is display only:** the final `bankedScore` of a run must come only from aim-line and outline points. Show that nothing multiplied it: run the same scripted perfect chain with `CONFIG.chainMultiplierStep = 0` and with `0.2` in the same page session, using identical scripted input, and confirm the banked totals match within normal run-to-run variation of the flicks, or, if the flicks vary too much, rely on the 6.1 search result and say so.
- No console errors during the whole play-through.

### 6.4 Look

Take screenshots at 1280×800 with the multiplier at `x1` and at `x1.4` (set `chainWordCount` directly). Confirm the score looks as before and the multiplier is a small, dimmer text to its right. Say what the screenshot does and does not show.

### 6.5 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is listening on the ports you used and that no python, node or headless-browser process you started is left.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 7. Out of scope

- Applying the multiplier to points. That is the next step and needs its own plan.
- Any animation, flash, scale or sound on the multiplier or when it steps up.
- A cap on the multiplier, other rules for what counts as a chain, or any change to perfect word stacking.
- Changing `formatScore()`, the score position, the score beat, or the score rounding.
- Any other feature, refactor, or file.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are.
- Committing anything.

---

## 8. Documentation and version

1. `docs/project_rules.txt`, `SCORE COUNTER`: amend the last bullet to read: "Keep score presentation plain: no labels, badges, rankings, high-score pressure, or animated reward treatment unless explicitly requested. The chain multiplier text next to the score is the explicitly requested exception." Keep the other bullets.
2. `docs/project_rules.txt`: add a new section after `PERFECT WORD STACKING`:

```text
CHAIN MULTIPLIER
----------------
- A plain multiplier number (for example `x1.2`) is shown to the right of the score. It does not move the score: the score number stays centered exactly as before.
- The multiplier for the word being typed is `1 + chainMultiplierStep × confirmed words in the perfect-word stack` (default step 0.2: x1, x1.2, x1.4, ...). A word is confirmed when the next word's first correct click lands a straight connector or is a same-key stay. A word that has finished but is still waiting for its connector is not counted yet.
- Any event that eats the stack (a broken link, a failed connector, turning stacking, word banking or the straight-line system off) resets it to x1.
- The multiplier is display only for now. It must not be applied to points until the user explicitly asks. `chainMultiplierValue()` exists for that later step and is currently called only by the display.
- `chainMultiplierEnabled`, `chainMultiplierStep`, `chainMultiplierFontSize`, `chainMultiplierGap` and `chainMultiplierOpacity` are CONFIG values.
```

3. `info.txt`: `0.7.0` → `0.8.0`.
4. At the end of this file, add a short `## Implementation verification` section with the real results from section 6, and update the `**Status:**` line.

Do not edit `docs/ideas.txt` or any historical plan.

---

## 9. Risks and open decisions

1. **Format.** The text reads `x1.2` (no space, trailing zeros trimmed, so `x1` and `x2`). The user wrote it as "x 1.2". If a space is wanted, it is a one-character change in `formatChainMultiplier()`.
2. **When it steps up.** It steps up at the first click of the next word (confirmation), not when a word is finished, so it never rises and then falls back. If the user wants it to rise as soon as a perfect word finishes, that is a different rule and should be requested.
3. **When it is applied later.** The first-letter click commits the incoming connector line's points *before* the confirmation hook runs. When the next step applies the multiplier, the plan for it must decide which multiplier the connector line's points use (the new word's, which needs the increase to run first). This plan does not decide that, because nothing is applied yet.
4. **Beat and depth.** The multiplier moves with the score in depth and flashes with the bank beat brightness, but is not scaled. If it looks odd, it can be moved out of the score container later.
5. **Unbounded.** There is no cap. A long chain shows large numbers such as `x5.4`. The stack has no size limit today either.
6. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 10. Approval checklist

- [ ] The multiplier text sits to the right of the score; the score number stays centered exactly as before.
- [ ] `x1` at the start, then `x1.2`, `x1.4`, … per confirmed word; any stack-eating event resets it to `x1`.
- [ ] A finished word waiting for its connector is not counted until confirmed.
- [ ] Display only: no scoring, banking, consumption or beat code uses the multiplier.
- [ ] Five CONFIG values and three CSS variables added; hidden when the score is hidden or `chainMultiplierEnabled` is false.
- [ ] Rules updated (amended bullet plus new section); `info.txt` is `0.8.0`.
- [ ] Static, layout, chain, and look tests run, with real results reported.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.8.0`. Tested on the page served over local HTTP at 1280×800, with the plan 024 shims and `CONFIG.straightLineFlickRequired = false` for the chain tests. The `words` array was overwritten in the page only (`["ri","ve"]` and `["sa","ax"]`). The project's word list was not edited.

**Static (6.1):**
- `node --check script.js` passes.
- Searching `script.js` for `chainWordCount`, `chainMultiplierValue` and `setChainWordCount` finds them only in: the helpers (`chainMultiplierValue`, `updateChainMultiplierDisplay`, `setChainWordCount`), the increase hook in `fireAtCrosshair()`, the reset at the top of `beginCompletedWordBankTransfer()`, and the resets next to each `heldWordAwaitingConnector = false` outside `fireAtCrosshair()` (in `setAimTyperStraightLine()` and `applyConfig()`).
- `chainMultiplierValue()` is called only by `updateChainMultiplierDisplay()`. No scoring, banking, consumption or beat code reads the count or the multiplier.
- Two deviations from the literal wording of the "except" rule. `setAimTyperStraightLine()` also writes `pendingWordPoints`, and `applyConfig()` also writes `bankedScore` and `pendingWordPoints` in the same functions as the reset calls. Those calls only write the count. They do not read it for points.
- `git diff` changes only `index.html`, `script.js`, `style.css`, `info.txt` and `docs/project_rules.txt`, plus this plan file (untracked).

**Page load and layout (6.2), at 1280×800:**
- No console messages on a fresh tab. An earlier load threw `Cannot access 'chainMultiplierEl' before initialization` (see Deviations); the fresh tab is clean.
- `#chainMultiplier` is inside `#score` and reads `x1` at load.
- Score value horizontal center, measured with `getBoundingClientRect()`:

| State | Score center X (px) | Score width (px) | Multiplier left minus score right (px) | Vertical centre difference (px) |
| --- | --- | --- | --- | --- |
| Hidden (`chainMultiplierEnabled = false`) | 640.000 | 19.2 | n/a (display none) | n/a |
| x1 | 640.000 | 19.2 | 14.00 | 0.00 |
| x2 (`setChainWordCount(5)`) | 640.000 | 19.2 | 14.00 | 0.00 |
| x1.4 (`setChainWordCount(2)`) | 640.000 | 19.2 | 14.00 | 0.00 |

  The score centre is identical in all states (within 0.5 px, in fact exactly). The score width does not change.
- With `CONFIG.scoreEnabled = false`, `#score` has `display: none` and the multiplier has width 0. With the score shown again, the multiplier is shown again.

**Chain behavior (6.3):**
- **Perfect run** (`ri`, `ve`, `ri`, `ve`): after each word's letters, `x1` (first word, teleported first letter) → `x1.2` (after `ve`'s first click confirms `ri`) → `x1.4` → `x1.6`. **Pass.**
- **Break mid-word** (second letter of `ri` teleported, so no straight line): `r` shows `x1.8` (confirms the held `ve`), and at the word's completion the display goes to `x1`. **Pass.**
- **Connector fail:** a held `ve`, then `ri` confirmed (`x1.2`), then `ve`'s first letter teleported (no connector) shows `x1` at that click. **Pass.**
- **Same-key stay:** `sa` completed and held (`x1`); `ax`'s first letter `a` clicked without leaving the key shows `x1.2`. **Pass.**
- **Mid-chain toggles** from `x1.4` each showed `x1`: `perfectWordStackingEnabled = false` + `applyConfig()` (`x1`); stacking back on (`x1`); `wordBankingEnabled = false` + `applyConfig()` (`x1`); banking back on (`x1`); `setAimTyperStraightLine(false)` (`x1`). **Pass.**
- **Display only:** the same scripted chain (`ri`, `ve`, `ri`, `ve`, then a broken `ri`) was run with `chainMultiplierStep = 0` and `0.2`. The banked points gained were:
  - step 0: 132.912, 133.081, 132.402
  - step 0.2: 133.351, 132.654
  
  The spread is about 0.95 points, which is flick-to-flick noise. With step 0.2 the display read `x1.2` to `x1.8`, but the banked gain did not change. **Pass, within flick variation.**
- No errors were recorded during the chain runs (the `window` error and unhandled-rejection listeners recorded nothing).

**Look (6.4), 1280×800, camera at yaw 0 and pitch 0:**
- With the multiplier at `x1`, the score reads `0` with a small, dimmer `x1` to its right.
- With the multiplier at `x1.4` (`setChainWordCount(2)`), the score still reads `0` in the same place, and the multiplier reads `x1.4`.
- The screenshots show the layout only. I could not judge the feel or the exact dimness. The first screenshot was taken right after a reload, and its keyboard looked slightly more rotated than the second, which I did not investigate.

**Deviations from the plan**
1. **Stacking turned off with no word held.** The plan resets the count only when a word is held at that moment. A chain can be joined but unheld (after a confirmation the stack stays on screen with no held word), and then the old code left the count unchanged. The plan's own test expects `x1` there. I added an unconditional reset when `perfectWordStackingEnabled` goes from on to off. Words that are already joined stay on screen, as they did before, so the display and the stack can briefly differ. This needs your confirmation.
2. **Declaration location of `chainMultiplierEl`.** The plan puts the state near the stacking state. The element lookup is at the top of the script, which runs first, so `let chainMultiplierEl` is declared next to the other element lookups instead. The first version threw a temporal-dead-zone error on load (`Cannot access 'chainMultiplierEl' before initialization`). It was fixed before the tests above.
3. **The "except" rule and the reset sites.** See the static section above.

**Not run:** a pixel comparison with the pre-change build, and any check of animation or feel (the plan adds none).
