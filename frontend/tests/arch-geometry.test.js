import { describe, it, expect } from 'vitest';
import {
  extractWallVertices,
  findNearestWallVertex,
  computeSegmentMetrics,
  projectPointToSegment,
  findNearestWallSnap,
  insertWallVertex,
} from '../src/tools/arch-geometry.js';

describe('tools/arch-geometry', () => {
  it('extracts world-space wall vertices accounting for node offset and scale', () => {
    const verts = extractWallVertices({
      id: 'w1',
      x: 100,
      y: 50,
      scaleX: 2,
      scaleY: 1,
      points: [0, 0, 50, 0, 50, 100],
    });

    expect(verts).toEqual([
      { x: 100, y: 50, wallId: 'w1', vertexIndex: 0 },
      { x: 200, y: 50, wallId: 'w1', vertexIndex: 1 },
      { x: 200, y: 150, wallId: 'w1', vertexIndex: 2 },
    ]);
  });

  it('snaps to nearest existing wall corner or closes the active room loop', () => {
    const walls = [{ id: 'w1', points: [0, 0, 200, 0, 200, 120] }];

    const corner = findNearestWallVertex({ x: 194, y: 5 }, walls, 16);
    expect(corner).toMatchObject({ x: 200, y: 0, isLoopClose: false });

    const loopClose = findNearestWallVertex({ x: 6, y: 4 }, [], 16, { loopOrigin: { x: 0, y: 0 } });
    expect(loopClose).toMatchObject({ x: 0, y: 0, isLoopClose: true });

    expect(findNearestWallVertex({ x: 100, y: 100 }, walls, 16)).toBeNull();
  });

  it('computes segment length in px/meters, midpoint, and normalized angle', () => {
    const horiz = computeSegmentMetrics({ x: 0, y: 100 }, { x: 240, y: 100 }, 40);
    expect(horiz.lengthPx).toBe(240);
    expect(horiz.lengthMeters).toBe(6);
    expect(horiz.angleDeg).toBe(0);
    expect(horiz.midX).toBe(120);
    expect(horiz.midY).toBe(100);
    expect(horiz.label).toBe('6.0m (240px) · 0°');

    const vertDown = computeSegmentMetrics({ x: 100, y: 0 }, { x: 100, y: 120 }, 40);
    expect(vertDown.angleDeg).toBe(90);
    expect(vertDown.lengthMeters).toBe(3);
  });

  it('projects a point orthogonally onto a wall segment and auto-aligns Door/Window rotation', () => {
    const proj = projectPointToSegment({ x: 120, y: 18 }, 0, 0, 200, 0);
    expect(proj.x).toBe(120);
    expect(proj.y).toBe(0);
    expect(proj.dist).toBe(18);
    expect(proj.angleDeg).toBe(0);

    const walls = [
      { id: 'w-horiz', points: [0, 0, 300, 0] },
      { id: 'w-vert', points: [300, 0, 300, 200] },
    ];

    const snapVert = findNearestWallSnap({ x: 285, y: 110 }, walls, 36);
    expect(snapVert).toMatchObject({ x: 300, y: 110, angleDeg: 90, wallId: 'w-vert' });

    expect(findNearestWallSnap({ x: 150, y: 150 }, walls, 36)).toBeNull();
  });

  it('inserts a new corner vertex cleanly into a wall polyline at the given segment index', () => {
    expect(insertWallVertex([0, 0, 200, 0, 200, 100], 0, 100, 0)).toEqual([
      0, 0, 100, 0, 200, 0, 200, 100,
    ]);
  });
});
