import { randomShape } from './shapes.js';

export const BOARD_SIZE = 8;
export const POINTS_PER_BLOCK = 3;
export const POINTS_PER_LINE = 20;
export const TRAY_SIZE = 3;

const randInt = (n) => Math.floor(Math.random() * n);

/**
 * Pure game state for an 8x8 block puzzle: board occupancy, the three-shape tray,
 * scoring, line clears and game-over detection. No rendering lives here.
 */
export class GameState {
  constructor(size = BOARD_SIZE) {
    this.size = size;
    this.reset();
  }

  reset() {
    this.board = new Array(this.size * this.size).fill(null);
    this.tray = new Array(TRAY_SIZE).fill(null);
    this.score = 0;
  }

  idx(col, row) {
    return row * this.size + col;
  }

  inBounds(col, row) {
    return col >= 0 && row >= 0 && col < this.size && row < this.size;
  }

  isFree(col, row) {
    return this.inBounds(col, row) && this.board[this.idx(col, row)] === null;
  }

  /** True when every block of the shape lands on a free, in-bounds cell. */
  fits(shape, col, row) {
    return shape.cells.every(([dx, dz]) => this.isFree(col + dx, row + dz));
  }

  canPlaceAnywhere(shape) {
    if (!shape) return false;
    for (let row = 0; row <= this.size - shape.depth; row++) {
      for (let col = 0; col <= this.size - shape.width; col++) {
        if (this.fits(shape, col, row)) return true;
      }
    }
    return false;
  }

  anyTrayShapePlaceable() {
    return this.tray.some((shape) => this.canPlaceAnywhere(shape));
  }

  /** Writes the shape into the board without touching the score. */
  writeShape(shape, col, row) {
    return shape.cells.map(([dx, dz]) => {
      const c = col + dx;
      const r = row + dz;
      this.board[this.idx(c, r)] = { color: shape.color, shapeId: shape.id };
      return { col: c, row: r };
    });
  }

  /** Places a shape and awards block points. Returns the occupied cells. */
  place(shape, col, row) {
    if (!this.fits(shape, col, row)) throw new Error(`Cannot place ${shape.id} at ${col},${row}`);
    const cells = this.writeShape(shape, col, row);
    this.score += POINTS_PER_BLOCK * cells.length;
    return cells;
  }

  rowFilled(row) {
    let n = 0;
    for (let col = 0; col < this.size; col++) if (this.board[this.idx(col, row)]) n++;
    return n;
  }

  colFilled(col) {
    let n = 0;
    for (let row = 0; row < this.size; row++) if (this.board[this.idx(col, row)]) n++;
    return n;
  }

  /** Rows and columns that are currently completely filled. */
  fullLines() {
    const rows = [];
    const cols = [];
    for (let i = 0; i < this.size; i++) {
      if (this.rowFilled(i) === this.size) rows.push(i);
      if (this.colFilled(i) === this.size) cols.push(i);
    }
    return { rows, cols };
  }

  /** Lines that would become full if the shape were placed at (col, row). */
  wouldClear(shape, col, row) {
    const perRow = new Array(this.size).fill(0);
    const perCol = new Array(this.size).fill(0);
    for (const [dx, dz] of shape.cells) {
      perRow[row + dz]++;
      perCol[col + dx]++;
    }
    const rows = [];
    const cols = [];
    for (let i = 0; i < this.size; i++) {
      if (perRow[i] && this.rowFilled(i) + perRow[i] === this.size) rows.push(i);
      if (perCol[i] && this.colFilled(i) + perCol[i] === this.size) cols.push(i);
    }
    return { rows, cols };
  }

  /** Empties the given lines and awards line points. Returns the cleared cells. */
  clearLines({ rows, cols }) {
    const cleared = [];
    const clear = (col, row) => {
      const i = this.idx(col, row);
      if (this.board[i]) {
        this.board[i] = null;
        cleared.push({ col, row });
      }
    };
    for (const row of rows) for (let col = 0; col < this.size; col++) clear(col, row);
    for (const col of cols) for (let row = 0; row < this.size; row++) clear(col, row);
    this.score += POINTS_PER_LINE * (rows.length + cols.length);
    return cleared;
  }

  /**
   * Pre-seeds an empty board with a random, non-overlapping selection of shapes.
   * Seeded shapes never complete a line and never score points.
   * Returns the placements so they can be animated in.
   */
  seed({ min = 3, max = 6 } = {}) {
    this.reset();
    const target = min + randInt(max - min + 1);
    const placed = [];
    for (let i = 0; i < target; i++) {
      for (let attempt = 0; attempt < 60; attempt++) {
        const shape = randomShape();
        const col = randInt(this.size - shape.width + 1);
        const row = randInt(this.size - shape.depth + 1);
        if (!this.fits(shape, col, row)) continue;
        const lines = this.wouldClear(shape, col, row);
        if (lines.rows.length || lines.cols.length) continue;
        this.writeShape(shape, col, row);
        placed.push({ shape, col, row });
        break;
      }
    }
    this.score = 0;
    return placed;
  }

  /** Deals three fresh random shapes. */
  refillTray() {
    this.tray = Array.from({ length: TRAY_SIZE }, () => randomShape());
    return this.tray;
  }
}
