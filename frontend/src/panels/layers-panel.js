/**
 * panels/layers-panel.js — Edit-mode categorized Layers tree with inline rename,
 *                          z-index reordering, deletion, and layout config trigger.
 */
import { getTransformer } from '../engine.js';
import { commitHistory } from '../history.js';
import { escapeHtml } from '../utils/dom.js';
import { isNodeLocked, setNodeLocked } from '../tools/selection-tools.js';

function buildActionsMarkup(isFurniture, locked) {
  return `
    <div class="fp-layer-actions ${locked ? 'is-locked-visible' : ''}">
      <button type="button" class="fp-layer-btn-lock ${locked ? 'is-locked' : ''}" title="${locked ? 'Unlock Layer' : 'Lock Layer'}">
        ${
          locked
            ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>'
            : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>'
        }
      </button>
      ${
        isFurniture
          ? `
      <button class="fp-layer-btn-edit" title="Configure Layout">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
      </button>`
          : ''
      }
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
}

function resolveDisplayName(node, data, fallbackLabel) {
  if (data.name) return data.name;
  if (data.assigned_hardware && data.assigned_hardware.length > 0) {
    const hw = data.assigned_hardware[0];
    if (hw.hardware_name || hw.name) return hw.hardware_name || hw.name;
  }
  if (data.wallType) {
    return `${data.wallType.charAt(0).toUpperCase() + data.wallType.slice(1)} Wall`;
  }
  if (node.name() === 'furniture') return 'Furniture Desk';
  if (node.name() === 'door') return 'Door';
  return fallbackLabel.replace(/s$/, '');
}

/**
 * Renders the Edit-mode categorized layers tree inside `#layers-body`.
 */
export function renderLayersTree(layersBody, {
  layerConfig,
  selectedNodeId,
  onSelectNode,
  onOpenLayoutConfig,
  onRefresh,
}) {
  if (!layersBody) return;
  layersBody.innerHTML = '';

  layerConfig.forEach(({ label, color, getter }) => {
    const layer = getter();
    if (!layer) return;

    const rawChildren = layer.getChildren();
    if (rawChildren.length === 0) return;

    const nodes = [];
    rawChildren.forEach((child) => {
      if (child.getClassName() === 'Group' && !child.getAttr('entityData') && !child.getAttr('assetData')) {
        child.getChildren().forEach((sub) => {
          if (sub.getAttr('entityData') || sub.getAttr('assetData')) nodes.push(sub);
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
      ${escapeHtml(label)}
    `;
    layersBody.appendChild(catHead);

    const list = document.createElement('div');
    nodes.forEach((node) => {
      const data = node.getAttr('entityData') || node.getAttr('assetData') || {};
      const id = node.id() || 'node_' + Math.random().toString(36).slice(2, 8);
      const displayName = resolveDisplayName(node, data, label);
      const isFurniture =
        node.name() === 'furniture' || data.layer === 'furniture' || !!data.assigned_hardware || !!data.layout;
      const locked = isNodeLocked(node);

      const item = document.createElement('div');
      item.className = 'fp-explorer__item' + (id === selectedNodeId ? ' selected' : '') + (locked ? ' is-locked' : '');
      item.dataset.id = id;
      item.innerHTML = `
        <div class="fp-explorer__item-icon" style="background-color: ${color}"></div>
        <div class="fp-explorer__item-name" style="flex:1;font-weight:500;">${escapeHtml(displayName)}</div>
        ${buildActionsMarkup(isFurniture, locked)}
      `;

      const nameEl = item.querySelector('.fp-explorer__item-name');
      const triggerRename = () => {
        if (!nameEl || nameEl.querySelector('input')) return;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'fp-layer-name-input';
        input.value = displayName;
        input.style.cssText =
          'width:100%;border:1px solid var(--fp-primary,#961b7e);border-radius:4px;padding:1px 5px;font-size:11px;font-weight:500;outline:none;background:#fff;color:var(--fp-text,#1e293b);';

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
            commitHistory();
          }
          onRefresh();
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

      nameEl?.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        triggerRename();
      });

      item.addEventListener('click', (e) => {
        if (e.target.closest('.fp-layer-btn-lock')) {
          e.stopPropagation();
          setNodeLocked(node, !isNodeLocked(node));
          return;
        }
        if (e.target.closest('.fp-layer-btn-delete')) {
          e.stopPropagation();
          if (isNodeLocked(node)) return;
          node.destroy();
          getTransformer().nodes([]);
          getTransformer().getLayer()?.batchDraw();
          onRefresh();
          commitHistory();
          return;
        }
        if (e.target.closest('.fp-layer-btn-rename')) {
          e.stopPropagation();
          triggerRename();
          return;
        }
        if (e.target.closest('.fp-layer-btn-up')) {
          e.stopPropagation();
          node.moveUp();
          node.getLayer()?.batchDraw();
          onRefresh();
          commitHistory();
          return;
        }
        if (e.target.closest('.fp-layer-btn-down')) {
          e.stopPropagation();
          node.moveDown();
          node.getLayer()?.batchDraw();
          onRefresh();
          commitHistory();
          return;
        }
        if (e.target.closest('.fp-layer-btn-edit')) {
          e.stopPropagation();
          onOpenLayoutConfig(node);
          return;
        }

        const layout = document.getElementById('main-layout');
        if (layout && layout.classList.contains('is-editing')) {
          const tr = getTransformer();
          tr.nodes([node]);
          tr.getLayer().batchDraw();
        }
        onSelectNode(id);
      });

      list.appendChild(item);
    });

    layersBody.appendChild(list);
  });
}
