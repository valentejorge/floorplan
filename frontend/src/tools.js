/**
 * tools.js — Tool State Machine, Figma-Grade Pan/Marquee Separation & Keyboard Orchestrator
 */
import { mapStore, EVENTS } from './state/map-store.js';
import { emit } from './event-bus.js';
import {
  getStage,
  getLayerFurniture,
  getTransformer,
  setCanvasPanLock,
  zoomIn,
  zoomOut,
  zoomReset,
  zoomFit,
  GRID_SIZE,
} from './engine.js';
import { buildFurnitureNode } from './furniture.js';
import { commitHistory, undo, redo } from './history.js';
import { refreshExplorer, selectNodeById, clearSelection } from './explorer.js';
import { notify } from './notify.js';
import { computeNudgeDelta, buildDuplicatePayload } from './tools/geometry.js';
import { resolveEditorShortcut, shouldStartMarquee } from './tools/shortcuts.js';
import {
  alignSelectedNodes,
  distributeSelectedNodes,
  duplicateSelectedNodes,
  isNodeLocked,
  setNodeLocked,
  cancelMarqueeSelection,
  handleSelectDown,
  handleSelectMove,
  handleSelectUp,
} from './tools/selection-tools.js';
import {
  setFloorColor,
  setWallType,
  setActiveFurnitureType,
  isDrawingWall,
  stepBackWallVertex,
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
  distributeSelectedNodes,
  duplicateSelectedNodes,
  setFloorColor,
  setWallType,
  setActiveFurnitureType,
  handleWallDblClick,
  createAssetNode,
};

export const TOOLS = {
  SELECT: 'select',
  HAND: 'hand',
  FLOOR: 'floor',
  WALL: 'wall',
  FURNITURE: 'furniture',
  ASSETS: 'assets',
};

let activeTool = TOOLS.SELECT;
let isSpacePanning = false;
let isMiddlePanning = false;

export function getActiveTool() {
  return activeTool;
}

function cursorForTool(tool) {
  if (tool === TOOLS.HAND) return 'grab';
  if (tool === TOOLS.FLOOR || tool === TOOLS.WALL) return 'crosshair';
  if (tool === TOOLS.FURNITURE) return 'copy';
  return 'default';
}

export function setActiveTool(tool) {
  cancelActiveDraw(activeTool);
  cancelMarqueeSelection();
  activeTool = tool;
  mapStore.setActiveTool(tool);

  const stage = getStage();
  if (stage) {
    const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));
    const panLocked = isEditing && (isSpacePanning || tool === TOOLS.HAND);
    setCanvasPanLock(panLocked);
    stage.container().style.cursor = panLocked ? 'grab' : cursorForTool(tool);
  }

  document.getElementById('floor-color-picker')?.classList.toggle('visible', tool === TOOLS.FLOOR);
  document.getElementById('wall-type-picker')?.classList.toggle('visible', tool === TOOLS.WALL);
}

function bindMiddleMousePan(stage) {
  const container = stage.container();
  if (!container) return;

  let startClientX = 0;
  let startClientY = 0;
  let startStageX = 0;
  let startStageY = 0;

  container.addEventListener('mousedown', (e) => {
    if (e.button !== 1) return;
    e.preventDefault();
    isMiddlePanning = true;
    startClientX = e.clientX;
    startClientY = e.clientY;
    startStageX = stage.x();
    startStageY = stage.y();
    container.style.cursor = 'grabbing';
  });

  window.addEventListener('mousemove', (e) => {
    if (!isMiddlePanning) return;
    stage.position({
      x: startStageX + (e.clientX - startClientX),
      y: startStageY + (e.clientY - startClientY),
    });
    stage.batchDraw();
  });

  window.addEventListener('mouseup', (e) => {
    if (!isMiddlePanning || e.button !== 1) return;
    isMiddlePanning = false;
    container.style.cursor = isSpacePanning ? 'grab' : cursorForTool(activeTool);
  });
}

