/**
 * floorplan — API Client & Standalone DEV Mock Interceptor
 *
 * In development mode (Vite dev server), routes PHP endpoints to local static
 * JSON mocks in /public/ajax/. In production (inside OCS Inventory), calls the
 * authenticated PHP endpoints under extensions/floorplan/ms_floorplan/ajax/.
 */

const isDev = Boolean(import.meta.env?.DEV);
const OCS_AJAX_BASE = 'extensions/floorplan/ms_floorplan/ajax/';

/**
 * Resolves an API endpoint string into a browser-fetchable URL.
 * Pure function — does not mutate window globals.
 *
 * @param {string} endpoint - Relative endpoint (e.g. 'get_map_tree.php', 'get_room.php?id=3')
 * @param {boolean} [devMode=isDev]
 * @returns {string}
 */
export function resolveEndpointUrl(endpoint, devMode = isDev) {
  const normalized = endpoint.replace(/^\/?ajax\//, '');
  if (!devMode) {
    return `${OCS_AJAX_BASE}${normalized}`;
  }

  if (normalized === 'get_map_tree.php') {
    return '/ajax/mock_map_tree.json';
  }

  if (normalized.startsWith('get_room.php')) {
    const match = normalized.match(/[?&]id=(\d+)/);
    const id = match ? match[1] : '100';
    return `/ajax/mock_room_${id}.json`;
  }

  if (normalized.startsWith('search_asset.php')) {
    return '/ajax/mock_search.json';
  }

  return `/ajax/${normalized}`;
}

/**
 * Adapts raw PHP backend JSON payloads to the normalized frontend UI structure.
 *
 * @param {string} endpoint
 * @param {any} json
 * @returns {any}
 */
export function adaptResponse(endpoint, json) {
  const normalized = endpoint.replace(/^\/?ajax\//, '');

  if (normalized.startsWith('get_map_tree.php')) {
    // Support both live backend `{ locations: [...] }` and mock `{ buildings: [...] }`
    if (Array.isArray(json?.buildings)) {
      return { status: 'success', data: { buildings: json.buildings } };
    }

    const buildings = [];
    (json?.locations || []).forEach((loc) => {
      if (loc.type === 'building') {
        const b = { id: loc.id, name: loc.name, floors: [] };
        (loc.children || []).forEach((fLoc) => {
          if (fLoc.type === 'floor') {
            const f = { id: fLoc.id, name: fLoc.name, rooms: [] };
            (fLoc.children || []).forEach((rLoc) => {
              f.rooms.push({
                id: rLoc.id,
                name: rLoc.name,
                assetCount: Number(rLoc.asset_count ?? rLoc.assetCount ?? 0) || 0,
                thumbnail: rLoc.thumbnail,
              });
            });
            b.floors.push(f);
          }
        });
        buildings.push(b);
      }
    });

    return { status: 'success', data: { buildings } };
  }

  if (normalized.startsWith('get_room.php')) {
    if (json?.status === 'success' && json?.data) {
      return json;
    }
    return { status: 'success', data: json };
  }

  if (normalized.startsWith('search_asset.php')) {
    const assets = (json?.results?.assets || []).map((a) => ({
      type: 'asset',
      hardware_id: a.hardware_id,
      room_id: a.room_id,
      room_name: a.room_name || '',
      building_name: a.building_name || '',
      floor_name: a.floor_name || '',
      hardware_name: a.name || 'Unknown',
      ip: a.ip || '',
      mac: a.mac || '',
      username: a.username || '',
    }));

    const rooms = (json?.results?.rooms || []).map((r) => ({
      type: 'room',
      room_id: r.id,
      room_name: r.name,
      building_name: r.building_name || '',
      floor_name: r.floor_name || '',
    }));

    return { status: 'success', data: [...rooms, ...assets] };
  }

  return json;
}

/**
 * Dynamic DEV search across local mock JSON room files.
 */
async function devMockSearch(endpoint) {
  const urlObj = new URL(endpoint, 'http://localhost');
  const q = (urlObj.searchParams.get('q') || '').toLowerCase();
  const results = [];

  try {
    const files = [
      { file: 'mock_room_100.json', b: 'Headquarters', f: 'Ground Floor', r: 'Open Office A' },
      { file: 'mock_room_101.json', b: 'Headquarters', f: 'Ground Floor', r: 'Server Room' },
      { file: 'mock_room_102.json', b: 'Headquarters', f: 'Ground Floor', r: 'Reception' },
      { file: 'mock_room_112.json', b: 'Headquarters', f: '1st Floor', r: 'Meeting Room Alpha' },
    ];

    for (const meta of files) {
      try {
        const roomRes = await fetch(`/ajax/${meta.file}`);
        if (!roomRes.ok) continue;
        const roomJson = await roomRes.json();
        const roomId = meta.file.match(/\d+/)?.[0];
        if (!roomJson?.data?.assets) continue;

        const assetMatches = roomJson.data.assets
          .filter((a) => {
            if (!a.hardware_name || !a.hardware_id) return false;
            const mac = a.mac || '';
            const user = a.user || '';
            const desc = a.description || '';
            return (
              a.hardware_name.toLowerCase().includes(q) ||
              (a.ip && a.ip.toLowerCase().includes(q)) ||
              mac.toLowerCase().includes(q) ||
              user.toLowerCase().includes(q) ||
              desc.toLowerCase().includes(q)
            );
          })
          .map((a) => ({
            type: 'asset',
            hardware_id: a.hardware_id,
            asset_id: a.id,
            hardware_name: a.hardware_name,
            ip: a.ip || '',
            mac: a.mac || '',
            user: a.user || '',
            description: a.description || '',
            room_id: roomId,
            room_name: meta.r,
            floor_name: meta.f,
            building_name: meta.b,
          }));
        results.push(...assetMatches);
      } catch (_err) {
        // Skip missing dev fixture
      }
    }
  } catch (_err) {
    // Ignore dev fixture errors
  }

  try {
    const treeRes = await fetch('/ajax/mock_map_tree.json');
    if (treeRes.ok) {
      const treeJson = await treeRes.json();
      (treeJson.buildings || []).forEach((b) => {
        (b.floors || []).forEach((f) => {
          (f.rooms || []).forEach((r) => {
            if (r.name.toLowerCase().includes(q)) {
              results.push({
                type: 'room',
                room_id: r.id,
                room_name: r.name,
                floor_name: f.name,
                building_name: b.name,
              });
            }
          });
        });
      });
    }
  } catch (_err) {
    // Ignore dev fixture errors
  }

  return { status: 'success', data: results };
}

/**
 * Environment-aware fetch wrapper with credentials and structured errors.
 *
 * @param {string} endpoint - Relative endpoint path
 * @param {RequestInit} [options={}]
 * @returns {Promise<any>}
 */
export async function api(endpoint, options = {}) {
  const normalized = endpoint.replace(/^\/?ajax\//, '');
  if (isDev && normalized.startsWith('search_asset.php')) {
    return devMockSearch(normalized);
  }

  const url = resolveEndpointUrl(normalized, isDev);
  const config = {
    credentials: 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  };

  const response = await fetch(url, config);
  const json = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = json?.error || json?.message || `HTTP ${response.status}`;
    throw new Error(`[floorplan:api] ${detail}`);
  }

  return adaptResponse(normalized, json);
}

export default api;
