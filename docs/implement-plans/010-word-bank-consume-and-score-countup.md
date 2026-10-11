# aim_typer — Word-Bank Arc Consumption + Incremental Score Transfer

## Status
**Implemented in the `0.0.2-word-bank-consume` build.**

This pass was checked against the actual current functions and ownership model, including:

- `fireAtCrosshair()`
- `consumeStraightLineForCorrectClick()`
- `commitLandedStrokeToCurrentWord()`
- `finalizeCompletedWordBank()`
- `pressLetter()` / `nextWord()`
- `pendingWordPoints`
- `bankedScore`
- `committedWordArcs`
- `activeArcGroup`
- `renderArcGroup()` / `render3DSegment()`
- `ensureStraightLineArcGroupPool()`
- `applyConfig()` / resize re-render behavior
- the existing cross-word first-letter opportunity

The major second-pass correction is lifecycle-related:

> **The bank animation must not delay the next word.**

The current game already defines `nextWordDelayMs` as the delay from word completion to the next word. The requested banking animation did not ask to change that gameplay timing. Therefore the consume/count-up animation runs independently while the existing next-word timer continues exactly as it does now.

That requires completed-word arcs and points to be detached into their own transfer batch instead of leaving them in the current-word state until the animation finishes.

---

# 1. Requested behavior

Current behavior:

```text
word completes
→ pendingWordPoints instantly added to bankedScore
→ committed successful arcs instantly disappear
```

New behavior:

```text
word completes
→ completed word's successful arcs become a bank-transfer batch
→ each arc is progressively consumed from its ORIGINAL START toward its ORIGINAL END
→ the score number rises incrementally while that geometry is being consumed
→ when that transfer reaches 100%, its exact points become permanently banked
→ its consumed arc groups are released
```

For one stroke:

```text
cursor came from here                         landed here
START -------------------------------------------------> END
^^^^
consumption begins here
```

Visible remainder:

```text
0% consumed
START =============================================== END

35% consumed
                  ================================ END

70% consumed
                                  ================ END

100% consumed
                                                   END
                                                   gone
```

This is directional geometry consumption, not a full-line opacity fade.

---

# 2. Preserve current gameplay timing

Do **not** add the transfer duration in front of `nextWordDelayMs`.

Current word timing remains:

```text
final correct click
→ pressLetter() marks word complete
→ existing nextWordDelayMs timer starts
→ nextWord() appears at the same time it does today
```

At the same final click, independently:

```text
completed word's bank transfer begins
→ arcs consume
→ score counts upward
```

Therefore, with the current defaults:

```js
nextWordDelayMs: 180
wordBankTransferDuration: 0.6
```

the next word can appear while the previous completed word's arcs are still being consumed.

This is intentional **only to preserve the existing gameplay timing**. It is not a new gameplay rule.

Do not block input during the transfer.
Do not delay `nextWord()` because of the transfer.
Do not change `startLineOnNextWord` behavior.

---

# 3. Preserve the user's current CONFIG defaults

Keep all current values unchanged, including:

```js
straightLineWorldDistance: 500,
straightLineColor: "#ffffff",
straightLineOpacity: 1.0,
straightLinePointsPerDegree: 1,
straightLineArcMaxSegments: 32,
straightLineArcDegreesPerSegment: 3,
straightLineArcSegmentOverlap: 0.75,
wordBankingEnabled: true,
scoreRounding: 0,
nextWordDelayMs: 180
```

Add only the requested bank-animation parameters.

---

# 4. New CONFIG parameters

Add:

```js
wordBankTransferDuration: 0.6,    // seconds. Duration of arc consumption + score transfer.
wordBankTransferEasing: "linear", // timing curve shared by arc consumption and score count-up.
```

These belong near the existing word-banking / score settings.

Do not reuse:

```js
straightLineFadeDuration
```

Broken-line fading and successful completed-word consumption are separate systems.

No new visible UI control is required.

---

# 5. Preserve full brightness until geometry is consumed

A successful committed arc remains at the normal line appearance:

```js
straightLineColor
straightLineOpacity
```

The consume animation changes only how much of its geometry remains.

Do not add:

- dimming
- recoloring
- glow
- particles
- endpoint markers
- labels
- score labels
- scale pulses

The line is simply used up from start to end.

---

# 6. Preserve the current spherical aim-arc model

Current arc geometry is authoritative:

```text
linear interpolation in rendered yaw/pitch
→ each orientation maps to the fixed-radius aim shell
```

Consumption must operate on that same path.

Do not replace it with:

- screen-space clipping
- a straight 3D chord
- historical mouse-path geometry
- endpoint SLERP / great-circle interpolation
- keyboard-surface projection

The remaining line must stay on:

```js
straightLineWorldDistance: 500
```

---

# 7. Consumption direction comes from frozen stroke orientation

Each successful committed arc already has:

```js
group.startYaw
group.startPitch
group.endYaw
group.endPitch
```

