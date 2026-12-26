import { describe, it, expect, beforeEach } from 'vitest';
import { mountAppShell } from '../src/template.js';
import { mapStore } from '../src/state/map-store.js';
import { bindViewFilters } from '../src/view-filters.js';

describe('view-filters dropdown', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="floorplan-root"></div>';
    mountAppShell();
    mapStore.reset();
    const style = document.createElement('style');
    style.textContent = '.fp-dropdown__panel { display: none; }';
    document.head.appendChild(style);
    bindViewFilters();
  });

  it('opens dropdown on the very first click and syncs aria-expanded', () => {
    const btn = document.getElementById('btn-view-filters');
    const dropdown = document.getElementById('view-filters-dropdown');

    expect(btn.getAttribute('aria-expanded')).toBe('false');

    btn.click();
    expect(dropdown.style.display).toBe('block');
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    btn.click();
    expect(dropdown.style.display).toBe('none');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('updates the active filter count badge when checkboxes toggle and clear', () => {
    const badge = document.getElementById('view-filters-badge');
    const cbHost = document.getElementById('filter-hostname');
    const cbIp = document.getElementById('filter-ip');

    expect(badge.style.display).toBe('none');

    cbHost.checked = true;
    cbHost.dispatchEvent(new Event('change'));
    expect(badge.style.display).toBe('inline-flex');
    expect(badge.textContent).toBe('1');

    cbIp.checked = true;
    cbIp.dispatchEvent(new Event('change'));
    expect(badge.textContent).toBe('2');

    document.getElementById('btn-clear-filters').click();
    expect(badge.style.display).toBe('none');
    expect(badge.textContent).toBe('0');
  });
});
