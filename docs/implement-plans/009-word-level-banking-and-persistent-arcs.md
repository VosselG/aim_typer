# aim_typer — Word-Level Banking + Persistent Successful Arcs Plan

## Status
**Implemented in the `0.0.2-word-banking` build.**

This pass was checked against the actual current `0.0.2-spherical-arc-line` implementation, especially:

- `fireAtCrosshair()`
- `consumeStraightLineForCorrectClick()`
- `pressLetter()`
- `nextWord()`
- `beginStraightLineOpportunity()`
- `resetStraightLineToIdle()`
- `resetArmedAttemptToWaiting()`
- `armStraightLineFromFreshInput()`
- `breakStraightLine()`
- `landStraightLine()`
- `renderStraightLineArc()`
- `hideStraightLineVisual()`
- `ensureStraightLineSegmentPool()`
- `applyConfig()`
- the current single `straightLineWorldLayer`
- the current single `lineFadeTimer`
- the existing cross-word `startLineOnNextWord` behavior

The feature remains exactly the requested one:

```text
wordBankingEnabled: true

successful landed stroke
→ click correct key
→ keep its arc floating at full brightness
→ keep its points pending
→ continue typing / creating more arcs
→ complete the word
→ bank all pending points
→ clear the completed word's stored arcs
```

When disabled, preserve the current immediate-banking behavior.

---

## 1. Add the CONFIG toggle

Add:

```js
wordBankingEnabled: true, // true = successful stroke points bank when the current word completes.
```

Default is `true`.

This is a CONFIG boolean only.

Do not add:

- a visible checkbox
- a menu
- a button
- a new HUD control
- a new public runtime API unless separately requested

---

## 2. Preserve the user's latest CONFIG exactly

The user's latest posted CONFIG is authoritative.

In particular, implementation must use:

```js
straightLineWorldDistance: 500,
```

The current downloadable build still contains `600`, so implementation must update that default to `500` while making this feature.

Also preserve:

```js
straightLinePointsPerDegree: 1,
straightLineColor: "#ffffff",
straightLineOpacity: 1.0,
straightLineArcMaxSegments: 32,
straightLineArcDegreesPerSegment: 3,
straightLineArcSegmentOverlap: 0.75,
```

Do not change any other user-provided default.

---

## 3. Preserve full brightness for every successful stored arc

A successfully landed and clicked arc that remains in the word must keep the exact normal successful-line appearance.

Do not:

- dim it
- lower its opacity
- recolor it
- add a separate committed color
- add glow
- add labels
- visually rank older/newer arcs

Stored successful arcs use:

```js
straightLineColor
straightLineOpacity
```

at their normal configured values.

---

## 4. This feature changes only two things

The feature changes:

1. **when landed stroke points enter `bankedScore`**
2. **how long successful arc geometry remains visible**

It must not change the meaning of an individual stroke.

Preserve all current logic for:

- IDLE
- WAITING
- ARMED
- TRACKING
- LANDED
- BROKEN
- fresh-input gating
- old-lerp-tail rejection
- arm sample skipping
- rendered post-lerp measurement
- direction break
- settle confirmation
- landing resolution
- target-exit grace
- resume-speed break
- post-landing direction break
- one attempt per target
- wrong clicks
- early correct clicks
- scoring formula
- spherical arc geometry
- key state visuals
- hit flash
- confetti
- keyboard curvature
- enclosure
- aim lerp
- crosshair

---

## 5. Keep permanent and pending score separate

Retain the existing:

```js
let bankedScore = 0;
```

Add:

```js
let pendingWordPoints = 0;
```

Definitions:

```text
bankedScore
= permanent score already committed by completed words

pendingWordPoints
= successful stroke points earned during the current word but not yet banked
```

The existing visible score counter continues to display only:

```text
bankedScore
```

Do not display `pendingWordPoints` anywhere.

---

## 6. Preserve full precision in pending score

`landedLinePoints` may be fractional even though:

```js
scoreRounding: 0
```

only displays whole numbers.

When adding to pending score:

```js
pendingWordPoints += landedLinePoints;
```

keep the full floating-point value.

Do not round each stroke before adding it.

At word completion:

```js
bankedScore += pendingWordPoints;
```

then the existing `updateScoreDisplay()` / `formatScore()` controls display rounding.

This preserves the same mathematical total the immediate mode would eventually have produced.

---

## 7. Important current behavior: the first letter can have a cross-word incoming stroke

The first-pass plan incorrectly stated that every word's first letter has no incoming scoring stroke.

The actual current implementation does this:

```text
finish old word
→ enter IDLE during nextWordDelayMs
→ next word appears
→ startLineOnNextWord triggers beginStraightLineOpportunity()
→ player can create a stroke from the previous word's final aim position to the new word's first key
```

Preserve this behavior.

Do not remove or redesign it as part of word banking.

---

## 8. Ownership of the cross-word arc

The incoming stroke to a new word's first character belongs to the **new current word** because:

