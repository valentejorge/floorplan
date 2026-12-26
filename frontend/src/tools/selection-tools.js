/**
 * tools/selection-tools.js — Branded marquee box selection, Shift multi-select, and node alignment.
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
} from '../engine.js';
import { commitHistory } from '../history.js';
import { selectNodeById, clearSelection } from '../explorer.js';
import { computeAlignedPositions } from './geometry.js';

let selectionRect = null;
let x1 = 0;
let y1 = 0;
let x2 = 0;
let y2 = 0;

export function cancelMarqueeSelection() {
  if (!selectionRect) return;
  selectionRect.destroy();
  selectionRect = null;
  getOverlayLayer()?.batchDraw();
}

export function alignSelectedNodes(direction) {
  const tr = getTransformer();
  const nodes = tr.nodes();
  if (!nodes || nodes.length <= 1) return;

  const aligned = computeAlignedPositions(
    nodes.map((n) => ({ x: n.x(), y: n.y() })),
    direction
  );

  nodes.forEach((node, idx) => {
    node.x(aligned[idx].x);
    node.y(aligned[idx].y);
  });

  tr.getLayer()?.batchDraw();
  commitHistory();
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
      if (!currentNodes.includes(node)) {
        tr.nodes([...currentNodes, node]);
      } else {
        tr.nodes(currentNodes.filter((n) => n !== node));
      }
      tr.getLayer().batchDraw();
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
  }
}
