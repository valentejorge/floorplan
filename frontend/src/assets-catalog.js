import { api } from './api.js';
import { notify } from './notify.js';
import { mapStore } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import { computeInventoryHealth } from './utils/inventory-health.js';
import { startCatalogDrag, clearCatalogDrag } from './tools/drag-preview.js';

let unmappedAssets = [];
let hasLoadedOnce = false;

export async function loadAndRenderAssetsCatalog(forceRefresh = false) {
  const body = document.getElementById('assets-catalog-body');
  const searchVal = document.getElementById('assets-catalog-search')?.value?.toLowerCase() || '';

  if (body && (!hasLoadedOnce || forceRefresh)) {
    body.innerHTML =
      '<div style="padding:16px;text-align:center;color:var(--fp-text-muted);font-size:12px;">Fetching assets...</div>';
  }

  try {
    unmappedAssets = await fetchUnmappedAssets(forceRefresh);
    renderAssetsCatalog(searchVal);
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

    const health = computeInventoryHealth(asset.last_come);
    const dotColor = health.color;

    item.innerHTML = `
      <div class="fp-explorer__item-icon" title="${escapeHtml(health.label)} · ${escapeHtml(health.relativeTime)}" style="background-color:${dotColor}; width:8px; height:8px; border-radius:50%; box-shadow:0 0 6px ${dotColor}66;"></div>
      <div class="fp-explorer__item-name" style="flex:1;">
        <div style="font-weight:600;font-size:11px;">${escapeHtml(asset.hardware_name || 'Unknown')}</div>
        <div style="color:var(--fp-text-muted);font-size:10px;">${escapeHtml(asset.ip || 'No IP')}</div>
      </div>
      <div style="color:var(--fp-text-muted);font-size:10px;text-transform:uppercase;">${escapeHtml(asset.type || 'ASSET')}</div>
    `;

    item.addEventListener('click', async () => {
      const targetNode = mapStore.getMicroEditNode();
      if (targetNode) {
        const { assignHardwareToNode, renderAssignedHardware } = await import('./explorer.js');
        const updatedData = await assignHardwareToNode(targetNode, asset);

        if (renderAssignedHardware) {
          renderAssignedHardware(updatedData);
        }

        if (updatedData.layout?.device) {
          const deviceSelect = document.getElementById('asset-edit-device');
          if (deviceSelect) deviceSelect.value = updatedData.layout.device;
        }

        notify(`${asset.hardware_name || 'Asset'} assigned successfully!`, 'success');
      } else {
        notify('Drag and drop the computer onto a Desk or Rack in the map.', 'info');
      }
    });

    item.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/json', JSON.stringify({ source: 'assets-catalog', asset }));
      e.dataTransfer.effectAllowed = 'copy';
      startCatalogDrag({ kind: 'asset', asset }, e.dataTransfer);
    });
    item.addEventListener('dragend', () => {
      clearCatalogDrag();
    });

    list.appendChild(item);
  });

  body.appendChild(list);
}

export function removeAssetFromCatalog(hardwareId) {
  unmappedAssets = unmappedAssets.filter((a) => a.hardware_id !== hardwareId);
  renderAssetsCatalog(document.getElementById('assets-catalog-search')?.value || '');
}

export function getUnmappedAssetsList() {
  return unmappedAssets;
}

export async function fetchUnmappedAssets(forceRefresh = false) {
  if (!hasLoadedOnce || forceRefresh) {
    try {
      const res = await api('get_unmapped_assets.php');
      if (res && Array.isArray(res.data)) {
        unmappedAssets = res.data;
        hasLoadedOnce = true;
      }
    } catch (e) {
      console.error('Failed to fetch unmapped assets', e);
      throw e;
    }
  }
  return unmappedAssets;
}