- it is created after the new word appears
- its target is the new word's first character
- its correct click types that new word's first character

Therefore, when word banking is enabled:

```text
cross-word stroke into first letter
→ successful click
→ its points enter the NEW word's pendingWordPoints
→ its arc remains with the NEW word's stored arcs
```

Do not bank it with the previous word.

---

## 9. Initial page-load word remains special

At initial page load the line system starts in `IDLE`.

Therefore the very first character shown after page load has no incoming line until the user completes it and the next target opportunity begins.

Do not invent a startup stroke.

This is different from later words, where the existing `startLineOnNextWord` logic can create an incoming first-letter stroke.

---

## 10. Maximum number of simultaneous arcs

With the existing cross-word behavior, a word of length `N` can contain up to `N` successful incoming strokes:

```text
previous word → character 1
character 1 → character 2
...
character N-1 → character N
```

During normal typing before the final click, the maximum simultaneous requirement is:

```text
N - 1 committed successful arcs
+
1 current active arc
=
N arc groups
```

The current word list has a maximum word length of **6**, so the current project needs at most:

```text
6 arc groups
× 32 max segments
= 192 reusable segment elements
```

This is technically small enough to preallocate safely.

Do not hardcode `6`; derive capacity from the word list.

---

## 11. Derive arc-group capacity from the word bank

At initialization:

```js
const maxWordLength = Math.max(...words.map((word) => word.length));
```

Required arc groups:

```js
arcGroupCapacity = Math.max(1, maxWordLength);
```

This covers:

- all committed arcs for the current word
- one current active arc

If the word list later changes to include longer words, pool capacity follows automatically.

---

## 12. Why one current arc pool is no longer enough

The current renderer has one global set:

```js
straightLineSegments
straightLineActiveSegmentCount
straightLineWorldLayer.classList("is-broken")
lineFadeTimer
```

The same segment elements are rewritten for every stroke.

That means the current architecture can display only one independent arc at once.

Word banking requires:

```text
committed arc A
committed arc B
committed arc C
current live arc D
```

all at the same time.

Therefore the single mutable visual pool must become multiple independently reusable arc groups.

---

## 13. Keep only one authoritative 3D world

Do not create a separate world for each arc.

All groups must stay under the existing shared line/world hierarchy:

```text
#world
  #straightLineWorldLayer
    arc group 0
    arc group 1
    arc group 2
    ...
```

All groups inherit the same single camera/world transform as the keyboard.

This preserves the project's one-authoritative-camera rule.

---

## 14. Arc-group DOM structure

Conceptually:

```html
<div id="straightLineWorldLayer" class="straight-line-world-layer">
  <div class="straight-line-arc-group">
    <div class="straight-line-segment"></div>
    ...
  </div>
  <div class="straight-line-arc-group">
    ...
  </div>
</div>
```

Each group owns its own fixed segment pool.

No per-frame node creation.

---

## 15. Arc-group runtime structure

Suggested representation:

```js
{
  element,
  segments,
  activeSegmentCount,
  inUse,
  committed,
  broken,
  fadeTimer,
  visualGeneration,

  startYaw,
  startPitch,
  endYaw,
  endPitch
}
```

Exact naming may vary, but each group must independently own:

- DOM segments
- visual state
- geometry state
- fade cleanup state

---

## 16. Keep gameplay line state global

Do **not** duplicate the full gameplay state machine into every arc group.

The current target still has exactly one active gameplay attempt, so keep global gameplay state such as:

```js
lineState
lineAttemptId
lineReferenceDirX
lineReferenceDirY
currentLineDistance
currentLinePoints
landedLinePoints
lineStartYaw
lineStartPitch
lineEndYaw
lineEndPitch
```

Add only visual ownership:

```js
activeArcGroup
committedWordArcs
```

This minimizes risk.

---

## 17. Active geometry rendering

During TRACKING / LANDED, the current global orientation state remains authoritative:

```js
lineStartYaw
lineStartPitch
lineEndYaw
lineEndPitch
```

Render that geometry into:

```js
activeArcGroup
```

The existing spherical yaw/pitch interpolation stays unchanged.

---

## 18. Committing a successful arc transfers ownership

When the current stroke is LANDED and the correct key is clicked in word-banking mode:

1. add `landedLinePoints` to `pendingWordPoints`
2. copy/freeze the current orientation values into the active group's metadata
3. ensure that group has normal full-brightness styling
4. mark it `committed = true`
5. append the group reference to `committedWordArcs`
6. stop treating it as the active group
7. leave all of its segment DOM exactly where it is

Conceptually:

```text
activeArcGroup
→ committed arc group
```

Do not copy the DOM geometry into another group if ownership transfer is sufficient.

---

## 19. Acquire a different group for the next stroke

After a successful active group is committed:

```js
activeArcGroup = null;
```

Before/when the next scoring opportunity begins, acquire one free group.

