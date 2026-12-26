/**
 * panels/properties-panel.js — Contextual Inspector for View Mode & Edit Mode.
 */
import { escapeHtml } from '../utils/dom.js';
import { renderHostDetails } from './hosts-panel.js';

/**
 * Updates `#properties-panel` with host details (View Mode) or geometry controls (Edit Mode).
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
          <input type="number" id="prop-x" value="${Math.round(node.x())}" class="fp-input-field" />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">Y</span>
          <input type="number" id="prop-y" value="${Math.round(node.y())}" class="fp-input-field" />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">W</span>
          <input type="number" id="prop-w" value="${Math.round(node.width() * node.scaleX())}" class="fp-input-field" />
        </div>
        <div class="fp-input-group">
          <span class="fp-input-prefix">H</span>
          <input type="number" id="prop-h" value="${Math.round(node.height() * node.scaleY())}" class="fp-input-field" />
        </div>
        <div class="fp-input-group" style="grid-column: span 2;">
          <span class="fp-input-prefix">°</span>
          <input type="number" id="prop-r" value="${Math.round(node.rotation())}" class="fp-input-field" />
        </div>
      </div>
    </div>
  `;

  const isEditable = Boolean(node.getAttr('entityData') && node.getAttr('entityData').layer === 'furniture');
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
      const { requestRender } = await import('../engine.js');
      const { commitHistory } = await import('../history.js');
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
    document.getElementById('btn-edit-asset-layout')?.addEventListener('click', () => {
      onOpenLayoutConfig(node);
    });
  }
}
