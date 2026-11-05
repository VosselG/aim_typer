# 040 — Orchestra hit that rises in pitch on each worth pulse

**Status:** approved, second pass done, ready for implementation. No code changed yet.
**Current project version:** `0.21.0` (read from `info.txt`).
**Implementation version:** `0.22.0` (minor: new sound behavior, new CONFIG values).
**Touches:** `script.js` (CONFIG, a new procedural sound function, a pitch counter, one hook at the worth pulse), `docs/project_rules.txt` (a new sound section), `info.txt` (version). No `render-webgl.js` change, no scoring change.
**Builds on:** the procedural sound rules and the aim-line tick sound (`script.js` around lines 2832–2960, `SOUND` rules in `docs/project_rules.txt`), and the worth pulse (plan 028, plan 036).

---

## 1. Goal

Every time the worth pulses (each time a line finishes being eaten, see `pulseBankRowWorth`), play a short orchestra hit, an ORCH5-style stab. Each hit in the same chain sits one step higher than the one before it.

- The hit is generated with the Web Audio API only. No audio files, samples, or libraries, as the project rules require. A procedural stab approximates the character of an ORCH5 sample; it does not reproduce the recorded sample exactly.
- The hit is a short three-note brass-like chord: a root, a fifth above, and an octave above. All three notes move together, so the whole hit steps up by the same amount each time.
- The rise is tracked in sound-only state. Game state (scoring, banking, timing, pulses) is not changed, and the sound only reads game state.

### Decisions I made
1. **Chain-level rise.** The pitch counter is shared by the whole chain that is being eaten (all held words and the connector lines), not one per word. The counter starts at 0 and resets to 0 when no word transfer and no drain is left. So a word's hits climb, and so do the hits of a whole stack that is eaten together, and the next chain starts back at the base pitch.
2. **Step.** Each pulse goes up `orchHitStepSemitones` semitones. Default 2 (a whole tone).
3. **Cap.** The rise stops at `orchHitMaxSemitones` above the base, so it never climbs without limit. Default 24 (two octaves). Above the cap, every hit plays at the cap pitch.
4. **Base pitch.** Default `orchHitBaseHz` = 261.63 Hz (C4).
5. **Volume and length.** `orchHitVolume` (peak, default 0.05) and `orchHitDecayMs` (default 700 ms). Separate from the tick volume, so the ticks are not affected.
6. **Master toggle.** The existing `soundEnabled` controls the hit as well. No new on/off toggle. Set `orchHitVolume` to 0 to silence only the hit.
7. **Triggers only on worth pulses.** The hit plays only from the one place that pulses the worth. It does not play on outline points, batch completion, the drain finishing, or the score beat.

### Must not change
- Scoring, points, multipliers, bank accounting, the drain, the pause (plan 038), and the worth pulse itself and its look.
- The aim-line tick sound and all `soundTick*` values.
- Existing CONFIG names and defaults. Only the new `orchHit*` values are added.
- `render-webgl.js`.

### Out of scope
- Any sample or recorded audio.
- A hit on outline points or batch completion.
- Sound for the score beat or drain end.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `ensureAudio()` (`script.js` line 2831) creates or resumes the `audioContext` and `audioMasterGain`. It returns null when sound is off or unavailable.
- `playAimLineTick(startTime)` (line 2866) is the model to follow: it builds nodes per sound and stops them when they end (`source.onended`, then disconnect).
- `pulseBankRowWorth(batch)` (line 2173) has one caller: `triggerNewlyCompletedAimLineBeats` (line 2236), right after the worth pool gets the line's points.
- The chain state is visible from `wordBankTransfers` (active batches) and `scoreDrains` (finished batches still draining). The chain is over when both are empty.
- `updateWordBankTransfers` runs every frame; the drain loop around lines 2396–2413 is the natural place to check for "chain over".

---

## 3. Changes

### 3.1 `script.js`: new CONFIG values

Add next to the other sound values (after `soundTickSpeedSmoothingMs`, line 80):

- `orchHitBaseHz: 261.63`: Hz. Pitch of the root note of the first hit in a chain.
- `orchHitStepSemitones: 2`: semitones added per worth pulse.
- `orchHitMaxSemitones: 24`: semitones above the base at which the rise stops.
- `orchHitVolume: 0.05`: peak loudness of one hit (0 to 1).
- `orchHitDecayMs: 700`: ms for one hit to fade out.

Read them the way the other sound values are read: `positiveNumber` or `clamp`, falling back to the default for a bad value. `orchHitVolume` is clamped to 0 to 1.

