/**
 * panels/selection-bar.js — Floating Figma/Canva-style Contextual Action Bar anchored
 *                           above the selected Konva node(s) in Edit Mode.
 */
import { getStage, getTransformer, requestRender } from '../engine.js';
import { on } from '../event-bus.js';
import { mapStore, EVENTS } from '../state/map-store.js';
import { commitHistory } from '../history.js';
import { clearSelection, refreshExplorer, openAssetMicroEdit } from '../explorer.js';
import {
  isNodeLocked,
  setNodeLocked,
  alignSelectedNodes,
  distributeSelectedNodes,
  duplicateSelectedNodes,
} from '../tools/selection-tools.js';

/**
 * Pure positioning math keeping the floating action bar centered above the selection,
 * flipping below if too close to the top edge, and clamping away from the right studio dock.
 *
 * @param {{x: number, y: number, width: number, height: number}} selectionRect
 * @param {{width: number, height: number}} canvasSize
 * @param {{width: number, height: number}} barSize
 * @param {number} [rightDockWidth=292]
 * @returns {{left: number, top: number}}
 */
export function computeSelectionBarPosition(
  selectionRect,
  canvasSize,
  barSize,
  rightDockWidth = 292
) {
  const margin = 12;
  const gap = 12;
  const maxRight = Math.max(margin + barSize.width, canvasSize.width - rightDockWidth - margin);

  const idealLeft = selectionRect.x + selectionRect.width / 2 - barSize.width / 2;
  const left = Math.max(margin, Math.min(idealLeft, maxRight - barSize.width));

  let top = selectionRect.y - barSize.height - gap;
  if (top < 56) {
    top = selectionRect.y + selectionRect.height + gap;
  }
  const maxTop = Math.max(margin, canvasSize.height - barSize.height - 64);
  top = Math.max(margin, Math.min(top, maxTop));

  return { left: Math.round(left), top: Math.round(top) };
}

