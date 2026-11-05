# 047 — Loading screen: always shown on page load, then fades into the game

**Status:** approved, second pass done (the game has no keyboard listeners, so only mouse input is held; line numbers updated), ready for implementation. No code changed yet.
**Current project version:** `0.30.0` (plan 046, the loading bar, is in).
**Implementation version:** `0.31.0` (minor: the load behavior changes; the bar now always shows and the game fades in).
**Touches:** `index.html` (the loading element, its id and content), `style.css` (the loading screen rules), `script.js` (CONFIG: two values added, `loadingBarDelayMs` removed; the startup block near line 189 is rewritten), `docs/project_rules.txt` (one new section, LOADING SCREEN, before WEBGL RENDERER), `info.txt` (version). `render-webgl.js` is not changed: `renderer.fontsReady` already exists from plan 046.
**Supersedes:** plan 046's show-after-delay behavior, its two-step bar, and its `loadingBarDelayMs` value. The `fontsReady` promise and the Bowlby atlas pre-build from 046 stay.

---

## 1. Goal

Every page load or refresh shows a black screen with a thin white bar in the center. The screen stays until the game is ready, then fades out and reveals the game. The game keeps running underneath while the screen is up, so nothing is delayed except what the player sees.

Today the first second or two after a refresh is laggy. This plan hides that lag behind the screen, as long as the lag ends before the screen fades out. (Decision 3 covers the frames right before the fade.)

### Decisions
1. **Always shown.** There is no delay before the screen appears, and no check of whether the load is slow. The screen is shown on every load. This replaces plan 046's 300 ms delay, so `loadingBarDelayMs` is removed from CONFIG.
2. **Three steps, equal width, bar fills from left to right:**
   - Step 1: the renderer is built (`renderer` exists when `script.js` reaches the startup block).
   - Step 2: `renderer.fontsReady` resolves (the three fonts are loaded, the Bowlby One atlas is built).
   - Step 3: the game has drawn two frames after step 2. This is when the first frames have been drawn, so the lag at the start is over by the time the screen leaves.
   The bar's width is `completed / 3` as a percentage, with a 150 ms width transition.
3. **Wait for two frames after the fonts.** Step 3 waits for two `requestAnimationFrame` calls after step 2. That covers the first game frames, which is where the lag shows. It is a fixed wait of two frames, not a timer.
4. **Fade out, then remove.** When step 3 is done, the screen fades out over `loadingFadeSeconds` (CONFIG, default 0.5 s), then the element is removed from the page. The fade duration is set on the element at the start of the fade, so the CSS and CONFIG agree.
5. **Fallback.** If the steps are not all done after `loadingTimeoutSeconds` (CONFIG, default 5 s), the screen fades out anyway. This stops a stalled font request from keeping the player on a black screen forever. The timeout starts when the page starts loading (the startup block).
6. **Input is held while the screen is up.** Mouse events do not reach the game until the screen starts to fade. The screen listens in the capture phase on `window` for `mousedown`, `mouseup`, and `click`, and stops them from propagating. The listeners are removed when the screen is removed. The game has no keyboard listeners, so only mouse input needs holding. Reason: the `mousedown` handler (script.js line 3692) calls `ensureAudio()` and `requestPointerLock()`, and a click during loading would start audio or lock the pointer before the player can see the game.
7. **Look.** A full-page black screen (`#000`, `position: fixed; inset: 0`, above everything). In the center, a bar 240 px wide and 2 px tall. The track is `rgba(255, 255, 255, 0.15)` so the bar's length is visible while empty. The fill is solid `#ffffff`. No text, no logo, no spinner, no sound.
8. **No WebGL, no game.** If `renderer.kind` is not `"webgl"`, the screen is removed at once, so the existing "WebGL2 is required" message shows, as today.
9. **The warm-up from plan 045 is not part of the load.** It still starts at the first click, so the screen does not wait for audio.

### Must not change
- The renderer, the atlas code, the font loads, and the Bowlby pre-build from plan 046.
- The scene, the game loop, scoring, the pool, the drain, the pause, and the sound (plans 040, 044, 045).
- All other CONFIG names and defaults.

### Out of scope
- Finding the root cause of the lag. This plan hides it. If the lag continues after the screen fades out, that is a separate issue to investigate.
- A minimum display time. The screen leaves as soon as the game is ready (decision 2 and 3).
- Showing the screen again on later font changes or context loss (`rebuildAtlases()` after a font change). It is for page load only.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `index.html` line 14 holds `<div id="loadingBar" class="loading-bar" …>` with one fill child. Plan 046 added it.
- `style.css` has `.loading-bar`, `.loading-bar.is-shown`, `.loading-bar.is-done`, and `.loading-bar-fill` (lines 34–58 as of plan 046).
- `script.js` line 8 holds `loadingBarDelayMs: 300`. Lines 189–222 hold the bar's code: `stepLoadingBar()`, the show timer, and the `renderer.fontsReady` hookup.
- `render-webgl.js` `requestFontLoad()` (line 991) returns a promise that always resolves (its `.catch` swallows errors). The renderer exposes it as `fontsReady` (line 1943).
- The game's `mousedown` handler (script.js lines 3629–3641) calls `ensureAudio()`, and `requestPointerLock()` when the pointer is not locked.

