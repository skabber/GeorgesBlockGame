import * as THREE from 'three';
import { BoardView, BOARD_SIZE, LIFT_Y } from './board.js';
import { ShapeView, disposeBlock, setBlockGlow } from './blocks.js';
import { Animator, linear, easeOutCubic, easeInOutCubic, easeOutBack, easeOutQuad } from './animator.js';
import { Vanish, Droplets, Flash } from './effects.js';
import { GameState, POINTS_PER_BLOCK, POINTS_PER_LINE } from './game.js';
import { shapeOrigin } from './shapes.js';
import { DragController } from './drag.js';
import { Hud } from './hud.js';
import { createAudio } from './audio.js';
import { mondrianDataUrl } from './mondrian.js';
import { loadScores, saveScore, qualifies, getLastName, setLastName } from './storage.js';

/** The board and tray are viewed straight from above: world +x is screen-right, world +z is screen-down. */
const CAM_CENTER = new THREE.Vector3(0, 20, 1.4);
/** Half-size of the board + tray around CAM_CENTER, with extra room at the top for the HUD and celebration banner. */
const CONTENT_HALF_WIDTH = 4.9;
const CONTENT_HALF_HEIGHT = 7.3;
const COMBO_NAMES = ['', '', 'Double!', 'Triple!', 'Quad!', 'Penta!'];
/** The zoom punch for beating the high score: how far in, how far the view glides towards the board, how long. */
const ZOOM_AMOUNT = 0.5;
const ZOOM_PAN = 1.0;
const ZOOM_DURATION = 1.1;
const WHITE = new THREE.Color('#ffffff');
const rand = (a, b) => a + Math.random() * (b - a);


/**
 * Wires the game state, the three.js scene and the DOM overlay together.
 * States: menu → seeding → playing → ending → over.
 */
class App {
  constructor() {
    this.paintBackground();
    this.setupThree();
    this.game = new GameState();
    this.animator = new Animator();
    this.audio = createAudio();
    this.boardView = new BoardView(this.scene);
    /** board index → placed block mesh */
    this.cellMeshes = new Map();
    this.glowing = new Set();
    this.trayViews = [null, null, null];
    this.state = 'menu';
    this.generation = 0;
    this.shake = 0;
    this.time = 0;
    this.zoomPan = 0;
    this.bestScore = 0;
    this.beatBest = false;

    this.hud = new Hud({
      onStart: () => this.startGame(),
      onRestart: () => this.startGame(),
      onToggleSound: () => this.hud.setSound(this.audio.toggle()),
      onSaveScore: (name) => this.saveHighScore(name),
    });
    this.drag = new DragController({
      camera: this.camera,
      dom: this.renderer.domElement,
      game: this.game,
      hooks: {
        onPickup: (view) => this.onPickup(view),
        onDrop: (view, index, target, overBoard) => this.onDrop(view, index, target, overBoard),
        setPreview: (info) => this.setPreview(info),
      },
    });
    this.hud.setSound(this.audio.muted);
    this.showMenu();

    this.timer = new THREE.Timer();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /* ---------- three.js setup ---------- */

  /** Puts a freshly generated Mondrian painting behind the game. */
  paintBackground() {
    document.body.style.backgroundImage = `url("${mondrianDataUrl()}")`;
  }

  setupThree() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.domElement.id = 'scene';
    document.getElementById('app').appendChild(this.renderer.domElement);

    // A flat 2D view: an orthographic camera looking straight down. Everything is drawn
    // with unlit materials, so there are no lights, shadows or perspective at all.
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
    this.camera.up.set(0, 0, -1); // screen-up points away from the player, so row 0 is at the top
    this.baseCameraPosition = new THREE.Vector3();

    window.addEventListener('resize', () => this.fitCamera());
    this.fitCamera();
  }