export function bindToolsToStage() {
  const stage = getStage();
  if (!stage) return;

  const isEditing = () => Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));

  bindMiddleMousePan(stage);

  // Grabbing cursor feedback during Hand / Spacebar drag
  stage.on('dragstart', () => {
    if (isEditing() && (activeTool === TOOLS.HAND || isSpacePanning)) {
      stage.container().style.cursor = 'grabbing';
    }
  });
  stage.on('dragend', () => {
    if (isEditing() && (activeTool === TOOLS.HAND || isSpacePanning)) {
      stage.container().style.cursor = 'grab';
    }
  });

  stage.on('mousedown touchstart', (e) => {
    if (isMiddlePanning || (e.evt && e.evt.button === 1)) return;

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
      if (node && node.id()) {
        const data = node.getAttr('entityData') || {};
        const isBackgroundSurface =
          data.layer === 'floor' ||
          data.layer === 'architecture' ||
          Boolean(data.wallType) ||
          node.name() === 'floor_zone' ||
          node.name() === 'wall';

        if (isBackgroundSurface) {
          clearSelection();
        } else {
          selectNodeById(node.id());
        }
      } else {
        clearSelection();
      }
      return;
    }

    handleStageMouseDown(e);
  });

  stage.on('mousemove touchmove', () => {
    if (isEditing() && !isMiddlePanning) handleStageMouseMove();
  });

  stage.on('mouseup touchend', () => {
    if (isEditing() && !isMiddlePanning) handleStageMouseUp();
  });

  stage.on('dblclick dbltap', (e) => {
    if (isEditing()) handleStageDblClick(e);
  });

  let clipboard = [];

  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    const editing = isEditing();

    // Alt key temporarily bypasses Grid Snap while held
    if (e.key === 'Alt' && editing) {
      mapStore.setAltBypassSnap(true);
    }

    // Figma camera & single-key tool/snap shortcuts
    const shortcut = resolveEditorShortcut(e, editing);
    if (shortcut) {
      if (shortcut.type === 'zoom-fit') {
        e.preventDefault();
        zoomFit(true);
        return;
      }
      if (shortcut.type === 'zoom-reset') {
        e.preventDefault();
        zoomReset();
        return;
      }
      if (shortcut.type === 'zoom-in') {
        e.preventDefault();
        zoomIn();
        return;
      }
      if (shortcut.type === 'zoom-out') {
        e.preventDefault();
        zoomOut();
        return;
      }
      if (shortcut.type === 'tool' && shortcut.tool) {
        e.preventDefault();
        setActiveTool(shortcut.tool);
        return;
      }
      if (shortcut.type === 'place-opening' && shortcut.openingType) {
        e.preventDefault();
        setActiveFurnitureType(shortcut.openingType);
        setActiveTool(TOOLS.FURNITURE);
        notify(`Click or drag near a wall to snap a ${shortcut.openingType}.`, 'info');
        return;
      }
      if (shortcut.type === 'toggle-snap') {
        e.preventDefault();
        const enabled = mapStore.toggleGridSnap();
        notify(`Grid snap ${enabled ? 'enabled' : 'disabled'}.`, 'info');
        return;
      }
      if (shortcut.type === 'rotate-cw') {
        const nodes = getTransformer().nodes().filter((n) => !isNodeLocked(n));
        if (nodes.length === 1) {
          e.preventDefault();
          const node = nodes[0];
          const nextRot = ((Math.round(node.rotation()) + 90) % 360 + 360) % 360;
          node.rotation(nextRot);
          const labelGroup = node.findOne?.('.asset-label-group');
          if (labelGroup) labelGroup.rotation(-nextRot);
          node.getLayer()?.batchDraw();
          getTransformer().getLayer()?.batchDraw();
          commitHistory();
          import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
        }
        return;
      }
      if (shortcut.type === 'toggle-lock') {
        const nodes = getTransformer().nodes();
        if (nodes.length === 1) {
          e.preventDefault();
          const nextLocked = !isNodeLocked(nodes[0]);
          setNodeLocked(nodes[0], nextLocked);
          notify(nextLocked ? 'Object locked.' : 'Object unlocked.', 'info');
        }
        return;
      }
    }

    if (!editing) {
      if (e.key === 'Escape') clearSelection();
      return;
    }

    // Hold Spacebar from ANY tool (including Select!) to temporarily pan without touching objects
    if (e.code === 'Space') {
      e.preventDefault();
      if (!isSpacePanning) {
        isSpacePanning = true;
        cancelMarqueeSelection();
        setCanvasPanLock(true);
        stage.container().style.cursor = 'grab';
      }
      return;
    }

    if (e.key === 'Enter' && activeTool === TOOLS.WALL) {
      handleWallDblClick();
      return;
    }

    if (e.key === 'Backspace' && activeTool === TOOLS.WALL && isDrawingWall()) {
      e.preventDefault();
      stepBackWallVertex();
      return;
    }

    if (e.key === 'Escape') {
      cancelActiveDraw(activeTool);
      cancelMarqueeSelection();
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
      if (key === 'z' || key === 'y') {
        e.preventDefault();
        e.stopPropagation();
        if (key === 'y' || e.shiftKey) redo();
        else undo();
        clearSelection();
        refreshExplorer();
        return;
      }
      if (key === 'd') {
        duplicateSelectedNodes();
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
          emit(EVENTS.SELECTION_CHANGED, newNodes.map((n) => n.id()));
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
        emit(EVENTS.SELECTION_CHANGED, allNodes.map((n) => n.id()));
        e.preventDefault();
        return;
      }
    }

    const nudge = computeNudgeDelta(e.key, e.shiftKey, GRID_SIZE);
    if (nudge) {
      const nodes = getTransformer().nodes().filter((n) => !isNodeLocked(n));
      if (nodes.length > 0) {
        e.preventDefault();
        nodes.forEach((n) => {
          n.x(n.x() + nudge.dx);
          n.y(n.y() + nudge.dy);
        });
        nodes[0].getLayer()?.batchDraw();
        getTransformer().getLayer()?.batchDraw();
        commitHistory();
        import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
      }
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      const tr = getTransformer();
      const nodes = tr.nodes().filter((n) => !isNodeLocked(n));
      if (nodes.length > 0) {
        const mainLayer = nodes[0].getLayer();
        nodes.forEach((n) => n.destroy());
        clearSelection();
        if (mainLayer) mainLayer.batchDraw();
        refreshExplorer();
        commitHistory();
      }
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') {
      mapStore.setAltBypassSnap(false);
    }
    if (e.code === 'Space' && isSpacePanning) {
      isSpacePanning = false;
      const editing = isEditing();
      const panLocked = editing && activeTool === TOOLS.HAND;
      setCanvasPanLock(panLocked);
      stage.container().style.cursor = editing ? cursorForTool(activeTool) : 'default';
    }
  });

  window.addEventListener('blur', () => {
    mapStore.setAltBypassSnap(false);
    if (isSpacePanning) {
      isSpacePanning = false;
      const editing = isEditing();
      const panLocked = editing && activeTool === TOOLS.HAND;
      setCanvasPanLock(panLocked);
      stage.container().style.cursor = editing ? cursorForTool(activeTool) : 'default';
    }
  });
}

export function handleStageMouseDown(e) {
  if (isSpacePanning || activeTool === TOOLS.HAND) return;
  if (e.target.getParent()?.className === 'Transformer') return;
  switch (activeTool) {
    case TOOLS.SELECT:
    case TOOLS.ASSETS:
      if (
        shouldStartMarquee({
          activeTool,
          button: e.evt?.button ?? 0,
          isSpacePanning,
        })
      ) {
        handleSelectDown(e);
      }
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
  if (isSpacePanning || activeTool === TOOLS.HAND) return;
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
  if (isSpacePanning || activeTool === TOOLS.HAND) return;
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

export function handleStageDblClick() {
  if (isSpacePanning || activeTool === TOOLS.HAND) return;
  if (activeTool === TOOLS.WALL) {
    handleWallDblClick();
    return;
  }

  // Double-clicking a selected item focuses its inline Name field in the Inspector
  if (activeTool === TOOLS.SELECT) {
    const nameInput = document.getElementById('prop-name');
    if (nameInput) {
      nameInput.focus();
      nameInput.select();
    }
  }
}
