# 046 — Minimal loading bar on page load

**Status:** implemented as 0.30.0. Superseded in part by plan 047: the bar now always shows as a full black screen and fades into the game, and the 300 ms delay (`loadingBarDelayMs`) is removed. The font promise and the Bowlby pre-build from this plan stay.
**Current project version:** `0.29.0` (plan 044 is in; plan 045 is written but not yet in).
**Implementation version:** `0.30.0` (minor: a new visible element on load).
**Touches:** `index.html` (one element, one line), `style.css` (the bar's rules), `render-webgl.js` (`requestFontLoad()` returns its promise, line 990), `script.js` (the bar's steps and removal, near the renderer creation at line 187), `info.txt` (version). No change to the scene, the game loop, scoring, audio, or any CONFIG name or default, except the one new CONFIG value listed in 3.2.
**Builds on:** the renderer's font loading (`requestFontLoad()`, `rebuildAtlases()`), and the Bowlby One street font from plans 041 and 042.

---

## 1. Goal

When the page is loaded or refreshed, show a thin bar with no text while the game gets ready. The bar fills as steps finish, then fades out and is removed.

What the game waits on at load, in the order it happens today:
1. The renderer is built (`createWebglRenderer()`, script.js line 187). This is synchronous and is normally instant.
2. The three font loads (`requestFontLoad()`, render-webgl.js line 990): JetBrains Mono 400 and 700, and Bowlby One 400. These come from Google Fonts, so they are the part that can take a moment on a refresh. The Bowlby One atlas is then built during the load (decision 3), so the first worth pulse does not pay for it. Today that atlas is built on the first worth pulse that uses it (render-webgl.js line 1636), which is a one-time hitch.

The orchestra hit's audio is not part of the load. It loads at the first click (plan 045 covers its warm-up), so the bar does not wait for it.

### Decisions
1. **Appears only after 300 ms.** A load that finishes sooner shows no bar, so there is no flicker. This is the minimal choice: the bar appears only when the wait is noticeable.
2. **Two steps, equal width.** Step 1: the renderer is built (instant in practice). Step 2: the three fonts are loaded and the Bowlby One atlas is built (these finish together, in the same moment, so the bar goes from half to full in one jump). The bar's width is the completed steps divided by two, with a short width transition (150 ms). In practice the bar shows the wait for the fonts. It does not try to show a fake percentage.
3. **Pre-build the Bowlby One atlas during the load** (step 3). Right after the font loads, in `requestFontLoad()`'s `.then` and after the game font's `rebuildAtlases()`, call `atlasFor(CONFIG.bankRowPulseStyleFontFamily || CONFIG.fontFamily, 400)`. The first worth pulse then finds the atlas already built.
4. **Fades out and is removed.** When all three steps are done, the bar fades over 200 ms, then the element is removed from the page.
5. **It is an overlay.** The scene and the game loop are not changed, and the game draws underneath the bar as it does now. Nothing waits for the bar.
6. **Look:** a 2 px tall line, 240 px wide, centered horizontally and vertically on the page, on the black background. The fill is `#ffffff` at 0.6 opacity. No text, no spinner, no sound.
7. **No WebGL, no game:** if `renderer.kind` is not `"webgl"`, the bar is removed at once, because the page only shows its message in that case (script.js line 3630).
8. **One new CONFIG value:** `loadingBarDelayMs: 300`, the time before the bar appears, so it can be tuned by hand like the other values. `0` shows it at once.

### Must not change
- The scene, the game loop, the renderer's drawing, and the atlas code, except for the one pre-build call in decision 3.
- The sound, and the hit's loading (plan 045).
- Scoring, the pool, the drain, the pause, and all existing CONFIG names and defaults.
- The fonts (`fontFamily`, `bankRowPulseStyleFontFamily`) and the Google Fonts request in `index.html`.

### Out of scope
- A percentage, a label, a logo, or a spinner.
- Showing the bar again on a later rebuild (`rebuildAtlases()` after a font change). The bar is for page load only.
- Anything in `docs/ideas.txt`.

---

## 2. How it works today (read before editing)

