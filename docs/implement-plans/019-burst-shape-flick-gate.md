# 019 — Burst-shape flick gate in view degrees

**Status:** implemented for aim_typer `0.4.0`. A later `0.4.1` corrective patch removed an unrequested input addition (see plan 020); the shape gate remains. Its view-degree speed floor is superseded by plan 021; the burst ratio/window and all other behavior remain. This document is the shape-gate implementation record.
**Current project version:** `0.4.1`.
**Implementation version:** the shape behavior moved the project from `0.3.0` to `0.4.0` under the versioning rule in `AGENTS.md`.
**Builds on:** the `0.3.0` working tree, where plan 018's raw physical gate, line visibility, target-entry final, landing guard, and same-key work were implemented.
**Supersedes:** plan 018's raw-average speed metric (`straightLineFlickRawSpeed` and `rawFlickSpeed()`-style whole-window average). Plan 018's raw event window, hidden-candidate visibility, target-entry final, landing guard, and same-key exemption remain.

---

## 1. Goal

Make the anti-drag gate work the same for short hops and long flicks, without depending on raw mouse units per second.

The new gate must answer two questions:

1. **Was the movement a burst?** A flick puts most of its distance into a short window. A slow drag spreads the same distance across a long time.
2. **Did the burst move enough view-space distance per second?** Convert raw mouse movement to view degrees with `mouseSensitivity`, so the minimum speed is expressed in the game's aim units rather than raw device counts.

The gate should:

- allow a genuine short flick between adjacent keys,
- allow a genuine long flick,
- reject a slow drag at any key distance,
- not punish a pause before the flick,
- remain usable with aim lerp on or off,
- keep line geometry, direction, scoring, settle, and landing rendered as they are.

The shape ratio is unitless, so DPI cancels out. The view-degree speed uses the same conversion the game already uses for aiming. No browser API can expose physical DPI or physical distance, so "completely universal" means universal in the game's own units, not physically universal across every mouse.

---

## 2. Why this replaces the whole-window raw average

The current `0.3.0` gate measures **average raw speed over the entire stroke** from fresh input to target entry.

That has two problems:

- A pause before the real flick lowers the average, even though the flick itself was fast.
- The result is in raw mouse units, so it depends on DPI and on how much movement the player's device reports for the same physical motion.

The burst-shape rule is different:

- It finds the **fastest 150 ms window** in the stroke.
- It requires that window to contain at least **75%** of the total raw movement.
- It converts the burst distance into view degrees and requires a minimum view-space burst speed.

A slow drag spread over more than the window cannot put most of its distance into one short window. A flick can. A pause adds no distance, so it does not dilute the shape. A twitch before the flick only counts if it is large relative to the flick.

---

## 3. Direct answers on DPI

### Does the degree conversion fix DPI?

It fixes the **game-space speed scale**, not DPI itself.

- Raw mouse counts are not physical distance. The browser never exposes DPI.
- `mouseSensitivity` converts raw movement into view degrees. A player with a high-DPI mouse normally uses a lower sensitivity, so the same physical movement produces roughly the same view rotation.
- The **shape ratio** (in-window distance / total distance) is genuinely unitless. It cancels DPI even if sensitivity is not perfectly tuned.
- The **view-degree burst speed** is game-space and still depends on the player's chosen sensitivity. It is the best normalized speed number available, but it is not a physical cm/s measurement.

So: shape ratio is the universal invariant; view-degree speed is the normalized secondary check. There is no browser API that gives a truly universal physical speed.

### Why not learn the player's speed?

Rejected by the user: it needs warm-up and can set a slow standard. Do not implement it.

---

## 4. Gate definition

### 4.1 Raw samples

Record every `mousemove` event in the attempt from `WAITING -> ARMED` until target entry:

```js
{
  time: rawEventTime(event),          // ms
  distance: hypot(movementX, movementY) // raw mouse units
}
```

Also maintain:

- `lineRawTotalDistance`: sum of all sample distances.
- `lineRawWindowDistance`: distance currently inside the trailing burst window.
- `lineRawMaxWindowDistance`: largest trailing-window distance seen so far.
- `lineRawBurstRatio`: `lineRawMaxWindowDistance / lineRawTotalDistance`.
- `lineRawBurstViewSpeed`: view-degree speed of the max window.

