# 037 — The equation row stops sliding: fixed-width slots and a configurable gap

**Status:** approved by the user, second pass done twice, ready to implement. No code changed yet.
**Current project version:** `0.16.0` (plan 036, worth drain, is in the code: worth is a pool, the stack total row is gone).
**Implementation version:** `0.17.0` (minor: visible layout behavior change, new CONFIG values).
**Touches:** `script.js` (CONFIG only), `render-webgl.js` (`rebuildScore()` and `createRowPair()`), `docs/project_rules.txt` (two bank-row rules and one new rule), `info.txt` (version). No scoring, state, or timing code.
**Builds on:** plan 028 (bank equation rows), plan 035 (base count-up, which right-aligns the base in a slot), plan 036 (worth drain).

---

## 1. Goal

While a finished word or stack is eaten, the equation row under the keyboard reads `base × multiplier = worth`. Its numbers change over time (base counts up, multiplier changes, worth drains and grows). Today the whole row slides sideways as those numbers change, because the row is re-centered every frame from the width of its current text.

After this change:

- Each piece of the equation (base, `×`, multiplier, `=`, worth) has a **fixed width**. The width does not depend on the text currently shown, so changing a number never moves anything else in the row.
- The row stays **centered on the score**. Its center never moves.
- Neighboring pieces are separated by a **gap**. The same gap sits between every pair of neighboring pieces (four gaps in all), so one CONFIG value adjusts all the spacing equally.
- If a piece's text ever becomes wider than its slot, the slot grows, and the row grows **outward from its horizontal center** (equal growth on both sides). This is the only time the row changes width.
- This is visual only.

### Must not change
- Scoring, points, multipliers, outline points, bank accounting, banking order, the drain rate.
- The base count-up (plan 035), the multiplier's pulse (only when its value changes), the worth's pulse at line ends, and the pulse scale behavior. Pulses still scale each piece about its own text center.
- The score number, its beat, and its CONFIG values.
- Row vertical placement (`bankRowsGap`, `bankRowsOffsetY`, `bankRowsFontSize`, `bankRowsOpacity`, `bankRowsDecimals`).
- Existing CONFIG names and defaults. Only the new CONFIG values below are added.
- Golden replay files. Nothing about scoring changes, so they should still match.

### Out of scope
- Making the worth number count up (plan 035 says this is later).
- Changing the row's font, color, or pulse feel.
- Any new rule about when rows appear or disappear.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `updateBankRows()` (`script.js` line 2175) writes the text for each row pair: `base`, `baseFull`, `mult`, `worth`.
- `render-webgl.js` `rebuildScore()` (line 1434) loops over `scoreRowPairs` (lines 1509–1538). It already has a local named `gap` (line 1449, the stack-to-stack gap). Do not reuse that name. For each pair it measures each piece with `measureRun()` and computes:
  - the base slot as wide as `baseFull`, with the base drawn right-aligned in it (line 1517);
  - the multiplier width from its current text (line 1518), with no fixed slot;
  - the worth slot, which only grows (`pair.worthSlotW`, lines 1521, 1524 and 1534), created at `createRowPair()` line 2003;
  - the start `x = cx - (total width) / 2` (line 1524), where `cx` is `CONFIG.scoreOffsetX`.
- Because the start depends on the current total, any piece that changes width moves the whole row. This is the sliding the user sees.
- The separators are ` × ` and ` = ` (each with its own spaces) and have no extra gap.

---

## 3. Changes

### 3.1 `script.js`: new CONFIG values

Add these next to `bankRowsGap` (line 105):

- `bankRowsPieceGap: 6`: px of space between each pair of neighboring pieces (base | × | mult | = | worth). All four gaps use this one value.
- `bankRowsBaseSlotChars: 6`: width of the base slot, in digit-widths.
- `bankRowsMultSlotChars: 4`: width of the multiplier slot, in digit-widths.
- `bankRowsWorthSlotChars: 6`: width of the worth slot, in digit-widths.

Each `…Chars` value is a plain count. One digit-width is the advance of the `0` glyph at the row size, so a slot is `chars × width("0")`. The count includes the decimal point and any other characters. For example, `12345.6` is 7 characters at one decimal.

Reading the values in `render-webgl.js` uses the same style as `bankRowsGap` (line 1449): `Math.max(0, Number(CONFIG.name) || 0)`. A non-number or negative value becomes 0. A slot of 0 just fits its text, so the row will move as numbers change. That is what the user gets if they set 0.

**Decided starting values:** 6, 4, and 6 digit-widths, and a 6 px gap. They are CONFIG, so they can be changed by hand.

### 3.2 `render-webgl.js`: fixed slots in `rebuildScore()`

In `createRowPair()` (line 2003), replace `worthSlotW: 0` with a grow-only record of the widest text each piece has shown:

```
maxW: { base: 0, mult: 0, worth: 0 }
```

In the row-pair loop (lines 1509–1538):