Consumption is always:

```text
(startYaw, startPitch)
→
(endYaw, endPitch)
```

Do not infer direction from:

- current cursor position
- current camera orientation
- screen left/right
- DOM element order
- key positions
- segment count

The original movement direction is already stored explicitly.

---

# 8. Do not mutate frozen source geometry

During consumption, keep these unchanged:

```js
group.startYaw
group.startPitch
group.endYaw
group.endPitch
```

Do not advance `group.startYaw` every frame.

Instead render a temporary sub-range of the original frozen arc.

This avoids compounding interpolation error and nonlinear shrink speed.

---

# 9. Refactor the renderer to support normalized ranges

Add a lower-level renderer conceptually like:

```js
renderArcGroupRange(group, fromT, toT, broken = false)
```

Normal full arc:

```js
renderArcGroupRange(group, 0, 1, false)
```

Consumed completed-word arc:

```js
renderArcGroupRange(group, transferProgress, 1, false)
```

So:

```text
progress 0.00 → render 0.00..1.00
progress 0.25 → render 0.25..1.00
progress 0.50 → render 0.50..1.00
progress 0.75 → render 0.75..1.00
progress 1.00 → render nothing
```

Keep `renderArcGroup()` as the normal full-range wrapper if that minimizes changes:

```js
function renderArcGroup(group, broken = false) {
  renderArcGroupRange(group, 0, 1, broken);
}
```

---

# 10. Range interpolation math

For a range:

```js
fromT = clamp(fromT, 0, 1);
toT = clamp(toT, fromT, 1);
```

Derive the visible start orientation from the original frozen arc:

```js
visibleStartYaw = lerp(group.startYaw, group.endYaw, fromT);
visibleStartPitch = lerp(group.startPitch, group.endPitch, fromT);
```

Derive the visible end orientation:

```js
visibleEndYaw = lerp(group.startYaw, group.endYaw, toT);
visibleEndPitch = lerp(group.startPitch, group.endPitch, toT);
```

For completed-word banking, `toT` remains `1`.

Then map intermediate orientations through the existing:

```js
aimWorldPointForOrientation(yaw, pitch)
```

---

# 11. Consumption must be smooth inside segments

Do not remove whole DOM segments one at a time.

The moving consumed boundary must be able to begin in the middle of what used to be segment 0, then segment 1, etc.

Every animation frame:

1. compute the remaining normalized range
2. regenerate the remaining sub-arc
3. use only as many existing segment elements as needed
4. hide unused pool elements

This produces continuous shortening rather than 3-degree stepping.

---

# 12. Tiny-range termination

Near progress 1, the remaining span approaches zero.

If the remaining angular span is below a tiny implementation epsilon:

```text
hide all segments for that group
```

Do not force a minimum one-segment arc that creates a persistent white speck.

`straightLineArcSegmentOverlap` must also be prevented from creating a residual visible dot after the true arc has reached zero.

---

# 13. One progress value per completed-word transfer batch

For each completed word:

```text
rawProgress = elapsed / capturedDuration
transferProgress = easing(rawProgress)
```

The same `transferProgress` for that batch controls:

1. the consumed amount of every successful arc from that completed word
2. that completed word's partial contribution to the visible score

This keeps geometry and number synchronized.

---

# 14. All arcs from one completed word consume together

The current instant bank operation clears all of that word's successful arcs at the same banking boundary.

Preserve that boundary without inventing per-arc sequencing:

```js
batch.arcGroups.forEach((group) => {
  renderArcGroupRange(group, batch.progress, 1, false);
});
```

Do not add:

- oldest-first staggering
- newest-first staggering
- per-line delays
- per-line colors

unless explicitly requested later.

---

# 15. Completed-word transfer batches must be detached from current-word state

This is the main lifecycle change required by the second pass.

Current state:

```js
pendingWordPoints
committedWordArcs
```

belongs to the word currently being typed.

At word completion, move that completed word's state into a transfer batch:

```js
const batch = {
  id,
  arcGroups: committedWordArcs,
  points: pendingWordPoints,
  startTime,
  durationMs,
  easingName,
  progress: 0
};
```

Then immediately reset current-word ownership:

```js
committedWordArcs = [];
pendingWordPoints = 0;
```

The arc groups themselves remain `inUse`; ownership simply moves from the current word to the bank-transfer batch.

This lets the next word begin normally while the old word is still visually banking.

---

# 16. Do not clear transferred arc groups at batch creation

At transfer start:

- do not call `releaseArcGroup()` on those groups
- do not call `clearCommittedWordArcs()` on the moved groups
- do not zero their geometry
- do not start a broken fade

They remain visible exactly as they were at the final click.

The first transfer frame at progress 0 must be visually identical to the pre-transfer state.

---

# 17. Current-word state becomes immediately reusable

After detaching the completed word:

```js
committedWordArcs = [];
pendingWordPoints = 0;
```

So the next word's successful arcs and points belong only to the new word.

