/**
 * history-modal.js — Time Travel Version History controller:
 * Sidebar timeline, clickable human-readable changelog, canvas Visual Diff Overlay,
 * draggable Before/After split curtain, and two-step safe Restore.
 */
import { api } from './api.js';
import { notify } from './notify.js';
import { checkEditMode } from './edit-mode.js';
import { mapStore } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import {
  formatTimestampDisplay,
  toggleExactTimestampMode,
  syncTimestampToggleElements,
} from './utils/inventory-health.js';
import { computeVisualDiff } from './utils/revision-diff.js';
import {
  clearDiffOverlay,
  renderDiffOverlay,
  focusDiffPoint,
  captureViewportSnapshot,
} from './history-diff-canvas.js';
import { t } from './i18n.js';
import { bindExportPopover } from './export.js';

const DIFF_FIELDS = [
  { key: 'zones', singular: 'zone', plural: 'zones' },
  { key: 'walls', singular: 'wall', plural: 'walls' },
  { key: 'furniture', singular: 'furniture', plural: 'furniture' },
  { key: 'assets', singular: 'asset', plural: 'assets' },
];

const STATUS_META = {
  added: { symbol: '+', cls: 'fp-change-item--added', color: '#10b981' },
  removed: { symbol: '−', cls: 'fp-change-item--removed', color: '#ef4444' },
  changed: { symbol: '~', cls: 'fp-change-item--changed', color: '#f59e0b' },
};

/**
 * Extracts item counts from a revision snapshot payload.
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

/**
 * Renders the sidebar timeline of saved revisions.
 */
export function renderTimelineList(container, revisions, activeId, { onSelect }) {
  if (!container) return;

  if (!Array.isArray(revisions) || revisions.length === 0) {
    container.innerHTML = `<div class="fp-nav-empty">${escapeHtml(t('history.empty'))}</div>`;
    return;
  }

  container.innerHTML = revisions
    .map((rev, idx) => {
      const prevRev = revisions[idx + 1] || null;
      const visual = computeVisualDiff(rev, prevRev);
      const isLatest = idx === 0;
      const isSelected = Number(rev.id) === Number(activeId);
      const rawTs = rev.created_at_iso || rev.created_at || '';
      const timeDisplay = formatTimestampDisplay(rawTs);
      const timeLabel = timeDisplay.label;
      const timeTitle = timeDisplay.tooltip;

      let badgesHtml = '';
      if (visual.isInitial) {
        badgesHtml = `<span class="fp-delta-badge fp-delta-badge--neutral">${escapeHtml(t('history.initial'))}</span>`;
      } else if (visual.summary.total === 0) {
        badgesHtml = `<span class="fp-delta-badge fp-delta-badge--neutral">No changes</span>`;
      } else {
        if (visual.summary.added > 0) {
          badgesHtml += `<span class="fp-delta-badge fp-delta-badge--add">+${visual.summary.added}</span>`;
        }
        if (visual.summary.changed > 0) {
          badgesHtml += `<span class="fp-delta-badge fp-delta-badge--changed">~${visual.summary.changed}</span>`;
        }
        if (visual.summary.removed > 0) {
          badgesHtml += `<span class="fp-delta-badge fp-delta-badge--remove">−${visual.summary.removed}</span>`;
        }
      }

      return `
        <button type="button" class="fp-timeline-item ${isSelected ? 'is-selected' : ''}" data-rev-id="${escapeHtml(rev.id)}">
          <div class="fp-timeline-item__top">
            <span class="fp-timeline-item__id">Rev #${escapeHtml(rev.id)}</span>
            ${isLatest ? '<span class="fp-revision-latest">Latest</span>' : ''}
            <span class="fp-timeline-item__badges">${badgesHtml}</span>
          </div>
          <div class="fp-timeline-item__meta">
            <strong>${escapeHtml(rev.user_id)}</strong>
            <span aria-hidden="true">·</span>
            <time class="fp-time-toggle" data-ts="${escapeHtml(rawTs)}" title="${escapeHtml(timeTitle)}">${escapeHtml(timeLabel)}</time>
          </div>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('.fp-time-toggle').forEach((timeEl) => {
    timeEl.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      toggleExactTimestampMode();
      syncTimestampToggleElements(document);
    });
  });

  container.querySelectorAll('.fp-timeline-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const revId = parseInt(btn.dataset.revId, 10);
      if (revId > 0 && onSelect) onSelect(revId);
    });
  });
}

/**
 * Renders the human-readable clickable changelog for the currently selected revision.
 */
export function renderChangelogList(container, visualDiff, { onFocusEntry }) {
  if (!container) return;

  if (!visualDiff || !Array.isArray(visualDiff.entries) || visualDiff.entries.length === 0) {
    container.innerHTML = `<div class="fp-nav-empty">No recorded changes in this revision.</div>`;
    return;
  }

  container.innerHTML = visualDiff.entries
    .map((entry, idx) => {
      const meta = STATUS_META[entry.status] || STATUS_META.changed;
      return `
        <button type="button" class="fp-change-item ${meta.cls}" data-entry-idx="${idx}">
          <span class="fp-change-item__badge" aria-hidden="true">${meta.symbol}</span>
          <span class="fp-change-item__text">
            <span class="fp-change-item__label">${escapeHtml(entry.label)}</span>
            <span class="fp-change-item__detail">${escapeHtml(entry.detail)}</span>
          </span>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('.fp-change-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.entryIdx, 10);
      const entry = visualDiff.entries[idx];
      if (entry && onFocusEntry) onFocusEntry(entry);
    });
  });
}

