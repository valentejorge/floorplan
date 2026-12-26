/**
 * history-modal.js — Time Travel Revision History UI & Restore flow.
 */
import { api } from './api.js';
import { notify } from './notify.js';
import { closeModal } from './modal.js';
import { checkEditMode } from './edit-mode.js';
import { mapStore } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import { t } from './i18n.js';
import { exportStageToPng } from './export.js';

/**
 * Extracts item counts from a revision snapshot payload.
 *
 * @param {{map_snapshot?: {architecture?: any, assets?: any[]}}} revision
 * @returns {{walls: number, zones: number, furniture: number, assets: number}}
 */
export function summarizeRevision(revision) {
  const snap = revision?.map_snapshot || {};
  const arch = snap.architecture || {};
  return {
    walls: Array.isArray(arch.walls) ? arch.walls.length : 0,
    zones: Array.isArray(arch.floor_zones) ? arch.floor_zones.length : 0,
    furniture: Array.isArray(arch.furniture) ? arch.furniture.length : 0,
    assets: Array.isArray(snap.assets) ? snap.assets.length : 0,
  };
}

/**
 * Renders the list of audit revisions inside `#history-modal-body`.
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
      const isCurrent = idx === 0;
      return `
        <div class="fp-revision-row" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--fp-border);border-radius:6px;margin-bottom:8px;background:${isCurrent ? 'rgba(150,27,126,0.04)' : '#fff'};">
          <div style="min-width:0;">
            <div style="font-size:12px;font-weight:600;color:var(--fp-text);">
              Revision #${escapeHtml(rev.id)} ${isCurrent ? '<span style="font-size:10px;color:var(--fp-primary);margin-left:4px;">(Latest)</span>' : ''}
            </div>
            <div style="font-size:11px;color:var(--fp-text-muted);margin-top:2px;">
              By <strong>${escapeHtml(rev.user_id)}</strong> · ${escapeHtml(rev.created_at)}
            </div>
            <div style="font-size:10px;color:var(--fp-text-muted);margin-top:4px;">
              ${counts.zones} zone(s) · ${counts.walls} wall(s) · ${counts.furniture} furniture · ${counts.assets} asset(s)
            </div>
          </div>
          <button class="fp-btn fp-btn--outline fp-btn-restore-rev" data-rev-id="${escapeHtml(rev.id)}" style="padding:5px 10px;font-size:11px;flex-shrink:0;">
            ${escapeHtml(t('action.restore'))}
          </button>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.fp-btn-restore-rev').forEach((btn) => {
    btn.addEventListener('click', () => {
      const revId = parseInt(btn.dataset.revId, 10);
      if (revId > 0 && onRestore) onRestore(revId, btn);
    });
  });
}

export function bindHistoryModal() {
  const btnHistory = document.getElementById('btn-history');
  const btnExport = document.getElementById('btn-export-png');
  const modal = document.getElementById('history-modal');
  const btnClose = document.getElementById('history-modal-close');
  const body = document.getElementById('history-modal-body');

  btnExport?.addEventListener('click', () => {
    exportStageToPng();
  });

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
            btn.textContent = t('action.restore');
          }
        },
      });
    } catch (err) {
      body.innerHTML = `<div class="fp-nav-empty" style="color:#e53e3e;">${escapeHtml(err.message)}</div>`;
    }
  }

  btnHistory.addEventListener('click', async () => {
    if (!(await checkEditMode())) return;
    modal.classList.add('visible');
    await loadAndRenderRevisions();
  });
}
