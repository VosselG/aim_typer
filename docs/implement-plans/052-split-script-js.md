# 052 — Split script.js into src/ files (restructure, phase 1)

**Status:** approved by the user, ready to implement.
**Current project version:** `0.33.0`.
**Implementation version:** `0.33.1` (patch: no behavior change).
**Touches:** `script.js` (becomes 26 files in a new `src/` folder, then is deleted), `index.html`, `tools/measure/ffserver.py`, `docs/project_rules.txt`, `info.txt`, one new check tool `tools/measure/split_check.js`.
**Do not touch:** `render-webgl.js` (that is a later phase), `style.css`, `CONFIG` values, the goldens, `docs/ideas.txt`, old plan files, any comment or code inside the moved text.
**Tool note:** pass `-Harness` explicitly to `tools/measure/run.ps1` (its default path fails). Do not record a "before" run. Keep testing short.

---

## 1. Goal

`script.js` is 3,910 lines in one file. Cut it into 26 files in `src/`, so each file holds one topic and is easy to open and edit. This is a **pure move**: the game must behave exactly the same, to the byte.

### The one rule that makes this safe
Cut the file only at the line numbers in section 3. **Do not edit, reorder, rename, reformat or delete anything inside the moved text.** Concatenated in the **original order** (the order of the "Original order" list in section 3), the 26 files must reproduce the old `script.js` exactly (same SHA-256). No header comments in the new files either (they would break that proof; a later plan may add them).

### Amendment (after the first attempt stopped at the hoisting audit)
`createWebglRenderer()` (in `render-webgl.js`) calls helper functions that live in `script.js` (`clamp`, `positiveNumber`, `boundedInteger`, `validHexColor`, `cssFontFamily`, `cubicBezierEase`, and what they call) **while the renderer is being created**. In one big script these were hoisted, so it worked. As separate files they must be loaded *before* the file that creates the renderer. So three whole files that hold only function declarations (plus `const`s that do nothing at load: `new Map()` and an arrow function) are **loaded earlier than their original place**: the helpers, the key pops and the score display. Moving a whole file of function declarations earlier cannot change behavior, because functions only run when called. In the table below the numbers are the **load order**; the "Original order" list after the table is the order the text had in `script.js`, which is what the concatenation proof uses. The first attempt left `src/*.js` and `tools/measure/split_check.js` behind, with the old numbering: **delete `src/` and `tools/measure/split_check.js` and redo the whole plan from step 1** (`index.html` was restored to `script.js` and `script.js` is untouched).

### Hard constraints (why it is done this way)
- **Classic `<script>` tags only. No ES modules, no `import`/`export`, no wrapping in functions, no bundler, no new dependency.** The game is played from `file://` in Firefox, and the replay and measure tools depend on every top-level name being in the one shared global scope (`replay.js` wraps functions through `window[name]` and reads globals like `bankedScore`). Classic scripts keep all of that unchanged.
- **Order is everything.** The files load in the order of their numbers. Top-level `const`/`let` run when their file loads, so the load order must be the original statement order, with one exception: the three pure-function files 03 to 05 are loaded early (see the amendment).
- **One new danger:** in one big script, function declarations are hoisted over the whole file; in separate scripts a function in a *later* file does not exist yet while an *earlier* file's top-level code runs. Section 4 step 4 is an audit for this.

### Out of scope
Splitting `render-webgl.js`, adding header comments, renaming anything, moving CONFIG values, cleaning old tools or docs.

---

## 2. Before you start

1. Confirm `info.txt` says `0.33.0`.
2. Compute the SHA-256 of `script.js` (for example `Get-FileHash script.js -Algorithm SHA256`). It must be exactly:
   `1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0`
   and the file must have exactly 3910 lines (LF line endings, ends with a newline). **If either differs, stop and report. Do not guess.**
3. Copy `script.js` to your temp directory as a safety backup (outside the project, for example `%TEMP%\script.js.052.bak`). Delete the backup at the end.

---

## 3. The split

Each new file holds the lines from its **start line** up to its **end line** in the current `script.js`. The numbers are the **load order**. Files 03, 04 and 05 are loaded earlier than where their text sits in `script.js` (see the amendment in section 1); every other file is in its original place. Every file starts with the first line shown below, and the line before each start line (in `script.js`) is a blank line, a closing `}`/`;`, or (for 07 and 08) the previous statement.

