/**
 * view-filters.js — View filter checkboxes synchronized with centralized mapStore.
 */
import { mapStore } from './state/map-store.js';

const FILTER_IDS = ['filter-hostname', 'filter-ip', 'filter-mac', 'filter-user'];

export function getFilters() {
  return mapStore.getViewFilters();
}

export function bindViewFilters() {
  const btn = document.getElementById('btn-view-filters');
  const dropdown = document.getElementById('view-filters-dropdown');

  const viewFilters = mapStore.loadViewFilters();

  FILTER_IDS.forEach((id) => {
    const cb = document.getElementById(id);
    if (cb) {
      cb.checked = Boolean(viewFilters[id]);
      cb.addEventListener('change', (e) => {
        mapStore.setViewFilter(id, e.target.checked);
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
    dropdown.style.display = isHidden ? 'block' : 'none';
  });

  const btnClear = document.getElementById('btn-clear-filters');
  btnClear?.addEventListener('click', (e) => {
    e.stopPropagation();
    mapStore.clearViewFilters();
    FILTER_IDS.forEach((id) => {
      const cb = document.getElementById(id);
      if (cb) cb.checked = false;
    });
    import('./renderer.js').then(({ forceRenderLabels }) => {
      forceRenderLabels();
    });
  });

  document.addEventListener('click', (e) => {
    if (dropdown && dropdown.style.display === 'block' && !dropdown.contains(e.target) && !btn?.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  });
}
