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
import { mapStore } from './state/map-store.js';
import { renderHostDetails, renderHostsList } from './panels/hosts-panel.js';
import { renderLayersTree } from './panels/layers-panel.js';
import { updatePropertiesPanel } from './panels/properties-panel.js';
import {
  assignHardwareToNode as assignHardwareCore,
  openAssetMicroEdit,
  renderAssignedHardware,
  bindLayoutConfigControls,
} from './panels/layout-config-panel.js';
import { fadeOutFocusHighlights } from './utils/focus-highlight.js';

export { renderHostDetails, openAssetMicroEdit, renderAssignedHardware };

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
  bindLayoutConfigControls();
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
      onOpenLayoutConfig: openAssetMicroEdit,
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

  // Silky exponential Release (280ms StrongEaseOut)
  rings.forEach((ring) => {
    ring.name('view-selection-ring-fading');
    if (ring.getStage()) {
      new Konva.Tween({
        node: ring,
        duration: 0.28,
        opacity: 0,
        scaleX: 1.02,
        scaleY: 1.02,
        easing: Konva.Easings.StrongEaseOut,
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
  mapStore.setSelectedNodeId(nodeId);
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
      import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
      import('./tools/wall-handles.js').then(({ renderWallVertexHandles, clearWallVertexHandles }) => {
        if (isWall && !isLocked) renderWallVertexHandles(node);
        else clearWallVertexHandles();
      });
    } else {
      // View Mode: never show CAD Transformer handles; show a clean highlight ring on overlayLayer
      tr.nodes([]);
      tr.getLayer()?.batchDraw();

      const overlay = getOverlayLayer() || node.getParent();
      const localRect = node.getClientRect({ skipShadow: true, relativeTo: overlay });
      const pad = 5;
      const w = localRect.width + pad * 2;
      const h = localRect.height + pad * 2;
      const cx = localRect.x + localRect.width / 2;
      const cy = localRect.y + localRect.height / 2;

      const ring = new Konva.Rect({
        x: cx,
        y: cy,
        offsetX: w / 2,
        offsetY: h / 2,
        width: w,
        height: h,
        stroke: '#961B7E',
        strokeWidth: 2,
        cornerRadius: 9,
        fill: 'rgba(150, 27, 126, 0.08)',
        shadowColor: '#961B7E',
        shadowBlur: 10,
        shadowOpacity: 0.2,
        opacity: 0,
        scaleX: 1.04,
        scaleY: 1.04,
        name: 'view-selection-ring',
        listening: false,
      });
      overlay?.add(ring);
      ring.moveToBottom();
      (overlay?.getLayer ? overlay.getLayer() : overlay)?.batchDraw();

      // Instant-feel ADSR Attack (55ms StrongEaseOut)
      if (ring.getStage()) {
        new Konva.Tween({
          node: ring,
          duration: 0.055,
          opacity: 1,
          scaleX: 1,
          scaleY: 1,
          easing: Konva.Easings.StrongEaseOut,
        }).play();
      } else {
        ring.opacity(1);
        ring.scale({ x: 1, y: 1 });
      }
    }

    updatePropertiesPanel(node, { onOpenLayoutConfig: openAssetMicroEdit });
    if (onSelectCallback) onSelectCallback(node);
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

export function clearSelection() {
  selectedNodeId = null;
  mapStore.setSelectedNodeId(null);
  clearViewSelectionRings(true);
  fadeOutFocusHighlights(getOverlayLayer() || getLayerFurniture());
  import('./tools/wall-handles.js').then(({ clearWallVertexHandles }) => clearWallVertexHandles());
  getTransformer().nodes([]);
  getTransformer().getLayer()?.batchDraw();
  updatePropertiesPanel(null, { onOpenLayoutConfig: openAssetMicroEdit });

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
