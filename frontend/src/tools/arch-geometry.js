/**
 * tools/arch-geometry.js — Pure CAD geometry math for wall corner snapping,
 *                          live dimension readouts, and smart Door/Window wall projection.
 */

export const PX_PER_METER = 100; // Matches 1px = 1cm furniture scale (desk 160px = 1.6m, door 80px = 0.8m)

/**
 * Extracts world-space vertices `[{ x, y }]` from a wall object or Konva.Line-like descriptor.
 *
 * @param {{points?: number[], x?: number, y?: number, scaleX?: number, scaleY?: number, id?: string}} wall
 * @returns {Array<{x: number, y: number, wallId: string|null, vertexIndex: number}>}
 */
export function extractWallVertices(wall) {
  const pts = Array.isArray(wall?.points) ? wall.points : [];
  const ox = Number(wall?.x) || 0;
  const oy = Number(wall?.y) || 0;
  const sx = Number(wall?.scaleX) || 1;
  const sy = Number(wall?.scaleY) || 1;
  const wallId = wall?.id ? String(wall.id) : null;

  const vertices = [];
  for (let i = 0; i < pts.length - 1; i += 2) {
    vertices.push({
      x: ox + (Number(pts[i]) || 0) * sx,
      y: oy + (Number(pts[i + 1]) || 0) * sy,
      wallId,
      vertexIndex: i / 2,
    });
  }
  return vertices;
}

/**
 * Finds the nearest existing wall corner/endpoint within `threshold` world units.
 *
 * @param {{x: number, y: number}} point
 * @param {Array<{points?: number[], x?: number, y?: number, scaleX?: number, scaleY?: number, id?: string}>} walls
 * @param {number} [threshold=16]
 * @param {{excludeWallId?: string|null, loopOrigin?: {x: number, y: number}|null}} [options]
 * @returns {{x: number, y: number, dist: number, isLoopClose: boolean}|null}
 */
export function findNearestWallVertex(point, walls, threshold = 16, options = {}) {
  if (!point) return null;

  let best = null;
  const { excludeWallId = null, loopOrigin = null } = options;

  if (loopOrigin) {
    const dist = Math.hypot(point.x - loopOrigin.x, point.y - loopOrigin.y);
    if (dist <= threshold) {
      best = { x: loopOrigin.x, y: loopOrigin.y, dist, isLoopClose: true };
    }
  }

  if (Array.isArray(walls)) {
    for (const wall of walls) {
      if (excludeWallId && wall?.id && String(wall.id) === String(excludeWallId)) continue;
      const verts = extractWallVertices(wall);
      for (const v of verts) {
        const dist = Math.hypot(point.x - v.x, point.y - v.y);
        if (dist <= threshold && (!best || dist < best.dist)) {
          best = { x: v.x, y: v.y, dist, isLoopClose: false };
        }
      }
    }
  }

  return best;
}

/**
 * Computes human-readable length (px + meters), midpoint, and normalized angle for a segment.
 *
 * @param {{x: number, y: number}} startPos
 * @param {{x: number, y: number}} endPos
 * @param {number} [pxPerMeter=40]
 * @returns {{lengthPx: number, lengthMeters: number, angleDeg: number, midX: number, midY: number, label: string}}
 */
export function computeSegmentMetrics(startPos, endPos, pxPerMeter = PX_PER_METER) {
  const dx = (endPos?.x || 0) - (startPos?.x || 0);
  const dy = (endPos?.y || 0) - (startPos?.y || 0);
  const lengthPx = Math.round(Math.hypot(dx, dy));
  const lengthMeters = Number((lengthPx / pxPerMeter).toFixed(2));
  const rawAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const angleDeg = Math.round(((rawAngle % 360) + 360) % 360);

  return {
    lengthPx,
    lengthMeters,
    angleDeg,
    midX: ((startPos?.x || 0) + (endPos?.x || 0)) / 2,
    midY: ((startPos?.y || 0) + (endPos?.y || 0)) / 2,
    label: `${lengthMeters.toFixed(1)}m (${lengthPx}px) · ${angleDeg}°`,
  };
}

/**
 * Projects a point orthogonally onto a line segment AB (clamped to endpoints).
 *
 * @returns {{x: number, y: number, dist: number, angleDeg: number, t: number}}
 */
