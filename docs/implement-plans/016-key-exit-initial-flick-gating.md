# aim_typer — Key-Exit Initial Flick Gating Plan

## Status

Second-pass reviewed and implemented for aim_typer 0.2.0.

## Second-pass review corrections

The first-pass plan was checked against the actual 0.1.0 code path before implementation, especially `beginStraightLineOpportunity()`, `armStraightLineFromFreshInput()`, `sampleRenderedAim()`, `breakStraightLine()`, the full-stop settle logic, cross-word opportunity creation, and the reusable multi-aim-line pool.

The following details are authoritative if they differ from an earlier wording later in this document:

- Add `DEPARTURE` as a real lifecycle state between trusted ARMED intent and TRACKING. It is not a parallel boolean.
- The departure key identity is passed explicitly from the accepted click. Never infer it from the next target.
- A new opportunity is valid only if the centered crosshair still occupies that departure key when the opportunity is created. This matters especially after `nextWordDelayMs`; an already-missed departure cannot be reconstructed from open space.
- Fresh raw input and the existing rendered/raw agreement protection still happen before departure qualification. If the crosshair crosses the departure boundary while rendered motion still disagrees with the fresh raw-input direction, that exit is treated as stale/residual and the attempt silently dies; the already-missed boundary is not reconstructed later.
- The configured arm-skip still filters meaningful rendered motion while the crosshair remains inside the departure key. It must not hide an actual boundary exit: once the crosshair is outside, the first outside sample is resolved immediately rather than skipped and revived later.
- Once trusted rendered intent exists, all movement while still inside the departure key is ignored. It does not move a hidden start point forward and does not accumulate distance, score, direction, or settle state.
- The first trusted rendered sample outside the departure key is the one and only start-speed decision. This check must happen before the ordinary `straightLineMinStep` early return; otherwise a tiny slow exit could be ignored and later acceleration could incorrectly earn a second chance.
- `straightLineStartSpeed` uses the already-computed rendered angular speed in degrees/second. Raw mouse event magnitude is not a flick-speed metric.
- A failed initial exit is terminal and silent for that target: state becomes BROKEN, no grey aim-line fade is created, and later acceleration cannot revive the attempt.
- A successful exit sample establishes the initial direction and captures the first outside orientation as both start and end. Its scored distance is zero. The following valid rendered sample is the first one that extends visible geometry and earns distance. This deliberately guarantees that no line is drawn through the departure key; exact sub-frame boundary interpolation is not introduced.
- Because valid start speed is above the current settle speed under normal defaults, the qualifying exit may mark that a real moving phase occurred, but minimum settle distance is still required before landing can resolve.
- ARMED or DEPARTURE interruptions may reset to WAITING only while the crosshair still occupies the same departure key. If not, the opportunity becomes silently BROKEN rather than granting a new departure.
- Repeated-letter transitions use the same rule with no special fake geometry: leave the key with a qualifying exit, return, settle, and click if a scored line is desired.
- The user's authoritative defaults at implementation time include `straightLineSettleSpeed: 6` and `scoreBankBeatOriginVisualizerEnabled: false`; the build must carry those values even though the 0.1.0 source snapshot still contained older defaults.
- The current reusable geometry architecture remains intact. No new world, camera, historical path recorder, or per-frame DOM allocation is introduced.

## Target version

Current version:

```text
0.1.0
```

Target version when this plan is implemented:

```text
0.2.0
```

Reason for the minor-version bump: this changes the core definition of when an aim line is allowed to exist. It is a gameplay-semantic change rather than a small visual/bug-fix patch.

When implementation happens:

- update `info.txt` to `0.2.0`
- do not add a current-version entry back into `docs/project_rules.txt`
- historical implementation plans keep their historical version references unchanged

---

# 1. Goal

Change aim-line creation so that an aim line represents the player's initial outgoing flick from the key they just clicked.

The new behavior is:

```text
correct click on previous key
→ wait for fresh physical mouse input
→ ignore movement while crosshair remains on that clicked key
→ crosshair exits that key
→ evaluate the speed of that initial outgoing movement exactly once

fast enough
→ valid aim-line attempt begins
→ visible aim line starts outside the key

too slow
→ no aim line for this target
→ later acceleration cannot create one
→ correct target may still be clicked normally for 0 line points
```

The previous key boundary becomes the semantic start of an aim line.

