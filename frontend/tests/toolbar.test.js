import { describe, it, expect, beforeEach } from 'vitest';
import { mountAppShell } from '../src/template.js';
import { bindToolbar, setActiveEditTab } from '../src/toolbar.js';
import { mapStore } from '../src/state/map-store.js';

describe('Canva-style Edit Mode 4-tab studio dock & bottom pill', () => {
  beforeEach(() => {
    mapStore.reset();
    document.body.innerHTML = '<div id="floorplan-root"></div>';
    mountAppShell(document.getElementById('floorplan-root'));
    bindToolbar();
    document.getElementById('main-layout').classList.add('is-editing');
    mapStore.setEditMode(true);
  });

  it('opens Build tab on entering Edit Mode and switches cleanly across all 4 studio tabs', () => {
    const buildPanel = document.getElementById('build-tab-panel');
    const furnPanel = document.getElementById('furniture-catalog-panel');
    const assetsPanel = document.getElementById('assets-catalog-panel');
    const layersPanel = document.getElementById('layers-body');

    expect(buildPanel.style.display).toBe('flex');
    expect(furnPanel.style.display).toBe('none');

    setActiveEditTab('furniture');
    expect(furnPanel.style.display).toBe('flex');
    expect(buildPanel.style.display).toBe('none');

    setActiveEditTab('assets');
    expect(assetsPanel.style.display).toBe('flex');
    expect(furnPanel.style.display).toBe('none');

    setActiveEditTab('layers');
    expect(layersPanel.style.display).toBe('flex');
    expect(assetsPanel.style.display).toBe('none');
  });

  it('activates Wall/Floor drawing directly when clicking a Build style and stops via Done button', () => {
    const wallBtn = document.querySelector('#wall-type-picker .fp-wall-option[data-type="glass"]');
    const hint = document.getElementById('build-active-hint');
    const stopBtn = document.getElementById('btn-stop-draw');

    wallBtn.click();
    expect(mapStore.getActiveTool()).toBe('wall');
    expect(hint.style.display).toBe('flex');
    expect(hint.textContent).toContain('Drawing Wall');

    const floorBtn = document.querySelector('#floor-color-picker .fp-floor-option[data-color="#8fa8c8"]');
    floorBtn.click();
    expect(mapStore.getActiveTool()).toBe('floor');
    expect(hint.textContent).toContain('Drawing Floor Zone');

    stopBtn.click();
    expect(mapStore.getActiveTool()).toBe('select');
    expect(hint.style.display).toBe('none');
  });
});