1. Compute the text widths as the code does now: `wBase`, `wMult`, `wWorth`, and `wSep1`, `wSep2` for ` × ` and ` = `.
2. Compute `zeroAdv = measureRun("0", atlas, rowSize)` and `pieceGap = Math.max(0, Number(CONFIG.bankRowsPieceGap) || 0)`.
3. Update the grow-only record: `pair.maxW.base = max(pair.maxW.base, wBase)`, and the same for `mult` and `worth`.
4. Compute each slot as the larger of its configured width and its record:
   - `slotBase = max(Math.max(0, Number(CONFIG.bankRowsBaseSlotChars) || 0) × zeroAdv, pair.maxW.base)`
   - `slotMult = max(Math.max(0, Number(CONFIG.bankRowsMultSlotChars) || 0) × zeroAdv, pair.maxW.mult)`
   - `slotWorth = max(Math.max(0, Number(CONFIG.bankRowsWorthSlotChars) || 0) × zeroAdv, pair.maxW.worth)`

   **Overflow decision:** a slot grows only when a text is wider than it has ever been for this pair, and it never shrinks back. This stops the row from moving back and forth when a base resets to a short number.
5. Total width = `slotBase + pieceGap + wSep1 + pieceGap + slotMult + pieceGap + wSep2 + pieceGap + slotWorth`.
6. Set `x0 = cx - total / 2`. The row center is `cx`, so when a slot grows, the pieces on its left move left by half the growth and the pieces on its right move right by half the growth. The row grows from the center. Compute the piece positions explicitly, in this order, from `x0`:
   - base: `x = x0`. Draw the base right-aligned in its slot, so its left edge is `x0 + slotBase - wBase`.
   - separator ` × `: starts at `x0 + slotBase + pieceGap`.
   - multiplier: starts at the end of ` × ` plus `pieceGap`. Draw it centered in its slot, so its left edge is that start plus `(slotMult - wMult) / 2`.
   - separator ` = `: starts at the end of the multiplier slot plus `pieceGap`.
   - worth: starts at the end of ` = ` plus `pieceGap`. Draw it right-aligned in its slot, so its left edge is that start plus `slotWorth - wWorth`.
   Use the position each piece's text needs as the left edge passed to `writeRun`. Do not rely on the advance `writeRun` returns to place later pieces.
7. Pulses keep their current pivots. Each piece scales about its own text center (the same center the code uses now).
8. Remove the grow-only `pair.worthSlotW` logic (lines 1521, 1524, 1534). The new `pair.maxW` record replaces it.

Every row pair uses the same configured slot widths. A pair's grown slot (if any) belongs to that pair only, so stacked rows may differ in width after an overflow, but each row is still centered on `cx`.

### 3.3 `docs/project_rules.txt`

In the BANK ROWS section, replace the two rules at lines 438 and 439:

- Line 438 ("the base number is drawn right-aligned inside a slot as wide as its final text") becomes: the base is drawn right-aligned inside a slot set by `bankRowsBaseSlotChars`. The slot grows only when the base text is wider than it has been for that row, and the row grows from its horizontal center.
- Line 439 ("the worth number is drawn right-aligned inside a slot that is as wide as the widest worth the row has shown") becomes: the worth is drawn right-aligned inside a slot set by `bankRowsWorthSlotChars`, with the same grow-only, center-growing rule.

Add one new rule after them:

- The multiplier is centered in a slot set by `bankRowsMultSlotChars`. The four gaps between the pieces use `bankRowsPieceGap`. The whole equation is centered on the score and does not move while its numbers change, except when a slot grows, in which case it grows from its center.

### 3.4 `info.txt`

Set `version` to `0.17.0`.

---

## 4. Testing

1. Play a few words so a stack eats with the multiplier changing (for example after two perfect words). Watch the equation in Chromium and in Firefox. The `×`, the `=`, and the outer edges of the row must not move while the base counts up, the multiplier changes, or the worth drains and grows.
2. Set `bankRowsPieceGap` to 30, then to 0. All four gaps should change equally, and the row should stay centered on the score.
3. Set `bankRowsBaseSlotChars` to 2, so the base text is wider than its slot. The slot grows once, the row grows symmetrically from its center, and the text is not clipped or overlapping. As the base resets to a short number, the row must not shrink back.
4. Run the golden replays in `tools/replay/`. Scoring has not changed, so they should still match.
5. Shut down any test server and browser tab after testing, and confirm no listeners remain.

## Verification

Version `0.17.0`. Measured in Firefox only (run.ps1, temporary profile, explicit `-Harness`). Chromium was not tested.

- **Fixed positions (default config, 3 lines, multiplier changing):** over 1258 frames, the two separators, the multiplier's centre and the worth's right edge do not move (range 0 px). The base's right edge is fixed too.
- **Gap:** the space from the base's right edge to ` × ` equals `bankRowsPieceGap` exactly: 6 at the default, 30 at 30, 0 at 0. Changing the gap moves the base's right edge by −60 px going from 0 to 30 (twice the gap change), which is consistent with the row staying centred on the score.
- **Growth from the centre (`bankRowsBaseSlotChars: 2`):** the base slot grew once. The separators, the multiplier's centre and the worth's right edge each moved once by 5.4 px (half the growth), and no value went back when the base reset to a shorter number (two distinct positions only).
- **Golden replays:** all five byte-identical to the golden files (`cmp`).
- **Cleanup:** no `firefox.exe` with `aim_typer_033` in its command line, temp profile gone, nothing listening on 8765–8767.

Not verified here: how the row looks on screen, and Chromium.
