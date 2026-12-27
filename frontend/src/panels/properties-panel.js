/**
 * panels/properties-panel.js — Contextual Inspector for View Mode & Pro Edit Mode.
 *
 * Single source of truth for editing any selected floorplan entity:
 * - Common: inline Name, X/Y/W/H geometry
 * - Floor Zones: color swatches + opacity slider
 * - Walls: Exterior / Interior / Glass style switcher
 * - Furniture: Quick Rotate (0°/90°/180°/270°)
 *   - Workstations (desks/counters): inline Device & Chair selectors (live + Undo)
 *   - IT-capable furniture (desks/racks/printers/etc.): inline OCS host pills with
 *     one-click Unassign (`×`) + "+ Assign from Assets" tab shortcut
 *   - Decor & openings (plants/sofas/doors/windows): clean minimal controls only
 */
import { escapeHtml } from '../utils/dom.js';
import { renderHostDetails } from './hosts-panel.js';
import { unassignHardwareFromNode, updateWorkstationLayout } from './layout-config-panel.js';
import { WALL_SHADOW_PRESETS } from '../furniture.js';
import {
  getDeviceSelectGroups,
  getChairSelectGroups,
  normalizeDeviceId,
} from '../device-catalog.js';
import { createCustomSelect } from '../utils/custom-select.js';

const FLOOR_SWATCHES = [
  '#9ab8a0',
  '#d4cfc4',
  '#8fa8c8',
  '#c4b896',
  '#bbbbbb',
  '#e8e0d0',
  '#7a9a8a',
  '#dbb8a0',
];

const WALL_PRESETS = WALL_SHADOW_PRESETS;

export const WORKSTATION_TYPES = new Set([
  'desk_straight',
  'desk_small',
  'desk_l',
  'desk_round',
  'reception_counter',
]);

export const IT_CAPABLE_TYPES = new Set([
  ...WORKSTATION_TYPES,
  'meeting_table',
  'rack_cabinet',
  'printer_floor',
  'wifi_ap',
  'tv_wall',
  'conference_phone',
]);

/**
 * Computes real visual `{ width, height }` in world units even for `Konva.Group` furniture
 * (whose `node.width()` is 0).
 *
 * @param {any} node
 * @returns {{width: number, height: number}}
 */
export function computeNodeRealBounds(node) {
  if (!node) return { width: 0, height: 0 };

  const rawW = typeof node.width === 'function' ? node.width() : 0;
  const rawH = typeof node.height === 'function' ? node.height() : 0;
  const sx = typeof node.scaleX === 'function' ? node.scaleX() || 1 : 1;
  const sy = typeof node.scaleY === 'function' ? node.scaleY() || 1 : 1;

  if (rawW > 0 && rawH > 0) {
    return {
      width: Math.round(Math.abs(rawW * sx)),
      height: Math.round(Math.abs(rawH * sy)),
    };
  }

  if (typeof node.getClientRect === 'function') {
    const parent = typeof node.getParent === 'function' ? node.getParent() : undefined;
    const rect = node.getClientRect({ skipShadow: true, relativeTo: parent });
    if (rect && (rect.width > 0 || rect.height > 0)) {
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    }
  }

  return { width: 0, height: 0 };
}

/**
 * Smoothly dismisses the Edit Mode takeover Inspector back to the active studio tab
 * without losing the current canvas selection.
 */
export function dismissEditInspector() {
  const panel = document.getElementById('properties-panel');
  const explorer = document.getElementById('explorer-panel');
  panel?.classList.remove('is-inspector-open');
  explorer?.classList.remove('has-inspector-open');
}

/**
 * Updates `#properties-panel` with host details (View Mode) or rich contextual controls (Edit Mode).
 */
