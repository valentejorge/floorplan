import { api } from './api.js';
import { notify } from './notify.js';
import { on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { getLayerFurniture } from './engine.js';
import { escapeHtml } from './utils/dom.js';
import { computeInventoryHealth } from './utils/inventory-health.js';
import { startCatalogDrag, clearCatalogDrag } from './tools/drag-preview.js';
import { IT_CAPABLE_TYPES, updatePropertiesPanel } from './panels/properties-panel.js';

let serverUnmappedAssets = [];
let unmappedAssets = [];
let hasLoadedOnce = false;

/**
 * Hardware objects known during the active edit session (originally mapped in this room,
 * unassigned from a desk, or dragged from the catalog) indexed by String(hardware_id).
 * Allows instant desk-to-desk swapping without saving in between.
 */
const sessionHardwarePool = new Map();
/** MRU list of String(hardware_id) explicitly unassigned in the current session. */
let sessionReleasedOrder = [];

function normalizeHardwareAsset(hw) {
  if (!hw || typeof hw !== 'object') return null;
  const hwId = hw.hardware_id ?? hw.id;
  if (hwId === undefined || hwId === null || hwId === '') return null;
  return {
    ...hw,
    hardware_id: hwId,
    hardware_name: hw.hardware_name || hw.name || `Host #${hwId}`,
    type: hw.type || 'ASSET',
  };
}

/**
 * Collects the Set of String(hardware_id) currently assigned to any furniture node
 * on the live Konva canvas.
 */
export function getLiveMappedHardwareIds() {
  const mappedIds = new Set();
  const layer = getLayerFurniture?.();
  if (!layer || typeof layer.getChildren !== 'function') return mappedIds;

  layer.getChildren().forEach((child) => {
    const data = child.getAttr?.('entityData');
    if (!data || !Array.isArray(data.assigned_hardware)) return;
    data.assigned_hardware.forEach((hw) => {
      const id = hw?.hardware_id ?? hw?.id ?? (typeof hw === 'string' || typeof hw === 'number' ? hw : null);
      if (id !== undefined && id !== null && id !== '') {
        mappedIds.add(String(id));
      }
    });
  });

  return mappedIds;
}

/**
 * Pure reconciliation of server unmapped assets + live session pool against
 * the current canvas assignments.
 *
 * - Assets unassigned (or on deleted desks) during an unsaved Edit session immediately
 *   become available in the Assets catalog, prioritized at the top in MRU order.
 * - Assets assigned during an unsaved Edit session are immediately excluded even if
 *   `get_unmapped_assets.php` is re-fetched before Save.
 */
export function reconcileUnmappedAssets({
  serverAssets = [],
  sessionPool = new Map(),
  liveMappedIds = new Set(),
  releasedOrder = [],
} = {}) {
  const merged = new Map();

  for (const raw of serverAssets) {
    const norm = normalizeHardwareAsset(raw);
    if (!norm) continue;
    const key = String(norm.hardware_id);
    if (!liveMappedIds.has(key)) {
      merged.set(key, norm);
    }
  }

  for (const [key, raw] of sessionPool.entries()) {
    if (liveMappedIds.has(key)) continue;
    const norm = normalizeHardwareAsset(raw);
    if (!norm) continue;
    const existing = merged.get(key);
    merged.set(key, existing ? { ...existing, ...norm } : norm);
  }

  const releasedRank = new Map();
  releasedOrder.forEach((id, idx) => releasedRank.set(String(id), idx));

  const result = Array.from(merged.entries()).map(([key, asset]) => ({
    ...asset,
    _sessionReleased: releasedRank.has(key),
    _releasedRank: releasedRank.has(key) ? releasedRank.get(key) : Number.MAX_SAFE_INTEGER,
  }));

  result.sort((a, b) => {
    if (a._releasedRank !== b._releasedRank) {
      return a._releasedRank - b._releasedRank;
    }
    return String(a.hardware_name || '').localeCompare(String(b.hardware_name || ''));
  });

  return result;
}

function seedSessionHardwarePoolFromCanvas() {
  const layer = getLayerFurniture?.();
  if (layer && typeof layer.getChildren === 'function') {
    layer.getChildren().forEach((child) => {
      const data = child.getAttr?.('entityData');
      if (!data || !Array.isArray(data.assigned_hardware)) return;
      data.assigned_hardware.forEach((hw) => {
        const norm = normalizeHardwareAsset(hw);
        if (norm) sessionHardwarePool.set(String(norm.hardware_id), norm);
      });
    });
  }

  (mapStore.getAssets?.() || []).forEach((hw) => {
    const norm = normalizeHardwareAsset(hw);
    if (norm && !sessionHardwarePool.has(String(norm.hardware_id))) {
      sessionHardwarePool.set(String(norm.hardware_id), norm);
    }
  });
}

export function syncAssetsCatalogWithCanvas() {
  const liveMappedIds = getLiveMappedHardwareIds();
  // Clean up releasedOrder entries that were re-assigned onto a desk
  sessionReleasedOrder = sessionReleasedOrder.filter((id) => !liveMappedIds.has(String(id)));

  unmappedAssets = reconcileUnmappedAssets({
    serverAssets: serverUnmappedAssets,
    sessionPool: sessionHardwarePool,
    liveMappedIds,
    releasedOrder: sessionReleasedOrder,
  });

  renderAssetsCatalog(document.getElementById('assets-catalog-search')?.value?.toLowerCase() || '');
  return unmappedAssets;
}

export function returnAssetToCatalog(hardwareData) {
  const norm = normalizeHardwareAsset(hardwareData);
  if (!norm) return;
  const key = String(norm.hardware_id);
  sessionHardwarePool.set(key, norm);
  sessionReleasedOrder = [key, ...sessionReleasedOrder.filter((id) => id !== key)];
  syncAssetsCatalogWithCanvas();
}

export function removeAssetFromCatalog(hardwareId) {
  const key = String(hardwareId);
  const existing = unmappedAssets.find((a) => String(a.hardware_id) === key);
  if (existing) {
    sessionHardwarePool.set(key, normalizeHardwareAsset(existing));
  }
  sessionReleasedOrder = sessionReleasedOrder.filter((id) => id !== key);
  syncAssetsCatalogWithCanvas();
}

export function invalidateAssetsCatalog() {
  sessionHardwarePool.clear();
  sessionReleasedOrder = [];
  hasLoadedOnce = false;
  serverUnmappedAssets = [];
  unmappedAssets = [];
}

function resolveSelectedItTargetNode() {
  const microNode = mapStore.getMicroEditNode?.();
  if (microNode) return microNode;

  const selectedId = mapStore.getSelectedNodeId?.();
  if (!selectedId) return null;

  const layer = getLayerFurniture?.();
  if (!layer || typeof layer.findOne !== 'function') return null;

  const node = layer.findOne(`#${selectedId}`);
  if (!node) return null;

  const data = node.getAttr?.('entityData') || {};
  const itemType = data.layout?.table || data.type || node.getAttr?.('entityType') || '';
  const hasAssigned = Array.isArray(data.assigned_hardware) && data.assigned_hardware.length > 0;

  if (IT_CAPABLE_TYPES.has(itemType) || hasAssigned) {
    return node;
  }
  return null;
}

export async function loadAndRenderAssetsCatalog(forceRefresh = false) {
  const body = document.getElementById('assets-catalog-body');

  if (body && (!hasLoadedOnce || forceRefresh)) {
    body.innerHTML =
      '<div style="padding:16px;text-align:center;color:var(--fp-text-muted);font-size:12px;">Fetching assets...</div>';
  }

  try {
    await fetchUnmappedAssets(forceRefresh);
    seedSessionHardwarePoolFromCanvas();
    syncAssetsCatalogWithCanvas();
  } catch (_err) {
    if (body) {
      body.innerHTML =
        '<div style="padding:16px;text-align:center;color:#e53e3e;font-size:12px;">Error loading assets.</div>';
    }
  }
}

export function initAssetsCatalog() {
  const panel = document.getElementById('assets-catalog-panel');
  const searchInput = document.getElementById('assets-catalog-search');
  const assetsTabBtn = document.querySelector('#edit-dock-tabs .fp-edit-tab[data-tab="assets"]');

  if (!panel) return;

  assetsTabBtn?.addEventListener('click', () => {
    loadAndRenderAssetsCatalog(true);
  });

  searchInput?.addEventListener('input', (e) => {
    renderAssetsCatalog(e.target.value.toLowerCase());
  });

  on(EVENTS.MODE_CHANGED, (isEditing) => {
    if (isEditing) {
      sessionHardwarePool.clear();
      sessionReleasedOrder = [];
      seedSessionHardwarePoolFromCanvas();
      syncAssetsCatalogWithCanvas();
    } else {
      sessionHardwarePool.clear();
      sessionReleasedOrder = [];
    }
  });

  on(EVENTS.ROOM_LOADED, () => {
    if (!mapStore.isEditMode()) {
      sessionHardwarePool.clear();
      sessionReleasedOrder = [];
    }
  });

  on(EVENTS.HISTORY_CHANGED, () => {
    if (mapStore.isEditMode()) {
      syncAssetsCatalogWithCanvas();
    }
  });
}

export function renderAssetsCatalog(filter = '') {
  const body = document.getElementById('assets-catalog-body');
  if (!body) return;

  body.innerHTML = '';

  const filtered = unmappedAssets.filter((a) => {
    if (!filter) return true;
    const nameMatch = a.hardware_name && a.hardware_name.toLowerCase().includes(filter);
    const ipMatch = a.ip && a.ip.toLowerCase().includes(filter);
    const macMatch = a.mac && a.mac.toLowerCase().includes(filter);
    const userMatch = (a.username || a.user) && (a.username || a.user).toLowerCase().includes(filter);
    return nameMatch || ipMatch || macMatch || userMatch;
  });

  if (filtered.length === 0) {
    body.innerHTML =
      '<div style="padding:16px;text-align:center;color:var(--fp-text-muted);font-size:12px;">No unmapped assets found.</div>';
    return;
  }

  const list = document.createElement('div');
  list.style.display = 'flex';
  list.style.flexDirection = 'column';

  filtered.forEach((asset) => {
    const item = document.createElement('div');
    item.className = 'fp-explorer__item';
    item.style.cursor = 'grab';
    item.draggable = true;
    item.dataset.hwId = String(asset.hardware_id);

    const health = computeInventoryHealth(asset.last_come_iso || asset.last_come);
    const dotColor = health.color;
    const rightBadge = asset._sessionReleased
      ? '<span class="fp-asset-session-badge" title="Unassigned in this edit session">Unassigned</span>'
      : `<div style="color:var(--fp-text-muted);font-size:10px;text-transform:uppercase;">${escapeHtml(asset.type || 'ASSET')}</div>`;

    item.innerHTML = `
      <div class="fp-explorer__item-icon" title="${escapeHtml(health.label)} · ${escapeHtml(health.relativeTime)}" style="background-color:${dotColor}; width:8px; height:8px; border-radius:50%; box-shadow:0 0 6px ${dotColor}66;"></div>
      <div class="fp-explorer__item-name" style="flex:1;">
        <div style="font-weight:600;font-size:11px;">${escapeHtml(asset.hardware_name || 'Unknown')}</div>
        <div style="color:var(--fp-text-muted);font-size:10px;">${escapeHtml(asset.ip || 'No IP')}</div>
      </div>
      ${rightBadge}
    `;

    item.addEventListener('click', async () => {
      const targetNode = resolveSelectedItTargetNode();
      if (targetNode) {
        const { assignHardwareToNode } = await import('./explorer.js');
        const cleanAsset = { ...asset };
        delete cleanAsset._sessionReleased;
        delete cleanAsset._releasedRank;
        await assignHardwareToNode(targetNode, cleanAsset);
        updatePropertiesPanel(targetNode);
        const deskName = targetNode.getAttr?.('entityData')?.name || 'selected item';
        notify(`${cleanAsset.hardware_name || 'Asset'} assigned to ${deskName}!`, 'success');
      } else {
        notify('Select a Desk or Rack first, or drag & drop this asset onto one.', 'info');
      }
    });

    item.addEventListener('dragstart', (e) => {
      const cleanAsset = { ...asset };
      delete cleanAsset._sessionReleased;
      delete cleanAsset._releasedRank;
      e.dataTransfer.setData('application/json', JSON.stringify({ source: 'assets-catalog', asset: cleanAsset }));
      e.dataTransfer.effectAllowed = 'copy';
      startCatalogDrag({ kind: 'asset', asset: cleanAsset }, e.dataTransfer);
    });
    item.addEventListener('dragend', () => {
      clearCatalogDrag();
    });

    list.appendChild(item);
  });

  body.appendChild(list);
}

export function getUnmappedAssetsList() {
  return unmappedAssets;
}

export async function fetchUnmappedAssets(forceRefresh = false) {
  if (!hasLoadedOnce || forceRefresh) {
    try {
      const res = await api('get_unmapped_assets.php');
      if (res && Array.isArray(res.data)) {
        serverUnmappedAssets = res.data;
        hasLoadedOnce = true;
      }
    } catch (e) {
      console.error('Failed to fetch unmapped assets', e);
      throw e;
    }
  }
  return serverUnmappedAssets;
}
