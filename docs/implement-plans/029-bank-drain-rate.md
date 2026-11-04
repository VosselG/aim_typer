# 029 — Bank drain by rate

**Status:** implemented in `0.10.1`. See the verification section at the end.
**Current project version:** `0.10.0`.
**Implementation version:** `0.10.1` — tuning change to how the drain is timed (patch).
**Builds on:** plan 028 (bank equation rows and drain).

---

## 1. Goal

Make the drain (the stack total counting down while the overall total counts up) run at a **fixed rate in points per second** instead of a fixed duration. Change nothing else.

### Why

Plan 028 timed the drain by a fixed duration (`bankDrainDuration`, now 2 s in the user's config). That means a 30-point stack and a 600-point stack both drain in the same time, so the big one flies by and the small one crawls. The aim-line consumption already runs at a fixed rate (`wordBankConsumeRate`), and project rules say not to use a fixed duration per item. A fixed rate keeps every drain at the same speed, so a bigger stack takes proportionally longer and is easier to watch.

---

## 2. Source-of-truth audit (current code, `0.10.0`)

- `bankDrainProgress(drain, now)` returns `clamp((now − drain.startTime) / drain.durationMs, 0, 1)`, and `1` when `durationMs <= 0`.
- `bankDrainRemaining(drain, now)` returns `amount × (1 − progress)²` (an ease-out) where `amount = batch.points + drain.batch.outlineCredited`. The amount is live, so an outline credited just after completion is included.
- A drain is created in `updateWordBankTransfers()` when a batch completes: `scoreDrains.push({ batch, startTime: performance.now(), durationMs: Math.max(0, Number(CONFIG.bankDrainDuration) || 0) * 1000, rows: batch.rows })`.
- `scoreDrains` entries are removed when `bankDrainProgress(...) >= 1`; their rows are removed then.
- `computeWordBankTransferScoreOverride()` and the row text updater both call `bankDrainRemaining()`, so changing it and `bankDrainProgress()` covers the overall number and the stack row.
- `CONFIG.bankDrainDuration` is the only drain setting.

---

## 3. Design

### 3.1 Behavior

- A drain removes points from the stack total at `bankDrainRate` points per second, **linearly** (a constant rate; no easing).
- Its length is therefore `amount / bankDrainRate` seconds, computed **once, when the drain is created**, from the batch's amount at that moment (`batch.points + batch.outlineCredited`).
- **Safety cap:** the length never exceeds `bankDrainMaxDuration` seconds. If `amount / bankDrainRate` is larger, the drain simply runs faster than the rate so very large stacks do not take forever. A cap of `0` means no cap.
- A rate of `0` (or an invalid value) means instant, like a duration of `0` did before.
- A tiny amount (below one frame's worth) finishes within a frame; nothing special is needed.
- The remaining amount stays **live**: `remaining = amount_live × (1 − progress)`, with `progress = clamp((now − startTime) / durationMs, 0, 1)` and the linear progress above. Late outline credits keep working as before (a small step at most).
- All the invariants from plan 028 section 2 still hold: `bankedScore` accounting is untouched, and shown overall = `bankedScore` − held back.

### 3.2 Changes (`script.js`)

1. When a drain is created, compute its duration:
   ```js
   const amount = Math.max(0, Number(batch.points) || 0) + batch.outlineCredited;
   const rate = Number(CONFIG.bankDrainRate);
   const cap = Math.max(0, Number(CONFIG.bankDrainMaxDuration) || 0);
   let durationSeconds = 0;
   if (Number.isFinite(rate) && rate > 0) {
     durationSeconds = amount / rate;
     if (cap > 0) durationSeconds = Math.min(durationSeconds, cap);
   }
   // durationMs = durationSeconds * 1000
   ```
   Use `durationMs` in the drain object in place of the `bankDrainDuration` expression.
2. `bankDrainRemaining()`: replace the ease-out expression with the linear one: `amount * (1 - progress)`. Update its comment.
3. Leave `bankDrainProgress()`, the drain removal, the loop, the rows, and `finishAllWordBankTransfersImmediately()` as they are.

### 3.3 CONFIG

Remove `bankDrainDuration`. Add, in the same place:

```js
bankDrainRate: 40,         // points per second the stack total drains into the overall total. 0 = instant.
bankDrainMaxDuration: 3,   // seconds. A very large stack never drains slower than this. 0 = no cap.
```

Both are read when a drain starts. The defaults are starting values to tune by eye. The user's previous duration was 2 s; typical stacks are tens of points, so 40 points per second is a similar feel for a 75-point stack and slower for larger ones.

Search the whole project for other uses of `bankDrainDuration` and update or remove them (code, rules, plan text that is not historical).

---

## 4. Documentation and version

1. `docs/project_rules.txt`, `BANK ROWS`:
   - Replace "drains into the overall total over `bankDrainDuration`" with "drains into the overall total at a fixed rate of `bankDrainRate` points per second (linear, no easing), never longer than `bankDrainMaxDuration`, so a bigger stack takes proportionally longer."
   - Replace `bankDrainDuration` in the CONFIG list bullet with `bankDrainRate` and `bankDrainMaxDuration`.
   - Search the rest of the rules for `bankDrainDuration` and fix any other mention.
2. `docs/implement-plans/028-bank-equation-rows.md`: add one sentence to its `**Status:**` line: `The drain was changed from a fixed duration to a fixed rate by plan 029 (0.10.1).` Edit nothing else in plan 028.
3. `info.txt`: `0.10.0` → `0.10.1`.
4. At the end of this file, add a short `## Implementation verification` section with the real results from section 5, and update the `**Status:**` line.

Do not edit `docs/ideas.txt` or any other historical plan.

---

## 5. Tests

Report real results for each. Do not claim a pass without evidence.

### 5.1 Static

- `node --check script.js` passes.
- Zero matches for `bankDrainDuration` in `script.js`, `index.html`, `style.css` and `docs/project_rules.txt`.
- `git diff` touches only `script.js`, `docs/project_rules.txt`, plan 028 (one sentence), `info.txt` and this plan file. The lines that add to `bankedScore` are unchanged.

### 5.2 Drain timing

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Use the shims from plan 024 section 8.3. Drive the real flow (a word whose lines are eaten, then the drain) and sample the overall text and the stack row every 50 ms. Required:

- With `bankDrainRate = 40` and a stack total of about 75, the drain lasts about 1.9 s (`amount / rate`), within 100 ms.
- With the same rate and a stack total of about 150 (a longer chain), it lasts about 3.0 s (capped by `bankDrainMaxDuration = 3`), and with the cap set to `0` it lasts about 3.75 s.
- The drain is linear: the stack row falls by a roughly constant amount per sample (no ease-out), and the overall rises by the same amount per sample.
- `bankDrainRate = 0` drains instantly and ends with the correct totals.
- Two overlapping drains each use their own amount and finish independently.
- Throughout, the overall text equals `formatScore(bankedScore − held)` and ends equal to `formatScore(bankedScore)`; rows are removed afterward.
- The plan 027 exact bookkeeping check still passes (banked difference equals the sum of logged multiplied points, tolerance 1e-6).
- No console errors.

### 5.3 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is listening on the ports you used.
- The python processes for the `godot-ai` MCP server (ports 8001 and 8002) belong to the session. Do not stop them and do not count them as leftovers.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 6. Out of scope

- Changing the line consumption rate, the beat, the rows layout, or any point accounting.
- Adding easing options, a rate curve, or speed-ups for large stacks beyond the cap.
- Any other feature, refactor, or file.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are.
- Committing anything.

---

## 7. Risks

1. **Large stacks.** A very long chain is capped at `bankDrainMaxDuration`, so the drain speeds up for it. If the user wants every drain at exactly the same rate, set the cap to `0`.
2. **The numbers are guesses.** 40 points per second and a 3 s cap are starting values to tune by eye.
3. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 8. Approval checklist

- [ ] The drain runs at `bankDrainRate` points per second, linear, with its length computed once at creation and capped by `bankDrainMaxDuration` (0 = no cap).
- [ ] Rate 0 means instant.
- [ ] `bankDrainDuration` is gone everywhere.
- [ ] Accounting is untouched; the plan 027 bookkeeping test still passes.
- [ ] Rules updated; plan 028 gets one sentence; `info.txt` is `0.10.1`.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.10.1`. Tested on the page served over local HTTP at 1280×800, with the plan 024 shims, `CONFIG.straightLineFlickRequired = false`, and the page's `words` array overwritten (`["ri","ve"]`). The project's word list was not edited. A 50 ms sampler recorded the overall text, the rows, and each live drain's start time, planned length and amount.

Test-only settings: `wordBankConsumeRate` was 15 (the user's value). It was raised to 200 for the overlap test only and restored to 15. `bankDrainRate` was set to 0 for the instant test and restored to 40, and `bankDrainMaxDuration` was set to 0 for the no-cap run and restored to 3.

**Static (5.1):**
- `node --check script.js` passes.
- Zero matches for `bankDrainDuration` in `script.js`, `index.html`, `style.css` and `docs/project_rules.txt`. Historical plans 028 and 029 still mention it; they are not in the list.
- The bankedScore lines are unchanged by this plan. The only diff lines mentioning `bankedScore` are the ones from plan 028 (`-  scoreDisplayOverride = bankedScore + partial;` and `+  scoreDisplayOverride = bankedScore - held;`).
- The drain now uses `durationMs = min(amount / bankDrainRate, bankDrainMaxDuration) × 1000` (cap only when non-zero), computed once when the drain is created. `bankDrainRemaining()` is `amount × (1 − progress)`.

**Drain timing (5.2):** `plannedMs` is the drain's length as created, `amount` is `batch.points + outlineCredited` at creation. The planned length always equals `amount / 40` (capped at 3 s when the cap is on).

| Run | Amount at creation | Planned length | Last 50 ms sample with the drain | Max residual vs linear | Result |
| --- | --- | --- | --- | --- | --- |
| A: short stack (rate 40, cap 3) | 69.8 | 1744.7 ms (= 69.8 / 40) | 1704 ms | 0.051 | Ends within 50 ms of planned. Pass |
| B1: long stack (cap 3) | about 165 | 3000 ms (capped) | 2991 ms | 0.057 | Pass |
| B2: same long stack, cap 0 | 165.2 | 4129.7 ms (= 165.2 / 40) | 4082 ms | 0.054 | Pass |
| C: rate 0 | — | 0 (instant) | no sample with a drain | — | Pass |
| D: two overlapping drains, A then B | A 134.55 / B 4.50 | A 3000 ms (capped) / B 62.6 ms | A last at 2970 ms, B last at 49 ms | — | Pass |

- **Note on the plan's expected numbers.** The plan expected a 75-point stack and a 150-point stack. The stacks built here came to 69.8 and about 165 points, so the lengths are 1.74 s and 4.13 s, not 1.9 s and 3.75 s. The formula holds at the actual amounts.
- **Linearity:** the stack row matches the linear prediction `amount × (1 − elapsed / length)` at every sample, to within 0.06, which is the display rounding (one decimal) plus sampling. The decrement per 50 ms sample is steady, mean 2.085 for run A.
- **Totals and display:** in run A the overall went from 0 to 71 across the drain and read `73` at the end, which is `formatScore(72.589)`. In run B1 the overall went from 73 to 241, and in B2 from 242 to 408 (final 410). Both match `formatScore(bankedScore)`.
- **Live probe:** 213 probes at 50 ms, comparing the overall text with `formatScore(scoreDisplayOverride ?? bankedScore)`. There were 0 mismatches, including 35 probes taken during a drain.
- **Overlap (D):** stack A (amount 134.55, length 3 s) started at offset 7317 ms. Stack B (amount 4.50, length 62.6 ms) started at 8195 ms, inside A's drain window, and finished before A did. Each used its own amount. The rows were removed for both. B is a very small stack, so the overlap is brief. This was not a test of two large drains at the same time.
- **Plan 027 bookkeeping (exact):**
  - Run A: banked difference 72.58902657295552, sum of logged points 65.38902657295552 + 7.2. **Absolute error 0.**
  - Run B1: difference 168.5462627237444, sum 168.5462627237444. **Error 0.**
  - Run B2: difference 168.78642922463294, sum 168.78642922463297. **Error 2.8e-14.**
  - Run C: difference 72.5787910247339, sum 72.57879102473395. **Error 4.3e-14.**
  - Run D: difference 139.05476729493404, sum 139.054767294934. **Error 2.8e-14.**
  - Live probe run: difference 72.6191579282056, sum 72.61915792820552. **Error 7.1e-14.**
- **Errors:** no console errors in any run.

**Not run:**
- A stack of exactly 75 points, and a stack of exactly 150 points. The amounts came out at about 70 and 165 instead.
- A test of two large drains running at the same time. Overlap was shown only with a small second stack.
- A visual check of the drain speed. The sampler shows the numbers, not how it looks.