Use a small deque or an array with a head index. Do not `shift()` the whole array on every event. Clear it at reset/new attempt/final. No DOM nodes are involved.

### 4.2 Fastest window

Config:

```js
straightLineFlickBurstWindowMs: 150, // ms
```

For each new sample:

1. Append it to the deque.
2. Add its distance to total and current window.
3. While the oldest sample is older than the window, remove it from the current-window distance.
4. Update `lineRawMaxWindowDistance = max(max, currentWindowDistance)`.
5. Recompute ratio and burst view speed.

This finds the maximum movement in any trailing window ending at a sample. A window that ends between samples cannot contain more than the samples in it; the sample-ended windows are sufficient.

A pause between samples adds no distance. The maximum window remains available, so the pause does not dilute the shape. A pause before the flick is therefore harmless; a slow drag still cannot concentrate its distance.

### 4.3 Burst shape ratio

Config:

```js
straightLineFlickBurstRatio: 0.75, // 75% of total raw distance in the fastest window
```

Eligibility condition:

```text
lineRawTotalDistance > 0
lineRawMaxWindowDistance / lineRawTotalDistance >= straightLineFlickBurstRatio
```

This is the primary flick/drag discriminator and is DPI-independent.

### 4.4 View-degree burst speed

Convert the burst distance to view degrees using the existing mouse sensitivity:

```js
burstViewDegrees = lineRawMaxWindowDistance * CONFIG.mouseSensitivity;
burstViewSpeed = burstViewDegrees / (straightLineFlickBurstWindowMs / 1000);
```

Config:

```js
straightLineFlickBurstSpeed: 30, // view degrees/second, starting point
```

Eligibility condition:

```text
burstViewSpeed >= straightLineFlickBurstSpeed
```

The fixed window duration is used for the speed calculation, even if the actual burst is shorter. That keeps the number stable for very short hops and avoids dividing by a near-zero span from a single event.

`straightLineFlickRequired` remains the global toggle. When false, none of this gate runs and the line behaves as an ungated rendered line.

The old `straightLineFlickRawSpeed` is removed.

### 4.5 Why both conditions

- A slow drag has a low burst ratio even if its view-space speed in one short segment is not tiny.
- A very short slow move can fit entirely inside 150 ms and have a high ratio, but its view-degree burst speed is low; the speed condition rejects it.
- A fast burst then a long slow continuation gains total distance and loses ratio, so it stops qualifying.
- A real flick passes both.
- A pause before or after the flick does not change the distance ratio.

The ratio and window are the universal base numbers. The view-degree speed is the game-space floor and should be tuned by play.

---

## 5. Raw gate state and lifecycle

### 5.1 State

Replace the average-speed fields with shape fields:

```js
let lineRawGateActive = false;
let lineRawSamples = [];          // or a deque; time + distance
let lineRawWindowStartIndex = 0;
let lineRawSampleCount = 0;
let lineRawTotalDistance = 0;
let lineRawWindowDistance = 0;
let lineRawMaxWindowDistance = 0;
let lineRawBurstRatio = 0;
let lineRawBurstViewSpeed = 0;
let lineRawQualified = false;
let lineRawFinalEvaluated = false;
let lineRawFinalPassed = false;
let lineRawWasVisible = false;
```

Remove:

- `lineRawDistance`
- `lineRawStartTime`
- `lineRawLastTime`
- `lineRawAverageSpeed`
- `rawFlickSpeed()`
- `rawFlickThreshold()`

Keep `lineRawGateActive`, `lineRawQualified`, `lineRawFinalEvaluated`, `lineRawFinalPassed`, and `lineRawWasVisible` as visibility/landing qualifiers. `lineState` remains the one authoritative lifecycle.

### 5.2 Arm and reset

In `armStraightLineFromFreshInput()`, on `WAITING -> ARMED`:

- reset all raw shape fields,
- set `lineRawGateActive = Boolean(CONFIG.straightLineFlickRequired)`,
- do not start a wall-clock average; the shape is based on sample distances and sample times.

`resetStraightLineData()` resets the shape fields through `resetRawFlickGate()`.

`beginStraightLineOpportunity()`, `resetArmedAttemptToWaiting()`, `breakStraightLine()`, `landStraightLine()`, `consumeStraightLineForCorrectClick()`, and `setAimTyperStraightLine()` keep their current reset/deactivation behavior with the new fields.

