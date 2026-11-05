# 049 — Orchestra hit: prepare the sound during the loading screen

**Status:** approved, second pass done. The second pass moved the audio start from the startup block to the end of `script.js` (the audio variables are declared later in the file, so an earlier call would throw), and added the `done` callback for step 4. Ready for implementation. No code changed yet.
**Current project version:** `0.31.1` (plan 048 is in).
**Implementation version:** `0.31.2` (patch: a fix; the sound is the same, only when it is prepared changes).
**Touches:** `script.js` (the audio start-up, `loadOrchHitBuffer()`, the pitch warm-up from plan 045, the phase-vocoder function, the startup block with the loading steps), `docs/project_rules.txt` (the ORCHESTRA HIT rule at line 292 and the LOADING SCREEN section), `info.txt` (version). No change to `render-webgl.js`, `index.html`, `style.css`, or the hit file.
**Builds on:** plan 040 (the hit), plan 044 (the minimum gap), plan 045 (the pitch warm-up; this plan replaces its timing), plan 047 (the loading screen), plan 048 (the scene warm-up; it stays).
**Corrects:** plan 048's cause. The post-load lag is mostly not the GPU. It is the orchestra hit's pitch renders, which start at the first click (section 2).

---

## 1. Goal

The loading screen should finish all the preparation, and the first click after the fade should find the sound ready. Today the orchestra hit's audio is prepared at the first click, and its 13 pitch renders run as long, unbroken main-thread tasks for several seconds after that click. That is the lag the player sees.

### Decisions
1. **The hit is loaded and decoded at page load, inside the loading screen.** The audio context, its master gain, the hit's script, the decode, and the pitch renders all start at startup. The loading bar waits for them.
2. **The audio context is created at load but not started.** A new `AudioContext` starts suspended and needs no user gesture. Nothing calls `resume()` at load. `ensureAudio()` still resumes it at the first click, as it does today, so the browser's autoplay rule is unchanged.
3. **The pitch renders are split into slices.** Each channel's render is a resumable job that does a fixed number of STFT frames per call. The loading screen runs these jobs in animation frames, with a budget of **12 ms per frame**. The bar keeps moving, and no single task is long.
4. **The renders are identical.** The math in `orchHitShiftChannel()` and `orchHitFft()` does not change. A split job must produce bit-for-bit the same samples as the unsplit function. Plan 040's sound, plan 044's gate, and plan 045's pitch formula are unchanged.
5. **Plan 045's idle-callback warm-up is removed.** `warmOrchHitPitches()` keeps its pitch list (the same formula, with duplicates removed), but it runs as the load-time slices in decision 3. `warmNextOrchHitPitch()` and its `requestIdleCallback` use are removed.
6. **Four loading steps, equal width.** Step 1: the renderer is built (unchanged). Step 2: the fonts and their atlases are ready (unchanged). Step 3: the scene warm-up is done (plan 048). Step 4: **the sound is ready**: the hit is decoded and all pitches in the list are cached. If sound is off in CONFIG, or the audio context cannot be created, step 4 counts as done at once. The bar's width is `completed / 4`.
7. **The 5 s timeout still applies.** If the sound is not ready by then, the screen fades out anyway, and the remaining slices keep running at the same 12 ms budget. I expect the work to fit in the timeout (section 2.3). If the player sees a stutter after a fade on a slow machine, the next step is to raise `loadingTimeoutSeconds`.
8. **The tick noise buffer stays at the first click.** `createAudioTickNoiseBuffer()` uses `Math.random()`. Moving it to load would change the random sequence the game sees after load. It is cheap, so it is not part of the load.
9. **The lazy path stays as a fallback.** If sound is turned on after load (`CONFIG.soundEnabled` set to true later), `ensureAudio()` loads the hit as it does today. If the hit is already loaded, `ensureAudio()` does nothing extra.
10. **Input hold (plan 047) is unchanged.** The player's clicks are held until the screen starts to fade, so the first click after the fade finds everything ready.

### Must not change
- The sound of the hit: file, pitch math, length, volume, the minimum gap (plan 044), and the rule that the hit plays only on a worth pulse.
- `playOrchHit()`, the line-end pitch step, the chain reset, and the pitch cache (`orchHitPitchCache`).
- The tick sounds (aim-line ticks) and their noise buffer.
- The render, the scene, the fonts, the atlases, and plan 048's warm-up.
- All CONFIG names and defaults. No new CONFIG value.

