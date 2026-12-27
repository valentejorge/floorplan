/**
 * tools/drawing-tools.js — Pro CAD Floor Zone, Wall Polyline (corner snap, loop close,
 *                          live dimension HUD, Backspace step-back), Furniture & Door/Window creation.
 */
import Konva from 'konva';
import {
  getStage,
  getLayerFloor,
  getLayerArchitecture,
  getLayerFurniture,
  getRelativePointerPosition,
  snapToGrid,
  applySnapOnDragEnd,
  GRID_SIZE,
} from '../engine.js';
import { mapStore } from '../state/map-store.js';
import { buildFurnitureNode } from '../furniture.js';
import { skinManager } from '../skins.js';
import { commitHistory } from '../history.js';
import { refreshExplorer, selectNodeById } from '../explorer.js';
import { computeFloorRect, snapWallAngle } from './geometry.js';
import {
  findNearestWallVertex,
  computeSegmentMetrics,
  PX_PER_METER,
} from './arch-geometry.js';
import {
  collectSceneWalls,
  renderDimensionHud,
  renderSnapRing,
  clearArchHud,
  applyDoorWallSnap,
} from './wall-handles.js';

const WALL_STYLES = {
  exterior: { stroke: '#1e293b', strokeWidth: 10, dash: [], opacity: 1 },
  interior: { stroke: '#64748b', strokeWidth: 5, dash: [], opacity: 1 },
  glass: { stroke: 'rgba(56, 189, 248, 0.95)', strokeWidth: 4, dash: [10, 6], opacity: 0.85 },
};

let drawState = null;
let wallStartPos = null;
let floorColor = '#9ab8a0';
let wallType = 'exterior';
let activeFurnitureType = null;

export function setFloorColor(color) {
  floorColor = color;
}

export function setWallType(type) {
  wallType = type;
}

export function setActiveFurnitureType(type) {
  activeFurnitureType = type;
}

export function isDrawingWall() {
  return Boolean(drawState && drawState.kind === 'wall');
}

export function handleFurnitureDown(e) {
  if (e.target !== getStage() && !e.target.getAttr('gridDot') && e.target.getClassName() !== 'Line' && e.target.getClassName() !== 'Rect') {
    return;
  }
  if (!activeFurnitureType) return;

  const pos = getRelativePointerPosition();
  const id = 'f-' + Date.now();
  const node = buildFurnitureNode({
    id,
    type: activeFurnitureType,
    x: snapToGrid(pos.x),
    y: snapToGrid(pos.y),
    rotation: 0,
    name: activeFurnitureType === 'door' ? 'Door' : activeFurnitureType === 'window' ? 'Window' : 'New ' + activeFurnitureType,
  });

  if (node) {
    node.draggable(true);
    applySnapOnDragEnd(node);
    getLayerFurniture().add(node);
    // Smart wall snapping for Doors & Windows on click-to-place
    applyDoorWallSnap(node, false);
    getLayerFurniture().getLayer().batchDraw();
    refreshExplorer();
    selectNodeById(id);
    commitHistory();
  }
}

export function handleFloorDown(e) {
  if (e.target.getParent()?.className === 'Transformer') return;

  const pos = getRelativePointerPosition();
  const sx = snapToGrid(pos.x);
  const sy = snapToGrid(pos.y);

  const id = 'fz-' + Date.now();
  const rect = new Konva.Rect({
    x: sx,
    y: sy,
    width: 0,
    height: 0,
    fill: floorColor,
    opacity: 0.4,
    id,
    listening: true,
  });
  rect.setAttr('entityData', { id, name: 'New Floor Zone', layer: 'floor', fill: floorColor });
  getLayerFloor().add(rect);

  drawState = { kind: 'floor', node: rect, startX: sx, startY: sy };
}

export function handleFloorMove() {
  if (!drawState || drawState.kind !== 'floor') return;
  const pos = getRelativePointerPosition();
  const rect = computeFloorRect(
    { x: drawState.startX, y: drawState.startY },
    { x: snapToGrid(pos.x), y: snapToGrid(pos.y) }
  );

  drawState.node.setAttrs(rect);
  getLayerFloor().getLayer().batchDraw();

  if (rect.width >= 10 && rect.height >= 10) {
    const wm = (rect.width / PX_PER_METER).toFixed(1);
    const hm = (rect.height / PX_PER_METER).toFixed(1);
    renderDimensionHud(
      rect.x + rect.width / 2,
      rect.y,
      `${wm}m × ${hm}m (${Math.round(rect.width)}×${Math.round(rect.height)}px)`
    );
  }
}

