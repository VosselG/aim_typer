# 023 — Aim line tick sound (procedural audio)

**Status:** implemented in `0.6.0`; tick rules revised in `0.6.1` (section 14: baseline rule removed, 0.5° spacing) `0.6.2` (section 15: tick timing rewritten, which supersedes the per-sample cap and stagger), `0.6.3` (section 16: tick rate follows line speed; spacing 1.5°, min gap 10 ms, tick at line start), and `0.6.4` (section 17: reveal tick instead of a burst, smoothed audio clock). Tick timing was replaced by plan 024 in 0.6.5. See the verification notes at the end.
**Current project version:** `0.6.4`.
**Implementation version:** `0.6.0` — new feature (sound), so a minor bump per `AGENTS.md`.
**Builds on:** `0.5.1` (plan 022). No overlap with plan 022's overlay-text and wall-grid work.
**Source idea:** the last entry in `docs/ideas.txt` (repeating clicking sound while a straight line is created).

---

## 1. Goal

Make one requested change, and nothing else:

- While a visible aim line is being drawn, play a short mechanical tick every fixed amount of line length. The tick rate follows how fast the line grows, so a fast flick gives a quick burst of ticks, a slow drag gives sparse ticks, and stopping gives silence.

The sound is generated in code with the Web Audio API. No audio files, libraries, or build steps.

The design intent stays the same as the rest of the project: tactile feedback, no judgement. The sound carries no score, grade, or pass/fail meaning of its own beyond what the line already shows.

---

## 2. Scope

**In scope:** ticks while the active (current, visible) aim line grows during TRACKING.

**Out of scope, listed so they are not added by accident:**

- Ticking during word-bank consumption (the 30°/s eating). Natural follow-up, needs its own request.
- A landing "thunk", a break sound, a click/hit sound, or any other sound.
- Music, ambience, or any non-line sound.
- A runtime setter such as `setAimTyperSound(...)`. Config-only, like the flick debug readout.
- Per-key pitch, pitch rising with line length, or any speed-judging audio.
- Any change to line logic, scoring, gate decisions, banking, outlines, or timing.

---

## 3. Source-of-truth audit (against the committed code)

- The visible line is drawn by `renderStraightLineArc(false)`. During TRACKING it is reached through `renderActiveLineIfAllowed()` (called from `sampleRenderedAim()` at the end of every meaningful TRACKING sample, and from `landStraightLine()`), and once directly from `evaluateRawFlickGateAtTargetEntry()` when a hidden candidate first becomes visible at target entry.
- `renderActiveLineIfAllowed()` returns early unless `rawFlickGateVisible()` and `hasStraightLineGeometry()` are both true, so every call that reaches the render is already a visible line. It sets `lineRawWasVisible = true`.
- The line grows by updating `lineEndYaw` / `lineEndPitch` until `lineArrivalLocked` becomes true. From then on the end is fixed at the target key's resting edge. The start (`lineStartYaw` / `lineStartPitch`) is fixed for the stroke.
- The line is straight in rendered yaw/pitch space (project rules, "STRAIGHT-LINE BANKING"). Its angular length is therefore `Math.hypot(lineEndYaw - lineStartYaw, lineEndPitch - lineStartPitch)` in degrees, the same space `currentLineDistance` is measured in.
- Broken lines render through `renderStraightLineArc(showBroken)` followed by `hideStraightLineVisual(...)`, not through `renderActiveLineIfAllowed()`. Committed lines and consumption go through other functions. None of those paths will tick.
- Per-attempt state is reset in `resetStraightLineData()` (called from `beginStraightLineOpportunity()` and `resetStraightLineToIdle()`), which is where new tick state must reset.
- The first user gesture is the `mousedown` handler. It already runs `scene.requestPointerLock()` on the first click, so it is the right place to create or resume the audio context.
- There is currently no audio code, no `AudioContext` reference, and no sound config.

---

