import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const BOARD_SIZE = 8;
export const BLOCK_HEIGHT = 0.5;
/** Height at which a dragged shape floats above the board. */
/** Height at which a dragged shape floats above the board (blocks are 0.5 tall). */
export const LIFT_Y = 0.62;
export const TRAY_Z = 6.6;
export const SLOT_SPACING = 3.0;

const COLORS = {
  base: '#121832',
  tileLight: '#2b3460',
  tileDark: '#202a52',
  slot: '#1a2145',
};
const INVALID_COLOR = new THREE.Color('#ff3b3b');

/**
 * Static scenery: the 8x8 board with its tiles, the three-slot tray below it,
 * and a shadow-catching floor. Also owns the tile highlighting used while dragging.
 */
export class BoardView {
  constructor(scene) {
    this.size = BOARD_SIZE;
    this.half = BOARD_SIZE / 2;
    this.root = new THREE.Group();
    scene.add(this.root);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShadowMaterial({ opacity: 0.32 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.42;
    floor.receiveShadow = true;
    this.root.add(floor);

    const baseMaterial = new THREE.MeshStandardMaterial({ color: COLORS.base, roughness: 0.85, metalness: 0.02 });
    const boardBase = new THREE.Mesh(new RoundedBoxGeometry(this.size + 1, 0.4, this.size + 1, 4, 0.15), baseMaterial);
    boardBase.position.y = -0.22;
    boardBase.castShadow = true;
    boardBase.receiveShadow = true;
    this.root.add(boardBase);

    const tileGeometry = new THREE.BoxGeometry(0.96, 0.1, 0.96);
    this.tiles = [];
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        const base = new THREE.Color((row + col) % 2 ? COLORS.tileDark : COLORS.tileLight);
        const tile = new THREE.Mesh(tileGeometry, new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.9 }));
        tile.position.set(col - this.half + 0.5, 0, row - this.half + 0.5);
        tile.receiveShadow = true;
        tile.userData.base = base;
        this.root.add(tile);
        this.tiles.push(tile);
      }
    }

    const tray = new THREE.Mesh(new RoundedBoxGeometry(this.size + 1, 0.35, 3.2, 4, 0.15), baseMaterial);
    tray.position.set(0, -0.2, TRAY_Z);
    tray.castShadow = true;
    tray.receiveShadow = true;
    this.root.add(tray);

    const slotGeometry = new RoundedBoxGeometry(2.8, 0.1, 2.4, 3, 0.1);
    const slotMaterial = new THREE.MeshStandardMaterial({ color: COLORS.slot, roughness: 0.9 });
    this.slots = [];
    for (let i = 0; i < 3; i++) {
      const slot = new THREE.Mesh(slotGeometry, slotMaterial);
      slot.position.set((i - 1) * SLOT_SPACING, 0, TRAY_Z);
      slot.receiveShadow = true;
      this.root.add(slot);
      this.slots.push(slot);
    }
  }

  tile(col, row) {
    if (col < 0 || row < 0 || col >= this.size || row >= this.size) return null;
    return this.tiles[row * this.size + col];
  }

  slotPosition(index) {
    return new THREE.Vector3((index - 1) * SLOT_SPACING, 0, TRAY_Z);
  }

  cellCenter(col, row) {
    return new THREE.Vector3(col - this.half + 0.5, 0, row - this.half + 0.5);
  }

  /** Highlights the cells a shape would occupy. */
  showPlacement({ shape, col, row, valid }) {
    this.clearPreview();
    const color = valid ? new THREE.Color(shape.color) : INVALID_COLOR;
    for (const [dx, dz] of shape.cells) {
      const tile = this.tile(col + dx, row + dz);
      if (!tile) continue;
      tile.material.color.copy(tile.userData.base).lerp(color, valid ? 0.6 : 0.5);
      tile.material.emissive.copy(color).multiplyScalar(valid ? 0.35 : 0.45);
    }
  }

  clearPreview() {
    for (const tile of this.tiles) {
      tile.material.color.copy(tile.userData.base);
      tile.material.emissive.setScalar(0);
    }
  }
}