---

# 2. Preserve the user's current CONFIG

Preserve all latest user-provided defaults exactly, including:

```js
perspective: 600,
mouseSensitivity: 0.10,
maxYaw: 64,
maxPitch: 32,
aimLerpEnabled: true,
aimLerpStrength: 0.075,

straightLineEnabled: true,
wordBankingEnabled: true,
wordBankConsumeRate: 30,

straightLineBreakAngle: 15,
straightLineMinStep: 0.01,
straightLineSettleSpeed: 6,
straightLineSettleConfirmMs: 35,
straightLineResumeBreakSpeed: 8,
straightLineMinSettleDistance: 0.25,
straightLineArmSkipSamples: 1,
straightLinePointsPerDegree: 1,
straightLineFadeDuration: 0.15,
straightLineWorldDistance: 500,
straightLineArcMaxSegments: 32,
straightLineArcDegreesPerSegment: 3,
straightLineArcSegmentOverlap: 0.75,
straightLineLandedExitGraceMs: 35,

scoreOffsetY: 50,
scoreBrightness: 0.75,
scoreBankFlashBrightness: 1,
scoreBankBeatDepth: 10,
scoreBankBeatScale: 1.2,
scoreBankBeatOriginX: 0,
scoreBankBeatOriginY: 0,
scoreBankBeatOriginVisualizerEnabled: false,
scoreBankBeatInDuration: 0.05,
scoreBankBeatOutDuration: 0.05
```

Add one new tuning parameter:

```js
straightLineStartSpeed: 40, // deg/s. Minimum rendered outgoing speed when first leaving the previously clicked key.
```

The exact default remains easy to tune later.

Do not change any unrelated CONFIG value.

---

# 3. Terminology

Use:

```text
aim line
```

throughout new code comments, documentation, and plan updates.

Do not call the gameplay line an "arc" in user-facing/project-rule prose.

Existing legacy variable names such as:

```js
straightLineArcMaxSegments
straightLineArcDegreesPerSegment
straightLineArcSegmentOverlap
```

should remain unchanged in this implementation to avoid unrelated compatibility churn.

---

# 4. Core semantic rule

An aim line is no longer:

```text
any sufficiently straight movement after a correct click
```

It becomes:

```text
the qualifying outgoing movement that begins when the crosshair leaves the key that was just clicked
```

This gives the mechanic a concrete spatial beginning.

---

# 5. Previous clicked key becomes departure key

After every accepted correct click, capture the key that was clicked.

Suggested runtime state:

```js
lineDepartureKeyLetter
```

or, if safer:

```js
lineDepartureKeyElement
```

Prefer letter identity plus lookup because key DOM/proxy structure may rebuild during keyboard warp/config updates.

Example:

```text
clicked key = "A"
next target = "M"

departure key = A
```

The aim-line opportunity is therefore:

```text
leave A
→ flick toward M
```

---

# 6. Do not start while still hovering the departure key

After the correct click:

```text
crosshair still over departure key
→ no aim line
→ no line geometry
→ no line points
→ no direction reference
→ no start-speed decision
```

Mouse movement inside the departure key is preparation only.

It must not count toward:

- aim-line distance
- aim-line score
- initial direction
- direction-break angle
- visible line geometry
- settle distance
- start-speed qualification

---

# 7. Inside-key motion is intentionally irrelevant

The player may:

- make tiny corrections
- move around within the key
- hesitate
- reverse direction
- reposition toward an edge

while still inside the key.

None of those movements should affect the eventual aim line.

The first meaningful gameplay event is leaving the key.

---

# 8. Fresh-input protection remains mandatory

Preserve the existing rule:

```text
correct click
→ old rendered lerp tail is ignored
→ a new aim-line opportunity requires fresh physical mouse input
```

The new departure-key logic does not replace residual-tail protection.

Both rules apply.

---

# 9. Recommended state-machine change

Add one explicit state:

```js
DEPARTURE
```

Updated state enum:

```js
const LINE_STATE = {
  IDLE: "idle",
  WAITING: "waiting",
  ARMED: "armed",
  DEPARTURE: "departure",
  TRACKING: "tracking",
  LANDED: "landed",
  BROKEN: "broken"
};
```

Meaning:

```text
IDLE
no active scoring opportunity

WAITING
target has an opportunity; waiting for fresh raw mouse input

ARMED
fresh input exists; residual rendered-motion protection is being resolved

DEPARTURE
new rendered intent is trusted, but crosshair is still on the previously clicked key

TRACKING
the crosshair has exited the previous key fast enough; aim line is active

LANDED
valid line has settled on required key

BROKEN
attempt is dead for this target
```

---

# 10. New state graph

Primary path:

```text
correct click
→ WAITING

fresh raw mouse input
→ ARMED

trusted post-lerp rendered movement established
→ if still on departure key: DEPARTURE
→ if first trusted sample is already outside departure key: evaluate exit immediately

DEPARTURE
→ while still on departure key: remain DEPARTURE
→ first outside sample:
    speed >= straightLineStartSpeed → TRACKING
    speed < straightLineStartSpeed  → BROKEN (no broken-line visual)

TRACKING
→ current direction / settle / landing rules unchanged

LANDED
→ current rules unchanged

BROKEN
→ no retry until correct click advances target
```

---

# 11. Start-speed parameter

Add:

```js
straightLineStartSpeed: 40
```

Unit:

```text
rendered angular degrees per second
```

This should use the existing:

```js
renderedAimSpeed
```

rather than raw mouse pixels.

Reason:

- the crosshair movement is what the player actually sees
- current scoring is based on rendered post-lerp angular movement
- it remains independent of physical mouse DPI
- it remains consistent with `mouseSensitivity`
- it avoids creating two competing motion coordinate systems

---

# 12. Start-speed check happens exactly once

The start-speed test occurs only on the first trusted rendered sample where:

```text
crosshair is no longer over the departure key
```

Pseudo-logic:

```js
if (justExitedDepartureKey) {
  if (renderedAimSpeed >= CONFIG.straightLineStartSpeed) {
    beginTracking();
  } else {
    failInitialFlick();
  }
}
```

Do not repeatedly check until the speed becomes high enough.

---

# 13. Slow exit permanently spends the attempt

If the first outgoing movement is too slow:

```text
exit departure key slowly
→ attempt becomes BROKEN
→ no aim line appears
→ player speeds up later
→ still no aim line
```

This is essential.

Otherwise the player could:

```text
slowly leave key
→ reposition
→ accelerate later
→ still obtain a "flick" line
```

which would preserve the current loophole.

---

# 14. Slow-start failure has no broken visual

A slow initial exit creates no valid aim line geometry.

Therefore:

```text
slow exit
→ BROKEN gameplay state
→ no grey broken line appears
```

Use the equivalent of:

```js
breakStraightLine("slow-start", false)
```

or a dedicated silent-failure helper.

The correct key remains clickable.

It simply earns 0 aim-line points for that transition.

---

# 15. Aim line starts outside the departure key

When a fast qualifying exit occurs:

```text
first accepted orientation outside departure key
```

becomes:

```js
lineStartYaw
lineStartPitch
```

This prevents the visible aim line from being drawn through the interior of the key being left.

The line should not originate at:

- the click point
- the key center
- the last orientation inside the key

It begins at the first rendered sample outside the key.

---

# 16. No geometry on the exit sample itself

At the exact qualifying exit sample:

```text
lineStart = current outside orientation
lineEnd = current outside orientation
currentLineDistance = 0
currentLinePoints = 0
```

Therefore there is no visible zero-length artifact.

The next valid rendered sample extends the aim line outward from that captured start point.

This guarantees no segment is drawn inside the departure key.

---

# 17. Reference direction still comes from outgoing motion

Although the visual start is the first outside orientation, the initial directional reference should use the movement vector that crossed the boundary.

Use the rendered delta for the qualifying exit sample:

```js
dirX = deltaYaw / magnitude
dirY = deltaPitch / magnitude
```

Set:

```js
lineReferenceDirX
lineReferenceDirY
lineLastValidDirX
lineLastValidDirY
```

from that direction.

This preserves straightness analysis immediately.

---

# 18. Do not score inside-key movement

The movement accumulated before the exit sample must not be added to:

```js
currentLineDistance
currentLinePoints
```

The score starts only after the aim-line start point has been established outside the departure key.

---

# 19. Existing line scoring remains unchanged after start

Once TRACKING begins:

```js
currentLineDistance += rendered angular movement
currentLinePoints =
  currentLineDistance * straightLinePointsPerDegree
```

Keep:

```js
straightLinePointsPerDegree: 1
```