## 4. Behavior

### 4.1 What triggers a tick

Ticks are driven by the **drawn line's angular length**, not by time and not by raw mouse input.

```js
const lineLength = Math.hypot(lineEndYaw - lineStartYaw, lineEndPitch - lineStartPitch);
const ticksDue = Math.floor(lineLength / soundTickSpacingDegrees);
const newTicks = ticksDue - lineTicksPlayed;
```

- A tick is due for each full `soundTickSpacingDegrees` of drawn line.
- The line only grows during a stroke, so `ticksDue` never decreases. The count is still clamped to `>= 0` for safety.
- Using the drawn length means the sound matches what the eye sees, uses post-lerp rendered motion (smooth cadence, not raw mouse jitter), and stops exactly when the line reaches the target key's edge (`lineArrivalLocked`).
- The tick count follows the drawn line, not `currentLineDistance`, so the short-link seeding and edge-based start geometry stay consistent with the visible line.

### 4.2 When ticking is allowed

- Only after the line is **visible** (the raw flick gate has passed its running check, or the final target-entry check). Hidden candidate strokes must stay silent, otherwise the sound would reveal strokes that never became visible.
- Only for the active, current line while its state is TRACKING or the landing render in `landStraightLine()`.
- Never for BROKEN lines or their fade, committed lines, or consumption.
- Never when `soundEnabled` is false, `straightLineEnabled` is false, or audio is unavailable.

### 4.3 First-visible baseline (no catch-up burst) — SUPERSEDED in 0.6.1, see section 14

When a line first becomes visible it may already be several degrees long. The first visible render sets `lineTicksPlayed = ticksDue` without playing anything, so ticking starts from the moment the line appears. This avoids a sudden burst of ticks and avoids replaying a hidden phase.

A consequence: a hidden candidate that first becomes visible at target entry (single long jump) is silent for the whole line. That is accepted; see open decision 11.1.

### 4.4 Cap per sample — SUPERSEDED in 0.6.2, see section 15

One rendered sample can cover a lot of line at high speed. At most `soundTickMaxPerSample` ticks are played per call. Any extra due ticks are dropped, not queued:

```js
lineTicksPlayed = ticksDue;               // always catch the counter up
const toPlay = Math.min(newTicks, max);   // but only play up to the cap
```

This bounds audio node creation per frame and avoids a buzz or a backlog after a fast flick.

When more than one tick plays in a sample, they are staggered by `soundTickStaggerMs` in the audio timeline so they sound as separate clicks, not one louder click.

### 4.5 Reset

`lineTicksPlayed` (and, in 0.6.0 only, the "baseline set" flag) reset in `resetStraightLineData()`, so every new opportunity starts clean. No timers are involved, so there are no stale callbacks to guard.

---

## 5. Sound synthesis

All synthesis lives in a small block of functions in `script.js` near the confetti/score code. No new files.

### 5.1 Audio context (lazy, gesture-created)

```js
let audioContext = null;
let audioMasterGain = null;
let audioTickNoise = null;
let audioUnavailable = false;
```

`ensureAudio()`:

- returns `null` immediately if `audioUnavailable` is true or `CONFIG.soundEnabled` is false;
- creates the context once: `new (window.AudioContext || window.webkitAudioContext)()` inside `try/catch`; on failure set `audioUnavailable = true` and return `null`;
- creates one master `GainNode` connected to `audioContext.destination`;
- builds one reusable mono noise `AudioBuffer` (about 60 ms of white noise), once, at creation. Never rebuilt per tick;
- if `audioContext.state === "suspended"`, calls `audioContext.resume()` (ignore the returned promise rejection).

`ensureAudio()` is called from the `mousedown` handler **before** the pointer-lock early return, so the first click that starts play satisfies the browser autoplay rule. It is also called lazily at the top of the tick function in case the context was created while suspended.

If audio cannot be created (no API, blocked, error), the game runs exactly as it does today with no errors and no retries.