### 3.2 `script.js`: a procedural orchestra hit

Add a new function `playOrchHit(semitones)` next to `playAimLineTick` (after line 2899). It does this:

1. Return if `audioContext`, `audioMasterGain` are not ready. Call `ensureAudio()` first so the context exists.
2. Compute `root = orchHitBaseHz × 2^(semitones / 12)`, where `semitones` is the already-capped rise.
3. Create one `lowpass` BiquadFilter (type `lowpass`). Set its frequency to start at 400 Hz at the start time, ramp up to 3000 Hz over 25 ms (`linearRampToValueAtTime`), then down to 1200 Hz by the end of the decay. This gives the brass-like swell.
4. Create one gain node (the envelope). Set it to 0 at the start, ramp to `orchHitVolume` over 15 ms, then exponentially ramp to 0.0001 over `orchHitDecayMs`.
5. Create three `sawtooth` oscillators at `root`, `root × 2^(7/12)` (a fifth), and `root × 2` (an octave). Detune the fifth by +7 cents and the octave by −5 cents, so the chord is not perfectly static.
6. Connect: each oscillator → filter → envelope → `audioMasterGain`.
7. Start all three oscillators at the same time. Stop them at the start plus `orchHitDecayMs / 1000 + 0.05` seconds.
8. Disconnect all nodes in `onended`, as `playAimLineTick` does.

Keep it to these nodes. No noise, no reverb, no extra effects.

### 3.3 `script.js`: count the rise per chain

- Add a module-level counter, `orchHitStep`, starting at 0.
- In `triggerNewlyCompletedAimLineBeats` (line 2211), right after `pulseBankRowWorth(batch)` (line 2236), call `playOrchHit(Math.min(orchHitStep × stepSemitones, maxSemitones))`, then increase `orchHitStep` by 1. The first hit of a chain plays at the base pitch (step 0 → 0 semitones).
- Read `stepSemitones` and `maxSemitones` from CONFIG the same clamped way as in 3.1.
- Reset rule, in two places in `updateWordBankTransfers` (`script.js` line 2348):
  1. In the early-return branch (lines 2349–2352), which runs when there are no transfers and no drains, set `orchHitStep = 0`.
  2. After the drain filter (`scoreDrains = scoreDrains.filter(...)`, line 2419, and the block that follows it), if `wordBankTransfers.length === 0 && scoreDrains.length === 0`, set `orchHitStep = 0`.

  Both are needed. The function returns early once the chain is empty, so a check at the top of the frame would never run after the last drain finishes. The frame that empties the drains is the last one that runs, so the check after the filter is the one that catches the end of a chain. Either way the next chain starts at the base pitch.

Only `triggerNewlyCompletedAimLineBeats` may call `playOrchHit`. No other call site.

### 3.4 `docs/project_rules.txt`

Add a new section after the AIM LINE TICK SOUND section (line 277–288):

ORCHESTRA HIT ON WORTH PULSE
- Each worth pulse plays one procedural orchestra hit: three sawtooth notes (root, fifth, octave) through a lowpass sweep and a decay envelope. No samples or audio files.
- Within one chain (all word transfers and drains that are eaten together), each pulse plays one step higher than the last, up to `orchHitMaxSemitones`. The rise resets to the base pitch when no word transfer or drain is left.
- The hit plays only on the worth pulse, never on outline points, batch completion, or the drain end.
- Values: `orchHitBaseHz`, `orchHitStepSemitones`, `orchHitMaxSemitones`, `orchHitVolume`, `orchHitDecayMs`. The master `soundEnabled` also controls the hit.
- The hit reads game state only. It never affects scoring, banking, or timing.

### 3.5 `info.txt`

Set `version` to `0.22.0`.

---

## 4. Testing

1. Play words so a stack is eaten. Each worth pulse should play one hit, and each hit should be higher than the one before it (two semitones at the defaults).
2. Once the chain has finished (the drains are done), play a new word. The first hit of the new chain must be back at the base pitch.
3. Set `orchHitMaxSemitones` to 4. The first hit plays at the base pitch, the second at +2, and from the third hit on every hit plays at +4.
4. Set `soundEnabled` to `false`. No hit should play. Set `orchHitVolume` to 0 with sound on. Only the hit should be silent, and the tick sound should still play.
5. Listen for clipping. If the hit clips at the default volume, lower the default before reporting.
6. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. The golden replays are not part of this plan, since they record score values and this change does not touch scoring.
