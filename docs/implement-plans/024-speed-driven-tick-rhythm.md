# 024 — Speed-driven tick rhythm

**Status:** implemented by Haiku in `0.6.5` and reviewed by Claude (read-only). Open: the 1.4x smoothness rule in sections 8.2 and 8.3 failed by 2–5% and is an arbitrary threshold written by Claude, not a proven requirement; the Firefox listening check decides. See the verification section at the end.
**Current project version:** `0.6.5`.
**Implementation version:** `0.6.5` — fix to the irregular tick rhythm. (If the user prefers a minor bump for a behavior change, use `0.7.0`.)
**Builds on:** plan 023 (aim line tick sound), as revised through `0.6.4`. This plan replaces the tick-timing logic in `playAimLineTicks()` and nothing else.

---

## 1. Goal

Make the aim-line ticks sound like one smooth mechanical ratchet:

- A faster line gives more frequent ticks. A slower line gives less frequent ticks. This is the user's requirement and must stay true.
- The ticks must sound **regular**. Right now they sound irregular, both at the start of a flick and in the slow tail after it.
- Nothing else about the sound changes: same click, same visibility rules, no effect on gameplay.

---

## 2. Why the current approach sounds irregular

Today a tick is fired every time the drawn line grows by `soundTickSpacingDegrees`. That is distance-driven, and the line is drawn from the lerped camera, which moves in an exponentially shrinking step each animation frame. Measured through the real input pipeline (2026-10-30, 60 Hz, aim lerp on):

- Each frame's growth is converted to a whole number of ticks. When the growth per frame is about one spacing, ticks land 1, 1, 0, 1, 1, 0 per frame, so the gaps jump around even though the average rate is right.
- Around a 31° flick the gaps run 25, 16, 19, 20, 21, 20, 26, 22, 26, 33, 33, 44, 55, 75 ms. Individual gaps wobble up and down instead of changing smoothly.
- At the fast start of a flick the rate reaches 50–100 ticks per second. That blurs into a buzz, not distinct clicks.
- The tail keeps ticking for about 400 ms after the hand has stopped, with gaps stretching to 75 ms and beyond. It sounds like a dying engine.

The cause is quantizing a smooth quantity (line speed) into whole-frame tick counts. The fix is to stop firing ticks from distance crossings and instead run a **rate-driven ticker**: measure line speed, smooth it, turn it into a tick rate, and advance a phase by that rate in real time. A phase accumulator produces evenly spaced ticks at any instantaneous rate, and the rate changes smoothly because the speed is smoothed.

---

## 3. Source-of-truth audit (current code, `0.6.4`)

Names Haiku will find in `script.js`:

- `CONFIG`: `soundEnabled`, `soundVolume`, `soundTickSpacingDegrees` (1.5), `soundTickPitchHz`, `soundTickPitchVariation`, `soundTickDecayMs`, `soundTickMinGapMs` (10).
- State: `lineTicksPlayed`, `lineTickLastLength`, `lineTickLastTime` (all reset in `resetStraightLineData()`), and the audio state `audioContext`, `audioMasterGain`, `audioTickNoise`, `audioUnavailable`, `audioNextTickTime`, `audioClockOffset`.
- Constants: `SOUND_TICK_FILTER_Q`, `SOUND_TICK_LEVEL_JITTER`, `SOUND_TICK_NOISE_SECONDS`, `SOUND_TICK_MAX_LOOKAHEAD_SECONDS` (0.08), `SOUND_TICK_LEAD_SECONDS` (0.01).
- Functions: `ensureAudio()`, `audioClockNow()`, `playAimLineTick(startTime)`, `playAimLineTicks()`.
- Hooks: `playAimLineTicks()` is called at the end of `renderActiveLineIfAllowed()` and once inside `evaluateRawFlickGateAtTargetEntry()` after its direct render. Do not move or add hooks.
- Line length is `Math.hypot(lineEndYaw - lineStartYaw, lineEndPitch - lineStartPitch)` (degrees). This is already the drawn aim line, so it stays the input. Do not change what is measured.
- `audioClockNow()`, `playAimLineTick()`, `ensureAudio()`, the click synthesis, and the `mousedown` unlock stay exactly as they are.

Only `playAimLineTicks()`, its state variables, the CONFIG sound-rhythm values, the reset, and the docs change.

---

## 4. New behavior

`playAimLineTicks()` is called once per render of a **visible** active line, with the same guards as today (sound enabled, straight line enabled, state TRACKING or LANDED, geometry present). Everything below happens inside it.

