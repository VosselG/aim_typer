# 054 — Worth grows to the right, and numbers get thousands commas

**Status:** approved by the user, ready to implement.
**Current project version:** `0.33.2`.
**Implementation version:** `0.34.0` (minor: behavior change).
**Touches:** `render/01-constants.js` (one string), `render/08-webgl-renderer.js` (the worth layout only), `src/05-score-display.js`, `src/16-bank-rows.js`, `src/01-config.js` (one comment), `tools/replay/replay.js` (one expression), `docs/project_rules.txt`, `info.txt`.
**Do not touch:** anything else. No new CONFIG values, no new files, no goldens (do not re-record any), `docs/ideas.txt`, old plans.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane of the Claude app (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** Starting the python `ffserver.py` is allowed. If a step seems to need an external browser, stop and report.

---

## 1. Goal

Two changes to how numbers are shown.

**A. The worth (the result after `=`) grows to the right.** Today the worth is right-aligned in its slot, so when it gets more digits its left edge moves left, and when the slot grows the whole equation recenters. The user wants every piece of the equation to keep a fixed gap, with the worth starting at a fixed place and new digits appearing to the **right** of it. So: the worth is drawn **left-aligned**, starting right after the `=` and its gap, and its growth never moves anything to its left (the base, `×`, multiplier and `=` stay still while the worth grows).

**B. Thousands commas everywhere.** Every number is shown with a comma after each group of three integer digits: `1,000`, `1,000,000`. This applies to the overall number and to the base, multiplier and worth in the equation rows. Only the integer part is grouped (`1,234.5` stays `1,234.5`; the decimals are never grouped). Numbers below 1,000 are unchanged. Display only: values, scoring and banking do not change.

## 2. Exact changes

### 2.1 Comma helper — `src/05-score-display.js`
Add one function above `formatScore` (this file loads before `src/16` and before the renderer is created, so both can use it):

```js
// Thousands commas on the integer part of a number string ("1234567.5" -> "1,234,567.5").
function groupThousands(text) {
  const parts = String(text).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.join(".");
}
```

`formatScore` returns `groupThousands(Math.max(0, Number(value) || 0).toFixed(decimals))`. Nothing else in that file changes.

### 2.2 Rows — `src/16-bank-rows.js`
- `formatBankRowNumber` returns `groupThousands(Math.max(0, Number(value) || 0).toFixed(decimals))`.
- `formatBankRowMultiplier` returns `groupThousands(String(Math.round((Number(value) || 1) * 100) / 100))`.
Nothing else changes there (the text-change cache compares strings, which still works).

### 2.3 Comma glyph — `render/01-constants.js`
Line 15: `WEBGL_GLYPHS` becomes `"abcdefghijklmnopqrstuvwxyz0123456789.,×= "` (a `,` is added right after the `.`). Nothing else in the file. The atlas builds from this string, so the comma is drawn without any other change. (The street font used for the worth pulse uses the same string.)

### 2.4 Worth layout — `render/08-webgl-renderer.js`, in the row loop of the score draw (around lines 986 to 1016)
Change only these things:

1. **Remove the worth from the grow-only widths.** Delete the line `pair.maxW.worth = Math.max(pair.maxW.worth, wWorth);`. Leave `pair.maxW.base` and `pair.maxW.mult` and their uses exactly as they are, and leave the `maxW` object as it is (do not remove the `worth` field from where it is created).
2. **The worth's reserved width is only its configured width:** `const slotWorth = Math.max(0, Number(CONFIG.bankRowsWorthSlotChars) || 0) * zeroAdv;` (no `Math.max` with `pair.maxW.worth` any more). It is used only in `total`, so the row is centered as if the worth were that wide, and **a longer worth does not move the base, `×`, multiplier or `=`**; it just extends to the right past the reserved width.
3. **Left-align the worth:** `const worthX = worthStart;` (was `worthStart + slotWorth - wWorth`).
4. Update the comments next to those lines (the "Worth: right-aligned in its slot" comment and the comment about slots that "never shrink") so they say what is now true: the base and multiplier slots grow and never shrink; the worth is left-aligned at a fixed place and grows to the right, and only its configured slot width is used for centering.

Do not change anything else in this loop: the style-font worth (it is centered on the normal worth's center: `worthX + wWorth / 2` stays correct), the pulses, glow, glyph counts, base and multiplier alignment, the rows' vertical slots. Do not touch the overall number (it stays centered on `scoreOffsetX`).

### 2.5 Comment — `src/01-config.js`
The comment on `bankRowsWorthSlotChars` (line 125) becomes: `// width reserved for the worth when centering the equation, in digit-widths. The worth is left-aligned and grows to the right past it.` Do not change the value (6).

### 2.6 Replay tool — `tools/replay/replay.js`
Line 72: the score log must keep recording numbers without commas, so the existing goldens stay valid. Change `text: formatScore(scoreDisplayOverride ?? bankedScore)` to `text: formatScore(scoreDisplayOverride ?? bankedScore).replace(/,/g, "")`. Change nothing else in the file. (Goldens are never re-recorded; they must still match.)

### 2.7 Rules — `docs/project_rules.txt`
- BANK ROWS (line 497): after the sentence about whole numbers add: `Every number (the overall number, and the base, multiplier and worth) shows a comma after each group of three integer digits (1,000 and 1,000,000); decimals are never grouped.`
- BANK ROWS (line 500): replace the worth-slot bullet with: `The worth is drawn left-aligned, starting right after the = and its gap, so new digits appear to its right and nothing to its left moves. Only the width set by bankRowsWorthSlotChars is reserved for the worth when the equation is centered.`
- BANK ROWS (line 501): the sentence `...does not move while its numbers change, except when a slot grows, in which case it grows from its center.` becomes `...does not move while its numbers change, except when the base or multiplier slot grows, in which case it grows from its center. A growing worth never moves the rest of the equation.`
- Line 504 (worth style window): no change needed except where it says the worth "stays centered on its slot": make that `stays centered on the worth's own place`.
- WEBGL RENDERER / `Bank rows` bullet (line 527) and line 525: no change.
- If `bankRowsWorthSlotChars` is described anywhere else in the rules, make it match. Change nothing else.

### 2.8 Version — `info.txt`
`version: 0.34.0`.

## 3. Checks (built-in browser only, keep it short)

1. **`node --check`** on every file in `render/`, `src/` and `tools/`.
2. **Pure function test (Node, one-off script in your temp dir, delete afterwards):** copy `groupThousands` from `src/05-score-display.js` by reading the file and evaluating just that function, and check: `0`→`0`, `999`→`999`, `1000`→`1,000`, `12345`→`12,345`, `1234567`→`1,234,567`, `1000000`→`1,000,000`, `1234.5`→`1,234.5`, `1234567.891`→`1,234,567.891`, `1.4`→`1.4`. Report all.
3. **Goldens:** run the five golden replays in the built-in browser as in `docs/testing.txt` and compare each with `node tools/replay/compare_golden.js` (create that tool first if it does not exist: see step 10 of plan 053 for its spec). Every field must be `same` except `ua`. In particular `scoreLog` must match (that proves the comma strip in 2.6 works and nothing else changed). Do not re-record.
4. **Look at it in the built-in browser** (server and `resize_window` 1280x843 as in `docs/testing.txt`; use the normal game page, wait for the loading screen to finish). In the page, using `javascript_tool`, create one row and show the numbers (the `renderer` global is the game's renderer):
   ```js
   const h = renderer.createRowPair();
   renderer.setScoreVisible(true);
   renderer.setScoreText("1,234,567");
   renderer.setRowPart(h, "base", "1,234");
   renderer.setRowPart(h, "mult", "1.4");
   renderer.setRowPart(h, "worth", "9");
   ```
   Take a screenshot (zoom on the rows area under the keyboard). Then set the worth to `99`, `1,234`, `12,345`, `1,234,567`, `123,456,789` one after another, with a screenshot (or zoom) each. Confirm in the pictures: (a) the base, `×`, multiplier and `=` do not move at all between worth values; (b) the worth's left edge stays the same and it grows to the right; (c) commas show on the overall number, the base and the worth, and look like commas (not missing, not boxes). If a glyph is missing or wrong, stop and report. Then remove the row with `renderer.removeRowPair(h)` and reset the text.
5. **Console clean:** `read_console_messages`: no errors or warnings.
6. List anything you could not verify. Known: Firefox is not covered (the user plays in Firefox at 240 Hz); loading from `file://` is not covered.

### Cleanup (required)
`resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: the node check, the function test results, the five `compare_golden.js` outputs (all `same` except the skipped `ua`), what the pictures showed for each worth value, skipped checks, deviations, and a line saying no external browser was started.

---

## 4. For the user when you play

Open `index.html` as always. Numbers from 1,000 up have commas. In the equation rows, the base, `×`, multiplier and `=` stay put while the worth (the result) grows: it starts at the same spot right after the `=` and new digits appear on its right. The equation is centered as if the worth were `bankRowsWorthSlotChars` wide, so a long worth sticks out to the right of that. If it looks off-center to you with big numbers, `bankRowsWorthSlotChars` in `src/01-config.js` is the knob.

---

## Verification

Done on 2026-11-10 in the built-in browser only. `info.txt` is at version `0.34.0`. Nothing committed.

- **`node --check`** on every file in `render/`, `src/`, `tools/replay/` and `tools/measure/`: 0 failures.
- **Function test** (`groupThousands` read from `src/05-score-display.js`, one-off script in the scratchpad, deleted afterwards): 9 of 9 pass. `0`→`0`, `999`→`999`, `1000`→`1,000`, `12345`→`12,345`, `1234567`→`1,234,567`, `1000000`→`1,000,000`, `1234.5`→`1,234.5`, `1234567.891`→`1,234,567.891`, `1.4`→`1.4`.
- **Goldens** (`node tools/replay/compare_golden.js <result> <golden>`, result files from the built-in browser runs; goldens not re-recorded): `default`, `aimLerpEnabled-false`, `perfectStacking-false`, `straightFlickRequired-false`, `wordBankingEnabled-false`. Each prints `RESULT: all keys same except ua` and exits 0. `scoreLog` is `same` in all five, which confirms the comma strip in 2.6.
- **Visual check** (normal game page with an empty harness, 1280x843, one row created with the plan's `renderer` calls):
  - Worth `9`: `1,234 × 1.4 = 9`. Overall number `1,234,567` under the keyboard.
  - Worth `99`: `= 99`. Worth `1,234`: `= 1,234`. Worth `12,345`: `= 12,345`. Worth `1,234,567`: `= 1,234,567`, extending past the reserved width to the right. Worth `123,456,789`: `= 123,456,789`.
  - In each zoom the base, `×`, multiplier and `=` sat in the same place, and the worth's left edge stayed right after `=` while new digits appeared on its right. Commas rendered as commas, with no boxes or missing glyphs.
  - Limit: the zooms were 120x43 px and not magnified, so this was judged by eye. No pixel measurement was made.
- **Console:** `read_console_messages` on the test tab returned "No console logs."
- **Deviations:** `resize_window` fails on a blank tab, so the tab was navigated, resized to 1280x843, then navigated again. The run still started at 1280x843 as the doc says.
- **Not covered:** Firefox at 240 Hz (the user's engine), loading from `file://`, and live play. How the glyphs look at normal game scale was not checked beyond the zooms.
- No external browser was started, stopped or closed. Only the built-in browser was used.
