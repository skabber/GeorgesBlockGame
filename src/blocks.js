import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BLOCK_HEIGHT } from './board.js';

const BLOCK_SIZE = 0.92;
const blockGeometry = new RoundedBoxGeometry(BLOCK_SIZE, BLOCK_HEIGHT, BLOCK_SIZE, 4, 0.1);
const capGeometry = new RoundedBoxGeometry(BLOCK_SIZE * 0.7, 0.06, BLOCK_SIZE * 0.7, 2, 0.025);
const WHITE = new THREE.Color('#ffffff');
const capColor = new THREE.Color();

/** A single glossy block: rounded body plus a lighter cap on top. */
export function createBlockMesh(color) {
  const base = new THREE.Color(color);
  const mesh = new THREE.Mesh(
    blockGeometry,
    new THREE.MeshStandardMaterial({ color: base, roughness: 0.38, metalness: 0.05 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.baseColor = base.clone();

  const cap = new THREE.Mesh(
    capGeometry,
    new THREE.MeshStandardMaterial({ color: capColor.copy(base).lerp(WHITE, 0.32), roughness: 0.2, metalness: 0.05 }),
  );
  cap.position.y = BLOCK_HEIGHT / 2;
  mesh.add(cap);
  return mesh;
}

export function disposeBlock(mesh) {
  mesh.removeFromParent();
  mesh.traverse((o) => o.material?.dispose());
}

export function setBlockGlow(mesh, on, color = 0xffffff, strength = 0.55) {
  if (on) mesh.material.emissive.set(color).multiplyScalar(strength);
  else mesh.material.emissive.setScalar(0);
}

/** The three.js representation of a shape: a group of blocks arranged from the shape's offsets. */
export class ShapeView {
  constructor(shape) {
    this.shape = shape;
    this.group = new THREE.Group();
    this.baseColor = new THREE.Color(shape.color);
    this.blocks = shape.offsets.map(([ox, oz]) => {
      const mesh = createBlockMesh(shape.color);
      mesh.position.set(ox, BLOCK_HEIGHT / 2, oz);
      mesh.userData.view = this;
      this.group.add(mesh);
      return mesh;
    });
  }

  /**
   * 'valid' | 'invalid' while dragging (also slightly translucent so the
   * highlighted cells underneath stay visible), or 'none' to restore the look.
   */
  setTint(mode) {
    const lifted = mode !== 'none';
    for (const mesh of this.blocks) {
      const m = mesh.material;
      m.transparent = lifted;
      m.opacity = lifted ? 0.8 : 1;
      if (mode === 'valid') {
        m.color.copy(this.baseColor);
        m.emissive.copy(this.baseColor).multiplyScalar(0.45);
      } else if (mode === 'invalid') {
        m.color.copy(this.baseColor).multiplyScalar(0.45);
        m.emissive.setRGB(0.75, 0.04, 0.04);
      } else {
        m.color.copy(this.baseColor);
        m.emissive.setScalar(0);
      }
    }
  }

  /** Detaches blocks into the scene so they can be handled individually. */
  releaseBlocks(scene) {
    for (const mesh of this.blocks) scene.attach(mesh);
    this.blocks = [];
    this.group.removeFromParent();
  }

  dispose() {
    for (const mesh of this.blocks) disposeBlock(mesh);
    this.blocks = [];
    this.group.removeFromParent();
  }
}
