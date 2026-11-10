# 060 — Remove the outlines on the pause screen's sensitivity panel, and dim the pause screen to 80%

**Status:** approved by the user, ready to implement.
**Current project version:** `0.38.0`.
**Implementation version:** `0.38.1` (visual fix only).
**Touches:** `style.css` (the `.pause-screen` background line, the `.pause-panel` rule and the `.pause-panel select, .pause-panel input` rule only), `docs/project_rules.txt` (see 2.2), `info.txt`.
**Do not touch:** anything else. No layout, size, color, font or spacing changes, no new CONFIG values, no JS, no HTML, no goldens, no other plan file.
**Browser rule (read first, from CLAUDE.md):** test ONLY in the built-in browser pane (the `mcp__Claude_Browser__*` tools), following `docs/testing.txt`. **Never start Firefox, Chrome, Edge or any other browser, and never stop, kill or close any browser process or window. Never run `tools/measure/run.ps1`.** If a step seems to need an external browser, stop and report.

---

## 1. Goal

The user does not want the thin light outlines on the pause screen's sensitivity setting. Remove the outline of each of the three parts: the main panel box, the dropdown, and the number box (the one with the up/down arrows). Keep everything else exactly as it is: the dark backgrounds of the panel, the dropdown and the number box, the padding, the gaps, the font, the 110px width, the arrows of the number box, the label, the `paused.` title and the dimmed screen.

The user also wants the pause screen's dim layer darker: **80% opacity** instead of 60%.

## 2. Changes

### 2.0 `style.css` — dim layer
In `.pause-screen` replace
```css
  background: rgba(0, 0, 0, 0.6);
```
with
```css
  background: rgba(0, 0, 0, 0.8);
```
Do not change the panel's own `rgba(0, 0, 0, 0.5)` background.

### 2.1 `style.css` — outlines
In `.pause-panel` delete the line
```css
  border: 1px solid rgba(255, 255, 255, 0.25);
```
In `.pause-panel select, .pause-panel input` replace the line
```css
  border: 1px solid rgba(255, 255, 255, 0.3);
```
with
```css
  border: none;
```
Change nothing else. Do **not** remove the browser's keyboard focus ring (no `outline: none`): the user asked only for the visible borders to go.

Note: removing the 1px border makes the dropdown and number box 2px smaller in each direction. That is accepted; do not add padding to compensate.

### 2.2 `docs/project_rules.txt`
In the PAUSE section, bullet `While paused the screen is dimmed and shows ...` (line ~522): change `dimmed` to `dimmed to 80% black`. Also search the PAUSE section for any mention of a border or outline on the panel; if there is one, remove just that wording, otherwise change nothing more (report that). Change nothing else.

### 2.3 Version
`info.txt`: `version: 0.38.1` (once, for both changes).

## 3. Checks (built-in browser only, keep it short)

1. Grep `style.css`: no `border` remains inside `.pause-panel` (the `select, input` rule has `border: none`); `.pause-screen` background is `rgba(0, 0, 0, 0.8)`; no other rule in the file changed (`git diff style.css` should show only these three edits plus nothing else from this plan).
2. In the built-in browser, normal game page on the test server (`resize_window` 1280x843 first, as in `docs/testing.txt`), loading screen done. Fake the pointer lock as `tools/replay/replay.js` does (`Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => scene });`), then dispatch a right `mousedown` (`button: 2`, bubbles, cancelable) to pause. Read with `javascript_tool` and report `getComputedStyle` `borderTopWidth` and `borderTopStyle` of `#pausePanel`, `#sensGame` and `#sensValue` (all must be `0px` / `none`), report `getComputedStyle(pauseScreen).backgroundColor` (must be `rgba(0, 0, 0, 0.8)`), and report that `background-color`, `padding`, `font-size` and `width` of the three elements are unchanged (panel `rgba(0, 0, 0, 0.5)`, 12px 16px, 14px; select and input `rgb(17, 17, 17)`, 6px 8px; input width 110px).
3. Take a screenshot of the pause screen and describe it: no outlines on the box, the dropdown or the number box; the number box still shows its up/down arrows.
4. `read_console_messages`: no errors or warnings.
5. Goldens: the change is CSS only, so no golden run is needed; say that you skipped it.
6. List what you could not verify: the look in Firefox at the user's display (the pane may render number-box arrows and the dropdown arrow differently).

### Cleanup (required)
Unpause or reload the page so the fake lock is gone, `resize_window` back to preset `desktop`, close only the built-in browser tabs you opened, stop only the python server you started, confirm nothing listens on 8765, 8766 or 8767, delete your temp files. Do not touch any browser process or window, whoever started it.