| # | File in `src/` | Start line | End line | Line must start with | Holds |
|---|---|---|---|---|---|
| 01 | `01-config.js` | 1 | 164 | `// -----` (then `// aim_typer parameters`) | `CONFIG` |
| 02 | `02-words.js` | 165 | 177 | `const words = [` | the word list |
| 03 | `03-helpers-layout.js` | 354 | 481 | `function clamp(` | small helpers, `computeKeyLayout` |
| 04 | `04-key-pops.js` | 482 | 606 | `// CSS "ease-out" is cubic-bezier` | easing, key pop, key dimming |
| 05 | `05-score-display.js` | 673 | 702 | `function cssFontFamily(` | font name, score formatting, chain count, `updateScoreDisplay` |
| 06 | `06-scene-and-renderer.js` | 178 | 193 | `let currentIndex` | typed text, camera values, `scene`, page query, `renderer` |
| 07 | `07-loading-screen.js` | 194 | 247 | `// The loading screen (plan 047)` | loading screen code and `startLoadingScreen();` |
| 08 | `08-game-state.js` | 248 | 353 | `let straightLineArcGroups` | the shared game state variables |
| 09 | `09-typing.js` | 607 | 672 | `function renderWord()` | `renderWord`, `nextWord`, `pressLetter`, `flashKey` |
| 10 | `10-arc-groups.js` | 703 | 1121 | `function maxWordArcGroupCapacity(` | aim line arc groups, key edge finding, line drawing |
| 11 | `11-straight-line-state.js` | 1122 | 1422 | `function clearRenderedAimIdleTimer(` | straight line lifecycle (reset, arm, begin tracking) |
| 12 | `12-flick-gate.js` | 1423 | 1700 | `function rawEventTime(` | raw flick gate and flick debug readout |
| 13 | `13-straight-line-events.js` | 1701 | 1934 | `function breakStraightLine(` | break, land, settle, landed validity |
| 14 | `14-aim-sample.js` | 1935 | 2138 | `function sampleRenderedAim(` | `sampleRenderedAim` |
| 15 | `15-word-bank.js` | 2139 | 2227 | `function commitLandedStrokeToCurrentWord(` | commit stroke, sequential entry, bank override, drain |
| 16 | `16-bank-rows.js` | 2228 | 2309 | `// Rows are created once per batch` | equation rows |
| 17 | `17-word-bank-transfers.js` | 2310 | 2535 | `function triggerNewlyCompletedAimLineBeats(` | beats, transfer batches and their loop |
| 18 | `18-key-outlines.js` | 2536 | 2716 | `// -----` (then `// Clicked key outlines`) | clicked key outlines |
| 19 | `19-word-completion.js` | 2717 | 2903 | `function beginCompletedWordBankTransfer(` | word completion, straight line use on click, hover state |
| 20 | `20-sound.js` | 2904 | 3389 | `// -----` (then `// Aim-line tick sound`) | all sound code |
| 21 | `21-aim-lerp.js` | 3390 | 3489 | `// Camera look: rotate ONE world` | `applyView`, aim smoothing |
| 22 | `22-config-apply.js` | 3490 | 3576 | `// Key geometry comes from CONFIG` | `warpKeys`, `applyConfig` |
| 23 | `23-fire.js` | 3577 | 3706 | `// Nearest key under the crosshair` | key hit test, `fireAtCrosshair` |
| 24 | `24-frame-loop.js` | 3707 | 3757 | `// -----` (then `// The frame loop`) | frame loop |
| 25 | `25-input.js` | 3758 | 3892 | `function recordCounterFlickMovement(` | counter-flick, mouse, click, blur, resize listeners |
| 26 | `26-startup.js` | 3893 | 3910 | `renderWord();` | the final start-up calls |

The ranges must tile lines 1 to 3910 exactly, with no gap and no overlap (check this with the cut script: the end line of each range plus one is the start line of the next range in the original order).

