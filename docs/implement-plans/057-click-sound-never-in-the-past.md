# 057 — The correct-click sound is never scheduled in the audio past

**Status:** approved by the user, ready to implement.
**Current project version:** `0.36.0`.
**Implementation version:** `0.36.1` (fix only).
**Touches:** `src/20-sound.js` (one line in `playCorrectClickSound` and its comment), `docs/project_rules.txt` (one sentence), `info.txt`.
**Do not touch:** anything else. No new CONFIG values, no new files, no goldens, `playOrchHit`, the aim-line tick code, `audioClockNow`, `ensureAudio`, the call in `src/23-fire.js`.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** If a step seems to need an external browser, stop and report.

---

## 1. Problem

Very rarely a correct click makes no sound. The game logic always calls `playCorrectClickSound()`, so the cause is in the scheduling. The click starts at `context.currentTime`, but `currentTime` only advances in audio-block steps (10 to 20 ms, see the comment above `audioClockNow`), so it can be behind the audio that is really being rendered. The click's loudness envelopes are very short (4 ms for the transient, about 18 ms for the body). If the audio thread is already past that window when the nodes are queued, both envelopes are already finished, the sound starts at its final near-zero volume, and nothing is heard.

## 2. Fix

Schedule the click the way the aim-line tick already is: from the corrected audio clock plus the small headroom that already exists (`SOUND_TICK_LEAD_SECONDS`, 10 ms), and never earlier than `currentTime`. The click then always starts slightly in the future, so its envelopes are never already over. Cost: up to about 10 ms of added latency, the same as the aim-line tick.

### 2.1 `src/20-sound.js`
In `playCorrectClickSound`, replace
```js
  const start = context.currentTime;
```
with
```js
  // Never in the audio past (plan 057): currentTime can lag the audio that is being rendered, which would skip the
  // short envelopes and make the click silent. Same clock and headroom as the aim-line tick.
  const start = Math.max(audioClockNow(), context.currentTime) + SOUND_TICK_LEAD_SECONDS;
```
Change nothing else in the function. Update the comment above the function by adding one sentence at its end: `It is scheduled just ahead of the audio clock (plan 057) so a lagging currentTime can never make it silent.`

### 2.2 `docs/project_rules.txt` — CORRECT CLICK SOUND section
Add one bullet after the "A click on a wrong key plays no sound." bullet: `- The click is scheduled just ahead of the corrected audio clock (audioClockNow() plus SOUND_TICK_LEAD_SECONDS, never before currentTime), like the aim-line tick, so a lagging audio clock can never skip its short envelopes and make it silent.` Change nothing else.

### 2.3 Version
`info.txt`: `version: 0.36.1`.

## 3. Checks (built-in browser only, keep it short)

1. `node --check src/20-sound.js`.
2. Grep: `playCorrectClickSound` has exactly one definition and one call (`src/23-fire.js`), and its `start` line is the new one. No other file changed (`git status` should list only `src/20-sound.js`, `docs/project_rules.txt`, `info.txt` and this plan).
3. **Goldens:** replays have sound disabled, so nothing can change. Run only the default golden as in `docs/testing.txt` and compare with `node tools/replay/compare_golden.js` (all `same` except `ua`). Do not re-record.
4. **Scheduling check** in the built-in browser, normal game page, `resize_window` 1280x843 first (as in `docs/testing.txt`), after the loading screen is done. With `javascript_tool`:
   ```js
   ensureAudio();
   const whens = [];
   const realStart = AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start = function (when, ...rest) {
     whens.push(when - audioContext.currentTime);
     return realStart.call(this, when, ...rest);
   };
   for (let i = 0; i < 40; i += 1) { playCorrectClickSound(); await new Promise((r) => setTimeout(r, 25 + (i % 7) * 11)); }
   AudioBufferSourceNode.prototype.start = realStart;
   ```
   Each click creates two sources, so `whens` has 80 entries. Report the minimum, the maximum and the count of `whens` that are below `0.009`. Every value must be at least `0.01` (the headroom) or very close to it (allow `0.0099`); none may be negative. If the context is `suspended` here, say so (the check still applies). Also run once with `CONFIG.soundEnabled = false` and confirm no source starts.
5. `read_console_messages`: no errors or warnings.
6. List what you could not verify. Known: the sound by ear, and Firefox at 240 Hz (where the original silence happens); whether the rare silence is fully gone can only be judged by the user playing.