### 4.1 Reveal tick

The first call for a stroke (`lineTickLastTime === 0`) plays exactly **one** tick, records the length and time, sets the speed estimate to "unset" (`-1`) and phase to `0`, and returns. This keeps short neighbor-key lines (about 0.6° long) clicking once. It never replays the length that appeared with the line.

### 4.2 Line speed

On every later call:

```js
const dtMs = clamp(now - lineTickLastTime, 4, 50);
const growth = Math.max(0, lineLength - lineTickLastLength);
const rawSpeed = growth / (dtMs / 1000);          // degrees per second of drawn line
```

Update `lineTickLastLength` and `lineTickLastTime` every call, including calls that play nothing.

### 4.3 Smoothed speed

```js
if (lineTickSpeed < 0) {
  lineTickSpeed = rawSpeed;                        // first measurement, no smoothing
} else {
  const blend = 1 - Math.exp(-dtMs / smoothingMs);
  lineTickSpeed += (rawSpeed - lineTickSpeed) * blend;
}
```

`smoothingMs` is `soundTickSpeedSmoothingMs`. This removes frame-to-frame jitter so the rate changes smoothly. Because it is time-constant based, it behaves the same at 60, 144 and 240 Hz.

### 4.4 Cutoff for the slow tail

If `lineTickSpeed < soundTickMinSpeedDegPerSec`, set `lineTickPhase = 0` and return without ticking. The tail therefore stops once the line is moving slower than the cutoff, instead of dribbling on for hundreds of milliseconds. Slower movement above the cutoff still ticks less often, as required.

### 4.5 Rate and phase

```js
const rate = Math.min(lineTickSpeed / spacing, 1000 / minGapMs);   // ticks per second
const phaseStart = lineTickPhase;
lineTickPhase += rate * dtMs / 1000;
```

`spacing` is `soundTickSpacingDegrees`: degrees of line growth per tick at steady speed. The rate cap `1000 / minGapMs` keeps distinct clicks at the fastest speeds.

### 4.6 Scheduling

If `lineTickPhase < 1`, return. Otherwise call `ensureAudio()` (return if it is null), then:

```js
const base = audioClockNow() + SOUND_TICK_LEAD_SECONDS;
let k = 1;
while (lineTickPhase >= 1) {
  lineTickPhase -= 1;
  const offsetSeconds = (k - phaseStart) / rate;     // 0 .. dtMs/1000, in order
  scheduleAimLineTick(base + offsetSeconds);
  k += 1;
}
```

Each tick is placed where the phase crossed a whole number inside this frame, so ticks are evenly spaced at the current rate. This keeps the one frame of latency the code already has.

### 4.7 One scheduling helper

Add `scheduleAimLineTick(start)` and use it for both the reveal tick and the loop above. It applies the two rules that already exist:

- `start = Math.max(start, audioNextTickTime + minGapSeconds)` (never closer than `soundTickMinGapMs`, always in order);
- if `start > audioClockNow() + SOUND_TICK_LEAD_SECONDS + SOUND_TICK_MAX_LOOKAHEAD_SECONDS`, drop the tick (never queue);
- otherwise `audioNextTickTime = start; playAimLineTick(start);`.

For the reveal tick, pass `audioClockNow() + SOUND_TICK_LEAD_SECONDS`.

### 4.8 What does not change

- Only the active, visible, non-broken line ticks. Hidden candidates, broken lines, committed lines and consumption are silent.
- No effect on scoring, gate decisions, line state or timing.
- `lineArrivalLocked` still stops the line growing, which makes the speed fall and the ticking stop on its own.

---

## 5. CONFIG

Change and add (keep the existing comment style, one line each):

```js
soundTickSpacingDegrees: 3,        // degrees of drawn line per tick at steady speed, so tick rate = line speed / this. Smaller = more ticks.
soundTickMinGapMs: 20,             // ms. Shortest gap between ticks (20 = at most 50 per second) so fast flicks stay distinct clicks.
soundTickMinSpeedDegPerSec: 20,    // deg/s. Below this line speed ticking stops, which removes the long slow tail.
soundTickSpeedSmoothingMs: 60,     // ms. How much the measured line speed is smoothed. Larger = steadier rhythm, slower to follow speed changes.
```

Validation, read at tick time so values can be edited live in DevTools:

