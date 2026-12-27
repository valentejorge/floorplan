/**
 * tools/wall-handles.js — Draggable post-draw Wall Vertex Handles, midpoint vertex insertion,
 *                         live CAD dimension HUD, and Smart Door/Window wall snapping.
 */
import Konva from 'konva';
import {
  getStage,
  getLayerArchitecture,
  getOverlayLayer,
  getRelativePointerPosition,
  snapToGrid,
} from '../engine.js';
import { on } from '../event-bus.js';
import { mapStore, EVENTS } from '../state/map-store.js';
import { commitHistory } from '../history.js';
import { isNodeLocked } from './selection-tools.js';
import {
  findNearestWallVertex,
  computeSegmentMetrics,
  findNearestWallSnap,
  findNearestWallMountSnap,
  insertWallVertex,
} from './arch-geometry.js';

/**
 * Exact mounting specifications for wall-mounted CAD fixtures (in 1px = 1cm units).
 * - `backOffset`: distance from SVG center to its visible back edge
 * - `angleOffset`: degrees to align the SVG's local back edge with local -Y
 */
export const WALL_MOUNTED_SPECS = {
  tv_wall: { backOffset: 5, angleOffset: 0 },
  whiteboard: { backOffset: 5, angleOffset: 0 },
  ac_unit: { backOffset: 24, angleOffset: 90 },
};

let handlesGroup = null;
let hudGroup = null;
let snapRing = null;
let activeWallNode = null;

/**
 * Collects all Wall `Konva.Line` nodes from the architecture layer as plain descriptors.
 */
export function collectSceneWalls(excludeWallId = null) {
  const arch = getLayerArchitecture();
  if (!arch) return [];

  const walls = [];
  arch.getChildren().forEach((child) => {
    if (child.getClassName() !== 'Line') return;
    if (excludeWallId && child.id() === excludeWallId) return;
    walls.push({
      id: child.id(),
      x: child.x(),
      y: child.y(),
      scaleX: child.scaleX(),
      scaleY: child.scaleY(),
      strokeWidth: typeof child.strokeWidth === 'function' ? child.strokeWidth() : 10,
      points: child.points(),
    });
  });
  return walls;
}

/**
 * Clears the live dimension HUD pill and corner snap ring from `overlayLayer`.
 */
export function clearArchHud() {
  if (hudGroup) {
    hudGroup.destroy();
    hudGroup = null;
  }
  if (snapRing) {
    snapRing.destroy();
    snapRing = null;
  }
  getOverlayLayer()?.batchDraw();
}

/**
 * Renders a crisp, zoom-compensated dark dimension/angle pill at world position `(x, y)`.
 */
export function renderDimensionHud(x, y, text) {
  const overlay = getOverlayLayer();
  if (!overlay) return;

  if (hudGroup) {
    hudGroup.destroy();
    hudGroup = null;
  }

  const scale = getStage()?.scaleX() || 1;
  const inv = 1 / Math.max(scale, 0.25);

  hudGroup = new Konva.Group({
    x,
    y: y - 22 * inv,
    scaleX: inv,
    scaleY: inv,
    name: 'fp-arch-hud',
    listening: false,
  });

  const label = new Konva.Text({
    text,
    fontSize: 11,
    fontStyle: '600',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    fill: '#f8fafc',
    padding: 5,
  });

  const w = Math.ceil(label.width()) + 6;
  const h = Math.ceil(label.height());
  label.x(-w / 2 + 3);
  label.y(-h / 2);

  hudGroup.add(
    new Konva.Rect({
      x: -w / 2,
      y: -h / 2,
      width: w,
      height: h,
      fill: 'rgba(15, 23, 42, 0.9)',
      stroke: 'rgba(255, 255, 255, 0.16)',
      strokeWidth: 1,
      cornerRadius: 6,
      shadowColor: 'rgba(15, 23, 42, 0.25)',
      shadowBlur: 6,
      shadowOffsetY: 2,
    })
  );
  hudGroup.add(label);

  overlay.add(hudGroup);
  overlay.batchDraw();
}

/**
 * Shows a glowing snap indicator ring at world `(x, y)` (green for loop close, lilac for corner/wall).
 */
export function renderSnapRing(x, y, color = '#961b7e') {
  const overlay = getOverlayLayer();
  if (!overlay) return;

  if (snapRing) {
    snapRing.destroy();
    snapRing = null;
  }

  const scale = getStage()?.scaleX() || 1;
  const inv = 1 / Math.max(scale, 0.25);

  snapRing = new Konva.Circle({
    x,
    y,
    radius: 9 * inv,
    stroke: color,
    strokeWidth: 2.5 * inv,
    fill: `${color}26`,
    name: 'fp-snap-ring',
    listening: false,
  });

  overlay.add(snapRing);
  overlay.batchDraw();
}

