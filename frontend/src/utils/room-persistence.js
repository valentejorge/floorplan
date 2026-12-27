/**
 * utils/room-persistence.js — Persists active room across page reloads (Ctrl+R)
 *                             and supports deep-linking via `?room=<id>`.
 */

const STORAGE_KEY = 'fpLastRoomId';

/**
 * Flattens all valid room IDs from a `mapTree` payload (`{ buildings: [...] }`).
 *
 * @param {{buildings?: Array<{floors?: Array<{rooms?: Array<{id: number|string}>}>}>}|null} mapTree
 * @returns {number[]}
 */
export function collectAllRoomIds(mapTree) {
  const ids = [];
  if (!mapTree || !Array.isArray(mapTree.buildings)) return ids;

  for (const b of mapTree.buildings) {
    if (!Array.isArray(b.floors)) continue;
    for (const f of b.floors) {
      if (!Array.isArray(f.rooms)) continue;
      for (const r of f.rooms) {
        const num = Number(r?.id);
        if (Number.isInteger(num) && num > 0) ids.push(num);
      }
    }
  }
  return ids;
}

/**
 * Resolves which room should load initially:
 * 1. Explicit `?room=<id>` query parameter (if present in mapTree)
 * 2. Stored `fpLastRoomId` from localStorage (if present in mapTree)
 * 3. First available room in the first building/floor (first-time default)
 *
 * @param {object|null} mapTree
 * @param {string} [searchString]
 * @param {string|number|null} [storedRoomId]
 * @returns {number|null}
 */
export function resolveInitialRoomId(mapTree, searchString = '', storedRoomId = null) {
  const validIds = collectAllRoomIds(mapTree);
  if (validIds.length === 0) return null;

  const validSet = new Set(validIds);

  if (typeof searchString === 'string' && searchString.length > 0) {
    const params = new URLSearchParams(searchString);
    const urlRoom = Number(params.get('room'));
    if (Number.isInteger(urlRoom) && validSet.has(urlRoom)) {
      return urlRoom;
    }
  }

  const stored = Number(storedRoomId);
  if (Number.isInteger(stored) && validSet.has(stored)) {
    return stored;
  }

  return validIds[0];
}

/**
 * Reads stored room ID safely from localStorage.
 */
export function getStoredRoomId() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Reads an optional deep-link hardware ID from `?hardware_id=<id>` or `?systemid=<id>`.
 *
 * @param {string} [searchString]
 * @returns {number|null}
 */
export function resolveTargetHardwareId(searchString = '') {
  if (typeof searchString !== 'string' || searchString.length === 0) return null;
  const params = new URLSearchParams(searchString);
  const raw = params.get('hardware_id') ?? params.get('systemid');
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

/**
 * Removes one-shot `?hardware_id=` / `?systemid=` deep-link params from the URL
 * after the asset has been focused so subsequent reloads stay on the room cleanly.
 */
export function clearTargetHardwareIdFromUrl() {
  try {
    if (typeof window !== 'undefined' && window.location && window.history?.replaceState) {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('hardware_id')) {
        url.searchParams.delete('hardware_id');
        changed = true;
      }
      if (url.searchParams.has('systemid')) {
        url.searchParams.delete('systemid');
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', url.toString());
      }
    }
  } catch {
    // Ignore non-standard location environments
  }
}

/**
 * Persists the currently open room ID to localStorage and syncs `?room=<id>` in the URL
 * without disturbing OCS Inventory query parameters (like `?function=ms_floorplan`).
 */
export function persistActiveRoomId(roomId) {
  const id = Number(roomId);
  if (!Number.isInteger(id) || id <= 0) return;

  try {
    localStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    // Ignore storage restrictions
  }

  try {
    if (typeof window !== 'undefined' && window.location && window.history?.replaceState) {
      const url = new URL(window.location.href);
      url.searchParams.set('room', String(id));
      window.history.replaceState(null, '', url.toString());
    }
  } catch {
    // Ignore non-standard location environments
  }
}