export function updatePropertiesPanel(node) {
  const panel = document.getElementById('properties-panel');
  const explorer = document.getElementById('explorer-panel');
  if (!panel) return;

  if (!node) {
    dismissEditInspector();
    renderHostDetails(null, panel);
    return;
  }

  const isEditing = document.getElementById('main-layout')?.classList.contains('is-editing');
  const data = node.getAttr('entityData') || node.getAttr('assetData') || {};

  if (!isEditing) {
    dismissEditInspector();
    const hw =
      data.assigned_hardware && data.assigned_hardware.length > 0
        ? data.assigned_hardware[0]
        : data.hardware_id || data.hardware_name || data.ip
          ? data
          : null;

    if (hw) {
      renderHostDetails(hw, panel);
    } else {
      panel.classList.remove('is-hidden');
      panel.style.display = 'block';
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

  panel.classList.remove('is-hidden');
  panel.style.display = '';

  const name = data.name || data.hardware_name || node.id();
  const bounds = computeNodeRealBounds(node);
  const isFurniture = data.layer === 'furniture' || node.name() === 'furniture';
  const isZone = data.layer === 'floor' || node.name() === 'zone';
  const isWall = Boolean(data.wallType) || node.getClassName?.() === 'Line';
  const currentRot = ((Math.round(node.rotation?.() || 0) % 360) + 360) % 360;
  const itemType = data.layout?.table || data.type || node.getAttr?.('entityType') || '';
  const assigned = Array.isArray(data.assigned_hardware) ? data.assigned_hardware : [];
  const isWorkstation = isFurniture && WORKSTATION_TYPES.has(itemType);
  const isMeetingTable = isFurniture && itemType === 'meeting_table';
  const isItCapable = isFurniture && (IT_CAPABLE_TYPES.has(itemType) || assigned.length > 0);
  const typeBadge = isZone
    ? 'Floor Zone'
    : isWall
      ? 'Wall'
      : isWorkstation
        ? 'Workstation'
        : isItCapable
          ? 'IT Asset'
          : 'Furniture';

  let contextualSection = '';

  if (isZone) {
    const currentFill = (node.fill?.() || data.fill || '#9ab8a0').toLowerCase();
    const currentOpacity = Math.round((node.opacity?.() ?? data.opacity ?? 0.4) * 100);
    contextualSection = `
      <div class="fp-inspector-section">
        <div class="fp-text-label" style="margin-bottom:6px;">Floor Color</div>
        <div class="fp-color-picker" id="prop-zone-swatches">
          ${FLOOR_SWATCHES.map(
            (hex) =>
              `<button type="button" class="fp-color-swatch ${currentFill === hex.toLowerCase() ? 'active' : ''}" data-color="${hex}" style="background:${hex};" title="${hex}"></button>`
          ).join('')}
        </div>
        <div class="fp-prop-row" style="margin-top:8px;">
          <span class="fp-text-muted">Opacity</span>
          <span id="prop-opacity-val" class="fp-text-body">${currentOpacity}%</span>
        </div>
        <input type="range" id="prop-opacity" min="10" max="90" step="5" value="${currentOpacity}" class="fp-range-input" />
      </div>
    `;
  } else if (isWall) {
    const curType = data.wallType || 'exterior';
    contextualSection = `
      <div class="fp-inspector-section">
        <div class="fp-text-label" style="margin-bottom:6px;">Wall Style</div>
        <div class="fp-seg-group fp-seg-group--3" id="prop-wall-style">
          <button type="button" class="fp-seg-btn ${curType === 'exterior' ? 'is-active' : ''}" data-wall-type="exterior">Exterior</button>
          <button type="button" class="fp-seg-btn ${curType === 'interior' ? 'is-active' : ''}" data-wall-type="interior">Interior</button>
          <button type="button" class="fp-seg-btn ${curType === 'glass' ? 'is-active' : ''}" data-wall-type="glass">Glass</button>
        </div>
      </div>
    `;
  } else if (isFurniture) {
    const isFlipped = (node.scaleX?.() || 1) < 0;
    contextualSection += `
      <div class="fp-inspector-section">
        <div class="fp-flex fp-items-center fp-justify-between" style="margin-bottom:6px;">
          <div class="fp-text-label">Quick Rotate</div>
          <button type="button" id="prop-flip-h" class="fp-inspector-flip-btn ${isFlipped ? 'is-active' : ''}" title="Mirror horizontally" aria-pressed="${isFlipped ? 'true' : 'false'}">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2 2"/>
              <polygon points="9 7 3 12 9 17 9 7"/>
              <polygon points="15 7 21 12 15 17 15 7"/>
            </svg>
            <span>Flip</span>
          </button>
        </div>
        <div class="fp-seg-group fp-seg-group--4" id="prop-rot-presets">
          ${[0, 90, 180, 270]
            .map(
              (deg) =>
                `<button type="button" class="fp-seg-btn ${currentRot === deg ? 'is-active' : ''}" data-deg="${deg}">${deg}°</button>`
            )
            .join('')}
        </div>
      </div>
    `;

    if (isWorkstation) {
      contextualSection += `
        <div class="fp-inspector-section">
          <div class="fp-text-label" style="margin-bottom:6px;">Workstation Setup</div>
          <div class="fp-inspector-select-grid">
            <div class="fp-inspector-field">
              <span>Device</span>
              <div id="prop-workstation-device-slot"></div>
            </div>
            <div class="fp-inspector-field">
              <span>Chair</span>
              <div id="prop-workstation-chair-slot"></div>
            </div>
          </div>
        </div>
      `;
    } else if (isMeetingTable) {
      contextualSection += `
        <div class="fp-inspector-section">
          <div class="fp-text-label" style="margin-bottom:6px;">Tabletop Setup</div>
          <div class="fp-inspector-field">
            <span>Device</span>
            <div id="prop-workstation-device-slot"></div>
          </div>
        </div>
      `;
    }

    if (isItCapable) {
      const hostBadges =
        assigned.length > 0
          ? assigned
              .map((hw) => {
                const hwId = hw.hardware_id ?? hw.id ?? hw;
                const hwName = hw.hardware_name || hw.name || `Host #${hwId}`;
                return `
                  <span class="fp-inspector-host-pill">
                    <span>${escapeHtml(hwName)}</span>
                    <button type="button" class="fp-inspector-host-remove" data-hw-id="${escapeHtml(hwId)}" title="Unassign ${escapeHtml(hwName)}" aria-label="Unassign ${escapeHtml(hwName)}">&times;</button>
                  </span>`;
              })
              .join('')
          : '<span class="fp-text-muted">No OCS host assigned</span>';

      contextualSection += `
        <div class="fp-inspector-section">
          <div class="fp-text-label" style="margin-bottom:5px;">OCS Assets</div>
          <div class="fp-inspector-hosts">${hostBadges}</div>
          <button type="button" class="fp-btn fp-btn--outline" id="btn-inspector-assign-asset" style="width:100%; font-size:11px; margin-top:8px; justify-content:center;">
            + Assign from Assets
          </button>
        </div>
      `;
    }
  }

  panel.innerHTML = `
    <div class="fp-inspector-header">
      <button type="button" id="btn-inspector-back" class="fp-inspector-back" title="Back to studio tabs">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6"/>
        </svg>
        <span>Back</span>
      </button>
      <span class="fp-inspector-badge">${escapeHtml(typeBadge)}</span>
    </div>
    <div class="fp-inspector-body fp-inspector-scroll">
      <div class="fp-input-group" style="margin-bottom:10px;">
        <span class="fp-input-prefix" style="width:38px;">Name</span>
        <input type="text" id="prop-name" value="${escapeHtml(name)}" class="fp-input-field" />
      </div>

      <div class="fp-prop-grid" style="margin-bottom:10px;">
        <div class="fp-input-group">
          <span class="fp-input-prefix">X</span>
          <input type="number" id="prop-x" value="${Math.round(node.x())}" class="fp-input-field" />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">Y</span>
          <input type="number" id="prop-y" value="${Math.round(node.y())}" class="fp-input-field" />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">W</span>
          <input type="number" id="prop-w" value="${bounds.width}" class="fp-input-field" ${isZone ? '' : 'readonly title="Real width in cm (px)"'} />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">H</span>
          <input type="number" id="prop-h" value="${bounds.height}" class="fp-input-field" ${isZone ? '' : 'readonly title="Real height in cm (px)"'} />
        </div>
      </div>
      ${contextualSection}
    </div>
  `;

  panel.classList.add('is-inspector-open');
  explorer?.classList.add('has-inspector-open');

  document.getElementById('btn-inspector-back')?.addEventListener('click', () => {
    dismissEditInspector();
  });

  const commitChange = async () => {
    const { requestRender } = await import('../engine.js');
    const { commitHistory } = await import('../history.js');
    requestRender();
    commitHistory();
  };

  // Inline Name editing
  document.getElementById('prop-name')?.addEventListener('change', async (e) => {
    const nextName = e.target.value.trim();
    if (!nextName) return;
    const entityData = { ...(node.getAttr('entityData') || {}), name: nextName };
    node.setAttr('entityData', entityData);
    const { refreshExplorer } = await import('../explorer.js');
    refreshExplorer();
    await commitChange();
  });

  // Geometry X / Y / W / H
  const bindNum = (id, prop) => {
    document.getElementById(id)?.addEventListener('change', async (e) => {
      const val = parseFloat(e.target.value);
      if (isNaN(val)) return;
      if (prop === 'w' && isZone) {
        const baseW = node.width() || 1;
        node.scaleX(Math.max(20, val) / baseW);
      } else if (prop === 'h' && isZone) {
        const baseH = node.height() || 1;
        node.scaleY(Math.max(20, val) / baseH);
      } else if (prop === 'x' || prop === 'y') {
        node[prop](val);
      }
      await commitChange();
      import('./selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
    });
  };
  bindNum('prop-x', 'x');
  bindNum('prop-y', 'y');
  if (isZone) {
    bindNum('prop-w', 'w');
    bindNum('prop-h', 'h');
  }

  // Floor Zone color & opacity
  panel.querySelectorAll('#prop-zone-swatches .fp-color-swatch').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const color = btn.dataset.color;
      node.fill(color);
      node.setAttr('entityData', { ...(node.getAttr('entityData') || {}), fill: color });
      panel.querySelectorAll('#prop-zone-swatches .fp-color-swatch').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      await commitChange();
    });
  });

  const opacitySlider = document.getElementById('prop-opacity');
  opacitySlider?.addEventListener('input', async (e) => {
    const pct = parseInt(e.target.value, 10);
    const valEl = document.getElementById('prop-opacity-val');
    if (valEl) valEl.textContent = `${pct}%`;
    node.opacity(pct / 100);
    node.setAttr('entityData', { ...(node.getAttr('entityData') || {}), opacity: pct / 100 });
    const { requestRender } = await import('../engine.js');
    requestRender();
  });
  opacitySlider?.addEventListener('change', () => commitChange());

  // Wall style switcher
  panel.querySelectorAll('#prop-wall-style .fp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextType = btn.dataset.wallType;
      const preset = WALL_PRESETS[nextType];
      if (!preset) return;
      node.setAttrs(preset);
      node.setAttr('entityData', { ...(node.getAttr('entityData') || {}), wallType: nextType });
      panel.querySelectorAll('#prop-wall-style .fp-seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      await commitChange();
    });
  });

  // Rotation presets & horizontal Flip/Mirror
  const syncLabelTransform = () => {
    const labelGroup = node.findOne?.('.asset-label-group');
    if (!labelGroup) return;
    const deg = node.rotation?.() || 0;
    const flipSign = (node.scaleX?.() || 1) < 0 ? -1 : 1;
    const absScale = Math.abs(labelGroup.scaleY?.() || 1);
    labelGroup.rotation(-deg * flipSign);
    labelGroup.scale({ x: absScale * flipSign, y: absScale });
  };

  panel.querySelectorAll('#prop-rot-presets .fp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const deg = parseInt(btn.dataset.deg, 10);
      node.rotation(deg);
      syncLabelTransform();
      panel.querySelectorAll('#prop-rot-presets .fp-seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      await commitChange();
      import('./selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
    });
  });

  const flipBtn = panel.querySelector('#prop-flip-h');
  flipBtn?.addEventListener('click', async () => {
    const nextScaleX = -(node.scaleX?.() || 1);
    node.scaleX(nextScaleX);
    syncLabelTransform();
    const flipped = nextScaleX < 0;
    flipBtn.classList.toggle('is-active', flipped);
    flipBtn.setAttribute('aria-pressed', flipped ? 'true' : 'false');
    await commitChange();
    import('./selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
  });

  // Inline Workstation / Meeting Table Device & Chair custom dropdowns (live + Undo)
  const deviceSlot = panel.querySelector('#prop-workstation-device-slot');
  if (deviceSlot && (isWorkstation || isMeetingTable)) {
    const curDevice = normalizeDeviceId(data.layout?.device || 'none');
    const deviceDropdown = createCustomSelect({
      id: 'prop-workstation-device',
      value: curDevice,
      groups: getDeviceSelectGroups(isMeetingTable ? 'meeting' : 'desk'),
      ariaLabel: 'Device',
      onChange: async (nextDevice) => {
        await updateWorkstationLayout(node, { device: nextDevice });
      },
    });
    deviceSlot.replaceWith(deviceDropdown);
  }

  const chairSlot = panel.querySelector('#prop-workstation-chair-slot');
  if (chairSlot && isWorkstation) {
    const curChair = data.layout?.chair || 'none';
    const chairDropdown = createCustomSelect({
      id: 'prop-workstation-chair',
      value: curChair,
      groups: getChairSelectGroups(),
      ariaLabel: 'Chair',
      onChange: async (nextChair) => {
        await updateWorkstationLayout(node, { chair: nextChair });
      },
    });
    chairSlot.replaceWith(chairDropdown);
  }

  // Inline OCS Asset unassign (`×`) & "+ Assign from Assets" tab jump
  panel.querySelectorAll('.fp-inspector-host-remove').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const hwId = btn.dataset.hwId;
      await unassignHardwareFromNode(node, hwId, {
        onAfterChange: async () => {
          updatePropertiesPanel(node);
          const { refreshExplorer } = await import('../explorer.js');
          refreshExplorer();
        },
      });
    });
  });

  document.getElementById('btn-inspector-assign-asset')?.addEventListener('click', async () => {
    const { setActiveEditTab } = await import('../toolbar.js');
    setActiveEditTab('assets');
    setTimeout(() => document.getElementById('assets-catalog-search')?.focus(), 100);
  });
}
