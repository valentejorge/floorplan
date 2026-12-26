import { describe, it, expect } from 'vitest';
import { normalizeUnderlayData, computeUnderlayTargetSize } from '../src/tools/underlay.js';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('tools/underlay', () => {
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
});
