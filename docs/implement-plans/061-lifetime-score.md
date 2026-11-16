# 061 — Lifetime score on the pause screen

**Status:** approved by the user, ready to implement.
**Current project version:** `0.38.1`.
**Implementation version:** `0.39.0` (minor: new feature).
**Touches:** `index.html` (one line added inside the pause screen), `style.css` (two small rules added after the pause panel rules), `src/27-pause-settings.js` (code added at the end), `src/25-input.js` (one line in `pauseGame`), `docs/project_rules.txt` (three small edits), `info.txt`.
**Do not touch:** anything else. In particular no change to scoring, banking, the score counter on the canvas, `bankedScore`, `formatScore`, the sensitivity code already in `src/27`, CONFIG, goldens (never re-record), `tools/replay/*`, `tools/measure/*`, or any other plan file. No reset button, no extra settings, no new CONFIG values.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** If a step seems to need an external browser, stop and report.

---

## 1. Goal

The pause screen shows a **lifetime score**: every point the player has ever banked, added up across all sessions. It is saved in the browser (`localStorage`), so closing and reopening the game does not lose it. It is shown under the sensitivity panel as plain text, `lifetime score` followed by the number. It must never be lower than the score counter the player sees in the game.

## 2. How it works (decided, do not change)

- **Lifetime total = the total saved by earlier sessions + the number the score counter shows right now.** The saved part is read once at page load into `lifetimeScoreBase`. The "number the score counter shows" is `scoreDisplayOverride ?? bankedScore`, exactly the value `updateScoreDisplay()` draws (the game rules say it never moves backward). `bankedScore` is never reset during a session, so nothing is counted twice.
- It is **saved** (the whole lifetime total) when the game pauses, when the page is hidden or closed (`visibilitychange` to hidden, `pagehide`). It is **shown** only when the game pauses.
- The number is formatted with the existing `formatScore` (thousands commas, `scoreRounding` decimals), so it looks like the score counter.
- Nothing in the scoring code changes. Replays are unaffected: they only read and write this value and never use it.
- There is no way to reset it in the game. Deleting the `localStorage` key `aim_typer.lifetimeScore` resets it.
- Known limit (accepted): with two tabs open at once, the one that saves last wins.

## 3. Changes

### 3.1 `index.html`
Directly after the closing `</div>` of `#pausePanel` (and before the closing `</div>` of `#pauseScreen`) add:
```html
    <div class="pause-lifetime">
      <span class="pause-lifetime-label">lifetime score</span>
      <span id="lifetimeScore" class="pause-lifetime-value">0</span>
    </div>
```
Change nothing else in the file.

### 3.2 `style.css`
After the `.pause-panel input { width: 110px; }` rule add:
```css
.pause-lifetime {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 14px;
}

.pause-lifetime-label {
  color: rgba(255, 255, 255, 0.6);
}
```
No border or outline (the user wants none on this screen). Change nothing else.

### 3.3 `src/27-pause-settings.js`
First, in line 1 of the file change `The pause screen's one setting (plan 059):` to `The pause screen's sensitivity setting (plan 059):` (that comment would otherwise be untrue now). Do not change anything else in the existing code. Then append this to the **end of the file** (after the final `loadSavedSensitivity();` line):
```js

// Lifetime score (plan 061): every point ever banked, across sessions, shown on the pause screen.
const LIFETIME_STORAGE_KEY = "aim_typer.lifetimeScore";
const lifetimeScoreText = document.getElementById("lifetimeScore");
// What earlier sessions saved, read once at load. The lifetime total is this plus the number the score counter shows now.
let lifetimeScoreBase = 0;

// The same value the score counter draws, so the lifetime total can never read lower than the counter.
function currentLifetimeScore() {
  return lifetimeScoreBase + Math.max(0, Number(scoreDisplayOverride ?? bankedScore) || 0);
}

function loadLifetimeScore() {
  let saved = NaN;
  try {
    saved = Number(window.localStorage.getItem(LIFETIME_STORAGE_KEY));
  } catch (error) {
    return;
  }
  // A missing key reads as 0. Anything invalid or negative is ignored.
  if (Number.isFinite(saved) && saved >= 0) lifetimeScoreBase = saved;
}

function saveLifetimeScore() {
  try {
    window.localStorage.setItem(LIFETIME_STORAGE_KEY, String(currentLifetimeScore()));
  } catch (error) {
    // Storage can be blocked: the lifetime total then only lasts until the page is closed.
  }
}

// Shows the lifetime score and saves it. Called when the game pauses.
function refreshLifetimeScore() {
  if (lifetimeScoreText) lifetimeScoreText.textContent = formatScore(currentLifetimeScore());
  saveLifetimeScore();
}

window.addEventListener("pagehide", saveLifetimeScore);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveLifetimeScore();
});

loadLifetimeScore();
```
(`Number(null)` is 0, so a missing key reads as 0 and is accepted.)

