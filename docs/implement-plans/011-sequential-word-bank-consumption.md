# aim_typer — Sequential Word-Bank Arc Consumption Plan

## Status
**Implemented in the `0.0.2-sequential-word-bank-consume` build.**

## Goal

Change completed-word bank consumption from simultaneous per-word arc consumption to chronological sequential consumption.

Current transfer behavior:

```text
word completes
→ all successful arcs from that word begin consuming together
→ score rises from the whole word total during that shared progress
```

Required behavior:

```text
word completes
→ oldest successful arc consumes completely from its stroke start toward its landed end
→ then the next-oldest successful arc consumes completely
→ continue in click/commit order
→ newest successful arc consumes last
→ the score rises incrementally alongside whichever arc is currently being consumed
```

No other gameplay or visual behavior changes.

---

## 1. Preserve current transfer parameters

Keep the existing parameters and defaults unchanged:

```js
wordBankTransferDuration: 0.6,
wordBankTransferEasing: "linear",
```

`wordBankTransferDuration` remains the duration of the existing consume animation for one successful arc. Because those arcs used to animate simultaneously, each arc already took the full configured duration. Sequential mode preserves that per-arc speed: each arc receives the full configured duration, so total batch duration becomes `wordBankTransferDuration × successfulArcCount`.

Do not add a new timing parameter for this change.

---

## 2. Preserve chronological arc order

`committedWordArcs` is already populated in successful-stroke commit order.

That order is authoritative:

```text
committedWordArcs[0] = oldest successful arc
committedWordArcs[1] = next successful arc
...
last entry = newest successful arc
```

Do not sort arcs spatially, by score, by key position, or by segment count.

The transfer batch must capture this array in its existing order.

---

## 3. Preserve each arc's exact point value

The current transfer batch owns only an aggregate `pendingWordPoints` total. Sequential score transfer needs the exact contribution belonging to each successful arc.

Add per-arc point ownership:

```js
group.bankPoints
```

When a LANDED stroke is committed to the current word:

```js
group.bankPoints = landedLinePoints;
```

The same exact full-precision value is also added to `pendingWordPoints` as today.

Do not derive per-arc score from visual segment length or endpoint distance.

---

## 4. Arc-group lifecycle changes

Add `bankPoints` to every arc-group object.

Defaults/reset:

```js
bankPoints: 0
```

`resetArcGroup()` must clear it.

`snapshotArcGroup()` must preserve it so a CONFIG-driven segment-pool rebuild does not lose the exact point value of current-word committed arcs.

Active, uncommitted arcs may keep `bankPoints = 0` until they are successfully committed.

---

## 5. Transfer batch data model

Replace the old simultaneous structure conceptually equivalent to:

```js
{
  arcGroups,
  points,
  progress
}
```

with ordered transfer entries:

```js
{
  id,
  entries: [
    { group, points, complete: false },
    ...
  ],
  points,
  startTime,
  arcDurationMs,
  durationMs, // total = arcDurationMs × entry count
  easingName,
  progress,
  complete
}
```

Entry order must match original commit order.

The batch's `points` remains the exact authoritative full word total.

---

## 6. Exact score reconciliation

At batch creation:

```text
entry point total = sum(group.bankPoints)
authoritative batch total = detached pendingWordPoints
```

These should match because both came from the same successful strokes.

To guarantee exact transfer even with floating-point accumulation differences, reconcile any tiny residual onto the newest/final entry:

```js
residual = batchPoints - sum(entry.points)
lastEntry.points += residual
```

This ensures the sequential partial contributions finish at exactly the existing pending-word total.

Do not change the scoring formula.

---

## 7. One ordered batch timeline, with full duration per arc

Each arc keeps the existing configured consume duration:

```text
arcDuration = wordBankTransferDuration
```

For `N` successful arc entries:

```text
total batch duration = arcDuration × N
```

At any moment, elapsed time determines the active arc index and that arc's local `0..1` progress. The configured easing is applied to the current arc's local progress before geometry/score transfer.

Then:

```text
entries before floor(scaledProgress) = fully consumed
current entry = local fractional consumption
entries after current entry = untouched/full
```

Example with four arcs:

```text
elapsed 0 × duration → arc 1 at 0%, arcs 2-4 full
elapsed 0.5 × duration → arc 1 at 50%, arcs 2-4 full
elapsed 1 × duration → arc 1 complete, arc 2 starts
elapsed 2 × duration → arcs 1-2 complete, arc 3 starts
elapsed 3 × duration → arcs 1-3 complete, arc 4 starts
elapsed 4 × duration → all complete
```

Only one arc from a given completed word is actively shrinking at a time.

---

## 8. Consumption direction remains unchanged

For the currently consuming entry:

```js
renderArcGroupRange(group, localProgress, 1, false)
```

where:

```text
localProgress 0 → full original arc
localProgress 1 → fully consumed
```

This preserves the requested direction:

```text
original cursor/stroke start → landed endpoint
```

Do not reverse it.

---

## 9. Future arcs stay fully visible