### Report
Add a `## Verification` section at the end of this plan with real numbers: the grep, the computed-style readings, the screenshot description, console result, skipped checks, deviations, and a line saying no external browser was started.

## Verification

Done on 2026-11-10 at version 0.38.1. Nothing committed. No external browser was started, stopped or closed; `tools/measure/run.ps1` was not run; no golden was re-recorded or run.

**Changes made (only these):**
- `style.css`: `.pause-screen` background `rgba(0, 0, 0, 0.6)` → `rgba(0, 0, 0, 0.8)`; the `border: 1px solid rgba(255, 255, 255, 0.25);` line deleted from `.pause-panel`; `border: 1px solid rgba(255, 255, 255, 0.3);` → `border: none;` in `.pause-panel select, .pause-panel input`.
- `docs/project_rules.txt` PAUSE bullet: `dimmed` → `dimmed to 80% black`.
- `info.txt`: `version: 0.38.0` → `version: 0.38.1`.

**Check 1 — grep and diff:**
- `.pause-panel` (lines 87–94) has no `border` line.
- `.pause-panel select, .pause-panel input` (lines 96–103) has `border: none;` (line 101 of `style.css`, the only border line left in the pause block).
- `.pause-screen` background is `rgba(0, 0, 0, 0.8)` (line 72).
- `.pause-panel` background stays `rgba(0, 0, 0, 0.5)`.
- The uncommitted diff of `style.css` also contains the plan 055 and 059 pause edits (not committed yet). This plan's edits are the three lines above; no other rule was changed in this step.
- Outline/border wording in the rules PAUSE section: none. Only the `dimmed` bullet changed.

**Check 2 — computed styles (test page on the test server, 1280x843, loading screen done, fake pointer lock, right `mousedown` on the scene):**
- `#pausePanel`: `border-top-width` 0px, `border-top-style` none.
- `#sensGame`: `border-top-width` 0px, `border-top-style` none.
- `#sensValue`: `border-top-width` 0px, `border-top-style` none.
- `getComputedStyle(pauseScreen).backgroundColor`: `rgba(0, 0, 0, 0.8)`.
- `#pausePanel`: background `rgba(0, 0, 0, 0.5)`, padding 12px 16px, font-size 14px, width 354.406px (content-sized, so it is not compared to a before value).
- `#sensGame`: background `rgb(17, 17, 17)`, padding 6px 8px, font-size 14px, width 112px (content-sized).
- `#sensValue`: background `rgb(17, 17, 17)`, padding 6px 8px, font-size 14px, width 110px, `type` number.
- The "unchanged" readings are the values now on the page; no before-change readings were taken, so a comparison with the old 0.38.0 layout is not shown here. The padding, background, font and 110px width match the values the plan lists.

**Check 3 — screenshot (800x600 pane view):** the pause screen is dimmed, the game is faint behind it, `paused.` is in the middle, and the panel (`sensitivity`, `this game`, `0.1`) sits below it. The panel, the dropdown and the number box show no outline or border. The number box's up/down arrows did not show in the screenshot taken at rest, nor on hover in this pane. When the number box is focused, the zoom shows the up/down arrows on its right side. The project CSS does not hide them (`appearance` is `auto`). The browser's focus outline stays on the number box while it has focus, as the plan asks.

**Check 4 — console:** `read_console_messages` returned "No console logs" (no errors, no warnings).

**Check 5 — goldens:** skipped. The change is CSS only; the replay tools do not read the pause styles.

**Check 6 — not verified:**
- The look in Firefox at the user's display. The pane may draw the number box arrows and the dropdown arrow differently, and the browser's focus ring may differ.
- The dim level looks different at 240 Hz or with a different display gamma.
- The exact before/after widths of the panel and dropdown (no before-change readings were taken; the 2px smaller box from removing the 1px border is expected by the plan and was not measured).

**Deviations:**
- None in the code. The PAUSE section of the rules had no border or outline wording to remove, so only the `dimmed` bullet changed (as the plan's check says, "report that").
- Pause was triggered only after the loading screen finished. A first right click before that was ignored (the rules say mouse input does not reach the game while the loading screen is up). This is expected behavior, not a change.

**Cleanup:** the fake lock was removed by a page reload; viewport reset to desktop; the one built-in tab I opened was closed; the test server I started was stopped; `netstat` shows no listener on 8765, 8766 or 8767; my temp files (`empty060.js`, `empty060-result.json`) were deleted.
