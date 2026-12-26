/**
 * tools/selection-tools.js — Branded marquee box selection, Shift multi-select,
 *                            alignment, distribution, duplication, and node locking.
 */
import Konva from 'konva';
import {
  getStage,
  getLayerFloor,
  getLayerArchitecture,
  getLayerFurniture,
  getOverlayLayer,
  getTransformer,
  getRelativePointerPosition,
  applySnapOnDragEnd,
  GRID_SIZE,
} from '../engine.js';
import { buildFurnitureNode } from '../furniture.js';
import { emit } from '../event-bus.js';
import { EVENTS } from '../state/map-store.js';
import { commitHistory } from '../history.js';
import { selectNodeById, clearSelection, refreshExplorer } from '../explorer.js';
import {
  computeAlignedPositions,
  computeDistributedPositions,
  buildDuplicatePayload,
} from './geometry.js';

let selectionRect = null;
let x1 = 0;
let y1 = 0;
let x2 = 0;
let y2 = 0;

/**
 * Returns true if the Konva node is locked against dragging/editing.
 */
export function isNodeLocked(node) {
  if (!node) return false;
  const data = node.getAttr('entityData') || node.getAttr('assetData') || {};
  return Boolean(data.locked);
}

/**
 * Locks or unlocks a Konva node, persisting `locked` inside `entityData` and updating draggability.
 */
export function setNodeLocked(node, locked) {
  if (!node) return;
  const next = Boolean(locked);
  const entityData = { ...(node.getAttr('entityData') || {}), locked: next };
  node.setAttr('entityData', entityData);
  const assetData = node.getAttr('assetData');
  if (assetData) {
    node.setAttr('assetData', { ...assetData, locked: next });
  }

  const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));
  node.draggable(isEditing && !next);

  const tr = getTransformer();
  if (tr && tr.nodes().includes(node)) {
    if (next) {
      tr.enabledAnchors([]);
      tr.resizeEnabled(false);
      tr.rotateEnabled(false);
    } else {
      tr.rotateEnabled(true);
    }
    tr.getLayer()?.batchDraw();
  }

  emit(EVENTS.SELECTION_CHANGED, node.id?.() || null);
  refreshExplorer();
  commitHistory();
}

export function cancelMarqueeSelection() {
  if (!selectionRect) return;
  selectionRect.destroy();
  selectionRect = null;
  getOverlayLayer()?.batchDraw();
}

export function alignSelectedNodes(direction) {
  const tr = getTransformer();
  const nodes = (tr?.nodes() || []).filter((n) => !isNodeLocked(n));
  if (nodes.length <= 1) return;

  const aligned = computeAlignedPositions(
    nodes.map((n) => ({ x: n.x(), y: n.y() })),
    direction
  );

  nodes.forEach((node, idx) => {
    node.x(aligned[idx].x);
    node.y(aligned[idx].y);
  });

  nodes[0].getLayer()?.batchDraw();
  tr.getLayer()?.batchDraw();
  emit(EVENTS.SELECTION_CHANGED, nodes.map((n) => n.id()));
  commitHistory();
}

export function distributeSelectedNodes(axis) {
  const tr = getTransformer();
  const nodes = (tr?.nodes() || []).filter((n) => !isNodeLocked(n));
  if (nodes.length <= 2) return;

  const distributed = computeDistributedPositions(
    nodes.map((n) => ({ x: n.x(), y: n.y() })),
    axis
  );

  nodes.forEach((node, idx) => {
    node.x(distributed[idx].x);
    node.y(distributed[idx].y);
  });

  nodes[0].getLayer()?.batchDraw();
  tr.getLayer()?.batchDraw();
  emit(EVENTS.SELECTION_CHANGED, nodes.map((n) => n.id()));
  commitHistory();
}

