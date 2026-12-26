/**
 * history-modal.js — Time Travel Revision History UI, diff badges & safe inline Restore flow.
 */
import { api } from './api.js';
import { notify } from './notify.js';
import { closeModal } from './modal.js';
import { checkEditMode } from './edit-mode.js';
import { mapStore } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import { formatRelativeContact } from './utils/inventory-health.js';
import { t } from './i18n.js';
import { bindExportPopover } from './export.js';

const DIFF_FIELDS = [
  { key: 'zones', singular: 'zone', plural: 'zones' },
  { key: 'walls', singular: 'wall', plural: 'walls' },
  { key: 'furniture', singular: 'furniture', plural: 'furniture' },
  { key: 'assets', singular: 'asset', plural: 'assets' },
];

/**
 * Extracts item counts from a revision snapshot payload.
 *
 * @param {{map_snapshot?: {architecture?: any, assets?: any[]}}} revision
 * @returns {{zones: number, walls: number, furniture: number, assets: number}}
 */
export function summarizeRevision(revision) {
  const snap = revision?.map_snapshot || {};
  const arch = snap.architecture || {};
  return {
    zones: Array.isArray(arch.floor_zones) ? arch.floor_zones.length : 0,
    walls: Array.isArray(arch.walls) ? arch.walls.length : 0,
    furniture: Array.isArray(arch.furniture) ? arch.furniture.length : 0,
    assets: Array.isArray(snap.assets) ? snap.assets.length : 0,
  };
}

/**
 * Computes structural count deltas between a revision and the immediately preceding snapshot.
 *
 * @param {object} currentRevision
 * @param {object|null|undefined} previousRevision
 * @returns {{isInitial: boolean, items: Array<{key: string, label: string, delta: number}>}}
 */
export function computeRevisionDiff(currentRevision, previousRevision) {
  if (!previousRevision) {
    return { isInitial: true, items: [] };
  }

  const curr = summarizeRevision(currentRevision);
  const prev = summarizeRevision(previousRevision);
  const items = [];

  for (const field of DIFF_FIELDS) {
    const delta = curr[field.key] - prev[field.key];
    if (delta !== 0) {
      const abs = Math.abs(delta);
      const unit = abs === 1 ? field.singular : field.plural;
      const sign = delta > 0 ? '+' : '-';
      items.push({
        key: field.key,
        delta,
        label: `${sign}${abs} ${unit}`,
      });
    }
  }

  return { isInitial: false, items };
}

function renderDiffBadges(diff) {
  if (diff.isInitial) {
    return `<span class="fp-delta-badge fp-delta-badge--neutral">${escapeHtml(t('history.initial'))}</span>`;
  }
  if (diff.items.length === 0) {
    return `<span class="fp-delta-badge fp-delta-badge--neutral">${escapeHtml(t('history.layout_updated'))}</span>`;
  }
  return diff.items
    .map((item) => {
      const cls = item.delta > 0 ? 'fp-delta-badge--add' : 'fp-delta-badge--remove';
      return `<span class="fp-delta-badge ${cls}">${escapeHtml(item.label)}</span>`;
    })
    .join('');
}

/**
 * Renders the list of audit revisions inside `#history-modal-body` with
 * diff badges and a two-step inline confirmation that never shifts controls under the pointer.
 */
