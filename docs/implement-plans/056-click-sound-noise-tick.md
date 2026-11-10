# 056 — Correct-click sound becomes a noise "tick"

**Status:** approved by the user, ready to implement.
**Current project version:** `0.35.0`.
**Implementation version:** `0.36.0` (minor: sound behavior change).
**Touches:** `src/20-sound.js` (the body of `playCorrectClickSound` and its comment only), `src/01-config.js` (the three `soundClick*` lines), `docs/project_rules.txt` (CORRECT CLICK SOUND section), `info.txt`.
**Do not touch:** anything else. No new files, no other CONFIG values, no goldens, nothing outside the lines named here. Where it is called (`src/23-fire.js`) stays as it is.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** If a step seems to need an external browser, stop and report.

---

## 1. Goal

The user does not like the low "thock" (a sine plus a little noise). They want the correct-click sound to be made of **noise** and to sound like a **tick**. It must stay clearly different from the aim-line tick (which is a long-ish, very high, band-passed noise puff at 8000 Hz with a random pitch): the click is a **shorter, lower, drier, fixed-pitch** noise tick.

## 2. Changes

### 2.1 `src/20-sound.js` — replace `playCorrectClickSound` (and the comment above it)

New comment:
```js
// The correct-click sound (plan 056): a dry noise "tick" made of two layers of the same noise buffer, a very short
// bright transient and a short band-passed body. No oscillator. Fixed pitch (no random variation) and shorter and lower
// than the aim-line tick, so the two stay easy to tell apart.
```

New function (the first lines up to `const start` keep the same shape as before):
```js
function playCorrectClickSound() {
  if (!CONFIG.soundEnabled) return;
  const context = ensureAudio();
  if (!context || !audioMasterGain || !audioTickNoise) return;
  const peak = clamp(Number(CONFIG.soundClickVolume) || 0, 0, 1);
  if (peak <= 0) return;
  // The shared noise buffer is 60 ms long, so the body can last at most 50 ms.
  const decaySeconds = Math.min(positiveNumber(CONFIG.soundClickDecayMs, 18, 2), 50) / 1000;
  const centerHz = positiveNumber(CONFIG.soundClickPitchHz, 2600, 200);
  const start = context.currentTime;

  // Layer 1, the transient: the first few ms of bright noise, which makes it a "tick" and not a "puff".
  const attack = context.createBufferSource();
  attack.buffer = audioTickNoise;
  const attackFilter = context.createBiquadFilter();
  attackFilter.type = "highpass";
  attackFilter.frequency.value = 5000;
  const attackEnvelope = context.createGain();
  attackEnvelope.gain.setValueAtTime(peak, start);
  attackEnvelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.004);
  attack.connect(attackFilter);
  attackFilter.connect(attackEnvelope);
  attackEnvelope.connect(audioMasterGain);
  attack.onended = () => {
    attack.disconnect();
    attackFilter.disconnect();
    attackEnvelope.disconnect();
  };
  attack.start(start);
  attack.stop(start + 0.01);

  // Layer 2, the body: a short band-passed noise burst that gives the tick its pitch.
  const body = context.createBufferSource();
  body.buffer = audioTickNoise;
  const bodyFilter = context.createBiquadFilter();
  bodyFilter.type = "bandpass";
  bodyFilter.frequency.value = centerHz;
  bodyFilter.Q.value = 1.5;
  const bodyEnvelope = context.createGain();
  bodyEnvelope.gain.setValueAtTime(peak, start);
  bodyEnvelope.gain.exponentialRampToValueAtTime(0.0001, start + decaySeconds);
  body.connect(bodyFilter);
  bodyFilter.connect(bodyEnvelope);
  bodyEnvelope.connect(audioMasterGain);
  body.onended = () => {
    body.disconnect();
    bodyFilter.disconnect();
    bodyEnvelope.disconnect();
  };
  body.start(start);
  body.stop(start + decaySeconds + 0.01);
}
```
Both layers start at the same moment (`start`), so they sound as one tick. Each layer cleans up its own nodes when it ends. Nothing else in `src/20-sound.js` changes.

### 2.2 `src/01-config.js` — the three click lines (keep the alignment style)
```
  soundClickVolume: 0.2,        // 0-1. Peak loudness of the correct-click tick. (Noise through a filter is quieter than a tone, so this is higher than soundVolume.)
  soundClickPitchHz: 2600,      // Hz. Center frequency of the correct-click tick (bandpass). Lower = duller, higher = sharper.
  soundClickDecayMs: 18,        // ms. How long the correct-click tick lasts (at most 50).
```
(They replace the old `soundClickVolume`, `soundClickPitchHz` and `soundClickDecayMs` lines. Same names, so the rules and call sites stay valid.)

### 2.3 `docs/project_rules.txt` — CORRECT CLICK SOUND section
- Bullet 1 becomes: `- Every accepted correct click plays one short dry noise "tick" made with Web Audio: a very short bright noise transient plus a short band-passed noise body. No oscillator and no audio files. It is deliberately unlike the aim-line tick: shorter, lower, fixed pitch, no random variation.`
- Values bullet: `soundClickPitchHz` is now the center frequency of the tick's band-pass; `soundClickDecayMs` is at most 50. Add that after the names. Nothing else changes in the rules.

### 2.4 Version
`info.txt`: `version: 0.36.0`.