**Original order** (the order of the text in `script.js`, used by the concatenation proof):
`01, 02, 06, 07, 08, 03, 04, 09, 05, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26`.
**Load order** (the order in `index.html`): `01, 02, 03, 04, 05, ... 26`.
Files 03, 04 and 05 hold only function declarations, plus in 03 the load-time assignment `window.setAimTyperEnvironment = setEnvironmentShape;` (its function is in the same file), in 04 `const easeOut = (t) => cubicBezierEase(...)` (an arrow function, run only when called) and `const keyPopStates = new Map();`. Nothing in them reads the game state at load time. Files 06 to 09 then run in a different order relative to them than before, which is harmless for the same reason.

**Verify every start line before cutting.** For each row, check that line `Start` of the current `script.js` begins with the text in the "must start with" column (and that the three `// -----` rows are followed by the right title line). If any row does not match, stop and report.

**How to cut:** write a one-off script **outside the project folder** (for example in your temp directory) that reads `script.js` as raw bytes, takes each file's lines `Start` to `End` keeping the line endings exactly as they are, and writes the 26 files into a new `src/` folder. Do not retype or copy-paste text by hand.

---

## 4. Steps

1. **Start clean:** delete the `src/` folder and `tools/measure/split_check.js` left by the first attempt. **Cut** as above. Create `src/` with the 26 files. Keep `script.js` for now.
2. **`tools/measure/split_check.js`** (new, run with Node): takes the expected SHA-256 as its one argument; reads `index.html`; takes the `<script src="src/...">` tags in order; fails if any `src/` file is missing from `index.html`, listed twice, or if a `src/` file exists that is not listed; checks that the load order in `index.html` is ascending by file number 01 to 26; concatenates the files' bytes in the **original order** (`01, 02, 06, 07, 08, 03, 04, 09, 05, 10, 11, ... 26`, written as an array in the tool, not read from `index.html`); prints the byte count, line count and SHA-256; exits non-zero if the SHA-256 differs from the argument. A header comment says it checks the phase-1 baseline of plan 052 only (it will stop matching once anyone edits a file in `src/` on purpose).
3. **`index.html`**: keep `<script src="render-webgl.js"></script>` first, and replace the `<script src="script.js"></script>` line with 26 lines `<script src="src/01-config.js"></script>` … `<script src="src/26-startup.js"></script>`, in number order (the load order, section 3). Change nothing else in the file.
4. **Hoisting audit (write the result in the Verification section).** List every top-level statement in `src/` that *runs* at load time and is not a plain declaration of a function: the `if (...)` lines and `const renderer = ...` in file 03, `startLoadingScreen();` in 04, any `const`/`let` initializer that calls a function, the `window.setAimTyper... = ...` assignments, `new`/class-using initializers in 20, and everything in 26. For each, name the functions it calls and the file each is defined in. Every one must be defined in the **same file or an earlier one in load order** (or in `render-webgl.js`). **Follow calls transitively for the two statements that create things at load: `const renderer = createWebglRenderer() || ...` and `startLoadingScreen();`**: list every `script.js` function that `createWebglRenderer()` (in `render-webgl.js`, including everything it calls while it is being created) and the synchronous part of `startLoadingScreen()` reach, and the file each lives in. All of them must be in files 01 to 05 (before 06) or, for `startLoadingScreen()`, in files 01 to 07. If one is defined in a later file, stop and report; do not move code to fix it.
5. **Syntax:** `node --check` on every file in `src/` (each must pass on its own: this also proves each cut is at a statement boundary), and on `render-webgl.js` and every `.js` in `tools/`.
6. **Concatenation proof:** `node tools/measure/split_check.js 1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0` must report 3910 lines and the same SHA-256. If not, stop and report.
7. **Only after steps 5 and 6 pass:** delete `script.js` from the project.
8. **`tools/measure/ffserver.py`**: it currently looks for the exact tag `<script src="script.js"></script>`. Change it to find all `<script src="src/...."></script>` tags in `index.html` (a regular expression is fine): the optional `-Pre` script is injected immediately **before the first** of them (so it still comes after `render-webgl.js`, exactly as before), and the harness script is injected immediately **after the last** of them. Nothing else in the server changes. Update the two comments in that file that mention `script.js`. Leave comments in other tools as they are.
9. **`docs/project_rules.txt`**: line 8 stays. Line 11 becomes: `- Game logic lives in the files of src/, loaded by index.html as classic scripts in number order (01 to 26). All drawing goes through the renderer in render-webgl.js.` Add a short new section `FILE LAYOUT` (place it right after the opening bullet list) saying: index.html loads render-webgl.js and then src/01 to src/26 as plain classic scripts; no modules, no bundler, everything stays in one shared global scope (the replay and measure tools rely on it); the load order is the number order; it is the original statement order except that the pure-function files 03 to 05 (helpers, key pops, score display) come before 06, because the renderer calls those helpers while it is being created; so new top-level code that runs at load time must only call functions from its own file or earlier ones, and a function the renderer needs while it is created must live in a file before 06-scene-and-renderer; a new file gets its number in the right place and a `<script>` line in index.html (nothing else needs changing, the tools find the `src/` tags themselves); and the topic of each file (use the "Holds" column of section 3). Change nothing else in the rules.
10. **Version:** set `version: 0.33.1` in `info.txt`.

