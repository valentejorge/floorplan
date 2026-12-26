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
    // Simulate CSS rule `.fp-dropdown__panel { display: none; }`
    const style = document.createElement('style');
    style.textContent = '.fp-dropdown__panel { display: none; }';
    document.head.appendChild(style);
    bindViewFilters();
  });

  it('opens dropdown on the very first click and closes on second click', () => {
    const btn = document.getElementById('btn-view-filters');
    const dropdown = document.getElementById('view-filters-dropdown');

    btn.click();
    expect(dropdown.style.display).toBe('block');

    btn.click();
    expect(dropdown.style.display).toBe('none');
  });
});