Do not let new-word points accumulate into an older animation's point total.

---

# 18. Preserve `pressLetter()` next-word scheduling

The first-pass plan proposed removing next-word scheduling from `pressLetter()`.

**Do not do that.**

Current `pressLetter()` behavior:

```js
if (completed) {
  window.setTimeout(nextWord, CONFIG.nextWordDelayMs);
}
```

should remain unless another existing bug independently requires changing it.

The requested bank animation does not need ownership of word scheduling.

This minimizes behavioral changes and preserves the exact current `nextWordDelayMs` semantics.

---

# 19. Preserve cross-word first-letter opportunity

Current behavior:

```text
word completes
→ startLineOnNextWord = true
→ nextWord() eventually renders
→ beginStraightLineOpportunity()
```

Preserve it exactly.

The outgoing bank animation must not suppress or postpone that opportunity.

The incoming stroke to the first letter of the new word belongs to the new word's normal pending/committed state, as it does now.

---

# 20. Support overlapping completed-word transfers safely

Because transfer duration is configurable and does not block next-word timing, a later word may theoretically complete before an earlier transfer finishes.

Do not assume there can only ever be one active transfer.

Use:

```js
let wordBankTransfers = [];
```

Each completed word owns an independent transfer batch.

This is especially important if the user experiments with long durations such as:

```js
wordBankTransferDuration: 2
```

Do not force-finish an earlier word merely because a later word completes.
Do not merge two words' frozen geometry into one ownership record.

---

# 21. One shared RAF loop can update every active transfer

Do not create one independent RAF chain per arc or per line.

Use one bank-transfer animation loop:

```js
wordBankTransferFrameId
```

Each frame:

1. update every active transfer batch
2. render each batch's remaining arc ranges
3. finalize batches that reached 100%
4. compute the current score display value
5. request another frame only if at least one transfer remains

This keeps lifecycle management simple and avoids unnecessary callbacks.

---

# 22. Transfer batch data model

Recommended shape:

```js
{
  id: 1,
  arcGroups: [...],
  points: 12.4,
  startTime: 0,
  durationMs: 600,
  easingName: "linear",
  progress: 0,
  complete: false
}
```

No per-arc point fields are required.

Current `pendingWordPoints` already contains the exact aggregate score for the completed word.

---

# 23. Incremental score display with overlapping transfers

Do not repeatedly mutate permanent `bankedScore` by tiny frame deltas.

Permanent score remains exact.

While transfer batches are active, derive the temporary visible score as:

```js
animatedContribution = sum(
  batch.points * batch.progress
  for every active batch
);

visibleScore = bankedScore + animatedContribution;
```

When a batch reaches 100%:

```js
bankedScore += batch.points;
```

then remove that batch from the active list.

Because its partial contribution disappears from the sum at the same moment its full value enters `bankedScore`, the displayed number remains continuous.

---

# 24. `scoreDisplayOverride`

Use an optional temporary display value:

```js
let scoreDisplayOverride = null;
```

Normal:

```text
no active transfers
→ scoreDisplayOverride = null
→ display bankedScore
```

During transfer animation:

```text
scoreDisplayOverride = bankedScore + sum(active partial contributions)
```

Refactor:

```js
updateScoreDisplay()
```

to use:

```js
const value = scoreDisplayOverride ?? bankedScore;
scoreEl.textContent = formatScore(value);
```

No second visible counter.

---

# 25. Preserve `scoreRounding`

Every temporary visible score value passes through existing:

```js
formatScore(...)
```

So:

```js
scoreRounding: 0
```

continues to control display formatting.

Do not round transfer points before permanent banking.

Final accounting remains full precision internally.

---

# 26. Exact permanent banking

For each completed transfer batch:

```js
bankedScore += batch.points;
```

exactly once.

Do not bank at batch creation.
Do not bank frame-by-frame.
Do not bank rounded display values.

After the batch is permanently committed:

- release its arc groups
- remove the batch from `wordBankTransfers`
- recompute score display override from any remaining active transfers

---

# 27. Zero-point successful arcs

A successful line can theoretically exist while scoring zero if a tuning value such as:

```js
straightLinePointsPerDegree: 0
```

is used.

If a completed word has committed successful arc geometry but `points === 0`:

- still run the arc-consumption animation
- the score simply remains unchanged

The animation is driven by committed geometry existence, not only by point total.

---

# 28. No committed geometry edge case

If a completed word has:

```text
no committed successful arcs
and
0 pending points
```

there is no bank animation to run.

Leave current next-word behavior untouched.

If an impossible/inconsistent state produces positive points but no geometry, preserve the points safely by banking them without fabricating a line.

---

# 29. Easing implementation

Add a small deterministic helper:

```js
applyWordBankTransferEasing(t, name)
```

Supported names:

```text
"linear"
"easeIn"
"easeOut"
"easeInOut"
```

Unknown names fall back to:

```text
linear
```

Clamp returned progress to:

```text
0..1
```

The same eased batch progress controls both:

- its arcs' consumed geometry
- its partial score contribution

---

# 30. Capture duration/easing at batch creation

When a word completes, capture:

```js
batch.durationMs
batch.easingName
```

from CONFIG.

Editing CONFIG while that batch is already active must not change its timing mid-animation.

Newly completed words use the newly configured values.

This keeps individual transfer animations deterministic.

---

# 31. Duration edge cases

If:

```js
wordBankTransferDuration <= 0
```

then for that completed word:

- bank exact points immediately
- release its arc groups immediately
- do not start a RAF solely for it
- do not alter existing next-word timing

No divide-by-zero.
No NaN progress.

---

# 32. RAF timing must be elapsed-time based

Use `requestAnimationFrame` timestamps or `performance.now()`.

Do not assume 60 FPS.
Do not subtract a fixed amount per frame.
Do not use `setInterval` for the score.

Required:

```text
progress = elapsed real time / captured duration
```

---

# 33. Monotonicity

Within each transfer batch:

```text
progress never decreases
consumed amount never decreases
partial score contribution never decreases
```

Clamp raw and eased progress to `0..1`.

No arc regrowth during ordinary animation.

---

# 34. Multi-transfer score monotonicity

With several overlapping batches, total displayed score must still never decrease.

When one batch completes:

```text
its partial contribution leaves the temporary sum
AND
its exact full value enters bankedScore
```

in the same animation frame before rendering the score.

This guarantees continuity.

---

# 35. Arc groups must remain independently owned

At any moment, an arc group may belong to exactly one of:

```text
free pool
activeArcGroup
current-word committedWordArcs
one completed-word transfer batch
broken fade cleanup
```

Never allow one group to be referenced by two owners.

At completed-word transfer creation:

```text
current committedWordArcs ownership
→ transfer batch ownership
```

not a copy plus old ownership.

---

# 36. Pool capacity must no longer assume only one word's geometry exists

Current:

```js
maxWordArcGroupCapacity()
```

returns the maximum word length, which is enough for:

```text
one current word's committed arcs + one active arc
```

but not necessarily enough once outgoing transfer arcs can coexist with the next word.

Second-pass requirement:

- keep the current maximum-word-length preallocation as the baseline
- allow the pool to grow on demand when no free group exists
- growth occurs only at discrete group acquisition, never per animation frame
- grown groups stay in the reusable pool afterward

Conceptually:

```js
function acquireFreeArcGroup() {
  ensureBasePool();

  let group = straightLineArcGroups.find(g => !g.inUse);

  if (!group) {
    group = createStraightLineArcGroup(currentSegmentCapacity);
    straightLineArcGroups.push(group);
  }

  resetArcGroup(group, false);
  return group;
}
```

This makes long configurable transfer durations safe without imposing an arbitrary maximum number of overlapping words.

---

# 37. No per-frame DOM creation

Dynamic pool growth is allowed only when a new arc group is actually required and no free group exists.

Do not create segments:

- inside the bank RAF loop
- inside `renderArcGroupRange()`
- once per frame

Once a group exists, all of its segments remain reusable.

---

# 38. Segment-count CONFIG rebuild must preserve transfer batches

Current `ensureStraightLineArcGroupPool()` snapshots only:

- `activeArcGroup`
- `committedWordArcs`

After this feature, it must also account for groups owned by active completed-word transfer batches.

If `straightLineArcMaxSegments` changes and a pool rebuild is necessary, do not silently delete transfer geometry or points.

Preferred safe approaches, in order:

1. Snapshot/rebuild/rebind every in-use owner, including transfer batches.
2. Or, if that refactor is disproportionately invasive, force-finish all active completed-word transfers exactly before rebuilding the segment pool.

Do not lose earned points.
Do not leave stale group references.

Ordinary CONFIG changes that do not require pool reconstruction should not finish transfers.

---

# 39. Resize / normal re-render must not regrow consumed arcs

Current:

```js
rerenderCommittedWordArcs()
```

renders current-word committed arcs in full.

Keep that behavior for the **current word**.

Add a separate transfer-batch rerender path:

```js
rerenderWordBankTransferArcs()
```

which uses each batch's stored current progress:

```js
renderArcGroupRange(group, batch.progress, 1, false)
```

So resize or `applyConfig()` cannot restore an already half-consumed line to full length.

---

# 40. Current active/current-word arcs remain unaffected by transfer rendering

The bank-transfer RAF must render only arc groups belonging to transfer batches.

It must not touch:

- `activeArcGroup`
- the new current word's `committedWordArcs`
- broken current attempts

This is essential once the next word can be active while an older word is still banking.

---

# 41. Broken-line fade remains completely separate

Broken arcs are never moved into completed-word transfer batches.

Preserve:

```js
straightLineFadeDuration
```

and existing per-group:

```js
fadeTimer
visualGeneration
```

for broken attempts only.

