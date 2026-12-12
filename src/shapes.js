/**
 * Shape library for George's Block Game.
 *
 * A cell is a `[dx, dz]` offset from the shape's top-left corner:
 *   dx → columns (+x, to the right), dz → rows (+z, towards the player).
 */

const rect = (w, h) =>
  Array.from({ length: h }, (_, z) => Array.from({ length: w }, (_, x) => [x, z])).flat();

export const SHAPE_LIBRARY = [
  { id: 'square-3', name: '3x3', cells: rect(3, 3) },
  { id: 'square-2', name: '2x2', cells: rect(2, 2) },
  // A 3-long leg with a 1-cell foot at the end.
  { id: 'l-shape', name: 'L shape 3x1', cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
  { id: 'bar-4', name: '4x1', cells: rect(4, 1) },
  { id: 'bar-5', name: '5x1', cells: rect(5, 1) },
  { id: 'rect-3x2', name: '3x2', cells: rect(3, 2) },
  // Individual 1x1 blocks arranged along a diagonal.
  { id: 'diagonal', name: '1x1 diagonal', cells: [[0, 0], [1, 1], [2, 2]] },
  { id: 'bar-6', name: '6x1', cells: rect(6, 1) },
];

/** Block colours. The red, yellow and blue are taken from the Mondrian palette of the background. */
export const PALETTE = [
  '#d8392b', // red
  '#f0862c', // orange
  '#f7c826', // yellow
  '#2aa870', // green
  '#2bb0c4', // cyan
  '#2b5bb5', // blue
  '#7b4fbc', // purple
  '#e8609c', // pink
];

const randInt = (n) => Math.floor(Math.random() * n);

export const randomColor = () => PALETTE[randInt(PALETTE.length)];

/** Shifts cells so the smallest x and z are both 0, and sorts them for stable ordering. */
export function normalizeCells(cells) {
  const minX = Math.min(...cells.map(([x]) => x));
  const minZ = Math.min(...cells.map(([, z]) => z));
  return cells
    .map(([x, z]) => [x - minX, z - minZ])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** Rotates cells by 90° steps (clockwise when viewed from above with +z pointing down the screen). */
export function rotateCells(cells, quarterTurns) {
  let c = cells;
  const turns = ((quarterTurns % 4) + 4) % 4;
  for (let i = 0; i < turns; i++) c = normalizeCells(c.map(([x, z]) => [-z, x]));
  return c;
}

/** Bounding box of a normalized cell list, in cells. */
export function measureCells(cells) {
  return {
    width: Math.max(...cells.map(([x]) => x)) + 1,
    depth: Math.max(...cells.map(([, z]) => z)) + 1,
  };
}

/**
 * Creates a shape instance.
 * The shape's origin is the centre of its bounding box; `offsets` holds the
 * position of every block's centre relative to that origin (in world units).
 */
export function createShape(def, quarterTurns = 0, color = randomColor()) {
  const cells = rotateCells(def.cells, quarterTurns);
  const { width, depth } = measureCells(cells);
  const offsets = cells.map(([x, z]) => [x + 0.5 - width / 2, z + 0.5 - depth / 2]);
  return { id: def.id, name: def.name, cells, offsets, width, depth, color };
}

export function randomShape({ allowRotation = true } = {}) {
  const def = SHAPE_LIBRARY[randInt(SHAPE_LIBRARY.length)];
  return createShape(def, allowRotation ? randInt(4) : 0);
}

/** World position of a shape's origin when its top-left cell sits at grid (col, row). */
export function shapeOrigin(shape, col, row, size, y = 0) {
  return { x: col - size / 2 + shape.width / 2, y, z: row - size / 2 + shape.depth / 2 };
}

/** Grid cell of the shape's top-left corner that best matches an origin at (x, z). */
export function shapeGridOrigin(shape, x, z, size) {
  return {
    col: Math.round(x + size / 2 - shape.width / 2),
    row: Math.round(z + size / 2 - shape.depth / 2),
  };
}
