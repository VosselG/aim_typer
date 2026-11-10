# 053 — Split render-webgl.js into render/ files (restructure, phase 2)

**Status:** approved by the user, ready to implement.
**Current project version:** `0.33.1`.
**Implementation version:** `0.33.2` (patch: no behavior change).
**Touches:** `render-webgl.js` (becomes 8 files in a new `render/` folder, then is deleted), `index.html`, `docs/project_rules.txt`, `info.txt`, one new check tool `tools/measure/split_check_render.js`.
**Do not touch:** anything in `src/` (not even comments: `src/06-scene-and-renderer.js` still mentions `render-webgl.js` in a comment; leave it), `style.css`, `CONFIG` values, the goldens, `tools/measure/ffserver.py` (it needs no change, see section 4 step 7), `tools/measure/split_check.js`, `docs/ideas.txt`, old plan files, any comment or code inside the moved text.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane of the Claude app (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt` step by step. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window.** **Never run `tools/measure/run.ps1`** (it launches Firefox). Starting the python `ffserver.py` is allowed (it opens no browser). If a step seems to need an external browser, stop and report instead. Do not record a "before" run. Keep testing short.

---

## 1. Goal

`render-webgl.js` is 2,514 lines. Lines 1 to 661 are plain helpers (constants, camera math, glyphs, the room, line ribbons, shader sources, the "no WebGL2" stand-in). Lines 662 to 2514 are one function, `createWebglRenderer()`. Cut the file into 8 files in `render/`, so the helpers are easy to find. This is a **pure move**, exactly like plan 052: the game must behave the same, to the byte.

### The one rule that makes this safe
Cut only at the line numbers in section 3. **Do not edit, reorder, rename, reformat or delete anything inside the moved text.** Concatenated in order (the order is simply 01 to 08), the 8 files must reproduce the old `render-webgl.js` exactly (same SHA-256). No header comments in the new files (they would break that proof).

### Hard constraints
- **Classic `<script>` tags only. No ES modules, no `import`/`export`, no wrapping in functions, no bundler, no new dependency.** Same reasons as plan 052: the user plays from `file://` in Firefox, and the replay and measure tools use the shared global scope (some read `webglAimPoint`, `webglRibbonCount` and other renderer helpers by name).
- **`createWebglRenderer()` stays whole.** It is one 1,850-line closure that shares a lot of local state. It moves as one piece into file 08. Do not split it, and do not touch anything inside it.
- **Load order is the original order, so nothing is reordered this time.** All 8 files load before `src/01-config.js` (as `render-webgl.js` did). The files hold only function declarations and top-level `const`s with literal values (`new Float64Array(3)`, strings, numbers, template strings); none of them calls a function at load time. Section 4 step 4 audits that.

### Out of scope
Splitting `createWebglRenderer()`, header comments, renaming anything, touching `src/`.

---

## 2. Before you start

1. Confirm `info.txt` says `0.33.1`, and that `render-webgl.js` exists and `src/` has its 26 files.
2. Compute the SHA-256 of `render-webgl.js`. It must be exactly:
   `5fb36ff6e9c875ba194112d10e51a480805580a039cb4d4c05c17e190388b1ad`
   and the file must have exactly 2514 lines (LF line endings, ends with a newline). **If either differs, stop and report. Do not guess.**
3. Copy `render-webgl.js` to your temp directory as a safety backup (outside the project, for example `%TEMP%\render-webgl.js.053.bak`). Delete the backup at the end.

---

## 3. The split

Each new file holds the lines from its **start line** to its **end line** in the current `render-webgl.js`. The ranges tile lines 1 to 2514 with no gap and no overlap (check this in the cut script: each end line plus one is the next start line).

| # | File in `render/` | Start | End | Line must start with | Holds |
|---|---|---|---|---|---|
| 01 | `01-constants.js` | 1 | 21 | `// -----` (then `// WebGL renderer (plan 034, step 5)`) | file header comment, the `WEBGL_*` constants |
| 02 | `02-camera.js` | 22 | 68 | `// -----` (then `// Camera. The camera sits`) | `webglViewProjection`, `webglScreenPoint`, `webglHexToRgb` |
| 03 | `03-glyphs.js` | 69 | 150 | `// -----` (then `// Glyph atlas metrics`) | glyph metrics, glyph box, letter corners, word glyph layout |
| 04 | `04-room.js` | 151 | 334 | `// -----` (then `// Box grid cell size`) | box grid cell size, room options, room geometry |
| 05 | `05-ribbons.js` | 335 | 470 | `// -----` (then `// Shaders.`) | aim line ribbon scratch values and ribbon geometry |
| 06 | `06-shaders.js` | 471 | 639 | `const WEBGL_KEY_VS` | all the shader source strings |
| 07 | `07-unavailable-renderer.js` | 640 | 661 | `// -----` (then `// The renderer.`) | `createUnavailableRenderer` (the no-WebGL2 stand-in) |
| 08 | `08-webgl-renderer.js` | 662 | 2514 | `function createWebglRenderer()` | `createWebglRenderer()`, whole |

(File 05 begins with a three-line heading `// Shaders.` that really belongs above file 06. It is moved as it is: no edits.)

**Verify every start line before cutting.** For each row, check that line `Start` of the current `render-webgl.js` begins with the text in the "must start with" column (and that the `// -----` rows are followed by the right title line), and that line `End` is the last line before the next start line (blank or a closing `}` or `;`). If any row does not match, stop and report.

**How to cut:** write a one-off script **outside the project folder** (for example in your temp directory) that reads `render-webgl.js` as raw bytes, takes each file's lines `Start` to `End` keeping the line endings exactly as they are, and writes the 8 files into a new `render/` folder. Do not retype or copy-paste text by hand.

---

## 4. Steps

1. **Cut** as above. Create `render/` with the 8 files. Keep `render-webgl.js` for now.
2. **`tools/measure/split_check_render.js`** (new, run with Node; model it on `tools/measure/split_check.js`, which you must not change): takes the expected SHA-256 as its one argument; reads `index.html`; takes the `<script src="render/...">` tags in order; fails if any `render/` file is missing from `index.html`, listed twice, or if a `render/` file exists that is not listed, or if the listed order is not ascending by file number 01 to 08; concatenates the files' bytes in that order; prints the byte count, line count and SHA-256; exits non-zero if the SHA-256 differs from the argument. A header comment says it checks the phase-2 baseline of plan 053 only.
3. **`index.html`**: replace the line `<script src="render-webgl.js"></script>` with 8 lines `<script src="render/01-constants.js"></script>` … `<script src="render/08-webgl-renderer.js"></script>`, in number order, still before the `src/` lines. Change nothing else.
4. **Load-time audit (write the result in the Verification section).** List every top-level statement in `render/` that is not a function declaration. For each, say what it runs at load time. Expected: only `const` declarations with literal values, template strings, `new Float64Array(3)` and an object literal. **No function may be called at load time** (no calls to game functions, to `CONFIG`, or to other renderer functions). Also confirm `render/` does not read anything defined in `src/` at load time. If anything is found, stop and report; do not move code to fix it.
5. **Syntax:** `node --check` on every file in `render/` (each must pass on its own: this proves each cut is at a statement boundary), on every file in `src/`, and on every `.js` in `tools/`.
6. **Concatenation proof:** `node tools/measure/split_check_render.js 5fb36ff6e9c875ba194112d10e51a480805580a039cb4d4c05c17e190388b1ad` must report 2514 lines and the same SHA-256. If not, stop and report. Also run the plan 052 proof once more (`node tools/measure/split_check.js 1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0`): it must still pass (it proves `src/` was not touched).
7. **Only after steps 5 and 6 pass:** delete `render-webgl.js` from the project. `tools/measure/ffserver.py` needs no change (it injects relative to the `src/` tags only, and the `render/` tags stay before them). Confirm that by reading it, and say so in the report.
8. **`docs/project_rules.txt`**: change only the sentences that name the file: line 10 `(render-webgl.js)` becomes `(the files of render/)`; in line 11 `the renderer in render-webgl.js` becomes `the renderer in the files of render/`; line 506 `(render-webgl.js)` becomes `(the files of render/)`. In the `FILE LAYOUT` section (written by plan 052): the bullet that says `index.html loads render-webgl.js and then src/01 to src/26 ...` becomes: `index.html loads render/01 to render/08 and then src/01 to src/26, all as plain classic scripts.`; add a bullet: `The renderer files (render/) load first, in number order, and only declare functions and constants: they must not call any function at load time. render/08-webgl-renderer.js holds createWebglRenderer() as one function; it calls helper functions from src/ (for example clamp and validHexColor) while it is being created, which is why src/ files 03 to 05 load before src/06.` and add the topic of each `render/` file (use the "Holds" column of section 3). Change nothing else in the rules.
9. **Version:** set `version: 0.33.2` in `info.txt`.
10. **`tools/replay/compare_golden.js`** (new, Node, no dependencies; this is the only way goldens are compared from now on, see `docs/testing.txt`): `node tools/replay/compare_golden.js <result.json> <golden.json>` reads both JSON files and, for every top-level key in the union of their keys, prints `same <key>` or `DIFF <key>`; for a DIFF on an array key (`log`, `scoreLog`, `clickLog`) it also prints the first differing index and both entries; for other keys it prints both values. The key `ua` is ignored (printed as `skip ua`). Comparison is deep equality (`JSON.stringify` of the parsed values is fine). Exit code 0 if nothing but `ua` differs, 1 otherwise, 2 on a bad argument or unreadable file. It must not start or contact any browser.

---

## 5. Checks

Keep this short.

1. Steps 4 to 6 above all pass (audit, `node --check`, both SHA-256 proofs).
2. **Goldens, in the built-in browser only:** follow `docs/testing.txt` for each of the five replay configurations listed there (server, `resize_window` 1280x843, navigate, wait for `"done":true`). Compare each result with its golden using `node tools/replay/compare_golden.js`. Every field except `ua` must be `same` (the built-in browser is not Firefox, so `ua` differs; that is expected). Do not compare raw bytes or SHA-256 of the whole file and do not re-record any golden. If any field differs, stop and report which one. Store result files in your temp directory, not in the project.
3. **Smoke run through the new loading:** run `tools/measure/row_slide_check.js` once the same way (harness `tools/measure/row_slide_check.js`, pre `tools/replay/pre.js`, built-in browser, 1280x843). It must still pass with the same numbers as in plan 052's Verification (it exercises the renderer: score runs, row slide, draw counts). Numbers that depend on the engine (timing) may differ; say so, do not hide it.
4. **Console clean:** while the page is open in the built-in browser, read the console (`read_console_messages`). No errors or warnings, in particular no `ReferenceError` or `is not defined`. Report the tools used.
5. List anything you could not verify. Known: loading from `file://` in the user's Firefox is not covered; the visual result (that everything is drawn the same) is for the user to see.

### Cleanup (required)
`resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, and delete your temp backup, result files and the one-off cut script. Do not touch, list for killing, or close any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: both SHA-256 proofs, the 8 files with their line counts and bytes, the load-time audit table, the five `compare_golden.js` outputs (all fields `same` except the skipped `ua`), skipped checks and deviations, and a line stating that no external browser was started. Do not claim two files match unless a script compared them.

---

## 6. For the user when you play

Nothing should look or feel different. Open `index.html` as always. The renderer now lives in `render/`: for example `render/04-room.js` for the room, `render/06-shaders.js` for the shaders, `render/05-ribbons.js` for the aim line ribbons, and `render/08-webgl-renderer.js` for the renderer itself.

## Verification

Run on 2026-11-10, implementation version 0.33.2. All browser runs used only the built-in browser pane (one tab opened by this session, `tab-5`). No external browser was started, and `tools/measure/run.ps1` was not used for these steps. The test web server (`tools/measure/ffserver.py`, no browser) was started for each run and stopped afterwards.

### SHA-256 proofs (scripts run in this step)
- `node tools/measure/split_check_render.js 5fb36ff6e9c875ba194112d10e51a480805580a039cb4d4c05c17e190388b1ad`: 8 files listed in index.html, 107730 bytes, 2514 lines, sha256 `5fb36ff6e9c875ba194112d10e51a480805580a039cb4d4c05c17e190388b1ad` = expected. OK.
- `node tools/measure/split_check.js 1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0` (plan 052 proof, src/ untouched): 26 files, 137560 bytes, 3910 lines, sha256 `1f08cc4b58064658e3e89387bb37919f4dffa7e735784aaf5fb4fcbd72094bc0` = expected. OK.
- The temp backup `render-webgl.js.053.bak` was 107730 bytes (same as the concatenation) before it was deleted in cleanup.

### The 8 files in render/
| File | Lines | Bytes | Top-level function declarations |
|---|---|---|---|
| 01-constants.js | 21 | 1246 | 0 |
| 02-camera.js | 47 | 2064 | 3 |
| 03-glyphs.js | 82 | 3714 | 5 |
| 04-room.js | 184 | 8208 | 6 |
| 05-ribbons.js | 136 | 6614 | 4 |
| 06-shaders.js | 169 | 4199 | 0 |
| 07-unavailable-renderer.js | 22 | 1200 | 1 |
| 08-webgl-renderer.js | 1853 | 80485 | 1 |
| Total | 2514 | 107730 | 20 |

### Load-time audit
Scan of every column-0 line in render/ that is not a function declaration, a comment or a closing brace. Result: 28 top-level statements, all declarations with literal values. None calls a function.

| File | Statements | Kind |
|---|---|---|
| 01-constants.js | 7 (lines 12, 15–20) | const with number or string literal |
| 03-glyphs.js | 1 (line 56) | const with number literal |
| 05-ribbons.js | 6 (lines 10–15) | 5 × `new Float64Array(3)`, 1 × object literal |
| 06-shaders.js | 14 (lines 1, 14, 24, 47, 58, 68, 78, 94, 105, 115, 126, 137, 147, 161) | const with template string (GLSL source) |
| 02, 04, 07, 08 | 0 | function declarations only |

Extra check: all 8 files run together in an empty VM context (`vm.runInContext`, no other globals): no error, so nothing at load time reads a name defined in src/ and nothing calls an undefined function. Each file also passes `node --check` on its own.

### Syntax
`node --check` passed on all 8 render/ files, all 26 src/ files and all 20 .js files under tools/ (54 files, 0 failures).

### Goldens (built-in browser, replay clicks=300, seed=4242, viewport 1280x843, waited for `"done":true`)
Compared with `node tools/replay/compare_golden.js <result> <golden>`. Each run printed 17 `same` keys and `skip ua`, and ended with `RESULT: all keys same except ua` (exit 0). Result files were kept in the temp folder and deleted in cleanup. The goldens were not re-recorded.

| Config | Result w×h | clicks (result = golden) | errors |
|---|---|---|---|
| default | 1280×843 | 301 | [] |
| aimLerpEnabled-false | 1280×843 | 300 | [] |
| perfectStacking-false | 1280×843 | 301 | [] |
| straightFlickRequired-false | 1280×843 | 301 | [] |
| wordBankingEnabled-false | 1280×843 | 301 | [] |

The `ua` field differs as expected: the built-in browser is not Firefox (goldens were recorded in Firefox 159).

Self-test of compare_golden.js (no browser): golden against itself exits 0 with `RESULT: all keys same except ua`; a copy with a changed `ua`, `clicks` and `log[17]` prints `DIFF clicks`, `DIFF log` with first differing index 17, and exits 1; a missing argument exits 2.

### Smoke check tools/measure/row_slide_check.js (built-in browser, pre tools/replay/pre.js, 1280x843, one run)
`allPass: true`, `consoleErrors: []`, `clockErrors: []`.
- Layout: worldHeight 291.2, cyBase 211.6, step 24.7, row0 174.55 (same as plan 052).
- twoRows: measured minus expected 0 at 0.05 s, 0.1 s, 0.3 s and 1.0 s.
- zeroDrawsAfterSlide: drawArraysOver2s 0 (expected 0), numberUnchanged true.
- thirdRowMidSlide: maxFrameDeltaOfNumber 0.747109 (fraction of step 0.030247); same as plan 052.
- originDot: maxAbsDotMinusNumberOriginY 0.000008.
- removeOlder, durationZero, easings (4 curves plus not-a-curve) and invalidDurations: all pass.

Earlier smoke runs (previous session, not in the built-in browser): both used `tools/measure/run.ps1`, which launches Firefox, which the plan forbids. They are reported for the record only:
- Run 1: `allPass` false. The failing check was zeroDrawsAfterSlide: drawArraysOver2s 1744 (expected 0), numberUnchanged false. All other checks passed, consoleErrors 0.
- Run 2 (same command): `allPass` true, drawArraysOver2s 0, numberUnchanged true.
The cause of the run 1 failure is not known. It was not reproduced in the built-in browser run above, which is one run, so this does not rule out an intermittent failure.

### Console
After the smoke-check page loaded in the built-in browser, `read_console_messages` returned "No console logs." The harness also recorded no console or clock errors. Limit: the tool shows messages from when it was attached; the page was not reloaded for a second read.

### Skipped checks, deviations and limits
- The goldens and row_slide_check ran in the built-in browser (a Chromium-based engine), not in the user's Firefox. Timing and drawing can differ. The fake-clock replay matched the goldens exactly.
- Loading from file:// in Firefox is not covered by these tools. The visual result (everything drawn the same) is for the user to check.
- Two earlier smoke runs used run.ps1 (Firefox), see above.
- index.html loads the 8 render/ files before src/01. tools/measure/ffserver.py needs no change: it injects the pre script before the first src/ tag and the harness after the last src/ tag, and the render/ tags stay before them (read and confirmed).
- render-webgl.js is deleted from the project. Its backup in the temp folder was deleted in cleanup.
- No external browser was started in this step.