No new score formula is introduced.

---

# 20. Existing straightness rule remains unchanged

After TRACKING begins:

```js
straightLineBreakAngle: 15
```

continues to compare movement direction against the initial outgoing reference direction.

No direction checks occur while inside the departure key.

---

# 21. Existing settle behavior remains unchanged

Once TRACKING exists, preserve current full-stop/low-speed landing behavior:

```text
on target + <= straightLineSettleSpeed long enough
→ LANDED

off target + slowing
→ keep line alive while rendered movement continues

fully still off target
→ BROKEN
```

Keep:

```js
straightLineSettleSpeed: 6
straightLineSettleConfirmMs: 35
```

The new start-speed rule is separate from settle speed.

---

# 22. Start speed and settle speed are independent

Definitions:

```text
straightLineStartSpeed
= how fast the outgoing movement must be when leaving the previous key

straightLineSettleSpeed
= how slow the active aim line may become before a landing can resolve
```

Do not merge these parameters.

Do not infer one automatically from the other.

---

# 23. Preserve minimum-step behavior

Keep:

```js
straightLineMinStep: 0.01
```

for ordinary movement/scoring analysis.

However, departure detection must not accidentally depend only on scoring-sized motion.

A tiny rendered movement that remains inside the key should simply remain ignored.

For the actual exit sample:

- if it is below `straightLineMinStep`, it cannot meaningfully define a flick direction
- do not start TRACKING
- allow a subsequent meaningful sample to determine the actual exit qualification only if the crosshair has not already clearly left the key

Implementation should avoid a state where the cursor is already outside but the start-speed check is deferred indefinitely.

Preferred behavior:

```text
first meaningful rendered sample outside departure key
→ one-time start-speed decision
```

---

# 24. Track whether departure key was actually occupied

At opportunity creation:

```js
lineDepartureKeyLetter = clickedLetter
lineDepartureReady = false
```

The implementation should confirm that the crosshair is actually on that key before a valid departure can occur.

This matters because residual lerp movement or word-delay movement may move the crosshair away before the new opportunity begins.

---

# 25. Fresh input while already outside departure key

If a new opportunity reaches fresh physical input while the crosshair is already outside the departure key:

```text
do not fabricate an aim-line start
```

Recommended behavior:

```text
attempt becomes BROKEN silently
```

Reason:

The defining key-exit event already happened before the valid new attempt began.

Allowing the line to start from arbitrary open space would violate:

```text
aim line begins as the cursor leaves the previously clicked key
```

Later acceleration should not grant a second chance.

---

# 26. Residual lerp tail cannot create a departure

Immediately after a correct click:

```text
old lerp tail moves crosshair
```

must not:

- start an aim line
- trigger the start-speed test
- establish initial direction
- consume the key-exit event as a valid flick

The existing fresh-input gate remains authoritative.

If that residual motion carries the crosshair off the departure key before fresh new input exists, then the next transition has no valid key-exit flick and should remain a zero-point opportunity.

---

# 27. ARMED residual-sample protection

Preserve:

```js
straightLineArmSkipSamples: 1
```

The existing ARMED logic still protects against overlap between:

```text
old rendered lerp tail
and
new physical input
```

But after this change ARMED no longer transitions directly into ordinary TRACKING.

It transitions into:

```text
DEPARTURE
```

or immediately evaluates a trusted outside sample.

---

# 28. Direction agreement protection remains

Preserve the existing raw-vs-rendered broad agreement check:

```text
armDot >= 0.5
```

Do not remove it.

It still prevents stale rendered motion from being mistaken for the player's new outgoing intent.

---

# 29. DEPARTURE state behavior

While:

```js
lineState === LINE_STATE.DEPARTURE
```

and crosshair remains on the departure key:

- keep aim-line visual hidden
- keep currentLineDistance at 0
- keep currentLinePoints at 0
- do not start settle timers
- do not start idle/full-stop timers
- do not run direction-break checks
- do not create line geometry
- update rendered sample baseline normally
- allow arbitrary movement inside the key

This state is intentionally cheap.

---

# 30. Departure-key hit test

Use the same crosshair-centered DOM hit-test source already used by gameplay:

```js
aimedKey()
```

Compare:

```js
aimedKey()?.dataset.key
```

against:

```js
lineDepartureKeyLetter
```

Do not rely on cached `hoveredTargetLetter`.

