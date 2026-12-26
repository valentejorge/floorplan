/**
 * panels/properties-panel.js — Contextual Inspector for View Mode & Pro Edit Mode.
 * Computes true bounding dimensions for Konva.Group furniture, supports inline rename,
 * rotation presets, floor zone colors/opacity, wall style switching, and OCS host links.
 */
import { escapeHtml } from '../utils/dom.js';
import { renderHostDetails } from './hosts-panel.js';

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

const WALL_PRESETS = {
  exterior: {
    stroke: '#1e293b',
    strokeWidth: 10,
    dash: [],
    opacity: 1,
    shadowColor: 'rgba(15, 23, 42, 0.35)',
    shadowBlur: 18,
  },
  interior: {
    stroke: '#64748b',
    strokeWidth: 5,
    dash: [],
    opacity: 1,
    shadowColor: 'rgba(15, 23, 42, 0.2)',
    shadowBlur: 10,
  },
  glass: {
    stroke: 'rgba(56, 189, 248, 0.95)',
    strokeWidth: 4,
    dash: [10, 6],
    opacity: 0.85,
    shadowColor: 'rgba(56, 189, 248, 0.4)',
    shadowBlur: 8,
  },
};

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
 * Updates `#properties-panel` with host details (View Mode) or rich contextual controls (Edit Mode).
 */
export function updatePropertiesPanel(node, { onOpenLayoutConfig }) {
  const panel = document.getElementById('properties-panel');
  if (!panel) return;

  if (!node) {
    renderHostDetails(null, panel);
    return;
  }

  const isEditing = document.getElementById('main-layout')?.classList.contains('is-editing');
  const data = node.getAttr('entityData') || node.getAttr('assetData') || {};

  if (!isEditing) {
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
  panel.style.display = 'block';

  const name = data.name || data.hardware_name || node.id();
  const bounds = computeNodeRealBounds(node);
  const isFurniture = data.layer === 'furniture' || node.name() === 'furniture';
  const isZone = data.layer === 'floor' || node.name() === 'zone';
  const isWall = Boolean(data.wallType) || node.getClassName?.() === 'Line';
  const currentRot = ((Math.round(node.rotation?.() || 0) % 360) + 360) % 360;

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
    const assigned = Array.isArray(data.assigned_hardware) ? data.assigned_hardware : [];
    const hostBadges =
      assigned.length > 0
        ? assigned
            .map(
              (hw) =>
                `<span class="fp-inspector-host-pill">${escapeHtml(hw.hardware_name || `Host #${hw.hardware_id}`)}</span>`
            )
            .join('')
        : '<span class="fp-text-muted">No OCS host assigned</span>';

    contextualSection = `
      <div class="fp-inspector-section">
        <div class="fp-text-label" style="margin-bottom:6px;">Quick Rotate</div>
        <div class="fp-seg-group fp-seg-group--4" id="prop-rot-presets">
          ${[0, 90, 180, 270]
            .map(
              (deg) =>
                `<button type="button" class="fp-seg-btn ${currentRot === deg ? 'is-active' : ''}" data-deg="${deg}">${deg}°</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="fp-inspector-section">
        <div class="fp-text-label" style="margin-bottom:5px;">OCS Assets</div>
        <div class="fp-inspector-hosts">${hostBadges}</div>
        <button type="button" class="fp-btn fp-btn--outline" id="btn-edit-asset-layout" style="width:100%; font-size:11px; margin-top:8px; justify-content:center;">
          Configure Layout &amp; Assets
        </button>
      </div>
    `;
  }

  panel.innerHTML = `
    <div class="fp-properties__title">Inspector</div>
    <div class="fp-inspector-body">
      <div class="fp-input-group" style="margin-bottom:8px;">
        <span class="fp-input-prefix" style="width:38px;">Name</span>
        <input type="text" id="prop-name" value="${escapeHtml(name)}" class="fp-input-field" />
      </div>

      <div class="fp-prop-grid" style="margin-bottom:8px;">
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

  // Rotation presets
  panel.querySelectorAll('#prop-rot-presets .fp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const deg = parseInt(btn.dataset.deg, 10);
      node.rotation(deg);
      const labelGroup = node.findOne?.('.asset-label-group');
      if (labelGroup) labelGroup.rotation(-deg);
      panel.querySelectorAll('#prop-rot-presets .fp-seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      await commitChange();
      import('./selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
    });
  });

  if (isFurniture) {
    document.getElementById('btn-edit-asset-layout')?.addEventListener('click', () => {
      onOpenLayoutConfig(node);
    });
  }
}