The newly acquired group must be completely reset before use.

Committed groups must remain untouched.

---

## 20. Do not allocate a new active group until there is a scoring opportunity

The project has IDLE periods:

- initial page load
- next-word delay
- disabled straight-line system

Do not reserve/animate an active group unnecessarily in IDLE.

Recommended ownership:

```text
IDLE → activeArcGroup may be null
beginStraightLineOpportunity() → acquire/reset activeArcGroup
WAITING/ARMED → group reserved but invisible
TRACKING/LANDED → group visible
```

---

## 21. Refactor `ensureStraightLineSegmentPool()`

The current function rebuilds one flat list and clears `straightLineWorldLayer.innerHTML`.

Replace it with group-aware pool construction, conceptually:

```js
ensureStraightLineArcGroupPool()
```

It should ensure:

```text
arcGroupCapacity groups
×
straightLineArcMaxSegments segments per group
```

Do not clear/rebuild the entire shared world layer during normal stroke changes.

---

## 22. Rebuilding for CONFIG changes must preserve visible committed arcs

If `applyConfig()` changes geometry-related settings such as:

```js
straightLineArcMaxSegments
straightLineArcDegreesPerSegment
straightLineWorldDistance
```

and committed arcs are currently visible, do not silently erase them merely because the segment pool is rebuilt.

Preferred behavior:

1. preserve each in-use group's stored yaw/pitch metadata
2. resize/rebuild each group's segment children if required
3. rerender in-use committed groups from stored orientation metadata
4. rerender active group if TRACKING/LANDED

This is technical state preservation, not a new visual behavior.

---

## 23. Do not invent mid-word toggle semantics

The requested toggle is the CONFIG boolean.

Do not add design behavior such as:

- automatically banking pending points when switching true → false mid-word
- discarding pending points on a manual live switch
- reconstructing old arcs when switching false → true

Those behaviors were not specified.

Supported expectation:

```text
set CONFIG value
load/reload/run the game in that mode
```

No visible runtime toggle/API is added.

---

## 24. `beginStraightLineOpportunity()` must stop clearing all arcs

Current implementation calls:

```js
hideStraightLineVisual(true)
```

which is safe only because one arc exists.

After multi-arc support, `beginStraightLineOpportunity()` must:

- preserve `committedWordArcs`
- acquire/reset only `activeArcGroup`
- hide only the new active group's segments
- preserve pending word points
- preserve earlier committed geometry

---

## 25. `resetArmedAttemptToWaiting()` must affect only the active group

Current global hide behavior must become active-group-only.

When ARMED resets to WAITING:

- keep committed arcs untouched
- clear/reset the active group's unstarted visual state only
- preserve `pendingWordPoints`

---

## 26. `armStraightLineFromFreshInput()` must affect only active geometry

Current function hides the global line before entering ARMED.

After refactor:

- do not touch committed arcs
- ensure active group exists
- reset/hide only active group's segments
- preserve all current arming/tail-rejection logic

---

## 27. `renderStraightLineArc()` must accept a target group

Refactor from the current implicit global segment list to something like:

```js
renderStraightLineArc(group, startYaw, startPitch, endYaw, endPitch, broken = false)
```

or equivalent.

The renderer must no longer assume:

```js
straightLineSegments
straightLineWorldLayer.is-broken
```

as one global line.

---

## 28. Keep the current spherical interpolation exactly

For each active group, preserve current behavior:

```text
linear yaw interpolation
+
linear pitch interpolation
→ aimWorldPointForOrientation()
→ fixed-radius spherical aim arc
```

Do not change the arc math while implementing word banking.

---

## 29. `straightLineWorldDistance` remains visual-only

Use the new user default:

```js
straightLineWorldDistance: 500
```

All committed and active groups use that same configured shell radius.

Do not allow word banking to affect scoring based on world geometry.

---

## 30. Broken styling must move from shared parent to individual group

Current code toggles:

```js
straightLineWorldLayer.classList.toggle("is-broken", broken)
```

That cannot remain because it would recolor every committed successful arc when only the current arc breaks.

Move broken state to:

```text
arcGroup.element.classList("is-broken")
```

Only the affected group changes broken color.

Committed groups remain normal white/full opacity.

---

## 31. Fade timers must become group-scoped

Current code has one:

```js
lineFadeTimer
```

Replace this visual timer with per-group state:

```js
group.fadeTimer
```

A broken active group can fade without affecting committed groups.

Do not use one common opacity transition on `straightLineWorldLayer`.

---

## 32. Use generation safety on reused visual groups

When a group is reset/reused:

```js
group.visualGeneration += 1;
```

A fade callback captures the current generation.

Before hiding/resetting on timeout:

```text
captured generation must still equal group's current generation
```

This prevents a stale old fade timer from hiding a newly reused arc group.

---

## 33. Correct click clears a broken/unsuccessful active group immediately

Preserve current practical behavior:

- BROKEN arc may be fading while waiting for the correct click
- once correct click is accepted, cancel that fade
- hide/release that active group immediately
- then create the next opportunity

Do not keep a broken fade alive into the next target.

This ensures the capacity formula does not need extra groups for simultaneous old broken fades.

---

## 34. Current pool capacity remains sufficient

Because accepted correct clicks immediately release non-committed active groups:

```text
committed successful arcs + one active group
```

is the only simultaneous ownership requirement.

No extra pool capacity is needed for previously broken arcs.

---

## 35. `breakStraightLine()` must operate only on activeArcGroup

Preserve its gameplay behavior exactly.

Visual changes:

- render/freeze last-valid geometry in `activeArcGroup`
- set only that group to broken styling
- fade only that group
- do not affect `committedWordArcs`

Pending word points remain unchanged.

---

## 36. `landStraightLine()` must operate only on activeArcGroup

LANDED behavior stays exactly the same:

- freeze points
- freeze endpoint orientation
- keep active arc visible

The arc is not yet a committed word arc until the correct click occurs.

---

## 37. Do not add pending points at LANDED time

Word-level points are added only when the correctly landed target is actually clicked.

Preserve:

```text
LANDED
→ wait
→ correct click
→ add to pending / commit arc
```

If LANDED later becomes BROKEN before the click:

- it contributes 0
- it never enters pending state
- it never becomes a committed word arc

---

## 38. Successful-stroke commit helper

Add a helper conceptually:

```js
commitLandedStrokeToCurrentWord()
```

Responsibilities:

1. verify `lineState === LANDED`
2. read full-precision `landedLinePoints`
3. add points to `pendingWordPoints`
4. transfer `activeArcGroup` to committed ownership
5. preserve normal line class/opacity
6. cancel any visual timer on that group
7. store it in `committedWordArcs`
8. set `activeArcGroup = null`
9. return the points committed to pending state if useful for testing

It must not update `bankedScore`.

---

## 39. Committed arcs become visual-only

After a landed arc is transferred into `committedWordArcs`:

- its points are already represented by `pendingWordPoints`
- it must never be scored again
- it must not participate in hit-testing
- it must not participate in line state
- it must not participate in landing/break checks

The committed group is only frozen world geometry until word completion.

---

## 40. No per-frame work for committed arcs

Once committed:

- do not update its yaw/pitch
- do not rewrite its segment transforms every frame
- do not iterate it during `sampleRenderedAim()`

The shared `#world` transform automatically changes its screen projection as the player looks around.

Only the current `activeArcGroup` receives live geometry updates.

---

## 41. Refactor correct-click consumption because current order matters

Current `fireAtCrosshair()` does:

```js
consumeStraightLineForCorrectClick();
const result = pressLetter(...);
```

The current consume function immediately banks and destroys the only arc before code knows whether this click completed the word.

Word-level banking needs a clearer split.

Do not leave the old monolithic consume behavior unchanged.

---

## 42. Recommended click-flow split

Refactor into two phases:

### Phase A — consume the current stroke

Before `pressLetter()`:

```text
inspect lineState
if word banking + LANDED:
    add to pending
    commit active arc
else if immediate mode + LANDED:
    bank immediately
    release active arc
else:
    bank/add 0
    release unsuccessful active arc

reset current gameplay line state to IDLE
```

### Phase B — advance the typed word

Then:

```js
const result = pressLetter(...);
```

After result:

```text
if completed:
    finalize current word banking
    set startLineOnNextWord = true
else:
    begin next opportunity
```

This makes word-finalization explicit and prevents double banking.

---

## 43. `pressLetter()` may keep scheduling `nextWord()`

The existing `pressLetter()` can continue to:

```js
window.setTimeout(nextWord, CONFIG.nextWordDelayMs);
```

Word banking finalization can happen synchronously in `fireAtCrosshair()` immediately after `pressLetter()` returns:

```js
if (result.completed) {
  finalizeCompletedWordBank();
  startLineOnNextWord = true;
}
```

This occurs well before the delayed `nextWord()` callback runs.

No need to redesign word scheduling.

---

## 44. Final stroke must enter pending before word finalization

For the final character:

```text
LANDED final stroke
→ correct click
→ add final landedLinePoints to pendingWordPoints
→ commit final arc
→ pressLetter reports completed
→ bank entire pendingWordPoints once
→ clear all committed arcs
```

Do not bank the final stroke separately.

---

## 45. Word finalization helper

Add a helper conceptually:

```js
finalizeCompletedWordBank()
```

When `wordBankingEnabled === true`:

```js
bankedScore += pendingWordPoints;
pendingWordPoints = 0;
updateScoreDisplay();
clearCommittedWordArcs();
```

Call it exactly once for a completed word.

---

## 46. No score-counter update on successful intermediate letters in word mode

When word banking is enabled:

```text
successful non-final click
→ pending changes
→ visible score does NOT change
```

Only word completion calls:

```js
updateScoreDisplay();
```

