import { describe, it, expect } from 'vitest';
import {
  extractWallVertices,
  findNearestWallVertex,
  computeSegmentMetrics,
  projectPointToSegment,
  findNearestWallSnap,
  findNearestWallMountSnap,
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
    const horiz = computeSegmentMetrics({ x: 0, y: 100 }, { x: 240, y: 100 }, 100);
    expect(horiz.lengthPx).toBe(240);
    expect(horiz.lengthMeters).toBe(2.4);
    expect(horiz.angleDeg).toBe(0);
    expect(horiz.midX).toBe(120);
    expect(horiz.midY).toBe(100);
    expect(horiz.label).toBe('2.4m (240px) · 0°');

    const vertDown = computeSegmentMetrics({ x: 100, y: 0 }, { x: 100, y: 120 }, 100);
    expect(vertDown.angleDeg).toBe(90);
    expect(vertDown.lengthMeters).toBe(1.2);
  });

  it('projects a point orthogonally onto a wall segment and swings doors toward the cursor side', () => {
    // Wall from (0,0) -> (200,0): pointer below (y = +18) swings door downward (180°); above (y = -18) swings upward (0°)
    const projBelow = projectPointToSegment({ x: 120, y: 18 }, 0, 0, 200, 0);
    expect(projBelow.x).toBe(120);
    expect(projBelow.y).toBe(0);
    expect(projBelow.dist).toBe(18);
    expect(projBelow.angleDeg).toBe(180);

    const projAbove = projectPointToSegment({ x: 120, y: -18 }, 0, 0, 200, 0);
    expect(projAbove.angleDeg).toBe(0);

    const walls = [
      { id: 'w-horiz', points: [0, 0, 300, 0] },
      { id: 'w-vert', points: [300, 0, 300, 200] },
    ];

    // Vertical wall going down (300,0)->(300,200): pointer inside room to the left (x=285) -> swings inward (270°)
    const snapVertInward = findNearestWallSnap({ x: 285, y: 110 }, walls, 36);
    expect(snapVertInward).toMatchObject({ x: 300, y: 110, angleDeg: 270, wallId: 'w-vert' });

    // Pointer outside room to the right (x=315) -> swings outward (90°)
    const snapVertOutward = findNearestWallSnap({ x: 315, y: 110 }, walls, 36);
    expect(snapVertOutward).toMatchObject({ x: 300, y: 110, angleDeg: 90, wallId: 'w-vert' });

    expect(findNearestWallSnap({ x: 150, y: 150 }, walls, 36)).toBeNull();
  });

  it('inserts a new corner vertex cleanly into a wall polyline at the given segment index', () => {
    expect(insertWallVertex([0, 0, 200, 0, 200, 100], 0, 100, 0)).toEqual([
      0, 0, 100, 0, 200, 0, 200, 100,
    ]);
  });

  it('snaps wall-mounted fixtures (TV/Whiteboard/AC) flush to inner wall faces on all 4 sides', () => {
    // Clockwise room box: top y=100, right x=500, bottom y=400, left x=100 (exterior strokeWidth=10 -> half=5)
    const walls = [
      { id: 'room', strokeWidth: 10, points: [100, 100, 500, 100, 500, 400, 100, 400, 100, 100] },
    ];

    // TV/Whiteboard (backOffset=5, angleOffset=0): total offset = 5 + 5 = 10px from wall centerline
    expect(findNearestWallMountSnap({ x: 300, y: 120 }, walls, { backOffset: 5, angleOffset: 0 }))
      .toMatchObject({ x: 300, y: 110, angleDeg: 0 });
    expect(findNearestWallMountSnap({ x: 300, y: 380 }, walls, { backOffset: 5, angleOffset: 0 }))
      .toMatchObject({ x: 300, y: 390, angleDeg: 180 });
    expect(findNearestWallMountSnap({ x: 120, y: 250 }, walls, { backOffset: 5, angleOffset: 0 }))
      .toMatchObject({ x: 110, y: 250, angleDeg: 270 });
    expect(findNearestWallMountSnap({ x: 480, y: 250 }, walls, { backOffset: 5, angleOffset: 0 }))
      .toMatchObject({ x: 490, y: 250, angleDeg: 90 });

    // AC unit (backOffset=24, angleOffset=90): total offset = 5 + 24 = 29px from exterior wall centerline
    expect(findNearestWallMountSnap({ x: 130, y: 250 }, walls, { backOffset: 24, angleOffset: 90 }))
      .toMatchObject({ x: 129, y: 250, angleDeg: 0 });
    expect(findNearestWallMountSnap({ x: 300, y: 130 }, walls, { backOffset: 24, angleOffset: 90 }))
      .toMatchObject({ x: 300, y: 129, angleDeg: 90 });
  });
});