## 3. Checks (built-in browser only, keep it short)

1. `node --check` on `src/20-sound.js` and `src/01-config.js`.
2. Grep: `playCorrectClickSound` still exists exactly once as a definition and is called only in `src/23-fire.js`; no `createOscillator` is left inside it.
3. Goldens: the replay turns sound off (`CONFIG.soundEnabled = false`), so nothing in the logs can change. Run **only** the default golden replay as in `docs/testing.txt` and compare with `node tools/replay/compare_golden.js` (all fields `same` except `ua`). Do not re-record.
4. In the built-in browser, normal game page, 1280x843: call `ensureAudio(); playCorrectClickSound();` from `javascript_tool` a few times (and once with `CONFIG.soundEnabled = false`), then `read_console_messages`: no errors or warnings. Also confirm the node count is clean: wait 1 s after the calls, then there is nothing to inspect from outside, so just report that no errors appeared. Say plainly that the sound itself cannot be heard here.
5. List what you could not verify (the sound by ear, Firefox).

### Cleanup (required)
`resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: node check, grep result, the default golden compare output, the console result, skipped checks, deviations, and a line saying no external browser was started.

---

## 4. For the user when you play

Open `index.html` as always. A correct click is now a short dry noise tick (not a thock). Tune it in `src/01-config.js`: `soundClickVolume` (loudness), `soundClickPitchHz` (higher = sharper/thinner, lower = duller), `soundClickDecayMs` (longer = softer, more of a "tsh").

---

## Verification

Built-in browser only. No external browser was started, stopped or closed, and `tools/measure/run.ps1` was not run. Nothing was committed. Version: `info.txt` is `0.36.0`.

**Plan step check:** before editing, the code matched the plan's "before" state: the old `playCorrectClickSound` body and comment at `src/20-sound.js` 104–150, the old `soundClick*` lines at `src/01-config.js` 80–82, the CORRECT CLICK SOUND bullets in `docs/project_rules.txt` 349–353, the 60 ms shared noise buffer (`SOUND_TICK_NOISE_SECONDS = 0.06`), and `info.txt` at 0.35.0. No mismatch, so nothing was stopped.

**Syntax:** `node --check src/20-sound.js` and `node --check src/01-config.js`: 2 files, 0 failures.

**Grep:**
- `playCorrectClickSound` is defined once (`src/20-sound.js:107`) and called once (`src/23-fire.js:74`).
- `createOscillator` does not appear anywhere in `src/20-sound.js`. The only one in that file was the old body's, and it is gone.

**Golden** (default, `clicks=300&seed=4242`, built-in browser, result saved to the scratchpad, goldens not re-recorded). `node tools/replay/compare_golden.js` printed `same` for every field (`page`, `w`, `h`, `clicksRequested`, `clicks`, `attempts`, `idleFrames`, `counts`, `correctPresses`, `banked`, `chainWordCount`, `fakeMs`, `errors`, `clickLog`, `log`, `scoreLog`, `done`), `skip ua`, `RESULT: all keys same except ua`, exit code 0. The replay harness sets `CONFIG.soundEnabled = false`, so this proves only that nothing else changed. It does not exercise the new sound.

**Behavior** (built-in browser, normal game page, 1280x843, browser-less server with an empty harness and no `pre.js`; page loaded and sound checked after the loading screen):
- `ensureAudio()` ran without error. `audioContext.state` was `running`. `audioTickNoise` existed.
- Three calls to `playCorrectClickSound()` with sound on: no errors. Counted `AudioBufferSourceNode.start` calls: **6** (two per click: transient and body). `createOscillator` calls: **0**.
- One call with `CONFIG.soundEnabled = false`: no errors. Buffer starts added: **0**. Oscillators added: **0**.
- `CONFIG.soundEnabled` was restored to `true` afterwards.
- Config values read at runtime: `soundClickVolume` 0.2, `soundClickPitchHz` 2600, `soundClickDecayMs` 18.
- `read_console_messages` returned "No console logs." after the calls.

*Method note:* the counts came from temporary wrappers on `AudioBufferSourceNode.prototype.start` and `AudioContext.prototype.createOscillator`, installed by `javascript_tool` for the test and restored after it. They are inspection only and are not in the project.

**Skipped or unverified:**
- The sound itself was not heard. Only that the nodes are created and started once per correct click and never for a wrong click or when sound is off.
- Firefox at 240 Hz and `file://` were not tested.
- The plan's check 4 mentions a "node count". That wording does not match anything measurable here, so I read it as the console check and reported the console result.

**Deviations:**
- While resizing the test tab, one `resize_window` call was sent without a `tabId`, so it applied to the fronted tab, `tab-7`, which I did not open. That tab was set to tablet 768x1024. I reset it to `desktop` right away, which clears the emulation. Its prior state had no emulation, so this should be the same as before.
- The test tab had to be navigated before `resize_window` would work, because it was blank. Its layout was then re-run by a reload after the resize, so the game laid out at 1280x843.

**Cleanup:** `tab-9` (the only tab I opened for the test) was resized to `desktop` and closed. The browser-less `ffserver.py` servers were stopped, and `netstat` shows nothing listening on 8765, 8766 or 8767. This plan's scratch files (`empty-harness.js`, `056-default.json`, `056-behavior-result.json`) were deleted. Earlier files in the scratchpad from other plans were left alone.