### 5.2 One tick

`playAimLineTick(offsetSeconds)`:

1. Build a one-shot chain: `AudioBufferSourceNode` (the shared noise buffer) → `BiquadFilterNode` (`bandpass`) → `GainNode` (envelope) → master gain.
2. Filter frequency = `soundTickPitchHz` multiplied by a random factor in `[1 - soundTickPitchVariation, 1 + soundTickPitchVariation]`, so repeated ticks vary slightly and sound like moving parts, not a looped sample. Fixed `Q` constant (about 4).
3. Envelope: start at `soundVolume * (1 ± small random)`, then `exponentialRampToValueAtTime(0.0001, start + soundTickDecayMs / 1000)`.
4. `source.start(start)` and `source.stop(start + decay + 0.01)`. Disconnect on `onended` so nodes can be collected.
5. `start = audioContext.currentTime + offsetSeconds`.

Nodes are created only when a tick plays. No nodes are created in animation frames that do not tick.

### 5.3 Where it is called

`playAimLineTicks()` is called right after a visible, non-broken active-line render:

1. At the end of `renderActiveLineIfAllowed()`, after `lineRawWasVisible = true` and the render.
2. In `evaluateRawFlickGateAtTargetEntry()` right after its direct `renderStraightLineArc(false)` / `lineRawWasVisible = true` path.

Both calls reach the same function, which computes the length, applies the baseline/cap rules, and plays. It does not read or modify gate state, line state, score, or timing. If `playAimLineTicks()` were removed, gameplay would be identical.

---

## 6. CONFIG

Add to `CONFIG`, grouped together (placement: after the aim-line `straightLine*` values):

```js
soundEnabled: true,            // true/false. Master toggle for all procedural sound.
soundVolume: 0.25,             // 0-1. Peak loudness of one tick.
soundTickSpacingDegrees: 2,    // degrees of drawn aim line per tick. Smaller = faster ticking.
soundTickPitchHz: 2400,        // Hz. Center frequency of the click (bandpass).
soundTickPitchVariation: 0.12, // 0-1. Random +/- spread so ticks do not sound identical.
soundTickDecayMs: 22,          // ms. How quickly one tick fades out.
soundTickMaxPerSample: 3,      // max ticks played from one rendered sample.
soundTickStaggerMs: 12,        // ms. Gap between ticks that play from the same sample.
```

Validation (read at tick time so values can be edited live in DevTools):

- `soundEnabled`: truthy check like other toggles.
- `soundVolume`: `clamp(Number(...) || 0, 0, 1)`.
- `soundTickSpacingDegrees`: `positiveNumber(value, 2, 0.1)` (never zero, to avoid division by zero or an endless loop).
- `soundTickPitchHz`: `positiveNumber(value, 2400, 100)`.
- `soundTickPitchVariation`: `clamp(Number(...) || 0, 0, 0.9)`.
- `soundTickDecayMs`: `positiveNumber(value, 22, 2)`.
- `soundTickMaxPerSample`: `boundedInteger(value, 3, 1, 8)`.
- `soundTickStaggerMs`: `positiveNumber(value, 12, 1)`.

Defaults are starting points and must be tuned by ear (see risks).

---

## 7. State changes

Added:

```js
let audioContext = null;
let audioMasterGain = null;
let audioTickNoise = null;
let audioUnavailable = false;
let lineTicksPlayed = 0;
let lineTicksBaselineSet = false;
```

`resetStraightLineData()` additionally sets `lineTicksPlayed = 0` and `lineTicksBaselineSet = false`.

Nothing else is touched. `breakStraightLine()`, `landStraightLine()`, `consumeStraightLineForCorrectClick()`, `setAimTyperStraightLine()`, and the interruption handlers keep their current behavior. They already reach `resetStraightLineData()` on the next opportunity, which resets the tick state.

---

## 8. Documentation and version