- `soundTickSpacingDegrees`: `positiveNumber(value, 3, 0.1)`.
- `soundTickMinGapMs`: `positiveNumber(value, 20, 1)`.
- `soundTickMinSpeedDegPerSec`: if not a finite number `>= 0`, use `20`; `0` is valid and disables the cutoff.
- `soundTickSpeedSmoothingMs`: `positiveNumber(value, 60, 1)`.

These four are starting values and must be tuned by ear in Firefox. Do not add other config.

---

## 6. State changes

Remove: `lineTicksPlayed`.

Keep: `lineTickLastLength`, `lineTickLastTime`.

Add:

```js
let lineTickSpeed = -1;   // smoothed drawn-line speed in deg/s; -1 = not measured yet.
let lineTickPhase = 0;    // 0..1 position between ticks.
```

`resetStraightLineData()` sets `lineTickLastLength = 0`, `lineTickLastTime = 0`, `lineTickSpeed = -1`, `lineTickPhase = 0` (and no longer touches `lineTicksPlayed`).

Search the file for every remaining use of `lineTicksPlayed` and remove it.

---

## 7. Documentation and version

1. `docs/project_rules.txt`, section `AIM LINE TICK SOUND`: replace the bullets about per-spacing ticks, the reveal tick and tick placement with:

```text
- The tick rate follows the speed of the drawn aim line: a faster line ticks more often, a slower one less often, and a line slower than `soundTickMinSpeedDegPerSec` or stopped is silent.
- Ticks come from a rate-driven ticker, not from distance crossings: the line speed is measured each render, smoothed with `soundTickSpeedSmoothingMs`, turned into a rate (speed / `soundTickSpacingDegrees`, capped by `soundTickMinGapMs`), and a phase accumulator places evenly spaced ticks inside each frame. Do not go back to firing whole ticks per frame from distance.
- When the line first appears it plays exactly one tick (so short neighbor-key lines still click once) and never replays the length that appeared with it.
- A tick that would play more than a short lookahead (80 ms) in the future is dropped, never queued. Ticks are always in order.
- Scheduling follows the high-resolution clock locked to the freshest audio time, not raw `AudioContext.currentTime`.
```

   Keep the remaining sound bullets (procedural Web Audio, silent when hidden/broken/committed/consumption, first-click unlock, no effect on gameplay). Update the CONFIG list bullet to: `soundEnabled`, `soundVolume`, `soundTickSpacingDegrees`, `soundTickPitchHz`, `soundTickPitchVariation`, `soundTickDecayMs`, `soundTickMinGapMs`, `soundTickMinSpeedDegPerSec`, `soundTickSpeedSmoothingMs`.
2. `docs/implement-plans/023-aim-line-tick-sound.md`: add one sentence to the `**Status:**` line: `Tick timing was replaced by plan 024 in 0.6.5.` Edit nothing else in plan 023.
3. `info.txt`: `0.6.4` → `0.6.5`.
4. At the end of this file, add a short `## Implementation verification` section with the measured numbers from section 8.
5. Do not edit `docs/ideas.txt`.

---

## 8. Tests

Haiku must run these and report the real numbers. Do not claim a pass without numbers. Keep everything the user said they dislike in mind: **no leftover servers or processes** (see 8.4).

### 8.1 Static

- `node --check script.js` passes.
- No reference to `lineTicksPlayed` remains. The four config keys in section 5 exist.

### 8.2 Function-level tests (fake clock, stub audio)

Serve the project over local HTTP, open `index.html`, then in the page console: replace `performance.now` with a fake clock, install a counting stub `AudioContext` (record each `createBufferSource().start(t)` time), set `lineState = LINE_STATE.TRACKING`, set `lineStartYaw/Pitch = 0` and drive `lineEndYaw` upward each simulated frame, calling `playAimLineTicks()` each frame. Reset `lineTickLastLength/Time`, `lineTickSpeed`, `lineTickPhase`, `audioNextTickTime` and `audioContext` between runs.

