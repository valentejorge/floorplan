import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildExportFilename,
  buildExportHeaderText,
  normalizeExportOptions,
  composeExportCanvas,
  readExportOptionsFromDom,
  bindExportPopover,
} from '../src/export.js';
import { mountAppShell } from '../src/template.js';

describe('export utilities', () => {
  it('builds clean slugged PNG filenames from room metadata', () => {
    expect(
      buildExportFilename({
        building_name: 'HQ Tower',
        floor_name: 'Floor 1 - Lobby & Service',
        name: 'Main Reception',
      })
    ).toBe('hq-tower-floor-1-lobby-service-main-reception.png');
  });

  it('falls back to floorplan.png when metadata is missing', () => {
    expect(buildExportFilename(null)).toBe('floorplan.png');
    expect(buildExportFilename({})).toBe('floorplan.png');
  });

  it('normalizes export options with safe print-ready defaults', () => {
    expect(normalizeExportOptions()).toEqual({
      background: 'white',
      includeHeader: true,
      includeLegend: true,
      includeUnderlay: false,
      pixelRatio: 2,
    });
    expect(
      normalizeExportOptions({
        background: 'transparent',
        includeHeader: false,
        includeLegend: false,
        includeUnderlay: true,
        pixelRatio: 3,
      })
    ).toEqual({
      background: 'transparent',
      includeHeader: false,
      includeLegend: false,
      includeUnderlay: true,
      pixelRatio: 3,
    });
    expect(normalizeExportOptions({ background: 'invalid', pixelRatio: 99 }).pixelRatio).toBe(2);
    expect(normalizeExportOptions({ background: 'invalid' }).background).toBe('white');
  });

  it('formats header title and location subtitle cleanly', () => {
    expect(
      buildExportHeaderText({
        building_name: 'HQ Tower',
        floor_name: 'Floor 1',
        name: 'IT Service Desk',
      })
    ).toEqual({
      title: 'IT Service Desk',
      subtitle: 'HQ Tower › Floor 1',
    });
    expect(buildExportHeaderText(null)).toEqual({
      title: 'Floorplan',
      subtitle: 'OCS Inventory',
    });
  });

  it('computes composed canvas dimensions for header, legend, and HD scale', () => {
    const mockScene = { width: 800, height: 500 };
    const full = composeExportCanvas(mockScene, { name: 'NOC' }, { pixelRatio: 2, includeHeader: true, includeLegend: true });
    expect(full.headerHeight).toBe(128);
    expect(full.legendHeight).toBe(88);
    expect(full.width).toBe(1240); // minPrintWidth = 620 * 2
    expect(full.height).toBe(128 + 500 + 80 + 88);

    const bare = composeExportCanvas(mockScene, { name: 'NOC' }, { pixelRatio: 3, includeHeader: false, includeLegend: false });
    expect(bare.headerHeight).toBe(0);
    expect(bare.legendHeight).toBe(0);
    expect(bare.width).toBe(800 + 24 * 3 * 2);
    expect(bare.height).toBe(500 + 20 * 3 * 2);
  });
});

describe('export popover UI', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="floorplan-root"></div>';
    mountAppShell(document.getElementById('floorplan-root'));
    bindExportPopover();
  });

  it('toggles open/close on click and Escape, and reflects option choices in DOM', () => {
    const btn = document.getElementById('btn-export-png');
    const panel = document.getElementById('export-dropdown');

    expect(window.getComputedStyle(panel).display).toBe('none');
    btn.click();
    expect(panel.style.display).toBe('block');
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    // Toggle Transparent background, Print HD 3x, and uncheck Legend
    panel.querySelector('#export-bg-group [data-value="transparent"]').click();
    panel.querySelector('#export-scale-group [data-value="3"]').click();
    const legendCb = document.getElementById('export-opt-legend');
    legendCb.checked = false;

    expect(readExportOptionsFromDom()).toEqual({
      background: 'transparent',
      includeHeader: true,
      includeLegend: false,
      includeUnderlay: false,
      pixelRatio: 3,
    });

    // Escape closes the popover
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel.style.display).toBe('none');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });
});