### 8.1 `docs/project_rules.txt`

At implementation, add a new section after `SCORE COUNTER` (or after `FONT`), plain and short:

```text
AIM LINE TICK SOUND
-------------------
- While the current visible aim line is being drawn, a short mechanical tick plays for every `soundTickSpacingDegrees` of drawn line length. The tick rate follows line growth, not elapsed time.
- Sound is generated procedurally with the Web Audio API. No audio files, libraries, or assets.
- Ticks only play for the active line while it is visible. Hidden candidates, broken lines, committed lines, and consumption are silent.
- The first visible render sets a baseline with no catch-up burst. At most `soundTickMaxPerSample` ticks play from one rendered sample.
- The audio context is created or resumed on the first user click. If audio is unavailable, the game runs unchanged and silently.
- Sound never affects scoring, gate decisions, line state, or timing, and carries no judgement.
- `soundEnabled`, `soundVolume`, `soundTickSpacingDegrees`, `soundTickPitchHz`, `soundTickPitchVariation`, `soundTickDecayMs`, `soundTickMaxPerSample`, and `soundTickStaggerMs` are CONFIG values and are read at tick time.
```

Also update the project identity bullet only if needed: "pure HTML, CSS, and JavaScript" still holds, since the Web Audio API is built-in JavaScript.

### 8.2 Other docs

- `docs/ideas.txt`: do not edit. The idea entry stays as the user wrote it.
- This plan is marked implemented, with a short verification note, when the work is done.

### 8.3 Version

`info.txt` moves from `0.5.1` to `0.6.0` at implementation. This plan file is documentation-only and does not change it.

---

## 9. Implementation steps

1. **Config.** Add the eight `sound*` values to `CONFIG`.
2. **Audio block.** Add the state variables, `ensureAudio()`, `playAimLineTick()`, and `playAimLineTicks()` with the validation from section 6.
3. **Reset.** Reset `lineTicksPlayed` / `lineTicksBaselineSet` in `resetStraightLineData()`.
4. **Hooks.** Call `playAimLineTicks()` at the end of `renderActiveLineIfAllowed()` (after the render) and after the direct render in `evaluateRawFlickGateAtTargetEntry()`.
5. **Unlock.** Call `ensureAudio()` at the top of the `mousedown` handler, before the pointer-lock early return.
6. **Docs and version.** Add the rules section, bump `info.txt` to `0.6.0`, mark this plan implemented.
7. **Verify** per section 10.

No other functions change.

---

## 10. Test plan

### 10.1 Static

- `node --check script.js` passes.
- The eight `sound*` config keys exist; no audio file references or `<audio>` elements anywhere.
- `info.txt` reads `0.6.0` after implementation.

### 10.2 Headless page checks (stubbed audio)

Inject a fake `AudioContext` before the page script that counts created sources, filters, and gains, and records `resume()` calls. Then confirm:

- no console or runtime errors on load, with real audio and with the stub;
- on load no `AudioContext` is created (lazy);
- the first `mousedown` creates it once and calls `resume()` when suspended;
- with `soundEnabled: false`, no context and no nodes are ever created;
- with `window.AudioContext` removed, the game loads and plays with no errors and `audioUnavailable` becomes true after one attempt (no repeated retries).

### 10.3 Tick-count tests (synthetic line growth)

Call the tick function with set line geometry, spacing `2`:

| Visible line length grows | Expected ticks |
| --- | --- |
| first visible at 5° (baseline) | 0 (silent) |
| then to 9° | 2 (ticks at 6° and 8°) |
| then to 9.5° | 0 |
| then to 20° | capped at `soundTickMaxPerSample` (3), counter caught up |
| grows again from 20° to 22° | 1 |

Also confirm:

