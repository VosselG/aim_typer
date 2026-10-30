# 025 — Remove confetti

**Status:** implemented in `0.7.0`. See the verification section at the end.
**Current project version:** `0.6.6`.
**Implementation version:** `0.7.0` — removing a feature is a behavior change, so a minor bump per `CLAUDE.md`.
**Builds on:** `0.6.6`. Confetti was added by plan 002 and has been disabled by default (`confettiEnabled: false`) since then, so removing it must not change anything visible in normal play.

---

## 1. Goal

Remove the confetti / symbol-burst feature and everything that exists only to support it, from the app and from the current project rules. Change nothing else.

Because `confettiEnabled` is already `false`, the game should look and play exactly the same after this change. The only differences are: a smaller `CONFIG`, no `window.setAimTyperConfetti`, two fewer overlay layers in the DOM, and less code.

---

## 2. Inventory — everything related to confetti

Found by searching `index.html`, `script.js`, `style.css`, `info.txt`, `CLAUDE.md`, `docs/project_rules.txt`, `docs/ideas.txt`, `docs/notes.txt`, and `assets/`. Line numbers are from `0.6.6` and will drift; find each item by its text.

### 2.1 `index.html`

| Item | What to do |
| --- | --- |
| `<div id="confettiKeyboard" class="keyboard keyboard-layer keyboard-confetti" aria-hidden="true"></div>` (inside `.keyboard-stack`) | Delete the line. |
| `<div id="confettiScreen" class="confetti-screen-layer" aria-hidden="true"></div>` (body level, between `#flickDebugReadout` and the crosshair) | Delete the line. |

### 2.2 `script.js`

| Item | What to do |
| --- | --- |
| `CONFIG`: `confettiEnabled`, `confettiCount`, `confettiShootDistance`, `confettiShootDuration`, `confettiFloatDistance`, `confettiFloatDuration`, `confettiFontSize`, `confettiSymbols`, `confettiColors` (nine lines, between `fontFamily` and `environmentEnabled`) | Delete all nine lines. Keep the blank line that separates the neighboring groups so the spacing stays tidy. |
| `const confettiKeyboard = document.getElementById("confettiKeyboard");` | Delete. |
| `const confettiScreen = document.getElementById("confettiScreen");` | Delete. |
| `confettiKeyboard.innerHTML = keyboard.innerHTML;` | Delete. |
| `const confettiKeys = [...]` and `const confettiKeyByLetter = new Map(...)` | Delete both. |
| The comment above the `innerHTML` copies: "All three layers sit inside ONE world…" | Change "three" to "two" (the layers left are `activeKeyboard` and `outlineKeyboard`). |
| The `[...confettiKeys, ...activeKeys, ...outlineKeys].forEach(...)` that sets `tabIndex` and removes `aria-label` | Change to `[...activeKeys, ...outlineKeys].forEach(...)`. |
| `ensureFlickDebugReadoutEl()` uses `document.getElementById("confettiScreen")` as the insert anchor | Replace the anchor with the crosshair so the element keeps the same document order: `const anchor = document.querySelector(".crosshair");` then keep `document.body.insertBefore(element, anchor || null);`. Do not leave any reference to `confettiScreen`. |
| `copyWarpToOverlays()`: `confettiKeyByLetter.get(letter),` in the `overlayKeys` array | Delete that entry. The array becomes `[activeKeyByLetter.get(letter), outlineKeyByLetter.get(letter)]`. |
| `fireAtCrosshair()`: the line `burstConfetti(key);` | Delete the line. Change nothing else in that function. |
| The comment above `applyView()`: "The keyboard, active-key overlay, confetti overlay, and enclosure all inherit…" | Remove "confetti overlay," so it reads "The keyboard, active-key overlay, and enclosure all inherit…". |
| `function randomFrom(items)` | Delete. Its only callers are inside `burstConfetti()` (confirmed by search). |
| The whole confetti block, from `const activeParticles = [];` through the closing brace of `burstConfetti(key)`: `activeParticles`, `particleFrameId`, `easeOutCubic`, `rectsOverlap`, `removeParticle`, `clearConfetti`, `setConfettiEnabled`, `window.setAimTyperConfetti`, `updateParticles`, `ensureParticleLoop`, `burstConfetti` | Delete the whole block. `easeOutCubic` and `rectsOverlap` are used only by it (confirmed by search). Keep `clamp()` — it is used everywhere. |

### 2.3 `style.css`