The departure key is not necessarily the current target.

---

# 31. Do not use target hover state for departure

Current target hover tells us whether the crosshair is on:

```text
the required destination key
```

Departure gating needs to know whether it is still on:

```text
the previously clicked key
```

These are different concepts.

Use a direct hit test.

---

# 32. Correct-click flow must pass the departure key

Current flow conceptually does:

```text
consume current line
→ press current letter
→ begin next line opportunity
```

Change the opportunity creation call to preserve the clicked key.

Conceptually:

```js
const clickedLetter = key.dataset.key;

consumeStraightLineForCorrectClick();
const result = pressLetter(clickedLetter);

if (!result.completed) {
  beginStraightLineOpportunity(clickedLetter);
}
```

The exact order must preserve current word/scoring behavior.

---

# 33. Cross-word departure key must persist

When the clicked letter completes a word:

```text
last key of old word
→ next word appears after nextWordDelayMs
```

The departure key for the first target of the next word is still the last clicked key from the previous word.

Current boolean:

```js
startLineOnNextWord
```

should be supplemented/replaced with stored departure identity, e.g.:

```js
pendingNextWordDepartureKeyLetter
```

When the next word actually renders:

```js
beginStraightLineOpportunity(pendingNextWordDepartureKeyLetter)
```

---

# 34. Movement during next-word delay

Preserve:

```js
nextWordDelayMs: 180
```

No aim-line opportunity exists during the delay.

If the crosshair moves off the previous key before the next word appears, then when the new word becomes active the cursor is already outside the departure key.

Under the new semantic rule:

```text
that first target has no valid aim-line flick opportunity
```

So the attempt should enter a silent BROKEN/no-line state once fresh input proves the player is already outside.

Do not retroactively create a line from movement that happened before the target existed.

---

# 35. Initial game target

At page/session start there is no previously clicked key.

Therefore:

```text
first ever target
→ IDLE
→ no incoming aim line
```

Preserve current behavior.

Only after the first correct click can a departure-based aim-line opportunity exist.

---

# 36. Repeated-letter transitions

Example:

```text
LETTER
```

For:

```text
T → T
```

the departure key and destination key are the same physical key.

Under the new rule, a scored aim line requires:

```text
leave T
→ qualify outgoing speed
→ travel outside
→ return to T
→ settle
→ click
```

If the player simply clicks the same key again without leaving:

```text
no aim line
→ 0 aim-line points
→ typing still progresses normally
```

This follows the same departure rule without special-casing repeated letters.

---

# 37. No forced visual line for repeated letters

Do not invent:

- a loop
- a circle
- a zero-length marker
- a special repeated-letter line

The general movement rules are sufficient.

---

# 38. Slow nudge test

Scenario:

```text
correct click
→ slowly move within previous key
→ slowly cross out of previous key
```

Expected:

```text
no aim line appears
attempt becomes BROKEN silently
later acceleration cannot revive it
correct target still clicks normally
0 line points
```

This directly fixes the reported loophole.

---

# 39. Slow inside / fast exit test

Scenario:

```text
correct click
→ slowly reposition inside previous key
→ accelerate before crossing boundary
→ leave key above straightLineStartSpeed
```

Expected:

```text
valid aim line begins
```

Inside-key preparation does not matter.

Only outgoing exit speed matters.

---

# 40. Fast inside but no exit test

Scenario:

```text
correct click
→ move quickly around inside previous key
→ remain inside
```

Expected:

```text
no line
no points
no start-speed decision
```

Speed alone cannot start a line while hovering the departure key.

---

# 41. Fast valid exit test

Scenario:

```text
correct click
→ fresh new input
→ crosshair exits previous key quickly
```

Expected:

```text
start speed passes
line start captured at first outside sample
TRACKING begins
visible line grows outward from outside the key
```

---

# 42. Later acceleration rejection test

Scenario:

```text
leave key slowly
→ no line
→ accelerate strongly toward target
```

Expected:

```text
still no line
```

No retry for the same target.

---

# 43. Exit then direction-change test

Scenario:

```text
valid fast exit
→ line begins
→ movement bends more than straightLineBreakAngle
```

Expected:

```text
existing BROKEN behavior
```

New start gating must not alter direction-break behavior.

---

# 44. Exit then edge landing test

Scenario:

```text
valid fast exit
→ slow near destination edge
→ tiny tail motion continues
→ eventually enters target
```

Expected:

```text
new full-stop landing behavior remains intact
line stays alive while tail is still moving
lands if it reaches target before full stop
```

This is a critical regression test against plan 015.

---

# 45. Exit then full-stop miss test

Scenario:

```text
valid fast exit
→ stop fully off target
```

Expected:

```text
line breaks only after confirmed full rendered stop
```

No regression.

---

# 46. Start-speed threshold boundary test

Test values just below and above:

```js
straightLineStartSpeed
```

Expected:

```text
39.9 when threshold=40 → no line
40.0+                → valid start
```

Allow normal floating-point tolerance.

---

# 47. Start-speed runtime tuning

The new parameter should be easy to tune in CONFIG.

Examples:

```js
straightLineStartSpeed: 20
straightLineStartSpeed: 40
straightLineStartSpeed: 60
```

Changing it must only affect initial flick qualification.

It must not affect:

- scoring rate
- line consumption
- settle speed
- landing
- direction tolerance
- banking animation

---

# 48. Zero start-speed behavior

If:

```js
straightLineStartSpeed: 0
```

then any meaningful departure from the previous key qualifies.

The key-exit rule still applies.

This provides an easy way to disable only the speed requirement while preserving boundary-based starts.

---

# 49. Very high start-speed behavior

If threshold is set unrealistically high:

```text
most transitions produce no aim line
```

Typing must still function normally.

No lockups.
No unclickable targets.
No stuck states.

---

# 50. Aim-line visual must never extend inside departure key

Primary visual regression:

Use a long key-to-key flick.

Pause/freeze a screenshot shortly after TRACKING begins.

Expected:

```text
line's visible start is outside the previous key silhouette
```

No white segment should visibly run through the key face from its center.

---

# 51. Start point remains fixed after qualification

Once TRACKING begins:

```js
lineStartYaw
lineStartPitch
```

must never move again for that attempt.

The active endpoint continues updating as now.

---

# 52. Word banking remains unchanged

A successfully LANDED aim line still:

```text
correct click
→ becomes committed word line
→ points remain pending
→ word completion begins sequential fixed-rate consumption
```

No banking change.

---

# 53. Failed start contributes nothing to word banking

Slow initial exit:

```text
BROKEN silently
→ correct click
→ 0 pending points
→ no persistent committed line
```

Previously committed successful lines from the same word remain unchanged.

---

# 54. Sequential consumption remains unchanged

Keep:

```js
wordBankConsumeRate: 30
```

Committed successful aim lines continue consuming:

```text
oldest → newest
```

at fixed angular rate.

No change to bank animation sequencing.

---

# 55. Score beat remains unchanged

Keep existing:

- 75% resting brightness
- 100% bank flash
- depth beat
- scale beat
- unified ease-out / ease behavior
- score-origin visualizer support

No score-animation changes in this implementation.

---

# 56. Confetti remains unchanged

Confetti is still tied to correct click behavior as currently implemented.

No interaction with line-start qualification.

---

# 57. Wrong clicks remain unchanged

Wrong click:

- does not advance target
- does not reset departure logic
- does not create a retry
- does not bank
- does not create a new departure key

Preserve current semantics.

---

# 58. Pointer-lock / focus interruption

Update interruption handling to include DEPARTURE.

Recommended behavior:

```text
IDLE      → IDLE
WAITING   → WAITING
ARMED     → WAITING
DEPARTURE → WAITING or silent invalidation depending departure occupancy
TRACKING  → BROKEN
LANDED    → BROKEN
BROKEN    → BROKEN
```

Preferred safe behavior for DEPARTURE interruption:

```text
DEPARTURE → WAITING
```

only if the crosshair is still on the same departure key when interaction resumes.

If it is no longer on that key, the opportunity cannot reconstruct a valid exit and should become BROKEN silently.

---

# 59. Aim-lerp toggle interruption

Apply the same safety logic.

Do not allow changing lerp state to create a new free exit/flick opportunity.

---

# 60. State reset data

Add/reset state such as:

```js
lineDepartureKeyLetter = null;
lineDepartureWasOccupied = false;
```

and any new flags needed for:

- departure readiness
- one-time start-speed evaluation
- silent start failure

Every lifecycle reset must clear them.

---

# 61. Opportunity creation API

Change:

```js
beginStraightLineOpportunity()
```

to accept the departure key:

```js
beginStraightLineOpportunity(departureKeyLetter)
```

If no departure key is provided:

```text
remain IDLE
```

unless there is an explicit internal reason otherwise.

This makes the new rule hard to bypass accidentally.

---

# 62. Do not infer departure key from current target

The departure key is:

```text
what was just clicked
```

not:

```text
the current required target
```

Store it explicitly.

---

# 63. No line before departure geometry exists

During WAITING / ARMED / DEPARTURE:

```text
active line group may exist in pool
but remains hidden and geometry-empty
```

Do not allocate visible segments.

---

# 64. Pooling remains unchanged

The multi-line reusable pool does not need architectural changes.

The active aim-line group is still only needed once TRACKING begins.

Optimization opportunity:

```text
delay ensureActiveArcGroup() until the exit actually qualifies
```

This is preferable if easy because slow-start attempts require no visual group at all.

But do not rewrite the pool solely for this optimization.

---

# 65. Suggested implementation helper

Add:

```js
isAimedAtDepartureKey()
```

Conceptually:

```js
function isAimedAtDepartureKey() {
  if (!lineDepartureKeyLetter) return false;
  return aimedKey()?.dataset.key === lineDepartureKeyLetter;
}
```

Use direct hit-testing.

---

# 66. Suggested qualification helper

Add something conceptually like:

```js
qualifyDepartureFlick(now, magnitude, deltaYaw, deltaPitch)
```

Responsibilities:

1. confirm DEPARTURE/ARMED-valid state
2. confirm first meaningful sample outside departure key
3. evaluate `renderedAimSpeed`
4. if too slow:
   - silently kill attempt
5. if fast enough:
   - set direction reference
   - capture outside start orientation
   - zero distance/points
   - enter TRACKING
   - schedule normal tracking timers

Keep this logic centralized.

---

# 67. Silent start-failure helper

Prefer not to route slow starts through a visual broken-fade path.

Add a dedicated helper or call current break logic with `showBroken=false`.

It must:

- set BROKEN
- clear timers
- set points to 0
- keep all line geometry hidden
- preserve correct-click progression
- preserve previously committed word lines

---

# 68. Sampling-order caution

Current `sampleRenderedAim()` updates:

```js
previousRenderedYaw
previousRenderedPitch
```

before state-specific processing.

Implementation must ensure the qualifying exit direction still has access to:

```text
deltaYaw
deltaPitch
magnitude
renderedAimSpeed
```

for that sample.

Do not lose the crossing vector.

---

# 69. Rendered speed calculation remains frame-rate normalized

Continue:

```js
renderedAimSpeed = magnitude / deltaSeconds
```

No fixed-per-frame threshold.

The new 40 deg/s parameter must behave consistently at:

- 60 Hz
- 120 Hz
- 144 Hz
- variable refresh rates

---

# 70. Do not use raw `movementX` magnitude as speed

Raw movement remains useful only for:

- fresh-intent detection
- broad raw/rendered direction agreement

Do not define flick qualification from:

```text
mouse pixels per event
```

because event rate and DPI would distort the threshold.

---

# 71. Project-rule updates after implementation

Update `docs/project_rules.txt` with plain text rules describing:

- aim lines begin from the previously clicked key
- movement while still hovering that departure key is ignored for aim-line creation/scoring
- fresh physical input is still required after a click
- the first trusted outgoing sample outside the departure key is the one-time flick-speed qualification
- `straightLineStartSpeed` controls that qualification
- a slow initial exit permanently spends the aim-line opportunity for that target
- later acceleration cannot create a line
- visible aim-line geometry begins outside the departure key
- inside-key movement does not affect direction, score, or line distance
- repeated-letter scored lines require leaving and returning to the same key
- first-ever target still has no incoming aim line
- version is stored in `info.txt`, not as a current-version rule in `project_rules.txt`

Do not reintroduce a `Current version:` line into project rules.

---

# 72. `info.txt` version update

At implementation time update:

```text
version: 0.1.0
```

to:

```text
version: 0.2.0
```

If the exact formatting of `info.txt` differs, preserve its existing format and change only the version value.

---

# 73. Build/folder naming

When implemented, output build should use:

```text
aim_typer-0.2.0
```

or a descriptive development suffix such as:

```text
aim_typer-0.2.0-key-exit-flick
```