### Out of scope
- Pre-rendered pitch files (the option raised earlier). That is an asset change; this plan uses the code that already exists.
- Web Workers. The game runs from `file://`, where workers are blocked, and plan 045 already rejected them.
- Removing plan 048's warm-up.
- Anything in `docs/ideas.txt`.

---

## 2. Investigation: why the post-load lag is the orchestra hit

### 2.1 Where the audio starts
- `ensureAudio()` (script.js line 2914) creates the audio context, the master gain and the tick noise buffer on its first call, then calls `loadOrchHitBuffer(audioContext)` (line 2923).
- `ensureAudio()` is called from `mousedown` (line 3717), from the aim-line tick code (lines 3252 and 3286), and from `playOrchHit()` (line 3207). Nothing calls it at page load.
- `loadOrchHitBuffer()` (line 3004) adds the hit's script tag. Its `onload` decodes the hit, then calls `warmOrchHitPitches()` (line 3013).
- `warmOrchHitPitches()` (line 3024) builds the pitch list and calls `warmNextOrchHitPitch()` (line 3039), which renders one pitch and schedules the next with `requestIdleCallback` (line 3044).

So the pitch renders start at the first click. The loading screen does not cover them: it holds the clicks until it fades, and the first click that starts the game is the one after the fade.

### 2.2 How long one render takes
I timed `orchHitShiftChannel()` on its own (the same code, copied out of `script.js` lines 3050–3188) in Node 24, on a synthetic mono signal at 44.1 kHz:
- 2 s of audio: 45–65 ms per channel render.
- 4 s of audio: 82–86 ms per channel render.

This is Node's V8, not Chrome or Firefox. The hit's length is not measured here. Each render is one synchronous task. An idle callback does not split it, so each of the 13 pitch renders is a long task of tens of milliseconds, and a stereo hit doubles that. This is why the lag lasts until the 13 renders are done.

### 2.3 Expected work at load
- 13 pitches × channels (1 or 2) × 45–90 ms ≈ 0.6–2.3 s of main-thread work, spread across the loading frames at a 12 ms budget per frame. At 60 Hz that is roughly 50–200 frames, which is about 1–3.5 s. The 5 s timeout covers that. Hit length and the machine decide the exact number; section 4 checks it.

### 2.4 Why plan 048 did not fix it
Plan 048 warms the GPU and the draw passes. Those are real, but the post-fade stutter is caused by the audio renders, not by the first draws. Plan 048 can stay: it costs one second at load and does no harm.

---

## 3. Changes

### 3.1 `script.js`: create the audio graph at load (not at the first click)
- Split `ensureAudio()` (line 2914): move the creation of `audioContext`, `audioMasterGain`, and the hit load into a function `createAudioGraph()`. `createAudioGraph()` creates them only when they do not exist, sets `audioUnavailable` on failure (as now), and does not call `resume()`.
- Call `startLoadingSound()` (section 3.4) from the end of the file, after `applyConfig();` (line 3781). Do not call it from the startup block at lines 189–244: the audio variables and functions are declared later in the file (`let audioContext` at line 2899, `ORCH_HIT_TABLES` at line 3073), and calling them earlier throws a temporal-dead-zone error.
- If `CONFIG.soundEnabled` is false, or `audioUnavailable` is true, `startLoadingSound()` does not create anything.
- `ensureAudio()` (line 2914) keeps its order. It creates the graph only when `audioContext` is missing, as now. When the context exists, it calls `loadOrchHitBuffer(audioContext)` if `orchHitBufferRequested` is false (the fallback in decision 9). It creates `audioTickNoise` if it is missing, so the tick noise is still made at the first click. It resumes the context as it does now.

### 3.2 `script.js`: resumable phase-vocoder render
- Turn `orchHitShiftChannel(input, ratio)` (line 3117) into a job. Keep the same local arrays and the same math. The job holds the frame index `m` and the state the loop uses (`lastPhase`, `synPhase`, `sum`, `weight`, the scratch arrays). A method `step(frameLimit)` runs up to `frameLimit` STFT frames and returns `true` when all frames are done. A method `output()` returns the Float32Array when done.
- `orchHitShiftChannel(input, ratio)` stays as a function. It runs the job to the end, so `getOrchHitBuffer()` (line 3190) behaves as it does now for any pitch not yet cached.
- The frame loop, the windowing, the overlap-add, and the normalisation are not changed. The output must match the current output exactly.
- The frame limit per call is `ORCH_HIT_FRAMES_PER_SLICE = 16` (a constant next to `ORCH_HIT_HOP`).

