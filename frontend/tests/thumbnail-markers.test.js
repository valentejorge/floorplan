import { describe, it, expect } from 'vitest';
import { computeNormalizedMarker } from '../src/engine.js';

describe('engine thumbnail marker normalization', () => {
  it('computes exact percentage bounding box relative to cropped thumbnail rect', () => {
    const crop = { x: 60, y: 60, width: 1000, height: 500 };
    const desk = { x: 260, y: 160, width: 160, height: 80 };

    // With 5px padding: x=[255..425] -> [19.5%..36.5%] (width 17%), y=[155..245] -> [19%..37%] (height 18%)
    const marker = computeNormalizedMarker(desk, crop, 5);
    expect(marker).toEqual({
      left: 19.5,
      top: 19,
      width: 17,
      height: 18,
    });
  });

  it('clamps markers cleanly within [0, 100] and rejects invalid bounds', () => {
    const crop = { x: 100, y: 100, width: 400, height: 400 };
    const edgeItem = { x: 98, y: 98, width: 40, height: 40 };

    const clamped = computeNormalizedMarker(edgeItem, crop, 10);
    expect(clamped.left).toBe(0);
    expect(clamped.top).toBe(0);
    expect(clamped.width).toBeGreaterThan(0);
    expect(clamped.height).toBeGreaterThan(0);

    expect(computeNormalizedMarker(null, crop)).toBeNull();
    expect(computeNormalizedMarker(edgeItem, { x: 0, y: 0, width: 0, height: 100 })).toBeNull();
  });
});
