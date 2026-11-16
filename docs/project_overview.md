# Aim Typer — project overview

*Working name: "Aim Typer" (the project folder is `aim_typer`). Current version: 0.39.0.*

Aim Typer is a small browser game where you **type with your mouse**. A curved keyboard floats in front of you in a dark 3D room. A word appears. You look around with the mouse, point the crosshair at the right letter, and click it. Then the next letter, and the next, until the word is done.

That is the whole game. What makes it interesting is how it *scores*: it rewards the way you move your hand, and it never punishes you.

It is plain HTML, CSS and JavaScript. It has no frameworks, no dependencies and no build step, and it draws everything with WebGL2.

---

## The idea in one minute

- You are standing in front of a big curved keyboard that contains only the letters A to Z.
- Your mouse is your head. Moving it turns the camera, and a small dot in the middle of the screen is your crosshair.
- Left click fires at whatever key is under the crosshair. Typing on your real keyboard does nothing.
- To score points you have to **flick in a straight line** from one key to the next. Land clean on the next letter and the game draws your path as a glowing line and banks the points.
- Chain several clean words in a row and a **multiplier** starts to build.
- When a word or a whole chain finishes, your lines are *eaten* from start to end, and each one pays out into your score with a counting animation and a sound.

There are no timers, no accuracy grades, no ranks and no "you failed" messages. If a flick isn't clean, the line fades to grey and you simply score nothing for it. Your total only ever goes up.

---

## What it feels like

### The room and the keyboard
The keyboard is bent around you in a curve, like a wall of buttons. The keys are flat, dark and minimal. The world is black. Its only decoration is a faint grid on the walls, floor and ceiling of a box (or a sphere, if you switch the shape).

Which key is which, at a glance:

| What | Look |
|---|---|
| The letter you must click now | White-ish (grey `#999`) |
| The letter after it | Partly lit, so you can plan the next move |
| Every other key | Dim |
| The key under your crosshair | Bright white |
| A correct click | A short blue flash (`#0066ff`) |
| A wrong key | A short grey flash, and no sound |

When a key becomes your target it **pops out** toward you, along the direction its own face points (not straight forward), so the keyboard feels like a physical object with depth. It eases back when you've used it.

### The word
The current word is shown in a monospace font (JetBrains Mono). Letters you've already hit dim down, and the rest stay bright. There is a bank of 100 short everyday and "computer-ish" words (`apple`, `river`, `cursor`, `thread`, `pixel`, `binary`…).

### The aim
- Mouse look has a bit of **smoothing** (the camera lags behind your hand slightly), which is what makes flicks feel weighty. It can be switched off.
- The cursor is hidden. A tiny dot at the center **inverts** whatever is behind it, so it stays visible on dark and light keys.
- The view is limited, so you can't spin around.

---

## The scoring system (the heart of the game)

### Straight-line flicks
After you click a key, the next target is somewhere else on the keyboard. The game watches how you travel from the key you just clicked to the next one:

1. **Wait** — you are resting on the key you just clicked.
2. **Flick** — you move fast, in a burst. A slow drift doesn't count. The game checks the *shape* of the movement: most of your travel has to happen inside one short burst (about 150 ms).
3. **Stay straight** — if your path bends more than 15° from where you started, the line breaks.
4. **Land** — you slow down and settle on the correct key. The line is "landed".
5. **Click** — clicking the target banks the line.

Points are simply **the angular distance you travelled** (one point per degree of view), so a long clean flick across the keyboard is worth more than a hop to a neighboring key.

Things that break a line (each one is just a silent miss or a grey fade, never a penalty):
- bending the path too much,
- not flicking fast enough, or flicking too tiny a distance,
- missing the key and stopping off-target,
- re-accelerating after landing,
- **overflicking and pulling back** to brake on the key. The game tracks your raw mouse movement for this, because the smoothed camera never really reverses.

### The aim line
Your path is drawn as a thin line in the 3D world, bending around you on an invisible sphere. It starts at the exact edge of the key you left and ends at the exact edge of the key you reached. It is drawn from your *idealized* start and end, not from your real wobbly mouse trail, so a perfect flick draws a perfect line.

### Double letters
Words like `apple` or `green` need the same key twice. The game doesn't ask you to flick at nothing. If you're still sitting on the key, clicking it again is a "stay": no line, and the link still counts as clean.

### Banking happens per word
Points from your clean lines don't go to your score right away. They wait, with their lines frozen in the world, until the **word is finished**. Then they're cashed in.

### Eating the lines
When a word finishes, its lines are *eaten* one after another, from the start of each line to its end, at a steady speed (30° per second). A bright head travels along the front of each line as it disappears. Longer lines take longer to eat, with no easing.

While they're eaten:
- Each clicked key you used has a thin **outline** around it. As the eating reaches it, the outline flashes and disappears, and pays 1 point.
- Under the keyboard a row appears: **`base × multiplier = worth`**. The base counts up as the line is eaten. When the end of a line is reached, the worth pulses (glows white, switches to a heavy display font, and tilts at a random angle for a moment).
- That worth is a pool that **drains into your main score** at a steady rate. The big number climbs as it drains, and gives one final yellow pulse when it's done.
- Every time the worth pulses, an **orchestra hit** plays, a little higher each time in the same chain. It resets to its starting pitch when everything is cashed in.

### Perfect words and the chain multiplier
If every letter in a word is joined cleanly (by a straight line or a double-letter stay) **and** the jump from its last letter into the *next* word's first letter is clean too, the word is **perfect** and is *held* instead of eaten. It stays on screen as part of a **stack**.

Each confirmed word in the stack raises the multiplier for the next one: ×1, ×1.2, ×1.4, ×1.6 and so on. Every point carries the multiplier it had at the moment you earned it, so later changes never rewrite what it was worth.