Final distributable can simply be:

```text
aim_typer-0.2.0.zip
```

---

# 74. Regression checklist

Implementation must test all of the following:

```text
1. initial game target has no incoming line
2. correct click captures departure key
3. residual lerp tail cannot start line
4. movement inside departure key shows no line
5. slow movement inside departure key is ignored
6. direction changes inside departure key are ignored
7. fast movement inside departure key is ignored until exit
8. fast exit above threshold starts line
9. line begins outside departure key
10. slow exit below threshold creates no line
11. later acceleration after slow exit cannot create line
12. valid line still breaks on excessive angle
13. valid line still scores at 1 point/degree
14. edge landing still waits through tiny residual tail
15. low-speed on-target landing still works at settle speed 6
16. full-stop off-target failure still works
17. wrong clicks do not reset opportunity
18. repeated letters require leave-and-return for scored line
19. word banking still stores successful lines
20. word banking still consumes oldest-to-newest
21. bank consumption rate remains 30 deg/s
22. score flash/depth/scale beat still triggers per consumed line
23. cross-word departure key is preserved through nextWordDelay
24. movement during word delay cannot retroactively become a scored line
25. pointer-lock interruption cannot grant a fresh free start
26. lerp toggle cannot grant a fresh free start
27. straightLineStartSpeed=0 allows any meaningful key exit
28. high start-speed values fail safely without blocking typing
29. no broken visual appears for failed initial-speed qualification
30. previously committed lines survive a later slow-start failure
```

---

# 75. Acceptance criteria

This plan is implemented correctly only when:

- version becomes `0.2.0`
- only `info.txt` carries the current version metadata
- `straightLineStartSpeed` exists and is configurable
- aim-line start qualification uses rendered angular speed
- fresh physical input is still required
- movement while hovering the previously clicked key cannot start a line
- movement inside the previous key contributes no line distance or points
- first trusted key-exit movement is evaluated exactly once
- a too-slow exit permanently kills the line opportunity for that target
- later acceleration cannot revive it
- slow-start failure shows no broken-line visual
- a valid aim line begins from the first outside-key orientation
- no visible aim line is drawn through the interior of the departure key
- direction tracking begins from the outgoing key-exit direction
- all existing TRACKING / LANDED / BROKEN logic after line start remains intact
- full-stop off-target behavior from plan 015 remains intact
- word banking and sequential fixed-rate consumption remain intact
- score banking animation remains intact
- repeated-letter behavior follows the same leave/return rule without a special fake line
- cross-word opportunities preserve the last clicked key as departure identity
- no unrelated visual or gameplay systems are changed

---

# Second-pass implementation verification

The implemented 0.2.0 build was checked against the actual browser/runtime logic with the project DOM/CSS/script loaded together and the aim hit-test controlled for deterministic state-transition tests.

Verified cases:

- authoritative defaults load as `straightLineStartSpeed: 40`, `straightLineSettleSpeed: 6`, and score-origin visualizer disabled
- an opportunity created while already off the departure key is silently BROKEN
- arbitrary slow/fast movement while still inside the departure key remains DEPARTURE with zero distance/points
- a slow exit becomes terminal BROKEN and later acceleration cannot revive it
- a below-`straightLineMinStep` exit while ARMED also becomes terminal rather than being ignored and revived later
- a fast exit can qualify directly from ARMED even when one arm-skip sample is configured, provided rendered motion agrees with fresh raw intent
- an exit whose rendered direction disagrees with the fresh raw-input direction is treated as stale/residual and silently fails
- a valid exit captures start/end at the first outside orientation with zero distance and zero visible segments
- the following valid rendered sample extends/scores the line and creates visible geometry
- interruption from DEPARTURE returns to WAITING only while still on the departure key; otherwise it silently breaks
- first correct click creates a WAITING opportunity with the clicked key as departure identity
- the existing low-speed target landing still resolves after a valid started line
- word completion still commits/banks the landed line and preserves the final clicked key for the next-word departure opportunity
- next-word opportunity remains valid when still on that previous key and becomes silently unavailable when already off it
- immediate repeated-letter clicks still advance normally for zero line points
- no asynchronous runtime errors were observed during the deterministic regression sequence
- JavaScript syntax validation passes
- `info.txt` reports `0.2.0`
- `docs/project_rules.txt` contains no current-version metadata entry