export function projectPointToSegment(point, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;

  if (lenSq < 1e-6) {
    return {
      x: ax,
      y: ay,
      dist: Math.hypot(point.x - ax, point.y - ay),
      angleDeg: 0,
      t: 0,
    };
  }

  const apx = point.x - ax;
  const apy = point.y - ay;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / lenSq));
  const projX = ax + abx * t;
  const projY = ay + aby * t;
  const dist = Math.hypot(point.x - projX, point.y - projY);
  const rawAngle = Math.round(((Math.atan2(aby, abx) * 180) / Math.PI + 360) % 360);
  // Signed cross product tells which side of segment A->B the pointer is on (so doors swing toward pointer)
  const cross = abx * apy - aby * apx;
  const angleDeg = cross > 1 ? (rawAngle + 180) % 360 : rawAngle;

  return { x: projX, y: projY, dist, angleDeg, t };
}

/**
 * Finds the nearest wall segment within `maxDistance` to snap a Door or Window onto,
 * returning its projected position and auto-aligned wall rotation angle.
 *
 * @param {{x: number, y: number}} point
 * @param {Array<{points?: number[], x?: number, y?: number, scaleX?: number, scaleY?: number, id?: string}>} walls
 * @param {number} [maxDistance=36]
 * @returns {{x: number, y: number, angleDeg: number, dist: number, wallId: string|null}|null}
 */
export function findNearestWallSnap(point, walls, maxDistance = 36) {
  if (!point || !Array.isArray(walls)) return null;

  let best = null;

  for (const wall of walls) {
    const verts = extractWallVertices(wall);
    for (let i = 0; i < verts.length - 1; i++) {
      const a = verts[i];
      const b = verts[i + 1];
      const proj = projectPointToSegment(point, a.x, a.y, b.x, b.y);
      if (proj.dist <= maxDistance && (!best || proj.dist < best.dist)) {
        best = {
          x: Math.round(proj.x),
          y: Math.round(proj.y),
          angleDeg: proj.angleDeg,
          dist: proj.dist,
          wallId: wall?.id ? String(wall.id) : null,
        };
      }
    }
  }

  return best;
}

/**
 * Finds the nearest wall segment within `maxDistance` to mount a flush wall fixture
 * (TV, Whiteboard, AC Unit) so its visible back sits cleanly against the wall's inner
 * face (zero floating gap, zero wall overlap) and auto-rotates to face into the room.
 *
 * @param {{x: number, y: number}} point
 * @param {Array<{points?: number[], x?: number, y?: number, scaleX?: number, scaleY?: number, strokeWidth?: number, id?: string}>} walls
 * @param {{backOffset?: number, angleOffset?: number, maxDistance?: number}} [options]
 * @returns {{x: number, y: number, angleDeg: number, dist: number, wallId: string|null}|null}
 */
export function findNearestWallMountSnap(point, walls, options = {}) {
  if (!point || !Array.isArray(walls)) return null;

  const { backOffset = 5, angleOffset = 0, maxDistance = 48 } = options;
  let best = null;

  for (const wall of walls) {
    const verts = extractWallVertices(wall);
    const wallHalf = (Number(wall?.strokeWidth) || 10) / 2;

    for (let i = 0; i < verts.length - 1; i++) {
      const a = verts[i];
      const b = verts[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const len = Math.hypot(abx, aby);
      if (len < 1e-3) continue;

      const proj = projectPointToSegment(point, a.x, a.y, b.x, b.y);
      if (proj.dist > maxDistance) continue;

      const ux = abx / len;
      const uy = aby / len;
      const cross = ux * (point.y - a.y) - uy * (point.x - a.x);
      const side = cross >= 0 ? 1 : -1;

      // Unit outward normal pointing from the wall centerline toward the pointer
      const nx = side * -uy;
      const ny = side * ux;
      const flushOffset = wallHalf + backOffset;
      const rawDeg = (Math.atan2(ny, nx) * 180) / Math.PI - 90 + angleOffset;
      const angleDeg = Math.round(((rawDeg % 360) + 360) % 360);

      if (!best || proj.dist < best.dist) {
        best = {
          x: Number((proj.x + nx * flushOffset).toFixed(1)),
          y: Number((proj.y + ny * flushOffset).toFixed(1)),
          angleDeg,
          dist: proj.dist,
          wallId: wall?.id ? String(wall.id) : null,
        };
      }
    }
  }

  return best;
}

/**
 * Inserts a new vertex `(x, y)` into a flat Konva points array right after segment index `segmentIndex`.
 *
 * @param {number[]} points
 * @param {number} segmentIndex
 * @param {number} x
 * @param {number} y
 * @returns {number[]}
 */
export function insertWallVertex(points, segmentIndex, x, y) {
  const next = Array.isArray(points) ? points.slice() : [];
  const insertAt = Math.min(next.length, Math.max(0, (segmentIndex + 1) * 2));
  next.splice(insertAt, 0, x, y);
  return next;
}