export function handleFloorUp() {
  if (!drawState || drawState.kind !== 'floor') return;

  const node = drawState.node;
  if (node.width() < GRID_SIZE || node.height() < GRID_SIZE) {
    node.destroy();
  } else {
    node.draggable(true);
    applySnapOnDragEnd(node);
  }

  drawState = null;
  clearArchHud();
  getLayerFloor().getLayer().batchDraw();
  refreshExplorer();
  commitHistory();
}

function resolveWallCursorPoint(rawPos, excludeWallId, loopOrigin) {
  const scale = getStage()?.scaleX() || 1;
  const snapThresh = 16 / Math.max(scale, 0.5);

  if (mapStore.isEffectiveSnapEnabled()) {
    const existingWalls = collectSceneWalls(excludeWallId);
    const corner = findNearestWallVertex(rawPos, existingWalls, snapThresh, {
      excludeWallId,
      loopOrigin,
    });
    if (corner) {
      return { x: corner.x, y: corner.y, snappedCorner: corner };
    }
  }

  if (wallStartPos && mapStore.isEffectiveSnapEnabled()) {
    const angled = snapWallAngle(wallStartPos, rawPos, GRID_SIZE);
    return { x: angled.x, y: angled.y, snappedCorner: null };
  }

  return {
    x: snapToGrid(rawPos.x),
    y: snapToGrid(rawPos.y),
    snappedCorner: null,
  };
}

export function handleWallDown(e) {
  if (e.target.getParent()?.className === 'Transformer') return;
  if (e.evt && e.evt.button !== 0) return;

  const rawPos = getRelativePointerPosition();

  if (!drawState) {
    const resolved = resolveWallCursorPoint(rawPos, null, null);
    wallStartPos = { x: resolved.x, y: resolved.y };
    const style = WALL_STYLES[wallType] || WALL_STYLES.exterior;
    const id = 'w-' + Date.now();
    const line = new Konva.Line({
      points: [resolved.x, resolved.y, resolved.x, resolved.y],
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
      dash: style.dash,
      lineCap: 'round',
      lineJoin: 'round',
      opacity: style.opacity,
      id,
      name: 'wall',
      shadowColor: wallType === 'glass' ? 'rgba(56, 189, 248, 0.25)' : wallType === 'interior' ? 'rgba(15, 23, 42, 0.14)' : 'rgba(15, 23, 42, 0.22)',
      shadowBlur: wallType === 'exterior' ? 10 : wallType === 'interior' ? 6 : 5,
      shadowOffset: wallType === 'exterior' ? { x: 2, y: 3 } : wallType === 'interior' ? { x: 1.5, y: 2 } : { x: 1, y: 2 },
    });
    line.setAttr('entityData', { id, name: 'New Wall', wallType, layer: 'architecture' });
    getLayerArchitecture().add(line);
    drawState = { kind: 'wall', node: line };
  } else {
    const pts = drawState.node.points().slice();
    const canCloseLoop = pts.length >= 6;
    const loopOrigin = canCloseLoop ? { x: pts[0], y: pts[1] } : null;
    const resolved = resolveWallCursorPoint(rawPos, drawState.node.id(), loopOrigin);

    pts[pts.length - 2] = resolved.x;
    pts[pts.length - 1] = resolved.y;

    // Auto-finish cleanly when clicking back onto the room's starting corner
    if (resolved.snappedCorner?.isLoopClose) {
      drawState.node.points(pts);
      drawState.node.draggable(true);
      applySnapOnDragEnd(drawState.node);
      const finishedId = drawState.node.id();
      drawState = null;
      wallStartPos = null;
      clearArchHud();
      getLayerArchitecture().getLayer().batchDraw();
      refreshExplorer();
      selectNodeById(finishedId);
      commitHistory();
      return;
    }

    pts.push(resolved.x, resolved.y);
    wallStartPos = { x: resolved.x, y: resolved.y };
    drawState.node.points(pts);
    getLayerArchitecture().getLayer().batchDraw();
  }
}

