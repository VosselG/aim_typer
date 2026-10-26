# 020 — Remove the pointer-lock unadjustedMovement addition

**Status:** implemented for aim_typer `0.4.1`. This document is the removal record.
**Current project version:** `0.4.1`.
**Implementation version:** `0.4.1` — corrective patch. This removed an unrequested input-behavior change; it did not add a new feature.
**Builds on:** `0.4.0`, where the burst-shape flick gate landed.
**Supersedes:** only the pointer-lock portion of plan 019. The burst-shape gate, view-degree speed floor, sample-count guard, visibility rules, target-entry final, landing guard, and same-key exemption remain unchanged.

---

## 1. Why this exists

Plan 019 included a best-effort pointer-lock request:

```js
scene.requestPointerLock({ unadjustedMovement: true });
```

That came from Claude's suggestion to turn off OS mouse acceleration. The user does not want it.

It was optional, not required by the burst-shape gate, and it changed input behavior without being requested. The correct fix is to restore the original pointer-lock call and remove every current reference to the option.

This plan does **not** change the flick gate, sensitivity, DPI handling, aim lerp, or camera movement.

---

## 2. Scope

### 2.1 `script.js`

Remove both helper functions:

- `requestPointerLockFallback()`
- `requestGamePointerLock()`

Restore the mousedown path to:

```js
document.addEventListener("mousedown", (event) => {
  event.preventDefault();

  if (document.pointerLockElement !== scene) {
    scene.requestPointerLock();
    return;
  }

  fireAtCrosshair();
});
```

No pointer-lock options, no promise fallback, no retry, no `unadjustedMovement` reference.

### 2.2 `docs/project_rules.txt`

Remove the rule bullet added for this feature:

```text
- Pointer lock requests `unadjustedMovement` when supported and falls back to a normal lock. The flick gate must not depend on raw input being granted.
```

Do not replace it with a different pointer-lock policy. The project returns to the existing default behavior: clicking requests a normal pointer lock.

### 2.3 `docs/implement-plans/019-burst-shape-flick-gate.md`

Strip the pointer-lock material so the record describes only what remains:

- Remove the entire acceleration/Firefox subsection from section 3, including the Firefox/MDN citations. Change the section 3 heading from "Direct answers on DPI, acceleration, and Firefox" to "Direct answers on DPI." Do not add a replacement acceleration section.
- Remove section 6, "Pointer-lock support (best effort)".
- Remove the pointer-lock bullet from the implementation steps.
- Remove the pointer-lock test case.
- Remove the pointer-lock fallback risk and any remaining acceleration claims from the risks.
- Remove the pointer-lock approval checklist item.
- Remove the pointer-lock second-pass note.
- Leave only a short status line: a later `0.4.1` corrective patch removed an unrequested input addition (see plan 020); the shape gate remains. Do not keep a section describing how the option worked.
- Do not alter the shape-gate design or its tests.

### 2.4 `info.txt`

Change:

```text
version: 0.4.0
```

to:

```text
version: 0.4.1
```

### 2.5 Plan status

When implementation is complete:

- Mark this plan implemented for `0.4.1`.
- Check the approval checklist.
- Add the second-pass/verification note.

---

## 3. Behavior after this change

- Clicking when pointer lock is inactive calls `scene.requestPointerLock()` exactly as before `0.4.0`.
- The game does not request unadjusted movement.
- The game does not retry pointer lock.
- The game does not depend on whether the browser grants raw movement.
- The burst-shape flick gate is unchanged: fastest 150 ms raw window, 75% shape ratio, 30 view degrees/second floor, two-sample running guard, target-entry final, landing guard.
- OS mouse acceleration behavior returns to whatever the browser/OS does by default for the user's setup. The game no longer tries to change it.

---

## 4. Verification

### 4.1 Static

- `node --check script.js` passes.
- No references remain in `script.js`, `docs/project_rules.txt`, or the body of plan 019 to:
  - `unadjustedMovement`
  - `requestGamePointerLock`
  - `requestPointerLockFallback`
