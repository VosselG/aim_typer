# 048 — Post-load lag: the loading screen must do the preparation

**Status:** implemented as 0.31.1. It did not fix the post-fade lag: the lag was the orchestra hit's pitch renders, which start at the first click (see plan 049). This plan's warm-up stays; it is harmless.
**Current project version:** `0.31.0` (plan 047 is in).
**Implementation version:** `0.31.1` (patch: a fix to the loading screen; no new visible feature).
**Touches:** `render-webgl.js` (one new renderer method, the warm-up), `script.js` (CONFIG: one value; the loading steps in the startup block, around lines 189–243), `docs/project_rules.txt` (the LOADING SCREEN section), `info.txt` (version). Nothing else.
**Builds on:** plan 046 (`renderer.fontsReady`, the Bowlby atlas pre-build), plan 047 (the loading screen, its fade, its timeout and input hold).

---

## 1. Goal

After the loading screen fades out, the game still stutters for a second or two. The screen is supposed to hide all of the start-up cost. It does not, because it only waits for JavaScript promises and two animation frames. The GPU work of the first frames, and the first use of every draw pass, still happen after the screen has gone.

After this change, the screen stays up until the game has drawn every pass it will ever draw, the GPU has finished that work, and the first seconds of drawing are over. Then it fades out. The bar fills in three steps that match this work.

### Decisions
1. **Three steps, the same as now in count.** Step 1: the renderer is built (unchanged). Step 2: the fonts are loaded and their atlases are built (`renderer.fontsReady`, unchanged). Step 3: the warm-up is done (new, section 3.1). The bar's width is `completed / 3`, as now.
2. **The two-frame wait is replaced by the warm-up.** Plan 047's "two animation frames after the fonts" is too short: it proves that JavaScript ran, not that the GPU and the first draws are finished. Step 3 replaces it.
3. **The warm-up draws the whole scene, every frame, for a fixed time.** It runs once per page load, after step 2, inside animation frames (one draw per frame), so the bar and the fade keep running. It lasts `loadingWarmupSeconds` (CONFIG, default 1 s). Reason for time and not a frame count: the GPU's clock ramp and the JavaScript engine's optimizing compiler both depend on elapsed time, and the frame count changes with the monitor's refresh rate (the player uses 240 Hz).
4. **Every draw pass runs during the warm-up, including the ones the game skips at load.** Today the outline pass (render-webgl.js lines 1789–1806) runs only when a key has an outline, and the aim-line passes (lines 1834–1851) only when a line exists. The warm-up draws both once, with their alpha at 0 and their vertices in a dummy buffer, so nothing is visible. Their first real use then costs nothing.
5. **The warm-up ends with a GPU sync.** After the last warm-up frame, the renderer reads back one pixel (`gl.readPixels` on a 1×1 area). This makes the CPU wait until the GPU has finished the queued work. Step 3 is done only after this read.
6. **Nothing from the warm-up stays in the game.** The dummy line and the outline alpha are cleared before the warm-up resolves, and the renderer is marked dirty so the next real draw writes the real data.
7. **Timeout still applies.** The 5 s fallback (`loadingTimeoutSeconds`) covers the warm-up too. If the warm-up is slow, the screen fades out at 5 s, as before.
8. **No WebGL, no warm-up.** If `renderer.kind` is not `"webgl"`, the screen goes at once (unchanged from plan 047).
9. **The orchestra hit is still not part of the load.** Plan 045's pitch warm-up still starts at the first click. The hit's audio loads at the first `ensureAudio()` call, as now.

### Must not change
- The look of the scene: the warm-up draws the same passes with the same data. Only the dummy pieces (section 3.1, step 4) are new, and they are invisible.
- The frame loop's rules (plans 034 and 044): when a frame is requested, what the dirty flags do, and the early return in `draw()`.
- The fonts, the atlases, `renderer.fontsReady`, and the Bowlby pre-build (plan 046).
- The scene, scoring, the pool, the drain, the pause, the orchestra hit (plans 040, 044, 045).
- All other CONFIG names and defaults. The only new CONFIG value is `loadingWarmupSeconds`.

