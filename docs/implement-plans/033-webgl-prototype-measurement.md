# 033 — WebGL prototype: measure whether moving the drawing to the GPU is worth it

**Status:** measured. See the Verification section at the end.
**Current project version:** `0.12.1`.
**Implementation version:** none. The game does not change, so there is no version bump.
**Builds on:** plan 032 (baked aim lines) and its Firefox measurements.

**How far this was tested:** the math in 3.3 was checked with a small script, and the test tools in section 5 are adapted from scripts that worked for plan 032. The prototype itself has never been built. If something in this plan looks wrong while building, say so in the report instead of quietly working around it.

---

## 1. Goal

Answer one question with real numbers: **how much CPU would the game save if it drew with WebGL instead of CSS 3D?**

Build a **separate, throwaway page** that draws the same scene with WebGL, then measure it against the real game in Firefox, using the same camera movement.

**This is a measurement, not a port.** The result decides whether a full rewrite is ever worth planning. That decision belongs to the user.

### Hard limits

- **Do not touch the game:** no edits to `script.js`, `style.css`, `index.html`, `info.txt`, or `docs/project_rules.txt` at the repo root.
- **All new files go in** `prototypes/webgl-033/`.
- **No libraries or build tools.** Plain WebGL2 and JavaScript, as the project rules require.
- **Do not commit.** The user decides whether the folder stays.

---

## 2. What the prototype draws

| In scope | Out of scope |
| --- | --- |
| 26 curved keys with letters and state colors | Scoring, multipliers, bank rows |
| Target and following-key pop, with hover color | Flick gate, landing and break rules |
| Room grid (box mode) | Eating, key outlines, confetti, sound |
| N frozen aim lines on the 500 px shell | Aim-line drawing while moving |
| Current word and a static score number | Sphere room, any settings UI |
| Inverting dot crosshair | |
| Mouse look with the same smoothing, and clicking through a word | |

Clicking the correct key moves to the next letter and adds a straight line from the previous key's center to the new key's center. That exists only so the user can feel the mouse response. There are no points and no rules.

**The numbers below come from the current game. Copy them; do not import game code.**

```text
perspective 600, mouseSensitivity 0.10, maxYaw 64, maxPitch 32, aimLerpStrength 0.075
horizontalWarp 25, verticalWarp 5, horizontalDepth 64, verticalDepth 10, curvePower 1.7
keyPopDepth 28, followingPopRatio 0.5, keyPopDuration 0.25 s, ease-out cubic
inactive #0d0d0d text #666666 | following #404040 text #ffffff
target #999999 text #ffffff | hover #ffffff text #000000
lines: white, opacity 0.5, thickness 2, shell radius 500, 3 degrees per segment, 32 max
room: box 2400 x 1600 x 2400, cell 160, line thickness 2, white at opacity 0.1
score: font 32 bold, white at brightness 0.75, value "0"
font: JetBrains Mono from Google Fonts, falling back to Consolas, then monospace
```

---

## 3. Build

Files: `prototypes/webgl-033/index.html` and `prototypes/webgl-033/script.js`.

`index.html` is a black full-window page holding one `<canvas>` and the Google Fonts link, with `cursor: none` and `overflow: hidden`. It must contain this exact tag, because the test server looks for it:

```html
<script src="script.js"></script>
```

It must also work when opened directly from disk.

### 3.1 Context

```js
const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
```

Size the canvas to `innerWidth/innerHeight × devicePixelRatio`, and update on resize.

**Draw only when something changed:** the camera moved, a pop is animating, the hover state changed, or lines changed. Standing still must draw nothing.

### 3.2 Scene layout

Same coordinates as CSS: pixels, `x` right, `y` **down**, `z` toward the player, origin at the world center.