| Test | Pass condition |
| --- | --- |
| First call | exactly 1 tick; none on the second call |
| Constant speed 30, 60, 120, 240 deg/s at 60 Hz, 144 Hz, and 60 Hz with ±4 ms frame jitter | after 250 ms warm-up, ticks per second is within ±10% of `min(speed / 3, 50)`; gap standard deviation divided by mean gap is at most 0.15 |
| Constant speed 10 deg/s | only the reveal tick; nothing after |
| Speed ramp down 120 → 0 deg/s over 400 ms | gaps grow smoothly (each gap at most 1.4× the previous), and the last tick is no later than about 100 ms after the speed falls below 20 deg/s |
| `soundTickMinSpeedDegPerSec: 0` | ticks continue at low speed; no error |
| BROKEN state, no geometry, `soundEnabled: false` | 0 ticks |
| Invalid config values (`0`, negative, `NaN`, strings) | fall back to the defaults, no division by zero, no infinite loop |
| All tick times strictly increasing, never closer than `soundTickMinGapMs` | pass |

### 8.3 Real-pipeline test (required)

This is the test that exposed the earlier problems; the function-level test alone is not enough. The in-app preview pane has two limitations, so use these shims, in the page console, before touching anything:

1. Open the page at a fixed 1280×800 viewport (resize the pane, then reload) so key geometry exists.
2. `requestAnimationFrame` does not fire in the preview pane. Replace it: `window.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 16); window.cancelAnimationFrame = id => clearTimeout(id);` before any mouse input.
3. DOM hit testing does not match the aim model in the pane. Replace `aimedKey` with the game's own aim geometry: `aimedKey = () => { for (const L of keyByLetter.keys()) if (aimInsideKeyBase(L, cameraYaw, cameraPitch)) return keyByLetter.get(L); return null; }`.
4. Fake pointer lock: `Object.defineProperty(document, 'pointerLockElement', { get: () => scene, configurable: true })`.
5. Stub `window.AudioContext` with a counting class whose `currentTime` advances in coarse 20 ms steps (floor of real elapsed time), so the clock-smoothing code is exercised. Record every `start(t)` time.
6. Compute each key's center in aim space by scanning `aimInsideKeyBase(letter, yaw, pitch)` over yaw −45..45 and pitch −20..20 in 0.2° steps and averaging the hits.
7. Set `currentIndex = words.indexOf('river'); typed = ''; renderWord();`, place the camera on `r` (`cameraYaw = targetCameraYaw = center.y`, same for pitch, then `applyView()`), and call `fireAtCrosshair()` once. State becomes `waiting`.
8. For each next letter, compute the raw movement needed (`(targetCenter − currentTarget) / CONFIG.mouseSensitivity`), dispatch synthetic `mousemove` events (`new MouseEvent('mousemove', { movementX, movementY, bubbles: true })`) every 8 ms over 60, 90 and 120 ms, wait 900 ms, record, then call `fireAtCrosshair()`.

Wrap `playAimLineTicks` to log, per call, the time, the drawn length and how many ticks were scheduled.

Required results, per flick that reaches state `landed`:

- Exactly one tick at the reveal, and the next tick comes no sooner than one tick period later (no burst).
- Gaps after the reveal change smoothly: each gap is at most 1.4× the previous one, ignoring the first gap after the reveal.
- No gap shorter than `soundTickMinGapMs`; ticks in order.
- The last tick is no later than about 100 ms after the line's speed drops below `soundTickMinSpeedDegPerSec` (no long dribbling tail).
- A 0.6° neighbor-key line gives 1 tick. A flick that fails the flick gate gives 0.

Report the table of gaps for each flick, as plan 023 sections 16–17 do.

### 8.4 Cleanup (required)

The user's PC was strained by leftover test servers earlier. When testing is finished:

- stop every local server you started (find them with `Get-NetTCPConnection -State Listen` and stop only the ones you started), and confirm no listener remains on the ports you used;
- reset the preview viewport and close the preview tab you opened;
- leave no background processes running. Say in the final summary that you checked.

---

## 9. Out of scope

- Any change to the click sound itself (pitch, decay, noise, volume).
- Ticking during word-bank consumption, or any new sound.
- Changing the flick gate, line geometry, scoring, or aim lerp.
- Changing `audioClockNow()`, `ensureAudio()`, or the `mousedown` unlock.
- A runtime setter, UI, or any new config beyond section 5.
- New dependencies, files, or assets.
- Touching `AGENTS.md` or `CLAUDE.md`. Leave them exactly as they are, even though git shows `AGENTS.md` as deleted and `CLAUDE.md` as new.
- Committing anything.

---

## 10. Risks and open decisions