### Cleanup (required)
Reload the page or close the tab so the patched `start` is gone, `resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: node check, grep and `git status`, the default golden compare output, the scheduling readings from check 4, console result, skipped checks, deviations, and a line saying no external browser was started.

---

## 4. For the user when you play

Open `index.html` as always. Correct clicks should now always be heard. If one still goes silent, tell me how often and whether it happens right after a pause, right after loading, or in the middle of fast play, because that would point to a different cause.

---

## Verification

Built-in browser only. No external browser was started, stopped or closed, and `tools/measure/run.ps1` was not run. Nothing was committed. Version: `info.txt` is `0.36.1`.

**Plan step check:** before editing, the code matched the plan's "before" state. `src/20-sound.js` `playCorrectClickSound` began with `const start = context.currentTime;`, the aim-line tick used `audioClockNow()` with `SOUND_TICK_LEAD_SECONDS` (10 ms), and `info.txt` was at 0.36.0. The CORRECT CLICK SOUND section was as expected. No mismatch, so nothing was stopped. One note: `src/01-config.js` changed on disk since the last session (`soundClickVolume` 0.35, `soundClickPitchHz` 1000). The plan does not touch those lines, so I left them as they are.

**Edits:**
- `src/20-sound.js` (`playCorrectClickSound`): `const start = Math.max(audioClockNow(), context.currentTime) + SOUND_TICK_LEAD_SECONDS;` (line 119), with the plan's two-line comment. The function comment got the one added sentence.
- `docs/project_rules.txt`: one bullet added after "A click on a wrong key plays no sound."
- `info.txt`: `version: 0.36.1`.

**Syntax:** `node --check src/20-sound.js`: 0 failures.

**Grep:** `playCorrectClickSound` is defined once (`src/20-sound.js:108`) and called once (`src/23-fire.js:74`). The new `start` line is at `src/20-sound.js:119`.

**git status** (read only). It lists more than the three files the plan names, because of earlier unfinished work that was never committed (plans 040–056 changes):
```
 M docs/project_rules.txt
 M index.html
 M info.txt
 M render/08-webgl-renderer.js
 M src/01-config.js
 M src/03-helpers-layout.js
 M src/04-key-pops.js
 M src/08-game-state.js
 M src/09-typing.js
 M src/10-arc-groups.js
 M src/11-straight-line-state.js
 M src/12-flick-gate.js
 M src/13-straight-line-events.js
 M src/14-aim-sample.js
 M src/15-word-bank.js
 M src/16-bank-rows.js
 M src/17-word-bank-transfers.js
 M src/18-key-outlines.js
 M src/19-word-completion.js
 M src/20-sound.js
 M src/23-fire.js
 M src/24-frame-loop.js
 M src/25-input.js
 M style.css
?? docs/implement-plans/055-click-sound-wrong-key-gray-pause.md
?? docs/implement-plans/056-click-sound-noise-tick.md
?? docs/implement-plans/057-click-sound-never-in-the-past.md
```
For plan 057 itself, the change is in `src/20-sound.js`, `docs/project_rules.txt` and `info.txt`. The other files were not changed in this step.

**Golden** (default, `clicks=300&seed=4242`, built-in browser; goldens not re-recorded). `node tools/replay/compare_golden.js` printed `same` for every field (`page`, `w`, `h`, `clicksRequested`, `clicks`, `attempts`, `idleFrames`, `counts`, `correctPresses`, `banked`, `chainWordCount`, `fakeMs`, `errors`, `clickLog`, `log`, `scoreLog`, `done`), `skip ua`, `RESULT: all keys same except ua`, exit code 0. The replay turns sound off, so this proves only that nothing else changed.

**Scheduling check** (built-in browser, normal game page, 1280x843, loading screen done; the `start` wrapper was restored afterwards):
- `ensureAudio()` ran, and the context state was `running` before and after the test.
- 40 calls to `playCorrectClickSound()` with 25–95 ms gaps gave **80** buffer-source starts (two per click).
- Offset from `currentTime` at the time of each start (`when − currentTime`):
  - minimum **0.00999999** (≈ 0.01, the headroom)
  - maximum **0.02033**
  - count below 0.009: **0**
  - count below 0.0099: **0**
  - negative: **0**
- Sound off (`CONFIG.soundEnabled = false`), two calls: **0** starts. `soundEnabled` was restored to `true`.

*Limit:* these readings show that every start is scheduled at least the headroom ahead of `currentTime`. They do not reproduce the rare silence, so they cannot show it is gone. The user's play will show that.

**Console:** `read_console_messages` returned "No console logs." after the checks.

**Skipped or unverified:**
- The sound was not heard. Whether the rare silence is fully gone can only be judged by playing.
- Firefox at 240 Hz, where the silence originally happened, was not tested.
- `file://` was not tested.
- No before/after measurement was taken to show the old code produced offsets below 0.01. The plan did not ask for it.

**Cleanup:** the test tab `tab-10` was resized to `desktop` and closed (the only tab I opened). The browser-less `ffserver.py` servers were stopped, and `netstat` shows nothing listening on 8765, 8766 or 8767. This plan's scratch files were deleted. Earlier files from other plans in the scratchpad were left alone.