### 5.3 Record

`recordRawFlickMovement(event)` remains called after `armStraightLineFromFreshInput(event)`:

- ignore when the gate is inactive, finalized, or disabled,
- include the arming event itself, so the first physical movement is part of the shape,
- add a raw sample,
- use a sample time that is monotonic: never let a later sample carry an earlier timestamp, because that would shrink or invert the burst window,
- update total, window, max window, ratio, and view speed,
- update the running qualification.

Do not use rendered orientation or aim-lerp state for the raw shape. The rendered pipeline still handles line geometry and scoring.

Implementation sketch:

```js
function recordRawFlickMovement(event) {
  if (!lineRawGateActive || lineRawFinalEvaluated) return;
  if (!rawFlickGateRequired()) return;

  const distance = Math.hypot(event?.movementX || 0, event?.movementY || 0);
  if (!(distance > 0)) return;

  const prior = lineRawSamples[lineRawSamples.length - 1];
  const time = Math.max(prior?.time || 0, rawEventTime(event));

  lineRawSamples.push({ time, distance });
  lineRawSampleCount += 1;
  lineRawTotalDistance += distance;
  lineRawWindowDistance += distance;

  while (
    lineRawWindowStartIndex < lineRawSamples.length &&
    time - lineRawSamples[lineRawWindowStartIndex].time > burstWindowMs()
  ) {
    lineRawWindowDistance -= lineRawSamples[lineRawWindowStartIndex].distance;
    lineRawWindowStartIndex += 1;
  }

  lineRawMaxWindowDistance = Math.max(lineRawMaxWindowDistance, lineRawWindowDistance);
  lineRawBurstRatio = lineRawTotalDistance > 0
    ? lineRawMaxWindowDistance / lineRawTotalDistance
    : 0;
  lineRawBurstViewSpeed = lineRawMaxWindowDistance
    * sensitivity()
    / (burstWindowMs() / 1000);

  if (lineRawSampleCount >= 2 && rawFlickEligible()) {
    lineRawQualified = true;
  }
}
```

`burstWindowMs()`, `sensitivity()`, `burstRatio()`, `burstSpeed()`, and `rawFlickGateRequired()` read the validated config values.

The sample array may be compacted when the head index grows; do not `shift()` on every event. Clear it on reset/final.

Eligibility is computed from the fields:

```js
const eligible =
  lineRawTotalDistance > 0 &&
  lineRawBurstRatio >= burstRatio() &&
  lineRawBurstViewSpeed >= burstSpeed();
```

`lineRawQualified` becomes true when eligible. If it was already true and eligibility becomes false, the raw gate breaks the line as described in section 5.4.

### 5.4 Running qualification and visibility

This keeps plan 018's candidate model:

- `lineRawQualified` becomes true when both the burst shape ratio and view-degree burst speed thresholds pass **and at least two raw samples exist**. A single early sample must not paint a line: a slow drag's first sample can look like a perfect burst, and the second sample is what reveals the spread.
- The line is visible only when the gate is disabled, `lineRawQualified` is true, or the final target-entry check has passed.
- If a qualified line's current shape/speed drops below the thresholds before target entry, it breaks. A visible line uses the grey fade; a never-visible line fails silently.
- If a never-qualified line reaches target entry, the final check fails silently.
- If a line qualifies late, it draws the full accumulated geometry from the departure edge to the current point when it becomes visible.
- A genuine one-event jump may still pass at target entry: the final check uses the shape fields even when `lineRawSampleCount` is one. The line appears at target entry rather than early.

The final target-entry check remains authoritative for landing. A line may be visible, but it cannot land unless the final shape/speed pass.

### 5.5 Target-entry final

At target entry (`isAimedAtRequiredTarget()`):

- stop raw accumulation,
- compute the final `lineRawBurstRatio` and `lineRawBurstViewSpeed` from the max window,
- both must pass,
- on pass, set `lineRawQualified` and render the line if it was hidden,
- on fail, break with the existing visible/hidden rules.

Keep the existing target-entry call sites:

- at tracking start if already aimed,
- before the `straightLineMinStep` early return in the tracking branch,
- after geometry updates for meaningful tracking samples,
- as a safety check in settle/landing resolution.

