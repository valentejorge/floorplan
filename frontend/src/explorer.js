/**
 * explorer.js — Object Explorer Panel
 *
 * Syncs a categorized list of all Canvas entities with the Konva stage.
 * Supports visibility toggle, deletion, and select-sync.
 */
import Konva from 'konva';
import {
  getLayerFloor, getLayerArchitecture, getLayerFurniture,
  getTransformer,
} from './engine.js';
import { commitHistory } from './history.js';
import { on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';

let selectedNodeId = null;
let onSelectCallback = null;

// ════════════════════════════════════════════════════════════════════
// Unified Hardware Assignment Pipeline
// ════════════════════════════════════════════════════════════════════

/**
 * Single entry point for assigning an IT hardware asset to a furniture node.
 * Called from both drag-and-drop (main.js) and the properties button (explorer.js).
 *
 * @param {Konva.Group} node - The furniture Konva group node.
 * @param {Object} hardwareData - The hardware object (hardware_id, hardware_name, ip, mac, etc.).
 */
export async function assignHardwareToNode(node, hardwareData) {
  const data = node.getAttr('entityData');
  
  // 1. Initialize structures if missing
  if (!data.assigned_hardware) data.assigned_hardware = [];
  if (!data.layout) data.layout = { table: data.type || 'desk_straight' };
  
  // 2. Prevent duplicate assignment
  const alreadyAssigned = data.assigned_hardware.some(
    hw => String(hw.hardware_id) === String(hardwareData.hardware_id)
  );
  if (alreadyAssigned) {
    console.warn(`[assignHardware] Hardware ${hardwareData.hardware_id} already assigned to ${node.id()}`);
    return;
  }
  
  // 3. Add hardware to the node's state
  data.assigned_hardware.push(hardwareData);
  
  // Auto-set name from host if not custom set
  if (!data.name && hardwareData) {
    data.name = hardwareData.hardware_name || hardwareData.name;
  }
  
  // 4. Auto-set device visual skin if none is set
  if (!data.layout.device || data.layout.device === 'none') {
    data.layout.device = 'desktop_single';
  }
  
  // 5. Full visual re-render
  const { renderAssetContent } = await import('./renderer.js');
  const { skinManager } = await import('./skins.js');
  renderAssetContent(node, data, skinManager);
  node.clearCache();
  node.cache();
  node.getLayer().batchDraw();
  
  // 6. Remove from unmapped catalog
  const { removeAssetFromCatalog } = await import('./assets-catalog.js');
  if (removeAssetFromCatalog) removeAssetFromCatalog(hardwareData.hardware_id);
  
  // 7. Commit to undo/redo history
  commitHistory();
  
  // 8. Refresh the Object Explorer sidebar
  refreshExplorer();
}

const LAYER_CONFIG = [
  { key: 'floor',        label: 'Floor Zones', color: '#9ab8a0', getter: getLayerFloor },
  { key: 'architecture', label: 'Architecture', color: '#7a8a98', getter: getLayerArchitecture },
  { key: 'furniture',    label: 'Furniture',    color: '#c4a882', getter: getLayerFurniture },
];

/**
 * Set a callback for when an explorer item is clicked.
 */
export function onExplorerSelect(cb) {
  onSelectCallback = cb;
}

/**
 * Refresh the explorer panel DOM from current canvas state.
 */
export function refreshExplorer() {
  const body = document.getElementById('explorer-body');
  const layersBody = document.getElementById('layers-body');
  if (!body) return;

  body.innerHTML = '';
  if (layersBody) layersBody.innerHTML = '';
  
  const isEditMode = document.getElementById('main-layout')?.classList.contains('is-editing');
  
  // ALWAYS render mapped IT Assets in explorer-body
  const furnitureLayer = getLayerFurniture();
  if (furnitureLayer) {
    const mappedAssets = [];
    
    furnitureLayer.find('Group').forEach(group => {
      if (group.name() !== 'furniture') return;
      const data = group.getAttr('entityData');
      if (data && data.assigned_hardware && data.assigned_hardware.length > 0) {
        data.assigned_hardware.forEach(hw => {
          mappedAssets.push({
            asset: hw,
            parentGroup: group
          });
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
    } else {
      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';

      mappedAssets.forEach(({ asset, parentGroup }) => {
        const item = document.createElement('div');
        const hwId = typeof asset === 'object' ? (asset.hardware_id || asset.id) : asset;
        item.className = 'fp-explorer__item' + (parentGroup.id() === selectedNodeId ? ' selected' : '');
        item.dataset.hwId = hwId;
        item.dataset.id = parentGroup.id();
        
        const hwName = typeof asset === 'object' ? (asset.hardware_name || 'Unknown') : `ID: ${asset}`;
        const type = typeof asset === 'object' ? (asset.type || 'ASSET') : 'ASSET';
                         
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
          <div style="color:var(--fp-text-muted);font-size:10px;text-transform:uppercase;">${escapeHtml(type)}</div>
        `;
        
        item.addEventListener('click', () => {
          import('./engine.js').then(({ stage, getTransformer }) => {
            const pulse = new Konva.Circle({
              x: parentGroup.x(), y: parentGroup.y(),
              radius: 30, stroke: '#961B7E', strokeWidth: 2, opacity: 1
            });
            furnitureLayer.add(pulse);
            new Konva.Tween({
              node: pulse, duration: 1, radius: 100, opacity: 0,
              onFinish: () => pulse.destroy()
            }).play();
            
            const layout = document.getElementById('main-layout');
            if (layout && layout.classList.contains('is-editing')) {
              const tr = getTransformer();
              tr.nodes([parentGroup]);
              tr.getLayer().batchDraw();
            }
            selectNodeById(parentGroup.id());
          });
        });
        
        list.appendChild(item);
      });
      
      body.appendChild(list);
    }
  }
  
  // EDIT MODE: Render Layers tree in single right dock (.fp-explorer)
  if (isEditMode && layersBody) {
    LAYER_CONFIG.forEach(({ key, label, color, getter }) => {
      const layer = getter();
      if (!layer) return;

      // Extract all children, unpacking sub-groups like wallsLayer/zonesLayer
      const rawNodes = typeof layer.getChildren === 'function' ? layer.getChildren() : [];
      const nodes = [];

      rawNodes.forEach(child => {
        if (!child) return;
        const name = child.name() || '';
        const className = child.className || '';
        if (name === 'transformer' || name === 'gridLayer' || name === 'pulse' || className === 'Transformer') return;

        if (className === 'Group' && (name === 'wallsLayer' || name === 'zonesLayer' || name === 'architectureLayer')) {
          child.getChildren().forEach(sub => {
            if (sub && sub.name() !== 'transformer') nodes.push(sub);
          });
        } else {
          nodes.push(child);
        }
      });

      if (nodes.length === 0) return;

      const catHead = document.createElement('div');
      catHead.className = 'fp-explorer__category';
      catHead.innerHTML = `
        <div class="fp-explorer__category-dot" style="background-color: ${color}"></div>
        ${label}
      `;
      layersBody.appendChild(catHead);

      const list = document.createElement('div');
      nodes.forEach(node => {
        const data = node.getAttr('entityData') || node.getAttr('assetData') || {};
        const id = node.id() || ('node_' + Math.random().toString(36).substr(2, 6));
        
        let displayName = data.name;
        if (!displayName && data.assigned_hardware && data.assigned_hardware.length > 0) {
          displayName = data.assigned_hardware[0].hardware_name || data.assigned_hardware[0].name;
        }
        if (!displayName) {
          if (data.wallType) displayName = `${data.wallType.charAt(0).toUpperCase() + data.wallType.slice(1)} Wall`;
          else if (node.name() === 'furniture') displayName = 'Furniture Desk';
          else if (node.name() === 'door') displayName = 'Door';
          else displayName = label.replace(/s$/, '');
        }

        const item = document.createElement('div');
        item.className = 'fp-explorer__item' + (id === selectedNodeId ? ' selected' : '');
        item.dataset.id = id;
        const isFurniture = node.name() === 'furniture' || data.layer === 'furniture' || !!data.assigned_hardware || !!data.layout;
        
        let actionsHtml = `
          <div class="fp-layer-actions">
            ${isFurniture ? `
            <button class="fp-layer-btn-edit" title="Configure Layout">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </button>
            ` : ''}
            <button class="fp-layer-btn-up" title="Bring Forward">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="18 15 12 9 6 15"></polyline>
              </svg>
            </button>
            <button class="fp-layer-btn-down" title="Send Backward">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            <button class="fp-layer-btn-rename" title="Rename Item">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
            </button>
            <button class="fp-layer-btn-delete" title="Delete Item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>
          </div>
        `;

        item.innerHTML = `
          <div class="fp-explorer__item-icon" style="background-color: ${color}"></div>
          <div class="fp-explorer__item-name" style="flex:1;font-weight:500;">${escapeHtml(displayName)}</div>
          ${actionsHtml}
        `;

        const nameEl = item.querySelector('.fp-explorer__item-name');

        const triggerRename = () => {
          if (!nameEl || nameEl.querySelector('input')) return;
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'fp-layer-name-input';
          input.value = displayName;
          input.style.cssText = `
            width: 100%;
            border: 1px solid var(--fp-primary, #961b7e);
            border-radius: 4px;
            padding: 1px 5px;
            font-size: 11px;
            font-weight: 500;
            outline: none;
            background: #fff;
            color: var(--fp-text, #1e293b);
          `;

          nameEl.innerHTML = '';
          nameEl.appendChild(input);
          input.focus();
          input.select();

          let isSaved = false;
          const save = () => {
            if (isSaved) return;
            isSaved = true;
            const newName = input.value.trim();
            if (newName && newName !== displayName) {
              const entityData = node.getAttr('entityData') || {};
              const assetData = node.getAttr('assetData') || {};
              entityData.name = newName;
              assetData.name = newName;
              node.setAttr('entityData', entityData);
              if (node.getAttr('assetData')) node.setAttr('assetData', assetData);

              node.getLayer()?.batchDraw();
              import('./history.js').then(({ commitHistory }) => commitHistory());
            }
            refreshExplorer();
          };

          const cancel = () => {
            if (isSaved) return;
            isSaved = true;
            nameEl.textContent = displayName;
          };

          input.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') cancel();
          });
          input.addEventListener('blur', save);
        };

        // Double click to rename
        nameEl?.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          triggerRename();
        });

        item.addEventListener('click', (e) => {
          // Delete button clicked
          if (e.target.closest('.fp-layer-btn-delete')) {
            e.stopPropagation();
            node.destroy();
            getTransformer().nodes([]);
            getTransformer().getLayer()?.batchDraw();
            refreshExplorer();
            import('./history.js').then(({ commitHistory }) => commitHistory());
            return;
          }

          // Rename button clicked
          if (e.target.closest('.fp-layer-btn-rename')) {
            e.stopPropagation();
            triggerRename();
            return;
          }

          // Move Layer Up
          if (e.target.closest('.fp-layer-btn-up')) {
            e.stopPropagation();
            node.moveUp();
            node.getLayer()?.batchDraw();
            refreshExplorer();
            import('./history.js').then(({ commitHistory }) => commitHistory());
            return;
          }

          // Move Layer Down
          if (e.target.closest('.fp-layer-btn-down')) {
            e.stopPropagation();
            node.moveDown();
            node.getLayer()?.batchDraw();
            refreshExplorer();
            import('./history.js').then(({ commitHistory }) => commitHistory());
            return;
          }

          // Configure button clicked
          if (e.target.closest('.fp-layer-btn-edit')) {
            e.stopPropagation();
            openAssetMicroEdit(node);
            return;
          }

          // Select node on canvas
          const layout = document.getElementById('main-layout');
          if (layout && layout.classList.contains('is-editing')) {
            import('./engine.js').then(({ getTransformer }) => {
              const tr = getTransformer();
              tr.nodes([node]);
              tr.getLayer().batchDraw();
            });
          }
          selectNodeById(id);
        });

        list.appendChild(item);
      });

      layersBody.appendChild(list);
    });
  }
}

/**
 * Select a node by its Konva id. Updates explorer highlight and transformer.
 */
export function selectNodeById(nodeId) {
  selectedNodeId = nodeId;

  // Find the node across all layers
  let node = null;
  for (const { getter } of LAYER_CONFIG) {
    const layer = getter();
    if (!layer) continue;
    node = layer.findOne('#' + nodeId);
    if (node) break;
  }

  if (node) {
    const entityData = node.getAttr('entityData') || {};
    const assetData = node.getAttr('assetData');
    const tr = getTransformer();
    
    // Disable resizing and hide anchors for furniture, IT assets, and walls
    const isFurniture = entityData.layer === 'furniture';
    const isAsset = !!assetData || entityData.layer === 'assets';
    const isWall = !!entityData.wallType || entityData.name === 'Wall' || entityData.name === 'New Wall';

    if (isFurniture || isAsset || isWall) {
      tr.enabledAnchors([]);
      tr.resizeEnabled(false);
    } else {
      tr.enabledAnchors(['top-left', 'top-center', 'top-right', 'middle-right', 'bottom-right', 'bottom-center', 'bottom-left', 'middle-left']);
      tr.resizeEnabled(true);
    }

    tr.nodes([node]);
    tr.getLayer().batchDraw();
    updateProperties(node);
    if (onSelectCallback) onSelectCallback(node);
  }

  // Highlight item in Layers Tree & Explorer list and scroll into view
  const updateListSelection = (container) => {
    if (!container) return;
    const items = container.querySelectorAll('.fp-explorer__item');
    items.forEach(el => {
      const data = node ? (node.getAttr('entityData') || node.getAttr('assetData') || {}) : {};
      const hwId = data.assigned_hardware?.[0]?.hardware_id || data.hardware_id || data.id;
      const isSelected = (nodeId && el.dataset.id === nodeId) || (hwId && String(el.dataset.hwId) === String(hwId));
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

/**
 * Deprecated selection bar (no-op)
 */
function renderSelectedItemBar() {}

/**
 * Clear selection.
 */
export function clearSelection() {
  selectedNodeId = null;
  getTransformer().nodes([]);
  getTransformer().getLayer()?.batchDraw();
  updateProperties(null);
  const layersBody = document.getElementById('layers-body');
  if (layersBody) {
    layersBody.querySelectorAll('.fp-explorer__item.selected').forEach(el => el.classList.remove('selected'));
  }
  const explorerBody = document.getElementById('explorer-body');
  if (explorerBody) {
    explorerBody.querySelectorAll('.fp-explorer__item.selected').forEach(el => el.classList.remove('selected'));
  }
}

export function getSelectedNodeId() {
  return selectedNodeId;
}

/**
 * Render host details in the bottom properties panel (View Mode).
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

  panel.innerHTML = `
    <div class="fp-properties__title">Details</div>
    <div class="fp-props-container">
      <table class="fp-props-table">
        <tr><th>Hostname:</th><td>${escapeHtml(hostname)}</td></tr>
        <tr><th>Description:</th><td>${escapeHtml(description)}</td></tr>
        <tr><th>User:</th><td>${escapeHtml(user)}</td></tr>
        <tr><th>IP:</th><td>${escapeHtml(ip)}</td></tr>
        <tr><th>MAC:</th><td>${escapeHtml(mac)}</td></tr>
      </table>
      ${systemId ? `
      <div class="fp-props-actions">
        <a href="/ocsreports/index.php?function=computer&head=1&systemid=${encodeURIComponent(systemId)}" target="_blank" rel="noopener noreferrer" class="fp-btn fp-btn--primary fp-btn--sm fp-full-w">
          View in OCS Inventory
        </a>
      </div>` : ''}
    </div>
  `;
}

/**
 * Update the properties panel with node info.
 */
function updateProperties(node) {
  const panel = document.getElementById('properties-panel');
  if (!panel) return;

  if (!node) {
    renderHostDetails(null, panel);
    return;
  }

  const isEditing = document.getElementById('main-layout')?.classList.contains('is-editing');
  const data = node.getAttr('entityData') || node.getAttr('assetData') || {};

  if (!isEditing) {
    // VIEW MODE: Show Host details cleanly without scrolling
    const hw = (data.assigned_hardware && data.assigned_hardware.length > 0)
      ? data.assigned_hardware[0]
      : (data.hardware_id || data.hardware_name || data.ip ? data : null);

    if (hw) {
      renderHostDetails(hw, panel);
    } else {
      const name = data.name || node.id();
      panel.innerHTML = `
        <div class="fp-properties__title">Details</div>
        <div class="fp-props-container">
          <table class="fp-props-table">
            <tr><th>Name:</th><td>${escapeHtml(name)}</td></tr>
            ${data.type ? `<tr><th>Type:</th><td>${escapeHtml(data.type)}</td></tr>` : ''}
          </table>
        </div>
      `;
    }
    return;
  }

  // EDIT MODE: Geometry Grid and Configure Layout button
  const name = data.name || data.hardware_name || node.id();
  const disabledAttr = '';
  let rows = `
    <div class="fp-properties__title">Properties</div>
    <div style="padding:0;">
      <div class="fp-text-label" style="margin-bottom:8px;">Design</div>
      <div class="fp-prop-row" style="margin-bottom:8px;">
        <span class="fp-text-muted">Name</span>
        <span class="fp-text-body">${escapeHtml(name)}</span>
      </div>
      <div class="fp-prop-grid" style="margin-bottom:12px;">
        <div class="fp-input-group">
          <span class="fp-input-prefix">X</span>
          <input type="number" id="prop-x" value="${Math.round(node.x())}" class="fp-input-field" ${disabledAttr} />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">Y</span>
          <input type="number" id="prop-y" value="${Math.round(node.y())}" class="fp-input-field" ${disabledAttr} />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">W</span>
          <input type="number" id="prop-w" value="${Math.round(node.width() * node.scaleX())}" class="fp-input-field" ${disabledAttr} />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">H</span>
          <input type="number" id="prop-h" value="${Math.round(node.height() * node.scaleY())}" class="fp-input-field" ${disabledAttr} />
        </div>
        <div class="fp-input-group" style="grid-column: span 2;">
          <span class="fp-input-prefix">°</span>
          <input type="number" id="prop-r" value="${Math.round(node.rotation())}" class="fp-input-field" ${disabledAttr} />
        </div>
      </div>
    </div>
  `;

  const isEditable = !!node.getAttr('entityData') && node.getAttr('entityData').layer === 'furniture';
  if (isEditable) {
    rows += `
      <div style="margin-top:8px;">
        <button class="fp-btn fp-btn--outline" id="btn-edit-asset-layout" style="width:100%; font-size:11px;">
          Configure Layout
        </button>
      </div>
    `;
  }

  panel.innerHTML = rows;

  const bindInput = (id, prop) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', async (e) => {
      const val = parseFloat(e.target.value);
      if (isNaN(val)) return;
      if (prop === 'w') {
        node.scaleX(val / (node.width() || 1));
      } else if (prop === 'h') {
        node.scaleY(val / (node.height() || 1));
      } else {
        node[prop](val);
      }
      const { requestRender } = await import('./engine.js');
      const { commitHistory } = await import('./history.js');
      requestRender();
      commitHistory();
    });
  };

  bindInput('prop-x', 'x');
  bindInput('prop-y', 'y');
  bindInput('prop-w', 'w');
  bindInput('prop-h', 'h');
  bindInput('prop-r', 'rotation');

  if (isEditable) {
    const btn = document.getElementById('btn-edit-asset-layout');
    if (btn) {
      btn.addEventListener('click', () => {
        openAssetMicroEdit(node);
      });
    }
  }
}

// ════════════════════════════════════════════════════════════════════
// Asset Micro-Edit Mode
// ════════════════════════════════════════════════════════════════════

let currentMicroEditNode = null;
let microEditBackupState = null;

export async function openAssetMicroEdit(node) {
  const modal = document.getElementById('asset-edit-modal');
  if (!modal) return;

  currentMicroEditNode = node;
  mapStore.setMicroEditNode(node);
  
  const data = node.getAttr('entityData');
  if (!data.layout) data.layout = { table: data.type };
  microEditBackupState = JSON.parse(JSON.stringify(data));
  
  // Populate UI
  const layout = data.layout;
  document.getElementById('asset-edit-table').value = layout.table || data.type || 'none';
  document.getElementById('asset-edit-device').value = layout.device || 'none';
  document.getElementById('asset-edit-chair').value = layout.chair || 'none';
  document.getElementById('asset-edit-rotation').value = (layout.rotation || 0).toString();
  
  // Disable selection globally so we don't misclick during edit
  import('./tools.js').then(({ setActiveTool, TOOLS }) => {
    setActiveTool(TOOLS.SELECT);
  });

  // Zoom camera
  const { zoomToNode } = await import('./engine.js');
  zoomToNode(node);
  
  renderAssignedHardware(data);
  modal.style.display = 'flex';
  modal.classList.add('visible');
};

export async function renderAssignedHardware(data) {
  const listEl = document.getElementById('asset-edit-assigned-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  
  const assigned = data.assigned_hardware || [];
  
  if (assigned.length === 0) {
    listEl.innerHTML = '<div style="color:var(--fp-text-muted);font-size:11px;padding:4px 0;">No assets assigned</div>';
  } else {
    assigned.forEach((hw, idx) => {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.alignItems = 'center';
      row.style.padding = '4px 8px';
      row.style.background = 'var(--fp-bg-body)';
      row.style.borderRadius = '4px';
      row.style.fontSize = '11px';
      row.style.border = '1px solid var(--fp-border)';
      
      const nameEl = document.createElement('span');
      nameEl.textContent = typeof hw === 'object' ? (hw.hardware_name || 'Unknown') : `ID: ${hw}`;
      
      const rmBtn = document.createElement('button');
      rmBtn.innerHTML = '&times;';
      rmBtn.style.background = 'none';
      rmBtn.style.border = 'none';
      rmBtn.style.color = '#e53e3e';
      rmBtn.style.cursor = 'pointer';
      rmBtn.style.fontWeight = 'bold';
      
      rmBtn.addEventListener('click', () => {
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

  // Note: the unmapped select dropdown was removed for scalability
}

export function bindExplorerControls() {
  on(EVENTS.ASSET_EDIT_OPEN, (node) => openAssetMicroEdit(node));

  const addBtn = document.getElementById('asset-edit-assign-btn');
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      const btnAssets = document.querySelector('.fp-tool-btn[data-tool="assets"]');
      if (btnAssets) {
        btnAssets.click();
      }
      setTimeout(() => {
        const searchInput = document.getElementById('assets-catalog-search');
        if (searchInput) searchInput.focus();
      }, 100);
    });
  }

  ['asset-edit-table', 'asset-edit-device', 'asset-edit-chair', 'asset-edit-rotation'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', liveUpdateNode);
  });

  document.getElementById('asset-edit-close')?.addEventListener('click', () => {
    document.getElementById('asset-edit-cancel')?.click();
  });

  document.getElementById('asset-edit-cancel')?.addEventListener('click', async () => {
    if (currentMicroEditNode && microEditBackupState) {
      currentMicroEditNode.setAttr('entityData', microEditBackupState);

      currentMicroEditNode.rotation(microEditBackupState.layout?.rotation || 0);
      currentMicroEditNode.clearCache();

      const { renderAssetContent } = await import('./renderer.js');
      const { skinManager } = await import('./skins.js');
      renderAssetContent(currentMicroEditNode, microEditBackupState, skinManager);

      const bbox = currentMicroEditNode.findOne('.edit-bbox');
      if (bbox) bbox.destroy();

      currentMicroEditNode.cache();
      currentMicroEditNode.getLayer()?.batchDraw();
    }

    closeModal();
  });

  document.getElementById('asset-edit-save')?.addEventListener('click', async () => {
    import('./history.js').then(({ commitHistory }) => {
      commitHistory();
    });
    closeModal();
  });
}

async function liveUpdateNode() {
  if (!currentMicroEditNode) return;
  
  let data = currentMicroEditNode.getAttr('entityData');
  
  if (!data.layout) data.layout = {};
  data.layout.table = document.getElementById('asset-edit-table').value;
  data.layout.device = document.getElementById('asset-edit-device').value;
  data.layout.chair = document.getElementById('asset-edit-chair').value;
  data.layout.rotation = parseInt(document.getElementById('asset-edit-rotation').value, 10);
  
  // Update node rotation
  currentMicroEditNode.rotation(data.layout.rotation);
  
  // Clear cache for visual update
  currentMicroEditNode.clearCache();

  const { renderAssetContent } = await import('./renderer.js');
  const { skinManager } = await import('./skins.js');
  
  renderAssetContent(currentMicroEditNode, data, skinManager);

  // If in edit mode, re-draw the bounding box
  let bbox = currentMicroEditNode.findOne('.edit-bbox');
  if (bbox) bbox.destroy();
  
  const rect = currentMicroEditNode.getClientRect({ skipTransform: true });
  bbox = new Konva.Rect({
    x: rect.x - 2,
    y: rect.y - 2,
    width: rect.width + 4,
    height: rect.height + 4,
    stroke: '#63b3ed', // Blue
    strokeWidth: 1.5,
    dash: [4, 4],
    name: 'edit-bbox',
    listening: false
  });
  currentMicroEditNode.add(bbox);

  currentMicroEditNode.cache();
  currentMicroEditNode.getLayer().batchDraw();
}

async function closeModal() {
  const modal = document.getElementById('asset-edit-modal');
  if (modal) {
    modal.classList.remove('visible');
    modal.style.display = 'none';
  }
  if (currentMicroEditNode) {
    let bbox = currentMicroEditNode.findOne('.edit-bbox');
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
  const { zoomOutToSafe } = await import('./engine.js');
  zoomOutToSafe();
}