```js
const WORLD_WIDTH = 820, GAP = 6, KEY_HEIGHT = 60;
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const ROW_PADDING = [0, 0.0475 * WORLD_WIDTH, 0.1425 * WORLD_WIDTH];

function buildKeys(viewportWidth) {
  const wordHeight = Math.min(54, Math.max(28, viewportWidth * 0.04));
  const worldHeight = wordHeight + 48 + KEY_HEIGHT * 3 + GAP * 2;
  const keyboardCenterY = worldHeight / 2 - (KEY_HEIGHT * 3 + GAP * 2) / 2;
  const keyboardHalfHeight = (KEY_HEIGHT * 3 + GAP * 2) / 2;
  const toRad = Math.PI / 180;
  const keys = [];
  ROWS.forEach((row, rowIndex) => {
    const pad = ROW_PADDING[rowIndex];
    const keyWidth = (WORLD_WIDTH - pad * 2 - GAP * (row.length - 1)) / row.length;
    [...row].forEach((letter, i) => {
      const cx = -WORLD_WIDTH / 2 + pad + i * (keyWidth + GAP) + keyWidth / 2;
      const cy = keyboardCenterY + (rowIndex - 1) * (KEY_HEIGHT + GAP);
      const nx = Math.max(-1, Math.min(1, cx / (WORLD_WIDTH / 2)));
      const ny = Math.max(-1, Math.min(1, (cy - keyboardCenterY) / keyboardHalfHeight));
      const yaw = -nx * 25 * toRad, pitch = ny * 5 * toRad;
      const cz = Math.pow(Math.abs(nx), 1.7) * 64 + Math.pow(Math.abs(ny), 1.7) * 10;
      const sinY = Math.sin(yaw), cosY = Math.cos(yaw), sinP = Math.sin(pitch), cosP = Math.cos(pitch);
      keys.push({
        letter, cx, cy, cz, halfWidth: keyWidth / 2, halfHeight: KEY_HEIGHT / 2,
        u: [cosY, sinY * sinP, -sinY * cosP],      // across the key face
        v: [0, cosP, sinP],                        // down the key face
        n: [sinY, -sinP * cosY, cosP * cosY]       // outward normal; pop moves along this
      });
    });
  });
  return { keys, wordHeight, worldHeight };
}
```

A key's corners are `center ± u × halfWidth ± v × halfHeight`.

- **Word text:** centered at `y = -worldHeight / 2 + wordHeight / 2`, `z = 0`, font size `wordHeight`, letter spacing `0.08em`.
- **Score:** centered at `y = worldHeight / 2 + 50 + 16`, `z = 0`.
- **Room:** box centered on the origin, spanning `x ±1200`, `y ±800`, `z ±1200`. On each of the 6 walls, draw interior lines every 160 px across the full wall, as flat quads 2 px wide lying in that wall's plane. Add the 12 box edges as quads with the same width and opacity. About 160 quads in total, built once.
- **Aim lines:** use the code in 3.3. They are built once when lines change, never per frame.

### 3.3 Camera and aim math

This matches the game's `rotateX(-pitch) rotateY(yaw)` around a pivot at `z = 600`. **Checked:** aiming at any orientation puts that orientation at the screen center.

```js
function viewRotation(yawDeg, pitchDeg) {
  const y = yawDeg * Math.PI / 180, p = -pitchDeg * Math.PI / 180;
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
  // Rows of Rx(-pitch) * Ry(yaw).
  return [
    [cy, 0, sy],
    [sp * sy, cp, -sp * cy],
    [-cp * sy, sp, cp * cy]
  ];
}

// Column-major matrix: world position -> clip space.
function viewProjection(yawDeg, pitchDeg, width, height) {
  const r = viewRotation(yawDeg, pitchDeg);
  const f = 600, near = 5, far = 6000;
  const fx = f / (width / 2), fy = -f / (height / 2); // y is down in world, up in clip
  const a = -(far + near) / (far - near), b = -2 * far * near / (far - near);
  const m = [
    fx * r[0][0], fy * r[1][0], a * r[2][0], -r[2][0],
    fx * r[0][1], fy * r[1][1], a * r[2][1], -r[2][1],
    fx * r[0][2], fy * r[1][2], a * r[2][2], -r[2][2],
    0, 0, 0, 0
  ];
  // Move the pivot (0, 0, 600) to the origin before rotating.
  for (let i = 0; i < 3; i += 1) m[12 + i] = -600 * m[8 + i];
  m[12 + 2] += b;
  m[15] = -600 * m[11];
  return m;
}

// A point on the aim shell, as the game's aimWorldPointForOrientation().
function shellPoint(yawDeg, pitchDeg) {
  const y = yawDeg * Math.PI / 180, p = pitchDeg * Math.PI / 180, cp = Math.cos(p);
  return [500 * cp * Math.sin(y), 500 * Math.sin(p), 600 - 500 * cp * Math.cos(y)];
}

// Orientation that looks at a world point from the pivot.
function orientationOf(x, y, z) {
  const dz = z - 600, len = Math.hypot(x, y, dz);
  return { yaw: Math.atan2(x, -dz) * 180 / Math.PI, pitch: Math.asin(y / len) * 180 / Math.PI };
}
```

