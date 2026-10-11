# aim_typer — Score Bank Scale Beat + Ideas Log Update

## Status
Implemented in the `0.0.2-score-bank-scale-beat` build.

## Goal
Extend the existing per-aim-line score completion beat with a synchronized scale pulse, while preserving the current brightness flash and Z-depth bump exactly as separate effects.

Also create/update `docs/ideas.txt` using the project's consistent idea formatting and record the explicitly selected future ideas without implementing them.

## Requested current behavior
Every time one sequentially consumed aim line finishes banking:

```text
aim line completes
→ score flashes from resting brightness to peak brightness
→ score moves slightly toward the player
→ score scales up slightly
→ score returns to resting depth / brightness / scale
```

The score remains bold at all times.

Scale timing/easing:

```text
scale 1.0 → configured peak scale: ease-out
peak scale → 1.0: ease
```

The existing depth motion remains:

```text
rest depth → forward depth: ease-in
forward depth → rest depth: ease-in
```

The existing brightness flash remains synchronized to the depth beat.

## 1. Preserve current banking and score behavior
Do not alter:

- fixed-rate aim-line consumption;
- oldest-to-newest sequential banking;
- `wordBankConsumeRate`;
- continuous numerical count-up during consumption;
- per-aim-line completion trigger timing;
- `wordBankingEnabled` behavior;
- pending/permanent score ownership;
- exact full-precision banking totals;
- overlapping completed-word transfers;
- next-word timing;
- aim-line geometry;
- current depth beat parameters or their ease-in/ease-in behavior;
- current brightness flash behavior;
- score boldness;
- version `0.0.2`.

## 2. Add one scale amount parameter
Add near the existing score bank beat CONFIG values:

```js
scoreBankBeatScale: 1.08, // multiplier. Peak score scale when one aim line finishes banking.
```

Use the existing:

```js
scoreBankBeatInDuration
scoreBankBeatOutDuration
```

for the scale pulse timing so scale, brightness, and depth remain synchronized at the same peak moment.

Do not add separate scale-duration parameters unless implementation constraints require them.

## 3. Independent transform channels are required
The current score element owns its world-position transform, including the animated Z-depth beat.

Do not combine scale into the same animated transform because the depth motion must remain ease-in while scale-up must use ease-out.

Instead, keep the existing outer `#score` element responsible for:

- world X/Y/Z placement;
- Z-depth beat;
- brightness filter;
- visibility / accessibility container.

Add one inner score-value element responsible only for:

- displayed number text;
- local scale animation.

Suggested markup:

```html
<div id="score" class="score" aria-label="Banked points">
  <span id="scoreValue" class="score-value">0</span>
</div>
```

This is not a second score counter. It is only a transform wrapper so different easing curves can run independently.

## 4. Update score text through the inner value element
Change score display updates from:

```js
scoreEl.textContent = ...
```

to:

```js
scoreValueEl.textContent = ...
```

Keep visibility toggling on the outer `scoreEl`.

## 5. Scale pulse animation
At each existing `triggerScoreBankBeat()` call:

- cancel/reset any currently running non-stacking score beat;
- start the existing outer depth/brightness animation;
- start an inner scale animation using the same total duration and same peak timestamp.

Scale keyframes:

```text
0%: scale(1)
peak: scale(scoreBankBeatScale)
100%: scale(1)
```

Easing:

```text
0 → peak: ease-out
peak → rest: ease
```

The peak timestamp is still:

```text
scoreBankBeatInDuration / (scoreBankBeatInDuration + scoreBankBeatOutDuration)
```

so the score reaches peak scale at the same moment it reaches maximum brightness and maximum forward depth.

## 6. No recoil-memory stacking in this implementation
The future "score recoil memory" idea is documentation only for now.

Therefore, if another aim line completion occurs before the current beat fully returns:

- preserve the existing reset/restart behavior;
- do not accumulate depth;
- do not accumulate scale;
- do not add a max-stack implementation yet.

Future stacked depth/scale behavior will be handled separately if requested.

## 7. Scale reset safety
Extend the current score-beat cleanup so it also:

- cancels the inner scale animation;
- returns the inner value to scale 1;
- cannot allow stale animation finish callbacks to modify a newer beat.

