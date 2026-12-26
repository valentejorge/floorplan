/**
 * view-filters.js — View filter checkboxes synchronized with centralized mapStore.
 */
import { mapStore } from './state/map-store.js';

const FILTER_IDS = ['filter-hostname', 'filter-ip', 'filter-mac', 'filter-user'];

export function getFilters() {
  return mapStore.getViewFilters();
}

function syncFilterBadge(filters) {
  const badge = document.getElementById('view-filters-badge');
  const clearBtn = document.getElementById('btn-clear-filters');
  const activeCount = FILTER_IDS.filter((id) => Boolean(filters[id])).length;
  if (badge) {
    badge.textContent = String(activeCount);
    badge.style.display = activeCount > 0 ? 'inline-flex' : 'none';
  }
  if (clearBtn) {
    clearBtn.style.visibility = activeCount > 0 ? 'visible' : 'hidden';
  }
}

export function bindViewFilters() {
  const btn = document.getElementById('btn-view-filters');
  const dropdown = document.getElementById('view-filters-dropdown');

  const viewFilters = mapStore.loadViewFilters();
  syncFilterBadge(viewFilters);

  const setOpen = (open) => {
    if (!dropdown) return;
    dropdown.style.display = open ? 'block' : 'none';
    btn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      const exportPanel = document.getElementById('export-dropdown');
      const exportBtn = document.getElementById('btn-export-png');
      if (exportPanel) {
        exportPanel.classList.remove('is-open');
        exportPanel.style.display = 'none';
      }
      exportBtn?.setAttribute('aria-expanded', 'false');
    }
  };

  FILTER_IDS.forEach((id) => {
    const cb = document.getElementById(id);
    if (cb) {
      cb.checked = Boolean(viewFilters[id]);
      cb.addEventListener('change', (e) => {
        mapStore.setViewFilter(id, e.target.checked);
        syncFilterBadge(mapStore.getViewFilters());
        import('./renderer.js').then(({ forceRenderLabels }) => {
          forceRenderLabels();
        });
      });
    }
  });

  btn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!dropdown) return;
    const isHidden = window.getComputedStyle(dropdown).display === 'none';
    setOpen(isHidden);
  });

  const btnClear = document.getElementById('btn-clear-filters');
  btnClear?.addEventListener('click', (e) => {
    e.stopPropagation();
    mapStore.clearViewFilters();
    syncFilterBadge(mapStore.getViewFilters());
    FILTER_IDS.forEach((id) => {
      const cb = document.getElementById(id);
      if (cb) cb.checked = false;
    });
    import('./renderer.js').then(({ forceRenderLabels }) => {
      forceRenderLabels();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dropdown && dropdown.style.display === 'block') {
      setOpen(false);
    }
  });

  document.addEventListener('click', (e) => {
    if (dropdown && dropdown.style.display === 'block' && !dropdown.contains(e.target) && !btn?.contains(e.target)) {
      setOpen(false);
    }
  });
}