### 3.4 `src/25-input.js`
In `pauseGame()`, directly after the line `refreshSensitivityInput();` add the line `refreshLifetimeScore();`. Change nothing else in the file.

### 3.5 `docs/project_rules.txt`
- Line ~48: change `  - 27 pause settings: the sensitivity setting on the pause screen` to `  - 27 pause settings: the sensitivity setting and the lifetime score on the pause screen`.
- PAUSE section, bullet `While paused the screen is dimmed to 80% black and shows the word `paused.` and one setting, mouse sensitivity (below).`: change it to `While paused the screen is dimmed to 80% black and shows the word `paused.`, one setting (mouse sensitivity, below) and the lifetime score (below).`
- PAUSE section: after the bullet that starts `The chosen sensitivity is saved in localStorage` add:
  `- Lifetime score (src/27): plain text under the settings panel, `lifetime score` and a number formatted like the score counter. It is every point ever banked across sessions: the total saved by earlier sessions plus the value the score counter shows right now (scoreDisplayOverride ?? bankedScore), so it never reads lower than the counter. It is shown when the game pauses and saved to localStorage (key aim_typer.lifetimeScore) when the game pauses and when the page is hidden or closed. There is no reset in the game; deleting the key resets it. If storage is blocked it lasts until the page is closed.`
- SCORE COUNTER section, the bullet that says to keep score presentation plain (`no labels, badges, rankings, high-score pressure ...`): add at the end of that bullet `The lifetime score on the pause screen is another explicitly requested exception.`
Change nothing else.

### 3.6 Version
`info.txt`: `version: 0.39.0`.

## 4. Checks (built-in browser only, keep it short)