- a hidden candidate (gate not passed) plays 0 ticks, however long it grows;
- after `lineArrivalLocked`, length stops growing so ticks stop;
- BROKEN, committed, and consumption renders play 0 ticks;
- `resetStraightLineData()` returns the counters to zero, so the next stroke baselines again;
- spacing `0`, negative, `NaN`, or a string falls back to the validated minimum, with no division by zero or loop;
- staggered ticks from one sample are scheduled `soundTickStaggerMs` apart on the audio timeline.

### 10.4 Isolation checks

Run the same synthetic stroke sequences with sound on and off and confirm that gate decisions, line states, banked points, outlines, and timing are identical. Removing the two hook calls must leave gameplay unchanged.

### 10.5 Regression

- Landing, breaking, same-key stays, short-link seeding, perfect stacking, outlines, consumption, and the score beat behave as before.
- No DOM nodes are created by the sound code.
- No per-frame audio node creation when no tick is due.

### 10.6 Manual play in Firefox

Headless checks cannot judge sound. Listen for:

1. A single neighbor hop gives a few distinct, countable ticks.
2. A long flick sounds like a fast ratchet, not a harsh buzz. If it buzzes, raise `soundTickSpacingDegrees` or lower `soundTickMaxPerSample`.
3. A slow drag gives slow, sparse ticks; stopping mid-line is silent.
4. Nothing plays for strokes whose line never appears, for broken lines, or during consumption.
5. The first click that starts play does not need a second click for sound to work.
6. Volume is comfortable and the click does not clip when several play close together.
7. Tuning: pitch, decay, and variation until it feels mechanical, not like a beep.

---

## 11. Risks and open decisions

1. **Silent single long jump.** (0.6.0 only.) Resolved in 0.6.1: the baseline rule is gone, so a line that first becomes visible at target entry ticks up to the per-sample cap.
2. **Buzz at flick speed.** At several hundred degrees per second, 2° spacing is still dozens of ticks per second. The cap and tuning help, but the right spacing is found by ear. Defaults are a starting guess.
3. **Browser audio policy.** Audio can only start after a user gesture. The first click handles this. If a browser still blocks it, the game stays silent with no error.
4. **Latency.** Web Audio is low latency, but ticks are scheduled from rendered frames, so they are at most about one frame behind the visible line.
5. **Default on.** `soundEnabled` defaults to `true` because sound is the requested feature. It is one line to change if the user prefers off by default.
6. **Consumption ticking is not included.** It would pair naturally with the fixed 30°/s eating (a steady ratchet) but is a separate request.
7. **Rules are silent on audio.** This plan adds a rules section; sound stays within the "pure HTML, CSS, JavaScript, no dependencies" identity because it uses the built-in Web Audio API with no assets.
8. **Noise-only click may sound thin.** If tuning shows it, a tiny low sine "body" can be added later; not part of this plan.

---

## 12. Approval checklist

- [ ] Ticks are driven by drawn aim-line length, not time or raw input.
- [ ] Only the active, visible, non-broken line ticks; hidden, broken, committed, and consumption renders are silent.
- [ ] ~~First visible render sets a baseline with no catch-up burst.~~ Replaced in 0.6.1: the first visible render ticks too, limited by the per-sample cap.
- [ ] Per-sample cap and stagger are in place.
- [ ] Sound is procedural (Web Audio API), with no audio files or dependencies.
- [ ] Audio context is created or resumed on the first click; unavailable audio fails silently.
- [ ] All tuning values are CONFIG values read at tick time.
- [ ] Sound has no effect on scoring, gate decisions, line state, or timing.
- [ ] Rules section, plan status, and version `0.6.0` are updated at implementation.
- [ ] Consumption ticking and other sounds are explicitly out of scope.

---

## 13. Verification note (implemented in 0.6.0)