The moment a link is broken, the entire stack is eaten together as one long chain. All its lines pay out in order, and the multiplier resets to ×1. The stack has no size limit. A really long run makes for a long, satisfying cash-in, and the more you stack, the more you have riding on keeping it clean.

If the straight-line system is off or word banking is off, the game falls back to simpler behaviors (immediate banking, no multiplier). Those are mostly there for testing and tuning.

---

## Sound

Everything is generated live with the Web Audio API, apart from one orchestra-hit sample.

- **Aim-line tick.** While your line is on screen it ticks like a Geiger counter. A faster flick ticks faster, a slow one slower, and a stopped line is silent. Each tick has a slightly random pitch.
- **Correct-click thud.** A short, soft, low "thud" made from filtered noise, tuned to blend with the physical sound of the real mouse click rather than fight it. A wrong key plays nothing.
- **Orchestra hit.** Plays on each worth pulse and rises in pitch through a chain. Pitch-shifting uses a phase vocoder, so the hit stays the same length at every pitch. Every pitch is prepared during the loading screen.
- Sound is suspended when you pause, and the game runs fine without audio.

---

## Pause screen

A **right click** pauses and resumes. The pause is a *true freeze*. Pulses, drains, eating, key pops, aim smoothing and word timers all stop and continue from exactly where they were. The screen dims to 80% black and shows:

- `paused.`
- **Mouse sensitivity.** A dropdown (*this game*, *CS2*, *Valorant*) and a number box. Type your sensitivity from CS2 or Valorant and the game converts it to its own units, so the flicks feel the way your muscle memory expects. It is saved in your browser.
- **Lifetime score.** Every point you've ever banked across all sessions. It saves when you pause and when you close or hide the page. There is no reset button (you'd have to clear the browser storage).

Pausing also releases the mouse so you can use the settings. A right click on the pause screen resumes and recaptures the mouse.

---

## Look and feel decisions

- Minimal, programmer-like, black background, monospace type.
- No UI chrome. Even the score is a number floating in the 3D world under the keyboard, and it moves with the camera.
- No labels, badges, medals or leaderboards. The only "reward" is the cash-in animation.
- A short loading screen (a thin bar that fills in four steps: renderer, fonts, warm-up render, orchestra hit) hides the one-time work so the game starts smooth. It fades out when it's ready (it gives up waiting after 5 seconds).
- If the browser has no WebGL2, the page shows a single plain message instead of the game.

---

## Under the hood (for the curious)

**Stack:** classic `<script>` tags, shared global scope, no modules, no bundler, no npm. Load order is `render/01–08`, then `src/01–27`. The game has 27 `src/` files, each covering one topic (config, words, score display, key geometry, the straight-line state machine, banking, input, pause and settings, and so on), and 8 `render/` files for the WebGL renderer.

**Rendering:** WebGL2 is the only renderer. It draws keys, letters, the word, the room, aim lines, key outlines, the score, the equation rows and even the crosshair. Aim lines live in two vertex buffers: a *frozen* one (committed lines wait there with zero per-frame work) and a *moving* one (the line being drawn, broken or eaten). It redraws only when something changed, so a still screen costs nothing.

**Config-driven feel:** nearly every number mentioned above (sensitivity, smoothing, break angle, burst window, eating speed, drain rate, pulse sizes and colors, sound levels, loading timings) lives in one config file (`src/01-config.js`). Tuning the game's feel is editing numbers, not code.

**A game clock:** all in-game time goes through `gameNow()` / `gameSetTimeout()`, which exclude paused time. That is how a pause can freeze *everything* with no special cases.

**Input:** pointer lock for mouse look. Raw `movementX/Y` is scaled by a setting that accounts for the browser's pointer-speed scaling, then converted into view degrees. The flick detector works on raw input, while rendered-motion checks (landing, breaking) work on the smoothed camera, which is why both exist.

**Testing tools** (in `tools/`):
- A **replay system** with a fake clock records a scripted play-through and compares it against five **golden** files (default behavior, aim smoothing off, flick gate off, word banking off, perfect-stacking off). Any change to scoring that isn't intended shows up as a diff. `node tools/replay/compare_golden.js` runs the comparison.
- A set of **measurement and check scripts** (`tools/measure/`) for layout, rendering, pops, outlines, the worth drain, row slides, the counter-flick break and so on.

**Project docs** (in `docs/`):
- `project_rules.txt` is the single source of truth for how the game behaves and looks.
- `docs/implement-plans/` holds more than 60 numbered implementation plans, from the first world grid to the lifetime score. Each is a short, self-contained spec written before the code, and each ends with a verification report.
- `testing.txt`, `notes.txt` and `ideas.txt` hold the testing procedure, scratch notes and future ideas.

**How it was built:** features were designed in conversation, written as small plans, implemented from those plans, and then checked against the real code and replays. That's why there are so many plans, and why the rules file is so detailed.

---

## Where to play it

- Netlify: **aim-typer.netlify.app**
- Portfolio: **vossel.ca/aim-typer/**

Tip: play fullscreen with a mouse. Your own sensitivity (in the pause menu) matters a lot. The game is designed around a mouse at high refresh rates (it's tuned on a 240 Hz display with a 3200 DPI mouse and has been tested mostly in Firefox).

---

## A note from the maker

The goal wasn't to build another aim trainer with scores to chase. It was to make the *movement itself* feel good: the flick, the landing, the small satisfying "thud", and the line eaten by its own bright head and paid out in a rising chord. After a while of playing, I noticed I'd started using my mouse in a gentler, more precise way. That was the real point.

*It's a work in progress and the name isn't final.*