export function duplicateSelectedNodes() {
  const tr = getTransformer();
  const selected = (tr?.nodes() || []).filter((n) => !isNodeLocked(n));
  if (selected.length === 0) return [];

  const newNodes = [];
  selected.forEach((node, index) => {
    const raw = node.getAttr('assetData') || node.getAttr('entityData') || {};
    const data = buildDuplicatePayload(
      { ...raw, x: node.x(), y: node.y(), type: node.getAttr('entityType') || raw.type },
      `dup-${Date.now()}-${index}`,
      GRID_SIZE
    );
    data.locked = false;
    if (data.type || data.layer === 'furniture') {
      const dup = buildFurnitureNode(data);
      if (dup) {
        dup.draggable(true);
        applySnapOnDragEnd(dup);
        getLayerFurniture().add(dup);
        newNodes.push(dup);
      }
    }
  });

  if (newNodes.length > 0) {
    getLayerFurniture().getLayer().batchDraw();
    if (newNodes.length === 1) {
      selectNodeById(newNodes[0].id());
    } else {
      tr.nodes(newNodes);
      tr.enabledAnchors([]);
      tr.resizeEnabled(false);
      tr.rotateEnabled(false);
      tr.getLayer().batchDraw();
      emit(EVENTS.SELECTION_CHANGED, newNodes.map((n) => n.id()));
    }
    refreshExplorer();
    commitHistory();
  }

  return newNodes;
}

export function handleSelectDown(e) {
  // Ignore middle-click or right-click so panning/context never clears selection
  if (e.evt && typeof e.evt.button === 'number' && e.evt.button !== 0) return;

  if (e.target === getStage() || e.target.getAttr('gridDot')) {
    clearSelection();

    const pos = getRelativePointerPosition();
    x1 = pos.x;
    y1 = pos.y;
    x2 = pos.x;
    y2 = pos.y;

    const scale = getStage()?.scaleX() || 1;
    selectionRect = new Konva.Rect({
      fill: 'rgba(150, 27, 126, 0.10)',
      stroke: '#961b7e',
      strokeWidth: 1.5 / scale,
      dash: [4 / scale, 3 / scale],
      visible: false,
      listening: false,
      name: 'fp-marquee-rect',
    });
    getOverlayLayer().add(selectionRect);
    return;
  }

  let node = e.target;
  while (node && !node.getAttr('entityData') && !node.getAttr('assetData')) {
    node = node.getParent();
    if (node === getStage()) {
      node = null;
      break;
    }
  }

  if (node && node.id()) {
    if (e.evt && e.evt.shiftKey) {
      const tr = getTransformer();
      const currentNodes = tr.nodes();
      let nextNodes;
      if (!currentNodes.includes(node)) {
        nextNodes = [...currentNodes, node];
      } else {
        nextNodes = currentNodes.filter((n) => n !== node);
      }
      if (nextNodes.length === 1) {
        selectNodeById(nextNodes[0].id());
      } else if (nextNodes.length === 0) {
        clearSelection();
      } else {
        tr.nodes(nextNodes);
        tr.enabledAnchors([]);
        tr.resizeEnabled(false);
        tr.rotateEnabled(false);
        tr.getLayer().batchDraw();
        emit(EVENTS.SELECTION_CHANGED, nextNodes.map((n) => n.id()));
      }
    } else {
      selectNodeById(node.id());
    }
  } else {
    clearSelection();
  }
}

export function handleSelectMove() {
  if (!selectionRect) return;

  const pos = getRelativePointerPosition();
  x2 = pos.x;
  y2 = pos.y;

  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  if (w < 4 && h < 4) return;

  selectionRect.setAttrs({
    visible: true,
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: w,
    height: h,
  });

  getOverlayLayer().batchDraw();
}

export function handleSelectUp() {
  if (!selectionRect) return;

  if (!selectionRect.visible()) {
    selectionRect.destroy();
    selectionRect = null;
    return;
  }

  const box = selectionRect.getClientRect();
  const selectedNodes = [];
  const layers = [getLayerFurniture(), getLayerArchitecture(), getLayerFloor()];

  layers.forEach((layer) => {
    if (!layer) return;
    layer.getChildren().forEach((node) => {
      if (!node.getAttr('entityData') && !node.getAttr('assetData')) return;
      if (isNodeLocked(node)) return; // Locked items cannot be accidentally marquee-selected
      if (Konva.Util.haveIntersection(box, node.getClientRect())) {
        selectedNodes.push(node);
      }
    });
  });

  selectionRect.destroy();
  selectionRect = null;
  getOverlayLayer().batchDraw();

  if (selectedNodes.length === 1 && selectedNodes[0].id()) {
    selectNodeById(selectedNodes[0].id());
  } else if (selectedNodes.length > 1) {
    const tr = getTransformer();
    tr.nodes(selectedNodes);
    tr.enabledAnchors([]);
    tr.resizeEnabled(false);
    tr.rotateEnabled(false);
    tr.getLayer().batchDraw();
    emit(EVENTS.SELECTION_CHANGED, selectedNodes.map((n) => n.id()));
  }
}