- `node --check script.js` passes.
- Headless, served over local HTTP with a counting stub `AudioContext` installed after load:
  - no console errors on load; no `AudioContext` created on load;
  - first `mousedown` creates one context and calls `resume()` once; a second click creates no new context;
  - blocked `AudioContext` (constructor throws) is attempted once, sets `audioUnavailable`, and never retries; no errors;
  - tick counts match the section 10.3 table (baseline 0, then 2, 0, capped 3, then 1);
  - stagger between same-sample ticks is 12 ms;
  - hidden candidates, BROKEN lines, and resets play 0 ticks; the counter resets with `resetStraightLineData()`;
  - spacing `0`, negative, `NaN`, and a string fall back without error or endless loop;
  - `soundEnabled: false` creates no nodes.
- Not run: the full gameplay isolation sequence (section 10.4) and the full regression pass (section 10.5). Ticks were checked at the tick-function level, not through a scripted play-through.
- Not verified: how the sound feels. That is the manual Firefox listening check in section 10.6.

---

## 14. Revision in 0.6.1 — irregular ticking fix

**Finding.** Playtesting `0.6.0` produced ticks only sometimes, at an irregular rate. Measuring the real key geometry (1280x800 viewport) showed neighboring keys are about 7° apart center to center but only about 0.4–0.8° apart edge to edge, both sideways and up/down. The aim line is drawn from the departure key's edge to the target key's edge, so a neighbor hop is a line of roughly 0.6°. With 2° spacing it can never reach a tick. A hop skipping one key is about 8° and gives at most 4 ticks. Medium lines also lost most of their ticks to the first-visible baseline rule, because the line is already partly drawn when the flick gate lets it appear.

**Changes (these supersede sections 4.3 and the 2° default):**

- `soundTickSpacingDegrees` default `2` → `0.5` (validation fallback `0.5`, minimum `0.1`). A neighbor hop now gives one tick; longer lines give proportionally more.
- The first-visible baseline is removed. `lineTicksBaselineSet` no longer exists. The first visible render ticks like any other, and the existing `soundTickMaxPerSample` cap (default 3) prevents a burst from a line that appears already long.
- Everything else is unchanged: hidden, broken, committed, and consumption renders stay silent, and the cap and stagger are as before.

**Known tradeoff.** At 0.5° spacing a long flick across the keyboard asks for far more ticks than the cap allows, so the per-sample cap, not the spacing, sets the rate there. If it buzzes, raise `soundTickSpacingDegrees` or lower `soundTickMaxPerSample`; tune by ear in Firefox.

**New tick-count table (spacing `0.5`, cap `3`):**

| Visible line length | Expected ticks |
| --- | --- |
| first visible at 0.6° | 1 |
| first visible at 5° | 3 (10 due, capped) |
| then to 5.3° | 0 |
| then to 6.2° | 2 |
| grows to 20° | capped at 3, counter caught up |

**Verification (0.6.1).** `node --check script.js` passes. On the real page served over local HTTP with a counting stub `AudioContext` (spacing `0.5`, cap `3`): 0.6° neighbor hop gives 1 tick; first visible at 5° gives 3 (capped, 12 ms stagger); 5.3° gives 0; 6.2° gives 2; 20° gives 3 (capped); 20.4° gives 0; 21° gives 2; a reset stroke at 0.4° gives 0; `soundEnabled: false`, BROKEN state, and missing geometry give 0; spacing `0` falls back without error. `lineTicksBaselineSet` no longer exists. Not run: scripted full-play isolation and regression passes. Not verified: how it sounds; that is the Firefox listening check in section 10.6.

---

## 15. Revision in 0.6.2 — tick timing

**Finding.** With aim lerp on, the drawn line grows in exponentially shrinking steps, one per animation frame. A simulation of the real lerp (strength 0.075) with the 0.6.1 logic showed uneven rattles (2–3 ticks in a frame, gaps alternating 12 ms and 4.7 ms), ticks out of order (a 3-tick frame spans 24 ms, longer than a 16.7 ms frame, giving gaps of −7 ms), and a stuttering tail. The cause was firing whole-frame clumps of ticks with a fixed stagger, not raw mouse input: the tick code only reads the rendered line.

