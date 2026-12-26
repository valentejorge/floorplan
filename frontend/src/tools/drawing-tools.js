/**
 * tools/drawing-tools.js — Interactive Floor Zone, Wall Polyline, Furniture & IT Asset creation.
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
import { buildFurnitureNode } from '../furniture.js';
import { skinManager } from '../skins.js';
import { commitHistory } from '../history.js';
import { refreshExplorer, selectNodeById } from '../explorer.js';
import { computeFloorRect, snapWallAngle } from './geometry.js';

const WALL_STYLES = {
  exterior: { stroke: '#2d3748', strokeWidth: 8, dash: [], opacity: 1 },
  interior: { stroke: '#a0aec0', strokeWidth: 4, dash: [], opacity: 1 },
  glass: { stroke: '#63b3ed', strokeWidth: 3, dash: [8, 6], opacity: 0.7 },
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

export function handleFurnitureDown(e) {
  if (e.target !== getStage() && !e.target.getAttr('gridDot')) return;
  if (!activeFurnitureType) return;

  const pos = getRelativePointerPosition();
  const id = 'f-' + Date.now();
  const node = buildFurnitureNode({
    id,
    type: activeFurnitureType,
    x: snapToGrid(pos.x),
    y: snapToGrid(pos.y),
    rotation: 0,
    name: 'New ' + activeFurnitureType,
  });

  if (node) {
    node.draggable(true);
    getLayerFurniture().add(node);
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

  drawState = { node: rect, startX: sx, startY: sy };
}

export function handleFloorMove() {
  if (!drawState) return;
  const pos = getRelativePointerPosition();
  const rect = computeFloorRect(
    { x: drawState.startX, y: drawState.startY },
    { x: snapToGrid(pos.x), y: snapToGrid(pos.y) }
  );

  drawState.node.setAttrs(rect);
  getLayerFloor().getLayer().batchDraw();
}

export function handleFloorUp() {
  if (!drawState) return;

  const node = drawState.node;
  if (node.width() < GRID_SIZE || node.height() < GRID_SIZE) {
    node.destroy();
  } else {
    node.draggable(true);
    applySnapOnDragEnd(node);
  }

  drawState = null;
  getLayerFloor().getLayer().batchDraw();
  refreshExplorer();
  commitHistory();
}

export function handleWallDown(e) {
  if (e.target.getParent()?.className === 'Transformer') return;
  if (e.evt && e.evt.button !== 0) return;

  const pos = getRelativePointerPosition();
  const sx = snapToGrid(pos.x);
  const sy = snapToGrid(pos.y);

  if (!drawState) {
    wallStartPos = { x: sx, y: sy };
    const style = WALL_STYLES[wallType] || WALL_STYLES.exterior;
    const id = 'w-' + Date.now();
    const line = new Konva.Line({
      points: [sx, sy, sx, sy],
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
      dash: style.dash,
      lineCap: 'round',
      lineJoin: 'round',
      opacity: style.opacity,
      id,
      shadowColor: 'rgba(0,0,0,0.3)',
      shadowBlur: 8,
      shadowOffset: { x: 0, y: 4 },
    });
    line.setAttr('entityData', { id, name: 'New Wall', wallType, layer: 'architecture' });
    getLayerArchitecture().add(line);
    drawState = { node: line };
  } else {
    const pts = drawState.node.points();
    pts.push(pts[pts.length - 2], pts[pts.length - 1]);
    wallStartPos = { x: pts[pts.length - 4], y: pts[pts.length - 3] };
    drawState.node.points(pts);
    getLayerArchitecture().getLayer().batchDraw();
  }
}

export function handleWallMove() {
  if (!drawState || !wallStartPos) return;
  const pos = getRelativePointerPosition();
  const snapped = snapWallAngle(wallStartPos, pos, GRID_SIZE);

  const pts = drawState.node.points().slice();
  pts[pts.length - 2] = snapped.x;
  pts[pts.length - 1] = snapped.y;
  drawState.node.points(pts);
  getLayerArchitecture().getLayer().batchDraw();
}

export function handleWallDblClick() {
  if (!drawState) return;

  const node = drawState.node;
  const pts = node.points();
  if (pts.length > 4) {
    pts.splice(-2, 2);
    node.points(pts);
  } else if (pts[0] === pts[2] && pts[1] === pts[3]) {
    node.destroy();
    drawState = null;
    wallStartPos = null;
    getLayerArchitecture().getLayer().batchDraw();
    return;
  }

  node.draggable(true);
  applySnapOnDragEnd(node);

  drawState = null;
  wallStartPos = null;
  getLayerArchitecture().getLayer().batchDraw();
  refreshExplorer();
  commitHistory();
}

export function cancelActiveDraw(activeTool) {
  if (!drawState) return;

  if (activeTool === 'wall') {
    const pts = drawState.node.points();
    if (pts.length <= 4) {
      drawState.node.destroy();
    } else {
      pts.splice(-2, 2);
      drawState.node.points(pts);
      drawState.node.draggable(true);
      applySnapOnDragEnd(drawState.node);
    }
    getLayerArchitecture().getLayer().batchDraw();
  } else if (activeTool === 'floor') {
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
