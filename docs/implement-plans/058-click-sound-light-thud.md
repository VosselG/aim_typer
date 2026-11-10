# 058 — Correct-click sound becomes a light, low "thud" (no highs)

**Status:** approved by the user, ready to implement.
**Current project version:** `0.36.1`.
**Implementation version:** `0.37.0` (minor: sound behavior change).
**Touches:** `src/20-sound.js` (the function `playCorrectClickSound` and the comment above it only), `src/01-config.js` (the three `soundClick*` lines only), `docs/project_rules.txt` (CORRECT CLICK SOUND section), `info.txt`.
**Do not touch:** anything else. No new files, no new CONFIG names, no style selector (the user chose one style, the thud, for now), no goldens, nothing in `src/23-fire.js`, no other sound code.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** If a step seems to need an external browser, stop and report.

---

## 1. Goal

The current click (plan 056) has a hardcoded bright transient (noise high-passed at 5000 Hz) and a band-passed body. Even with the settings turned down it keeps a high click, which clashes with (and amplifies) the real mouse click. The user wants a **thud** instead: low, soft, no highs, and **light**, because it repeats on every correct click and must not tire the ears.

Design: one layer of the shared noise buffer, passed through **two low-pass filters in series** (24 dB per octave, so almost nothing above the cutoff), with a **soft attack of 1.5 ms** (a hard instant start is itself a click) and a short exponential fade. No oscillator, no high-pass, no transient layer.

## 2. Changes

### 2.1 `src/20-sound.js` — replace the comment and the function

New comment (replaces the one above the function):
```js
// The correct-click sound (plan 058): a light low "thud" made of noise. One layer of the shared noise buffer goes through
// two low-pass filters in series (nothing bright is left) with a 1.5 ms soft attack, so it blends with the real mouse
// click instead of adding a second high click on top. Fixed pitch, no random variation. It is scheduled just ahead of
// the audio clock (plan 057) so a lagging currentTime can never make it silent.
```

New function:
```js
function playCorrectClickSound() {
  if (!CONFIG.soundEnabled) return;
  const context = ensureAudio();
  if (!context || !audioMasterGain || !audioTickNoise) return;
  const peak = clamp(Number(CONFIG.soundClickVolume) || 0, 0, 1);
  if (peak <= 0) return;
  // The shared noise buffer is 60 ms long: soft attack (1.5 ms) plus decay must stay inside it, so the decay is at most 50 ms.
  const attackSeconds = 0.0015;
  const decaySeconds = Math.min(positiveNumber(CONFIG.soundClickDecayMs, 24, 2), 50) / 1000;
  const cutoffHz = positiveNumber(CONFIG.soundClickPitchHz, 800, 100);
  // Never in the audio past (plan 057): currentTime can lag the audio that is being rendered, which would skip the
  // short envelopes and make the click silent. Same clock and headroom as the aim-line tick.
  const start = Math.max(audioClockNow(), context.currentTime) + SOUND_TICK_LEAD_SECONDS;

  const source = context.createBufferSource();
  source.buffer = audioTickNoise;
  const lowPassA = context.createBiquadFilter();
  lowPassA.type = "lowpass";
  lowPassA.frequency.value = cutoffHz;
  lowPassA.Q.value = 0.7;
  const lowPassB = context.createBiquadFilter();
  lowPassB.type = "lowpass";
  lowPassB.frequency.value = cutoffHz;
  lowPassB.Q.value = 0.7;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.linearRampToValueAtTime(peak, start + attackSeconds);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + attackSeconds + decaySeconds);
  source.connect(lowPassA);
  lowPassA.connect(lowPassB);
  lowPassB.connect(envelope);
  envelope.connect(audioMasterGain);
  source.onended = () => {
    source.disconnect();
    lowPassA.disconnect();
    lowPassB.disconnect();
    envelope.disconnect();
  };
  source.start(start);
  source.stop(start + attackSeconds + decaySeconds + 0.01);
}
```
Nothing else in `src/20-sound.js` changes.

### 2.2 `src/01-config.js` — the three click lines (keep the alignment style)
```
  soundClickVolume: 0.25,        // 0-1. Peak loudness of the correct-click thud. Lower = lighter. It repeats a lot, so keep it soft.
  soundClickPitchHz: 800,       // Hz. Low-pass cutoff of the correct-click thud. Lower = deeper and duller, higher = brighter (above about 2000 it starts to click again).
  soundClickDecayMs: 24,        // ms. How long the correct-click thud lasts (at most 50). Shorter = lighter and snappier.
```
They replace the current three `soundClick*` lines (the user had tuned the old ones to 0.35, 1500 and 18; those values no longer fit the new sound, so they are replaced on purpose). Same names, so everything else stays valid.