---

## 6. Config

Remove:

```js
straightLineFlickRawSpeed: 250,
```

Add:

```js
straightLineFlickRequired: true,
straightLineFlickBurstWindowMs: 150, // ms
straightLineFlickBurstRatio: 0.75,   // 0-1, fraction of total raw distance in the fastest window
straightLineFlickBurstSpeed: 30,     // view degrees/second, using mouseSensitivity
```

No CSS, HTML, font, asset, DOM, or dependency changes.

Read the values defensively, consistent with the project's `positiveNumber()` / `clamp()` helpers:

```js
const burstWindowMs = positiveNumber(CONFIG.straightLineFlickBurstWindowMs, 150, 1);
const rawRatio = Number(CONFIG.straightLineFlickBurstRatio);
const burstRatio = Number.isFinite(rawRatio) ? clamp(rawRatio, 0, 1) : 0.75;
const burstSpeed = positiveNumber(CONFIG.straightLineFlickBurstSpeed, 30, 1);
const sensitivity = Math.max(0, Number(CONFIG.mouseSensitivity) || 0);
```

A malformed ratio/window/speed must fall back to the defaults, not disable or invert the gate. If `mouseSensitivity` is zero, the view-speed gate cannot qualify anything; that is acceptable because aim itself is frozen at zero sensitivity.

The config values are starting points. Tune by play, especially `straightLineFlickBurstSpeed`; the ratio/window are intended to be the stable base numbers.

---

## 7. Implementation steps

### Step 1 — Config and state

- Remove `straightLineFlickRawSpeed`.
- Add the three burst config values.
- Use the validated `positiveNumber()` / `clamp()` readings from section 6; a malformed value falls back to the default.
- Replace the raw average fields with the shape fields in section 5.1.
- Update `resetRawFlickGate()`.

### Step 2 — Raw sample collection and shape

- Rewrite `recordRawFlickMovement()` to append a sample and update total, window, max, ratio, and view speed.
- Remove `rawFlickSpeed()` and `rawFlickThreshold()`.
- Use `rawEventTime(event)` for sample timestamps.
- Keep the fallback for invalid timestamps.
- Clamp sample times monotonically so a stale/non-monotonic timestamp cannot invert the window.
- Keep the sample container bounded or head-indexed; no per-frame DOM and no array-wide shifts per event.

### Step 3 — Gate eligibility

- Add a helper that returns `lineRawTotalDistance > 0 && burstRatio >= threshold && burstViewSpeed >= threshold`.
- `updateRawFlickGateForTracking()` uses that helper, sets `lineRawQualified`, and breaks a previously visible line if eligibility is lost.
- `evaluateRawFlickGateAtTargetEntry()` uses the final fields and keeps plan 018's hidden/visible failure behavior.

### Step 4 — Visibility and landing

- Keep plan 018's `rawFlickGateVisible()`, `rawFlickGateAllowsLanding()`, `renderActiveLineIfAllowed()`, gate-aware `breakStraightLine()`, target-entry final, and landing guard.
- Only the speed metric changes; do not regress the hidden-candidate and grey-fade behavior.

### Step 5 — Documentation and version

- Update `docs/project_rules.txt`:
  - replace the raw-average gate description with burst shape + view-degree speed,
  - remove `straightLineFlickRawSpeed`,
  - add the three new CONFIG values,
  - explain that raw movement feeds the shape/speed gate only, while rendered data still defines geometry/score/settle/landing,
  - keep the same-key exemption.
- Update plan 018's status/revision notes to say its average-speed metric is superseded by plan 019, while its raw event window, visibility, landing guard, and same-key work remain.
- Update plans 017/018 version notes to show they were implemented under `0.2.0`, included in `0.3.0`, and later carried into `0.4.0`, fixing the earlier `0.2.0` status mismatch.
- Bump `info.txt` to `0.4.0` as part of implementation, per `AGENTS.md`.
- Mark plan 019 implemented when complete; do not bump version for the plan file alone.

Do not change `docs/ideas.txt` unless the user asks to record the learning-speed idea; it was explicitly rejected.

### Step 6 — Verification

Run the tests in section 9 and real browser play.

---

## 8. Behavior matrix