- Plan 020 is the removal record; a one-line status pointer in plan 019 is acceptable.
- The mousedown handler calls `scene.requestPointerLock()` directly exactly once.
- `info.txt` is `0.4.1`.
- `docs/project_rules.txt` no longer contains the pointer-lock rule.

### 4.2 Headless page load

- Page loads with no runtime or console errors.
- Four keyboard layers still contain 26 keys.
- The shape-gate tests still pass:
  - fast burst qualifies,
  - pause does not hurt the ratio,
  - slow drag stays hidden,
  - DPI simulation keeps the same view speed,
  - high tracking attempts land,
  - slow tracking attempts fail,
  - disabled gate passes,
  - visible line that drops below the gate breaks.
- The pointer-lock helper names are absent from the page.

### 4.3 Manual

- Click once from an unlocked page; pointer lock engages normally.
- Confirm the burst-shape gate behavior is unchanged from `0.4.0`.
- Do not add any new acceleration setting, toggle, or UI.

---

## 5. Risks and boundaries

- This is a revert to prior behavior. If the user's normal Firefox setup applies OS acceleration, that behavior returns; that is expected because the game no longer requests otherwise.
- The gate never depended on pointer-lock options, so removing them cannot make the shape gate less correct.
- Do not touch the shape gate thresholds or sample handling while doing this.
- Do not bump the minor version; this is a corrective patch.

---

## 6. Out of scope

- Changing the burst-shape gate.
- Changing `mouseSensitivity`, aim lerp, or camera movement.
- Adding any pointer-lock option, acceleration toggle, browser detection, or retry.
- Firefox/Chrome-specific workarounds.
- Changing plan 018's historical raw-gate notes beyond what plan 019 already records.

---

## 7. Approval checklist

- [x] Remove `requestPointerLockFallback()` and `requestGamePointerLock()`.
- [x] Restore the direct `scene.requestPointerLock()` call in the mousedown handler.
- [x] Remove the pointer-lock rule from `docs/project_rules.txt`.
- [x] Remove all current pointer-lock/`unadjustedMovement` operational material from plan 019, leaving only the status pointer.
- [x] Leave the burst-shape gate completely unchanged.
- [x] Bump `info.txt` from `0.4.0` to `0.4.1`.
- [x] Mark this plan implemented and check this list.

---

## 9. Implementation verification

- `node --check script.js` passes.
- No `unadjustedMovement`, `requestGamePointerLock`, or `requestPointerLockFallback` references remain in `script.js`, `docs/project_rules.txt`, or plan 019.
- The mousedown handler calls `scene.requestPointerLock()` directly once.
- `info.txt` is `0.4.1`.
- Headless Chrome loaded with no runtime or console errors.
- Pointer-lock helper names are absent from the page.
- The shape-gate suite still passes: fast burst qualifies, pause ratio stays high, slow drag stays hidden, DPI simulation matches, high tracking lands, slow tracking fails, disabled gate passes, and a visible drop breaks.
- Actual pointer-lock acquisition requires a user gesture and remains a manual check; the code path is the original direct call.

---

## 8. Second-pass review notes

This plan was rechecked against the committed `0.4.0` code, rules, and plans before execution.

- The only executable references are the two helper functions and the mousedown call in `script.js`; removing them restores the original behavior.
- No pointer-lock/`unadjustedMovement` references exist in plans 017 or 018. Current references are limited to `script.js`, `docs/project_rules.txt`, and plan 019.
- Decision after review: plan 019 should not keep a factual acceleration subsection. The whole acceleration/Firefox tangent comes out, including its citations, so the shape-gate record contains no pointer-lock or acceleration recommendation.
- Plan 019 keeps only a one-line status pointer to this corrective patch. It does not describe the removed option.
- The existing headless verification harness waits for `requestGamePointerLock` to exist; it must be updated to wait on `recordRawFlickMovement` and assert that the pointer-lock helpers are absent.
- Actual pointer-lock acquisition cannot be meaningfully tested headless because it requires a user gesture; the manual click test covers it.
- The burst-shape gate is not touched. Version is `0.4.1` as a corrective patch, not a minor feature bump.
- No code was changed during the second pass. Implementation followed immediately afterward.