### 2.3 `docs/project_rules.txt` — CORRECT CLICK SOUND section
- Bullet 1 becomes: `- Every accepted correct click plays one light low "thud" made with Web Audio: a short burst of noise through two low-pass filters in series with a 1.5 ms soft attack. No oscillator, no bright transient and no audio files. It is deliberately unlike the aim-line tick (high, band-passed, random pitch) and has no highs, so it blends with the real mouse click instead of clashing with it.`
- The values bullet: say `soundClickPitchHz` is the low-pass cutoff and `soundClickDecayMs` is at most 50. Leave the scheduling bullet from plan 057 as it is. Change nothing else.

### 2.4 Version
`info.txt`: `version: 0.37.0`.

## 3. Checks (built-in browser only, keep it short)

1. `node --check src/20-sound.js` and `src/01-config.js`.
2. Grep: `playCorrectClickSound` has one definition and one call (`src/23-fire.js`); the function contains no `createOscillator`, no `"highpass"` and no `"bandpass"`; the `start` line from plan 057 is still there.
3. `git status` / `git diff --stat` for the four files named at the top only; report them (the working tree has other uncommitted work from earlier plans, which is expected).
4. Default golden replay as in `docs/testing.txt`, compared with `node tools/replay/compare_golden.js` (all `same` except `ua`). Sound is off in replays, so this only proves nothing else changed. Do not re-record.
5. **Scheduling and nodes check** in the built-in browser (normal game page, `resize_window` 1280x843 first, loading screen done). With `javascript_tool`, wrap `AudioBufferSourceNode.prototype.start` as plan 057 did and play 40 clicks with varied gaps. Report: 40 source starts (one per click now), the minimum `when - currentTime` (must be at least 0.0099, none negative), and, with `BiquadFilterNode.prototype` read from a patched `createBiquadFilter` or by wrapping `context.createBiquadFilter` once, that each click creates exactly 2 filters, both type `lowpass`, frequency 800. Restore every patch afterwards. Also run once with `CONFIG.soundEnabled = false`: no source starts.
6. `read_console_messages`: no errors or warnings.
7. List what you could not verify. Known: the sound by ear (the user judges it), and Firefox at 240 Hz.

### Cleanup (required)
Reload the page or close the tab so the patches are gone, `resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: node check, grep, the default golden compare output, the readings from check 5, the console result, skipped checks, deviations, and a line saying no external browser was started.

---

## 4. For the user when you play

Open `index.html` as always. A correct click is now a light, low thud with no high part. Tune it in `src/01-config.js`: `soundClickVolume` (lighter or fuller), `soundClickPitchHz` (the low-pass cutoff: 500 is very dull and deep, 1200 starts to get airy, above about 2000 it clicks again), `soundClickDecayMs` (shorter is lighter and snappier). If it is still not right, the next step would be a short selectable set of styles (knock, pop, thock) as discussed.

---

## Verification

Built-in browser only. No external browser was started, stopped or closed, and `tools/measure/run.ps1` was not run. Nothing was committed. Version: `info.txt` is `0.37.0`.

**Plan step check:** before editing, the code matched the plan's "before" state: `src/01-config.js` had `soundClickVolume: 0.35`, `soundClickPitchHz: 1500`, `soundClickDecayMs: 18`; `src/20-sound.js` had the plan 056 two-layer function with the plan 057 `start` line; `docs/project_rules.txt` had the old bullet 1; `info.txt` was at `0.36.1`. No mismatch, so nothing was stopped.

**Edits:**
- `src/20-sound.js`: the comment and `playCorrectClickSound` replaced by the plan's thud version. The plan 057 `start` line is kept, and the aim-line tick code is untouched.
- `src/01-config.js`: the three `soundClick*` lines replaced with `0.25`, `800`, `24` and the plan's comments.
- `docs/project_rules.txt`: CORRECT CLICK SOUND bullet 1 replaced; the values bullet now says `soundClickPitchHz` is the low-pass cutoff and `soundClickDecayMs` is at most 50. The plan 057 scheduling bullet is unchanged.
- `info.txt`: `version: 0.37.0`.

**Syntax:** `node --check src/20-sound.js` and `node --check src/01-config.js`: both OK, no output.

**Grep:**
- `playCorrectClickSound` is defined once (`src/20-sound.js:108`) and called once (`src/23-fire.js:74`).
- Inside the function there is no `createOscillator`, `highpass` or `bandpass` (checked by extracting the function body and grepping it).
- The plan 057 `start` line is present at `src/20-sound.js:120` (it moved down one line because the new comment is one line shorter; the text is unchanged).
- The low-pass lines are at `src/20-sound.js:117` (`cutoffHz`) and `125–130` (two `lowpass` filters, `frequency` set to `cutoffHz`).

**git diff --stat** (the four named files only; other files are not listed because they were not touched in this step):
```
 docs/project_rules.txt | 23 +++++++++++++++++++----
 info.txt               |  2 +-
 src/01-config.js       |  5 +++++
 src/20-sound.js        | 50 ++++++++++++++++++++++++++++++++++++++++++++++++--
 4 files changed, 73 insertions(+), 7 deletions(-)