---

## 3. Changes

### 3.1 `index.html`

Replace the `loadingBar` element (line 14) with:

`<div id="loadingScreen" class="loading-screen" aria-hidden="true"><div class="loading-screen-bar"><div class="loading-screen-fill"></div></div></div>`

It stays directly after the `<main id="scene">` element.

### 3.2 `style.css`

Replace the `.loading-bar` rules (plan 046) with:

- `.loading-screen`: `position: fixed; inset: 0; background: #000; z-index: 1000; display: flex; align-items: center; justify-content: center; opacity: 1;`
- `.loading-screen.is-done`: `opacity: 0;`
- `.loading-screen-bar`: `width: 240px; height: 2px; background: rgba(255, 255, 255, 0.15);`
- `.loading-screen-fill`: `height: 100%; width: 0; background: #ffffff; transition: width 150ms linear;`

The opacity transition duration is set in JavaScript (3.3, decision 4), not in CSS.

### 3.3 `script.js`: CONFIG

- Remove `loadingBarDelayMs: 300` (line 8).
- Add two values next to it, with comments:
  - `loadingFadeSeconds: 0.5,` `// seconds. The loading screen fades out over this long when the game is ready. 0 = at once.`
  - `loadingTimeoutSeconds: 5,` `// seconds. The loading screen fades out after this long even if the game is not ready. 0 = no timeout.`

Use `Math.max(0, Number(…) || 0)` when reading them.

### 3.4 `script.js`: the startup block (replace lines 189–222)

Replace the plan 046 bar code with one block that does this:

1. Get `loadingScreen` and its fill. If the element is missing, do nothing else (the game runs as before).
2. Install the input holds (decision 6): capture-phase listeners on `window` for `mousedown`, `mouseup`, `click` that call `stopPropagation()` while the screen is up. Keep the function references so they can be removed.
3. Keep a count of steps done, starting at 0. A function `finishLoadingStep()` adds one, sets the fill's width to `count / 3` as a percentage, and when the count reaches 3 starts the fade.
4. Step 1: call `finishLoadingStep()` now, because the renderer exists. If `renderer.kind !== "webgl"`, remove the screen at once and stop (decision 8).
5. Step 2: `Promise.resolve(renderer.fontsReady).then(finishLoadingStep)`.
6. Step 3: after step 2, wait for two `requestAnimationFrame` calls, then call `finishLoadingStep()`.
7. The timeout: `setTimeout(startLoadingFade, loadingTimeoutSeconds × 1000)`, if the value is greater than 0. Clear it when the fade starts.
8. `startLoadingFade()`: if the fade has already started, do nothing. Otherwise set `loadingScreen.style.transitionDuration` to `loadingFadeSeconds + "s"`, add `is-done`, remove the input holds, and after `loadingFadeSeconds × 1000` ms (or at once when it is 0) remove the element.

### 3.5 `docs/project_rules.txt`

Add a new section directly before the `WEBGL RENDERER` heading (line 459, with a blank line after the previous section), with this text:

LOADING SCREEN
--------------
- Every page load or refresh shows a full-page black screen with a thin white bar in the center. The bar fills in three steps: the renderer is built, the fonts are loaded and the street font's atlas is built, and two frames have been drawn after that.
- When all three steps are done, the screen fades out over `loadingFadeSeconds` (default 0.5 s) and is removed. If the steps are not done after `loadingTimeoutSeconds` (default 5 s), it fades out anyway.
- While the screen is up, mouse input does not reach the game.
- `loadingFadeSeconds` and `loadingTimeoutSeconds` are CONFIG values.

### 3.6 `info.txt`

Set `version` to `0.31.0`.

---

## 4. Testing

1. Refresh the page with the cache cleared. The black screen with the bar must appear at once, fill in three steps, and fade out to the game. There must be no text on the screen.
2. Refresh with the cache warm. The screen must still appear and fade out. It must not flash the game before it.
3. Throttle the network in the browser's devtools so the fonts take a long time. The bar must stop at one step, and the screen must fade out after 5 s even though the fonts are still loading.
4. Set `loadingTimeoutSeconds` to `0`. The screen must wait for all three steps, with no timeout.
5. Set `loadingFadeSeconds` to `0`. The screen must disappear at once, with no fade.
6. During the screen, click the mouse. Nothing in the game must happen (no pointer lock, no line started, no sound). After the fade, clicks must work as before.
7. The first 1–2 seconds after a refresh must not show any lag on the game, because the screen covers them. Note any lag that appears after the fade and report it; it is not part of this plan.
8. Set the WebGL renderer to unavailable (or check with a browser that has no WebGL2). The screen must go at once, and the existing message must show.
9. Check in Chromium and in Firefox.
10. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The visual checks need a person to look at the screen.
