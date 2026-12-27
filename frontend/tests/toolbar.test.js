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
    const layersPanel = document.getElementById('layers-tab-panel');
    const underlayPanel = document.getElementById('underlay-panel');

    expect(buildPanel.style.display).toBe('flex');
    expect(furnPanel.style.display).toBe('none');
    expect(buildPanel.contains(underlayPanel)).toBe(false);
    expect(layersPanel.contains(underlayPanel)).toBe(true);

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

  it('activates Wall/Floor/Opening styles only when their tool is active and clears active highlights in Select mode', () => {
    const wallBtn = document.querySelector('#wall-type-picker .fp-wall-option[data-type="glass"]');
    const floorBtn = document.querySelector('#floor-color-picker .fp-floor-option[data-color="#8fa8c8"]');
    const doorBtn = document.querySelector('#opening-picker .fp-opening-option[data-opening="door"]');
    const hint = document.getElementById('build-active-hint');
    const stopBtn = document.getElementById('btn-stop-draw');

    // Entering Edit Mode defaults to Select tool: NO Build option should look falsely selected
    expect(mapStore.getActiveTool()).toBe('select');
    expect(document.querySelectorAll('.fp-wall-option.active, .fp-floor-option.active, .fp-opening-option.active').length).toBe(0);

    wallBtn.click();
    expect(mapStore.getActiveTool()).toBe('wall');
    expect(wallBtn.classList.contains('active')).toBe(true);
    expect(hint.style.display).toBe('flex');
    expect(hint.textContent).toContain('Drawing Wall');

    floorBtn.click();
    expect(mapStore.getActiveTool()).toBe('floor');
    expect(wallBtn.classList.contains('active')).toBe(false);
    expect(floorBtn.classList.contains('active')).toBe(true);
    expect(hint.textContent).toContain('Drawing Floor Zone');

    doorBtn.click();
    expect(mapStore.getActiveTool()).toBe('furniture');
    expect(floorBtn.classList.contains('active')).toBe(false);
    expect(doorBtn.classList.contains('active')).toBe(true);

    stopBtn.click();
    expect(mapStore.getActiveTool()).toBe('select');
    expect(document.querySelectorAll('.fp-wall-option.active, .fp-floor-option.active, .fp-opening-option.active').length).toBe(0);
    expect(hint.style.display).toBe('none');
  });
});
