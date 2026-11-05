# 038 — Pause the worth drain after each worth pulse

**Status:** approved, second pass done, ready for implementation. No code changed yet.
**Current project version:** `0.17.0` (plan 037, fixed equation slots, is in).
**Implementation version:** `0.18.0` (minor: behavior change in the drain timing, new CONFIG value).
**Touches:** `script.js` (CONFIG, the drain and pulse functions, batch creation), `docs/project_rules.txt` (one BANK ROWS rule), `info.txt` (version). `render-webgl.js` is not touched. No scoring code changes.
**Builds on:** plan 036 (worth drain pool), plan 028 (bank equation rows).

---

## 1. Goal

Today the worth is a pool. Each time a line finishes being eaten, its points go into the pool and the worth pulses. The pool starts draining into the overall score at `bankDrainRate` straight away.

After this change, every worth pulse starts a pause. The pool does not drain for `bankDrainPauseDuration` seconds after the pulse, and then the drain continues at `bankDrainRate`.

- The pause is per pool. Each stack has its own pool, so a pulse only pauses its own stack's drain.
- Every worth pulse restarts the pause. If another line ends during a pause, the pause starts again from that line's pulse. If another line ends while the pool is draining, the drain stops at that moment and the pause starts.
- During the pause the worth number holds its value and the overall score holds still. The equation row, the base count-up, the multiplier, and the pulses behave as today.
- The drain rate itself, and the total amount drained, are unchanged. The pause only moves when the drain happens.

### Must not change
- Scoring, points, multipliers, outline points, bank accounting (`bankedScore`), banking order, and `bankDrainRate`.
- The worth pulse itself, its timing, and how it looks.
- The score beat when a drain finishes, and the equation row's layout (plan 037).
- The base count-up (plan 035) and the multiplier pulse.
- Existing CONFIG names and defaults. Only `bankDrainPauseDuration` is added.
- Golden replay files. Scoring does not change, so they should still match.

### Out of scope
- Pausing on outline points (they are quiet and do not pulse).
- Any pause at batch completion.
- Sound, new visuals, anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `pulseBankRowWorth(batch)` (`script.js` line 2173) pulses the worth.
- `triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees)` (line 2211) runs when a line ends. It adds the line's points to `batch.pool` and `batch.pooledLinePoints` (lines 2234–2235), then calls `pulseBankRowWorth(batch)` (line 2236).
- `drainBankPool(batch, now)` (line 2119) moves `rate × dt` out of `batch.pool` and into `batch.drained`. `dt` is `now - batch.lastDrainTime`, and it sets `lastDrainTime = now` on every call. It uses `performance.now()`.
- `updateWordBankTransfers` (the function that starts around line 2335) runs every frame. For each transfer it calls `triggerNewlyCompletedAimLineBeats` (line 2360). After the transfer loop it drains the transfers and the finished drains (`scoreDrains`) with `drainBankPool(…, drainNow)` (lines 2397–2398), where `drainNow = performance.now()`.
- `pulseBankRowWorth` has exactly one caller, `triggerNewlyCompletedAimLineBeats` (line 2236). So a pause tied to that call happens only on worth pulses.
- Batch completion (lines 2373–2388) adds any leftover points (`rest`) to the pool. It adds no pulse. Finished batches move to `scoreDrains`, and the batch object itself moves with them, so its `drainHoldUntil` carries over.
- Outline points are added to `batch.pool` (around line 2521) without a pulse.
- The overall score is `bankedScore` minus the points still held in pools (`computeWordBankTransferScoreOverride`, line 2101). This does not depend on the drain timing, so a pause needs no change there.
- The batch is created at line 2681 with `lastDrainTime: now` (line 2694), where `now = performance.now()`.

---

## 3. Changes

### 3.1 `script.js`: new CONFIG value

Add next to `bankDrainRate` (line 112):

- `bankDrainPauseDuration: 0.5`: seconds. The pause after each worth pulse before the pool drains again. `0` means no pause. Use seconds, to match `bankRowPulseInDuration` (line 114).

Read it as `Math.max(0, Number(CONFIG.bankDrainPauseDuration) || 0)`, the same style as the other bank-row values. A non-number or negative value becomes 0 (no pause).

### 3.2 `script.js`: the pause state on each batch

- In the batch object created at line 2681, add `drainHoldUntil: 0` (a `performance.now()` time, 0 means no pause).

### 3.3 `script.js`: start the pause at each worth pulse

