import * as THREE from 'three';
import { BoardView, BOARD_SIZE, LIFT_Y } from './board.js';
import { ShapeView, disposeBlock, setBlockGlow } from './blocks.js';
import { Animator, easeInQuad, easeOutCubic, easeOutBack, easeOutQuad } from './animator.js';
import { Debris, Sparks, Flash } from './effects.js';
import { GameState, POINTS_PER_BLOCK, POINTS_PER_LINE } from './game.js';
import { shapeOrigin } from './shapes.js';
import { DragController } from './drag.js';
import { Hud } from './hud.js';
import { createAudio } from './audio.js';
import { loadScores, saveScore, qualifies, getLastName, setLastName } from './storage.js';

const CAM_TARGET = new THREE.Vector3(0, 0, 1.8);
const CAM_DIR = new THREE.Vector3(0, 1.7, 1).normalize();
/** Points that must stay on screen: board corners (with headroom for lifted shapes) and the tray. */
const FIT_POINTS = [
  new THREE.Vector3(-4.7, 0, -4.7),
  new THREE.Vector3(4.7, 0, -4.7),
  new THREE.Vector3(-4.7, 1.2, -4.7),
  new THREE.Vector3(4.7, 1.2, -4.7),
  new THREE.Vector3(-4.7, 0, 8.4),
  new THREE.Vector3(4.7, 0, 8.4),
  new THREE.Vector3(-4.7, 1.2, 4.7),
  new THREE.Vector3(4.7, 1.2, 4.7),
];
const NDC = { xMax: 0.94, yMax: 0.86, yMin: -0.95 };
const COMBO_NAMES = ['', '', 'Double!', 'Triple!', 'Quad!', 'Penta!'];

const rand = (a, b) => a + Math.random() * (b - a);
const shakeOffset = new THREE.Vector3();

/**
 * Wires the game state, the three.js scene and the DOM overlay together.
 * States: menu → seeding → playing → ending → over.
 */
