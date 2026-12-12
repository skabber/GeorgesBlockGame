# George's Block Game

A drag-and-drop block puzzle for the browser with a flat, top-down 2D look, set against a procedurally generated Mondrian painting. Built with [three.js](https://threejs.org/) and [Vite](https://vite.dev/).

Drag shapes from the tray onto an 8×8 board. Complete a row or column and it explodes. Keep going until nothing fits.

## Run it

```bash
npm install
npm run dev        # opens http://localhost:5173
```

Production build:

```bash
npm run build      # outputs to dist/
npm run preview    # serves the production build locally
```

## How to play

- The board is **pre-seeded** with a random selection of shapes before each game starts.
- You get **3 random shapes** at a time. Drag one onto the board; it only drops if every block lands on a free cell.
- The tray refills once all **three** shapes have been placed.
- A full **row or column explodes into water** – the blocks dissolve into a spray of droplets that spills off the board. Lines that would clear glow while you hover.
- **Scoring:** 3 points per block placed, 20 points per line cleared.
- Every cleared line brings **five seconds of motivational emojis**.
- Beat the high score and the camera **zooms in and back out**.
- **Game over** when none of the remaining shapes fits anywhere. Enter your name for the leaderboard – high scores are stored in `localStorage`, no server involved.

Shapes: 3×3, 2×2, L (3×1), 4×1, 5×1, 3×2 and 1×1 diagonal, dealt in random orientations.

Works with mouse and touch. Sound effects are synthesised with the Web Audio API and can be muted from the HUD.

## Project layout

```
index.html          markup for the HUD, start screen and game-over screen
src/main.js         app wiring: scene and top-down camera, game flow, animations, celebrations
src/game.js         pure rules: board state, placement, line clears, seeding, game-over detection
src/shapes.js       shape library, rotation and grid <-> world helpers
src/drag.js         pointer drag & drop: the piece follows the pointer, its shadow snaps to the grid
src/board.js        the board (frame + cells) and the tray slot positions
src/mondrian.js     generates the Mondrian painting behind the game (new on every load)
src/blocks.js       block and shape meshes
src/animator.js     tween runner
src/effects.js      water-droplet bursts, block dissolve and line flashes
src/hud.js          DOM overlay (score, screens, leaderboard, popups, motivational emojis)
src/storage.js      high-score persistence (localStorage)
src/audio.js        synthesised sound effects
src/debug.js        dev-only helpers (`window.__blockGame`), excluded from production builds
```