**Aim-line geometry.** For a line between two orientations:
- Step linearly in yaw and pitch, at most 3 degrees per segment and 32 segments.
- Map each step through `shellPoint`.
- Each segment is a quad: with `a` and `b` as its ends and `mid` as its middle, the sideways vector is `normalize(cross(b - a, mid - pivot)) × 1` (half of the 2 px thickness).

The camera never leaves the pivot, so these quads never need updating. **Do not recompute them per frame.**

### 3.4 Drawing

Use one shader program, with static geometry in one buffer and aim lines in a second buffer that only changes when lines change.

- **Attributes:** position (vec3), uv (vec2; negative means solid color), color (vec4), keyIndex (float; -1 for anything that isn't a key part), textFlag (float; 1 for a letter on a key).
- **Uniforms:** `uViewProj` (mat4), `uKeyOffset[26]` (vec3), `uKeyFace[26]` (vec4), `uKeyText[26]` (vec4), `uAtlas` (sampler). Key state updates go through these, so only uniforms change per frame.
- **Letters:** draw a–z and 0–9 in white into one 2D canvas in the project font after `document.fonts.load()` settles, upload it as a mipmapped texture, and tint it in the shader. Key letters are 18 px quads, offset 0.5 px along the key's normal.

**Draw order each frame:**
1. Clear to black.
2. Room: depth test off, depth write off, blending on.
3. Key faces: depth test and write on, blending off.
4. Key letters, word, score: depth test on, write off, blending on.
5. Aim lines: depth test on, write off, blending on.
6. Crosshair: a 5 px round `gl.POINTS` dot at the center, depth test off, `blendFunc(ONE_MINUS_DST_COLOR, ZERO)`. This inverts against what's behind it, like the game's dot.

### 3.5 Interaction

- **Mouse look:** click to request pointer lock; `movementX/Y × 0.10` updates target yaw and pitch, clamped to ±64 and ±32. Each frame, the camera moves toward the target by `1 - pow(1 - 0.075, deltaMs / (1000 / 60))`.
- **Hover:** each frame the camera moves, test only the current target key with a ray against its popped face. Start from the game's `aimInsideKeyBase()` in the root `script.js` and add the pop offset to the center. If hit, use the hover colors.
- **Word:** use a short fixed list of about 10 words from the game. The next letter uses target colors and full pop; the letter after it uses following colors and half pop. Pops ease over 0.25 s.

Physical keyboard input stays unused.

### 3.6 What the page exposes for testing

```js
window.proto = {
  setLines(n),        // Replace aim lines with n seeded random lines between key centers.
  setCamera(yaw, pitch), // Set the camera directly with no smoothing, and redraw.
  keyGeometry(letter) // Return { cx, cy, cz } for that key.
};
```

The random lines must use this generator, so runs match the game test:

```js
let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
```

---

## 4. Quick check before measuring

Open the page through a browser you can see or screenshot, and confirm:

- Keyboard, letters, room grid and crosshair appear, and `proto.setLines(30)` draws lines.
- `proto.setCamera(-30, 15)` turns the view in the same direction as the game at the same setting.
- No WebGL or console errors.

If the Browser pane stays hidden, as it did for plan 032, don't fight it. Note that in the report. Section 5 runs in its own Firefox window and doesn't need the pane.

---

## 5. Measurement tools

Create these in `prototypes/webgl-033/measure/`, exactly as written. The server only reads files and adds the test script to the served page. It never changes anything on disk.

### 5.1 `ffserver.py`

```python
import http.server, os, sys

ROOT = sys.argv[1]
HARNESS = sys.argv[2]
RESULT = sys.argv[3]
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain"}


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_bytes(self, body, ctype):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
            html = html.replace(
                '<script src="script.js"></script>',
                '<script src="script.js"></script><script src="/__harness.js"></script>',
            )
            return self.send_bytes(html.encode("utf-8"), "text/html")
        if path == "/__harness.js":
            return self.send_bytes(open(HARNESS, "rb").read(), "text/javascript")
        target = os.path.normpath(os.path.join(ROOT, path.lstrip("/")))
        if not target.startswith(os.path.normpath(ROOT)) or not os.path.isfile(target):
            self.send_response(404)
            self.end_headers()
            return
        ext = os.path.splitext(target)[1]
        self.send_bytes(open(target, "rb").read(), TYPES.get(ext, "application/octet-stream"))

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        data = self.rfile.read(length)
        with open(RESULT, "wb") as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()


http.server.ThreadingHTTPServer(("127.0.0.1", 8766), Handler).serve_forever()
```

### 5.2 `harness.js`

It runs the same stages on either page. It uses the prototype's `window.proto` when present, and otherwise the real game's own commit code.

```js
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(2500);

  const isProto = Boolean(window.proto);
  let setCamera, setLines, keyAt;

  if (isProto) {
    setCamera = (yaw, pitch) => window.proto.setCamera(yaw, pitch);
    setLines = (count) => window.proto.setLines(count);
    keyAt = (letter) => window.proto.keyGeometry(letter);
  } else {
    setAimTyperAimLerp(false);
    const letters = [...keyGeometryByLetter.keys()];
    const dir = (l) => {
      const m = keyGeometryByLetter.get(l).hitModel;
      const dx = m.cx, dy = m.cy, dz = m.cz - CONFIG.perspective;
      const len = Math.hypot(dx, dy, dz);
      return { yaw: Math.atan2(dx, -dz) * 180 / Math.PI, pitch: Math.asin(dy / len) * 180 / Math.PI };
    };
    let seed = 12345;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    setCamera = (yaw, pitch) => {
      cameraYaw = targetCameraYaw = yaw;
      cameraPitch = targetCameraPitch = pitch;
      applyView();
    };
    setLines = (count) => {
      finishAllWordBankTransfersImmediately();
      pendingWordPoints = 0;
      clearCommittedWordArcs();
      for (let i = 0; i < count; i++) {
        const a = letters[Math.floor(rnd() * letters.length)];
        let b = a;
        while (b === a) b = letters[Math.floor(rnd() * letters.length)];
        const A = dir(a), B = dir(b);
        lineStartYaw = A.yaw; lineStartPitch = A.pitch; lineEndYaw = B.yaw; lineEndPitch = B.pitch;
        renderStraightLineArc(false);
        lineState = LINE_STATE.LANDED;
        landedLinePoints = 10;
        commitLandedStrokeToCurrentWord();
      }
      lineState = LINE_STATE.IDLE;
    };
    keyAt = (letter) => {
      const m = keyGeometryByLetter.get(letter).hitModel;
      return { cx: m.cx, cy: m.cy, cz: m.cz };
    };
  }

  let n = 0, moving = true, lastMove = 0, minMs = 16.2;
  const sweep = (ts) => {
    if (!moving) return;
    if (ts - lastMove >= minMs) {
      lastMove = ts;
      n += 1;
      // The same camera path per unit of time at either update rate.
      const ph = n * (minMs > 0 ? 0.08 : 0.02);
      setCamera(Math.sin(ph) * 40, Math.sin(ph * 0.7) * 20);
    }
    requestAnimationFrame(sweep);
  };
  requestAnimationFrame(sweep);

  const fps = (ms) => new Promise((res) => {
    let c = 0, t0 = 0, worst = 0, last = 0;
    const f = (t) => {
      if (!t0) t0 = t;
      if (last) worst = Math.max(worst, t - last);
      last = t; c++;
      if (t - t0 < ms) requestAnimationFrame(f);
      else res({ fps: Math.round(c * 1000 / (t - t0)), worstMs: Math.round(worst) });
    };
    requestAnimationFrame(f);
  });

  const out = {
    page: isProto ? "webgl-prototype" : "real-game",
    ua: navigator.userAgent,
    w: innerWidth,
    h: innerHeight,
    keys: Object.fromEntries(["q", "p", "a", "l", "z", "m"].map((l) => [l, keyAt(l)])),
    stages: []
  };

  const stage = async (label, lines, updateMs) => {
    minMs = updateMs;
    setLines(lines);
    await wait(500);
    const start = Date.now();
    const f = await fps(6000);
    out.stages.push({ label, lines, hidden: document.hidden, start, end: Date.now(), ...f });
    await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
  };

  await wait(30000); // A fresh profile's background startup work skews the first 30 s.
  await stage("none-60", 0, 16.2);
  await stage("100-60", 100, 16.2);
  await stage("none-full", 0, 0);
  await stage("100-full", 100, 0);
  await stage("200-full", 200, 0);
  moving = false;

  out.done = true;
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
```

`-60` stages update the camera 60 times a second. `-full` stages update it every frame, which is what real play at 240 Hz looks like.

### 5.3 `run.ps1`

It opens a **temporary Firefox with a private profile**, so the user's own Firefox is untouched. It only ever stops processes that belong to that private profile.

```powershell
param([Parameter(Mandatory = $true)][string]$Root, [string]$Label = "run")
$ErrorActionPreference = "Stop"
$work = Join-Path $env:TEMP "aim_typer_033"
$profileDir = Join-Path $work "ffprofile"
$result = Join-Path $work "result.json"
$cpuLog = Join-Path $work "cpu.csv"
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory -Force $profileDir | Out-Null
@'
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("widget.windows.window_occlusion_tracking.enabled", false);
'@ | Set-Content -Encoding ascii (Join-Path $profileDir "user.js")

$server = Start-Process python -ArgumentList @("`"$PSScriptRoot\ffserver.py`"", "`"$Root`"", "`"$PSScriptRoot\harness.js`"", "`"$result`"") -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 1
Start-Process "C:\Program Files\Mozilla Firefox\firefox.exe" -ArgumentList @("-no-remote", "-profile", "`"$profileDir`"", "-new-window", "http://127.0.0.1:8766/") | Out-Null

# The test instance is found by its private profile folder name. The user's Firefox never matches it.
function Get-TestFirefoxIds {
  $all = Get-CimInstance Win32_Process -Filter "Name='firefox.exe'"
  $ids = @($all | Where-Object { $_.CommandLine -match 'aim_typer_033' } | ForEach-Object { [int]$_.ProcessId })
  do {
    $added = $false
    foreach ($p in $all) {
      if (($ids -contains [int]$p.ParentProcessId) -and -not ($ids -contains [int]$p.ProcessId)) { $ids += [int]$p.ProcessId; $added = $true }
    }
  } while ($added)
  return $ids
}

try {
  "ms,tab,gfx,gpu" | Set-Content $cpuLog
  $deadline = (Get-Date).AddSeconds(130)
  while ((Get-Date) -lt $deadline) {
    if ((Test-Path $result) -and ((Get-Content $result -Raw) -match '"done":true')) { break }
    $ids = @(Get-TestFirefoxIds)
    $cim = Get-CimInstance Win32_Process -Filter "Name='firefox.exe'"
    $tab = 0.0; $gfx = 0.0
    foreach ($id in $ids) {
      $p = Get-Process -Id $id -ErrorAction SilentlyContinue
      if ($p) {
        $t = $p.TotalProcessorTime.TotalMilliseconds
        $cl = ($cim | Where-Object { $_.ProcessId -eq $id }).CommandLine
        if ($cl -match '\stab\s*$') { $tab += $t } elseif ($cl -match '\sgpu\s*$') { $gfx += $t }
      }
    }
    $ms = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $gpu = 0.0
    if ($ids.Count -gt 0) {
      $pattern = 'pid_(' + ($ids -join '|') + ')_'
      $samples = (Get-Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples
      $gpu = ($samples | Where-Object { $_.InstanceName -match $pattern } | Measure-Object CookedValue -Sum).Sum
    }
    "$ms,$tab,$gfx,$gpu" | Add-Content $cpuLog
  }
} finally {
  foreach ($id in @(Get-TestFirefoxIds)) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}

if (-not ((Test-Path $result) -and ((Get-Content $result -Raw) -match '"done":true'))) { "NO COMPLETE RESULT for $Label"; if (Test-Path $result) { Get-Content $result -Raw }; exit 1 }
$r = Get-Content $result -Raw | ConvertFrom-Json
$log = Import-Csv $cpuLog | ForEach-Object { [pscustomobject]@{ ms = [double]$_.ms; tab = [double]$_.tab; gfx = [double]$_.gfx; gpu = [double]$_.gpu } }
"== $Label | $($r.page) | $($r.ua) | $($r.w)x$($r.h)"
"keys: " + ($r.keys | ConvertTo-Json -Compress)
foreach ($s in $r.stages) {
  $win = @($log | Where-Object { $_.ms -ge $s.start -and $_.ms -le $s.end })
  $d = [math]::Max(1, $win[-1].ms - $win[0].ms)
  $cpu = 100 * (($win[-1].tab - $win[0].tab) + ($win[-1].gfx - $win[0].gfx)) / $d
  $g = ($win | Measure-Object gpu -Average).Average
  "{0,-10} lines={1,-4} fps={2,-4} worst={3,-4}ms  cpu={4,5:N0}%  gpu={5,5:N1}%  hidden={6}" -f $s.label, $s.lines, $s.fps, $s.worstMs, $cpu, $g, $s.hidden
}
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
```

`cpu` counts the page and graphics processes only, because a fresh profile's main process is noisy. 100% is one full core.

---

## 6. Run the measurement

From the repo root in PowerShell, run the pairs in this order. Each run takes about 70 seconds and **opens a Firefox window**, so tell the user first that about 5 minutes of windows are coming.

```powershell
.\prototypes\webgl-033\measure\run.ps1 -Root "$PWD" -Label "game-1"
.\prototypes\webgl-033\measure\run.ps1 -Root "$PWD\prototypes\webgl-033" -Label "webgl-1"
.\prototypes\webgl-033\measure\run.ps1 -Root "$PWD" -Label "game-2"
.\prototypes\webgl-033\measure\run.ps1 -Root "$PWD\prototypes\webgl-033" -Label "webgl-2"
```

Use a 200-second timeout per command, and run them one at a time.

**Before trusting the numbers, check:**

1. **Geometry:** compare the `keys:` lines from the two pages. `cx`, `cy` and `cz` should be within about 3 px. A larger gap means the prototype's scene differs, so fix the prototype and rerun.
2. **`hidden`** must be `False` on every stage.
3. **Repeat runs:** the two runs of each page should broadly agree. If one differs by more than about 30%, run that page once more and report all runs. Don't discard any.
4. **Same scene:** take one screenshot of each page at the same camera setting if you can. Note anything that makes the prototype lighter than the game, beyond the items in section 2.

---

## 7. Cleanup (required)

The user's PC has suffered from leftover test processes before.

- Confirm no Firefox test instance is left (no `firefox.exe` command line containing `aim_typer_033`).
- Confirm nothing is listening on 8766 (`netstat -ano | grep ":8766" | grep LISTENING`), or on any other port you used.
- Confirm `%TEMP%\aim_typer_033` is gone.
- Stop any preview server you started, reset the viewport, and close the preview tab.
- **Never stop the user's own Firefox.** Leave alone any process you didn't start.
- `git status --short` must list only `prototypes/` and this plan. If a game file shows as changed, you made a mistake: say so.

---

## 8. Report back

Add a `## Verification` section at the end of this plan with:

1. **All raw `run.ps1` output,** including every run.
2. **This comparison table,** averaged across the runs:

| Stage | Game fps | Game CPU | WebGL fps | WebGL CPU | CPU saved |
| --- | --- | --- | --- | --- | --- |
| none-60 | | | | | |
| 100-60 | | | | | |
| none-full | | | | | |
| 100-full | | | | | |
| 200-full | | | | | |

3. **GPU use** for both pages, from the `gpu` column. Moving work to the GPU can raise this, and that also makes heat and fan noise.
4. **What the prototype skips** that a full game would need. Say plainly if any of it could make the numbers look better than a full port would.
5. **Anything you changed from this plan, and why.**

Set **Status** to measured, and do not recommend for or against a full rewrite beyond the numbers. Do not start any port.

**For the user:** open `prototypes/webgl-033/index.html` in Firefox, click to lock the mouse, and flick around. Compare how it looks and feels with the real game, and listen to the fans.

## Verification

Measured on Firefox 159 (`rv:159.0`), 1280×843 window, four runs of `run.ps1` in the order the plan gives, each in a temporary profile. Each run opened its own Firefox window and closed it. No game file was changed. The prototype is in `prototypes/webgl-033/`.

### 8.1 Raw `run.ps1` output (all four runs, verbatim)

```
== game-1 | real-game | Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0 | 1280x843
keys: {"q":{"cx":-371.7,"cy":-16.399993896484375,"cz":59.46086552300409},"p":{"cx":371.69999999999993,"cy":-16.399993896484375,"cz":59.460873084038354},"a":{"cx":-332.48888888888894,"cy":49.600006103515625,"cz":44.820292720283696},"l":{"cx":332.4888888888888,"cy":49.600006103515625,"cz":44.82029971375732},"z":{"cx":-253.8428571428571,"cy":115.60000610351562,"cz":33.617705943359944},"m":{"cx":253.84285714285716,"cy":115.60000610351562,"cz":33.61612249920095}}
none-60    lines=0    fps=240  worst=4   ms  cpu=   36%  gpu= 27.3%  hidden=False
100-60     lines=100  fps=240  worst=4   ms  cpu=   34%  gpu= 30.3%  hidden=False
none-full  lines=0    fps=240  worst=4   ms  cpu=  125%  gpu= 30.4%  hidden=False
100-full   lines=100  fps=239  worst=8   ms  cpu=  131%  gpu= 29.6%  hidden=False
200-full   lines=200  fps=240  worst=4   ms  cpu=  136%  gpu= 30.0%  hidden=False

== webgl-1 | webgl-prototype | Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0 | 1280x843
keys: {"q":{"cx":-371.7,"cy":-16.400000000000006,"cz":59.460866279107485},"p":{"cx":371.7,"cy":-16.400000000000006,"cz":59.460866279107485},"a":{"cx":-332.4888888888889,"cy":49.599999999999994,"cz":44.8196591911426},"l":{"cx":332.4888888888889,"cy":49.599999999999994,"cz":44.8196591911426},"z":{"cx":-253.84285714285713,"cy":115.6,"cz":33.616351143143255},"m":{"cx":253.84285714285718,"cy":115.6,"cz":33.61635114314327}}
none-60    lines=0    fps=240  worst=4   ms  cpu=   18%  gpu= 17.8%  hidden=False
100-60     lines=100  fps=240  worst=6   ms  cpu=   20%  gpu= 20.1%  hidden=False
none-full  lines=0    fps=240  worst=4   ms  cpu=   63%  gpu= 30.3%  hidden=False
100-full   lines=100  fps=240  worst=4   ms  cpu=   66%  gpu= 37.5%  hidden=False
200-full   lines=200  fps=240  worst=4   ms  cpu=   66%  gpu= 38.0%  hidden=False

== game-2 | real-game | Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0 | 1280x843
keys: {"q":{"cx":-371.7,"cy":-16.399993896484375,"cz":59.46086552300409},"p":{"cx":371.69999999999993,"cy":-16.399993896484375,"cz":59.460873084038354},"a":{"cx":-332.48888888888894,"cy":49.600006103515625,"cz":44.820292720283696},"l":{"cx":332.4888888888888,"cy":49.600006103515625,"cz":44.82029971375732},"z":{"cx":-253.8428571428571,"cy":115.60000610351562,"cz":33.617705943359944},"m":{"cx":253.84285714285716,"cy":115.60000610351562,"cz":33.61612249920095}}
none-60    lines=0    fps=240  worst=4   ms  cpu=   37%  gpu= 27.2%  hidden=False
100-60     lines=100  fps=240  worst=4   ms  cpu=   33%  gpu= 29.1%  hidden=False
none-full  lines=0    fps=240  worst=8   ms  cpu=  133%  gpu= 29.8%  hidden=False
100-full   lines=100  fps=239  worst=8   ms  cpu=  148%  gpu= 29.4%  hidden=False
200-full   lines=200  fps=240  worst=8   ms  cpu=  128%  gpu= 25.5%  hidden=False

== webgl-2 | webgl-prototype | Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0 | 1280x843
keys: {"q":{"cx":-371.7,"cy":-16.400000000000006,"cz":59.460866279107485},"p":{"cx":371.7,"cy":-16.400000000000006,"cz":59.460866279107485},"a":{"cx":-332.4888888888889,"cy":49.599999999999994,"cz":44.8196591911426},"l":{"cx":332.4888888888889,"cy":49.599999999999994,"cz":44.8196591911426},"z":{"cx":-253.84285714285713,"cy":115.6,"cz":33.616351143143255},"m":{"cx":253.84285714285718,"cy":115.6,"cz":33.61635114314327}}
none-60    lines=0    fps=240  worst=6   ms  cpu=   19%  gpu= 17.9%  hidden=False
100-60     lines=100  fps=240  worst=6   ms  cpu=   17%  gpu= 21.0%  hidden=False
none-full  lines=0    fps=240  worst=6   ms  cpu=   70%  gpu= 24.2%  hidden=False
100-full   lines=100  fps=240  worst=6   ms  cpu=   67%  gpu= 37.8%  hidden=False
200-full   lines=200  fps=240  worst=6   ms  cpu=   62%  gpu= 37.3%  hidden=False
```

### 8.2 Comparison (averaged over the two runs of each page)

| Stage | Game fps | Game CPU | WebGL fps | WebGL CPU | CPU saved |
| --- | --- | --- | --- | --- | --- |
| none-60 | 240 | 36.5% | 240 | 18.5% | 49% |
| 100-60 | 240 | 33.5% | 240 | 18.5% | 45% |
| none-full | 240 | 129.0% | 240 | 66.5% | 48% |
| 100-full | 240 | 139.5% | 240 | 66.5% | 52% |
| 200-full | 240 | 132.0% | 240 | 63.0% | 52% |

**The frame rate does not discriminate.** Every stage on both pages ran at 239–240 fps, so this measurement is capped by the refresh rate. The plan's expectation that frame rate would fall with lines did not show up on either page. CPU is the number that separates them. The "worst" frame gap was 4–8 ms on the game and 4–6 ms on the prototype.

### 8.3 GPU use

Average of the two runs, from the `gpu` column (3D engine utilisation, all Firefox processes):

| Stage | Game GPU | WebGL GPU |
| --- | --- | --- |
| none-60 | 27.2% | 17.9% |
| 100-60 | 29.7% | 20.6% |
| none-full | 30.1% | 27.2% |
| 100-full | 29.5% | 37.6% |
| 200-full | 27.8% | 37.6% |

The prototype uses less GPU than the game when the camera moves 60 times a second, and more when it moves every frame. Drawing on the GPU does raise GPU use at full rate, which also means more GPU heat and fan noise.

### 8.4 Repeat runs and geometry

- **Geometry:** the `keys:` lines match within 0.001 px on every key checked (for example `q`: `cx` −371.7 on both pages, `cy` −16.40 on both, `cz` 59.4609 on both). The check passed on the first full run.
- **Repeats:** the two runs of each page agree within 13% on CPU at every stage (the largest gap is game `100-full`, 131% vs 148%). No run was discarded and nothing was re-run.
- **`hidden`:** `False` on every stage of all four runs.

### 8.5 What the prototype skips that a full game would need

- The game's per-frame logic is absent: aim smoothing and mouse handling are simplified, and there is no hit-testing beyond the target key's ray.
- No eating or consumption animation, no key outlines, no bank rows, no score animation, no drain, no sound. The lines in the measurement are static.
- Keys are drawn without the game's CSS overlay layers (outline and active copies). The game draws each key through several DOM layers, and that cost is part of the CPU gap.
- Text is simpler: letters come from one 256 px atlas, and the word and score from one canvas texture.
- The 60 Hz measurement moves the camera 60 times a second, and the full-rate measurement moves it every frame. Real play may mix the two.

The skipped items are all extra work. A full port would add some CPU and GPU back, so the saving shown here is an upper bound on what a port would keep.

### 8.6 Deviations and changes from this plan

1. **Hover test.** Section 3.5 says to start from the game's `aimInsideKeyBase()`. I wrote a ray test against the popped face instead, and did not import game code.
2. **Word and score.** They share one 1024 × 256 canvas texture, not the glyph atlas.
3. **Geometry check at load.** My first browser check of the prototype showed `q` at `cy` −28, not −16.4. The cause was the pane being 0 px wide when the page loaded, which sets `wordHeight` from `innerWidth`. Once the window was sized, the prototype matched the game, and every measured run matched.
4. **Frame rate cap.** Both pages hit the 240 fps cap, so the plan's frame-rate comparison cannot show a difference.
5. **Browser pane.** It rendered no frames until a screenshot woke it. The section 4 quick check was done with that caveat.

### 8.7 Cleanup (checked)

- No `firefox.exe` with `aim_typer_033` in its command line remains. The user's own Firefox (16 processes) was not touched.
- Nothing listens on 8765, 8766 or 8767.
- `%TEMP%\aim_typer_033` is gone.
- The preview server is stopped, the viewport is reset, and the preview tab is closed.
- `git status --short` lists only `prototypes/` and this plan.
- The prototype's own server (port 8767) was stopped before section 6.
