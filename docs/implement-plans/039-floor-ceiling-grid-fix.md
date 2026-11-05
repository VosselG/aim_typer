# 039 — Restore the floor and ceiling grid lines of the box

**Status:** approved, second pass done, ready for implementation. No code changed yet.
**Current project version:** `0.18.0` (plan 038, worth drain pause, is in).
**Implementation version:** `0.18.1` (patch: restores a lost visual, a fix and not a new feature).
**Touches:** `render-webgl.js` (`webglBuildRoom()`, the box branch only), `info.txt` (version). No CONFIG change, no scoring code, no CSS.
**Builds on:** plan 034 (WebGL migration, room built from CONFIG), the box grid rules in `docs/project_rules.txt` (the 3D environment enclosure section).

---

## 1. Goal

In `environmentShape: "box"` the ceiling and the floor should show the same interior grid lines as the four walls. Since the WebGL migration they are missing. The fix brings them back. The bottom and top cube edges already have their border bars, and nothing else is added. The new floor and ceiling lines are plain grid lines, like the wall grid lines.

### Must not change
- The twelve box edge bars (`webglBoxEdges`), which already render and stay as they are.
- Wall grids (front, back, left, right), their cell size, and their opacity.
- The shared cell size (`chooseBoxGridCellSize`), the grid termination rule (interior divisions only, no partial cells), and the sphere mode.
- Line opacity and thickness: the floor and ceiling lines use `o.opacity` and `o.thickness`, the same as the walls.
- The camera, the keyboard, the aim lines, the score, and all CONFIG names and defaults.

### Out of scope
- Adding borders or outlines to the floor or ceiling.
- Changing the box size, cell size, or opacity defaults.
- Anything in `docs/ideas.txt`.

---

## 2. Cause (read before editing)

`webglPushLine(out, a, b, side, half, opacity)` (`render-webgl.js` line 209) builds a quad from the line's start and end, offset by `side × half`. For the quad to have an area, `side` must be **perpendicular** to the line's direction.

In `webglBuildRoom()`, the top and bottom loop (lines 317–327) gets it wrong:

- Line 321: `at(x, y, -hd) → at(x, y, hd)` runs along Z, but the side is `Z`. The offset is along the line itself, so the quad has zero area and draws nothing.
- Line 325: `at(-hw, y, z) → at(hw, y, z)` runs along X, but the side is `X`. Same problem.

Every top and bottom grid line is degenerate, so none of them draw. That is why the floor and ceiling disappeared.

The wall loops are correct. For example, lines 296–305 use sides `X` and `Y`, which are perpendicular to their lines.

---

## 3. Changes

### 3.1 `render-webgl.js`: fix the side axis for the top and bottom grids

In `webglBuildRoom()`, box branch, the "Top and bottom" loop (lines 317–327):

- Line 321 (the lines that run along Z at each interior X division): change the side from `Z` to `X`.
- Line 325 (the lines that run along X at each interior Z division): change the side from `X` to `Z`.

Keep everything else the same:
- Start and end points.
- Interior divisions only: `c` and `r` still run from 1 to `cols - 1`, so no boundary line is drawn twice.
- Each line uses `o.thickness / 2` and `o.opacity`.

After the change, the floor and ceiling grids are drawn in the same plane positions (`y = -hh` and `y = +hh`), with the same cell grid as the walls.

### 3.2 `info.txt`

Set `version` to `0.18.1`.

---

## 4. Testing

1. Set `environmentShape` to `"box"` (the default) and open the game. Look up at the ceiling and down at the floor with the mouse. The floor and ceiling should show the same thin grid as the walls, at the same opacity, with cells that line up with the wall cells at the edges.
2. Check the top and bottom edges. They must still be the single bars they are now, with no extra border.
3. Check that the grid is interior only. No line may sit on the edge of a face in addition to the edge bar.
4. Do the same check in Chromium and Firefox.
5. Shut down any test server and browser tab after testing, and confirm no listeners remain.

No timing, benchmark, or before/after measurement is part of this plan. Do not add one, and do not touch `tools/measure/`. The golden replays are not part of this plan, since they record score values and this change does not touch scoring.

## Verification

Version `0.18.1`. Checked by reading the room geometry that `webglBuildRoom()` produces, in Firefox only (run.ps1, temporary profile, explicit `-Harness`), before and after the fix:

- **Before:** 160 room quads, of which **56 have zero area**: the floor and ceiling grid lines, which draw nothing.
- **After:** 160 room quads, **0 zero-area**. The floor and ceiling grid is 56 quads (14 lines along X and 14 along Z on each plane), the count expected from the box size and the shared cell size (160).
- The wall grids and the twelve box edges are unchanged in count.

Not verified: how the floor and ceiling look on screen, and Chromium. The plan's visual checks need a person to look at the screen.
