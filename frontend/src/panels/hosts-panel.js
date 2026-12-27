/**
 * panels/hosts-panel.js — View-mode IT Hosts list and host details inspector.
 */
import { getLayerFurniture, getOverlayLayer, getTransformer } from '../engine.js';
import { escapeHtml } from '../utils/dom.js';
import {
  computeInventoryHealth,
  formatTimestampDisplay,
  toggleExactTimestampMode,
  syncTimestampToggleElements,
} from '../utils/inventory-health.js';
import { highlightFocusNode } from '../utils/focus-highlight.js';

/**
 * Renders host details in the bottom properties panel (View Mode).
 */
export function renderHostDetails(hw, panel) {
  if (!panel) panel = document.getElementById('properties-panel');
  if (!panel) return;

  if (!hw) {
    panel.classList.add('is-hidden');
    panel.style.display = 'none';
    panel.innerHTML = '';
    return;
  }

  panel.classList.remove('is-hidden');
  panel.style.display = 'block';

  const hostname = hw.hardware_name || hw.name || hw.hostname || 'Unknown';
  const description = hw.description || hw.meta?.description || hw.osname || 'N/A';
  const user = hw.user || hw.username || hw.workgroup || 'N/A';
  const ip = hw.ip || hw.ipaddr || 'N/A';
  const mac = hw.mac || 'N/A';
  const systemId = hw.hardware_id || hw.id || '';
  const lastComeRaw = hw.last_come_iso || hw.last_come || '';
  const health = computeInventoryHealth(lastComeRaw);
  const contactDisplay = formatTimestampDisplay(lastComeRaw);
  const lastInventory = hw.last_date ? String(hw.last_date).split(' ')[0] : 'N/A';

  panel.innerHTML = `
    <div class="fp-properties__title">Details</div>
    <div class="fp-props-container">
      <table class="fp-props-table">
        <tr>
          <th>Status:</th>
          <td>
            <span style="display:inline-flex;align-items:center;gap:5px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:600;background:${health.badgeBg};color:${health.badgeText};">
              <span style="width:6px;height:6px;border-radius:50%;background:${health.color};display:inline-block;"></span>
              ${escapeHtml(health.label)}
            </span>
          </td>
        </tr>
        <tr><th>Hostname:</th><td>${escapeHtml(hostname)}</td></tr>
        <tr><th>Description:</th><td>${escapeHtml(description)}</td></tr>
        <tr><th>User:</th><td>${escapeHtml(user)}</td></tr>
        <tr><th>IP:</th><td>${escapeHtml(ip)}</td></tr>
        <tr><th>MAC:</th><td>${escapeHtml(mac)}</td></tr>
        <tr><th>Last Contact:</th><td>${
          contactDisplay.isValid
            ? `<button type="button" class="fp-time-toggle" data-ts="${escapeHtml(lastComeRaw)}" title="${escapeHtml(contactDisplay.tooltip)}">${escapeHtml(contactDisplay.label)}</button>`
            : escapeHtml(health.relativeTime)
        }</td></tr>
        <tr><th>Last Inventory:</th><td>${escapeHtml(lastInventory)}</td></tr>
      </table>
      ${
        systemId
          ? `
      <div class="fp-props-actions">
        <a href="/ocsreports/index.php?function=computer&head=1&systemid=${encodeURIComponent(systemId)}" class="fp-btn fp-btn--primary fp-btn--sm fp-full-w">
          <span>View in OCS Inventory</span>
          <svg class="fp-btn-external-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="7" y1="17" x2="17" y2="7"></line>
            <polyline points="7 7 17 7 17 17"></polyline>
          </svg>
        </a>
      </div>`
          : ''
      }
    </div>
  `;

  const timeToggleBtn = panel.querySelector('.fp-time-toggle');
  timeToggleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleExactTimestampMode();
    syncTimestampToggleElements(document);
  });
}

/**
 * Renders the mapped IT hosts list inside `#explorer-body`.
 */
export function renderHostsList(body, { selectedNodeId, onSelectNode }) {
  if (!body) return;
  body.innerHTML = '';

  const furnitureLayer = getLayerFurniture();
  if (!furnitureLayer) return;

  const mappedAssets = [];
  furnitureLayer.find('Group').forEach((group) => {
    if (group.name() !== 'furniture') return;
    const data = group.getAttr('entityData');
    if (data && data.assigned_hardware && data.assigned_hardware.length > 0) {
      data.assigned_hardware.forEach((hw) => {
        mappedAssets.push({ asset: hw, parentGroup: group });
      });
    }
  });

  if (mappedAssets.length === 0) {
    const empty = document.createElement('div');
    empty.style.padding = '16px';
    empty.style.textAlign = 'center';
    empty.style.color = 'var(--fp-text-muted)';
    empty.style.fontSize = '12px';
    empty.textContent = 'No mapped assets.';
    body.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.style.display = 'flex';
  list.style.flexDirection = 'column';

  mappedAssets.forEach(({ asset, parentGroup }) => {
    const item = document.createElement('div');
    const hwId = typeof asset === 'object' ? asset.hardware_id || asset.id : asset;
    item.className = 'fp-explorer__item' + (parentGroup.id() === selectedNodeId ? ' selected' : '');
    item.dataset.hwId = hwId;
    item.dataset.id = parentGroup.id();

    const hwName = typeof asset === 'object' ? asset.hardware_name || 'Unknown' : `ID: ${asset}`;
    const health = computeInventoryHealth(
      typeof asset === 'object' ? asset.last_come_iso || asset.last_come : null
    );

    item.innerHTML = `
      <div class="fp-explorer__item-icon" style="display:flex;align-items:center;margin-right:6px;color:var(--fp-primary,#961b7e);">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
          <line x1="8" y1="21" x2="16" y2="21"></line>
          <line x1="12" y1="17" x2="12" y2="21"></line>
        </svg>
      </div>
      <div class="fp-explorer__item-name" style="flex:1;">
        <div style="font-weight:600;font-size:11px;">${escapeHtml(hwName)}</div>
      </div>
      <span title="${escapeHtml(health.label)} · Last contact: ${escapeHtml(health.relativeTime)}" style="width:7px;height:7px;border-radius:50%;background:${health.color};flex-shrink:0;"></span>
    `;

    item.addEventListener('click', () => {
      const layout = document.getElementById('main-layout');
      if (layout && layout.classList.contains('is-editing')) {
        const tr = getTransformer();
        tr.nodes([parentGroup]);
        tr.getLayer().batchDraw();
      }
      onSelectNode(parentGroup.id());
      highlightFocusNode(parentGroup, getOverlayLayer() || furnitureLayer);
    });

    list.appendChild(item);
  });

  body.appendChild(list);
}