- `index.html` has the `<main id="scene">` and no loading element. The page is black (`style.css` line 13).
- `render-webgl.js` line 990, `requestFontLoad()`, calls `document.fonts.load` for the game font at 400 and 700 and the street font at 400, then in `.then` calls `rebuildAtlases()` (only if the game font has not changed) and sets `scoreDirty` and `markDirty()`. It does not return the promise today.
- `rebuildAtlases()` (render-webgl.js line 977) clears the atlas cache, so the street atlas must be built after it, never before.
- `renderer.kind` tells whether WebGL2 is available (script.js line 3630 uses it).

---

## 3. Changes

### 3.1 `index.html`

Add one element directly after the `<main id="scene">` element:

`<div id="loadingBar" class="loading-bar" aria-hidden="true"><div class="loading-bar-fill"></div></div>`

### 3.2 `script.js`: one CONFIG value

Add `loadingBarDelayMs: 300,` near the other startup or display values in CONFIG, with the comment: `// ms. The loading bar appears only if the page is still loading after this long. 0 = at once.`

### 3.3 `render-webgl.js`: expose the font promise

- In `requestFontLoad()` (line 990), return the `Promise.all(…).then(…)` chain. Its early return when `document.fonts` is missing becomes `return Promise.resolve();`, so the caller always gets a promise.
- In its `.then`, after the existing `rebuildAtlases()` and `markDirty()` calls, call `atlasFor(CONFIG.bankRowPulseStyleFontFamily || CONFIG.fontFamily, 400)` (decision 3). Keep the existing guard for the game font's rebuild.
- At the startup call (line 1906, `requestFontLoad();`), store the return value: `const fontsReady = requestFontLoad();`. Keep it in the same scope as the renderer object.
- In the renderer object (line 1936, `const renderer = { kind: "webgl", … }`), add `fontsReady,` so `script.js` can wait on it. The `renderer.kind` check in `script.js` already covers the case where WebGL is not available.

### 3.4 `script.js`: drive the bar

Near the renderer creation (line 187):

1. Get `loadingBar` and its fill. Set a timer for `CONFIG.loadingBarDelayMs` (clamped to 0 or more). When it fires, add a class that shows the bar, unless the three steps are already done.
2. Step 1 is done right away, since the renderer exists. If `renderer.kind !== "webgl"`, remove the bar at once and stop.
3. Step 2 is done when `renderer.fontsReady` resolves (the Bowlby atlas call in 3.3 runs inside that promise, before it resolves). Each step sets the fill width to `completed / 2` as a percentage.
4. When both are done, clear the delay timer if it has not fired. If the bar is showing, add the fade class; after 200 ms remove the element.

Use the same naming and comment style as the surrounding code.

### 3.5 `style.css`

- `.loading-bar`: fixed at `left: 50%; top: 50%; transform: translate(-50%, -50%)` (centered on the page); width 240 px, height 2 px; background `rgba(255, 255, 255, 0.15)`; `opacity` 0 until shown; a `transition` on opacity.
- `.loading-bar.is-shown`: opacity 1.
- `.loading-bar.is-done`: opacity 0, with a 200 ms transition.
- `.loading-bar-fill`: height 100%, background `rgba(255, 255, 255, 0.6)`, width 0, with a 150 ms width transition.

### 3.6 `info.txt`

Set `version` to `0.30.0`.

---

## 4. Testing

1. Refresh a cold page (clear the cache first). The bar should appear after 300 ms only if the load is slow, fill in three steps, then fade and disappear. No text should appear.
2. Refresh a warm page. The bar should not appear at all, because the load finishes before 300 ms.
3. Set `loadingBarDelayMs` to `0`. The bar should appear at once on a slow load.
4. Throttle the network in the browser's devtools so the fonts are slow. The bar should stay at one step until the fonts load, then move to two and three.
5. Play the first worth pulse. The Bowlby One glyphs should appear without a hitch that the first pulse did not have before (the atlas was built during the load).
6. Check in Chromium and in Firefox.
7. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. Do not add a debug log to the game.

## Verification

Not done yet. The checks in section 4 are run after the change is implemented. The visual checks need a person to look at the screen.
