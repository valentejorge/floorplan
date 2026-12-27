/**
 * explorer.js — Right Inspector Dock Facade
 *
 * Coordinates selection state between the Konva stage and the modular right-dock
 * panels: Hosts (View Mode), Layers (Edit Mode), Properties, and Layout Configuration.
 */
import Konva from 'konva';
import {
  getLayerFloor,
  getLayerArchitecture,
  getLayerFurniture,
  getOverlayLayer,
  getTransformer,
} from './engine.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { emit } from './event-bus.js';
import { renderHostDetails, renderHostsList } from './panels/hosts-panel.js';
import { renderLayersTree } from './panels/layers-panel.js';
import { updatePropertiesPanel } from './panels/properties-panel.js';
import { assignHardwareToNode as assignHardwareCore } from './panels/layout-config-panel.js';
import { fadeOutFocusHighlights, getWorldBounds } from './utils/focus-highlight.js';

export { renderHostDetails };

const LAYER_CONFIG = [
  { key: 'floor', label: 'Floor Zones', color: '#9ab8a0', getter: getLayerFloor },
  { key: 'architecture', label: 'Architecture', color: '#7a8a98', getter: getLayerArchitecture },
  { key: 'furniture', label: 'Furniture', color: '#c4a882', getter: getLayerFurniture },
];

let selectedNodeId = null;
let onSelectCallback = null;

export async function assignHardwareToNode(node, hardwareData) {
  return assignHardwareCore(node, hardwareData, { onAfterAssign: refreshExplorer });
}

export function onExplorerSelect(cb) {
  onSelectCallback = cb;
}

export function bindExplorerControls() {
  // Contextual Edit Inspector binds dynamically on selection — no legacy modals to initialize.
}

export function refreshExplorer() {
  const body = document.getElementById('explorer-body');
  const layersBody = document.getElementById('layers-body');
  if (!body) return;

  renderHostsList(body, {
    selectedNodeId,
    onSelectNode: selectNodeById,
  });

  const isEditMode = document.getElementById('main-layout')?.classList.contains('is-editing');
  if (isEditMode && layersBody) {
    renderLayersTree(layersBody, {
      layerConfig: LAYER_CONFIG,
      selectedNodeId,
      onSelectNode: selectNodeById,
      onRefresh: refreshExplorer,
    });
  } else if (layersBody) {
    layersBody.innerHTML = '';
  }
}

function clearViewSelectionRings(animate = false) {
  const layer = getOverlayLayer() || getLayerFurniture();
  if (!layer) return;

  const rings = layer.find('.view-selection-ring');
  if (!animate) {
    rings.forEach((r) => r.destroy());
    layer.find('.view-selection-ring-fading').forEach((r) => r.destroy());
    (layer.getLayer ? layer.getLayer() : layer)?.batchDraw();
    return;
  }

  // Smooth 120fps opacity-only Ease-Out release (220ms)
  rings.forEach((ring) => {
    ring.name('view-selection-ring-fading');
    if (ring.getStage()) {
      new Konva.Tween({
        node: ring,
        duration: 0.22,
        opacity: 0,
        easing: Konva.Easings.EaseOut,
        onFinish: () => {
          ring.destroy();
          (layer.getLayer ? layer.getLayer() : layer)?.batchDraw();
        },
      }).play();
    } else {
      ring.destroy();
    }
  });
}