**Changes (supersede sections 4.4 and the cap/stagger settings in section 6):**

- `soundTickMaxPerSample` and `soundTickStaggerMs` are removed. `soundTickMinGapMs` (default `20`) is added.
- `playAimLineTicks()` remembers the line length and time of the previous render (`lineTickLastLength`, `lineTickLastTime`, reset in `resetStraightLineData()`). Each due tick is placed where the line crossed its spacing mark between the two renders, inside the frame, so ticks keep their real spacing and always play in order. This costs one frame of latency (about 17 ms at 60 Hz).
- `audioNextTickTime` enforces the minimum gap between consecutive ticks. It sets the fastest ratchet rate (50 per second at the default).
- A tick that would start more than `SOUND_TICK_MAX_LOOKAHEAD_SECONDS` (0.08 s) after now is dropped, never queued. Dropped ticks still count as played, so no backlog builds after a fast flick.
- Unchanged: ticks follow the drawn line length, only the visible active line ticks, and sound never touches gate, line state, scoring, or timing.

**Known tradeoff.** The slowing tail is inherent to length-based ticking while the camera eases, so the gaps still stretch as the lerp settles. They now stretch smoothly instead of stuttering. If the tail feels too long, a larger `aimLerpStrength` shortens it; that is a separate tuning decision.

**Verification (0.6.2).** `node --check script.js` passes. On the real page served over local HTTP, with a fake clock, a counting stub `AudioContext`, and the real lerp formula driving `playAimLineTicks()`:

| Case | Ticks | Order | Gaps |
| --- | --- | --- | --- |
| 60 Hz, 0.6° line | 1 | in order | n/a |
| 60 Hz, 8° / 80 ms | 15 | in order | 20 ms, then 21 → 28 → 33 → 39 → 48 → 62 → 87 → 148 ms tail |
| 60 Hz, 20° / 100 ms | 29 | in order | 20 ms steady, then tail 31 → 62 → 87 → 148 ms |
| 144 Hz, 20° / 100 ms | 26 | in order | 20 ms steady |
| 60 Hz, 50° / 150 ms | 40 | in order | 20 ms steady |
| 240 Hz, 50° / 150 ms | 20 | in order | 20 ms steady |

BROKEN state and `soundEnabled: false` give 0 ticks. Not run: scripted full-play isolation and regression passes. Not verified: how it sounds; that is the Firefox listening check in section 10.6.

---

## 16. Revision in 0.6.3 — tick rate follows line speed

**Finding.** After 0.6.2 the ticks were too uniform. With 0.5° spacing, almost every real flick asked for more ticks per second than the 20 ms minimum gap allowed (a 60°/s line already wants 120 ticks/s), so the gap floor, not the line speed, set the rhythm.

**Intent (from the user).** A faster flick gives a more frequent tick; a slower movement gives a less frequent tick. The rate must track line speed.

**Changes:**

- `soundTickSpacingDegrees` default `0.5` → `1.5`, so typical flick speeds stay well under the rate ceiling and the rate is simply line speed divided by spacing.
- `soundTickMinGapMs` default `20` → `10`. It is now only a safety ceiling (100 ticks/s) that only very fast flicks reach.
- Tick 1 plays at line length 0, the moment the line first appears; later ticks follow every spacing. Without this, raising the spacing would make neighbor-key lines (about 0.6° edge to edge) silent again. Ticks due = `floor(length / spacing) + 1`.
- Unchanged: ticks are placed where the line crossed each mark inside the frame, the 80 ms lookahead drop, ordering, and the visibility rules (only the active, visible line ticks).

**Note.** Slow drags that fail the raw flick gate never show a line, so they stay silent by design. A slow movement that does pass the gate ticks slowly.

**Verification (0.6.3).** `node --check script.js` passes. On the real page served over local HTTP, with a fake clock, a counting stub `AudioContext`, and the real lerp formula, constant-speed line growth at 60 Hz:

| Line speed | Ticks per second | Ideal (speed / 1.5°) |
| --- | --- | --- |
| 10°/s | 6.5 | 6.7 |
| 30°/s | 19.7 | 20.0 |
| 60°/s | 39.3 | 40.0 |
| 120°/s | 78.7 | 80.0 |
| 240°/s | 98.8 | 160 (ceiling 100) |
| 500°/s | 99.1 | 333 (ceiling 100) |

A 0.6° neighbor line gives 1 tick. A 20° lerped flick (peak about 64°/s) gives 14 ticks, in order, with gaps of 26, 21, 22, 24, 27, 31, 37, 44, 56, 76, 120, 296 ms: it ticks quickest at peak speed and slows smoothly as the camera eases to a stop. BROKEN state gives 0 ticks. Not run: scripted full-play isolation and regression passes. Not verified: how it sounds; that is the Firefox listening check in section 10.6.

---

## 17. Revision in 0.6.4 — reveal tick and smoothed audio clock

**Finding.** The earlier simulations assumed the line is visible from length 0, which is not how play works. A test through the real input pipeline (synthetic mouse events into the real `mousemove` handler, the real lerp loop, the real flick gate, and the real aim-line state machine, with a counting stub `AudioContext`) showed:

- The line only becomes visible once the raw flick gate lets it, which was 86–200 ms into the flick, already 1.6–3.9° long. The 0.6.3 code then fired every due tick at once, 10 ms apart: a machine-gun burst the instant the line pops in, for length the player never saw grow.
- The lerp tail keeps the line growing for roughly 400 ms after the hand stops, so ticks keep going with gaps stretching from 10 ms to about 75 ms. That follows the line speed as intended, and was left unchanged.
- A stroke that breaks right after appearing leaves a single lone tick.
- Not visible to the fake-clock tests: real `AudioContext.currentTime` advances in audio-block steps (often 10–20 ms). Scheduling ticks relative to it makes evenly spaced ticks land unevenly.

**Changes:**

- On the first render of a visible line (`lineTickLastTime === 0`), exactly one tick plays and `lineTicksPlayed` is set so the length that appeared with the line is not replayed. Ticking continues from the drawn length. This reverts the 0.6.1 "no baseline" rule and keeps a reveal tick, so short neighbor-key lines still click once.
- `audioClockNow()` replaces `audioContext.currentTime` for scheduling. It follows `performance.now()` plus an offset locked to the freshest audio time seen, and adds `SOUND_TICK_LEAD_SECONDS` (10 ms) of headroom so a tick is never scheduled in the audio past.
- Unchanged: spacing 1.5°, 10 ms ceiling, 80 ms lookahead drop, ordering, and the visibility rules.

**Verification (0.6.4).** `node --check script.js` passes. Real-pipeline test over local HTTP, rAF driven at about 60 Hz, aim lerp on, audio stub whose `currentTime` is quantized to 20 ms:

| Flick | Reveal | Ticks | Gaps (ms) |
| --- | --- | --- | --- |
| r→i, 31.6° in 60 ms | at 87 ms, 3.9° long, 1 tick | 15 | 25, 16, 19, 20, 21, 20, 26, 22, 26, 33, 33, 44, 55, 75 |
| i→v, 23° in 120 ms | at 120 ms, 1.6° long, 1 tick | 9 | 35, 23, 26, 30, 32, 40, 49, 64 |
| v→e, 24° in 90 ms | at 118 ms, 2.5° long, 1 tick | 9 | 24, 21, 24, 27, 31, 34, 43, 52 |
| e→r, 6° in 60 ms | at 184 ms, 0.4° long, 1 tick | 1 | n/a |

Gaps rise smoothly with no burst at the start. Not run: the isolation and regression passes. Not verified: how it sounds in a real browser; that is the Firefox listening check in section 10.6.