| Scenario | Shape | Speed | Result |
| --- | --- | --- | --- |
| Fast short flick, adjacent keys | Most movement in a 150 ms window | View speed clears threshold | Qualifies; bridge can land |
| Slow short drag | Distance spread across >150 ms | Low | No line; silent failure |
| Fast long flick | Burst window holds enough distance | High | Qualifies; normal line |
| Slow long drag | Low ratio | Low | No line |
| Twitch, pause, then real flick | Flick dominates the fastest window | Flick clears speed | Qualifies; pause is ignored |
| Twitch large enough to dominate | Twitch ratio/speed may qualify early | — | If later slow drag lowers ratio, the line breaks; otherwise the direction/line rules decide |
| Fast flick then slow drag | Ratio drops as slow distance is added | May drop | Visible line breaks grey before target |
| Short movement entirely inside 150 ms but slow | Ratio can be 1.0 | Low view speed | Fails speed; no line |
| Long uniform fast movement over >150 ms | Ratio may be below 75% | High | Fails shape; this is the main tuning risk |
| Same-key double letter | Exempt | Exempt | Connected stay, no line |
| Gate disabled | Off | Off | Existing ungated behavior |

---

## 9. Test plan

### 9.1 Static

- `node --check script.js` passes.
- No references to `straightLineFlickRawSpeed`, `rawFlickSpeed()`, `rawFlickThreshold()`, `lineRawStartTime`, `lineRawLastTime`, or `lineRawAverageSpeed` remain.
- No new dependencies or project files.

### 9.2 Headless page checks

- Page loads with no runtime or console errors.
- New CONFIG values exist; old raw-speed config is gone.
- 26 keys in each keyboard layer.
- Raw sample shape helpers behave on synthetic events.

### 9.3 Deterministic gate tests

Use synthetic raw samples with explicit timestamps:

1. **Fast short burst:** all movement within 150 ms, view speed above threshold. Expect ratio 1, enabled, qualifies.
2. **Slow short drag:** same total distance spread over 300 ms. Expect ratio below 0.75, no line.
3. **Single early sample:** one fast-looking sample must not qualify the running line; a second slow sample must expose the spread and keep it hidden.
4. **One-event target jump:** a genuine one-event jump may pass at target entry and render at the target, without painting early.
5. **Twitch + one-second pause + 150-unit flick:** expect the flick's window to dominate and the line to qualify; the pause must not lower the shape ratio.
6. **Fast flick + slow drag:** expect early qualification and then a ratio drop/break.
7. **Long uniform flick:** test ratio around the 75% boundary; tune window/ratio if it feels unfair.
8. **View-degree DPI simulation:** multiply raw distances by 2 and divide `mouseSensitivity` by 2. Expect the same shape and the same view-degree speed/pass/fail.
9. **Speed floor:** a short movement entirely inside 150 ms but below view-speed threshold fails.
10. **Same-key stay:** unaffected and connected.
11. **Gate disabled:** slow drag passes under existing rules.
12. **Empty/zero-distance window:** no samples or zero total distance fails without division by zero.
13. **Config fallback:** malformed window/ratio/speed values use `150 / 0.75 / 30` and do not disable or invert the gate.
14. **Interruptions:** pointer lock loss, blur, lerp toggle, tab hide; raw shape resets and no stale line appears.
15. **Target entry before min-step:** a small movement that enters the target still finalizes the gate.
16. **Hidden direction/off-target breaks:** no white or grey line for a never-visible candidate.

### 9.4 Manual play

- Tune `straightLineFlickBurstSpeed` first; then `straightLineFlickBurstRatio` / window if long flicks feel unfair.
- Test adjacent short hops and long flicks.
- Test a pause before a flick; it should no longer hurt the shape.
- Test a twitch before a flick.
- Test slow drags at short and long distances.
- Test with aim lerp on and off.
- Test in a real browser.
- Confirm line geometry, outlines, score, settle, and perfect stacking otherwise match `0.3.0`.
- Confirm the version shows `0.4.0` after implementation.

---

## 10. Risks and open decisions

