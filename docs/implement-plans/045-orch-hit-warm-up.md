# 045 — Orchestra hit: warm up the pitches in the background

**Status:** approved, second pass done (names and line numbers checked against the code), ready for implementation. No code changed yet.
**Current project version:** `0.29.0` (plan 044 is in).
**Implementation version:** `0.29.1` (patch: a performance fix, no new behavior, no new CONFIG, no new files).
**Touches:** `script.js` only: `loadOrchHitBuffer()` (line 2947, one line added in its decode callback) and one new function next to it that renders the pitches in the background. `info.txt` (version). No change to the hit file, the pitch math, `playOrchHit()`, the pitch gate from plan 044, or `docs/project_rules.txt` (the rule is unchanged in behavior; see 3.4).
**Builds on:** plan 040 (orchestra hit), plan 044 (minimum gap).

---

## 1. Goal

The first time each pitch of the hit plays, `getOrchHitBuffer()` renders it on the main thread (a phase-vocoder pass over the whole hit). That render causes a lag spike when a worth pulse plays. A chain rises through 13 pitches with the default CONFIG (−12 to +12 semitones in steps of 2), so the early pulses of a chain each cost a render.

After this change, the pitches are rendered in the background right after the hit loads, one at a time, in the order a chain reaches them. By the time a pulse plays, its pitch is normally already cached, so the pulse does no rendering.

### Decisions
1. **When the warm-up starts:** when the hit has finished decoding (`loadOrchHitBuffer`'s decode callback). The hit loads at the first `ensureAudio()` call (first click or key press), as today. The first pulse only comes after a line is eaten, so the warm-up has time to run. The loading timing of the hit does not change.
2. **Which pitches:** the same formula the line-end code uses (`start + min(step × k, max)` for `k = 0, 1, 2, …`), with duplicates removed, in the order of `k`. With the default CONFIG this is −12, −10, … , +12. The list is built from the CONFIG values at the moment the warm-up starts, so the CONFIG stays live. A change made later in the session takes effect on the next page load.
3. **How the work is split:** one pitch per idle slot. Use `requestIdleCallback` when it exists, and `setTimeout(…, 0)` when it does not. A pitch that is already cached is skipped. The warm-up stops when the list is done.
4. **A pulse that comes before the warm-up finishes:** it renders its own pitch exactly as it does now. Nothing waits for the warm-up.
5. **Nothing new in the repo:** no files, no assets, no CONFIG values. The pitch cache (`orchHitPitchCache`) is the same cache that `getOrchHitBuffer()` already fills.
6. **Known risk:** I have not measured how long one pitch render takes. If one render is long enough to feel as a hitch at the first click (when the warm-up starts), the next step is to split the frame loop inside `orchHitShiftChannel()` so a single pitch is also spread across idle slots. That is not part of this plan.

### Must not change
- The hit file (`assets/audio/orch-hit-worth-pulse.mp3` and its `.js` copy), the pitch math (`orchHitShiftChannel`, `orchHitFft`), and `orchHitVolume`.
- `playOrchHit()` and the minimum gap from plan 044.
- The pitch step per worth pulse, the cap, and the chain reset (`orchHitStep = 0` at script.js lines 2366 and 2445).
- The rule for when a hit plays (the worth pulse only).
- All other CONFIG names and defaults.

### Out of scope
- Moving the hit's loading to page start (it stays at the first `ensureAudio()` call).
- Splitting one pitch render across frames (see decision 6).
- Web Workers.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `ensureAudio()` (`script.js` line 2857) creates the audio context on the first call and then calls `loadOrchHitBuffer(audioContext)` (line 2866). `ensureAudio()` is called on mousedown (line 3633) and on the key paths (lines 3168, 3202).
- `loadOrchHitBuffer(context)` (line 2947) adds a script tag for the base64 hit. In its `onload`, it calls `context.decodeAudioData(…)` and sets `orchHitBuffer` in `.then`.
- `getOrchHitBuffer(context, semitones)` (line 3106) returns the cached buffer for a pitch, or renders it with `orchHitShiftChannel()` and caches it in `orchHitPitchCache`.
- The line-end code (script.js lines 2264–2273, from plan 044) computes `hitSemitones = startSemitones + Math.min(orchHitStep × stepSemitones, maxSemitones)`. The warm-up must use the same formula.
- `positiveNumber(value, fallback, min)` is an existing helper in `script.js`.

---

## 3. Changes

### 3.1 `script.js`: start the warm-up after the hit decodes

In `loadOrchHitBuffer()`, in the `.then((buffer) => { … })` callback, after `orchHitBuffer = buffer;`, add one call: `warmOrchHitPitches(context);`.

### 3.2 `script.js`: the warm-up function

Add directly after `loadOrchHitBuffer()`:

- `warmOrchHitPitches(context)`:
  1. Read the three CONFIG values the same way the line-end code does: `startSemitones = Number(CONFIG.orchHitStartSemitones) || 0`, `stepSemitones = positiveNumber(CONFIG.orchHitStepSemitones, 1, 0)`, `maxSemitones = positiveNumber(CONFIG.orchHitMaxSemitones, 24, 0)`.
  2. Build the pitch list: for `k = 0, 1, 2, …`, `rise = Math.min(k × stepSemitones, maxSemitones)`, `pitch = startSemitones + rise`. Add `pitch` to the list if it is not already there. Stop after the step where `rise >= maxSemitones`, or at once when `stepSemitones <= 0`.
  3. Start a chain of idle slots over the list (`warmNextOrchHitPitch(context, list, index)`). Each slot: if `index >= list.length`, stop. Otherwise, if `orchHitPitchCache` does not have the pitch, call `getOrchHitBuffer(context, pitch)`. Then schedule the next slot with `requestIdleCallback(…)` if it exists, otherwise `setTimeout(…, 0)`.

Keep the names and the comment style of the surrounding code.

### 3.3 `script.js`: nothing else changes

`playOrchHit()`, the line-end code, and the gate from plan 044 are unchanged.

### 3.4 `docs/project_rules.txt`

No rule change is needed. The ORCH rules (lines 290–296) describe what the hit does, and that does not change. Do not add a rule about the warm-up.

### 3.5 `info.txt`

Set `version` to `0.29.1`.

---

## 4. Testing

1. Reload the page. Click once to start the audio. Then eat a stack with a long rise (set `orchHitStepSemitones` to 2 and `orchHitMaxSemitones` to 24, the defaults). The first chain must not hitch on any pulse that comes after the warm-up has had a few seconds.
2. Check the warm-up order: in the browser console, after the first click and a short wait, `orchHitPitchCache` should hold 13 entries with the default CONFIG.
3. Change `orchHitStepSemitones` to 4 and reload. The warm-up list should have 7 entries (−12, −8, −4, 0, 4, 8, 12).
4. Set `orchHitVolume` to 0. Nothing plays, and the warm-up still runs without error.
5. Turn `soundEnabled` off. The warm-up never starts (the hit is never loaded), and nothing errors.
6. The sound itself (pitch, length, volume, gate from plan 044) must be exactly the same as before this change.
7. Check in Chromium and in Firefox.
8. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The audible checks need a person to listen.