class App {
  constructor() {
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
    this.bestScore = 0;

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

  setupThree() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.id = 'scene';
    document.getElementById('app').appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
    this.baseCameraPosition = new THREE.Vector3();

    this.scene.add(new THREE.HemisphereLight(0xe8efff, 0x1c2544, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 2.3);
    sun.position.set(5, 16, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    sun.shadow.camera.left = sun.shadow.camera.bottom = -11;
    sun.shadow.camera.right = sun.shadow.camera.top = 11;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.target.position.set(0, 0, 1.5);
    this.scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0x8fb0ff, 0.5);
    fill.position.set(-8, 6, -6);
    this.scene.add(fill);

    window.addEventListener('resize', () => this.fitCamera());
    this.fitCamera();
  }

  /** Finds the closest camera distance along CAM_DIR that keeps all FIT_POINTS on screen. */
  fitCamera() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;

    const v = new THREE.Vector3();
    const place = (distance) => {
      this.camera.position.copy(CAM_TARGET).addScaledVector(CAM_DIR, distance);
      this.camera.lookAt(CAM_TARGET);
      this.camera.updateMatrixWorld(true);
      this.camera.updateProjectionMatrix();
    };
    const fits = () =>
      FIT_POINTS.every((p) => {
        v.copy(p).project(this.camera);
        return Math.abs(v.x) <= NDC.xMax && v.y <= NDC.yMax && v.y >= NDC.yMin;
      });

    let lo = 2;
    let hi = 100;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      place(mid);
      if (fits()) hi = mid;
      else lo = mid;
    }
    place(hi);
    this.baseCameraPosition.copy(this.camera.position);
  }

  frame() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.time += dt;
    this.animator.update(dt);

    // Lines that would clear pulse while a shape hovers over them.
    if (this.glowing.size) {
      const pulse = 0.5 + 0.3 * Math.sin(this.time * 10);
      for (const mesh of this.glowing) mesh.material.emissive.setScalar(pulse);
    }

    if (this.shake > 0.002) {
      shakeOffset.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(this.shake);
      this.camera.position.copy(this.baseCameraPosition).add(shakeOffset);
      this.camera.lookAt(CAM_TARGET);
      this.shake *= Math.exp(-9 * dt);
    } else if (this.shake !== 0) {
      this.shake = 0;
      this.camera.position.copy(this.baseCameraPosition);
      this.camera.lookAt(CAM_TARGET);
    }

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
    this.boardView.clearPreview();
    this.shake = 0;
  }

  /** Drops the seeded shapes onto the board one after another. */
  animateSeeds(seeds) {
    return new Promise((resolve) => {
      let remaining = seeds.length;
      if (!remaining) resolve();
      seeds.forEach(({ shape, col, row }, i) => {
        const view = new ShapeView(shape);
        const origin = shapeOrigin(shape, col, row, BOARD_SIZE);
        view.group.position.set(origin.x, 7, origin.z);
        this.scene.add(view.group);
        shape.cells.forEach(([dx, dz], j) => {
          const cell = { col: col + dx, row: row + dz };
          view.blocks[j].userData.cell = cell;
          this.cellMeshes.set(this.game.idx(cell.col, cell.row), view.blocks[j]);
        });
        this.animator.tween({
          owner: view,
          delay: 0.1 + i * 0.16,
          duration: 0.45,
          ease: easeInQuad,
          onUpdate: (t) => {
            view.group.position.y = 7 * (1 - t);
          },
          onComplete: () => {
            view.group.position.y = 0;
            this.audio.place();
            this.landShape(view);
            if (--remaining === 0) resolve();
          },
        });
      });
    });
  }

  /** Squash-and-stretch on landing, then hands the blocks over to the board. */
  landShape(view) {
    this.animator.tween({
      owner: view,
      duration: 0.22,
      ease: easeOutQuad,
      onUpdate: (t) => {
        const s = Math.sin(t * Math.PI);
        view.group.scale.set(1 + 0.1 * s, 1 - 0.25 * s, 1 + 0.1 * s);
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

    // 3. Animate: drop, land, then blow up the completed lines.
    this.animator.cancel(view);
    view.setTint('none');
    this.animator.tween({
      owner: view,
      duration: 0.14,
      ease: easeInQuad,
      onUpdate: (t) => {
        view.group.position.y = LIFT_Y * (1 - t);
      },
      onComplete: () => {
        view.group.position.y = 0;
        this.landShape(view);
        if (clearedMeshes.length) this.explode(lines, clearedMeshes);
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

  setPreview(info) {
    this.clearGlow();
    if (!info) {
      this.boardView.clearPreview();
      return;
    }
    this.boardView.showPlacement(info);
    if (info.lines) {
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

  explode(lines, meshes) {
    const count = lines.rows.length + lines.cols.length;
    this.audio.clear(count);
    this.shake = Math.min(0.35, 0.12 + 0.08 * count);
    const half = BOARD_SIZE / 2;

    for (const mesh of meshes) {
      const { col, row } = mesh.userData.cell;
      const inRow = lines.rows.includes(row);
      const inCol = lines.cols.includes(col);
      const dir = new THREE.Vector3();
      if (inRow) {
        dir.z += Math.random() < 0.5 ? -1 : 1;
        dir.x += (col - half + 0.5) * 0.5;
      }
      if (inCol) {
        dir.x += Math.random() < 0.5 ? -1 : 1;
        dir.z += (row - half + 0.5) * 0.5;
      }
      dir.normalize().multiplyScalar(rand(3, 7));
      dir.y = rand(4, 8.5);

      // Detach it from whatever group (dragged shape, landing shape) it still belongs to.
      const view = mesh.userData.view;
      if (view) {
        const k = view.blocks.indexOf(mesh);
        if (k >= 0) view.blocks.splice(k, 1);
        mesh.userData.view = null;
      }
      this.scene.attach(mesh);
      this.animator.addEffect(
        new Debris(this.scene, mesh, dir, new THREE.Vector3(rand(-7, 7), rand(-7, 7), rand(-7, 7)), rand(0.8, 1.1)),
      );
    }

    for (const row of lines.rows) {
      const z = row - half + 0.5;
      this.animator.addEffect(new Sparks(this.scene, { axis: 'x', at: z }));
      this.animator.addEffect(new Flash(this.scene, { axis: 'x', at: z }));
      this.popupAt(new THREE.Vector3(0, 0.6, z), `+${POINTS_PER_LINE}`, 'line');
    }
    for (const col of lines.cols) {
      const x = col - half + 0.5;
      this.animator.addEffect(new Sparks(this.scene, { axis: 'z', at: x }));
      this.animator.addEffect(new Flash(this.scene, { axis: 'z', at: x }));
      this.popupAt(new THREE.Vector3(x, 0.6, 0), `+${POINTS_PER_LINE}`, 'line');
    }
    if (count >= 2) {
      this.popupAt(new THREE.Vector3(0, 1.4, 0), COMBO_NAMES[count] ?? `${count}x combo!`, 'combo');
    }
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
