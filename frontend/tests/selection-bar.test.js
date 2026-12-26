import { describe, it, expect } from 'vitest';
import { computeSelectionBarPosition } from '../src/panels/selection-bar.js';

describe('panels/selection-bar positioning', () => {
  const canvas = { width: 1200, height: 800 };
  const bar = { width: 240, height: 36 };

  it('centers the floating action bar directly above the selected node', () => {
    const pos = computeSelectionBarPosition({ x: 400, y: 300, width: 80, height: 60 }, canvas, bar, 292);
    // centerX = 440, left = 440 - 120 = 320; top = 300 - 36 - 12 = 252
    expect(pos).toEqual({ left: 320, top: 252 });
  });

  it('flips below the selection when near the top edge of the canvas', () => {
    const pos = computeSelectionBarPosition({ x: 400, y: 40, width: 80, height: 50 }, canvas, bar, 292);
    // top would be 40 - 36 - 12 = -8 < 56 -> flips below: 40 + 50 + 12 = 102
    expect(pos).toEqual({ left: 320, top: 102 });
  });

  it('clamps horizontally away from the right studio dock and left edge', () => {
    const nearLeft = computeSelectionBarPosition({ x: 5, y: 300, width: 40, height: 40 }, canvas, bar, 292);
    expect(nearLeft.left).toBe(12);

    const nearRight = computeSelectionBarPosition({ x: 880, y: 300, width: 60, height: 40 }, canvas, bar, 292);
    // maxRight = 1200 - 292 - 12 = 896 -> max left = 896 - 240 = 656
    expect(nearRight.left).toBe(656);
  });
});