---

## 5. Checks

Keep this short.

1. Steps 4 to 6 above all pass (hoisting audit, `node --check`, same SHA-256).
2. **Goldens:** run the five replay configurations exactly as plans 034/050/051 did (`tools/measure/run.ps1 -Harness tools/replay/replay.js -Pre tools/replay/pre.js -Query "clicks=300&seed=4242&cfg=..." -SaveJson <file>`). All five outputs must be **byte-identical** to the current files `tools/replay/golden-*.json`, compared by SHA-256 with a script. Do not re-record. If any differs, stop and report.
3. **Smoke run of an existing tool through the new loading:** run `tools/measure/row_slide_check.js` once (`run.ps1 -Harness tools/measure/row_slide_check.js -Pre tools/replay/pre.js`). It must still pass the way it did in plan 051, with the same numbers for the checks it reports.
4. **Console clean:** load the game once through the harness server (no `-Pre`, a plain page load, 1280 wide) and read the console. There must be no errors or warnings, in particular no `ReferenceError` or `is not defined`. Report which tool you used for this.
5. List anything you could not verify. Known: loading from `file://` in the user's Firefox is not covered (the tools use an `http://127.0.0.1` server); the relative `src/...` paths are the same on both, but say so rather than claim it was tested.

### Cleanup (required)
Stop every server you started and close preview tabs. Confirm no `firefox.exe` command line contains `aim_typer_033`, `%TEMP%\aim_typer_033` is gone, nothing listens on 8765, 8766 or 8767, and delete your temp backup and the one-off cut script. Never stop the user's own Firefox or any process you did not start.

### Report
Add a `## Verification` section at the end of this plan with real numbers: the SHA-256 values, the 26 files with their line counts, the hoisting audit table, the five golden hashes, skipped checks and deviations. Do not claim two files match unless a script compared them.

---

## 6. For the user when you play

Nothing should look or feel different. Open `index.html` as always. To change code, open the file named for the topic in `src/` (for example `src/20-sound.js` for sound, `src/12-flick-gate.js` for the flick gate, `src/16-bank-rows.js` for the equation rows). `CONFIG` is now in `src/01-config.js`.

---

## Verification

Done on version 0.33.1. Nothing committed.

**Start checks (before the cut):** `script.js` was 3910 lines, SHA-256 `1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0`. All 26 start lines matched the "must start with" column. The cut was done by a one-off script outside the project, on raw bytes. It asserted every start line, that the ranges tile 1 to 3910, and that the concatenation in original order matched the hash. It printed MATCH before anything was written.

**Concatenation proof** (`node tools/measure/split_check.js 1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0`):
- src files listed in index.html: 26
- bytes: 137560
- lines: 3910
- sha256: `1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0` (equals the script.js hash)
- exit 0

`script.js` was deleted only after this passed. A copy with the same hash was kept in the temp folder until cleanup.

**The 26 files** (lines counted as newline characters, bytes from `wc -c`; they add up to 3910 lines and 137560 bytes):