// ── Time Travel Controller State ──────────────────────────────────────
let isTimeTravelActive = false;
let liveSnapshotBackup = null;
let loadedRevisions = [];
let activeRevisionId = null;
let activeViewMode = 'overlay'; // 'overlay' | 'split' | 'preview'
let splitPercent = 50;
let splitSyncTimer = null;
let stageEventsBound = false;

export function isHistoryModeActive() {
  return isTimeTravelActive;
}

function setSplitPercent(pct) {
  splitPercent = Math.max(5, Math.min(95, Math.round(pct)));
  const overlay = document.getElementById('history-split-overlay');
  const handle = document.getElementById('history-split-handle');
  if (overlay) {
    overlay.style.setProperty('--split-pct', `${splitPercent}%`);
  }
  if (handle) {
    handle.setAttribute('aria-valuenow', String(splitPercent));
  }
}

function hideSplitCurtain() {
  const overlay = document.getElementById('history-split-overlay');
  if (overlay) {
    overlay.classList.remove('visible');
    overlay.style.display = 'none';
  }
}

function buildRenderPayload(snapshotObj) {
  const snap = snapshotObj?.map_snapshot || snapshotObj || {};
  return {
    room_data: liveSnapshotBackup?.room_data || mapStore.getRoomData(),
    assets: liveSnapshotBackup?.assets || mapStore.getAssets(),
    architecture: snap.architecture || {
      floor_zones: [],
      walls: [],
      doors: [],
      furniture: [],
    },
  };
}

