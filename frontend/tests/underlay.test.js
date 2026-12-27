import { describe, it, expect, beforeEach } from 'vitest';
import {
  normalizeUnderlayData,
  computeUnderlayTargetSize,
  loadUnderlay,
  clearUnderlay,
  bindUnderlayControls,
} from '../src/tools/underlay.js';
import { mountAppShell } from '../src/template.js';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('tools/underlay', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="floorplan-root"></div>';
    mountAppShell(document.getElementById('floorplan-root'));
    clearUnderlay(false);
  });

  it('validates raster data URIs and clamps opacity/scale safely', () => {
    const clean = normalizeUnderlayData({
      src: TINY_PNG,
      name: 'office-plan.png',
      x: 50,
      y: 75,
      scale: 12, // clamped to 5
      opacity: 0.01, // clamped to 0.05
      visible: true,
      locked: false,
    });

    expect(clean).toEqual({
      src: TINY_PNG,
      name: 'office-plan.png',
      x: 50,
      y: 75,
      scale: 5,
      opacity: 0.05,
      visible: true,
      locked: false,
    });
  });

  it('rejects non-raster, external URLs, and SVG XSS data URIs', () => {
    expect(normalizeUnderlayData(null)).toBeNull();
    expect(normalizeUnderlayData({ src: 'https://evil.example/img.png' })).toBeNull();
    expect(normalizeUnderlayData({ src: 'data:image/svg+xml;base64,PHN2Zy8+' })).toBeNull();
    expect(normalizeUnderlayData({ src: 'javascript:alert(1)' })).toBeNull();
  });

  it('scales oversized blueprints down proportionally to MAX_UNDERLAY_DIMENSION', () => {
    expect(computeUnderlayTargetSize(1200, 800, 2000)).toEqual({ width: 1200, height: 800 });
    expect(computeUnderlayTargetSize(4000, 2000, 2000)).toEqual({ width: 2000, height: 1000 });
    expect(computeUnderlayTargetSize(1500, 3000, 2000)).toEqual({ width: 1000, height: 2000 });
  });

  it('mounts Blueprint Underlay in Layers tab with hidden file input and Figma-style disclosure toggle', () => {
    bindUnderlayControls();

    const fileInput = document.getElementById('underlay-file-input');
    const controls = document.getElementById('underlay-controls');
    const sliders = document.getElementById('underlay-sliders');
    const expandBtn = document.getElementById('btn-underlay-expand');
    const tabDot = document.getElementById('layers-tab-underlay-dot');

    expect(fileInput.classList.contains('fp-file-input-hidden')).toBe(true);
    expect(fileInput.style.display).toBe('none');
    expect(tabDot.classList.contains('is-visible')).toBe(false);

    // Loading a saved room blueprint starts collapsed to preserve Layers tree space
    loadUnderlay({ src: TINY_PNG, name: 'floor-3.png', opacity: 0.4, scale: 1.2 });
    expect(controls.style.display).toBe('flex');
    expect(controls.classList.contains('is-expanded')).toBe(false);
    expect(sliders.style.display).toBe('none');
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    expect(tabDot.classList.contains('is-visible')).toBe(true);

    // Clicking the disclosure chevron expands opacity & scale controls
    expandBtn.click();
    expect(controls.classList.contains('is-expanded')).toBe(true);
    expect(sliders.style.display).toBe('flex');
    expect(expandBtn.getAttribute('aria-expanded')).toBe('true');

    // Fresh import (`expandControls: true`) starts expanded immediately
    clearUnderlay(false);
    expect(tabDot.classList.contains('is-visible')).toBe(false);
    loadUnderlay({ src: TINY_PNG, name: 'new-plan.png' }, { expandControls: true });
    expect(controls.classList.contains('is-expanded')).toBe(true);
    expect(sliders.style.display).toBe('flex');
  });
});