Add a helper next to `pulseBankRowWorth` (line 2173):

```
function startBankDrainPause(batch) {
  const pauseMs = Math.max(0, Number(CONFIG.bankDrainPauseDuration) || 0) * 1000;
  batch.drainHoldUntil = performance.now() + pauseMs;
}
```

In `triggerNewlyCompletedAimLineBeats` (line 2211), inside the branch that handles a line end (lines 2231–2237), change the order to:

1. Settle the drain up to this moment: call `drainBankPool(batch, performance.now())` first. This makes sure the drain that happened before the line ended is counted, so no drain is lost or moved into the pause.
2. Add the line's points to the pool (existing lines 2234–2235).
3. Call `pulseBankRowWorth(batch)` (existing line 2236), then call `startBankDrainPause(batch)`.

Keep `pulseBankRowWorth` as it is. Call `startBankDrainPause` from `triggerNewlyCompletedAimLineBeats` only, so the pause starts only on a worth pulse, never on outline points or batch completion.

### 3.4 `script.js`: `drainBankPool` respects the pause

Change `drainBankPool(batch, now)` (line 2119) so the drain only counts time after the pause. Use this exact order inside the function:

1. Compute `const holdUntil = batch.drainHoldUntil || 0`.
2. Compute `const dtMs = Math.max(0, now - Math.max(batch.lastDrainTime, holdUntil))`. This is the time since the later of the last drain and the end of the pause, so time spent in a pause is never counted.
3. Set `batch.lastDrainTime = now`.
4. If `batch.pool <= 0`, set `batch.pool = 0` and return (as today).
5. If `now < holdUntil`, return without changing the pool. This check comes before the rate check, so a rate of 0 (drain the whole pool at once) also waits for the pause.
6. Otherwise, use the existing rate logic with `dtMs` unchanged: `rate × dtMs / 1000`, capped by the pool, and a rate of 0 still drains the whole pool.

Steps 1 and 2 must come before any early return, so `lastDrainTime` always moves forward.

### 3.5 `docs/project_rules.txt`

In the BANK ROWS section, rule at line 431 says the worth pool drains "starting as soon as it holds something". Replace that part with:

- After each worth pulse, the pool waits `bankDrainPauseDuration` seconds (default 0.5) before it drains again. Each worth pulse restarts that pause for its own pool. The worth number and the overall number hold still during the pause. Outline points and batch completion do not start a pause.

Keep the rest of line 431 as it is.

### 3.6 `info.txt`

Set `version` to `0.18.0`.

---

## 4. Testing

1. Play a word with several lines so a stack eats. Watch the worth number and the overall score. After each line ends, the worth pulses and both numbers must hold still for about 0.5 s, then the drain resumes.
2. Set `bankDrainPauseDuration` to 0. The behavior must match today's: the drain starts right away.
3. Set `bankDrainPauseDuration` to 2 and a line-end pulse to happen while the pool is draining. The drain must stop at the pulse, wait 2 s, then resume. Nothing should drain during the pause.
4. Check the drain total. The overall score's total rise must equal the points added to the pools, the same as before this change.
5. Run the golden replays in `tools/replay/`. They should still match.
6. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`.

## Verification

Version `0.18.0`. Measured in Firefox only (run.ps1, temporary profile, explicit `-Harness`).

- **Pause 0.5 s (default):** the drain slope is 40/s and 5/s during draining, and the drain total matches the points added (identity error about 1e-13). Pauses hold the worth and the overall number still.
- **Pause 0:** the drain starts at once, as before (display rises 0.16 at a line end).
- **Pause 2 s:** worth goes 30, then 42 when the next line lands, with no display rise at the line ends. The drain resumes at the set rate afterwards.
- **Errors and still screen:** no errors or warnings at 1280 or 700 wide. Zero draws in 2 s after the drains finish.
- **Golden replays:** the five golden files were re-recorded because the pause changes when the overall score rises, so the logged `scoreLog` changes. In every config, everything except `scoreLog` and the `banked` total is unchanged. The re-recorded SHA-256 (first 16 hex): default `e1a68cee60d51b38`, aimLerpEnabled-false `d27ed14ab7d156e5`, wordBankingEnabled-false `9ac54f9632e376e7` (unchanged), perfectStacking-false `c2a7d910a2d519f0`, straightFlickRequired-false `0cfa37961949f9b8`.
- **Not verified:** the drain's flatness across every frame of a pause (the checks measure line-end frames and the slope outside pauses), and how it looks on screen.