export function handleWallMove() {
  const rawPos = getRelativePointerPosition();

  if (!drawState || drawState.kind !== 'wall' || !wallStartPos) {
    // Even before clicking first corner, show magnetic corner snap ring when hovering existing corners!
    if (mapStore.isEffectiveSnapEnabled()) {
      const scale = getStage()?.scaleX() || 1;
      const corner = findNearestWallVertex(rawPos, collectSceneWalls(), 16 / Math.max(scale, 0.5));
      if (corner) renderSnapRing(corner.x, corner.y, '#961b7e');
      else clearArchHud();
    }
    return;
  }

  const pts = drawState.node.points().slice();
  const canCloseLoop = pts.length >= 6;
  const loopOrigin = canCloseLoop ? { x: pts[0], y: pts[1] } : null;
  const resolved = resolveWallCursorPoint(rawPos, drawState.node.id(), loopOrigin);

  pts[pts.length - 2] = resolved.x;
  pts[pts.length - 1] = resolved.y;
  drawState.node.points(pts);
  getLayerArchitecture().getLayer().batchDraw();

  if (resolved.snappedCorner) {
    renderSnapRing(
      resolved.x,
      resolved.y,
      resolved.snappedCorner.isLoopClose ? '#10b981' : '#961b7e'
    );
  } else {
    clearArchHud();
  }

  const metrics = computeSegmentMetrics(wallStartPos, { x: resolved.x, y: resolved.y });
  if (metrics.lengthPx > 0) {
    const hudText = resolved.snappedCorner?.isLoopClose
      ? `${metrics.label} · Close Room`
      : metrics.label;
    renderDimensionHud(metrics.midX, metrics.midY, hudText);
  }
}

/**
 * Removes the most recently placed vertex while drawing a multi-segment wall (`Backspace`).
 */
export function stepBackWallVertex() {
  if (!drawState || drawState.kind !== 'wall') return false;

  const pts = drawState.node.points().slice();
  if (pts.length <= 4) {
    // Down to the first segment -> cancel wall cleanly
    drawState.node.destroy();
    drawState = null;
    wallStartPos = null;
    clearArchHud();
    getLayerArchitecture().getLayer().batchDraw();
    return true;
  }

  // Remove the last committed corner while keeping live rubber-band tip
  const tipX = pts[pts.length - 2];
  const tipY = pts[pts.length - 1];
  pts.splice(pts.length - 4, 2);
  pts[pts.length - 2] = tipX;
  pts[pts.length - 1] = tipY;

  wallStartPos = { x: pts[pts.length - 4], y: pts[pts.length - 3] };
  drawState.node.points(pts);
  getLayerArchitecture().getLayer().batchDraw();
  return true;
}

export function handleWallDblClick() {
  if (!drawState || drawState.kind !== 'wall') return;

  const node = drawState.node;
  const pts = node.points().slice();
  if (pts.length > 4) {
    pts.splice(-2, 2);
    node.points(pts);
  } else if (pts[0] === pts[2] && pts[1] === pts[3]) {
    node.destroy();
    drawState = null;
    wallStartPos = null;
    clearArchHud();
    getLayerArchitecture().getLayer().batchDraw();
    return;
  }

  node.draggable(true);
  applySnapOnDragEnd(node);

  drawState = null;
  wallStartPos = null;
  clearArchHud();
  getLayerArchitecture().getLayer().batchDraw();
  refreshExplorer();
  commitHistory();
}

export function cancelActiveDraw(activeTool) {
  clearArchHud();
  if (!drawState) return;

  if (activeTool === 'wall' || drawState.kind === 'wall') {
    const pts = drawState.node.points().slice();
    if (pts.length <= 4) {
      drawState.node.destroy();
    } else {
      pts.splice(-2, 2);
      drawState.node.points(pts);
      drawState.node.draggable(true);
      applySnapOnDragEnd(drawState.node);
    }
    getLayerArchitecture().getLayer().batchDraw();
  } else if (activeTool === 'floor' || drawState.kind === 'floor') {
    if (drawState.node.width() < GRID_SIZE) drawState.node.destroy();
    getLayerFloor().getLayer().batchDraw();
  }

  drawState = null;
  wallStartPos = null;
  refreshExplorer();
  commitHistory();
}

export function createAssetNode(asset) {
  const skinData = skinManager.getImage(asset.type);

  const group = new Konva.Group({
    x: asset.pos_x,
    y: asset.pos_y,
    draggable: true,
    id: `asset-${asset.id}`,
    name: 'it_asset',
  });

  group.setAttr('assetData', asset);
  group.setAttr('entityData', {
    id: `asset-${asset.id}`,
    name: asset.hardware_name,
    type: asset.type,
    ip: asset.ip,
    mac: asset.mac,
    layer: 'assets',
  });

  if (skinData) {
    group.add(
      new Konva.Image({
        image: skinData.image,
        width: skinData.width,
        height: skinData.height,
        x: -skinData.width / 2,
        y: -skinData.height / 2,
        shadowColor: 'black',
        shadowBlur: 10,
        shadowOpacity: 0.1,
        shadowOffset: { x: 0, y: 5 },
      })
    );
  }

  group.add(
    new Konva.Text({
      text: asset.hardware_name,
      fontSize: 9,
      fontFamily: 'Inter, sans-serif',
      fill: '#333',
      width: 70,
      align: 'center',
      y: 22,
      x: -35,
      listening: false,
    })
  );

  applySnapOnDragEnd(group);
  return group;
}
