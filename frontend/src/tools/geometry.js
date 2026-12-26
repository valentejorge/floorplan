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
 * Distributes 3+ node positions evenly along the chosen axis while keeping
 * the two outermost nodes anchored in place. Preserves input array order.
 *
 * @param {Array<{x: number, y: number}>} points
 * @param {'horizontal'|'vertical'} axis
 * @returns {Array<{x: number, y: number}>}
 */
export function computeDistributedPositions(points, axis) {
  if (!Array.isArray(points) || points.length <= 2) {
    return (points || []).map((p) => ({ x: p.x, y: p.y }));
  }

  const key = axis === 'vertical' ? 'y' : 'x';
  const indexed = points.map((p, index) => ({ index, x: p.x, y: p.y }));
  indexed.sort((a, b) => a[key] - b[key]);

  const minVal = indexed[0][key];
  const maxVal = indexed[indexed.length - 1][key];
  const step = (maxVal - minVal) / (indexed.length - 1);

  const result = points.map((p) => ({ x: p.x, y: p.y }));
  indexed.forEach((item, rank) => {
    result[item.index][key] = Math.round(minVal + step * rank);
  });

  return result;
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

/**
 * Computes `{ dx, dy }` offset for keyboard arrow nudging.
 * Uses `gridSize` normally, or 5px fine step when Shift is held.
 *
 * @param {string} key
 * @param {boolean} shiftKey
 * @param {number} [gridSize=20]
 * @returns {{dx: number, dy: number}|null}
 */
export function computeNudgeDelta(key, shiftKey, gridSize = 20) {
  const step = shiftKey ? 5 : gridSize;
  switch (key) {
    case 'ArrowLeft':
      return { dx: -step, dy: 0 };
    case 'ArrowRight':
      return { dx: step, dy: 0 };
    case 'ArrowUp':
      return { dx: 0, dy: -step };
    case 'ArrowDown':
      return { dx: 0, dy: step };
    default:
      return null;
  }
}

/**
 * Builds a deep-cloned duplicate furniture payload offset by `offsetPx`.
 * Strips `assigned_hardware` so a physical OCS asset is never duplicated across desks.
 *
 * @param {Record<string, any>} sourceData
 * @param {string} newId
 * @param {number} [offsetPx=20]
 * @returns {Record<string, any>}
 */
export function buildDuplicatePayload(sourceData, newId, offsetPx = 20) {
  const clone = JSON.parse(JSON.stringify(sourceData || {}));
  clone.id = newId;
  clone.x = (clone.x ?? clone.pos_x ?? 0) + offsetPx;
  clone.y = (clone.y ?? clone.pos_y ?? 0) + offsetPx;
  if ('assigned_hardware' in clone) {
    clone.assigned_hardware = [];
  }
  return clone;
}