/**
 * Returns true if the node is an architectural Door or Window that should snap onto walls.
 */
export function isWallOpeningNode(node) {
  if (!node) return false;
  const type = node.getAttr('entityType') || node.getAttr('entityData')?.type || '';
  return type === 'door' || type === 'window';
}

/**
 * Returns true if a furniture type is a wall-mounted fixture (TV, Whiteboard, AC Unit).
 */
export function isWallMountedType(type) {
  return Boolean(type && Object.prototype.hasOwnProperty.call(WALL_MOUNTED_SPECS, type));
}

/**
 * Returns true if the Konva node is a wall-mounted fixture that snaps flush against walls.
 */
export function isWallMountedNode(node) {
  if (!node) return false;
  const type = node.getAttr('entityType') || node.getAttr('entityData')?.type || '';
  return isWallMountedType(type);
}

/**
 * Snaps a Door/Window onto a wall centerline OR a wall-mounted fixture (TV, Whiteboard, AC)
 * flush against the nearest wall's inner face, rotating automatically to match the wall.
 *
 * @param {import('konva').Node} node
 * @param {boolean} [showRing=true]
 * @returns {boolean} true if snapped to a wall
 */
export function applyDoorWallSnap(node, showRing = true) {
  const isOpening = isWallOpeningNode(node);
  const isMounted = isWallMountedNode(node);
  if (!node || (!isOpening && !isMounted)) return false;
  if (!mapStore.isEffectiveSnapEnabled()) {
    clearArchHud();
    return false;
  }

  const walls = collectSceneWalls();
  const pointer = showRing ? getRelativePointerPosition() : null;
  const probe = pointer && (pointer.x !== 0 || pointer.y !== 0) ? pointer : { x: node.x(), y: node.y() };

  let snap;
  if (isOpening) {
    snap = findNearestWallSnap(probe, walls, 36);
  } else {
    const type = node.getAttr('entityType') || node.getAttr('entityData')?.type || '';
    const spec = WALL_MOUNTED_SPECS[type];
    snap = findNearestWallMountSnap(probe, walls, {
      backOffset: spec.backOffset,
      angleOffset: spec.angleOffset,
      maxDistance: 48,
    });
  }

  if (!snap) {
    clearArchHud();
    return false;
  }

  node.x(snap.x);
  node.y(snap.y);
  node.rotation(snap.angleDeg);
  node.getLayer()?.batchDraw();

  if (showRing) {
    renderSnapRing(snap.x, snap.y, '#0ea5e9');
  }
  return true;
}

/**
 * Destroys any visible Wall Vertex Handles on `overlayLayer`.
 */
export function clearWallVertexHandles() {
  activeWallNode = null;
  if (handlesGroup) {
    handlesGroup.destroy();
    handlesGroup = null;
    getOverlayLayer()?.batchDraw();
  }
  clearArchHud();
}

/**
 * Renders draggable corner handles and clickable `+` midpoint insert handles for a selected Wall.
 */
