import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOCK_Y } from './board.js';

const WHITE = new THREE.Color('#ffffff');

/** A centred rounded square, drawn in the XY plane. */
function roundedSquare(size, radius) {
  const h = size / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-h + radius, -h);
  shape.lineTo(h - radius, -h);
  shape.quadraticCurveTo(h, -h, h, -h + radius);
  shape.lineTo(h, h - radius);
  shape.quadraticCurveTo(h, h, h - radius, h);
  shape.lineTo(-h + radius, h);
  shape.quadraticCurveTo(-h, h, -h, h - radius);
  shape.lineTo(-h, -h + radius);
  shape.quadraticCurveTo(-h, -h, -h + radius, -h);
  return shape;
}

/**
 * One flat layer of a tile, lying in the XZ plane at height `y`. Its vertex colour is a
 * uniform `shade`, which multiplies the material colour (0 = black, 1 = full colour).
 */
function tileLayer(size, radius, y, shade) {
  const geometry = new THREE.ShapeGeometry(roundedSquare(size, radius), 6).rotateX(-Math.PI / 2).translate(0, y, 0);
  const shades = new Float32Array(geometry.attributes.position.count * 3).fill(shade);
  geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  return geometry;
}

/**
 * A block is a single flat mesh in the style of a 2D game tile: a black outline, a
 * darker frame and a lighter centre. The material colour is the block's colour, so
 * tinting or glowing a block is just a matter of changing that colour.
 */
export const blockGeometry = mergeGeometries([
  tileLayer(0.94, 0.18, 0, 0), // outline (always black)
  tileLayer(0.84, 0.15, 0.004, 0.7), // frame
  tileLayer(0.5, 0.1, 0.008, 1), // centre
]);
const shadowGeometry = tileLayer(0.94, 0.18, 0, 1);
/** Above placed tiles, below a dragged piece (LIFT_Y). */
const SHADOW_Y = 0.1;

export function createBlockMesh(color) {
  const base = new THREE.Color(color);
  const mesh = new THREE.Mesh(blockGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: base }));
  mesh.position.y = BLOCK_Y;
  mesh.userData.baseColor = base.clone();
  return mesh;
}

export function disposeBlock(mesh) {
  mesh.removeFromParent();
  mesh.material.dispose();
}

/** Glows a placed block towards white (used on lines that are about to clear). */
export function setBlockGlow(mesh, on, strength = 0.55) {
  mesh.material.color.copy(mesh.userData.baseColor);
  if (on) mesh.material.color.lerp(WHITE, strength);
}

/** The three.js representation of a shape: a group of flat tiles laid out from the shape's offsets. */
export class ShapeView {
  constructor(shape) {
    this.shape = shape;
    this.group = new THREE.Group();
    this.baseColor = new THREE.Color(shape.color);
    this.shadow = null;
    this.blocks = shape.offsets.map(([ox, oz]) => {
      const mesh = createBlockMesh(shape.color);
      mesh.position.set(ox, BLOCK_Y, oz);
      mesh.userData.view = this;
      this.group.add(mesh);
      return mesh;
    });
  }

  /** 'valid' | 'invalid' while dragging, or 'none' to restore the normal look. */
  setTint(mode) {
    for (const mesh of this.blocks) {
      const color = mesh.material.color;
      if (mode === 'valid') color.copy(this.baseColor).lerp(WHITE, 0.3);
      else if (mode === 'invalid') color.setRGB(0.45, 0.02, 0.02); // dark red, distinct from a red piece
      else color.copy(this.baseColor);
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