### 3.3 `script.js`: the pitch warm-up runs in budgeted slices
- `warmOrchHitPitches(context)` (line 3024) keeps its pitch list. It queues one job per (pitch, channel) pair, in the order of the list, and starts the slices.
- The slices run in `requestAnimationFrame` callbacks. In each callback they run jobs until 12 ms has passed (`performance.now()`), then stop. A job that finishes writes its channel into the pitch's `AudioBuffer`. When all channels of a pitch are done, the buffer goes into `orchHitPitchCache`. A pitch already in the cache is skipped.
- The slices run even when the screen has already faded (after a timeout). Nothing else changes for them.
- When the queue is empty, mark the sound step done (section 3.4).
- Remove `warmNextOrchHitPitch()` and its `requestIdleCallback` / `setTimeout` branch.
- `getOrchHitBuffer()` (line 3190) is unchanged. A pitch that is asked for during play and is not yet cached is still rendered at once, through `orchHitShiftChannel()`.

### 3.4 `script.js`: the startup block (lines 189–243)
- Four steps, each calling `finishLoadingStep()` exactly once. The startup block keeps steps 1 to 3 as they are (`startLoadingScreen()`, lines 227–243, is unchanged except for its comments).
  1. the renderer is built (as now);
  2. `renderer.fontsReady` resolves (as now);
  3. `renderer.warmUp()` resolves (plan 048; chained after step 2, as now);
  4. the sound, called from `startLoadingSound()` at the end of the file (section 3.4a).
- Change `finishLoadingStep()` (line 221) to divide by 4 (`loadingStepsDone / 4`), and start the fade when the count reaches 4 (not 3).
- `finishLoadingStep()` does not stop a step from being counted twice. Only `startLoadingSound()` calls it for step 4, and only once.

### 3.4a `script.js`: `startLoadingSound()` at the end of the file
Add a function at the end of the file (after `applyConfig();`, line 3781), and call it once:
1. If `CONFIG.soundEnabled` is false or `audioUnavailable` is true, call `finishLoadingStep()` and stop.
2. Otherwise run `createAudioGraph()` (section 3.1), which creates the context and the master gain. If the context could not be created, call `finishLoadingStep()` at once (the game runs without sound).
3. Call `loadOrchHitBuffer(audioContext, done)` with `done` = `finishLoadingStep`. Change `loadOrchHitBuffer(context)` (line 3004) to take this optional `done` callback. It is called once: after the warm-up queue from `warmOrchHitPitches()` (section 3.3) is empty, when the decode succeeded. It is also called at once when the decode fails (its `.catch`), so the bar does not wait for the full timeout. `warmOrchHitPitches(context, done)` passes `done` on to the queue's end.
4. `ensureAudio()` calls `loadOrchHitBuffer(audioContext)` without a callback (section 3.1), so the fallback path does not count a loading step.
- The timeout, the input hold, the fade, and the removal (plan 047) are unchanged.

### 3.5 `docs/project_rules.txt`
- ORCHESTRA HIT ON WORTH PULSE (line 292): add one sentence: the hit is loaded and its pitches are prepared during the loading screen at page load; the player's first click starts the audio, but nothing is rendered then.
- LOADING SCREEN: four steps. Step 4 is the sound. The bar's width is `completed / 4`. Keep the rest of the section as it is.

### 3.6 `info.txt`
Set `version` to `0.31.2`.

---

## 4. Testing

1. Refresh with the cache warm. The loading screen must show four steps and then fade. Click at once after the fade and play a worth pulse. The first chain must not stutter on any pulse, including the first one.
2. Watch the bar: the sound step must fill last, or with the others. It must not hold the bar for more than 5 s.
3. Set `soundEnabled` to `false`. The screen must complete at once for the sound step. No audio error in the console.
4. Set `soundEnabled` to `true` again after a load with sound off. The first worth pulse must still play (the lazy fallback in decision 9).
5. The sound must be the same as before. Compare one pulse, at the default pitches, with the previous version by ear.
6. Set `loadingTimeoutSeconds` to `1`. The screen must fade at 1 s even if the sound is not ready. The remaining pitches must still get cached without an error.
7. Check in Chromium and in Firefox. In Chrome, the console must show no "AudioContext was not allowed to start" warning.
8. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The sound checks need a person to listen, and the lag check needs a person to play.
