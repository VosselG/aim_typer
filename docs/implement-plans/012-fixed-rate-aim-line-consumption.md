# aim_typer — Fixed-Rate Sequential Aim-Line Consumption

## Status
**Implemented in the `0.0.2-fixed-rate-aim-line-consume` build.**

## Goal

Replace the current fixed-duration completed-word consumption with a fixed **aim-line consumption rate**.

Current behavior:

```text
short aim line → consumes in 0.6 s
long aim line  → consumes in 0.6 s
```

That makes longer aim lines visually disappear faster than shorter ones.

Required behavior:

```text
all aim lines → consumed at the same configured spatial/angular rate
short aim line → finishes sooner
long aim line  → takes longer
```

Sequential order remains unchanged:

```text
oldest successful aim line
→ fully consumed
→ next successful aim line
→ ...
→ newest successful aim line
```

The existing score number must continue incrementing alongside the portion of the currently consumed aim line.

---

## 1. Terminology

Use **aim line** for the gameplay object in comments, documentation, and new configuration.

The existing renderer may still internally use geometric helpers whose names contain `Arc`, because the aim line is rendered as a segmented curve on the spherical aim shell. Do not perform a large unrelated identifier rename solely for terminology.

---

## 2. Replace fixed-duration tuning with fixed-rate tuning

Remove the active bank-consumption use of:

```js
wordBankTransferDuration
wordBankTransferEasing
```

Add:

```js
wordBankConsumeRate: 30, // aim-line angular degrees consumed per second.
```

The configured value is a **rate**, not a duration.

A line's duration becomes derived:

```text
lineDuration = lineAngularLength / wordBankConsumeRate
```

Examples at 30 degrees/second:

```text
6° aim line  → 0.2 s
18° aim line → 0.6 s
36° aim line → 1.2 s
```

Do not apply easing. Easing would intentionally vary the instantaneous rate and contradict the fixed-rate requirement.

---

## 3. What “not based on time” means operationally

Do not calculate line progress as:

```text
elapsed / fixedDuration
```

Instead, advance an accumulated consumed angular distance at the configured fixed rate:

```text
consumedDegrees += wordBankConsumeRate * frameDeltaSeconds
```

`frameDeltaSeconds` is used only so the fixed rate is frame-rate independent. It does not give every line a fixed duration.

The amount of aim-line geometry consumed is determined by distance traveled through the line, not by a normalized per-line timer.

---

## 4. Aim-line length source

For each frozen successful aim line, compute its visual angular length from its frozen endpoints:

```js
lineDegrees = Math.hypot(
  group.endYaw - group.startYaw,
  group.endPitch - group.startPitch
);
```

This uses the same yaw/pitch coordinate space that defines the idealized rendered aim line.

Do not use:
- DOM pixel width
- segment count
- score value
- historical raw mouse distance
- current cursor position

---

## 5. Sequential batch distance model

At completed-word transfer creation, keep successful aim lines in their existing chronological commit order.

For each entry store:

```js
{
  group,
  points,
  lineDegrees,
  consumeStartDegrees,
  complete
}
```

`consumeStartDegrees` is the cumulative length of every older entry.

Example:

```text
aim line 1: 10° → starts at 0°
aim line 2: 20° → starts at 10°
aim line 3: 5°  → starts at 30°

total batch length = 35°
```

The batch stores:

```js
consumeRate
consumedDegrees
totalDegrees
lastTimestamp
```

---

## 6. Entry progress from consumed distance

For each entry:

```js
progress = clamp(
  (batch.consumedDegrees - entry.consumeStartDegrees) / entry.lineDegrees,
  0,
  1
);
```

This naturally gives sequential behavior:

- older entries reach 1 first
- only one non-zero/non-one entry exists at a time
- newer entries remain untouched until accumulated consumption reaches them

Zero-length safety: a zero/near-zero line should resolve immediately rather than divide by zero.

---

## 7. Fixed-rate frame update

On each bank-transfer animation frame:

```js
deltaSeconds = max(0, timestamp - batch.lastTimestamp) / 1000;
batch.lastTimestamp = timestamp;
batch.consumedDegrees += batch.consumeRate * deltaSeconds;
batch.consumedDegrees = min(batch.consumedDegrees, batch.totalDegrees);
```

Do not calculate a fixed total duration first and animate toward it.

A longer batch simply requires more consumed degrees and therefore takes longer at the same rate.

---

## 8. Consumption direction remains unchanged

Each active aim line still shrinks from:

```text
original movement start → landed endpoint
```

For the currently consuming line:

```js
renderArcGroupRange(group, entryProgress, 1, false)
```

The underlying technical renderer is unchanged.

---

## 9. Future aim lines remain fully visible

While an older aim line is being consumed:

- all newer aim lines remain fully visible
- full normal `straightLineColor`
- full normal `straightLineOpacity`
- no dimming or alternate visual state

