import { describe, it, expect } from 'vitest';
import {
  computeAlignedPositions,
  computeFloorRect,
  snapValue,
  computeNudgeDelta,
  buildDuplicatePayload,
} from '../src/tools/geometry.js';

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

  it('computes arrow key nudge deltas with grid step and fine Shift step', () => {
    expect(computeNudgeDelta('ArrowLeft', false, 20)).toEqual({ dx: -20, dy: 0 });
    expect(computeNudgeDelta('ArrowRight', false, 20)).toEqual({ dx: 20, dy: 0 });
    expect(computeNudgeDelta('ArrowUp', true, 20)).toEqual({ dx: 0, dy: -5 });
    expect(computeNudgeDelta('ArrowDown', true, 20)).toEqual({ dx: 0, dy: 5 });
    expect(computeNudgeDelta('Enter', false, 20)).toBeNull();
  });

  it('builds duplicate furniture payloads with offset and stripped hardware assignment', () => {
    const original = {
      id: 'f-1',
      type: 'desk_straight',
      x: 100,
      y: 200,
      assigned_hardware: [{ hardware_id: 99, hardware_name: 'PC-99' }],
    };

    const dup = buildDuplicatePayload(original, 'copy-1', 20);
    expect(dup.id).toBe('copy-1');
    expect(dup.x).toBe(120);
    expect(dup.y).toBe(220);
    // Hardware cannot be duplicated across two desks (UNIQUE hardware_id)
    expect(dup.assigned_hardware).toEqual([]);
    // Original must remain untouched
    expect(original.assigned_hardware).toHaveLength(1);
  });
});