export function selectNodeById(nodeId) {
  selectedNodeId = nodeId;
  clearViewSelectionRings();

  let node = null;
  for (const { getter } of LAYER_CONFIG) {
    const layer = getter();
    if (!layer) continue;
    node = layer.findOne('#' + nodeId);
    if (node) break;
  }

  const isEditing = Boolean(
    mapStore.isEditMode() || document.getElementById('main-layout')?.classList.contains('is-editing')
  );

  if (node) {
    const entityData = node.getAttr('entityData') || {};
    const assetData = node.getAttr('assetData');
    const tr = getTransformer();

    if (isEditing) {
      const isFurniture = entityData.layer === 'furniture';
      const isAsset = !!assetData || entityData.layer === 'assets';
      const isWall = !!entityData.wallType || entityData.name === 'Wall' || entityData.name === 'New Wall';
      const isLocked = Boolean(entityData.locked || assetData?.locked);

      if (isFurniture || isAsset || isWall || isLocked) {
        tr.enabledAnchors([]);
        tr.resizeEnabled(false);
      } else {
        tr.enabledAnchors([
          'top-left',
          'top-center',
          'top-right',
          'middle-right',
          'bottom-right',
          'bottom-center',
          'bottom-left',
          'middle-left',
        ]);
        tr.resizeEnabled(true);
      }
      tr.rotateEnabled(!isLocked && !isWall);

      tr.nodes([node]);
      tr.getLayer().batchDraw();
      import('./tools/wall-handles.js').then(({ renderWallVertexHandles, clearWallVertexHandles }) => {
        if (isWall && !isLocked) renderWallVertexHandles(node);
        else clearWallVertexHandles();
      });
    } else {
      // View Mode: never show CAD Transformer handles; draw crisp Hard-In highlight on overlayLayer
      tr.nodes([]);
      tr.getLayer()?.batchDraw();

      const overlay = getOverlayLayer() || node.getParent();
      const rect = getWorldBounds(node);
      const pad = 5;

      const ring = new Konva.Rect({
        x: rect.x - pad,
        y: rect.y - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
        stroke: '#961B7E',
        strokeWidth: 2,
        cornerRadius: 9,
        fill: 'rgba(150, 27, 126, 0.08)',
        opacity: 1, // Hard-In, zero lag, zero shadowBlur (120fps)
        perfectDrawEnabled: false,
        shadowForStrokeEnabled: false,
        name: 'view-selection-ring',
        listening: false,
      });
      overlay?.add(ring);
      ring.moveToBottom();
      (overlay?.getLayer ? overlay.getLayer() : overlay)?.batchDraw();
    }

    updatePropertiesPanel(node);
    if (onSelectCallback) onSelectCallback(node);
  }

  // Emit selection state AFTER Transformer nodes are updated so #selection-action-bar reads accurate bounds synchronously
  const prevSelected = mapStore.getSelectedNodeId();
  mapStore.setSelectedNodeId(nodeId);
  if (prevSelected === nodeId) {
    emit(EVENTS.SELECTION_CHANGED, nodeId);
  }

  const updateListSelection = (container) => {
    if (!container) return;
    container.querySelectorAll('.fp-explorer__item').forEach((el) => {
      const data = node ? node.getAttr('entityData') || node.getAttr('assetData') || {} : {};
      const hwId = data.assigned_hardware?.[0]?.hardware_id || data.hardware_id || data.id;
      const isSelected =
        (nodeId && el.dataset.id === nodeId) || (hwId && String(el.dataset.hwId) === String(hwId));
      if (isSelected) {
        el.classList.add('selected');
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        el.classList.remove('selected');
      }
    });
  };

  updateListSelection(document.getElementById('layers-body'));
  updateListSelection(document.getElementById('explorer-body'));
}

export function clearSelection(animate = true) {
  selectedNodeId = null;
  clearViewSelectionRings(animate);
  fadeOutFocusHighlights(getOverlayLayer() || getLayerFurniture());
  import('./tools/wall-handles.js').then(({ clearWallVertexHandles }) => clearWallVertexHandles());

  // Clear Transformer nodes BEFORE notifying subscribers so #selection-action-bar hides synchronously
  const tr = getTransformer();
  if (tr) {
    tr.nodes([]);
    tr.getLayer()?.batchDraw();
  }

  const prevSelected = mapStore.getSelectedNodeId();
  mapStore.setSelectedNodeId(null);
  if (prevSelected === null) {
    emit(EVENTS.SELECTION_CHANGED, null);
  }

  updatePropertiesPanel(null);

  ['layers-body', 'explorer-body'].forEach((id) => {
    document
      .getElementById(id)
      ?.querySelectorAll('.fp-explorer__item.selected')
      .forEach((el) => el.classList.remove('selected'));
  });
}

export function getSelectedNodeId() {
  return selectedNodeId;
}
