# aim_typer — Score Bank Line-Completion Beat

## Status
Implementation plan. Implement immediately after this plan in the same task.

## Goal

Add a score-counter response at the exact moment each sequentially consumed aim line finishes banking.

The score counter should:

- remain bold at all times;
- sit at 75% brightness by default;
- continue incrementing continuously while an aim line is being consumed, exactly as it does now;
- when one aim line reaches 100% consumed, flash to 100% brightness;
- at that same completion moment, move slightly toward the player;
- return to its normal depth after the forward beat;
- use ease-in for the movement toward the player;
- use ease-in again for the movement away from the player;
- trigger once per completed aim line, oldest to newest, matching the existing sequential consumption order.

No other score UI, labels, sounds, colors, or reward treatments are part of this change.

---

## 1. Preserve current banking behavior

Do not alter:

- `wordBankingEnabled`;
- oldest-to-newest sequential aim-line consumption;
- `wordBankConsumeRate` fixed-rate consumption;
- continuous score count-up during the currently consumed aim line;
- exact completed-word point totals;
- overlapping completed-word transfers;
- active-word timing / `nextWordDelayMs`;
- aim-line geometry or disappearance direction;
- score rounding;
- line scoring;
- stroke state machine;
- version `0.0.2`.

The new beat is a visual response to an existing aim-line completion event.

---

## 2. Terminology

Use **aim line**, not arc, for user-facing comments/documentation added by this change.

Existing internal helper names that contain `Arc` do not need a broad refactor unless changing them is necessary for this feature. Avoid unrelated renaming.

---

## 3. Add score animation CONFIG parameters

Add configurable values near the current score settings:

```js
scoreBrightness: 0.75,            // 0-1. Resting score brightness.
scoreBankFlashBrightness: 1.0,    // 0-1+. Peak brightness when one aim line finishes banking.
scoreBankBeatDepth: 10,            // px. Positive Z movement toward the player.
scoreBankBeatInDuration: 0.07,     // seconds. Ease-in movement toward the player / flash rise.
scoreBankBeatOutDuration: 0.10,    // seconds. Ease-in movement back / flash return.
```

Keep existing:

```js
scoreColor: "#ffffff"
scoreFontSize: 32
scoreFontFamily: "JetBrains Mono"
scoreOffsetX: 0
scoreOffsetY: 90
scoreOffsetZ: 0
scoreRounding: 0
```

No visible control is added.

---

## 4. Bold score independently

The score must be bold all the time, independent of banking or brightness.

Use:

```css
font-weight: 700;
```

Update the Google Fonts request so JetBrains Mono weight 700 is available in addition to 400.

Do not animate font weight.

---

## 5. Resting brightness

The score's normal visual state is 75% brightness by default.

Implement through a score-specific brightness filter or equivalent visual-only mechanism rather than changing the configured score color itself.

Conceptually:

```css
filter: brightness(var(--score-brightness));
```

`scoreColor` remains the authoritative base color.

This lets a non-white configured score color retain its hue while brightness changes.

---

## 6. Completion flash

At the exact logical completion of each consumed aim line:

```text
resting brightness
→ peak brightness
→ resting brightness
```

Default:

```text
0.75 → 1.0 → 0.75
```

The brightness peak should coincide with the forward-most point of the Z beat.

---

## 7. 3D beat direction

The score already lives in the shared gameplay 3D world.

The beat must move along score Z only:

```text
normal scoreOffsetZ
→ scoreOffsetZ + scoreBankBeatDepth
→ normal scoreOffsetZ
```

Positive Z is the existing toward-player direction in this CSS 3D scene.

Do not change X/Y position.
Do not scale the number.
Do not move it in screen space.

---

## 8. Two independent ease-in legs

The user explicitly requested ease-in in both directions.

The animation therefore has two intervals:

### Toward player

```text
normal depth → forward depth
```

Duration:

```js
scoreBankBeatInDuration
```

Easing:

```text
ease-in
```

### Away / return

```text
forward depth → normal depth
```

Duration:

```js
scoreBankBeatOutDuration
```

Easing:

```text
ease-in
```

Do not use ease-out for the return.

Brightness should use the same two timing legs.

---

## 9. Use the existing score element

Animate only:

```html
#score
```

Do not create a duplicate score element, proxy, shadow, or HUD layer.

The score remains in its current 3D location and world hierarchy.

---

## 10. Trigger source: consumed aim-line completion

The beat must be triggered by an individual aim line finishing consumption, not by:

- each numerical score increment;
- word completion itself;
- start of aim-line consumption;
- final completion of the whole transfer batch.

Existing sequential transfer state already knows when an entry goes from incomplete to complete.

Add an exactly-once completion marker per transfer entry, for example:

```js
beatTriggered: false
```

or an equivalent state.

---

## 11. Completion detection must be independent of render cleanup

Do not make the beat depend on whether a DOM group happens to be released in `renderSequentialWordBankBatch()`.