```
The `src/01-config.js` count includes earlier plans' uncommitted work, as expected. Git also printed CRLF warnings for the four files; these are line-ending notices, not errors.

**Golden** (default, `clicks=300&seed=4242`, built-in browser replay server with the fake clock; goldens not re-recorded). `node tools/replay/compare_golden.js` printed `same` for `page`, `w`, `h`, `clicksRequested`, `clicks`, `attempts`, `idleFrames`, `counts`, `correctPresses`, `banked`, `chainWordCount`, `fakeMs`, `errors`, `clickLog`, `log`, `scoreLog`, `done`; `skip ua`; `RESULT: all keys same except ua`; exit code 0. Sound is off in replays, so this proves only that nothing else changed.

**Scheduling and nodes check** (built-in browser, normal game page, 1280x843, real timers, `CONFIG` values in the page: `soundClickVolume` 0.25, `soundClickPitchHz` 800, `soundClickDecayMs` 24):
- `ensureAudio()` ran; the context was `running` before and after.
- 40 calls to `playCorrectClickSound()` with 25–95 ms gaps gave **40** buffer-source starts (one per click, as the new plan expects).
- Offset from `currentTime` at each start (`when − currentTime`): minimum **0.00999999** (≈ 0.01, the headroom), maximum **0.02020**, below 0.009: **0**, below 0.0099: **0**, negative: **0**.
- Filters: **80** created (two per click), all `lowpass` at **800 Hz**.
- Sound off (`CONFIG.soundEnabled = false`), two calls: **0** source starts. `soundEnabled` was restored to `true`.
- Patches restored afterwards: `AudioBufferSourceNode.prototype.start` is the native function and the `createBiquadFilter` override was removed.

*Limit:* these readings show the scheduling offsets and filter setup. They do not show how the thud sounds; that is for the user to judge by ear. The offset readings are the same kind as plan 057's, and that limit still applies.

**Console:** `read_console_messages` returned "No console logs."

**Deviations and notes:**
- The first attempts at the scheduling check ran on a page served with the replay's fake clock (`tools/replay/pre.js`), because `ffserver.py` injects the harness into every page and the fake clock into every page when given a fourth argument. The fake clock stalled the `setTimeout` waits and a busy-wait loop, so those attempts timed out or threw internal errors. The tab also reported hidden for part of the time, which throttles timers. Some of those runs left patches and `CONFIG.soundEnabled = false` in the page. None of those results are used here.
- For the final scheduling and sound-off readings I stopped that server and started a new one with an empty scratch harness file and no `pre.js`, so the page ran with real timers and sound on. I checked this before running the test (`soundEnabled` true, native `start`, real timers) and reloaded the page to clear the leftover patches. The empty harness and the result files were scratch files; they were deleted afterwards.
- Plan 058 expects one source per click (40 starts for 40 clicks), not the two per click of plan 057. That is what was measured.

**Skipped or unverified:**
- The sound was not heard. Whether it sounds right is for the user to judge.
- Firefox at 240 Hz was not tested.
- `file://` was not tested.

**Cleanup:** the test tab `tab-11` was reset to `desktop` and closed (the only tab I opened). My `ffserver.py` servers were stopped with TaskStop, and `netstat` shows nothing listening on 8765, 8766 or 8767. This plan's scratch files were deleted; earlier plans' files in the scratchpad were left alone.