Use the existing score beat generation mechanism or an equivalent single generation guard.

## 8. Zero-duration / unsupported-animation behavior
Preserve current fallback behavior.

If total beat duration is zero or Web Animations are unavailable:

- score remains in its resting state;
- no stale inline scale remains;
- score counting and banking still work normally.

## 9. CSS
Keep `.score` bold and responsible for its normal world transform/filter.

Add a plain inner class such as:

```css
.score-value {
  display: inline-block;
  transform: scale(1);
  transform-origin: 50% 50%;
  will-change: transform;
}
```

Do not add shadows, glow, borders, or other styling.

## 10. Ideas file formatting
Create/update:

```text
docs/ideas.txt
```

Use this header text, preserving the user's meaning but cleaning the presentation:

```text
Ideas
=====

This is where I'll write any and all ideas down, but there's no guarantee that they'll all be fulfilled. Some might not be good after a second look.
```

Then use numbered entries with a bold-style title convention expressed in plain text Markdown-compatible syntax:

```text
1. **Idea name** — Description.
```

## 11. Ideas to record
Record exactly these current ideas:

1. **Hit / miss graph** — Keep track of all hits and misses and display them as a graph. Seeing the graph's shape change as accuracy improves could look really cool. Do not punish or judge the player; only record and visualize the data.

2. **Hover tension** — While the crosshair is on the correct target but before clicking, the key could subtly hold farther outward.

3. **Consumption head** — Give the disappearing edge of a consuming aim line a slightly brighter leading point as it travels from the movement start toward the landed endpoint. If this is implemented, the normal aim lines should sit around 75% opacity so the brighter consumption head can visibly stand out.

4. **Score recoil memory** — If several aim lines finish in quick succession, let the score's beat accumulate instead of fully resetting between completions. Apply the stacking to both depth and scale, with a maximum scale/pop limit so repeated completions cannot make the score grow excessively large.

Do not implement any of these four ideas in this task except the separate current request to add one ordinary non-stacking scale pulse to the existing score beat.

## 12. Project rules update
Update the score bank completion beat section to state:

- each aim-line completion still triggers one beat;
- brightness and depth behavior are unchanged;
- score also scales to `scoreBankBeatScale`;
- scale-up uses ease-out;
- scale return uses standard `ease`;
- scale uses the same in/out durations and peak timing as the depth/brightness beat;
- current beats still reset/restart rather than stack;
- recoil-memory stacking remains only an idea until explicitly requested.

Remove the old rule that explicitly forbids scale pulses.

## 13. Regression tests
Verify:

1. Score remains bold at rest.
2. Resting brightness remains 75%.
3. One consumed aim line completion triggers exactly one flash/depth/scale beat.
4. Scale reaches its peak at the same moment as brightness/depth peak.
5. Scale-up uses `ease-out`.
6. Scale-down uses `ease`.
7. Depth still uses ease-in in both directions.
8. Continuous score count-up is unaffected.
9. Sequential aim-line consumption is unaffected.
10. Repeated fast completions restart rather than stack.
11. Zero-duration beat leaves score at rest.
12. `scoreEnabled: false` leaves no stale transform/filter/scale.
13. Score text updates correctly through the inner value span.
14. Existing score offsets still position the outer score correctly.
15. `docs/ideas.txt` contains all four requested ideas and no claim that the future ideas were implemented.
16. JavaScript syntax validation passes.

## 14. Acceptance criteria
Implementation is complete only when:

- `scoreBankBeatScale` exists and is adjustable;
- default scale is a subtle value above 1;
- each aim-line completion still triggers exactly once;
- brightness flash behavior is unchanged;
- depth beat behavior is unchanged;
- score scales up at the same beat;
- scale-up uses ease-out;
- scale-down uses standard ease;
- score returns exactly to scale 1 after the beat;
- no scale/depth stacking is implemented yet;
- no banking/scoring timing changes occur;
- `docs/ideas.txt` contains the requested graph, hover tension, consumption head, and score recoil memory ideas;
- normal aim-line opacity is not changed in the current build solely because the consumption-head idea was recorded;
- version remains 0.0.2.
