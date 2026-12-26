/**
 * tools/geometry.js — Pure geometry, snapping, and multi-node alignment math.
 */

export function snapValue(value, gridSize = 20) {
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Normalizes a drag-drawn rectangle regardless of drag direction.
 */
export function computeFloorRect(startPos, endPos) {
  return {
    x: Math.min(startPos.x, endPos.x),
    y: Math.min(startPos.y, endPos.y),
    width: Math.abs(endPos.x - startPos.x),
    height: Math.abs(endPos.y - startPos.y),
  };
}

/**
 * Computes aligned `{ x, y }` coordinates for a list of positions along a direction.
 *
 * @param {Array<{x: number, y: number}>} points
 * @param {'left'|'right'|'center'|'top'|'bottom'|'middle'} direction
 * @returns {Array<{x: number, y: number}>}
 */
export function computeAlignedPositions(points, direction) {
  if (!Array.isArray(points) || points.length <= 1) {
    return (points || []).map((p) => ({ x: p.x, y: p.y }));
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return points.map((p) => {
    const next = { x: p.x, y: p.y };
    if (direction === 'left') next.x = minX;
    else if (direction === 'right') next.x = maxX;
    else if (direction === 'center') next.x = centerX;
    else if (direction === 'top') next.y = minY;
    else if (direction === 'bottom') next.y = maxY;
    else if (direction === 'middle') next.y = centerY;
    return next;
  });
}

/**
 * Locks wall segments to 0°, 45°, or 90° angles relative to the start point.
 */
export function snapWallAngle(startPos, rawEndPos, gridSize = 20) {
  let dx = snapValue(rawEndPos.x, gridSize) - startPos.x;
  let dy = snapValue(rawEndPos.y, gridSize) - startPos.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDx > absDy * 2) {
    dy = 0;
  } else if (absDy > absDx * 2) {
    dx = 0;
  } else {
    const max = Math.max(absDx, absDy);
    dx = Math.sign(dx) * max;
    dy = Math.sign(dy) * max;
  }

  return {
    x: snapValue(startPos.x + dx, gridSize),
    y: snapValue(startPos.y + dy, gridSize),
  };
}
