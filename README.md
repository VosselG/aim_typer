# Aim Typer

**Type with your mouse.** A first-person aim trainer disguised as a typing game. A curved keyboard floats in front of you in a dark 3D room. A word appears, and you aim at each letter and click it. Only clean, straight flicks between letters score, so it calibrates your hand to your mouse and trains you to move it with more precision. Chain clean words together and the multiplier builds.

**Play it:** [aim-typer.netlify.app](https://aim-typer.netlify.app) or [vossel.ca/aim-typer](https://vossel.ca/aim-typer/)

*Working name. It may change.*

---

## How to play

- **Move the mouse** to look around. The small dot in the middle is your crosshair.
- **Left click** fires at the key under the crosshair. Your real keyboard does nothing.
- **Right click** pauses and resumes.
- Click the letters of the word in order.

The game scores *how you move*. Flick quickly and in a straight line from one key to the next, then land on it, and the path is drawn as a line and banked. Longer clean flicks are worth more. A messy flick scores nothing for that link, and the line fades to grey. Nothing is ever subtracted: there are no timers, accuracy grades or rankings.

Because only controlled, accurate movement pays, you learn how far your mouse travels for a given turn and stop overshooting and correcting. Players tend to find their aim gets gentler and more precise.

Finish a word with every link clean, including the jump into the next word, and it is held in a **stack** that raises your multiplier (x1, x1.2, x1.4, and so on). When a link breaks, the whole stack is eaten and paid out as one long chain, with a rising orchestra hit on each payout.

The pause screen has a **sensitivity** setting (this game, CS2 or Valorant units) and a **lifetime score** saved in your browser.

For the full tour of features, see [docs/project_overview.md](docs/project_overview.md).

## Requirements

- A desktop browser with **WebGL2** (current Firefox, Chrome or Edge). Without it the page shows a plain message.
- A mouse. It is designed around a mouse at a high refresh rate, and has been tuned mostly in Firefox.
- Pointer lock must be allowed (the browser asks on the first click).

## Run it locally

There is no build step and nothing to install. The game is plain HTML, CSS and JavaScript.

Serve the folder with any static web server and open it in your browser:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

Opening `index.html` directly from disk also works (the orchestra hit is bundled as base64 for that reason).

## Tech

- Plain `<script>` tags with a shared global scope. No framework, bundler or dependencies.
- WebGL2 is the only renderer. It draws the keys, letters, room, aim lines, score and crosshair.
- Sound is generated with the Web Audio API. The only audio file is a single orchestra hit.
- Feel is config-driven: nearly every number lives in `src/01-config.js`.
- Font: JetBrains Mono (and Bowlby One for the payout pulse), loaded from Google Fonts with fallbacks.

## Project layout

```
index.html, style.css   page shell
src/                    game logic (01-config.js ... 27-pause-settings.js)
render/                 WebGL2 renderer
assets/audio/           orchestra hit (mp3 and base64 copy)
docs/                   project rules, overview, implementation plans
tools/replay/           replay and golden-file regression tests
tools/measure/          measurement and check scripts
```

[docs/project_rules.txt](docs/project_rules.txt) is the source of truth for how the game behaves and looks.

## Tests

Scripted replays are compared against five recorded golden files (default behavior, aim smoothing off, flick gate off, word banking off, perfect stacking off):

```bash
node tools/replay/compare_golden.js
```

## Status

Work in progress. Feedback is welcome, especially on how the flick detection feels at different sensitivities and refresh rates.
