import * as THREE from 'three';

export const BOARD_SIZE = 8;
/** Height of the flat block tiles above the board (the tiles beneath are 0.05 thick). */
export const BLOCK_Y = 0.06;
/** Height at which a dragged piece floats: above its shadow (0.1) so it draws on top of it. */
export const LIFT_Y = 0.2;
export const TRAY_Z = 6.6;
export const SLOT_SPACING = 3.0;

const COLORS = {
  frame: '#141414', // the black of Mondrian's lines
  cell: '#ebe6da', // slightly darker than the painting's white, so the board reads as a panel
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
    // The board is a white field in a thick black frame; the gaps between cells let the
    // black show through as grid lines – the same vocabulary as the painting behind it.
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(this.size + 0.8, 0.2, this.size + 0.8),
      new THREE.MeshBasicMaterial({ color: COLORS.frame }),
    );
    frame.position.y = -0.1;
    this.root.add(frame);

    const tileGeometry = new THREE.BoxGeometry(0.94, 0.1, 0.94);
    const tileMaterial = new THREE.MeshBasicMaterial({ color: COLORS.cell });
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        const tile = new THREE.Mesh(tileGeometry, tileMaterial);
        tile.position.set(col - this.half + 0.5, 0, row - this.half + 0.5);
        this.root.add(tile);
      }
    }
  }

  /** Where the piece in tray slot `index` rests. */
  slotPosition(index) {
    return new THREE.Vector3((index - 1) * SLOT_SPACING, 0, TRAY_Z);
  }

  cellCenter(col, row) {
    return new THREE.Vector3(col - this.half + 0.5, 0, row - this.half + 0.5);
  }
}
