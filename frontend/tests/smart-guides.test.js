import { describe, it, expect } from 'vitest';
import { rectToSnapBox, computeSmartGuides } from '../src/tools/smart-guides.js';
import { computeDistributedPositions } from '../src/tools/geometry.js';

describe('tools/smart-guides', () => {
  it('snaps moving node to nearest vertical and horizontal target edges within threshold', () => {
    const moving = rectToSnapBox({ x: 103, y: 197, width: 60, height: 40 });
    const targets = [
      rectToSnapBox({ x: 100, y: 80, width: 60, height: 40 }), // left = 100 (diff -3)
      rectToSnapBox({ x: 260, y: 200, width: 60, height: 40 }), // top = 200 (diff +3)
    ];

    const res = computeSmartGuides(moving, targets, 6);
    expect(res.dx).toBe(-3);
    expect(res.dy).toBe(3);
    expect(res.guides).toHaveLength(2);
    expect(res.guides.find((g) => g.orientation === 'vertical').pos).toBe(100);
    expect(res.guides.find((g) => g.orientation === 'horizontal').pos).toBe(200);
  });

  it('snaps centers together cleanly when aligned horizontally or vertically', () => {
    const moving = rectToSnapBox({ x: 72, y: 300, width: 60, height: 40 }); // center = 102
    const target = rectToSnapBox({ x: 80, y: 100, width: 40, height: 40 }); // center = 100

    const res = computeSmartGuides(moving, [target], 6);
    expect(res.dx).toBe(-2);
    expect(res.dy).toBe(0);
    expect(res.guides).toHaveLength(1);
    expect(res.guides[0].orientation).toBe('vertical');
    expect(res.guides[0].pos).toBe(100);
  });

  it('returns zero delta and no guides when targets are outside threshold', () => {
    const moving = rectToSnapBox({ x: 100, y: 100, width: 40, height: 40 });
    const target = rectToSnapBox({ x: 300, y: 400, width: 40, height: 40 });

    const res = computeSmartGuides(moving, [target], 6);
    expect(res).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});

describe('computeDistributedPositions', () => {
  it('distributes 3+ nodes evenly along horizontal axis while preserving original array order', () => {
    // Unsorted input order: right-most at index 0, middle at index 1, left-most at index 2, fourth at index 3
    const pts = [
      { x: 400, y: 50 },
      { x: 140, y: 80 },
      { x: 100, y: 20 },
      { x: 360, y: 90 },
    ];

    const out = computeDistributedPositions(pts, 'horizontal');
    // Min=100, Max=400, step=100 -> sorted targets: 100, 200, 300, 400
    expect(out).toEqual([
      { x: 400, y: 50 },
      { x: 200, y: 80 },
      { x: 100, y: 20 },
      { x: 300, y: 90 },
    ]);
  });

  it('distributes 3+ nodes evenly along vertical axis', () => {
    const pts = [
      { x: 10, y: 0 },
      { x: 20, y: 15 },
      { x: 30, y: 100 },
    ];
    const out = computeDistributedPositions(pts, 'vertical');
    expect(out.map((p) => p.y)).toEqual([0, 50, 100]);
  });

  it('leaves fewer than 3 nodes untouched', () => {
    const pts = [
      { x: 10, y: 20 },
      { x: 90, y: 80 },
    ];
    expect(computeDistributedPositions(pts, 'horizontal')).toEqual(pts);
  });
});