1. **The 75% / 150 ms shape can reject legitimate long, spread-out flicks.** A uniform fast movement lasting much longer than 150 ms cannot keep 75% in one window. If this happens in play, raise the window or lower the ratio. This plan starts with the user's proposed values.
2. **A very short slow drag can fit entirely inside 150 ms, and a drag finishing just beyond the window can sit at the 75% ratio boundary.** The view-degree speed floor is the guard; if either case still passes, raise `straightLineFlickBurstSpeed`, raise the ratio, or reduce the window slightly.
3. **A large fast twitch can dominate the shape before the real flick.** Direction/line rules may catch it; if it becomes a practical exploit, the window/ratio or a minimum burst-distance rule can be revisited.
4. **View-degree speed still depends on the player's sensitivity.** There is no DPI/physical-distance API. The shape ratio is the only fully DPI-independent part; the user should understand that "universal" means game-space universal, not physical.
5. **Burst shape uses discrete mouse samples.** A window that would be faster between samples is approximated by the samples; at normal polling rates this is fine.
6. **Long pauses do not lower the shape ratio.** That is intentional. If a pause before a flick should be punished, that is a different rule; this plan intentionally tolerates it.
7. **The rendered settle rule is unchanged.** A raw-fast burst that never exceeds rendered settle speed may still fail to land. This remains a separate concern.
8. **A failed line still advances the word and pays its outline point.** The gate only blocks line points and the perfect-stack connection.
9. **Version bump is required.** Implementation is a behavior change and must move `info.txt` from `0.3.0` to `0.4.0`.

---

## 11. Out of scope

- Learning the player's own speed standard.
- Reading physical DPI or physical distance; not available.
- Changing line geometry, scoring, settle, landing, outlines, word banking, or same-key stays, except the existing raw-gate qualifier.
- Adding UI, timers, accuracy labels, ranks, or judgement.
- Changing aim lerp.
- New files, assets, fonts, libraries, build tools, or dependencies.
- Bumping the major version.

---

## 12. Approval checklist

- [x] The gate uses the **fastest 150 ms window** and requires at least **75%** of total raw distance in that window.
- [x] The secondary speed is computed in **view degrees/second** using `mouseSensitivity`, with start threshold `30`.
- [x] `straightLineFlickRawSpeed` is removed; the three burst config values are added.
- [x] The raw shape tolerates a pause before the flick and rejects slow drags.
- [x] Plan 018's visibility, target-entry final, landing guard, hidden/visible failure behavior, and same-key exemption stay intact.
- [x] Implementation bumps `info.txt` to `0.4.0`.
- [x] Plans 017/018 version notes are cleaned up to reflect `0.3.0` and `0.4.0`, and plan 018's speed metric is marked superseded by 019.
- [x] No code was written until this plan was approved.

---

## 13. Second-pass review notes

This plan was rechecked against the committed `0.3.0` code and plans. The important corrections and confirmations:

- At second-pass time the workspace was `0.3.0`, while plans 017/018 still said implemented under `0.2.0`. Step 5 cleaned that mismatch; implementation of this plan followed as the `0.4.0` behavior change.
- The shape uses the **fastest trailing 150 ms window ending at a sample**. That is sufficient: any window's samples are a subset of the window ending at the last sample it contains.
- A single early sample can look like a perfect burst. Running qualification therefore requires **at least two raw samples**; the final target-entry check may still accept a genuine one-event jump. This prevents a slow drag's first sample from painting a line.
- The arming event is part of the raw shape, and sample timestamps must be monotonic. Otherwise a stale timestamp could invert/shrink the burst window.
- The plan now explicitly removes `lineRawDistance` as well as `lineRawStartTime`, `lineRawLastTime`, and `lineRawAverageSpeed`.
- Config values are validated: window/speed fall back to 150/30, ratio falls back to 0.75 and is clamped to 0-1. A malformed config cannot disable or invert the gate.
- The main tuning risk remains the 75%/150 ms shape rejecting long uniform flicks; the second risk is a short slow drag that fits inside 150 ms, which the view-degree speed floor must catch.
- A pause adds no distance, so it does not hurt the shape. A twitch before the flick only hurts if it is large relative to the flick. A fast burst followed by slow distance loses ratio and breaks.
- Plan 018's visibility, target-entry final, landing guard, hidden/grey failure split, and same-key exemption are preserved; only the speed metric is superseded.
- No project code was changed during the second pass; implementation followed afterward in `script.js` and `docs/project_rules.txt`, with the project moved to `0.4.0`.
