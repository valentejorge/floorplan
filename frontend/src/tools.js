/**
 * tools.js — Tool State Machine & Stage Event Orchestrator
 */
import { emit } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { getStage, getLayerFurniture, getTransformer, GRID_SIZE } from './engine.js';
import { buildFurnitureNode } from './furniture.js';
import { commitHistory, undo, redo } from './history.js';
import { refreshExplorer, selectNodeById, clearSelection } from './explorer.js';
import { computeNudgeDelta, buildDuplicatePayload } from './tools/geometry.js';
import {
  alignSelectedNodes,
  handleSelectDown,
  handleSelectMove,
  handleSelectUp,
} from './tools/selection-tools.js';
import {
  setFloorColor,
  setWallType,
  setActiveFurnitureType,
  handleFurnitureDown,
  handleFloorDown,
  handleFloorMove,
  handleFloorUp,
  handleWallDown,
  handleWallMove,
  handleWallDblClick,
  cancelActiveDraw,
  createAssetNode,
} from './tools/drawing-tools.js';

export {
  alignSelectedNodes,
  setFloorColor,
  setWallType,
  setActiveFurnitureType,
  handleWallDblClick,
  createAssetNode,
};

export const TOOLS = {
  SELECT: 'select',
  FLOOR: 'floor',
  WALL: 'wall',
  FURNITURE: 'furniture',
  ASSETS: 'assets',
};

let activeTool = TOOLS.SELECT;

export function getActiveTool() {
  return activeTool;
}

function cursorForTool(tool) {
  if (tool === TOOLS.FLOOR || tool === TOOLS.WALL) return 'crosshair';
  if (tool === TOOLS.FURNITURE) return 'copy';
  return 'default';
}

export function setActiveTool(tool) {
  cancelActiveDraw(activeTool);
  activeTool = tool;
  mapStore.setActiveTool(tool);

  const stage = getStage();
  if (stage) {
    stage.container().style.cursor = cursorForTool(tool);
    stage.draggable(tool === TOOLS.SELECT || tool === TOOLS.ASSETS);
  }

  document.getElementById('floor-color-picker')?.classList.toggle('visible', tool === TOOLS.FLOOR);
  document.getElementById('wall-type-picker')?.classList.toggle('visible', tool === TOOLS.WALL);
}