export function renderRevisionsList(container, revisions, { onRestore }) {
  if (!container) return;

  if (!Array.isArray(revisions) || revisions.length === 0) {
    container.innerHTML = `<div class="fp-nav-empty">${escapeHtml(t('history.empty'))}</div>`;
    return;
  }

  container.innerHTML = revisions
    .map((rev, idx) => {
      const counts = summarizeRevision(rev);
      const prevRev = revisions[idx + 1] || null;
      const diff = computeRevisionDiff(rev, prevRev);
      const isCurrent = idx === 0;
      const relTime = formatRelativeContact(rev.created_at);
      const timeLabel = relTime === 'Never' ? rev.created_at || '' : relTime;

      return `
        <div class="fp-revision-row ${isCurrent ? 'fp-revision-row--current' : ''}" data-rev-id="${escapeHtml(rev.id)}">
          <div class="fp-revision-info">
            <div class="fp-revision-title">
              <span>Revision #${escapeHtml(rev.id)}</span>
              ${isCurrent ? '<span class="fp-revision-latest">Latest</span>' : ''}
            </div>
            <div class="fp-revision-meta">
              By <strong>${escapeHtml(rev.user_id)}</strong>
              <span aria-hidden="true">·</span>
              <time title="${escapeHtml(rev.created_at || '')}">${escapeHtml(timeLabel)}</time>
            </div>
            <div class="fp-revision-badges">
              ${renderDiffBadges(diff)}
            </div>
            <div class="fp-revision-counts">
              ${counts.zones} zone(s) · ${counts.walls} wall(s) · ${counts.furniture} furniture · ${counts.assets} asset(s)
            </div>
          </div>
          <div class="fp-revision-actions" data-state="idle">
            <button type="button" class="fp-btn fp-btn--outline fp-btn-restore-rev" data-rev-id="${escapeHtml(rev.id)}">
              ${escapeHtml(t('action.restore'))}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  const resetRowActions = (actionsEl, revId) => {
    actionsEl.dataset.state = 'idle';
    actionsEl.innerHTML = `
      <button type="button" class="fp-btn fp-btn--outline fp-btn-restore-rev" data-rev-id="${escapeHtml(revId)}">
        ${escapeHtml(t('action.restore'))}
      </button>
    `;
    bindIdleButton(actionsEl, revId);
  };

  const bindIdleButton = (actionsEl, revId) => {
    const restoreBtn = actionsEl.querySelector('.fp-btn-restore-rev');
    if (!restoreBtn) return;

    restoreBtn.addEventListener('click', () => {
      // Collapse any other open confirmation rows first
      container.querySelectorAll('.fp-revision-actions[data-state="confirming"]').forEach((other) => {
        if (other !== actionsEl) {
          const otherId = parseInt(other.closest('.fp-revision-row')?.dataset.revId, 10);
          resetRowActions(other, otherId);
        }
      });

      actionsEl.dataset.state = 'confirming';
      // Put Cancel on the right-most slot (where Restore was) so a double-click cannot confirm accidentally
      actionsEl.innerHTML = `
        <button type="button" class="fp-btn fp-btn--primary fp-btn-confirm-restore" data-rev-id="${escapeHtml(revId)}">
          ${escapeHtml(t('action.confirm_restore'))}
        </button>
        <button type="button" class="fp-btn fp-btn--outline fp-btn-cancel-restore">
          ${escapeHtml(t('action.cancel'))}
        </button>
      `;

      const cancelBtn = actionsEl.querySelector('.fp-btn-cancel-restore');
      const confirmBtn = actionsEl.querySelector('.fp-btn-confirm-restore');

      cancelBtn?.focus();
      cancelBtn?.addEventListener('click', () => resetRowActions(actionsEl, revId));
      confirmBtn?.addEventListener('click', () => {
        if (revId > 0 && onRestore) onRestore(revId, confirmBtn);
      });
    });
  };

  container.querySelectorAll('.fp-revision-row').forEach((row) => {
    const revId = parseInt(row.dataset.revId, 10);
    const actionsEl = row.querySelector('.fp-revision-actions');
    if (actionsEl && revId > 0) {
      bindIdleButton(actionsEl, revId);
    }
  });
}

export function bindHistoryModal() {
  const btnHistory = document.getElementById('btn-history');
  const modal = document.getElementById('history-modal');
  const btnClose = document.getElementById('history-modal-close');
  const body = document.getElementById('history-modal-body');

  bindExportPopover();

  if (!btnHistory || !modal || !body) return;

  btnClose?.addEventListener('click', () => closeModal(modal));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal(modal);
  });

  async function loadAndRenderRevisions() {
    const room = mapStore.getRoomData();
    if (!room?.id) {
      body.innerHTML = '<div class="fp-nav-empty">No room loaded.</div>';
      return;
    }

    body.innerHTML = '<div class="fp-nav-empty">Loading revisions...</div>';
    try {
      const res = await api(`get_revisions.php?room_id=${encodeURIComponent(room.id)}`);
      const revisions = res?.data || [];
      renderRevisionsList(body, revisions, {
        onRestore: async (revId, btn) => {
          btn.disabled = true;
          btn.textContent = 'Restoring...';
          try {
            const restored = await api('restore_revision.php', {
              method: 'POST',
              body: JSON.stringify({ room_id: room.id, revision_id: revId }),
            });
            if (restored.status === 'success' && restored.data) {
              const { loadMapData } = await import('./renderer.js');
              const { initHistory } = await import('./history.js');
              loadMapData(restored.data, false);
              initHistory();
              notify(t('history.restored', { id: revId }), 'success');
              closeModal(modal);
            } else {
              throw new Error(restored.error || restored.message || 'Restore failed');
            }
          } catch (err) {
            notify('Error restoring revision: ' + err.message, 'error');
            btn.disabled = false;
            btn.textContent = t('action.confirm_restore');
          }
        },
      });
    } catch (err) {
      body.innerHTML = `<div class="fp-nav-empty fp-text-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  btnHistory.addEventListener('click', async () => {
    if (!(await checkEditMode())) return;
    modal.classList.add('visible');
    await loadAndRenderRevisions();
  });
}