| Item | What to do |
| --- | --- |
| Selector list `.keyboard-outline, .keyboard-confetti, .keyboard-active { position: absolute; inset: 0; pointer-events: none; }` | Remove `.keyboard-confetti,` from the list. |
| `.keyboard-outline, .keyboard-confetti { z-index: 2; }` | Becomes `.keyboard-outline { z-index: 2; }`. |
| Selector list `.keyboard-active .key::before, .keyboard-active .key::after, .keyboard-confetti .key::before, .keyboard-confetti .key::after, .keyboard-outline .key::before, .keyboard-outline .key::after { display: none; }` | Remove the two `.keyboard-confetti` selectors. |
| `.keyboard-confetti .key, .keyboard-active .key, .keyboard-outline .key { pointer-events: none; }` | Remove `.keyboard-confetti .key,`. |
| `.confetti-world-anchor { … }` rule | Delete the whole rule. |
| `.confetti-screen-layer { … }` rule (`z-index: 5000`) | Delete the whole rule. |
| `.confetti-screen-particle { … }` rule | Delete the whole rule. |

Leave `.keyboard-layer`, `.keyboard-base`, `.keyboard-active` and `.keyboard-outline` styling otherwise untouched.

### 2.4 `docs/project_rules.txt` (current project spec)

| Item | What to do |
| --- | --- |
| The whole section `Confetti / symbol burst` (heading, underline, and every bullet down to the `confettiColors` parameter line) | Delete the section and its trailing blank line. |
| In `3D world and visual layer architecture`: the five bullets that start "The confetti proxy anchors…", "Visible confetti glyphs are composited…", "Confetti must never use the cursor/crosshair…", "Grey/dark-grey and preview keys must never occlude confetti.", "The active white target is the only key allowed to visually occlude confetti…" | Delete those five bullets. Keep the other bullets in that section, including "Do not reintroduce sibling keyboard worlds, isolation, flattening, or other stacking fixes…". |
| In `RENDERING PERFORMANCE`: "The overlay keyboard copies (outline, confetti, active) carry no text content…" | Change "(outline, confetti, active)" to "(outline, active)". |
| In `CLICKED KEY OUTLINES`: "…that copies the keyboard curve, like the confetti and active layers." | Change to "…like the active layer." |
| New short section, placed right after `Design intent` | Add the section in 7.1 below. |

### 2.5 Historical plans — leave alone

`docs/implement-plans/` has 17 files that mention confetti (the plans for the enclosure, world grid, key pop, banking, rendering performance, and others). They are the implementation history. **Do not edit them.** The one exception is plan 002, which is the confetti plan itself: add a single sentence to its `**Status:**` line (see 7.2). Do not touch `docs/ideas.txt` or `docs/notes.txt` (they contain no confetti references).

---

## 3. What must stay (do not remove these)

These look confetti-adjacent but are used by the rest of the app:

- **`activeKeyboard` and `activeKeys` / `activeKeyByLetter`.** The active layer draws the current target key on top (pop, hover, hit flash). It is not a confetti feature. Its z-index (3) and CSS stay.
- **`outlineKeyboard`** and the clicked-key outlines.
- **`keyPopDepth`.** The confetti code read it, but the key pop uses it too.
- **`clamp()`**, `performance.now()` use elsewhere, `window.requestAnimationFrame` loops for aim lerp and bank transfers.
- **The `.key.next-letter` class.** Used by key state styling and hit testing.
- **`#flickDebugReadout`** in `index.html`. Only its dynamic insert anchor changes (see 2.2).
- **All sound code.** Unrelated.

---

## 4. Behavior after the change

- The game looks and plays exactly as before (confetti was off by default).
- The DOM has one fewer overlay keyboard layer (three keyboard layers remain: base, outline, active) and no `#confettiScreen`.
- `window.setAimTyperConfetti` no longer exists. Calling it from DevTools throws "not a function". That is expected.
- `CONFIG` has no `confetti*` keys. Any old DevTools snippet that sets them simply does nothing.
- Z-order is unchanged. The confetti layer shared z-index 2 with the outline layer and never overlapped the others in a way that mattered once disabled; the base (1), outline (2) and active (3) layers keep their values.

---

## 5. Implementation steps

1. `index.html`: delete the two confetti elements (2.1).
2. `script.js`: make the changes in 2.2, working top to bottom. Fix the flick-debug anchor and `copyWarpToOverlays()` before deleting the confetti block so nothing references a deleted name mid-way.
3. `style.css`: make the changes in 2.3.
4. Search `index.html`, `script.js` and `style.css` for each of these (case-insensitive) and confirm **zero** matches: `confetti`, `particle`, `randomFrom`, `easeOutCubic`, `rectsOverlap`, `burstConfetti`, `setAimTyperConfetti`.
5. Docs and version (section 7).
6. Test (section 6) and clean up.

