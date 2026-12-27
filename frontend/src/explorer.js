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

function clearViewSelectionRings() {
  const layer = getLayerFurniture();
  if (!layer) return;
  layer.find('.view-selection-ring').forEach((r) => r.destroy());
  layer.getLayer()?.batchDraw();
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
      // View Mode: never show CAD Transformer handles; show a clean highlight ring instead
      tr.nodes([]);
      tr.getLayer()?.batchDraw();

      const localRect = node.getClientRect({ skipShadow: true, relativeTo: node.getParent() });
      const ring = new Konva.Rect({
        x: localRect.x - 5,
        y: localRect.y - 5,
        width: localRect.width + 10,
        height: localRect.height + 10,
        stroke: '#961B7E',
        strokeWidth: 2,
        cornerRadius: 8,
        fill: 'rgba(150, 27, 126, 0.06)',
        name: 'view-selection-ring',
        listening: false,
      });
      node.getParent()?.add(ring);
      ring.moveToBottom();
      node.getLayer()?.batchDraw();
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
  clearViewSelectionRings();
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