for those pending points.

Do not add a pending-score display.

---

## 47. Immediate mode remains the compatibility branch

When:

```js
CONFIG.wordBankingEnabled === false
```

preserve current behavior:

```text
LANDED + correct click
→ bankedScore += landedLinePoints
→ updateScoreDisplay()
→ clear/release arc
```

Do not store successful arcs.

Do not add successful points to `pendingWordPoints`.

---

## 48. Reset pending state at the correct boundary

At actual completed-word finalization:

```js
pendingWordPoints = 0;
```

Do not reset it:

- after every letter
- after BROKEN strokes
- after early clicks
- after wrong clicks
- after focus loss
- after lerp toggle

It belongs to the whole current word.

---

## 49. Clear committed arcs only at requested boundaries

Clear all committed word arcs when:

- the current word completes
- straight-line gameplay is explicitly disabled/reset globally
- the page/game initializes

Do **not** clear earlier committed arcs because:

- a later stroke breaks
- a later stroke is clicked early
- a wrong key is clicked
- current stroke is interrupted

---

## 50. Broken strokes have no new word-level consequence

If the current stroke breaks:

```text
pendingWordPoints stays exactly as-is
committedWordArcs stay exactly as-is
current broken active arc behaves exactly as today
```

When the required key is eventually clicked:

```text
+0 pending points
no committed arc for that stroke
continue word
```

No additional punishment is introduced.

---

## 51. Early correct clicks have no new word-level consequence

If a correct target is clicked before LANDED:

```text
+0 pending points
no committed arc
continue word
```

Earlier pending points and arcs remain untouched.

---

## 52. Wrong clicks have no word-level effect

Wrong click:

- no pending score change
- no committed-arc change
- no word finalization
- no pool ownership change

Preserve existing stroke state exactly.

---

## 53. Focus / pointer-lock interruption affects only the current stroke

Current interruption behavior for the active attempt remains unchanged.

Word-level state must survive:

```text
pendingWordPoints
committedWordArcs
```

Do not clear earlier successful arcs or points because the current attempt loses focus/pointer lock.

---

## 54. Aim-lerp toggle affects only the current stroke

Preserve current current-attempt interruption behavior.

Do not modify:

```text
pendingWordPoints
committedWordArcs
```

when lerp is toggled.

---

## 55. Cross-word start behavior after completed word

On word completion:

1. bank pending points
2. clear completed word's committed arcs
3. current line state remains IDLE during `nextWordDelayMs`
4. set/keep `startLineOnNextWord = true`
5. next word renders
6. `nextWord()` calls `beginStraightLineOpportunity()`
7. a fresh new active group is acquired for the incoming first-letter opportunity

No completed-word geometry may survive into the new word.

---

## 56. Initial word start behavior

At initial load:

```js
pendingWordPoints = 0;
committedWordArcs = [];
activeArcGroup = null;
```

Keep line state IDLE until the existing gameplay creates the first opportunity.

---

## 57. Arc group reset helper

Create one robust helper conceptually:

```js
resetArcGroup(group)
```

Responsibilities:

- cancel `group.fadeTimer`
- increment `group.visualGeneration`
- hide all segments
- set segment widths to 0
- remove broken class
- clear committed flag
- clear in-use flag as appropriate
- clear stored start/end yaw/pitch
- clear active segment count

No stale visual state may survive reuse.

---

## 58. Arc group acquisition helper

Create:

```js
acquireFreeArcGroup()
```

It should:

1. find a group where `inUse === false`
2. fully reset it
3. set `inUse = true`
4. return it

Under correct pool sizing it should always succeed.

If it fails unexpectedly, do not delete committed geometry to recover silently; treat that as an implementation bug/debug assertion.

---

## 59. Committed group release helper

Create:

```js
releaseArcGroup(group)
```

which cancels timers, hides it, clears metadata, and returns it to the free pool.

Do not remove DOM nodes.

---

## 60. Clear-current-word helper

Create:

```js
clearCommittedWordArcs()
```

Responsibilities:

```text
for every group in committedWordArcs:
    releaseArcGroup(group)

committedWordArcs.length = 0
```

This is used at completed-word finalization and global/reset boundaries.

---

## 61. `resetStraightLineData()` should not clear committed arcs

Keep this function focused on current gameplay attempt data.

It may reset:

```text
currentLineDistance
currentLinePoints
landedLinePoints
line orientation
reference directions
arming state
```

It must not touch:

```text
pendingWordPoints
committedWordArcs
```

Those belong to the word layer, not the stroke layer.

---

## 62. `resetStraightLineToIdle()` needs two scopes

Current helper is used for broader line reset behavior and currently hides the single global visual.

After this feature, distinguish between:

### current-attempt reset

```text
clear/release activeArcGroup only
preserve committed word arcs / pending points
```

and:

### global line-system reset

```text
clear active group
clear committed arcs
reset pending points
```

Do not use one ambiguous helper for both scopes.