| # | File | Lines | Bytes |
|---|---|---|---|
| 01 | 01-config.js | 164 | 12902 |
| 02 | 02-words.js | 13 | 959 |
| 03 | 03-helpers-layout.js | 128 | 4255 |
| 04 | 04-key-pops.js | 125 | 4354 |
| 05 | 05-score-display.js | 30 | 1026 |
| 06 | 06-scene-and-renderer.js | 16 | 860 |
| 07 | 07-loading-screen.js | 54 | 2463 |
| 08 | 08-game-state.js | 106 | 3805 |
| 09 | 09-typing.js | 66 | 1753 |
| 10 | 10-arc-groups.js | 419 | 13656 |
| 11 | 11-straight-line-state.js | 301 | 9173 |
| 12 | 12-flick-gate.js | 278 | 8067 |
| 13 | 13-straight-line-events.js | 234 | 7478 |
| 14 | 14-aim-sample.js | 204 | 6833 |
| 15 | 15-word-bank.js | 89 | 3247 |
| 16 | 16-bank-rows.js | 82 | 3326 |
| 17 | 17-word-bank-transfers.js | 226 | 7481 |
| 18 | 18-key-outlines.js | 181 | 5512 |
| 19 | 19-word-completion.js | 187 | 5905 |
| 20 | 20-sound.js | 486 | 18001 |
| 21 | 21-aim-lerp.js | 100 | 2835 |
| 22 | 22-config-apply.js | 87 | 3052 |
| 23 | 23-fire.js | 130 | 4698 |
| 24 | 24-frame-loop.js | 51 | 1711 |
| 25 | 25-input.js | 135 | 3665 |
| 26 | 26-startup.js | 18 | 543 |

**Hoisting audit.** This is a static scan of the files, with comments and string contents removed, so it over-reports. It finds 0 duplicate top-level names and 0 load-time reference violations. The transitive check of load-time calls reports 2 "LATER" hits, both explained below.

Top-level statements that run at load:

| File | Statement | Calls | Defined in | Result |
|---|---|---|---|---|
| 01 | `const CONFIG = {...}` | none | n/a | ok |
| 02 | `const words = [...]` | none | n/a | ok |
| 03 | `window.setAimTyperEnvironment = setEnvironmentShape;` | setEnvironmentShape | 03 | ok |
| 04 | `const keyPopStates = new Map();` | Map (built-in) | n/a | ok |
| 06 | `scene`, `pageQuery`, two `if` lines | reads CONFIG | 01 | ok |
| 06 | `const renderer = createWebglRenderer() \|\| createUnavailableRenderer();` | createWebglRenderer, createUnavailableRenderer | render-webgl.js (loaded first) | ok; transitive reach below |
| 07 | `startLoadingScreen();` | startLoadingScreen, finishLoadingStep, startLoadingFade, releaseLoadingInput | 07 | ok |
| 08 | `KEY_LETTERS`, Maps, `Object.freeze` | built-ins | n/a | ok |
| 09 | `keyFlashTimers = new Map()` | Map | n/a | ok |
| 19 | `window.setAimTyperStraightLine = setAimTyperStraightLine;` | setAimTyperStraightLine | 19 | ok |
| 20 | `const ORCH_HIT_TABLES = createOrchHitTables();` | createOrchHitTables | 20 | ok |
| 21 | `window.setAimTyperAimLerp = setAimTyperAimLerp;` | setAimTyperAimLerp | 21 | ok |
| 25 | six `addEventListener` calls | arrow bodies run later only | n/a | ok |
| 26 | `renderWord();` | renderWord | 09 | ok |
| 26 | `applyConfig();` | applyConfig | 22 | ok |
| 26 | `startLoadingSound();` | startLoadingSound | 26 | ok |

Transitive reach from `createWebglRenderer()` (in render-webgl.js, including all of its helpers) and from the synchronous part of `startLoadingScreen()`:

| File | Functions reached | Position vs. the caller | Result |
|---|---|---|---|
| 03 | validHexColor, clamp, positiveNumber, boundedInteger | earlier (03 before 06) | ok |
| 04 | cubicBezierEase | earlier (04 before 06) | ok |
| 05 | cssFontFamily | earlier (05 before 06) | ok |
| 10 | arcGroupHasGeometry | later | explained below |
| 24 | requestFrame | later | explained below |
| 07 | startLoadingScreen, finishLoadingStep, startLoadingFade, releaseLoadingInput | same file | ok |

