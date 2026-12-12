import * as THREE from 'three';
import { BOARD_SIZE, LIFT_Y } from './board.js';
import { shapeOrigin, shapeGridOrigin } from './shapes.js';

/**
 * Pointer-based drag & drop of tray shapes onto the board.
 *
 * Hooks:
 *   onPickup(view, index)                        – a tray shape was grabbed
 *   onDrop(view, index, target|null, overBoard)  – released; `target` is {col,row} when valid
 *   setPreview(info|null)                        – info = { shape, col, row, valid, lines }
 */
export class DragController {
  constructor({ camera, dom, game, hooks }) {
    this.camera = camera;
    this.dom = dom;
    this.game = game;
    this.hooks = hooks;
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.liftPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LIFT_Y);
    this.hit = new THREE.Vector3();
    this.enabled = false;
    this.trayViews = [];
    this.dragging = null;

    dom.addEventListener('pointerdown', (e) => this.onDown(e));
    dom.addEventListener('pointermove', (e) => this.onMove(e));
    dom.addEventListener('pointerup', (e) => this.onUp(e, false));
    dom.addEventListener('pointercancel', (e) => this.onUp(e, true));
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled && this.dragging) this.finish(this.dragging, true);
  }

  /** Aborts an in-progress drag without dropping anything (e.g. when the board is reset). */
  cancel() {
    if (!this.dragging) return;
    try {
      this.dom.releasePointerCapture(this.dragging.pointerId);
    } catch {
      // ignore
    }
    this.dragging.view.setShadow(null);
    this.dragging = null;
  }

  setTrayViews(views) {
    this.trayViews = views;
  }

  setPointer(e) {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
  }

  rayOnLiftPlane() {
    return this.raycaster.ray.intersectPlane(this.liftPlane, this.hit) ? this.hit : null;
  }

  onDown(e) {
    if (!this.enabled || this.dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.setPointer(e);
    const meshes = this.trayViews.flatMap((view) => (view ? view.blocks : []));
    const [hit] = this.raycaster.intersectObjects(meshes, false);
    if (!hit) return;

    const view = hit.object.userData.view;
    const index = this.trayViews.indexOf(view);
    // Anchor the shape so the point that was grabbed stays under the pointer once it has
    // grown to full size: express the grab point in unscaled shape coordinates.
    const scale = view.group.scale.x || 1;
    const grab = new THREE.Vector3(
      (view.group.position.x - hit.point.x) / scale,
      0,
      (view.group.position.z - hit.point.z) / scale,
    );
    this.dragging = { view, index, grab, pointerId: e.pointerId, valid: false, overBoard: false, col: 0, row: 0 };
    try {
      this.dom.setPointerCapture(e.pointerId);
    } catch {
      // ignore – capture is a nicety
    }
    this.hooks.onPickup(view, index);
    this.updateDrag();
    e.preventDefault();
  }

  onMove(e) {
    if (!this.dragging || e.pointerId !== this.dragging.pointerId) return;
    this.setPointer(e);
    this.updateDrag();
  }

  onUp(e, cancelled) {
    if (!this.dragging || e.pointerId !== this.dragging.pointerId) return;
    this.finish(this.dragging, cancelled);
  }

  finish(drag, cancelled) {
    this.dragging = null;
    try {
      this.dom.releasePointerCapture(drag.pointerId);
    } catch {
      // ignore
    }
    const target = !cancelled && drag.valid ? { col: drag.col, row: drag.row } : null;
    drag.view.setShadow(null);
    this.hooks.onDrop(drag.view, drag.index, target, drag.overBoard);
  }

  updateDrag() {
    const drag = this.dragging;
    const point = this.rayOnLiftPlane();
    if (!point) return;

    const { view, grab } = drag;
    const shape = view.shape;
    const desiredX = point.x + grab.x;
    const desiredZ = point.z + grab.z;
    const { col, row } = shapeGridOrigin(shape, desiredX, desiredZ, BOARD_SIZE);
    const inBounds = col >= 0 && row >= 0 && col + shape.width <= BOARD_SIZE && row + shape.depth <= BOARD_SIZE;
    const valid = inBounds && this.game.fits(shape, col, row);

    // The piece itself glides smoothly with the pointer (no snapping); its shadow is what
    // "clicks" onto the playfield, showing the cell the piece would land on.
    view.group.position.x = desiredX;
    view.group.position.z = desiredZ;
    view.setTint(valid ? 'valid' : inBounds ? 'invalid' : 'none');
    view.setShadow(inBounds ? shapeOrigin(shape, col, row, BOARD_SIZE) : null, valid);

    const lines = valid ? this.game.wouldClear(shape, col, row) : null;
    this.hooks.setPreview(inBounds ? { shape, col, row, valid, lines } : null);

    Object.assign(drag, { valid, overBoard: inBounds, col, row });
  }
}
