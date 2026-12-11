/**
 * Development-only helpers for inspecting and staging the game.
 * They are loaded from main.js only when `import.meta.env.DEV` is true, so they
 * never ship in production builds. Used by the automated browser tests.
 */
import { BOARD_SIZE, BLOCK_HEIGHT } from './board.js';
import { ShapeView, createBlockMesh, disposeBlock } from './blocks.js';
import { shapeOrigin, createShape, SHAPE_LIBRARY } from './shapes.js';

const byId = (id) => SHAPE_LIBRARY.find((d) => d.id === id);

export function installDebugHelpers(app) {
  Object.assign(app, {
    /** Empties the board (state + meshes) without touching the tray or score. */
    debugClearBoard() {
      for (const mesh of app.cellMeshes.values()) disposeBlock(mesh);
      app.cellMeshes.clear();
      app.glowing.clear();
      app.game.board.fill(null);
    },

    /** Puts single blocks on the given cells, e.g. to build a checkerboard. */
    debugFill(cells, color = '#9aa6c9') {
      for (const [col, row] of cells) {
        app.game.board[app.game.idx(col, row)] = { color, shapeId: 'debug' };
        const mesh = createBlockMesh(color);
        const c = app.boardView.cellCenter(col, row);
        mesh.position.set(c.x, BLOCK_HEIGHT / 2, c.z);
        mesh.userData.cell = { col, row };
        app.scene.add(mesh);
        app.cellMeshes.set(app.game.idx(col, row), mesh);
      }
    },

    /** Puts a library shape straight onto the board (no animation, no score). */
    debugPlace(defId, quarterTurns, col, row) {
      const shape = createShape(byId(defId), quarterTurns);
      app.game.writeShape(shape, col, row);
      const view = new ShapeView(shape);
      const origin = shapeOrigin(shape, col, row, BOARD_SIZE);
      view.group.position.set(origin.x, 0, origin.z);
      app.scene.add(view.group);
      shape.cells.forEach(([dx, dz], j) => {
        const cell = { col: col + dx, row: row + dz };
        view.blocks[j].userData.cell = cell;
        app.cellMeshes.set(app.game.idx(cell.col, cell.row), view.blocks[j]);
      });
      view.releaseBlocks(app.scene);
    },

    /** Replaces the tray with specific library shapes (ids, or null for an empty slot). */
    debugDeal(ids) {
      for (const view of app.trayViews) view?.dispose();
      app.game.tray = ids.map((id) => (id ? createShape(byId(id), 0) : null));
      app.spawnTrayViews();
    },
  });
  window.__blockGame = app;
}