The two LATER hits, and why they are safe:
- `requestFrame` (file 24) is called from the renderer's `markDirty` and two animation paths, always behind `ready && typeof requestFrame === "function"` (or `animating && ready && ...`). `ready` is `false` during construction (render-webgl.js line 790) and is set to `true` only after construction finishes.
- `arcGroupHasGeometry` (file 10) is called only inside the `freezeLine(group)` method body (render-webgl.js line 2371), and nothing in construction calls `freezeLine` directly.

This was checked against the running page, not only by reading. A call to either one during construction would throw a ReferenceError on load. The console check was clean and all five goldens matched.

**Golden replays** (`run.ps1 -Harness tools/replay/replay.js -Pre tools/replay/pre.js -Query "clicks=300&seed=4242&cfg=..."`, output compared by SHA-256 using a script, not re-recorded):

| Config | Golden file | Golden size | SHA-256 (new = golden) | Match |
|---|---|---|---|---|
| default | golden-default.json | 304044 | 69218AC342B4A7C0FDCFBF6AFFB67904822252367EF2295FEB016CCC1D3E6B33 | yes |
| aimLerpEnabled-false | golden-aimLerpEnabled-false.json | 239274 | 7BF4D510352832B6840D9E1827AD80A06CC6071D75918344F042BEA1F327F563 | yes |
| perfectStacking-false | golden-perfectStacking-false.json | 304794 | BA8BDEDC88D86EDA89F913CC4D5AFB7E2F5E2B48F72CA18FE0444C296A1B4366 | yes |
| straightFlickRequired-false | golden-straightFlickRequired-false.json | 305540 | 4C802DA58D9875BA8384BCFAC5BC24064E217E35658EF813B1693B983FCCFB27 | yes |
| wordBankingEnabled-false | golden-wordBankingEnabled-false.json | 199810 | CB50048C77C562D00A5BD56536BB2EC9F83DCCD9E544A4606E98C57D3F58EBFE | yes |

The cfg values come from plan 051 (the golden files do not store their query strings). The five keys were checked against CONFIG in `src/01-config.js` before running. All five runs exited 0 and wrote output, and all five hashes are byte-identical to the golden files.

**Smoke run** (`tools/measure/row_slide_check.js`, `allPass: true`). Numbers compared with plan 051:

| Check | Plan 051 | Plan 052 |
|---|---|---|
| worldHeight / cyBase / step / row0 | 291.2 / 211.6 / 24.7 / 174.55 | 291.2 / 211.6 / 24.7 / 174.55 |
| two-row fractions at 0.05 / 0.1 / 0.3 / 1.0 s | 0.292893 / 0.5 / 0.875 / 1.0 | 0.292893 / 0.5 / 0.875 / 1.0 (diff 0 at each) |
| third-row max frame delta | 0.747 px (0.030 step) | 0.747109 px (0.030247 of a step) |
| origin-dot max deviation | 0.000008 px | 0.000008 px |
| drawArrays over 2 s after slide | 0 | 0 |
| console errors | none | none |

**Console check.** Plain page load at 1280 wide (window 1280x843), through the harness server. The entries list was empty, so there were no errors, no warnings, no uncaught errors and no `ReferenceError`. Tools: `tools/measure/console_capture.js` (as `-Pre`) and `tools/measure/console_report.js` (as `-Harness`). The report's `kind` field was `null` because the page does not set `window.renderer`; that field was not used as evidence.

**Skipped checks and deviations**
- Console check: the plan says "no `-Pre`". `console_capture.js` can only record through `-Pre`, so it was used. It only wraps `console` and records errors. It changes no game code and does not use the fake clock. Without it nothing would have been captured.
- `tools/measure/ffserver.py`: the plan asked for two comments that mention `script.js` to be updated. Only one such comment existed (line 6). The other mentions were code and were rewritten by the required change.
- The hoisting audit is an over-approximation (see above). It does not run the code.
- Not covered: loading from `file://` in the user's own Firefox. The tools use `http://127.0.0.1`. The relative `src/...` paths are the same on both, but this was not tested from `file://`.
- The user's visual and audible checks were not run (the user runs those).
