/**
 * navigator/tree-helpers.js — Pure tree navigation, filtering, and ordering utilities.
 */

/**
 * Moves an element one position up or down inside `arr` (in-place).
 *
 * @param {Array<any>} arr
 * @param {number} index
 * @param {'up'|'down'} dir
 * @returns {boolean} True if swapped, false if at boundary.
 */
export function moveItemInArray(arr, index, dir) {
  if (!Array.isArray(arr)) return false;
  if (dir === 'up' && index > 0 && index < arr.length) {
    const temp = arr[index];
    arr[index] = arr[index - 1];
    arr[index - 1] = temp;
    return true;
  }
  if (dir === 'down' && index >= 0 && index < arr.length - 1) {
    const temp = arr[index];
    arr[index] = arr[index + 1];
    arr[index + 1] = temp;
    return true;
  }
  return false;
}

/**
 * Resolves the target floor ID to highlight in the Navigator sidebar from a
 * preselected building or floor name.
 *
 * @param {{buildings?: Array<any>}|null} tree
 * @param {string} preselect
 * @returns {number|string|null}
 */
export function resolvePreselectedFloorId(tree, preselect) {
  if (!preselect || !tree?.buildings) return null;
  const pLower = preselect.toLowerCase().trim();
  if (!pLower) return null;

  for (const b of tree.buildings) {
    if (b.name.toLowerCase() === pLower && b.floors?.length > 0) {
      return b.floors[0].id;
    }
    for (const f of b.floors || []) {
      if (f.name.toLowerCase() === pLower) {
        return f.id;
      }
    }
  }
  return null;
}

/**
 * Filters a building/floor/room hierarchy by case-insensitive substring match.
 *
 * @param {Array<any>} buildings
 * @param {string} rawFilter
 * @returns {Array<{building: any, floors: Array<any>}>}
 */
export function filterBuildingsTree(buildings, rawFilter = '') {
  const filter = (rawFilter || '').toLowerCase().trim();
  const result = [];

  for (const b of buildings || []) {
    const bMatch = b.name.toLowerCase().includes(filter);
    const matchedFloors = (b.floors || []).filter((f) => {
      const fMatch = f.name.toLowerCase().includes(filter);
      const rMatch = (f.rooms || []).some((r) => r.name.toLowerCase().includes(filter));
      return fMatch || rMatch;
    });

    if (filter && !bMatch && matchedFloors.length === 0) continue;
    result.push({
      building: b,
      floors: filter && !bMatch ? matchedFloors : b.floors || [],
    });
  }

  return result;
}