function getNodesClientBounds(nodes) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  nodes.forEach((node) => {
    const r = node.getClientRect();
    if (r.width >= 0 && r.height >= 0) {
      if (r.x < minX) minX = r.x;
      if (r.y < minY) minY = r.y;
      if (r.x + r.width > maxX) maxX = r.x + r.width;
      if (r.y + r.height > maxY) maxY = r.y + r.height;
    }
  });

  if (minX === Infinity) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function buildSingleSelectionHtml(node) {
  const data = node.getAttr('entityData') || node.getAttr('assetData') || {};
  const locked = isNodeLocked(node);
  const isFurniture = node.name() === 'furniture' || data.layer === 'furniture';
  const canRotate = isFurniture && !locked;

  return `
    ${
      isFurniture
        ? `
      <button type="button" class="fp-selbar__btn" data-action="rotate-ccw" title="Rotate -90°" ${canRotate ? '' : 'disabled'}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>
      </button>
      <button type="button" class="fp-selbar__btn" data-action="rotate-cw" title="Rotate +90° (R)" ${canRotate ? '' : 'disabled'}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>
      </button>
      <button type="button" class="fp-selbar__btn" data-action="duplicate" title="Duplicate (Ctrl+D)" ${locked ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      </button>
      <span class="fp-selbar__sep" aria-hidden="true"></span>
    `
        : ''
    }
    <button type="button" class="fp-selbar__btn" data-action="bring-forward" title="Bring Forward" ${locked ? 'disabled' : ''}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn" data-action="send-backward" title="Send Backward" ${locked ? 'disabled' : ''}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
    </button>
    ${
      isFurniture
        ? `
      <button type="button" class="fp-selbar__btn" data-action="configure" title="Configure Layout &amp; OCS Assets">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
      </button>
    `
        : ''
    }
    <span class="fp-selbar__sep" aria-hidden="true"></span>
    <button type="button" class="fp-selbar__btn ${locked ? 'is-locked' : ''}" data-action="toggle-lock" title="${locked ? 'Unlock (L)' : 'Lock (L)'}" aria-pressed="${locked ? 'true' : 'false'}">
      ${
        locked
          ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
          : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>'
      }
    </button>
    <button type="button" class="fp-selbar__btn fp-selbar__btn--danger" data-action="delete" title="Delete (Del)" ${locked ? 'disabled' : ''}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
    </button>
  `;
}

function buildMultiSelectionHtml(count) {
  const canDistribute = count >= 3;
  return `
    <span class="fp-selbar__count">${count} selected</span>
    <span class="fp-selbar__sep" aria-hidden="true"></span>
    <button type="button" class="fp-selbar__btn" data-action="align-left" title="Align Left">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="3" x2="3" y2="17"/><rect x="6" y="5" width="10" height="3.5" rx="0.8"/><rect x="6" y="11.5" width="6" height="3.5" rx="0.8"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn" data-action="align-center" title="Align Center (Horizontal)">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="10" y1="3" x2="10" y2="17"/><rect x="4.5" y="5" width="11" height="3.5" rx="0.8"/><rect x="6.5" y="11.5" width="7" height="3.5" rx="0.8"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn" data-action="align-right" title="Align Right">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="17" y1="3" x2="17" y2="17"/><rect x="4" y="5" width="10" height="3.5" rx="0.8"/><rect x="8" y="11.5" width="6" height="3.5" rx="0.8"/></svg>
    </button>
    <span class="fp-selbar__sep" aria-hidden="true"></span>
    <button type="button" class="fp-selbar__btn" data-action="align-top" title="Align Top">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="3" x2="17" y2="3"/><rect x="5" y="6" width="3.5" height="10" rx="0.8"/><rect x="11.5" y="6" width="3.5" height="6" rx="0.8"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn" data-action="align-middle" title="Align Middle (Vertical)">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="10" x2="17" y2="10"/><rect x="5" y="4.5" width="3.5" height="11" rx="0.8"/><rect x="11.5" y="6.5" width="3.5" height="7" rx="0.8"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn" data-action="align-bottom" title="Align Bottom">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="17" x2="17" y2="17"/><rect x="5" y="4" width="3.5" height="10" rx="0.8"/><rect x="11.5" y="8" width="3.5" height="6" rx="0.8"/></svg>
    </button>
    <span class="fp-selbar__sep" aria-hidden="true"></span>
    <button type="button" class="fp-selbar__btn" data-action="distribute-h" title="Distribute Horizontally (3+ items)" ${canDistribute ? '' : 'disabled'}>
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="3" x2="3" y2="17"/><line x1="17" y1="3" x2="17" y2="17"/><rect x="8" y="6" width="4" height="8" rx="0.8"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn" data-action="distribute-v" title="Distribute Vertically (3+ items)" ${canDistribute ? '' : 'disabled'}>
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="3" x2="17" y2="3"/><line x1="3" y1="17" x2="17" y2="17"/><rect x="6" y="8" width="8" height="4" rx="0.8"/></svg>
    </button>
    <span class="fp-selbar__sep" aria-hidden="true"></span>
    <button type="button" class="fp-selbar__btn" data-action="duplicate" title="Duplicate Selected (Ctrl+D)">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
    </button>
    <button type="button" class="fp-selbar__btn fp-selbar__btn--danger" data-action="delete" title="Delete Selected (Del)">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
    </button>
  `;
}

/**
 * Updates visibility, controls, and anchored screen coordinates of `#selection-action-bar`.
 */
export function updateSelectionBar() {
  const bar = document.getElementById('selection-action-bar');
  const canvasArea = document.getElementById('canvas-area');
  if (!bar || !canvasArea) return;

  const isEditing = Boolean(
    mapStore.isEditMode() || document.getElementById('main-layout')?.classList.contains('is-editing')
  );
  const tr = getTransformer();
  const nodes = isEditing && tr ? tr.nodes() : [];

  if (!isEditing || nodes.length === 0) {
    bar.style.display = 'none';
    bar.classList.remove('visible');
    return;
  }

  const bounds = getNodesClientBounds(nodes);
  if (!bounds) {
    bar.style.display = 'none';
    return;
  }

  bar.innerHTML =
    nodes.length === 1 ? buildSingleSelectionHtml(nodes[0]) : buildMultiSelectionHtml(nodes.length);

  bar.style.display = 'flex';
  bar.classList.add('visible');

  const barRect = bar.getBoundingClientRect();
  const pos = computeSelectionBarPosition(
    bounds,
    { width: canvasArea.clientWidth || 1000, height: canvasArea.clientHeight || 700 },
    { width: barRect.width || 240, height: barRect.height || 36 },
    292
  );

  bar.style.left = `${pos.left}px`;
  bar.style.top = `${pos.top}px`;
}

function handleActionClick(action) {
  const tr = getTransformer();
  const nodes = tr ? tr.nodes() : [];
  if (nodes.length === 0) return;

  if (action.startsWith('align-')) {
    alignSelectedNodes(action.replace('align-', ''));
    updateSelectionBar();
    return;
  }
  if (action === 'distribute-h') {
    distributeSelectedNodes('horizontal');
    updateSelectionBar();
    return;
  }
  if (action === 'distribute-v') {
    distributeSelectedNodes('vertical');
    updateSelectionBar();
    return;
  }
  if (action === 'duplicate') {
    duplicateSelectedNodes();
    updateSelectionBar();
    return;
  }
  if (action === 'delete') {
    const deletable = nodes.filter((n) => !isNodeLocked(n));
    if (deletable.length === 0) return;
    const layer = deletable[0].getLayer();
    deletable.forEach((n) => n.destroy());
    clearSelection();
    layer?.batchDraw();
    refreshExplorer();
    commitHistory();
    updateSelectionBar();
    return;
  }

  // Single-node actions
  const node = nodes[0];
  if (!node) return;

  if (action === 'toggle-lock') {
    setNodeLocked(node, !isNodeLocked(node));
    updateSelectionBar();
    return;
  }
  if (action === 'configure') {
    openAssetMicroEdit(node);
    return;
  }

  if (isNodeLocked(node)) return;

  if (action === 'rotate-cw' || action === 'rotate-ccw') {
    const delta = action === 'rotate-cw' ? 90 : -90;
    const nextRot = ((Math.round(node.rotation()) + delta) % 360 + 360) % 360;
    node.rotation(nextRot);
    // Keep any asset label horizontal
    const labelGroup = node.findOne?.('.asset-label-group');
    if (labelGroup) labelGroup.rotation(-nextRot);
    requestRender();
    commitHistory();
    updateSelectionBar();
  } else if (action === 'bring-forward') {
    node.moveUp();
    node.getLayer()?.batchDraw();
    refreshExplorer();
    commitHistory();
  } else if (action === 'send-backward') {
    node.moveDown();
    node.getLayer()?.batchDraw();
    refreshExplorer();
    commitHistory();
  }
}

/**
 * Binds `#selection-action-bar` click delegation and real-time stage/selection sync.
 */
export function bindSelectionBar() {
  const bar = document.getElementById('selection-action-bar');
  if (!bar) return;

  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('.fp-selbar__btn[data-action]');
    if (!btn || btn.disabled) return;
    e.stopPropagation();
    handleActionClick(btn.dataset.action);
  });

  on(EVENTS.SELECTION_CHANGED, updateSelectionBar);
  on(EVENTS.MODE_CHANGED, updateSelectionBar);

  const stage = getStage();
  if (stage) {
    stage.on('dragmove.selbar wheel.selbar dragend.selbar', updateSelectionBar);
  }
  const tr = getTransformer();
  if (tr) {
    tr.on('transform.selbar dragmove.selbar', updateSelectionBar);
  }
}