Do not repurpose broken fade timers for successful bank consumption.

---

# 42. `wordBankingEnabled: false` remains unchanged

Immediate mode stays exactly as current:

```text
LANDED + correct click
→ points immediately enter bankedScore
→ score display updates immediately
→ successful arc clears
```

No word-transfer batch is created.
No consume animation runs.

---

# 43. Final successful stroke must enter the transfer batch

Current final-click order is already useful:

```text
fireAtCrosshair()
→ consumeStraightLineForCorrectClick()
   → final LANDED stroke may enter pendingWordPoints + committedWordArcs
→ pressLetter()
→ completed result
```

Only after that should completed-word transfer creation happen.

Therefore the final successful stroke is included exactly once in:

- the completed word's points
- the completed word's consumed arc geometry

Do not snapshot before `consumeStraightLineForCorrectClick()`.

---

# 44. Completion with a failed final stroke

If earlier strokes were successful but the final stroke earns zero:

```text
pendingWordPoints > 0
committedWordArcs.length > 0
```

The final key still completes the word.

The earlier successful arcs move into the transfer batch and are consumed normally.
The final failed stroke contributes no geometry and no points.

---

# 45. Current finalization function should become transfer creation

Current:

```js
finalizeCompletedWordBank()
```

instantly:

```text
adds pending points
zeros pending points
updates score
clears committed arcs
```

Replace its word-banking role with something conceptually like:

```js
beginCompletedWordBankTransfer()
```

Responsibilities:

1. verify `wordBankingEnabled`
2. capture completed word's exact `pendingWordPoints`
3. capture/move completed word's `committedWordArcs`
4. immediately reset current-word pending/committed containers
5. if there is geometry, create a transfer batch
6. if duration is zero, resolve it immediately
7. if no geometry but positive points, bank safely
8. ensure the shared bank RAF loop is running if needed

It must **not** touch the existing `nextWordDelayMs` timer.

---

# 46. Score display architecture

Refactor:

```js
updateScoreDisplay()
```

from:

```js
scoreEl.textContent = formatScore(bankedScore);
```

to:

```js
const value = scoreDisplayOverride ?? bankedScore;
scoreEl.textContent = formatScore(value);
```

The bank RAF computes `scoreDisplayOverride` after all batch updates for that frame.

When `wordBankTransfers.length === 0`:

```js
scoreDisplayOverride = null;
```

and the normal permanent score is shown again.

---

# 47. Transfer update order per frame

Recommended frame order:

```text
1. capture current timestamp
2. update raw/eased progress for every active batch
3. render each batch's remaining arc range
4. identify batches whose raw progress reached 1
5. for each completed batch:
      bankedScore += batch.points exactly once
      release every batch arc group
      remove batch
6. compute partial contributions from remaining active batches
7. scoreDisplayOverride = bankedScore + partialContributionSum
   or null if none remain
8. updateScoreDisplay()
9. request next frame only if transfers remain
```

This ordering prevents one-frame score drops when a batch crosses 100%.

---

# 48. Transfer generation / stale RAF safety

Use a shared animation generation value if needed:

```js
wordBankTransferGeneration
```

A scheduled callback should verify it still owns the current RAF lifecycle before mutating state.

At minimum:

- store one `wordBankTransferFrameId`
- never start duplicate RAF loops
- cancel/clear it on global forced cleanup

Batch IDs should remain unique for debugging/ownership.

---

# 49. Straight-line disable during active transfers

Current:

```js
setAimTyperStraightLine(false)
```

clears current pending/current-word arc state.

After this feature, completed-word transfer batches may still contain earned-but-not-yet-permanently-banked points.

Before globally disabling the straight-line system:

```text
force-finish all active bank-transfer batches exactly
→ bank their full points
→ release their arc groups
→ clear score override
→ then perform existing straight-line disable cleanup
```

Never lose already-earned completed-word points.

---

# 50. Forced-finish helper

Add conceptually:

```js
finishAllWordBankTransfersImmediately()
```

It should:

- cancel the shared bank RAF
- add every active batch's exact full `points` to `bankedScore`
- release every transfer-owned arc group
- clear `wordBankTransfers`
- clear `scoreDisplayOverride`
- update the score once

It must not modify:

- current word's `pendingWordPoints`
- current word's `committedWordArcs`
- current active attempt

unless the caller separately does so.

---

# 51. Blur / pointer-lock loss

Completed-word transfer batches are already resolved gameplay events.

Pointer-lock loss, blur, or tab visibility changes must not:

- break transfer arcs
- erase transfer points
- move them back into current-word state

RAF may pause in a hidden tab. Because progress is elapsed-time based, the next callback can naturally advance to the correct current progress or finish.

Current active/new-word attempt interruption behavior remains unchanged.

---

# 52. Aim-lerp toggles during transfer

Changing aim lerp affects the current live attempt according to existing rules.

It does not affect completed transfer batches.

Their arc geometry is frozen in world space and only their normalized visible range changes.