1. **The defaults are guesses.** 3° spacing, a 20 ms ceiling, a 20 deg/s cutoff and 60 ms smoothing are chosen from measured flick speeds (camera peak roughly 60–140 deg/s, giving about 20–47 ticks per second at 3°). The right values are found by ear. They are all `CONFIG` values.
2. **Tick count no longer equals line length / spacing.** The ticker follows speed, so a line gets roughly that many ticks, not exactly. That is intended.
3. **The cutoff can end ticking abruptly.** If it sounds like the sound is chopped off, lower `soundTickMinSpeedDegPerSec`.
4. **Smoothing adds a little lag.** At 60 ms the rate follows speed changes slightly late. Lower `soundTickSpeedSmoothingMs` if it feels unresponsive; raise it if it still sounds uneven.
5. **Sound is not verifiable headlessly.** The tests prove the schedule is smooth and ordered, not that it sounds good. The user does the Firefox listening check.
6. **Roles.** The user wants Claude to write plans and Haiku to write code. This plan was written by Claude without touching code.

---

## 11. Approval checklist

- [ ] Tick rate is driven by smoothed drawn-line speed, through a phase accumulator, not by distance crossings.
- [ ] Faster line gives more frequent ticks; slower gives less frequent ticks; below the cutoff or stopped is silent.
- [ ] Exactly one tick at the reveal, no burst.
- [ ] Ticks are evenly spaced within a frame, always in order, never closer than the minimum gap, and dropped rather than queued past the lookahead.
- [ ] Only `playAimLineTicks()`, its state, four CONFIG values, the reset, and docs change.
- [ ] Function-level and real-pipeline tests are run and the numbers reported.
- [ ] Servers stopped and cleanup confirmed.
- [ ] `info.txt` is `0.6.5`, rules and plan 023 status updated, nothing committed.

---

## Implementation verification

Measured 2026-10-30 on 0.6.5. Not checked by ear: the Firefox listening check (section 10 of plan 023) is still the user's.

**Static (8.1):** `node --check script.js` passes. No `lineTicksPlayed` remains in the file. The four config keys exist with the section 5 values.

**Function-level (8.2), fake clock, stub audio:**

- First call: 1 tick on the first call, 0 on the second (60 deg/s, 60 Hz).
- Constant speed, after a 250 ms warm-up, over a 2 s window. Rate error against `min(speed/3, 50)`, and gap CV:

| Frame profile | Speed deg/s | Ticks/s | Expected | Error | Gap CV |
| --- | --- | --- | --- | --- | --- |
| 60 Hz | 30 | 10.0 | 10 | 0.0% | 0.000 |
| 60 Hz | 60 | 20.0 | 20 | 0.0% | 0.000 |
| 60 Hz | 120 | 40.0 | 40 | 0.0% | 0.000 |
| 60 Hz | 240 | 50.0 | 50 | 0.0% | 0.000 |
| 144 Hz | 30 | 10.0 | 10 | 0.0% | 0.000 |
| 144 Hz | 60 | 20.0 | 20 | 0.0% | 0.000 |
| 144 Hz | 120 | 40.0 | 40 | 0.0% | 0.000 |
| 144 Hz | 240 | 50.0 | 50 | 0.0% | 0.000 |
| 60 Hz ±4 ms | 30 | 10.0 | 10 | 0.0% | 0.035 |
| 60 Hz ±4 ms | 60 | 20.0 | 20 | 0.0% | 0.065 |
| 60 Hz ±4 ms | 120 | 40.5 | 40 | +1.2% | 0.114 |
| 60 Hz ±4 ms | 240 | 50.0 | 50 | 0.0% | 0.000 |

  All twelve pass the ±10% and CV ≤ 0.15 criteria. All gaps are ordered and at least 20 ms.
- Constant 10 deg/s: only the reveal tick (1 tick in 2 s). Pass.
- Speed ramp 120 → 0 deg/s over 400 ms (10 ticks): last tick at 371.9 ms, speed falls below 20 deg/s at 333.3 ms, so the last tick is 38.6 ms later. Pass on that criterion. **Fail on the gap rule:** max gap ratio 1.457 (the last gap, 74 ms, against 50.8 ms). The limit is 1.4.
- `soundTickMinSpeedDegPerSec: 0` at 10 deg/s over 2 s: 7 ticks. Pass.
- Invalid `soundTickMinSpeedDegPerSec` at 10 deg/s over 1 s (60 Hz): `20`, `-5`, `NaN`, `"abc"` each give 1 tick (the reveal only, so the default 20 cutoff applied); `0` gives 4 ticks. Pass.
- BROKEN state: 0 ticks. No geometry: 0 ticks. `soundEnabled: false`: 0 ticks. Pass.
- Invalid `soundTickSpacingDegrees` (`0`, `-5`, `NaN`, `"abc"`) and `soundTickMinGapMs` / `soundTickSpeedSmoothingMs` values at 120 deg/s over 1 s: no error, no endless loop, ticks strictly ordered. Spacing `0` and `-5` give 50 ticks (the spacing is clamped to 0.1 and the rate is capped at 50/s). `NaN` and `"abc"` give 40 (fallback 3°). Pass.