The logical event should be derived from transfer progress crossing that entry's completion boundary.

For each entry:

```text
entry end degree = consumeStartDegrees + lineDegrees
```

If previous consumed degrees were below the boundary and current consumed degrees reach/past it:

```text
trigger one score beat
mark completion beat triggered
```

This makes the event exact and prevents render refactors from changing banking rhythm.

---

## 12. Exactly-once guarantee

Each transfer entry can cause at most one beat.

Repeated render frames at progress `1` must not repeatedly flash the score.

Any immediate-finish path must either:

- intentionally emit the appropriate per-line completion beat(s), or
- explicitly skip animation when the feature is bypassed due to a zero/invalid consume rate.

Normal positive-rate consumption is the primary required behavior.

---

## 13. Multiple batches / overlapping words

Completed-word transfers are already allowed to overlap the next word and potentially one another.

Each aim-line completion from any active batch should trigger the same score beat.

The score animation system must therefore tolerate a new completion event while a previous beat animation is still running.

Preferred behavior:

- restart/retrigger the score beat from the score's resting visual definition;
- do not allow stale animation completion callbacks to leave brightness or Z offset wrong;
- after the latest beat completes, score returns to configured resting brightness and depth.

Do not alter transfer ordering within any batch.

---

## 14. Animation implementation

Prefer the Web Animations API on `scoreEl` because it can express two keyframe intervals with independent `ease-in` timing while keeping the CSS base state simple.

Build three keyframes:

```text
0%   = normal Z, resting brightness
peak = +beat depth, flash brightness
100% = normal Z, resting brightness
```

The middle keyframe offset should be based on the configured durations:

```js
peakOffset = inDuration / (inDuration + outDuration)
```

Use `ease-in` on the first interval and `ease-in` on the second interval.

If total duration is zero, immediately restore the base visual state without leaving an animation active.

---

## 15. Base transform consistency

The score's transform includes configurable offsets:

```text
scoreOffsetX
scoreOffsetY
scoreOffsetZ
```

The animation must construct both normal and peak transforms from those same values.

Normal:

```text
translate3d(calc(-50% + X), Y, Z)
```

Peak:

```text
translate3d(calc(-50% + X), Y, Z + beatDepth)
```

Do not hardcode the current default offsets into the animation.

---

## 16. CONFIG reapplication safety

`applyConfig()` must:

- update resting brightness;
- update score transform base offsets;
- keep bold font weight;
- avoid stale score animation state.

If config is reapplied during an active beat, cancel the old animation and return score to the newly configured resting state.

No banking points may be affected.

---

## 17. Visibility behavior

If `scoreEnabled` is false:

- score remains hidden;
- banking logic continues;
- completion beats may be skipped visually;
- re-enabling later shows correct score value and resting state.

Do not let a hidden animation affect scoring.

---

## 18. Score count-up remains continuous

Do not quantize score increments to aim-line boundaries.

During one aim line:

```text
score continues rising continuously as consumed distance advances
```

At that line's final consumed point:

```text
score reaches that line's accumulated endpoint
+ flash/beat occurs
```

Then the next aim line begins contributing.

---

## 19. No extra delay between aim lines

The beat is feedback only.

Do not pause sequential consumption while the score animates.

The next aim line should begin consuming immediately according to the existing fixed-rate transfer timeline.

If the score beat is still returning when the next line finishes, the next completion can retrigger it.

---

## 20. No change to aim-line consumption rate

Keep:

```js
wordBankConsumeRate: 30
```

and the existing fixed angular-degrees-per-second semantics.

Score beat duration does not alter line consumption duration.

---

## 21. No score-scale pulse

The requested beat is depth movement toward the player, not scaling.

Do not use:

```text
scale()
font-size animation
letter-spacing animation
```

Depth is enough.

---

## 22. No new score color

The flash is brightness, not a color change.

Do not add blue, green, yellow, or any other bank color.

Continue using:

```js
scoreColor
```

as the underlying color.

---

## 23. Potential completion helper

Add a focused helper such as:

```js
triggerScoreBankBeat()
```

Responsibilities:

- cancel/restart existing score beat safely;
- compute configured normal and peak Z transforms;
- compute resting and peak brightness;
- compute peak keyframe offset from in/out durations;
- run both ease-in legs;
- ensure final state returns to rest.

Keep transfer/scoring logic outside this helper.

---

## 24. Potential transfer completion helper

Add a helper such as:

```js
triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees)
```

Responsibilities:

- compare previous and new `batch.consumedDegrees`;
- inspect entries in oldest-to-newest order;
- detect newly crossed end thresholds;
- trigger score beat exactly once per newly completed entry;
- set entry completion marker.

This keeps completion rhythm explicit.

---

## 25. Ordering

If one update step crosses more than one very short aim-line boundary, process them in existing entry order:

```text
oldest → newest
```

Do not reverse or sort by DOM order.

Each entry is logically completed in that order.

---