---

# 53. Score visibility

If:

```js
scoreEnabled === false
```

all transfer math still runs normally.

When score is enabled again, the display reflects:

```text
bankedScore + active partial transfer contributions
```

if transfers are still running, otherwise exact permanent `bankedScore`.

---

# 54. Repeated letters

Repeated-letter words remain unchanged.

Each successful committed stroke keeps its own group/start/end orientation.

When that word completes, all of those groups move into the same transfer batch and each consumes from its own original start toward its own end.

No ownership collision.

---

# 55. Performance model

During ordinary play with no bank transfer:

- unchanged active-arc rendering cost

During one transfer:

- only that batch's remaining arc geometry is updated per frame

During overlapping transfers:

- each active batch's transfer-owned groups update per frame

No DOM nodes are created per frame.
No hit testing is added for transfer arcs.
No historical path data is stored.

Dynamic pool growth happens only when a new live/committed arc needs a group and no reusable group is free.

---

# 56. Do not animate the score with independent CSS

Do not use:

- CSS counter animation
- CSS transition on text
- `setInterval`
- a separate score tween

The numeric display is derived from the same JS transfer progress that consumes the arcs.

This guarantees synchronization.

---

# 57. Do not add a second disappearance phase

At transfer progress 1:

```text
remaining arc range = zero
```

Release the group.

Do not then run an additional opacity fade.

The directional consumption itself is the disappearance.

---

# 58. Preserve line depth and shared 3D world

Consumed and unconsumed portions remain under the existing:

```html
#straightLineWorldLayer
```

inside the single authoritative:

```html
#world
```

Do not create:

- a transfer overlay world
- a screen-space bank layer
- separate perspective
- separate camera transform

Outgoing transfer arcs and new-word arcs can coexist under the same world.

---

# 59. Function-level target architecture

Recommended additions/refactors:

```js
applyWordBankTransferEasing(t, easingName)
renderArcGroupRange(group, fromT, toT, broken = false)
beginCompletedWordBankTransfer()
ensureWordBankTransferLoop()
updateWordBankTransfers(timestamp)
rerenderWordBankTransferArcs()
finishAllWordBankTransfersImmediately()
```

Existing helpers retained:

```js
commitLandedStrokeToCurrentWord()
render3DSegment()
aimWorldPointForOrientation()
releaseArcGroup()
```

`pressLetter()` / `nextWord()` timing ownership remains unchanged.

---

# 60. Suggested runtime state additions

```js
let wordBankTransfers = [];
let wordBankTransferFrameId = 0;
let wordBankTransferGeneration = 0;
let nextWordBankTransferId = 1;
let scoreDisplayOverride = null;
```

Each batch stores its own:

```js
id
arcGroups
points
startTime
durationMs
easingName
progress
```

Do not mix these into `LINE_STATE`.

---

# 61. CONFIG application during transfers

If `applyConfig()` is called while transfers are active:

- duration/easing already captured by existing batches do not change
- line color/thickness/world distance changes may re-render transfer arcs at their current progress
- current transfer progress must not reset
- consumed geometry must not regrow
- current score animation must not restart

If segment-pool reconstruction is unavoidable because `straightLineArcMaxSegments` changed, preserve/bank transfer state safely as defined in the pool rebuild section.

---

# 62. Score rounding regression tests

Test:

```js
scoreRounding: 0
scoreRounding: 1
scoreRounding: 2
```

Expected:

- temporary display formats correctly
- final permanent score stays exact
- no floating-point garbage appears

---

# 63. Duration regression tests

Test:

```js
wordBankTransferDuration: 0
wordBankTransferDuration: 0.1
wordBankTransferDuration: 0.6
wordBankTransferDuration: 2
```

Expected:

- 0 resolves immediately
- positive durations are frame-rate independent
- next-word appearance timing remains governed only by `nextWordDelayMs`
- final permanent score is identical for every duration

---

# 64. Easing regression tests

Test all supported easing values.

Expected:

- geometry and partial score contribution use identical eased progress
- starts exactly at 0
- finishes exactly at 1
- never overshoots
- unknown string falls back to linear

---

# 65. Direction regression tests

Test successful arcs:

- left → right
- right → left
- top → bottom
- bottom → top
- both diagonals

Expected:

- line always begins disappearing from the stored movement start
- landed endpoint remains fixed until consumed
- no screen-direction special cases

---

# 66. Curved-arc regression

Use a long curved spherical arc.

Expected:

- consumed boundary travels along the existing shell path
- remaining geometry stays on `straightLineWorldDistance: 500`
- no straight-chord shortcut
- no arc regrowth

---

# 67. Multi-arc completed-word regression

Complete a word with several successful strokes.

At final click:

- all successful arcs move into one transfer batch
- current-word committed list resets immediately
- score begins rising
- all batch arcs consume together from their own starts

At transfer completion:

- batch points enter permanent score once
- all batch groups release cleanly