While an older arc is being consumed, every newer arc in the same transfer batch remains completely visible at normal full line brightness.

For future entries:

```js
renderArcGroupRange(group, 0, 1, false)
```

Do not partially consume them early.

Do not dim them.

---

## 10. Completed arcs are released as they finish

Once one entry reaches local progress 1:

- hide/release that arc group
- mark the entry complete
- set its `group` reference to null after release so it cannot be touched again
- allow the reusable group pool to use that geometry for later gameplay/overlapping transfers

This avoids keeping invisible geometry reserved until the entire word finishes transferring.

---

## 11. Sequential score count-up

The visible score contribution from one active transfer batch must be:

```text
sum(points from fully consumed entries)
+
currentEntry.points * currentEntryLocalProgress
```

Future entries contribute zero until their consumption begins.

This synchronizes score transfer with the visible line currently being used up.

---

## 12. Permanent score banking remains once per batch

Do not permanently add each entry to `bankedScore` as it finishes.

Continue the current robust ownership model:

```text
animation shows partial transfer through scoreDisplayOverride
→ batch completes
→ exact full batch.points added once to permanent bankedScore
→ temporary override contribution disappears
```

This prevents double banking and preserves exact totals.

---

## 13. Score continuity at arc boundaries

When one arc finishes and the next starts, the displayed score must not jump backward or pause due to ownership changes.

At the exact boundary:

```text
finished arc contributes 100% of its points
next arc contributes 0%
```

The sum remains continuous.

---

## 14. Multiple completed-word batches may still overlap

Preserve the current behavior where `nextWordDelayMs` is not blocked by banking animation.

Therefore multiple completed words may theoretically have active transfers at once.

Each batch must sequence its own arcs oldest-to-newest independently.

Across separate batches, their current arcs may animate at the same time. The requested sequential rule applies within each completed word's stored line sequence.

The displayed score remains:

```text
permanent bankedScore
+
sum(partial sequential contribution of every active batch)
```

---

## 15. Update transfer rendering helper

Replace the old logic that rendered every group with the same `batch.progress`.

Add a helper that derives per-entry sequential progress from the batch's current eased progress.

Conceptually:

```js
function sequentialEntryProgress(batch, index) {
  const scaled = clamp(batch.progress, 0, 1) * batch.entries.length;
  return clamp(scaled - index, 0, 1);
}

// `batch.progress` encodes chronological sequence position after applying
// easing only to the currently active arc's local progress.
```

This returns:

- `1` for fully consumed earlier entries
- `0..1` for the current entry
- `0` for future entries

Use one source of truth for both geometry and score math.

---

## 16. `rerenderWordBankTransferArcs()` behavior

CONFIG/resize re-rendering must preserve the current sequential state.

For each entry:

```text
progress == 1 → already consumed; leave absent
0 < progress < 1 → render [progress, 1]
progress == 0 → render full [0, 1]
```

Never regrow an already-consumed older arc.

---

## 17. `releaseWordBankTransferBatch()` behavior

Update batch release logic to iterate entries instead of a flat `arcGroups` array.

Only release groups that are still non-null/in use.

Already consumed/released entries must be skipped safely.

Then clear `batch.entries`.

---

## 18. `finishAllWordBankTransfersImmediately()` behavior

Preserve current semantics:

- cancel RAF
- add each batch's exact full `points` to permanent `bankedScore` once
- release any remaining entry groups
- clear active transfers
- clear score display override

Already released entries must not cause duplicate release issues.

---

## 19. Zero-duration behavior

If:

```js
wordBankTransferDuration <= 0
```

preserve immediate behavior:

```text
add exact word points to bankedScore
release all arc groups
no sequential animation
```

---

## 20. Words with one successful arc

If a completed word has exactly one successful arc, behavior should be visually identical to the current directional consume animation.

The sequential change should not alter this case.

---

## 21. Words with no successful arcs

Preserve current behavior:

- no animation batch required
- any pending point total, if nonzero due to an impossible/inconsistent state, banks safely as current code does
- normal next-word timing remains untouched

---

## 22. Broken / unsuccessful strokes remain absent from the queue

Only successfully LANDED-and-clicked arcs are stored in `committedWordArcs`.

Therefore broken and early-click strokes naturally create no sequential transfer entry.

Do not add placeholder intervals for failed strokes.

The sequence is oldest-to-newest among the successful stored arcs that actually exist.

---

## 23. No visual changes beyond sequencing

Preserve:

- full white/current configured successful-line brightness
- line thickness
- shell radius
- spherical orientation-space curve
- start-to-end directional shrink
- score typography
- score position
- next-word timing
- easing behavior

Do not add pauses, flashes, spacing delays, dimming, or other effects.

---

## 24. Easing semantics

`wordBankTransferEasing` applies independently to each current arc's local `0..1` consume interval, preserving the same easing shape each arc had before sequencing.

Supported values remain:

```text
linear
easeIn
easeOut
easeInOut
```

Do not add new easing types.

---

## 25. Pool rebuild / CONFIG safety

When a segment-capacity CONFIG change requires rebuilding the arc pool:

- current transfer batches continue to use existing force-finish behavior before rebuild
- current-word committed arc snapshots preserve `bankPoints`
- no pending score is lost
- no committed arc loses its exact transfer points

---

## 26. Runtime word-banking toggle safety

Preserve current true→false behavior:

- force-finish already detached completed-word transfer batches exactly
- bank any current pending word points
- clear current committed arcs

Sequential entries must not change this behavior.

---

## 27. Straight-line disable safety

Preserve current behavior:

- force-finish completed-word transfers exactly
- then clear current-word pending/arc state
- preserve already banked score

---

## 28. Test: two successful arcs

Expected order:

```text
arc 1 consumes 0→100%
arc 2 remains full
then
arc 1 gone
arc 2 consumes 0→100%
```

Score:

```text
arc 1 points count up first
then arc 2 points count up
```

---

## 29. Test: four successful arcs

Verify strictly:

```text
1 → 2 → 3 → 4
```

Never:

```text
1+2+3+4 simultaneously
```

and never reverse order.

---

## 30. Test: mixed successful / broken strokes

Example successful arc history:

```text
stroke A successful
stroke B broken
stroke C successful
stroke D early click
stroke E successful
```

Transfer sequence must be:

```text
A → C → E
```

No blank timing phase for B or D.

---

## 31. Test: exact final score

Record a completed word's pre-transfer:

```text
bankedScore
pendingWordPoints
```

After animation finishes:

```text
new bankedScore == old bankedScore + exact pendingWordPoints
```

regardless of arc count, easing, or frame rate.

---

## 32. Test: score/geometry synchronization

For each current arc:

- at 0% local consume, 0% of that arc's points are visibly transferred
- at ~50% local consume, ~50% of that arc's exact points are reflected in the count-up
- at 100%, all of that arc's points are reflected before the next arc begins

---

## 33. Test: next word overlap

Use a long transfer duration so the next word appears before the previous transfer finishes.

Expected:

- new gameplay remains fully interactive
- old completed word continues sequential consume
- old batch does not touch new-word committed arcs
- score combines both active transfer batches correctly if a second word completes before the first transfer ends

---

## 34. Test: group reuse after individual arc completion

As an older transfer arc finishes and releases its group:

- group may later be acquired by new gameplay
- stale batch logic must never render or release the reused group again
- entry's `group` reference must be nulled/marked complete when released

This is required for safe incremental pool reuse.

---

## 35. Project-rules update after implementation

Replace the rule:

```text
All successful arcs from one completed word consume together using the same batch progress
```

with:

```text
Successful arcs from one completed word consume sequentially in commit order, oldest to newest. Only one arc in that batch is partially consuming at a time; newer arcs remain full until their turn.
```

Also document:

- each committed successful arc stores its exact `bankPoints`
- each ordered successful arc receives the full existing `wordBankTransferDuration`; total batch duration is that duration multiplied by successful arc count
- score partial contribution follows the same per-entry sequential progress
- permanent banking still occurs exactly once per completed-word batch

---

## 36. Recommended implementation order

1. Copy/back up the current `0.0.2-word-bank-consume` build.
2. Add `bankPoints` to arc groups.
3. Clear it in `resetArcGroup()`.
4. Preserve it in `snapshotArcGroup()`.
5. Assign exact landed points on successful commit.
6. Change completed-word batch creation from `arcGroups` to ordered `entries`.
7. Reconcile final entry points to exact aggregate pending total.
8. Add sequential per-entry progress helper.
9. Replace simultaneous geometry rendering with entry-specific rendering.
10. Replace aggregate `batch.points * batch.progress` display contribution with sequential entry contribution.
11. Release completed arc groups individually and null their entry references.
12. Update batch-release helper.
13. Update force-finish helper.
14. Update resize/CONFIG transfer re-rendering.
15. Preserve zero-duration path.
16. Preserve overlapping-batch behavior.
17. Update project rules.
18. Run syntax/static checks.
19. Verify no old simultaneous `batch.arcGroups` rendering remains.
20. Package the new build.

---

## 37. Acceptance criteria

Implementation is complete only when:

- completed-word successful arcs consume strictly oldest-to-newest
- only one arc per transfer batch is partially consuming at a time
- newer arcs remain fully visible until their turn
- each arc still consumes from original movement start toward landed end
- score increments alongside the currently consumed arc
- exact per-arc points come from the successful stroke, not visual geometry approximation
- batch total banks permanently exactly once
- displayed score never moves backward at arc boundaries or batch completion
- failed/noncommitted strokes create no sequence slot
- `wordBankTransferDuration` default remains unchanged and continues to describe one arc's consume/count-up duration; sequencing only extends total word-transfer time by arc count
- next-word timing remains unchanged
- overlapping completed-word batches remain independent
- completed entry groups can be safely reused without stale transfer callbacks touching them
- CONFIG pool rebuilds preserve current-word committed arc point ownership
- immediate/zero-duration path remains safe
- no new visual effects or design changes are introduced
- version remains `0.0.2`
