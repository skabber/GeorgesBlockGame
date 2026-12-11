import * as THREE from 'three';
import { BOARD_SIZE } from './board.js';

const rand = (a, b) => a + Math.random() * (b - a);

/** A block flying off the board: gravity, spin, then shrink and fade. */
export class Debris {
  constructor(scene, mesh, velocity, angularVelocity, life = 0.9) {
    this.scene = scene;
    this.mesh = mesh;
    this.velocity = velocity;
    this.angular = angularVelocity;
    this.life = life;
    this.maxLife = life;
    this.done = false;
    mesh.traverse((o) => {
      if (o.material) o.material.transparent = true;
    });
  }

  update(dt) {
    this.velocity.y -= 26 * dt;
    this.mesh.position.addScaledVector(this.velocity, dt);
    this.mesh.rotation.x += this.angular.x * dt;
    this.mesh.rotation.y += this.angular.y * dt;
    this.mesh.rotation.z += this.angular.z * dt;
    this.life -= dt;

    const k = Math.max(0, this.life / this.maxLife);
    const scale = k < 0.45 ? k / 0.45 : 1;
    this.mesh.scale.setScalar(scale);
    this.mesh.traverse((o) => {
      if (o.material) o.material.opacity = scale;
    });

    if (this.life <= 0 || this.mesh.position.y < -4) this.dispose();
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.mesh.removeFromParent();
    this.mesh.traverse((o) => o.material?.dispose());
  }
}

/** Additive sparks sprayed along a cleared row or column. */
export class Sparks {
  constructor(scene, { axis, at, color = 0xffe08a, count = 90 }) {
    this.scene = scene;
    this.life = 0.75;
    this.maxLife = 0.75;
    this.done = false;

    const positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const along = rand(-0.5, 0.5) * BOARD_SIZE;
      const [x, z] = axis === 'x' ? [along, at] : [at, along];
      positions.set([x, 0.3, z], i * 3);
      const v = axis === 'x' ? [rand(-2, 2), rand(2, 8), rand(-6, 6)] : [rand(-6, 6), rand(2, 8), rand(-2, 2)];
      this.velocities.set(v, i * 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.material = new THREE.PointsMaterial({
      color,
      size: 0.22,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt) {
    this.life -= dt;
    const position = this.points.geometry.attributes.position;
    const arr = position.array;
    for (let i = 0; i < position.count; i++) {
      const v = i * 3;
      this.velocities[v + 1] -= 18 * dt;
      arr[v] += this.velocities[v] * dt;
      arr[v + 1] += this.velocities[v + 1] * dt;
      arr[v + 2] += this.velocities[v + 2] * dt;
    }
    position.needsUpdate = true;
    this.material.opacity = Math.max(0, this.life / this.maxLife);
    if (this.life <= 0) this.dispose();
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

/** A bright slab that flashes over a cleared line. */
export class Flash {
  constructor(scene, { axis, at, length = BOARD_SIZE }) {
    this.scene = scene;
    this.axis = axis;
    this.life = 0.28;
    this.maxLife = 0.28;
    this.done = false;

    const geometry = axis === 'x' ? new THREE.BoxGeometry(length, 0.75, 1) : new THREE.BoxGeometry(1, 0.75, length);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xfff1b8,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.set(axis === 'x' ? 0 : at, 0.3, axis === 'x' ? at : 0);
    scene.add(this.mesh);
  }

  update(dt) {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    this.material.opacity = 0.95 * t;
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