---

# 68. Next-word overlap regression

With default:

```js
nextWordDelayMs: 180
wordBankTransferDuration: 0.6
```

Expected:

- next word appears after the same 180 ms as before
- previous word's arcs may still be consuming
- new target lifecycle works normally
- old transfer arcs do not become current-word committed arcs
- new-word pending points remain separate

This is a primary second-pass regression test.

---

# 69. New live arc during old transfer

While an older completed word is still banking:

- start a new-word stroke
- acquire an independent arc group
- render it normally

Expected:

- outgoing consumed arcs remain independent
- new live arc is not shortened by old transfer progress
- no group is shared between them

---

# 70. Overlapping transfer regression

Set a long transfer duration and complete another word before the previous transfer finishes.

Expected:

- both transfer batches remain valid
- each batch has its own progress/timing
- both sets of arcs consume correctly
- visible score equals permanent banked score plus all active partial contributions
- score never moves backward
- each batch banks exactly once when it completes

---

# 71. Pool growth regression

Force enough simultaneous geometry to exhaust the original max-word-length group count.

Expected:

- a new reusable arc group is created at discrete acquisition time
- no stroke fails because the pool is temporarily full
- no existing transfer geometry is overwritten
- no DOM creation occurs inside the RAF loop
- grown groups are reused later

---

# 72. Mixed success/failure regression

Word contains:

```text
successful stroke
broken stroke
successful stroke
early clicked stroke
successful stroke
```

At word completion:

- only successful committed arcs move into transfer batch
- batch points exactly match current `pendingWordPoints`
- failed geometry is not recreated

---

# 73. Final failed stroke regression

Earlier successful arcs + failed final transition.

Expected:

- final key still completes word
- earlier successful arcs transfer/consume
- score counts only earlier pending value
- no fake final arc appears

---

# 74. Zero-point arc regression

Temporarily use:

```js
straightLinePointsPerDegree: 0
```

while producing valid successful arcs.

Expected:

- arcs still consume at word completion
- score remains numerically unchanged
- groups release at end

---

# 75. No-success word regression

Complete a word with no committed successful arcs.

Expected:

- no meaningless bank RAF is created
- score does not animate
- next word timing remains exactly current behavior

---

# 76. Repeated-letter regression

Use repeated-letter words.

Expected:

- every successful frozen arc remains independently owned
- transfer consumes each in its original direction
- no group collisions

---

# 77. Resize during transfer

Resize while one or more transfers are active.

Expected:

- progress does not reset
- transfer-owned arcs re-render at current partial range
- consumed portions do not reappear
- current/new-word arcs remain unaffected
- score animation continues

---

# 78. `applyConfig()` during transfer

Call `applyConfig()` during an active transfer.

Expected:

- transfer progress/timing remains intact
- captured duration/easing remain unchanged for existing batches
- visual geometry updates safely to current visual CONFIG where applicable
- no score reset
- no duplicate banking

---

# 79. Pointer-lock / blur regression

Lose pointer lock or blur window during transfer.

Expected:

- completed transfer batches remain valid
- current live stroke follows existing interruption rules independently
- transfer score is not lost
- returning to the page does not duplicate completion

---

# 80. Straight-line disable regression

Disable straight-line mode while transfers are active.

Expected:

- all active completed-word transfer points are force-banked exactly once
- transfer arc groups release
- score override clears
- then existing straight-line disable cleanup runs
- permanent score is preserved

---

# 81. Immediate mode regression

Set:

```js
wordBankingEnabled: false
```

Expected:

- no transfer batches
- no arc consumption animation
- LANDED correct clicks bank immediately exactly as current build
- word timing unchanged

---

# 82. No unrelated design changes

Do not add or alter:

- score styling
- score position
- score font
- arc color
- arc opacity before consumption
- key behavior
- key colors
- confetti
- sound
- environment
- aim lerp
- break/settle thresholds
- scoring formula
- next-word delay
- typing flow

Implementation scope is strictly:

```text
directional successful-arc consumption
+
synchronized incremental score display during banking
```

---

# 83. Project-rules update after implementation

Update `docs/project_rules.txt` with:

- completed-word successful arcs are directionally consumed from their frozen movement start toward their frozen landed end instead of disappearing instantly
- consumption renders a shrinking sub-range of the existing spherical yaw/pitch arc; it is not a whole-line opacity fade
- each completed word becomes an independent bank-transfer batch containing that word's frozen successful arc groups and exact pending points
- completed-word transfer state is detached from the current word immediately so the next word keeps the existing `nextWordDelayMs` timing
- the bank animation must not delay `nextWord()` or the existing cross-word first-letter opportunity
- transfer duration/easing are configurable through `wordBankTransferDuration` and `wordBankTransferEasing`
- each transfer batch uses one shared progress value for its arc consumption and partial score contribution
- the visible score during active transfers equals permanent `bankedScore` plus the sum of all active partial transfer contributions
- permanent points are committed exactly once when each transfer batch completes
- overlapping completed-word transfers are valid and must not share arc ownership
- the reusable arc-group pool may grow on demand outside animation frames when transfer overlap requires more groups
- broken-line fading remains separate and continues using `straightLineFadeDuration`
- `wordBankingEnabled: false` preserves current immediate banking behavior