1. `node --check` on every file in `render/`, `src/` and `tools/replay/`.
2. Grep: `lifetimeScore` and `LIFETIME_STORAGE_KEY` appear only in `index.html`, `style.css`, `src/27-pause-settings.js`, `src/25-input.js` (one call line) and `docs/project_rules.txt`; `refreshLifetimeScore` is defined once (27) and called once (25); `src/27-pause-settings.js` and nothing else writes `localStorage`; the sensitivity code in `src/27` is unchanged (`git diff src/27-pause-settings.js` shows only the one-word comment change on line 1 and added lines at the end).
3. **Golden:** first make sure the test origin has no saved sensitivity (`localStorage.removeItem("aim_typer.mouseSensitivity")` on the 127.0.0.1 test page). Run only the default golden as in `docs/testing.txt` and compare with `node tools/replay/compare_golden.js` (all `same` except `ua`). Do not re-record. Note: the replay page runs the game scripts too, so leaving it writes a lifetime total (the replay's score) into `aim_typer.lifetimeScore` on the test origin. That is harmless for the golden, and check 4 starts by resetting it.
4. **Behavior** (normal game page on the test server, `resize_window` 1280x843 first, loading screen done). Fake the lock as `tools/replay/replay.js` does: `Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => scene });` (do it again after every reload). Pause with a right `mousedown` (`button: 2`, bubbles, cancelable) and resume the same way. Report each reading.
   **Important:** every page unload or reload fires `pagehide`, which saves the lifetime total and would overwrite a value you set by hand. So do not set the key and then reload; use the in-page steps below exactly as written.
   - Reset in the page (no reload): `localStorage.removeItem("aim_typer.lifetimeScore"); lifetimeScoreBase = 0; bankedScore = 0; scoreDisplayOverride = null;`. Pause: `#lifetimeScore` text is `0`; `localStorage.getItem("aim_typer.lifetimeScore")` is `0`. Screenshot of the pause screen: the `paused.` title, the sensitivity panel, and under it the line `lifetime score 0`, no outline on it.
   - Resume. Set `bankedScore = 1234.4; scoreDisplayOverride = null;` and pause: text is `1,234`, stored value is `1234.4`.
   - Resume. Set `scoreDisplayOverride = 50; bankedScore = 100;` and pause: text is `50` (counter value), stored `50`. Then set `scoreDisplayOverride = null` and pause again: text `100`.
   - Reload the page (state resets, `bankedScore` is 0 again; the unload saves `100` again, since the lifetime total is 100 at that moment). Stored value is `100`. Pause: text is `100`. Resume, set `bankedScore = 20` and pause: text is `120`, stored `120`. This shows the total adds across sessions.
   - `pagehide` save: resume, set `bankedScore = 30`, dispatch `window.dispatchEvent(new Event("pagehide"))`, read the stored value: `130`. Then set `bankedScore = 40`, make `document.hidden` true with `Object.defineProperty(document, "hidden", { configurable: true, get: () => true })`, dispatch `document.dispatchEvent(new Event("visibilitychange"))`, read stored: `140`; restore `hidden` by reloading.
   - Invalid and valid saved values, no reload: run `lifetimeScoreBase = 0; localStorage.setItem("aim_typer.lifetimeScore", "abc"); loadLifetimeScore();` and read `lifetimeScoreBase`: `0`. Repeat with `"-5"`: `0`. Repeat with `"250"`: `250`. Then set `lifetimeScoreBase = 0` again.
   - The pause screen still works as before: the sensitivity panel (dropdown and number box) shows `0.1`, a right `mousedown` resumes, the overlay goes away.
5. `read_console_messages`: no errors or warnings.
6. List what you could not verify. Known: `localStorage` behavior on `file://` in Firefox and in a private window (storage may be blocked there, in which case the lifetime total only lasts until the page is closed); a real page close or tab switch in Firefox (the `pagehide` and `visibilitychange` events are only simulated here); the look of the line in Firefox.

## Cleanup (required)
In the page set `lifetimeScoreBase = 0; bankedScore = 0; scoreDisplayOverride = null;`, remove both saved keys on the test origin (`localStorage.removeItem("aim_typer.lifetimeScore")` and `localStorage.removeItem("aim_typer.mouseSensitivity")`), then reload so `hidden` and the fake lock are gone (the unload may write `0` back into the lifetime key; that is fine, report it), `resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

## Report
Add a `## Verification` section at the end of this plan with real numbers: node checks, the greps, the default golden compare result, every reading from check 4, the console result, skipped checks, deviations, and a line saying no external browser was started.

---

## For the user when you play
Right-click to pause: under the sensitivity box there is now `lifetime score` with your all-time total. It starts at 0 on the first run (points you earned before this version were not recorded) and keeps growing across sessions. It lives in the browser's saved data for the page address you play on, so a different address (for example the file you open from your desktop versus the website) has its own separate total. Clearing the browser's site data for that page resets it.

---

## Verification

Done in the built-in browser pane only, on `http://127.0.0.1:8766/` (ffserver, no browser started by me). No external browser was started, no `tools/measure/run.ps1` was run, no golden was re-recorded. Nothing committed.

**Checks 1-2 (static)**
- `node --check` on all 38 files in `render/` (8), `src/` (27) and `tools/replay/` (3): exit 0, no errors.
- `lifetimeScore` / `LIFETIME_STORAGE_KEY` / `refreshLifetimeScore` in code and docs: `index.html` (the span), `src/27-pause-settings.js` (definitions), `src/25-input.js` (one call), `docs/project_rules.txt` (the bullet). `style.css` has only the `.pause-lifetime*` classes. `refreshLifetimeScore` defined once (src/27 line 97), called once (src/25 line 41).
- `localStorage` reads and writes in `src/`: only in `src/27-pause-settings.js` (sensitivity and lifetime code).
- `git diff src/27-pause-settings.js`: 44 insertions and 1 deletion. The deletion is the line 1 comment change (`one setting` to `sensitivity setting`). The sensitivity code is unchanged; the new code is only appended at the end.

**Check 3 (default golden)**
- `node tools/replay/compare_golden.js` on the default replay: `RESULT: all keys same except ua`, exit 0. All 17 keys `same` (page, w, h, clicksRequested, clicks, attempts, idleFrames, counts, correctPresses, banked, chainWordCount, fakeMs, errors, clickLog, log, scoreLog, done); `ua` skipped.
- Before the golden I removed `aim_typer.mouseSensitivity` (it was already absent). The replay page also wrote a lifetime total into `aim_typer.lifetimeScore`; check 4 reset it.

**Check 4 (behavior, built-in pane, 1280x843)**
- Pointer lock faked as in `replay.js`; pause and resume by a right `mousedown` (`button: 2`) on `document`. Loading screen was done before each test.
- Reset in page: `lifetimeScoreBase=0; bankedScore=0; scoreDisplayOverride=null`. Pause: text `0`, stored `0`. Screenshot shows `paused.`, the sensitivity panel (`sensitivity` / `this game` / `0.1`) and under it `lifetime score 0`, with no outline.
- `bankedScore=1234.4`: text `1,234`, stored `1234.4`.
- `scoreDisplayOverride=50; bankedScore=100`: text `50`, stored `50`. Then `scoreDisplayOverride=null`: text `100`, stored `100`.
- Page reload: base read `100`, stored `100`. Before pausing the text still showed the HTML default `0` (the line only refreshes on pause, as designed). Pause: text `100`. `bankedScore=20`, pause: text `120`, stored `120`.
- `pagehide` event with `bankedScore=30` (base 100): stored `130`. `visibilitychange` with `document.hidden` true and `bankedScore=40`: stored `140`.
- Page reload: base `140`, stored `140`. Pause: text `140`, sensitivity `0.1` (`this game`). Right `mousedown` resumed: `gamePaused` false, `#pauseScreen` no longer `is-visible`.
- Saved-value parsing (no reload): `"abc"` gives base `0`; `"-5"` gives `0`; `"250"` gives `250`.

**Check 5 (console)**
- Six errors: `Uncaught (in promise) WrongDocumentError: The root document of this element is not valid for pointer lock.` They match the six right-click resumes, each calling `scene.requestPointerLock()` (src/25-input.js, the resume path, not changed by this plan). The built-in pane rejects the synthetic lock request. I did not check whether the same error appears on the code before plan 061; it is not caused by the new lifetime code.
- No warnings.

**Cleanup**
- Page: `lifetimeScoreBase=0; bankedScore=0; scoreDisplayOverride=null`; removed `aim_typer.lifetimeScore` and `aim_typer.mouseSensitivity`. Reload wrote `"0"` back to `aim_typer.lifetimeScore` (the unload save); I removed it again. Closing the tab fires `pagehide`, which writes `"0"` back to that key on the test origin. This is unavoidable; it is harmless and only on the test origin.
- `resize_window` preset `desktop`; closed only my tab (`tab-2`). The other tab (`tab-1`, a `file://` page) was not mine and was left alone.
- Stopped only my two ffserver processes (the golden one and the plain-page one). `netstat`: nothing listens on 8765, 8766 or 8767. Temp files in scratchpad deleted. The godot-ai processes on 8001/8002 were not touched.

**Not verified / skipped**
- `localStorage` on `file://` and in a private Firefox window (storage may be blocked there; then the total lasts until the page closes).
- A real page close or tab switch in Firefox (`pagehide` and `visibilitychange` were dispatched by hand).
- The look of the line in Firefox (checked only in the built-in pane, a different engine).
- Two tabs open at once (the accepted last-saver-wins limit) was not tested.

**Deviations**
- The first navigation to the test server failed once because the server was not yet listening; I retried. No other deviation from the plan's steps.
- To clear the sensitivity key before the golden I used a plain page server with an empty harness, since the replay harness runs its own clock.
