import { describe, it, expect } from 'vitest';
import { computeAlignedPositions, computeFloorRect, snapValue } from '../src/tools/geometry.js';

describe('tools/geometry', () => {
  it('snaps coordinates to the configured grid size', () => {
    expect(snapValue(29, 20)).toBe(20);
    expect(snapValue(31, 20)).toBe(40);
    expect(snapValue(-12, 20)).toBe(-20);
  });

  it('normalizes floor zone rectangles drawn in any drag direction', () => {
    expect(computeFloorRect({ x: 100, y: 200 }, { x: 40, y: 80 })).toEqual({
      x: 40,
      y: 80,
      width: 60,
      height: 120,
    });
  });

  it('aligns multiple node positions across all 6 directions', () => {
    const pts = [
      { x: 10, y: 100 },
      { x: 50, y: 40 },
      { x: 90, y: 160 },
    ];

    expect(computeAlignedPositions(pts, 'left').map((p) => p.x)).toEqual([10, 10, 10]);
    expect(computeAlignedPositions(pts, 'right').map((p) => p.x)).toEqual([90, 90, 90]);
    expect(computeAlignedPositions(pts, 'center').map((p) => p.x)).toEqual([50, 50, 50]);
    expect(computeAlignedPositions(pts, 'top').map((p) => p.y)).toEqual([40, 40, 40]);
    expect(computeAlignedPositions(pts, 'bottom').map((p) => p.y)).toEqual([160, 160, 160]);
    expect(computeAlignedPositions(pts, 'middle').map((p) => p.y)).toEqual([100, 100, 100]);
  });

  it('returns copies untouched when fewer than 2 points are given', () => {
    expect(computeAlignedPositions([{ x: 10, y: 20 }], 'left')).toEqual([{ x: 10, y: 20 }]);
  });
});