async function applyActiveRevisionView() {
  if (!isTimeTravelActive) return;

  const idx = loadedRevisions.findIndex((r) => Number(r.id) === Number(activeRevisionId));
  if (idx < 0) return;

  const currentRev = loadedRevisions[idx];
  const previousRev = loadedRevisions[idx + 1] || null;
  const visualDiff = computeVisualDiff(currentRev, previousRev);

  // If no previous revision exists, split mode cannot compare two states -> fall back to overlay/preview
  const effectiveMode = !previousRev && activeViewMode === 'split' ? 'preview' : activeViewMode;

  // Update banner text & mode buttons
  const bannerLabel = document.getElementById('history-banner-label');
  if (bannerLabel) {
    bannerLabel.textContent = previousRev
      ? `Rev #${currentRev.id} vs #${previousRev.id}`
      : `Rev #${currentRev.id} · Initial`;
  }

  const splitBtn = document.querySelector('#history-mode-group [data-mode="split"]');
  if (splitBtn) {
    splitBtn.disabled = !previousRev;
    splitBtn.title = previousRev ? 'Compare Before & After side-by-side' : 'No previous revision to compare';
  }

  document.querySelectorAll('#history-mode-group .fp-seg-btn').forEach((btn) => {
    const active = btn.dataset.mode === effectiveMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  // Update sidebar timeline selection & changelog
  renderTimelineList(document.getElementById('history-timeline-list'), loadedRevisions, activeRevisionId, {
    onSelect: (revId) => {
      activeRevisionId = revId;
      resetBannerRestoreState();
      applyActiveRevisionView();
    },
  });

  renderChangelogList(document.getElementById('history-changelog-list'), visualDiff, {
    onFocusEntry: (entry) => {
      const meta = STATUS_META[entry.status] || STATUS_META.changed;
      focusDiffPoint(entry.center, meta.color);
    },
  });

  const { loadMapData } = await import('./renderer.js');

  if (effectiveMode === 'split' && previousRev) {
    clearDiffOverlay();
    // 1. Render BEFORE cleanly at current camera to capture crisp snapshot
    loadMapData(buildRenderPayload(previousRev), false);
    const beforeImgData = captureViewportSnapshot();

    // 2. Render AFTER cleanly at identical camera
    loadMapData(buildRenderPayload(currentRev), false);

    // 3. Reveal Split Curtain
    const splitOverlay = document.getElementById('history-split-overlay');
    const beforeImg = document.getElementById('history-split-before-img');
    const beforeTag = document.getElementById('history-split-before-tag');
    const afterTag = document.getElementById('history-split-after-tag');

    if (beforeImg) beforeImg.src = beforeImgData;
    if (beforeTag) beforeTag.textContent = `Before · Rev #${previousRev.id}`;
    if (afterTag) afterTag.textContent = `After · Rev #${currentRev.id}`;
    if (splitOverlay) {
      splitOverlay.style.display = 'block';
      splitOverlay.classList.add('visible');
    }
    setSplitPercent(splitPercent);
  } else {
    hideSplitCurtain();
    loadMapData(buildRenderPayload(currentRev), false);
    if (effectiveMode === 'overlay') {
      renderDiffOverlay(visualDiff);
    } else {
      clearDiffOverlay();
    }
  }
}

function resetBannerRestoreState() {
  const actions = document.getElementById('history-banner-restore-wrap');
  if (!actions) return;
  actions.dataset.state = 'idle';
  actions.innerHTML = `
    <button type="button" id="btn-history-restore" class="fp-topbar__primary-btn fp-history-banner__btn">
      ${escapeHtml(t('action.restore'))}
    </button>
  `;
  const btnRestore = document.getElementById('btn-history-restore');
  btnRestore?.addEventListener('click', () => {
    if (!activeRevisionId) return;
    actions.dataset.state = 'confirming';
    // Cancel stays on the right-most slot (exact spot of Restore) so accidental double-click cancels safely
    actions.innerHTML = `
      <button type="button" id="btn-history-confirm-restore" class="fp-topbar__primary-btn fp-history-banner__btn">
        ${escapeHtml(t('action.confirm_restore'))}
      </button>
      <button type="button" id="btn-history-cancel-restore" class="fp-topbar__ghost-btn fp-history-banner__btn">
        ${escapeHtml(t('action.cancel'))}
      </button>
    `;
    const btnCancel = document.getElementById('btn-history-cancel-restore');
    const btnConfirm = document.getElementById('btn-history-confirm-restore');
    btnCancel?.focus();
    btnCancel?.addEventListener('click', resetBannerRestoreState);
    btnConfirm?.addEventListener('click', () => executeRestore(activeRevisionId, btnConfirm));
  });
}

async function executeRestore(revId, confirmBtn) {
  const room = liveSnapshotBackup?.room_data || mapStore.getRoomData();
  if (!room?.id) return;

  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Restoring...';
  }

  try {
    const restored = await api('restore_revision.php', {
      method: 'POST',
      body: JSON.stringify({ room_id: room.id, revision_id: revId }),
    });
    if (restored.status === 'success' && restored.data) {
      // Update backup to the newly restored state so exitTimeTravel keeps it
      liveSnapshotBackup = restored.data;
      await exitTimeTravel(true);

      const { loadMapData } = await import('./renderer.js');
      const { initHistory } = await import('./history.js');
      loadMapData(restored.data, false);
      initHistory();
      notify(t('history.restored', { id: revId }), 'success');
    } else {
      throw new Error(restored.error || restored.message || 'Restore failed');
    }
  } catch (err) {
    notify('Error restoring revision: ' + err.message, 'error');
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = t('action.confirm_restore');
    }
  }
}

/**
 * Exits Time Travel mode cleanly and restores the live map state onto the canvas.
 */
export async function exitTimeTravel(skipReloadLive = false) {
  if (!isTimeTravelActive) return;

  isTimeTravelActive = false;
  clearTimeout(splitSyncTimer);
  clearDiffOverlay();
  hideSplitCurtain();

  const layout = document.getElementById('main-layout');
  const panel = document.getElementById('history-panel');
  const banner = document.getElementById('history-banner');

  layout?.classList.remove('is-history');
  if (panel) {
    panel.classList.remove('visible');
    panel.style.display = 'none';
  }
  if (banner) {
    banner.classList.remove('visible');
    banner.style.display = 'none';
  }

  if (!skipReloadLive && liveSnapshotBackup) {
    const { loadMapData } = await import('./renderer.js');
    loadMapData(liveSnapshotBackup, false);
  }
  liveSnapshotBackup = null;
}