---

## 63. Straight-line disable is a global reset boundary

If existing runtime API:

```js
setAimTyperStraightLine(false)
```

is used, line gameplay is being globally disabled.

Then:

- clear/release active group
- clear committed word arcs
- reset `pendingWordPoints = 0`
- preserve `bankedScore`
- enter IDLE

This prevents frozen line geometry remaining while the system is disabled.

---

## 64. Re-enabling straight line mid-target preserves current project rule

Current code intentionally says:

```text
enabling mid-target does not create a free incoming stroke
```

Preserve that.

Re-enable:

```text
IDLE for current target
```

Next accepted correct click establishes the next opportunity normally.

---

## 65. Full-brightness styling must be group-local

A committed group must explicitly be in the normal state:

```text
is-broken = false
segment opacity = straightLineOpacity
segment background = straightLineColor
```

Do not rely on a global class state that could be changed by the current active arc.

---

## 66. Committed arcs can overlap spatially

If two successful strokes happen to occupy the same or similar spherical path, they may visually overlap.

Do not add offsets, dimming, or path separation to distinguish them.

That would be an unrequested design change.

---

## 67. Keep committed arc orientation metadata

Even though committed segment transforms do not need per-frame updates, retain:

```text
startYaw
startPitch
endYaw
endPitch
```

in the group.

This allows correct rerendering if geometry-related CONFIG values are reapplied.

---

## 68. `applyConfig()` must stop calling a global destructive line hide

Current `applyConfig()` does:

```js
ensureStraightLineSegmentPool();
hideStraightLineVisual(true);
```

That would erase committed word arcs.

After refactor, `applyConfig()` should:

- ensure group-pool structure/resolution
- apply CSS variables
- rerender in-use committed groups from stored geometry when necessary
- rerender active group if it has valid geometry
- not reset word banking state simply because configuration styles are reapplied

Startup remains clean because there are no in-use groups yet.

---

## 69. Resize handling

Current resize calls:

```js
updateStraightLineVisual();
```

After multi-arc support:

- committed arcs should remain frozen
- active arc should rerender if TRACKING/LANDED
- if resize/perspective requires geometry recalculation, rerender committed groups from their stored orientation metadata

Do not clear them on resize.

---

## 70. `updateStraightLineVisual()` becomes active-group focused

Normal frame updates should not iterate/rewrite committed groups.

`updateStraightLineVisual()` should update only the current active group from global current line orientation.

A separate helper may rerender all in-use groups only for rare configuration/resize events.

---

## 71. Do not make committed arcs part of hit testing

Arc groups remain:

```css
pointer-events: none;
```

They must never interfere with:

```js
aimedKey()
document.elementFromPoint(...)
```

The keyboard remains the hit target.

---

## 72. Word completion with no successful strokes

If:

```js
pendingWordPoints === 0
```

then completion still:

- runs finalization once
- leaves `bankedScore` unchanged
- resets pending to 0
- clears any stored arcs (normally none)
- proceeds to next word

No special UI.

---

## 73. Final successful arc is briefly committed then cleared in the same click

For the final character in word mode, the cleanest consistent sequence is:

```text
LANDED final active arc
→ successful click
→ transfer it to committed ownership
→ add its points to pending
→ word reports completed
→ finalize whole word
→ bank pending total
→ release all committed arcs including the final one
```

This keeps one success path for every LANDED stroke and avoids a separate final-letter special scorer.

---

## 74. No double banking

Critical invariant:

```text
landedLinePoints
```

may enter exactly one of:

```text
wordBankingEnabled == true
→ pendingWordPoints

wordBankingEnabled == false
→ bankedScore
```

Never both.

Then in word mode:

```text
pendingWordPoints
```

is transferred into `bankedScore` exactly once at word completion.

---

## 75. No double ownership of successful arc geometry

A successful arc group is exactly one of:

```text
activeArcGroup
committedWordArcs member
free group
```

Never multiple simultaneously.

This should be treated as an invariant during implementation/testing.

---

## 76. Current words / pool stress test

Current word list maximum length is 6.

At default:

```js
straightLineArcMaxSegments: 32
```

maximum segment elements are:

```text
6 × 32 = 192
```

Only one group's geometry updates continuously.

This should be lightweight.

---

## 77. Fully successful word test

Use a word and successfully LANDED-click every available incoming stroke.

Expected in word mode:

- each successful click adds to pending
- each successful arc remains full white
- visible permanent score stays unchanged during the word
- all stored arcs coexist
- final character completion banks the total once
- score updates once
- every stored arc clears

---

## 78. Cross-word incoming stroke test

Complete one word, wait for next word, then successfully land/click its first letter.

Expected:

- the incoming cross-word arc counts toward the new word
- it becomes the new word's first committed arc
- its points remain pending until that new word completes

This specifically protects current `startLineOnNextWord` behavior.

---

## 79. Initial page-load first-letter test

On fresh page load:

