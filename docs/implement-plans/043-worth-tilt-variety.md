# 043 — Worth tilt: vary the direction and keep every tilt clearly visible

**Status:** approved, third pass done (line numbers and rule text checked against the code), ready for implementation. No code changed yet.
**Current project version:** `0.27.1` (plan 042, the street font's own draw, is in).
**Implementation version:** `0.28.0` (minor: the tilt's behavior changes, two new CONFIG values).
**Touches:** `script.js` (CONFIG only: two new values next to `bankRowPulseStyleTiltDegrees`, line 129, and the default of `bankRowsDecimals`, line 119), `render-webgl.js` (the tilt in `pulseRowPart()`, plus one module-level variable next to `pulseTiltRandom()`), `docs/project_rules.txt` (the tilt rule, one new rounding rule, and the CONFIG list in BANK ROWS), `info.txt` (version). No font, no duration, no drawing, no scoring or timing code.
**Builds on:** plan 041 (worth street font and tilt), plan 042 (street font's own draw).

---

## 1. Goal

The tilt should feel varied. Today the sign is a fair coin flip for every pulse, so three or four pulses in a row can lean the same way, and some pulses are so small they look upright. After this change:

- **Direction varies:** each worth pulse tilts the opposite way from the previous worth pulse with a set probability. Same-direction streaks become rare, but the direction is still random.
- **Every tilt is clearly visible:** the tilt magnitude is random between a minimum and the maximum, so no pulse is nearly upright.

### Decisions (approved in chat)
1. **Direction:** each worth pulse picks the opposite direction from the previous worth pulse with probability `bankRowPulseStyleTiltFlipChance` (default 0.7). Otherwise it keeps the previous direction. The first worth pulse after the page loads is a fair coin flip.
2. **Magnitude:** a random value between `bankRowPulseStyleTiltMinDegrees` (default 6°) and `bankRowPulseStyleTiltDegrees` (the existing maximum, default 15°).
3. **Both are CONFIG**, so they can be tuned by hand, like the other bank-row values.
4. **Randomness source:** the same private generator as plan 041 (`pulseTiltRandom()`), not `Math.random`, so the gameplay stream and the replays are not changed.
5. **Direction memory** is kept for the whole page session, not reset between games. The first worth pulse after the page loads is the fair coin flip.

### Display rounding (added to this plan after the second pass)

- The equation row's **base** and **worth** are shown as whole numbers. The numbers are rounded for display only.
- The **backend values stay at full precision**. Points, the pool, the drain, banking, and the overall score are not changed. Only the text drawn in the row is rounded.
- The **multiplier** keeps its current two-decimal display (for example `1.4`). Rounding it would hide the chain bonus, so it is not part of this change.
- The **overall score** already shows whole numbers (`scoreRounding` is 0), so it is not changed.

### Must not change
- The font, the duration (`bankRowPulseStyleDuration`), the pivot, the snap back, the scale pulse, the white glow, the timing, and the slot layout (plans 037, 041, 042).
- The existing `bankRowPulseStyleTiltDegrees` name and its default (15). It is now the maximum magnitude, which is the same meaning it had before.
- Scoring, the pool, the drain, the pause, and all other CONFIG names and defaults.
- `tools/measure/sweep_check.js` (lines 251, 382, 385), which sets `bankRowsDecimals` for its own sweep and restores it to 1. It is a tool, so leave it alone.
- `pulseTiltRandom()` itself (the xorshift32 generator and its seed).

### Out of scope
- Easing the tilt in or out, or animating it.
- Tilt on the base, the multiplier, the overall number, or the outline points.
- Any change to the seed or to how the generator is written.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `pulseTiltRandom()` (`render-webgl.js` line 1486) returns a number in [0, 1), using a module-level `pulseTiltState`.
- `pulseRowPart(handle, part)` (line 2158) computes the tilt for the worth pulse only, at lines 2166–2167: `tiltRad = (pulseTiltRandom() * 2 − 1) × tiltDegrees × π / 180`, or 0 when `tiltDegrees` is 0. `tiltDegrees` is clamped to [0, 90] at line 2166.
- That value is stored as `tiltRad` on the pulse object (the `handle.pulses[part]` literal starting at line 2169) and read in the worth draw in `rebuildScore()`.
- `pulseRowPart` is called for the worth once per line end (`pulseBankRowWorth`, `script.js` line 2190, which calls it at line 2192). `pulseRowPart(handle, "mult")` (`script.js` line 2215) also runs, but the tilt is computed only when `glow` is true, so the multiplier never uses a random number. The direction state changes once per worth pulse and nowhere else.

---

## 3. Changes

### 3.1 `script.js`: two new CONFIG values

Add directly after `bankRowPulseStyleTiltDegrees` (line 129):

- `bankRowPulseStyleTiltMinDegrees: 6`: degrees. The smallest tilt magnitude of a worth pulse. The actual magnitude is random between this and `bankRowPulseStyleTiltDegrees`.
- `bankRowPulseStyleTiltFlipChance: 0.7`: 0 to 1. The probability that a worth pulse tilts the opposite way from the previous one. `0` means always the same direction as the last pulse, `1` means always the opposite, `0.5` means a fair coin flip with no memory.

Read them as the other bank-row values are read:
- `tiltMax = clamp(Number(CONFIG.bankRowPulseStyleTiltDegrees) || 0, 0, 90)` (as today).
- `tiltMin = clamp(Number(CONFIG.bankRowPulseStyleTiltMinDegrees) || 0, 0, tiltMax)`. A minimum above the maximum becomes the maximum.
- `flipRaw = Number(CONFIG.bankRowPulseStyleTiltFlipChance)`, then `flip = Number.isFinite(flipRaw) ? clamp(flipRaw, 0, 1) : 0.7`. Do not use `|| 0` here, because `0` is a valid value, and do not pass a non-number to `clamp` (it would return NaN). `clamp(value, min, max)` is the global in `script.js` line 289, which `render-webgl.js` already uses.

### 3.2 `render-webgl.js`: remember the last direction

Add one module-level variable next to `pulseTiltState` (line 1485): `let pulseTiltSign = 0;`. It holds −1, +1, or 0 (0 = no pulse yet).

### 3.3 `render-webgl.js`: the tilt in `pulseRowPart()`

Replace the tilt line (line 2167) for the worth with this logic. Compute it only when `glow` is true (the worth) and `tiltMax > 0`. Other parts keep `tiltRad = 0`.

1. Magnitude: `magnitude = tiltMin + pulseTiltRandom() * (tiltMax − tiltMin)`, in degrees.
2. Direction:
   - If `pulseTiltSign === 0` (the first worth pulse), `sign = pulseTiltRandom() < 0.5 ? −1 : 1`.
   - Otherwise, `flipNow = pulseTiltRandom() < flip`. If `flipNow`, `sign = −pulseTiltSign`. If not, `sign = pulseTiltSign`.
3. Save `pulseTiltSign = sign`.
4. `tiltRad = sign × magnitude × π / 180`.

The order of the two random draws (magnitude, then direction) is fixed, so the sequence is the same every run for the same seed.

When `tiltMax` is 0, the tilt is 0 and `pulseTiltSign` is not changed.

### 3.4 `docs/project_rules.txt`

In the BANK ROWS section, line 454 (the rule that starts "The worth pulse also switches font and tilts") currently contains the phrase "turned by a random angle within ±`bankRowPulseStyleTiltDegrees` (default 15°), chosen for each pulse." Replace that phrase with: "turned by a random angle whose size is between `bankRowPulseStyleTiltMinDegrees` (default 6°) and `bankRowPulseStyleTiltDegrees` (default 15°), in a direction that flips from the previous worth pulse with probability `bankRowPulseStyleTiltFlipChance` (default 0.7), chosen for each pulse." The rest of line 454 stays as it is.

Add `bankRowPulseStyleTiltMinDegrees` and `bankRowPulseStyleTiltFlipChance` to the CONFIG list at line 455. Do not change any other rule.

### 3.5 `script.js` and `docs/project_rules.txt`: whole-number base and worth

- In `script.js` line 119, change the default of `bankRowsDecimals` from `1` to `0`. Keep the comment, and keep the name. `formatBankRowNumber()` (line 2166) already uses `toFixed(bankRowsDecimals)`, so the row now shows whole numbers. No other code changes.
- `formatBankRowMultiplier()` (line 2171) is not changed.
- `formatBankRowNumber()`'s fallback of 1 (used only if the CONFIG value is invalid) stays as it is.
- In `docs/project_rules.txt`, in the BANK ROWS section, add one new line directly after line 447 (the equation row rule): "The base and the worth in the equation row are shown as whole numbers (`bankRowsDecimals`, default 0). The underlying values keep full precision. The multiplier keeps two decimals. The overall number is whole."

### 3.6 `info.txt`

Set `version` to `0.28.0`.

---

## 4. Testing

1. Eat several stacks. The tilt should look varied: it should not lean the same way for more than two or three worth pulses in a row, and no pulse should look upright.
2. Set `bankRowPulseStyleTiltMinDegrees` to 0. Some pulses may look nearly upright again, which confirms the minimum controls that.
3. Set `bankRowPulseStyleTiltFlipChance` to 0. Every pulse should lean the same way as the previous one, so the first direction sticks for the whole chain. Set it to 1: every pulse should alternate.
4. Set `bankRowPulseStyleTiltDegrees` to 0. There should be no tilt, but the font swap should still happen.
5. Set `bankRowPulseStyleTiltMinDegrees` above `bankRowPulseStyleTiltDegrees`. The tilt should be exactly the maximum every time, with no error.
6. The font, the duration, the snap back, and the layout must behave exactly as before this change.
7. Rounding: during a line's eating and while the worth drains, the base and the worth in the equation row must show whole numbers. The multiplier must still show two decimals. The overall number must still show whole numbers.
8. Rounding, backend: the overall number's total rise must still equal the points added to the pools. Setting `bankRowsDecimals` to 2 must show two decimals again in the base and worth, with no other change.
9. Check in Chromium and in Firefox.
10. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log or a readout of the tilt values to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The visual checks need a person to look at the screen.
