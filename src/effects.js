import * as THREE from 'three';
import { BOARD_SIZE } from './board.js';

/**
 * Effects for the top-down 2D view: motion happens in the screen plane
 * (world x = right, world z = down) and "gravity" pulls things toward the
 * bottom of the screen.
 */

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** A cleared block shrinking away as it turns into water. */
export class Vanish {
  constructor(scene, mesh, life = 0.14) {
    this.scene = scene;
    this.mesh = mesh;
    this.life = life;
    this.maxLife = life;
    this.done = false;
  }

  update(dt) {
    this.life -= dt;
    const scale = Math.max(0, this.life / this.maxLife);
    this.mesh.scale.setScalar(scale);
    if (this.life <= 0) this.dispose();
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

let dropletTexture = null;

/** A cartoon water droplet – soft blue bead with a white highlight – drawn once on a canvas. */
function getDropletTexture() {
  if (dropletTexture) return dropletTexture;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size * 0.42, size * 0.4, size * 0.04, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.25, '#d2f0ff');
  gradient.addColorStop(0.8, '#7cc5f8');
  gradient.addColorStop(1, 'rgba(70, 150, 235, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(size * 0.38, size * 0.36, size * 0.1, size * 0.07, -0.6, 0, Math.PI * 2);
  ctx.fill();
  dropletTexture = new THREE.CanvasTexture(canvas);
  dropletTexture.colorSpace = THREE.SRGBColorSpace;
  return dropletTexture;
}

const DROPLET_TINTS = ['#ffffff', '#e4f5ff', '#bfe3ff', '#a9d9ff', '#8fccff'];

/**
 * A burst of water droplets sprayed from a cleared row ('x') or column ('z').
 * They shoot out sideways from the line, then fall toward the bottom of the
 * screen and dribble off the edge of the board.
 */
export class Droplets {
  constructor(scene, { axis, at, count = 110 }) {
    this.scene = scene;
    this.count = count;
    this.done = false;
    this.dummy = new THREE.Object3D();

    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ map: getDropletTexture(), transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const tint = new THREE.Color();
    this.particles = [];
    for (let i = 0; i < count; i++) {
      const along = rand(-0.5, 0.5) * (BOARD_SIZE + 0.4);
      const speed = rand(2, 8.5);
      const side = Math.random() < 0.5 ? -1 : 1;
      const particle =
        axis === 'x'
          ? { x: along, z: at, vx: rand(-1.5, 1.5), vz: side * speed }
          : { x: at, z: along, vx: side * speed, vz: rand(-2.5, 1.5) };
      particle.size = rand(0.07, 0.2);
      particle.maxLife = particle.life = rand(0.6, 1.15);
      this.particles.push(particle);
      this.mesh.setColorAt(i, tint.set(pick(DROPLET_TINTS)));
    }
    this.mesh.instanceColor.needsUpdate = true;
    this.writeMatrices();
    scene.add(this.mesh);
  }

  update(dt) {
    let alive = 0;
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vz += 11 * dt; // gravity pulls droplets down the screen
      p.vx *= 1 - Math.min(1, 0.9 * dt); // …while air drag calms the sideways spray
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.life > 0) alive++;
    }
    this.writeMatrices();
    if (alive === 0) this.dispose();
  }

  writeMatrices() {
    for (let i = 0; i < this.count; i++) {
      const p = this.particles[i];
      // Droplets shrink away over the last 30% of their life.
      const k = Math.max(0, p.life / p.maxLife);
      const scale = p.life > 0 ? p.size * (k < 0.3 ? k / 0.3 : 1) : 0;
      this.dummy.position.set(p.x, 0.3, p.z);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** A bright slab that flashes over a cleared row ('x') or column ('z'). */
export class Flash {
  constructor(scene, { axis, at, length = BOARD_SIZE }) {
    this.scene = scene;
    this.axis = axis;
    this.life = 0.28;
    this.maxLife = 0.28;
    this.done = false;

    const geometry = new THREE.PlaneGeometry(length, 1).rotateX(-Math.PI / 2);
    if (axis === 'z') geometry.rotateY(Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xbfe6ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.set(axis === 'x' ? 0 : at, 0.4, axis === 'x' ? at : 0);
    scene.add(this.mesh);
  }

  update(dt) {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    this.material.opacity = 0.85 * t;
    const grow = 1 + (1 - t) * 0.5;
    if (this.axis === 'x') this.mesh.scale.set(1, 1, grow);
    else this.mesh.scale.set(grow, 1, 1);
    if (this.life <= 0) this.dispose();
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