Mark plan 010 implemented only after all regressions pass.

---

# 84. Recommended implementation order

1. Back up the current `0.0.2-word-banking` build.
2. Add `wordBankTransferDuration` and `wordBankTransferEasing` to CONFIG.
3. Add `wordBankTransfers`, shared RAF state, batch IDs, and `scoreDisplayOverride`.
4. Refactor `updateScoreDisplay()` to support the optional animated display value.
5. Refactor `renderArcGroup()` into a full-range wrapper around `renderArcGroupRange()`.
6. Verify `renderArcGroupRange(group, 0, 1)` is visually equivalent to current rendering.
7. Add smooth partial-range rendering and tiny-range termination.
8. Add easing helper with safe fallback.
9. Refactor arc-group pool acquisition so it can grow on demand outside frame loops.
10. Ensure pool/config rebuild paths preserve or safely finish transfer-owned groups.
11. Replace instant `finalizeCompletedWordBank()` behavior with completed-word transfer-batch creation.
12. On final word completion, move `committedWordArcs` into the new batch and immediately reset the current-word list.
13. Capture `pendingWordPoints` into the batch and immediately reset current-word pending points.
14. Leave `pressLetter()` / `nextWordDelayMs` scheduling unchanged.
15. Preserve `startLineOnNextWord` exactly.
16. Start/ensure the shared bank-transfer RAF loop.
17. Update every active batch each frame.
18. Render each batch's arcs over `[batch.progress, 1]`.
19. Compute temporary visible score from permanent score + active partial contributions.
20. Commit each completed batch's exact points once.
21. Release each completed batch's arc groups.
22. Clear score override when no batches remain.
23. Add transfer-aware resize/config rerendering.
24. Add force-finish-all helper for global straight-line disable/pool-reset safety.
25. Test default duration against unchanged 180 ms next-word timing.
26. Test new live strokes while an old transfer remains visible.
27. Test overlapping completed-word transfers with long duration.
28. Test dynamic pool growth.
29. Test left/right/up/down/diagonal consume direction.
30. Test long spherical arc consumption.
31. Test score rounding 0/1/2.
32. Test duration 0/0.1/0.6/2.
33. Test all easing names and invalid fallback.
34. Test mixed success/failure word.
35. Test failed final transition with earlier successful arcs.
36. Test zero-point successful arcs.
37. Test no-success word.
38. Test repeated letters.
39. Test resize/applyConfig during transfer.
40. Test pointer-lock loss / blur during transfer.
41. Test straight-line disable during transfer.
42. Test `wordBankingEnabled: false` immediate mode.
43. Verify no stale RAF or arc ownership survives release/reuse.
44. Verify final permanent score is identical regardless of duration/easing/overlap.
45. Update project rules.
46. Mark plan implemented.

---

# 85. Acceptance criteria

Implementation is complete only when:

- successful committed arcs no longer disappear instantly when their word banks
- every transferred arc is consumed from its original movement start toward its landed end
- landed endpoint remains fixed while the start-side consumed boundary advances
- remaining geometry follows the existing spherical yaw/pitch arc model
- consumption is smooth inside visual segment boundaries
- no whole-line opacity fade substitutes for consumption
- committed arcs remain normal full color/opacity until their geometry is consumed
- the existing score number rises incrementally during banking
- each transfer batch's score contribution and geometry use the same eased progress
- `scoreRounding` still controls display formatting
- permanent `bankedScore` changes only by exact full transfer values, once per batch
- current-word `pendingWordPoints` resets immediately after its completed word is detached into a transfer batch
- current-word `committedWordArcs` resets immediately after ownership moves into the transfer batch
- the final successful stroke is included exactly once
- broken/early/failed strokes remain excluded exactly as before
- `nextWordDelayMs` timing is unchanged by the bank animation
- the next word can appear while an older word is still banking
- cross-word first-letter opportunity remains unchanged
- new-word arcs/points never mix with older transfer batches
- multiple transfer batches can coexist safely when durations are long
- visible score never decreases when transfers overlap or complete
- the arc pool can grow safely when concurrent ownership exhausts the baseline pool
- no DOM creation occurs inside animation frames
- resize/config re-render never regrows consumed geometry
- straight-line disable cannot lose completed-word transfer points
- broken-line fades remain independent
- duration 0 resolves safely
- unknown easing falls back safely
- `wordBankingEnabled: false` remains current immediate-banking behavior
- no new labels, colors, effects, score decorations, sounds, or unrelated design behavior are added
- all unrelated aim, keyboard, key-state, enclosure, confetti, landing, break, and scoring rules remain unchanged