- first shown letter has no incoming arc opportunity
- clicking it cannot add line points
- next target creates the first opportunity

Preserve current initialization behavior.

---

## 80. Mixed success/broken word test

Example sequence:

```text
successful
broken
successful
early-click
successful
```

Expected:

- successful points accumulate in pending
- only successful arcs remain stored
- broken current arc fades normally
- earlier committed arcs remain full brightness
- no earlier pending score is removed
- word completion banks sum of only successful landed strokes

---

## 81. Broken-arc coexistence test

With multiple committed arcs visible:

1. current active stroke breaks
2. broken group turns broken color/fades

Expected:

- committed groups remain white/full brightness
- they do not fade
- they do not change class
- pending score is unchanged

---

## 82. Broken click/reuse race test

1. current active stroke breaks and begins fading
2. user clicks correct key before fade completes
3. next target begins
4. released group is reused later

Expected:

- old fade timer is canceled/generation-invalidated
- no stale callback hides a reused group
- committed groups remain untouched

---

## 83. Early-click test

With earlier committed arcs already visible:

- click current correct target before LANDED

Expected:

- +0 pending points
- no new committed arc
- current active group releases
- earlier arcs remain
- next target begins normally

---

## 84. Wrong-click test

Wrong click while TRACKING / LANDED / BROKEN:

Expected:

- no pending change
- no committed-arc change
- no pool ownership change
- current existing stroke logic remains intact

---

## 85. Repeated-letter test

Use words containing adjacent repeated letters.

Expected:

- each target transition owns an independent active group
- successful repeated-key strokes can each become separate committed arcs
- no DOM geometry overwrites previous arcs
- blue hit flash remains correct
- each landed stroke contributes points once

---

## 86. Focus/pointer-lock test

With earlier committed arcs/pending points:

- interrupt the current stroke

Expected:

- current active attempt follows existing interruption behavior
- earlier committed arcs remain visible
- pending score remains intact
- no word finalization occurs

---

## 87. Aim-lerp toggle test

Same setup.

Expected:

- only active attempt follows current lerp-toggle invalidation/reset behavior
- committed arcs remain
- pending score remains

---

## 88. Word-completion cleanup test

On final correct click:

Expected before next-word timeout fires:

```text
pendingWordPoints == 0
committedWordArcs.length == 0
no arc group from old word remains visible
bankedScore includes the completed word's pending total exactly once
line state is IDLE
```

Then after `nextWordDelayMs`:

- next word appears
- `startLineOnNextWord` starts the normal incoming opportunity
- a clean active group is acquired

---

## 89. Immediate mode regression

Set:

```js
wordBankingEnabled: false
```

Expected:

- LANDED correct clicks update visible score immediately
- successful arcs clear immediately
- no committed successful arcs remain
- `pendingWordPoints` stays 0
- current pre-feature behavior is preserved
- cross-word opportunities remain unchanged

---

## 90. Default mode regression

Leave:

```js
wordBankingEnabled: true
```

Expected:

- successful clicked arcs persist at full brightness
- permanent score waits for word completion
- completed word clears its stored arcs

---

## 91. World-distance regression

Confirm implementation default is the user's new:

```js
straightLineWorldDistance: 500
```

Every active and committed arc must use that shell radius.

No scoring changes.

---

## 92. Box/sphere environment regression

Test multiple committed arcs with both enclosure modes.

Expected:

- all arcs share the one world transform
- all remain stable in 3D
- no new camera/perspective mismatch
- environment behavior is unchanged

---

## 93. Resize regression

Resize with:

- committed arcs visible
- current active arc visible

Expected:

- no arcs disappear
- committed arcs remain frozen in orientation
- active arc remains valid
- no pending score changes

---

## 94. CONFIG pool-resolution regression

Change arc segment resolution before startup/reload.

Expected:

- every arc group gets the configured segment capacity
- group count still derives from maximum word length
- gameplay/score remains unchanged

---

## 95. Performance requirements

Do not introduce:

- per-frame DOM creation
- per-frame updates to committed groups
- separate camera worlds
- canvas snapshots
- historical mouse-path arrays

Normal frame cost should remain approximately:

```text
one active spherical arc update
```

regardless of how many committed arcs are visible.

---

## 96. Project-rules update after implementation

Update:

```text
docs/project_rules.txt
```

Add/replace permanent rules:

- `wordBankingEnabled` controls word-level vs immediate banking
- default is `true`
- the latest line shell default is `straightLineWorldDistance: 500`
- successful LANDED-clicked strokes enter pending word score when word banking is enabled
- pending points retain full precision
- permanent score updates only when the current word completes in word-banking mode
- successful committed arcs remain full normal brightness until word completion
- committed arcs are frozen visual-only 3D geometry
- later broken/early strokes do not remove earlier pending points or arcs
- broken strokes never become committed arcs
- the existing cross-word incoming first-letter opportunity is preserved and belongs to the new word
- initial page-load first target still begins without an incoming stroke
- all arc instances live inside one authoritative world
- multi-arc visuals use independent reusable groups
- only the current active group is updated per rendered movement frame
- group broken styling/fades are isolated from sibling groups
- word completion banks pending points exactly once and clears all current-word committed arcs
- immediate-banking behavior remains available when `wordBankingEnabled` is false