export function bindToolsToStage() {
  const stage = getStage();
  if (!stage) return;

  const isEditing = () => Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));

  stage.on('mousedown touchstart', (e) => {
    if (!isEditing()) {
      if (e.target === stage || e.target.getAttr('gridDot')) {
        clearSelection();
        return;
      }
      let node = e.target;
      while (node && !node.getAttr('entityData') && !node.getAttr('assetData')) {
        node = node.getParent();
        if (node === stage) {
          node = null;
          break;
        }
      }
      if (node && node.id()) selectNodeById(node.id());
      else clearSelection();
      return;
    }

    handleStageMouseDown(e);
  });

  stage.on('mousemove touchmove', () => {
    if (isEditing()) handleStageMouseMove();
  });

  stage.on('mouseup touchend', () => {
    if (isEditing()) handleStageMouseUp();
  });

  stage.on('dblclick dbltap', (e) => {
    if (isEditing()) handleStageDblClick(e);
  });

  let clipboard = [];

  document.addEventListener('keydown', (e) => {
    if (!isEditing()) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.code === 'Space' && activeTool !== TOOLS.SELECT) {
      stage.draggable(true);
      stage.container().style.cursor = 'grab';
      return;
    }

    if (e.key === 'Enter' && activeTool === TOOLS.WALL) {
      handleWallDblClick();
      return;
    }

    if (e.key === 'Escape') {
      cancelActiveDraw(activeTool);
      clearSelection();
      setActiveTool(TOOLS.SELECT);
      return;
    }

    const isCmd = e.ctrlKey || e.metaKey;
    if (isCmd) {
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        document.getElementById('btn-save-edit')?.click();
        return;
      }
      if (key === 'z') {
        if (e.shiftKey) redo();
        else undo();
        refreshExplorer();
        e.preventDefault();
        return;
      }
      if (key === 'd') {
        const selected = getTransformer().nodes();
        if (selected.length > 0) {
          const newNodes = [];
          selected.forEach((node, index) => {
            const raw = node.getAttr('assetData') || node.getAttr('entityData') || {};
            const data = buildDuplicatePayload(
              { ...raw, x: node.x(), y: node.y(), type: node.getAttr('entityType') || raw.type },
              `dup-${Date.now()}-${index}`,
              GRID_SIZE
            );
            if (data.type || data.layer === 'furniture') {
              const dup = buildFurnitureNode(data);
              if (dup) {
                dup.draggable(true);
                getLayerFurniture().add(dup);
                newNodes.push(dup);
              }
            }
          });
          if (newNodes.length > 0) {
            getLayerFurniture().getLayer().batchDraw();
            const tr = getTransformer();
            tr.nodes(newNodes);
            tr.getLayer().batchDraw();
            refreshExplorer();
            commitHistory();
          }
        }
        e.preventDefault();
        return;
      }
      if (key === 'c') {
        clipboard = getTransformer()
          .nodes()
          .map((node) => {
            const data = JSON.parse(JSON.stringify(node.getAttr('assetData') || node.getAttr('entityData') || {}));
            data.x = node.x();
            data.y = node.y();
            data.type = node.getAttr('entityType') || data.type;
            return data;
          });
        e.preventDefault();
        return;
      }
      if (key === 'v' && clipboard.length > 0) {
        clearSelection();
        const newNodes = [];
        clipboard.forEach((data, index) => {
          const newData = buildDuplicatePayload(data, 'copy-' + Date.now() + '-' + index, GRID_SIZE);
          if (newData.type || newData.layer === 'furniture') {
            const node = buildFurnitureNode(newData);
            if (node) {
              node.draggable(true);
              getLayerFurniture().add(node);
              newNodes.push(node);
            }
          }
        });
        if (newNodes.length > 0) {
          getLayerFurniture().getLayer().batchDraw();
          const tr = getTransformer();
          tr.nodes(newNodes);
          tr.getLayer().batchDraw();
          refreshExplorer();
          commitHistory();
        }
        e.preventDefault();
        return;
      }
      if (key === 'a') {
        const allNodes = getLayerFurniture()
          .getChildren()
          .filter((n) => n.name() === 'furniture' || n.name() === 'it-asset');
        const tr = getTransformer();
        tr.nodes(allNodes);
        tr.getLayer().batchDraw();
        e.preventDefault();
        return;
      }
    }

    const nudge = computeNudgeDelta(e.key, e.shiftKey, GRID_SIZE);
    if (nudge) {
      const nodes = getTransformer().nodes();
      if (nodes.length > 0) {
        e.preventDefault();
        nodes.forEach((n) => {
          n.x(n.x() + nudge.dx);
          n.y(n.y() + nudge.dy);
        });
        nodes[0].getLayer()?.batchDraw();
        getTransformer().getLayer()?.batchDraw();
        commitHistory();
      }
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      const tr = getTransformer();
      const nodes = tr.nodes();
      if (nodes.length > 0) {
        const mainLayer = nodes[0].getLayer();
        nodes.forEach((n) => n.destroy());
        tr.nodes([]);
        tr.getLayer().batchDraw();
        if (mainLayer) mainLayer.batchDraw();
        refreshExplorer();
        commitHistory();
      }
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && activeTool !== TOOLS.SELECT) {
      stage.draggable(false);
      stage.container().style.cursor = cursorForTool(activeTool);
    }
  });
}

export function handleStageMouseDown(e) {
  if (e.target.getParent()?.className === 'Transformer') return;
  switch (activeTool) {
    case TOOLS.SELECT:
    case TOOLS.ASSETS:
      handleSelectDown(e);
      break;
    case TOOLS.FLOOR:
      handleFloorDown(e);
      break;
    case TOOLS.WALL:
      handleWallDown(e);
      break;
    case TOOLS.FURNITURE:
      handleFurnitureDown(e);
      break;
  }
}

export function handleStageMouseMove() {
  switch (activeTool) {
    case TOOLS.SELECT:
    case TOOLS.ASSETS:
      handleSelectMove();
      break;
    case TOOLS.FLOOR:
      handleFloorMove();
      break;
    case TOOLS.WALL:
      handleWallMove();
      break;
  }
}

export function handleStageMouseUp() {
  switch (activeTool) {
    case TOOLS.SELECT:
    case TOOLS.ASSETS:
      handleSelectUp();
      break;
    case TOOLS.FLOOR:
      handleFloorUp();
      break;
  }
}

export function handleStageDblClick(e) {
  if (activeTool === TOOLS.WALL) {
    handleWallDblClick();
    return;
  }

  if (activeTool === TOOLS.SELECT) {
    let node = e?.target;
    if (!node) return;
    while (node && node.nodeType !== 'Group' && node.nodeType !== 'Stage') {
      node = node.getParent();
    }
    if (node && node.nodeType === 'Group') {
      const isEditable = !!node.getAttr('assetData') || node.getAttr('entityData')?.layer === 'furniture';
      if (isEditable) emit(EVENTS.ASSET_EDIT_OPEN, node);
    }
  }
}