  /** Frames the board and tray: the orthographic frustum is grown until both fit the viewport. */
  fitCamera() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height);

    const aspect = width / height;
    let halfHeight = CONTENT_HALF_HEIGHT;
    let halfWidth = halfHeight * aspect;
    if (halfWidth < CONTENT_HALF_WIDTH) {
      halfWidth = CONTENT_HALF_WIDTH;
      halfHeight = halfWidth / aspect;
    }
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.zoom = 1;
    this.camera.position.copy(CAM_CENTER);
    this.camera.lookAt(CAM_CENTER.x, 0, CAM_CENTER.z);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    this.baseCameraPosition.copy(this.camera.position);
  }

  frame() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.time += dt;
    this.animator.update(dt);

    // Lines that would clear pulse towards white while a shape hovers over them.
    if (this.glowing.size) {
      const pulse = 0.5 + 0.35 * Math.sin(this.time * 10);
      for (const mesh of this.glowing) {
        mesh.material.color.copy(mesh.userData.baseColor).lerp(WHITE, pulse);
      }
    }

    const base = this.baseCameraPosition;
    let shakeX = 0;
    let shakeZ = 0;
    if (this.shake > 0.002) {
      shakeX = rand(-1, 1) * this.shake;
      shakeZ = rand(-1, 1) * this.shake;
      this.shake *= Math.exp(-9 * dt);
    } else {
      this.shake = 0;
    }
    this.camera.position.set(base.x + shakeX, base.y, base.z + this.zoomPan + shakeZ);

    this.renderer.render(this.scene, this.camera);
  }

  /* ---------- game flow ---------- */

  showMenu() {
    this.state = 'menu';
    this.drag.setEnabled(false);
    this.bestScore = loadScores()[0]?.score ?? 0;
    this.hud.showMenu(loadScores());
  }

  async startGame() {
    this.audio.unlock();
    const generation = ++this.generation;
    this.state = 'seeding';
    this.drag.setEnabled(false);
    this.resetVisuals();
    this.bestScore = loadScores()[0]?.score ?? 0;
    this.beatBest = false;
    this.hud.startRun(this.bestScore);

    // Pre-seed the board, then make sure the freshly dealt tray can actually be played.
    let seeds;
    let tries = 0;
    do {
      seeds = this.game.seed();
      this.game.refillTray();
    } while (!this.game.anyTrayShapePlaceable() && ++tries < 100);

    await this.animateSeeds(seeds);
    if (generation !== this.generation) return;

    this.state = 'playing';
    this.drag.setEnabled(true);
    this.spawnTrayViews();
    this.audio.refill();
  }

  resetVisuals() {
    this.drag.cancel();
    this.animator.clear();
    for (const mesh of this.cellMeshes.values()) disposeBlock(mesh);
    this.cellMeshes.clear();
    this.glowing.clear();
    for (const view of this.trayViews) view?.dispose();
    this.trayViews = [null, null, null];
    this.drag.setTrayViews(this.trayViews);
    this.shake = 0;
    this.applyZoom(0);
    this.camera.position.copy(this.baseCameraPosition);
  }

  /** Pops the seeded shapes onto the board one after another. */
  animateSeeds(seeds) {
    return new Promise((resolve) => {
      let remaining = seeds.length;
      if (!remaining) resolve();
      seeds.forEach(({ shape, col, row }, i) => {
        const view = new ShapeView(shape);
        const origin = shapeOrigin(shape, col, row, BOARD_SIZE);
        view.group.position.set(origin.x, 0, origin.z);
        view.group.scale.setScalar(0.001);
        this.scene.add(view.group);
        shape.cells.forEach(([dx, dz], j) => {
          const cell = { col: col + dx, row: row + dz };
          view.blocks[j].userData.cell = cell;
          this.cellMeshes.set(this.game.idx(cell.col, cell.row), view.blocks[j]);
        });
        this.animator.tween({
          owner: view,
          delay: 0.08 + i * 0.14,
          duration: 0.32,
          ease: easeOutBack,
          onUpdate: (t) => view.group.scale.setScalar(Math.max(0.001, t)),
          onComplete: () => {
            view.group.scale.setScalar(1);
            this.audio.place();
            if (--remaining === 0) resolve();
          },
        });
      });
    });
  }

  /** A little pop on landing, then hands the blocks over to the board. */
  landShape(view) {
    this.animator.tween({
      owner: view,
      duration: 0.2,
      ease: easeOutQuad,
      onUpdate: (t) => {
        const s = 1 + 0.12 * Math.sin(t * Math.PI);
        view.group.scale.set(s, 1, s);
      },
      onComplete: () => {
        view.group.scale.set(1, 1, 1);
        view.releaseBlocks(this.scene);
      },
    });
  }

  trayScale(shape) {
    return Math.min(0.55, 2.6 / Math.max(shape.width, shape.depth));
  }

  spawnTrayViews() {
    this.trayViews = this.game.tray.map((shape, i) => {
      const view = new ShapeView(shape);
      const target = this.trayScale(shape);
      view.trayScale = target;
      view.group.position.copy(this.boardView.slotPosition(i));
      view.group.scale.setScalar(0.001);
      this.scene.add(view.group);
      this.animator.tween({
        owner: view,
        delay: 0.04 * i,
        duration: 0.35,
        ease: easeOutBack,
        onUpdate: (t) => view.group.scale.setScalar(Math.max(0.001, target * t)),
        onComplete: () => view.group.scale.setScalar(target),
      });
      return view;
    });
    this.drag.setTrayViews(this.trayViews);
  }

  scheduleGameOver(delay) {
    this.state = 'ending';
    this.drag.setEnabled(false);
    this.animator.later(delay, () => this.gameOver());
  }

  gameOver() {
    this.state = 'over';
    this.audio.gameOver();
    const score = this.game.score;
    const scores = loadScores();
    if (score > 0 && score > (scores[0]?.score ?? 0)) this.audio.highScore();
    this.hud.showGameOver({
      score,
      defaultName: getLastName() || 'George',
      scores,
      canSave: qualifies(score),
    });
  }

  saveHighScore(name) {
    setLastName(name);
    const { scores, index } = saveScore({ name, score: this.game.score });
    this.bestScore = scores[0]?.score ?? 0;
    this.hud.setBest(this.bestScore);
    this.hud.showSavedScores(scores, index);
  }

  /* ---------- dragging ---------- */

  onPickup(view) {
    this.animator.cancel(view);
    const startScale = view.group.scale.x;
    const startY = view.group.position.y;
    const snapLifted = () => {
      view.group.scale.setScalar(1);
      view.group.position.y = LIFT_Y;
    };
    this.animator.tween({
      owner: view,
      duration: 0.12,
      ease: easeOutQuad,
      onUpdate: (t) => {
        view.group.scale.setScalar(startScale + (1 - startScale) * t);
        view.group.position.y = startY + (LIFT_Y - startY) * t;
      },
      onComplete: snapLifted,
      onCancel: snapLifted,
    });
    this.audio.pickup();
  }

  onDrop(view, index, target, overBoard) {
    this.setPreview(null);
    if (!target) {
      if (overBoard) this.audio.invalid();
      this.returnToTray(view, index);
      return;
    }

    // 1. Update the rules: place the shape, then clear any completed lines.
    const { col, row } = target;
    const shape = view.shape;
    const blockPoints = POINTS_PER_BLOCK * shape.cells.length;
    const placed = this.game.place(shape, col, row);
    const lines = this.game.fullLines();
    const cleared = lines.rows.length || lines.cols.length ? this.game.clearLines(lines) : [];
    this.trayViews[index] = null;
    this.game.tray[index] = null;
    // Beating the stored high score is celebrated once per game (there has to be a record to beat).
    const beatsBest = !this.beatBest && this.bestScore > 0 && this.game.score > this.bestScore;
    if (beatsBest) this.beatBest = true;

    // 2. Register the new blocks and figure out which meshes are about to explode.
    placed.forEach((cell, i) => {
      const mesh = view.blocks[i];
      mesh.userData.cell = cell;
      this.cellMeshes.set(this.game.idx(cell.col, cell.row), mesh);
    });
    this.clearGlow();
    const clearedMeshes = cleared
      .map((cell) => this.cellMeshes.get(this.game.idx(cell.col, cell.row)))
      .filter(Boolean);
    for (const mesh of clearedMeshes) {
      this.cellMeshes.delete(this.game.idx(mesh.userData.cell.col, mesh.userData.cell.row));
    }

    // 3. Animate: glide onto the exact cells, land, then blow up the completed lines.
    const origin = shapeOrigin(shape, col, row, BOARD_SIZE);
    const from = view.group.position.clone();
    const to = new THREE.Vector3(origin.x, 0, origin.z);
    this.animator.cancel(view);
    view.setTint('none');
    this.animator.tween({
      owner: view,
      duration: 0.12,
      ease: easeOutQuad,
      onUpdate: (t) => view.group.position.lerpVectors(from, to, t),
      onComplete: () => {
        view.group.position.copy(to);
        this.landShape(view);
        if (clearedMeshes.length) this.explode(lines, clearedMeshes);
        if (beatsBest) this.zoomPunch();
      },
    });
    this.audio.place();
    this.popupAt(view.group.position.clone().setY(0.8), `+${blockPoints}`, 'block');
    this.hud.setScore(this.game.score, this.bestScore);

    // 4. Refill the tray once all three shapes have been used.
    if (this.game.tray.every((s) => s === null)) {
      this.game.refillTray();
      const generation = this.generation;
      const delay = clearedMeshes.length ? 0.3 : 0.1;
      this.animator.later(delay, () => {
        if (generation !== this.generation) return;
        this.spawnTrayViews();
        this.audio.refill();
      });
    }

    // 5. Game over when none of the remaining shapes fits anywhere.
    if (!this.game.anyTrayShapePlaceable()) {
      this.scheduleGameOver(clearedMeshes.length ? 1.2 : 0.7);
    }
  }

  returnToTray(view, index) {
    this.animator.cancel(view);
    view.setTint('none');
    const from = view.group.position.clone();
    const fromScale = view.group.scale.x;
    const to = this.boardView.slotPosition(index);
    const targetScale = view.trayScale ?? this.trayScale(view.shape);
    this.animator.tween({
      owner: view,
      duration: 0.25,
      ease: easeOutCubic,
      onUpdate: (t) => {
        view.group.position.lerpVectors(from, to, t);
        view.group.scale.setScalar(fromScale + (targetScale - fromScale) * t);
      },
      onComplete: () => {
        view.group.position.copy(to);
        view.group.scale.setScalar(targetScale);
      },
    });
  }

  /** Called while dragging: makes the lines the piece would complete pulse. */
  setPreview(info) {
    this.clearGlow();
    if (info?.lines) {
      for (const row of info.lines.rows) {
        for (let col = 0; col < BOARD_SIZE; col++) this.glowCell(col, row);
      }
      for (const col of info.lines.cols) {
        for (let row = 0; row < BOARD_SIZE; row++) this.glowCell(col, row);
      }
    }
  }

  glowCell(col, row) {
    const mesh = this.cellMeshes.get(this.game.idx(col, row));
    if (!mesh) return;
    setBlockGlow(mesh, true);
    this.glowing.add(mesh);
  }

  clearGlow() {
    for (const mesh of this.glowing) setBlockGlow(mesh, false);
    this.glowing.clear();
  }

  /* ---------- effects ---------- */

  /** The camera zooms into the board and back out – the celebration for beating the high score. */
  zoomPunch() {
    this.audio.highScore();
    this.popupAt(new THREE.Vector3(0, 0.6, 0), '🏆 New best!', 'combo');
    this.animator.tween({
      owner: this,
      duration: ZOOM_DURATION,
      ease: linear,
      onUpdate: (t) => this.applyZoom(t),
      onComplete: () => this.applyZoom(0),
    });
  }

  /** `t` = 0…1 through the punch: zoom in quickly, hold for a beat, then ease back out. */
  applyZoom(t) {
    const k = t <= 0.4 ? easeOutCubic(t / 0.4) : t <= 0.5 ? 1 : 1 - easeInOutCubic((t - 0.5) / 0.5);
    this.zoomPan = ZOOM_PAN * k;
    this.camera.zoom = 1 + ZOOM_AMOUNT * k;
    this.camera.updateProjectionMatrix();
  }

  explode(lines, meshes) {
    const count = lines.rows.length + lines.cols.length;
    this.audio.splash(count);
    this.shake = Math.min(0.25, 0.06 + 0.04 * count);
    const half = BOARD_SIZE / 2;

    // The cleared blocks quickly dissolve…
    for (const mesh of meshes) {
      // Detach it from whatever group (dragged shape, landing shape) it still belongs to.
      const view = mesh.userData.view;
      if (view) {
        const k = view.blocks.indexOf(mesh);
        if (k >= 0) view.blocks.splice(k, 1);
        mesh.userData.view = null;
      }
      this.scene.attach(mesh);
      this.animator.addEffect(new Vanish(this.scene, mesh));
    }

    // …and each cleared line bursts into a spray of water droplets that spills off the board.
    for (const row of lines.rows) {
      const z = row - half + 0.5;
      this.animator.addEffect(new Droplets(this.scene, { axis: 'x', at: z }));
      this.animator.addEffect(new Flash(this.scene, { axis: 'x', at: z }));
      this.popupAt(new THREE.Vector3(0, 0.6, z), `+${POINTS_PER_LINE}`, 'line');
    }
    for (const col of lines.cols) {
      const x = col - half + 0.5;
      this.animator.addEffect(new Droplets(this.scene, { axis: 'z', at: x }));
      this.animator.addEffect(new Flash(this.scene, { axis: 'z', at: x }));
      this.popupAt(new THREE.Vector3(x, 0.6, 0), `+${POINTS_PER_LINE}`, 'line');
    }
    if (count >= 2) {
      this.popupAt(new THREE.Vector3(0, 1.4, 0), COMBO_NAMES[count] ?? `${count}x combo!`, 'combo');
    }
    this.hud.cheer();
  }

  popupAt(worldPosition, text, kind) {
    const v = worldPosition.clone().project(this.camera);
    if (v.z > 1) return;
    this.hud.popup(text, ((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight, kind);
  }
}

function bootApp() {
  try {
    return new App();
  } catch (error) {
    console.error(error);
    const panel = document.querySelector('#overlay-start .panel');
    if (panel) {
      panel.innerHTML =
        '<h1 class="title">Block Game</h1><p class="subtitle">This game needs WebGL, which your browser could not start. Try a different browser or enable hardware acceleration.</p>';
    }
    return null;
  }
}

const app = bootApp();

// Dev-only inspection/staging helpers (window.__blockGame), stripped from production builds.
if (import.meta.env.DEV && app) import('./debug.js').then((m) => m.installDebugHelpers(app));