### Out of scope
- Finding which of the causes in section 2 is the largest. The fix covers all of them (decision 4 and 5). Measuring the split is optional and is not part of this plan.
- Reducing the cost of a frame (MSAA, the room, the score's rebuild). That is a separate plan if the lag remains after this change.
- Anything in `docs/ideas.txt`.

---

## 2. Investigation: why the lag happens after the fade

### 2.1 What the screen waits for today (script.js lines 226–243)
- Step 1: `createWebglRenderer()` returned (synchronous).
- Step 2: `renderer.fontsReady` resolved. Its `.then` (render-webgl.js lines 1002–1007) runs `rebuildAtlases()` and builds the street atlas, then marks the renderer dirty.
- Step 3: two `requestAnimationFrame` calls after step 2.

The screen never waits for the GPU. WebGL calls return to JavaScript before the GPU has run them. Texture uploads, mipmap generation, and the first use of each shader pipeline are all queued work. The fade starts when the JavaScript side is done, so this work can still be running (and visible as stutter) when the screen leaves.

### 2.2 What is drawn during the load, and what is not
At load, `drawFrame()` (render-webgl.js line 1748) draws these passes, because they have content:
- the room (`roomCount > 0`), the keys, the letters, the word, and the score (`scoreCount > 0`, line 1855).

These passes have no content at load, so `drawFrame()` skips them:
- the clicked-key outline (lines 1789–1806): skipped until a key is outlined.
- the aim lines, frozen and moving (lines 1834–1851): skipped until the first line is drawn.
- the bank-row street font's score runs (plan 042, `scoreStyleCount`): drawn only while a worth pulse plays.

The first real use of each of these pays the driver's first-use cost (the shader pipeline for that state, and the first upload to its buffer). That cost lands in the middle of play, at the first key outline, the first aim line, or the first pulse. This matches the earlier report that the lag is at the pulse.

### 2.3 Other possible causes
- **The JavaScript engine's optimizing compiler.** The draw path (`drawFrame`, `rebuildScore`, the buffer builders) runs only one or two frames before the screen leaves, so early frames run in the engine's slower tiers. This decays over the first second. Not measured.
- **The GPU clock.** On a laptop or a power-saving GPU, the first second of heavy draws can run slower until the clock ramps up. Not measured. Only a warm-up over time can absorb this.
- **Ruled out: the fonts and the atlases.** The atlases are 64 px glyphs in an 8-column grid (render-webgl.js lines 16–18), so each build is small. They already finish during the load (`fontsReady`).
- **Ruled out: the orchestra hit.** Its audio loads at the first click, not at page load (script.js `ensureAudio()`), so it is not part of the post-load lag.
- **Not confirmed: the resize handler.** No resize is expected during the load. Not checked in a running page.

### 2.4 Measurement status
A live measurement was attempted in the built-in browser pane, but the pane was hidden, which pauses the page's animation frames and its load timing. Its numbers are not valid, so none are reported here. The cause ranking in section 2.2 and 2.3 comes from reading the code. To confirm it on the player's machine: open the page in Chrome or Firefox, start a Performance recording, refresh, and watch the first 3 seconds for long main-thread tasks and for GPU work after the loading screen leaves.

---

## 3. Changes

### 3.1 `render-webgl.js`: a warm-up method on the renderer

Add a method `warmUp()` to the renderer object (render-webgl.js, the object returned at line 1939), with these steps:

1. Return a promise. It resolves when the warm-up is done.
2. If `lost` is true, resolve at once.
3. Frame 1 of the warm-up is a normal `drawFrame()`. It clears the pending rebuilds (`frozenDirty`, `movingDirty`, `scoreDirty`), so the dummy frames below never meet a pending rebuild.
4. Add one flag, `warmingUp`, in the renderer's state. Read it in the outline gate only (render-webgl.js line 1793): `if (layoutReady && (outlineShown || warmingUp))`. The aim-line gate (line 1834) needs no change, because the dummy counts below make it true.
5. Save the current counts, then for each dummy frame: write one 6-vertex dummy triangle at the origin, alpha 0, into `lineFrozenBuf` and into `lineMovingBuf` (7 floats per vertex, same layout as the real data). Set `lineFrozenCount = 6` and `lineMovingCount = 6`. Set `warmingUp = true`, call `drawFrame()`, set `warmingUp = false`. Do not call `rebuildFrozenBuffer()` or `assembleMovingBuffer()` in these frames: `drawFrame()` calls them only when their dirty flags are set, and they are clear after step 3. Do not change any dirty flag during the dummy frames.
6. The outline alphas are set to 0 for the dummy frames and restored to their saved values afterwards (`outlineAlpha` holds 26 values).
7. Run the dummy frames with `requestAnimationFrame`, one per frame, for `CONFIG.loadingWarmupSeconds` (clamped to 0 or more, measured with `performance.now()` from the first dummy frame). If it is 0, skip the dummy frames and go to step 9.
8. After the last dummy frame, restore the counts (`lineFrozenCount`, `lineMovingCount`) to the values saved in step 5 (0 at load), restore the outline alphas, and set `frozenDirty`, `movingDirty` and `outlineDirty` to true, so the next real draw writes the real data over the dummy bytes. Call `markDirty()`.
9. GPU sync: read one pixel (`gl.readPixels` of a 1×1 area from the default framebuffer). This waits until the GPU has finished the queued work. Then resolve the promise.
10. Use the existing buffers and programs. Do not allocate new GPU objects.
11. No dummy is needed for the street font's score range (plan 042). Its texture is uploaded during `fontsReady` (step 2 of the loading screen), and the score program is already used by the number at load.
12. The warm-up runs only at page load, before any line or key outline exists, so the dummy writes cannot overwrite real data.

### 3.2 `script.js`: step 3 uses the warm-up

In the startup block (lines 226–243):
- Replace the two-frame wait in step 3 with: `renderer.warmUp()`, started when `renderer.fontsReady` resolves. When it resolves, call `finishLoadingStep()`.
- Step 1 and step 2 stay as they are.
- The timeout, the input hold, the fade, and the removal (plan 047) stay as they are.

### 3.3 `script.js`: CONFIG

Add one value next to `loadingFadeSeconds` and `loadingTimeoutSeconds`:
- `loadingWarmupSeconds: 1,` `// seconds. The loading screen draws the whole scene for this long before it fades out, so the first seconds of play are not slow. 0 = no warm-up time (one GPU sync only).`

Read it with `Math.max(0, Number(…) || 0)`.

### 3.4 `docs/project_rules.txt`: the LOADING SCREEN section

Update the section added by plan 047 (directly before `WEBGL RENDERER`):
- Change the step description to: the renderer is built, the fonts are loaded and their atlases are built, and the scene has been drawn with every pass for `loadingWarmupSeconds` (default 1 s), with the GPU finished.
- Add `loadingWarmupSeconds` to the CONFIG names at the end of the section.

### 3.5 `info.txt`

Set `version` to `0.31.1`.

---

## 4. Testing

1. Refresh with the cache warm. The loading screen must stay for about 1 s more than before, then fade out. The first worth pulse, the first key outline, and the first aim line must not stutter.
2. Refresh with the cache cleared. Same result.
3. Set `loadingWarmupSeconds` to `0`. The screen fades after one GPU sync. Report whether the post-fade stutter is back. This tells us how much the warm-up time matters.
4. Set `loadingTimeoutSeconds` to `2` while `loadingWarmupSeconds` is `5`. The screen must fade out at 2 s. The warm-up must stop cleanly, with no error in the console.
5. Click a key (outline) and draw a line right after the fade. There must be no stutter on the first outline or the first line.
6. Play a worth pulse right after the fade. The pulse must not stutter on the first use of the street font.
7. The scene must look the same as before. No visible dummy line or outline may appear at any time.
8. Check in Chromium and in Firefox.
9. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. They need a person to look and feel the first seconds of play.
