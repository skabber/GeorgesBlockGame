import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const BOARD_SIZE = 8;
/** Height of the flat block tiles above the board (the tiles beneath are 0.05 thick). */
export const BLOCK_Y = 0.06;
/** Height at which a dragged piece floats: above its shadow (0.1) so it draws on top of it. */
export const LIFT_Y = 0.2;
export const TRAY_Z = 6.6;
export const SLOT_SPACING = 3.0;

const COLORS = {
  base: '#121832',
  tileLight: '#2b3460',
  tileDark: '#202a52',
};

/**
 * Static scenery: the 8x8 board with its tiles. The tray below it is not drawn – the
 * three pieces simply rest on the page background – this class only knows where
 * the three tray slots are.
 */
export class BoardView {
  constructor(scene) {
    this.size = BOARD_SIZE;
    this.half = BOARD_SIZE / 2;
    this.root = new THREE.Group();
    scene.add(this.root);

    // Everything is unlit (MeshBasicMaterial) for a flat, 2D look under the top-down camera.
    const baseMaterial = new THREE.MeshBasicMaterial({ color: COLORS.base });
    const boardBase = new THREE.Mesh(new RoundedBoxGeometry(this.size + 1, 0.4, this.size + 1, 4, 0.15), baseMaterial);
    boardBase.position.y = -0.22;
    this.root.add(boardBase);

    const tileGeometry = new THREE.BoxGeometry(0.96, 0.1, 0.96);
    this.tiles = [];
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        const base = new THREE.Color((row + col) % 2 ? COLORS.tileDark : COLORS.tileLight);
        const tile = new THREE.Mesh(tileGeometry, new THREE.MeshBasicMaterial({ color: base.clone() }));
        tile.position.set(col - this.half + 0.5, 0, row - this.half + 0.5);
        this.root.add(tile);
        this.tiles.push(tile);
      }
    }

  }

  tile(col, row) {
    if (col < 0 || row < 0 || col >= this.size || row >= this.size) return null;
    return this.tiles[row * this.size + col];
  }

  /** Where the piece in tray slot `index` rests. */
  slotPosition(index) {
    return new THREE.Vector3((index - 1) * SLOT_SPACING, 0, TRAY_Z);
  }

  cellCenter(col, row) {
    return new THREE.Vector3(col - this.half + 0.5, 0, row - this.half + 0.5);
  }
}