---

## 6. Tests

Report real results for each. Do not claim a pass without evidence.

### 6.1 Static

- `node --check script.js` passes.
- The zero-match searches in step 4 pass.
- `git diff` touches only `index.html`, `script.js`, `style.css`, `info.txt`, `docs/project_rules.txt`, plan 002 (one sentence) and this plan file. No other files.

### 6.2 Page load

Serve the project over local HTTP on one specific port and open `index.html` at a fixed 1280×800 viewport (resize the pane, then reload). Confirm:

- no console errors on load;
- `document.getElementById("confettiKeyboard")` and `document.getElementById("confettiScreen")` are both `null`;
- the three remaining keyboard layers (`#keyboard`, `#outlineKeyboard`, `#activeKeyboard`) each have 26 keys;
- `typeof window.setAimTyperConfetti === "undefined"`;
- `Object.keys(CONFIG).filter(k => k.startsWith("confetti")).length === 0`;
- `typeof burstConfetti`, `typeof randomFrom`, `typeof easeOutCubic` and `typeof rectsOverlap` are all `"undefined"`.

### 6.3 Gameplay still works (real-pipeline test)

Use the same shims plan 024 section 8.3 uses (rAF on `setTimeout` 16 ms, `aimedKey` by aim geometry, fake pointer lock, stub `AudioContext`, key centers by scanning `aimInsideKeyBase`). Play the word "river" with synthetic `mousemove` flicks and `fireAtCrosshair()`:

- every correct click advances the word (`typed` grows) and the next word loads after the last letter;
- the active layer shows the next target (`#activeKeyboard .key.next-letter` exists and moves each click);
- a clicked-key outline appears (`#outlineKeyboard .key.has-outline` exists after a correct click);
- an aim line is drawn for a landed flick and the sound code runs without errors;
- the console shows no errors during the whole play-through.

### 6.4 Flick debug readout

Set `CONFIG.flickDebugEnabled = true` and trigger `applyConfig()` (or reload with it set in a temporary copy of the value in the page console before first use). Confirm the `#flickDebugReadout` element exists, is in `document.body`, and appears before the `.crosshair` element in document order. This checks the anchor change.

### 6.5 Look

Take one screenshot of the page at 1280×800 and confirm the keyboard, word, score and crosshair render normally and nothing is missing or shifted. A before/after pixel comparison is not required, because confetti was off by default.

### 6.6 Cleanup (mandatory)

The user's PC was strained by leftover test servers earlier.

- Use a specific port for any local server, and stop every server you started when done.
- Confirm with `Get-NetTCPConnection -State Listen` that nothing is still listening on the ports you used, and that no python, node or headless-browser process you started is left.
- Reset the preview viewport and close the preview tab.
- Say in the final summary that you checked.

---

## 7. Documentation and version

### 7.1 New rules section (add to `docs/project_rules.txt` after `Design intent`)

```text
Removed features
----------------
- Confetti / symbol burst was removed in 0.7.0 (plan 025), along with its CONFIG values, overlay layers, screen layer, and `setAimTyperConfetti`. Do not reintroduce it unless the user explicitly asks.
```

### 7.2 Plan 002

Append one sentence to plan 002's `**Status:**` line only: `Confetti was removed in 0.7.0 by plan 025.` Do not edit anything else in plan 002 or any other historical plan.

### 7.3 Version

`info.txt`: `0.6.6` → `0.7.0`.

### 7.4 This file

At the end of this file, add a short `## Implementation verification` section with the real results from section 6, and update the `**Status:**` line to say it was implemented.

Do not edit `docs/ideas.txt`.

---

## 8. Out of scope

- Any change to gameplay, scoring, aim lines, outlines, key pop, sound, the enclosure, or the debug readout beyond its insert anchor.
- Removing or restyling the active or outline keyboard layers.
- Editing historical plans other than the single plan 002 sentence.
- New features, replacement effects, or new CONFIG values.
- Touching `CLAUDE.md` or `AGENTS.md`. Leave them exactly as they are, even though git shows `AGENTS.md` as deleted and `CLAUDE.md` as new.
- Committing anything.

---

## 9. Risks