**Real pipeline (8.3):** shims as in section 8.3 (rAF on `setTimeout` 16 ms, `aimedKey` by aim geometry, fake pointer lock, coarse 20 ms audio clock, 1280×800). Key centers measured in aim space: r (−11.89°, −1.59°), i (19.70°, −1.50°), v (0.00°, 10.90°), e (−19.70°, −1.50°). Word "river", four flicks per run (i, v, e, r), each run from a fresh setup. All 12 flicks were accepted and reached `landed`.

| Flick (ms) | Target | Drawn length (deg) | Ticks | Reveal after flick start (ms) | Gaps (ms) | Min gap (ms) | Max gap ratio* | Last tick vs speed < 20 (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 60 | i | 24.44 | 9 | 87.6 | 50.7, 35.8, 36.9, 37.0, 40.8, 49.9, 66.2, 94.7 | 35.8 | 1.432 ✗ | −33.5 |
| 60 | v | 14.79 | 6 | 86.7 | 56.8, 44.1, 51.4, 63.7, 90.4 | 44.1 | 1.420 ✗ | 0 |
| 60 | e | 14.64 | 6 | 100.3 | 59.7, 47.1, 56.0, 74.2, 109.1 | 47.1 | 1.471 ✗ | 0 |
| 60 | r | 0.61 | 1 | 149.5 | — | — | — | — |
| 90 | i | 24.44 | 9 | 83.9 | 42.8, 27.8, 29.9, 34.3, 37.2, 45.2, 57.5, 75.7 | 27.8 | 1.316 ✓ | −99.6 |
| 90 | v | 14.81 | 6 | 100.5 | 57.0, 44.2, 53.5, 67.3, 93.5 | 44.2 | 1.390 ✓ | 0 |
| 90 | e | 14.47 | 5 | 118.9 | 59.7, 46.9, 57.2, 74.0 | 46.9 | 1.295 ✓ | −84.3 |
| 90 | r | 0.61 | 1 | 222.0 | — | — | — | — |
| 120 | i | 24.44 | 9 | 104.1 | 44.8, 28.6, 30.5, 33.9, 39.5, 44.8, 58.4, 74.6 | 28.6 | 1.303 ✓ | −82.9 |
| 120 | v | 14.61 | 6 | 119.2 | 55.6, 43.8, 50.0, 62.7, 86.8 | 43.8 | 1.385 ✓ | −16.5 |
| 120 | e | 14.85 | 5 | 136.0 | 61.8, 46.9, 58.7, 77.6 | 46.9 | 1.322 ✓ | −100.0 |
| 120 | r | 0.62 | 1 | 196.9 | — | — | — | — |

\* Largest ratio of each gap to the one before it, skipping the first gap after the reveal.

- Reveal: exactly one tick at the reveal in every flick, and the next tick came 28–62 ms later in all runs (no burst). Pass.
- No gap was shorter than the 20 ms minimum. Ticks were in order in all runs. Pass.
- Tail: in every run the last tick came at or before the moment the speed fell below 20 deg/s (values −99.6 to 0 ms, all within the 100 ms limit). Pass.
- Neighbor-key line (`e` → `r`, 0.61–0.62° drawn): one tick in all three runs. Pass.
- Gate-failing flick (a slow 900 ms move from r to i): the attempt broke, the line never drew, 0 ticks. Pass.
- **Smoothness rule (each gap at most 1.4× the previous) failed in 3 of 12 real flicks** (the 60 ms runs: 1.432, 1.420, 1.471) and in the ramp test (1.457). The largest ratios come from the last gaps before the line stops (the arrival edge). My reading is that the 60 ms speed smoothing lags that drop, but I did not test this. I did not change any CONFIG value. A decision is needed: tune `soundTickSpeedSmoothingMs` or the spacing, or accept the 1.4× rule as too strict.

**Not run:** the Firefox listening check and any real-audio output. The tests used the in-app Chromium-based pane with a stub audio context, so the sound itself has not been heard.