Mark plan `009` implemented only after all regressions pass.

---

## 97. Recommended implementation order

1. Back up the current spherical-arc build.
2. Update the authoritative CONFIG default `straightLineWorldDistance` from 600 to 500.
3. Add `wordBankingEnabled: true` without changing other user defaults.
4. Add `pendingWordPoints`.
5. Derive `maxWordLength` from `words`.
6. Introduce arc-group objects/pool sized to `maxWordLength`.
7. Refactor the current flat segment renderer to render into a supplied arc group.
8. Move broken class from global line layer to group-local state.
9. Move fade timer from global state to group-local timer/generation state.
10. Add `activeArcGroup` ownership.
11. Add `committedWordArcs` ownership.
12. Refactor `beginStraightLineOpportunity()` to acquire/reset only an active group.
13. Refactor `resetArmedAttemptToWaiting()` to preserve committed groups.
14. Refactor `armStraightLineFromFreshInput()` to touch only active group visual state.
15. Refactor `breakStraightLine()` to fade only active group.
16. Keep `landStraightLine()` behavior unchanged except active-group rendering.
17. Add successful-stroke word commit helper.
18. Refactor `consumeStraightLineForCorrectClick()` into stroke-consumption logic that does not need to know word completion yet.
19. Preserve full-precision pending score.
20. Modify `fireAtCrosshair()` sequencing so word completion finalization occurs after `pressLetter()` returns.
21. Add completed-word bank/clear helper.
22. Preserve `startLineOnNextWord` cross-word opportunity behavior.
23. Ensure final successful stroke enters pending before finalization.
24. Audit final click for double banking.
25. Refactor current/global reset helpers into active-attempt reset vs global line-system reset.
26. Make straight-line disable clear pending/current-word line visuals without changing permanent score.
27. Refactor `applyConfig()` so it does not destructively erase committed arcs during normal style reapplication.
28. Update resize handling if committed groups require rerender from stored orientations.
29. Test fully successful word.
30. Test incoming first-letter cross-word stroke ownership.
31. Test initial page-load first target.
32. Test mixed successful/broken/early strokes.
33. Test broken fade alongside committed arcs.
34. Test stale fade timer/group reuse.
35. Test repeated letters.
36. Test wrong clicks.
37. Test focus/pointer-lock interruption.
38. Test aim-lerp toggle.
39. Test word completion cleanup before next-word callback.
40. Test `wordBankingEnabled: false` compatibility.
41. Test default `true` behavior.
42. Test max-length current word pool capacity.
43. Test box and sphere environments.
44. Test resize.
45. Run performance check.
46. Update project rules.
47. Mark plan implemented.

---

## 98. Acceptance criteria

Implementation is complete only when all are true:

- `wordBankingEnabled` exists and defaults to `true`
- `straightLineWorldDistance` uses the user's latest default of `500`
- no other latest user CONFIG defaults change
- current stroke gameplay semantics are unchanged
- current spherical arc math is unchanged
- successful LANDED-clicked strokes enter `pendingWordPoints` in word mode
- pending points remain full precision
- visible permanent score does not update per successful intermediate letter in word mode
- successful clicked arcs remain visible at full configured brightness
- multiple successful arcs coexist independently in the same 3D world
- new live arcs never overwrite committed arcs
- committed arcs never move during ordinary aim movement
- committed arcs cannot score twice
- only the active arc receives continuous geometry updates
- broken active arcs can fade without changing committed arcs
- accepted correct click cancels/releases an unfinished broken fade before the group is reused
- stale visual callbacks cannot hide reused groups
- later broken strokes do not remove earlier pending points
- later early clicks do not remove earlier pending points
- wrong clicks do not alter word banking state
- the final successful stroke is included in pending score before word finalization
- completed word transfers `pendingWordPoints` to `bankedScore` exactly once
- completed word clears all of its committed arcs before the next word appears
- pending score resets to zero at word completion
- existing cross-word first-letter opportunity remains intact
- cross-word first-letter stroke belongs to the new word's pending score/arcs
- initial page-load first target still has no incoming stroke
- repeated letters remain correct
- focus/lerp interruptions affect only the current active attempt, not earlier committed word arcs
- `wordBankingEnabled: false` preserves current immediate banking behavior
- pool capacity is derived from word length rather than hardcoded
- current word bank's maximum six-letter words are supported with six groups / up to 192 segments
- all arc groups remain inside the one authoritative `#world`
- no per-frame DOM creation is introduced
- no pending-score UI or other new design treatment is introduced
- version remains `0.0.2` unless explicitly changed later