When the current line is fully consumed, release its reusable geometry group and begin consuming the next oldest line.

---

## 10. Score count-up synchronization

The existing score number continues to represent:

```text
permanently banked score
+
partial points already consumed from active completed-word transfers
```

For each aim-line entry:

```js
partialPoints = entry.points * entryProgress;
```

As fixed-rate geometry is consumed, the number rises proportionally.

At batch completion, reconcile by adding the batch's exact authoritative point total to `bankedScore` once, remove its temporary display override contribution, and release any remaining line groups.

No score formula changes.

---

## 11. Preserve exact final score

Keep the existing per-entry point reconciliation:

```text
sum(entry.points) → must equal completed word pending total
```

Any tiny floating-point residual remains assigned to the newest/final entry so the animated score reaches the exact pending-word total without a final jump.

Fixed-rate consumption changes only animation progression, never earned points.

---

## 12. Multiple overlapping completed-word transfers

The next word still begins on the existing `nextWordDelayMs` schedule while older completed-word transfers may remain active.

Each batch owns its own:

```js
consumeRate
consumedDegrees
totalDegrees
lastTimestamp
entries
```

All batches advance at the same configured rate captured when they are created.

Their partial consumed point contributions are summed for the single score display.

Do not make one completed word wait for another completed word's transfer.

---

## 13. Runtime CONFIG behavior

A transfer captures `wordBankConsumeRate` when the completed word creates its transfer batch.

Changing CONFIG later affects newly created transfer batches only.

This prevents an already-running completed-word transfer from changing speed halfway through unexpectedly.

If the configured rate is non-finite or `<= 0`, resolve that completed-word transfer immediately rather than leaving it stuck forever.

---

## 14. Preserve all existing gameplay behavior

Do not change:

- `wordBankingEnabled: true`
- word completion timing
- `nextWordDelayMs: 180`
- sequential oldest→newest order
- successful aim-line full brightness before consumption
- active line rendering
- broken-line behavior
- early clicks
- wrong clicks
- line scoring
- settle logic
- landing logic
- key visuals
- keyboard geometry
- crosshair
- aim lerp
- environment
- confetti
- version `0.0.2`

---

## 15. Preserve current CONFIG defaults unrelated to this feature

In particular preserve:

```js
straightLineWorldDistance: 500,
straightLinePointsPerDegree: 1,
straightLineArcMaxSegments: 32,
straightLineArcDegreesPerSegment: 3,
straightLineArcSegmentOverlap: 0.75,
wordBankingEnabled: true,
```

Only the bank-consumption tuning changes from duration/easing to fixed rate.

---

## 16. Project-rule update

Update `docs/project_rules.txt` so the authoritative rule says:

- call the gameplay visuals **aim lines**
- completed-word aim lines consume sequentially oldest→newest
- consumption uses a fixed angular rate, not one fixed duration per line
- longer aim lines therefore take proportionally longer to consume
- score count-up follows consumed fraction of the current aim line
- frame delta exists only to keep that fixed rate consistent across refresh rates
- no easing is applied to fixed-rate consumption

---

## 17. Implementation order

1. Copy the current sequential-consumption build.
2. Write this plan into `docs/implement-plans/012-fixed-rate-aim-line-consumption.md`.
3. Replace the duration/easing CONFIG values with `wordBankConsumeRate`.
4. Remove active bank-transfer easing logic if no longer used elsewhere.
5. Add per-entry `lineDegrees` and `consumeStartDegrees`.
6. Add per-batch `consumeRate`, `consumedDegrees`, `totalDegrees`, and `lastTimestamp`.
7. Rewrite sequential entry progress to use consumed angular distance.
8. Rewrite the RAF update to accumulate fixed-rate distance using frame delta.
9. Keep `renderArcGroupRange()` unchanged as the geometry rendering primitive.
10. Keep score partials driven by entry progress.
11. Preserve exact end-score reconciliation.
12. Preserve overlapping completed-word transfer behavior.
13. Update project rules / comments to use aim-line terminology where user-facing.
14. Run syntax checks.
15. Run static assertions confirming old duration/easing CONFIG is no longer active.
16. Verify short/long line derived durations differ proportionally at one fixed rate.
17. Package the build without changing version number.

---

## 18. Acceptance criteria

Implementation is complete only when:

- bank consumption no longer gives every aim line the same duration
- a line twice as long takes approximately twice as long to consume
- all lines use one fixed configured consume rate
- consumption remains sequential oldest→newest
- only the current oldest remaining aim line shrinks
- newer lines stay fully visible until their turn
- each aim line still shrinks from original movement start toward landed endpoint
- score increments alongside the consumed fraction
- final banked score remains exact
- no easing changes the consumption rate
- frame-rate differences do not change the effective consume speed
- overlapping completed-word transfers remain supported
- next-word timing remains unchanged
- terminology in new docs/comments uses **aim line**
- version remains `0.0.2`
- no unrelated behavior changes