1. **Missed reference.** A leftover reference to a deleted name would throw at load. The zero-match searches and the page-load test (6.1, 6.2) cover this.
2. **Flick debug readout placement.** Its dynamic insert used `#confettiScreen` as an anchor. If the anchor were simply deleted the readout would still be created, just at the end of the body, and its `z-index` is fixed, so the risk is low. Section 6.4 checks the exact order.
3. **Stacking.** Removing the confetti layer should not change stacking because the remaining layers keep their z-index values. Section 6.3 and 6.5 check that the target key and outlines still draw.
4. **DevTools habit.** `setAimTyperConfetti(...)` will now throw. This is intended.
5. **Roles.** Claude wrote this plan without touching code; Haiku implements it.

---

## 10. Approval checklist

- [ ] Both confetti elements are gone from `index.html`.
- [ ] All confetti state, functions, CONFIG keys, DOM references, and the `burstConfetti` call are gone from `script.js`, plus `randomFrom`, `easeOutCubic`, `rectsOverlap`.
- [ ] The flick debug readout anchor uses the crosshair; nothing references `confettiScreen`.
- [ ] All confetti CSS is gone; the remaining layer selectors and z-index values are otherwise unchanged.
- [ ] Zero matches for the search terms in the three app files.
- [ ] `project_rules.txt` is updated as listed; historical plans untouched except the one sentence in plan 002.
- [ ] `info.txt` is `0.7.0`.
- [ ] Static, page-load, gameplay, debug-readout and look tests run, with real results reported.
- [ ] Servers stopped and cleanup confirmed; nothing committed.

## Implementation verification

Implemented in `0.7.0`. Tested on the page served over local HTTP at a 1280×800 viewport, with the plan 024 shims (rAF on `setTimeout`, `aimedKey` by aim geometry, fake pointer lock, stub `AudioContext`).

**Static (6.1):**
- `node --check script.js` passes.
- Case-insensitive search for `confetti`, `particle`, `randomFrom`, `easeOutCubic`, `rectsOverlap`, `burstConfetti`, `setAimTyperConfetti`: **0 matches** in `index.html`, `script.js` and `style.css`.
- The flick readout anchor is `.crosshair`. Nothing references `confettiScreen`.
- Files changed for this plan: `index.html`, `script.js`, `style.css`, `info.txt`, `docs/project_rules.txt`, plan 002 (one sentence), and this plan file. `AGENTS.md` and `CLAUDE.md` were not touched.

**Page load (6.2):**
- No console messages (errors or otherwise) on load.
- `#confettiKeyboard` and `#confettiScreen` are both `null`.
- `#keyboard`, `#outlineKeyboard` and `#activeKeyboard` each have 26 keys. The layers present are `keyboard`, `outlineKeyboard`, `activeKeyboard`.
- `typeof window.setAimTyperConfetti` is `"undefined"`. CONFIG has 0 keys starting with `confetti`.
- `burstConfetti`, `randomFrom`, `easeOutCubic` and `rectsOverlap` are all `"undefined"`. `clamp` is still a function. `keyPopDepth` is 28.

**Gameplay (6.3), word "river", four 60 ms flicks (i, v, e, r) through the input pipeline:**
- All four flicks were accepted. `typed` went `r` → `ri` → `riv` → `rive` → `river`. The word then advanced to "clear" with `typed` empty.
- The active target moved on each click: `i` → `v` → `e` → `r` → none after the word completed.
- Clicked-key outlines appeared after each correct click. The held stack had 4 outlines (`e`, `r`, `i`, `v`) at the end.
- Landed aim lines were drawn and banked to pending word points: `pendingWordPoints` = 61.52 and 20 visible aim-line segments. The sound path scheduled 26 ticks with no errors.
- Error listeners (`window` error and unhandled rejection) recorded nothing during the play-through.

**Flick debug readout (6.4):**
- With `CONFIG.flickDebugEnabled = true` and `applyConfig()`, `#flickDebugReadout` exists, its parent is `document.body`, and it comes before `.crosshair` in document order. Its header read `flick gate on | window 150ms | share 75.0% | min 1.00°`.
- One 90 ms word run added history lines: `PASS` ×4 (burst share 100%, burst 6.60°, 22.65°, 22.27°, 30.80°) and `STAY` ×1.
- With the flag set back to `false` and `applyConfig()` called, the element was removed. The follow-up read threw because `getElementById` returned `null`, which is the intended behavior. After a reload, `readoutElements` is 0.

**Look (6.5):**
- Screenshot after reload at 1280×800 (shown at 800×500): the word, the three keyboard rows, the grey next-target key, the score `0`, the crosshair dot and the enclosure grid all render. Nothing appears missing or shifted.
- A mid-play screenshot (with the debug readout on) also showed the outline frames and aim lines.
- I can judge only what the screenshots show. I did not compare against a pre-change screenshot, which the plan does not require.

**Not run:** a pixel comparison with the pre-change build.