function bindSplitCurtainDrag() {
  const overlay = document.getElementById('history-split-overlay');
  const handle = document.getElementById('history-split-handle');
  if (!overlay || !handle) return;

  let dragging = false;

  const updateFromClientX = (clientX) => {
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(pct);
  };

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  });

  const stopDrag = () => {
    dragging = false;
  };
  handle.addEventListener('pointerup', stopDrag);
  handle.addEventListener('pointercancel', stopDrag);

  handle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPercent(splitPercent - 5);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPercent(splitPercent + 5);
    }
  });
}

async function bindStageSplitResync() {
  if (stageEventsBound) return;
  const { getStage } = await import('./engine.js');
  const stage = getStage();
  if (!stage) return;

  stageEventsBound = true;
  const scheduleSync = () => {
    if (!isTimeTravelActive || activeViewMode !== 'split') return;
    clearTimeout(splitSyncTimer);
    splitSyncTimer = setTimeout(() => {
      if (isTimeTravelActive && activeViewMode === 'split') {
        applyActiveRevisionView();
      }
    }, 150);
  };

  stage.on('dragend.historySplit wheel.historySplit', scheduleSync);
}

export function bindHistoryModal() {
  const btnHistory = document.getElementById('btn-history');
  const panel = document.getElementById('history-panel');
  const banner = document.getElementById('history-banner');
  const btnPanelClose = document.getElementById('history-panel-close');
  const btnBannerExit = document.getElementById('btn-history-exit');
  const timelineList = document.getElementById('history-timeline-list');
  const changelogList = document.getElementById('history-changelog-list');

  bindExportPopover();
  bindSplitCurtainDrag();

  if (!btnHistory || !panel || !banner) return;

  btnPanelClose?.addEventListener('click', () => exitTimeTravel());
  btnBannerExit?.addEventListener('click', () => exitTimeTravel());

  document.querySelectorAll('#history-mode-group .fp-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      activeViewMode = btn.dataset.mode || 'overlay';
      applyActiveRevisionView();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isTimeTravelActive) {
      exitTimeTravel();
    }
  });

  btnHistory.addEventListener('click', async () => {
    if (isTimeTravelActive) {
      await exitTimeTravel();
      return;
    }

    if (!(await checkEditMode())) return;

    const room = mapStore.getRoomData();
    if (!room?.id) {
      notify('No room loaded to view history.', 'warning');
      return;
    }

    // Snapshot live state BEFORE entering Time Travel
    const { serializeMapState } = await import('./history.js');
    const serialized = serializeMapState();
    liveSnapshotBackup = {
      room_data: room,
      assets: mapStore.getAssets(),
      architecture: {
        floor_zones: serialized.floor_zones || [],
        walls: serialized.walls || [],
        doors: serialized.doors || [],
        furniture: serialized.furniture || [],
        ...(serialized.underlay ? { underlay: serialized.underlay } : {}),
      },
    };

    isTimeTravelActive = true;
    activeViewMode = 'overlay';
    splitPercent = 50;

    const layout = document.getElementById('main-layout');
    layout?.classList.add('is-history');
    panel.style.display = 'flex';
    panel.classList.add('visible');
    banner.style.display = 'flex';
    banner.classList.add('visible');

    resetBannerRestoreState();
    await bindStageSplitResync();

    if (timelineList) timelineList.innerHTML = '<div class="fp-nav-empty">Loading revisions...</div>';
    if (changelogList) changelogList.innerHTML = '';

    try {
      const res = await api(`get_revisions.php?room_id=${encodeURIComponent(room.id)}`);
      loadedRevisions = res?.data || [];

      if (loadedRevisions.length === 0) {
        if (timelineList) {
          timelineList.innerHTML = `<div class="fp-nav-empty">${escapeHtml(t('history.empty'))}</div>`;
        }
        const bannerLabel = document.getElementById('history-banner-label');
        if (bannerLabel) bannerLabel.textContent = 'No revisions yet';
        const btnRestore = document.getElementById('btn-history-restore');
        if (btnRestore) btnRestore.disabled = true;
        return;
      }

      activeRevisionId = loadedRevisions[0].id;
      await applyActiveRevisionView();
    } catch (err) {
      if (timelineList) {
        timelineList.innerHTML = `<div class="fp-nav-empty fp-text-danger">${escapeHtml(err.message)}</div>`;
      }
    }
  });
}
