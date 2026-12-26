/**
 * panels/layout-config-panel.js — Furniture Layout Configuration & Hardware Assignment Pipeline.
 */
import Konva from 'konva';
import { commitHistory } from '../history.js';
import { on } from '../event-bus.js';
import { mapStore, EVENTS } from '../state/map-store.js';

let currentMicroEditNode = null;
let microEditBackupState = null;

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
    data.layout.device = 'desktop_single';
  }

  const { renderAssetContent } = await import('../renderer.js');
  const { skinManager } = await import('../skins.js');
  renderAssetContent(node, data, skinManager);
  node.clearCache();
  node.cache();
  node.getLayer().batchDraw();

  const { removeAssetFromCatalog } = await import('../assets-catalog.js');
  if (removeAssetFromCatalog) removeAssetFromCatalog(hardwareData.hardware_id);

  commitHistory();
  if (onAfterAssign) onAfterAssign();

  return data;
}

export async function openAssetMicroEdit(node) {
  const modal = document.getElementById('asset-edit-modal');
  if (!modal) return;

  currentMicroEditNode = node;
  mapStore.setMicroEditNode(node);

  const data = node.getAttr('entityData');
  if (!data.layout) data.layout = { table: data.type };
  microEditBackupState = JSON.parse(JSON.stringify(data));

  const layout = data.layout;
  document.getElementById('asset-edit-table').value = layout.table || data.type || 'none';
  document.getElementById('asset-edit-device').value = layout.device || 'none';
  document.getElementById('asset-edit-chair').value = layout.chair || 'none';
  document.getElementById('asset-edit-rotation').value = (layout.rotation || 0).toString();

  const { setActiveTool, TOOLS } = await import('../tools.js');
  setActiveTool(TOOLS.SELECT);

  const { zoomToNode } = await import('../engine.js');
  zoomToNode(node);

  renderAssignedHardware(data);
  modal.style.display = 'flex';
  modal.classList.add('visible');
}

export async function renderAssignedHardware(data) {
  const listEl = document.getElementById('asset-edit-assigned-list');
  if (!listEl) return;
  listEl.innerHTML = '';

  const assigned = data?.assigned_hardware || [];

  if (assigned.length === 0) {
    listEl.innerHTML = '<div style="color:var(--fp-text-muted);font-size:11px;padding:4px 0;">No assets assigned</div>';
    return;
  }

  assigned.forEach((hw, idx) => {
    const row = document.createElement('div');
    row.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;padding:4px 8px;background:var(--fp-bg-body);border-radius:4px;font-size:11px;border:1px solid var(--fp-border);';

    const nameEl = document.createElement('span');
    nameEl.textContent = typeof hw === 'object' ? hw.hardware_name || 'Unknown' : `ID: ${hw}`;

    const rmBtn = document.createElement('button');
    rmBtn.innerHTML = '&times;';
    rmBtn.style.cssText = 'background:none;border:none;color:#e53e3e;cursor:pointer;font-weight:bold;';

    rmBtn.addEventListener('click', () => {
      if (!currentMicroEditNode) return;
      const newData = currentMicroEditNode.getAttr('entityData');
      newData.assigned_hardware.splice(idx, 1);
      renderAssignedHardware(newData);
      liveUpdateNode();
    });

    row.appendChild(nameEl);
    row.appendChild(rmBtn);
    listEl.appendChild(row);
  });
}

async function liveUpdateNode() {
  if (!currentMicroEditNode) return;

  const data = currentMicroEditNode.getAttr('entityData');
  if (!data.layout) data.layout = {};
  data.layout.table = document.getElementById('asset-edit-table').value;
  data.layout.device = document.getElementById('asset-edit-device').value;
  data.layout.chair = document.getElementById('asset-edit-chair').value;
  data.layout.rotation = parseInt(document.getElementById('asset-edit-rotation').value, 10);

  currentMicroEditNode.rotation(data.layout.rotation);
  currentMicroEditNode.clearCache();

  const { renderAssetContent } = await import('../renderer.js');
  const { skinManager } = await import('../skins.js');
  renderAssetContent(currentMicroEditNode, data, skinManager);

  let bbox = currentMicroEditNode.findOne('.edit-bbox');
  if (bbox) bbox.destroy();

  const rect = currentMicroEditNode.getClientRect({ skipTransform: true });
  bbox = new Konva.Rect({
    x: rect.x - 2,
    y: rect.y - 2,
    width: rect.width + 4,
    height: rect.height + 4,
    stroke: '#63b3ed',
    strokeWidth: 1.5,
    dash: [4, 4],
    name: 'edit-bbox',
    listening: false,
  });
  currentMicroEditNode.add(bbox);

  currentMicroEditNode.cache();
  currentMicroEditNode.getLayer().batchDraw();
}

async function closeLayoutModal() {
  const modal = document.getElementById('asset-edit-modal');
  if (modal) {
    modal.classList.remove('visible');
    modal.style.display = 'none';
  }
  if (currentMicroEditNode) {
    const bbox = currentMicroEditNode.findOne('.edit-bbox');
    if (bbox) {
      bbox.destroy();
      currentMicroEditNode.clearCache();
      currentMicroEditNode.cache();
      currentMicroEditNode.getLayer()?.batchDraw();
    }
  }
  currentMicroEditNode = null;
  mapStore.setMicroEditNode(null);
  microEditBackupState = null;

  const { zoomOutToSafe } = await import('../engine.js');
  zoomOutToSafe();
}

export function bindLayoutConfigControls() {
  on(EVENTS.ASSET_EDIT_OPEN, (node) => openAssetMicroEdit(node));

  document.getElementById('asset-edit-assign-btn')?.addEventListener('click', async () => {
    const modal = document.getElementById('asset-edit-modal');
    if (modal) {
      modal.classList.remove('visible');
      modal.style.display = 'none';
    }
    const { setActiveEditTab } = await import('../toolbar.js');
    setActiveEditTab('assets');
    setTimeout(() => document.getElementById('assets-catalog-search')?.focus(), 100);
  });

  ['asset-edit-table', 'asset-edit-device', 'asset-edit-chair', 'asset-edit-rotation'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', liveUpdateNode);
  });

  document.getElementById('asset-edit-close')?.addEventListener('click', () => {
    document.getElementById('asset-edit-cancel')?.click();
  });

  document.getElementById('asset-edit-cancel')?.addEventListener('click', async () => {
    if (currentMicroEditNode && microEditBackupState) {
      currentMicroEditNode.setAttr('entityData', microEditBackupState);
      currentMicroEditNode.rotation(microEditBackupState.layout?.rotation || 0);
      currentMicroEditNode.clearCache();

      const { renderAssetContent } = await import('../renderer.js');
      const { skinManager } = await import('../skins.js');
      renderAssetContent(currentMicroEditNode, microEditBackupState, skinManager);

      const bbox = currentMicroEditNode.findOne('.edit-bbox');
      if (bbox) bbox.destroy();

      currentMicroEditNode.cache();
      currentMicroEditNode.getLayer()?.batchDraw();
    }
    closeLayoutModal();
  });

  document.getElementById('asset-edit-save')?.addEventListener('click', () => {
    commitHistory();
    closeLayoutModal();
  });
}