## 26. Zero-length lines

Any zero-length entry should not create unstable repeated beats.

Use the same completion marker and deterministic boundary handling.

Do not let zero-length entries cause an infinite loop or a beat every frame.

---

## 27. Immediate-transfer paths

Current code can immediately finish transfer data when:

- consume rate is zero/invalid;
- total consumed degrees are effectively zero;
- line system is disabled and transfers are forcibly finalized.

Do not add delayed animations that block those cleanup paths.

For forced/immediate finalization, correctness of score/state takes priority over playing every skipped visual beat.

---

## 28. CSS base state

Score CSS should establish:

- `font-weight: 700`;
- resting transform using existing CSS vars;
- resting brightness from a new CSS var such as `--score-brightness`;
- no transition that fights the JS beat animation.

Do not add generic `transition: all`.

---

## 29. Google Fonts weight

Change the existing JetBrains Mono request from weight 400 only to both 400 and 700, for example:

```text
family=JetBrains+Mono:wght@400;700
```

Keep fallbacks intact.

---

## 30. Project rules update

After implementation, update `docs/project_rules.txt` with:

- the score is bold by default;
- resting score brightness default is 75%;
- each completed consumed aim line triggers one score flash to 100% brightness;
- that flash is synchronized with a small toward-player Z beat;
- both forward and return depth movements use ease-in;
- score continues incrementing continuously during line consumption;
- the beat does not pause or alter fixed-rate aim-line consumption;
- effect parameters live in CONFIG.

---

## 31. Tests

### A. Rest state

Expected:
- score is bold;
- score brightness is 75%;
- score sits at normal configured depth.

### B. One successful aim line

Expected:
- score increments continuously during consumption;
- at exact line completion it reaches peak brightness and beats toward player;
- it returns to 75% brightness and normal depth.

### C. Multiple sequential lines

Expected:
- one beat per completed aim line;
- beats happen oldest → newest;
- no beat at mere word completion before first line finishes;
- no additional beat at final batch cleanup beyond the last line's beat.

### D. Long vs short aim lines

Expected:
- line consumption remains fixed-rate;
- short line completes sooner and therefore causes its beat sooner;
- long line takes proportionally longer;
- beat animation itself uses configured beat durations independent of line length.

### E. Count-up synchronization

Expected:
- number rises during consumption;
- completion beat happens when that line's point contribution reaches 100%;
- next line continues incrementing immediately afterward.

### F. Overlapping transfers

Expected:
- completion events from either transfer safely retrigger score beat;
- score value remains exact;
- no stale animation leaves score bright or displaced.

### G. CONFIG offsets

Change score Z/X/Y offsets and beat depth.

Expected:
- normal location respects offsets;
- beat adds only configured Z depth;
- return lands exactly at configured normal location.

### H. Zero durations

Set both beat durations to zero.

Expected:
- no exception;
- score remains at correct resting visual state;
- scoring continues.

### I. Hidden score

Set `scoreEnabled: false`.

Expected:
- score hidden;
- banking still exact;
- no state corruption.

### J. Immediate banking mode

Set `wordBankingEnabled: false`.

Expected:
- no aim-line-consumption completion beats, because no word-bank line consumption occurs;
- current immediate score banking behavior remains otherwise unchanged.

---

## 32. Recommended implementation order

1. Save this plan.
2. Add score beat CONFIG parameters.
3. Update JetBrains Mono font request to include 700.
4. Make `.score` bold.
5. Add resting brightness CSS variable/state.
6. Add score beat animation state/reference.
7. Implement normal/peak transform helper from CONFIG offsets.
8. Implement `triggerScoreBankBeat()`.
9. Add exactly-once completion marker to word-bank transfer entries.
10. Detect crossed per-entry completion boundaries during transfer updates.
11. Trigger one beat per completed aim line in oldest-to-newest order.
12. Keep score count-up and line consumption continuous.
13. Add applyConfig cancellation/reset safety.
14. Verify forced-transfer cleanup does not hang.
15. Update project rules.
16. Run syntax checks.
17. Run targeted logic checks for boundary crossing / exactly-once events.
18. Package build without version bump.

---

## 33. Acceptance criteria

Implementation is complete only when:

- score is always bold;
- default resting score brightness is 75%;
- each normally consumed aim line completion causes exactly one score flash to 100%;
- each completion simultaneously beats the score slightly toward the player;
- toward movement uses ease-in;
- return movement uses ease-in;
- brightness returns to 75%;
- depth returns exactly to configured `scoreOffsetZ`;
- score count-up remains continuous during consumption;
- line consumption remains sequential oldest → newest;
- line consumption remains fixed-rate;
- no pause is inserted between aim lines;
- no extra beat is added for word completion itself;
- overlapping transfer batches do not corrupt score or score visual state;
- configurable score offsets remain respected;
- all new feel values are exposed in CONFIG;
- no unrelated gameplay or visual behavior changes;
- version remains `0.0.2`.
