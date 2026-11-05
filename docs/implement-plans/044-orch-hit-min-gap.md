# 044 — Orchestra hit: minimum gap between audible hits

**Status:** approved, second pass done (line numbers and names checked against the code), ready for implementation. No code changed yet.
**Current project version:** `0.28.0` (read from `info.txt`; plan 043 is in).
**Implementation version:** `0.29.0` (minor: new behavior, one new CONFIG value).
**Touches:** `script.js` (one CONFIG value next to `orchHitVolume`, line 86; one module-level variable next to `orchHitStep`, line 2927; the orchestra hit call in the line-end code, lines 2264–2268), `docs/project_rules.txt` (the ORCH hit rules, lines 290–296), `info.txt` (version). No scoring, pool, drain, pause, pulse, font, tilt, or timing code. No change to the hit file, its pitch math, or its volume.
**Builds on:** plan 040 (orchestra hit on worth pulse).

---

## 1. Goal

When two worth pulses come close together, their orchestra hits can land on top of each other and sound messy. After this change, a hit that would start less than `orchHitMinGapSeconds` (0.25 s) after the last audible hit is not played. The worth pulse itself is not affected: the worth, glow, font, tilt, pool, and drain all happen as today.

### Decisions
1. **The gap is measured from the last hit that played**, not from the last worth pulse. Reason: this guarantees that any two audible hits are at least 0.25 s apart. Measuring from the last pulse would also block a pulse that comes after a silent one, even though nothing was heard at that moment.
2. **A silent pulse does nothing else.** It does not pause, reset, or change the pool, the drain, the glow, the font, or the tilt. Only the sound is skipped.
3. **The pitch step still counts every worth pulse.** `orchHitStep` goes up by one for each worth pulse, silent or not. Reason: the rise is tied to the pulses in the chain, as plan 040 defines it ("goes higher each time the worth pulses"). So after a silent pulse, the next audible hit is one step higher than the last audible hit, and the chain's rise stays in time with the pulses.
4. **The gap is a time value in seconds**, `orchHitMinGapSeconds`, default `0.25`. `0` turns the gate off, so every hit plays as before. It is read the same way as the other seconds values (`Math.max(0, Number(…) || 0)`).
5. **The gap is time only.** It is not reset when a chain ends. A new chain that starts within 0.25 s of the last played hit is also gated, which is what the rule is for.
6. **The timer uses `performance.now()`**, the same clock the rest of the bank-row timing uses. The hit is scheduled at the audio context's current time, so the two clocks agree within a frame.
7. **Aim-line ticks are not affected.** They have their own gap (`soundTickMinGapMs`).

### Must not change
- The hit file (`assets/audio/orch-hit-worth-pulse.mp3`), its base64 copy, the pitch math (`orchHitShiftChannel`), the pitch cache, and `orchHitVolume`.
- The pitch values and the cap: `orchHitStartSemitones`, `orchHitStepSemitones`, `orchHitMaxSemitones`.
- The chain reset that sets `orchHitStep = 0` (script.js lines 2366 and 2445).
- The worth pulse, its timing, and everything in plans 037–043.
- Aim-line ticks and `soundTickMinGapMs`.
- All other CONFIG names and defaults.

### Out of scope
- Changing how the hit sounds, its volume, or its length.
- A gate for any sound other than the worth's orchestra hit.
- Any new visual feedback for a silent pulse.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- The worth pulse runs in the line-end code (`script.js` lines 2256–2270). At line 2263 it calls `pulseBankRowWorth(batch)`. Then lines 2264–2268 compute the pitch, call `playOrchHit(…)`, and do `orchHitStep += 1`.
- `playOrchHit(semitones)` (line 3114) returns early if audio is not ready, the buffer is not loaded, or the volume is 0. Otherwise it starts one buffer source.
- `orchHitStep` is reset to 0 when no word transfer or drain is left (lines 2366 and 2445).
- Nothing else plays the orchestra hit.

---

## 3. Changes

### 3.1 `script.js`: one CONFIG value

Add directly after `orchHitVolume` (line 86):

`orchHitMinGapSeconds: 0.25,   // seconds. Minimum time between two audible hits. A worth pulse that comes sooner after the last audible hit plays no sound. 0 = no gate.`

Keep the alignment of the other lines in that block.

### 3.2 `script.js`: remember the last audible hit

Add next to `let orchHitStep = 0;` (line 2927):

`let orchHitLastPlayedAt = -Infinity;`

It holds the `performance.now()` time of the last hit that was played. It starts at `-Infinity`, so the first hit always plays.

### 3.3 `script.js`: gate the hit at the line end

Replace the lines 2264–2268 (the `startSemitones` … `orchHitStep += 1;` block) with:

```
const startSemitones = Number(CONFIG.orchHitStartSemitones) || 0;
const stepSemitones = positiveNumber(CONFIG.orchHitStepSemitones, 1, 0);
const maxSemitones = positiveNumber(CONFIG.orchHitMaxSemitones, 24, 0);
const hitSemitones = startSemitones + Math.min(orchHitStep * stepSemitones, maxSemitones);
const minGapMs = Math.max(0, Number(CONFIG.orchHitMinGapSeconds) || 0) * 1000;
const hitNow = performance.now();
if (hitNow - orchHitLastPlayedAt >= minGapMs) {
  playOrchHit(hitSemitones);
  orchHitLastPlayedAt = hitNow;
}
orchHitStep += 1;
```

Notes:
- `orchHitStep += 1` runs for every worth pulse, as decision 3 says.
- The comparison uses `>=`, so a hit exactly 0.25 s after the last one plays.
- With `orchHitMinGapSeconds` at 0, `minGapMs` is 0 and every hit plays, as before.
- `orchHitLastPlayedAt` is set when `playOrchHit` is called. If the mp3 is still loading and `playOrchHit` returns early, the timer still starts. This only matters on the first pulse before the file loads, and it is accepted.

### 3.4 `docs/project_rules.txt`

- Line 296 (the Values line): add `orchHitMinGapSeconds` to the list of CONFIG values.
- Add one rule directly after line 296: "A worth pulse that comes less than `orchHitMinGapSeconds` (default 0.25 s) after the last audible hit plays no sound. The gap is measured from the last hit that played. The pulse itself (worth, glow, font, tilt, pool, drain) is unchanged, and the pitch still rises by one step for every worth pulse in the chain, including silent ones."

### 3.5 `info.txt`

Set `version` to `0.29.0`.

---

## 4. Testing

1. Eat lines quickly so that worth pulses come less than 0.25 s apart. Hits must play only when they are at least 0.25 s after the last audible hit. The silent pulses must still show the glow, the scale, the font, and the tilt.
2. The pool and the overall number must match what they were before the change for the same play. Only the sound changes.
3. The pitch: after one or more silent pulses, the next audible hit must be higher by one step for each pulse that passed (up to the cap).
4. Set `orchHitMinGapSeconds` to `0`. Every hit must play, as before.
5. Set `orchHitMinGapSeconds` to `1`. At most one hit per second must play.
6. Turn `soundEnabled` off. Nothing plays, and nothing else changes.
7. Check in Chromium and in Firefox.
8. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log or a readout of the gap to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The audible checks need a person to listen.
