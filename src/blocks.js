import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BLOCK_HEIGHT } from './board.js';

const BLOCK_SIZE = 0.92;
const blockGeometry = new RoundedBoxGeometry(BLOCK_SIZE, BLOCK_HEIGHT, BLOCK_SIZE, 4, 0.1);
const capGeometry = new RoundedBoxGeometry(BLOCK_SIZE * 0.7, 0.06, BLOCK_SIZE * 0.7, 2, 0.025);
const shadowGeometry = new THREE.PlaneGeometry(BLOCK_SIZE, BLOCK_SIZE).rotateX(-Math.PI / 2);
/** Above placed blocks (0.5 tall), below a dragged piece (LIFT_Y). */
const SHADOW_Y = 0.55;
const WHITE = new THREE.Color('#ffffff');
const capColor = new THREE.Color();

/** A single glossy block: rounded body plus a lighter cap on top. */
export function createBlockMesh(color) {
  const base = new THREE.Color(color);
  const mesh = new THREE.Mesh(
    blockGeometry,
    new THREE.MeshStandardMaterial({ color: base, roughness: 0.38, metalness: 0.05 }),
  );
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

  /**
   * Shows the piece's landing spot while it is dragged. `origin` is where the
   * piece's origin would sit after snapping to the grid (null hides it).
   */
  setShadow(origin, valid = true) {
    if (!this.shadow) {
      const material = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
      const group = new THREE.Group();
      for (const [ox, oz] of this.shape.offsets) {
        const mesh = new THREE.Mesh(shadowGeometry, material);
        mesh.position.set(ox, 0, oz);
        group.add(mesh);
      }
      group.visible = false;
      this.group.parent?.add(group);
      this.shadow = { group, material };
    }
    const { group, material } = this.shadow;
    group.visible = !!origin;
    if (!origin) return;
    group.position.set(origin.x, SHADOW_Y, origin.z);
    material.color.set(valid ? 0x000000 : 0xd81e1e);
    material.opacity = valid ? 0.42 : 0.5;
  }

  disposeShadow() {
    this.shadow?.group.removeFromParent();
    this.shadow?.material.dispose();
    this.shadow = null;
  }

  /** Detaches blocks into the scene so they can be handled individually. */
  releaseBlocks(scene) {
    for (const mesh of this.blocks) scene.attach(mesh);
    this.blocks = [];
    this.group.removeFromParent();
    this.disposeShadow();
  }

  dispose() {
    for (const mesh of this.blocks) disposeBlock(mesh);
    this.blocks = [];
    this.group.removeFromParent();
    this.disposeShadow();
  }
}