export function renderWallVertexHandles(wallNode) {
  clearWallVertexHandles();

  const overlay = getOverlayLayer();
  const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));
  if (!overlay || !isEditing || !wallNode || wallNode.getClassName() !== 'Line') return;
  if (isNodeLocked(wallNode)) return;

  activeWallNode = wallNode;
  const scale = getStage()?.scaleX() || 1;
  const inv = 1 / Math.max(scale, 0.25);

  handlesGroup = new Konva.Group({ name: 'fp-wall-vertex-handles' });

  const pts = wallNode.points().slice();
  const ox = wallNode.x() || 0;
  const oy = wallNode.y() || 0;
  const sx = wallNode.scaleX() || 1;
  const sy = wallNode.scaleY() || 1;
  const numVerts = Math.floor(pts.length / 2);

  // 1. Midpoint "+" insert handles (click to split segment with a new corner)
  for (let seg = 0; seg < numVerts - 1; seg++) {
    const ax = ox + pts[seg * 2] * sx;
    const ay = oy + pts[seg * 2 + 1] * sy;
    const bx = ox + pts[(seg + 1) * 2] * sx;
    const by = oy + pts[(seg + 1) * 2 + 1] * sy;

    if (Math.hypot(bx - ax, by - ay) < 36) continue;

    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;

    const midBtn = new Konva.Circle({
      x: mx,
      y: my,
      radius: 4.5 * inv,
      fill: '#ffffff',
      stroke: '#94a3b8',
      strokeWidth: 1.5 * inv,
      opacity: 0.85,
      name: 'fp-wall-mid-handle',
    });

    midBtn.on('mouseenter', () => {
      document.body.style.cursor = 'copy';
      midBtn.stroke('#961b7e');
      midBtn.radius(6 * inv);
      overlay.batchDraw();
    });
    midBtn.on('mouseleave', () => {
      document.body.style.cursor = 'default';
      midBtn.stroke('#94a3b8');
      midBtn.radius(4.5 * inv);
      overlay.batchDraw();
    });
    midBtn.on('mousedown touchstart', (e) => {
      e.cancelBubble = true;
      const localX = (mx - wallNode.x()) / (wallNode.scaleX() || 1);
      const localY = (my - wallNode.y()) / (wallNode.scaleY() || 1);
      const updated = insertWallVertex(wallNode.points(), seg, localX, localY);
      wallNode.points(updated);
      wallNode.getLayer()?.batchDraw();
      commitHistory();
      renderWallVertexHandles(wallNode);
    });

    handlesGroup.add(midBtn);
  }

  // 2. Draggable Corner Vertex Handles
  for (let i = 0; i < numVerts; i++) {
    const vx = ox + pts[i * 2] * sx;
    const vy = oy + pts[i * 2 + 1] * sy;

    const handle = new Konva.Circle({
      x: vx,
      y: vy,
      radius: 6 * inv,
      fill: '#ffffff',
      stroke: '#961b7e',
      strokeWidth: 2 * inv,
      draggable: true,
      shadowColor: 'rgba(15, 23, 42, 0.25)',
      shadowBlur: 4,
      name: 'fp-wall-vertex-handle',
    });

    handle.on('mouseenter', () => {
      document.body.style.cursor = 'move';
      handle.fill('#fdf2f8');
      handle.radius(7.5 * inv);
      overlay.batchDraw();
    });
    handle.on('mouseleave', () => {
      document.body.style.cursor = 'default';
      handle.fill('#ffffff');
      handle.radius(6 * inv);
      overlay.batchDraw();
    });

    handle.on('mousedown touchstart', (e) => {
      e.cancelBubble = true;
    });

    handle.on('dragmove', () => {
      let wx = handle.x();
      let wy = handle.y();

      if (mapStore.isEffectiveSnapEnabled()) {
        const otherWalls = collectSceneWalls(wallNode.id());
        const cornerSnap = findNearestWallVertex({ x: wx, y: wy }, otherWalls, 16 / Math.max(scale, 0.5));
        if (cornerSnap) {
          wx = cornerSnap.x;
          wy = cornerSnap.y;
          renderSnapRing(wx, wy, '#961b7e');
        } else {
          wx = snapToGrid(wx);
          wy = snapToGrid(wy);
          if (snapRing) {
            snapRing.destroy();
            snapRing = null;
          }
        }
        handle.position({ x: wx, y: wy });
      }

      const curPts = wallNode.points().slice();
      const curOx = wallNode.x() || 0;
      const curOy = wallNode.y() || 0;
      const curSx = wallNode.scaleX() || 1;
      const curSy = wallNode.scaleY() || 1;

      curPts[i * 2] = (wx - curOx) / curSx;
      curPts[i * 2 + 1] = (wy - curOy) / curSy;
      wallNode.points(curPts);
      wallNode.getLayer()?.batchDraw();

      // Show live dimension HUD for the previous (or next) adjacent segment
      const refIdx = i > 0 ? i - 1 : i + 1;
      if (refIdx >= 0 && refIdx < numVerts) {
        const rx = curOx + curPts[refIdx * 2] * curSx;
        const ry = curOy + curPts[refIdx * 2 + 1] * curSy;
        const metrics = computeSegmentMetrics({ x: rx, y: ry }, { x: wx, y: wy });
        renderDimensionHud(metrics.midX, metrics.midY, metrics.label);
      }
    });

    handle.on('dragend', () => {
      clearArchHud();
      commitHistory();
      renderWallVertexHandles(wallNode);
    });

    handlesGroup.add(handle);
  }

  overlay.add(handlesGroup);
  overlay.batchDraw();
}

/**
 * Binds lifecycle hooks so wall vertex handles stay cleanly synced with zoom, mode, and selection.
 */
export function bindWallHandlesSync() {
  on(EVENTS.MODE_CHANGED, (isEditing) => {
    if (!isEditing) clearWallVertexHandles();
  });

  const stage = getStage();
  if (stage) {
    stage.on('wheel.wallhandles', () => {
      if (activeWallNode && activeWallNode.getStage()) {
        renderWallVertexHandles(activeWallNode);
      }
    });
  }
}
