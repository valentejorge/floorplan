/**
 * panels/layout-config-panel.js — Hardware Assignment & Workstation Composition helpers.
 *
 * All workstation device/chair configuration and OCS asset assignment/unassignment
 * now lives directly inside the contextual Edit Inspector (properties-panel.js)
 * with instant live updates and native Ctrl+Z Undo — no hidden modals or forced zoom.
 */
import { commitHistory } from '../history.js';

/**
 * Re-renders a furniture Konva.Group after layout or hardware metadata changes.
 */
async function rerenderFurnitureNode(node, data) {
  const { renderAssetContent } = await import('../renderer.js');
  const { skinManager } = await import('../skins.js');
  node.clearCache();
  renderAssetContent(node, data, skinManager);
  node.getLayer()?.batchDraw();
}

/**
 * Single entry point for assigning an IT hardware asset to a furniture node.
 */
export async function assignHardwareToNode(node, hardwareData, { onAfterAssign } = {}) {
  const data = node.getAttr('entityData');
  if (!data) return null;

  if (!data.assigned_hardware) data.assigned_hardware = [];
  if (!data.layout) data.layout = { table: data.type || 'desk_straight' };

  const alreadyAssigned = data.assigned_hardware.some(
    (hw) => String(hw.hardware_id) === String(hardwareData.hardware_id)
  );
  if (alreadyAssigned) {
    console.warn(`[assignHardware] Hardware ${hardwareData.hardware_id} already assigned to ${node.id()}`);
    return data;
  }

  data.assigned_hardware.push(hardwareData);

  if (!data.name && hardwareData) {
    data.name = hardwareData.hardware_name || hardwareData.name;
  }

  if (!data.layout.device || data.layout.device === 'none') {
    const type = data.layout.table || data.type;
    if (['desk_straight', 'desk_small', 'desk_l', 'desk_round', 'reception_counter'].includes(type)) {
      data.layout.device = 'desktop_single';
    }
  }

  await rerenderFurnitureNode(node, data);

  const { removeAssetFromCatalog } = await import('../assets-catalog.js');
  if (removeAssetFromCatalog) removeAssetFromCatalog(hardwareData.hardware_id);

  commitHistory();
  if (onAfterAssign) onAfterAssign();

  return data;
}

/**
 * Unassigns an OCS hardware asset by `hardwareId` from a furniture node and
 * refreshes both the canvas node and the unmapped Assets catalog.
 */
export async function unassignHardwareFromNode(node, hardwareId, { onAfterChange } = {}) {
  const data = node?.getAttr('entityData');
  if (!data || !Array.isArray(data.assigned_hardware)) return null;

  const removed = data.assigned_hardware.find(
    (hw) => String(hw.hardware_id ?? hw.id ?? hw) === String(hardwareId)
  );
  if (!removed) return data;

  data.assigned_hardware = data.assigned_hardware.filter(
    (hw) => String(hw.hardware_id ?? hw.id ?? hw) !== String(hardwareId)
  );

  node.setAttr('entityData', data);
  await rerenderFurnitureNode(node, data);

  const { returnAssetToCatalog } = await import('../assets-catalog.js');
  if (returnAssetToCatalog) returnAssetToCatalog(removed);

  commitHistory();
  if (onAfterChange) onAfterChange();

  return data;
}

/**
 * Updates workstation sub-parts (`device` and/or `chair`) live on a desk node
 * and records an Undo snapshot.
 */
export async function updateWorkstationLayout(node, patch, { onAfterChange } = {}) {
  const data = node?.getAttr('entityData');
  if (!data) return null;

  const baseTable = data.layout?.table || data.type || 'desk_straight';
  data.layout = {
    table: baseTable,
    device: data.layout?.device || 'none',
    chair: data.layout?.chair || 'none',
    rotation: data.layout?.rotation ?? Math.round(node.rotation?.() || 0),
    ...patch,
  };

  node.setAttr('entityData', data);
  await rerenderFurnitureNode(node, data);

  commitHistory();
  if (onAfterChange) onAfterChange();

  return data;
}
