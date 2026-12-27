import { describe, it, expect } from 'vitest';
import { resolveEndpointUrl, adaptResponse } from '../src/api.js';

describe('api helpers', () => {
  it('resolves production OCS URLs without mutating window globals', () => {
    expect(resolveEndpointUrl('get_map_tree.php', false)).toBe(
      'extensions/floorplan/ms_floorplan/ajax/get_map_tree.php'
    );
    expect(window.apiBaseUrl).toBeUndefined();
  });

  it('resolves standalone DEV mock URLs consistently', () => {
    expect(resolveEndpointUrl('get_map_tree.php', true)).toBe('/ajax/mock_map_tree.json');
    expect(resolveEndpointUrl('get_room.php?id=100', true)).toBe('/ajax/mock_room_100.json');
    expect(resolveEndpointUrl('get_room.php?id=1', true)).toBe('/ajax/mock_room_1.json');
  });

  it('adapts get_map_tree.php backend tree into buildings/floors/rooms hierarchy', () => {
    const raw = {
      locations: [
        {
          id: 1,
          type: 'building',
          name: 'HQ',
          children: [
            {
              id: 2,
              type: 'floor',
              name: 'Floor 1',
              children: [
                { id: 3, type: 'room', name: 'Lobby', asset_count: 5, thumbnail: 'data:image/png;base64,abc' },
              ],
            },
          ],
        },
      ],
    };

    const adapted = adaptResponse('get_map_tree.php', raw);
    expect(adapted.status).toBe('success');
    expect(adapted.data.buildings).toHaveLength(1);
    expect(adapted.data.buildings[0].floors[0].rooms[0]).toMatchObject({
      id: 3,
      name: 'Lobby',
      assetCount: 5,
      thumbnail: 'data:image/png;base64,abc',
    });
  });

  it('adapts search_asset.php results cleanly', () => {
    const raw = {
      results: {
        rooms: [{ id: 3, name: 'Lobby', building_name: 'HQ', floor_name: 'F1' }],
        assets: [{ hardware_id: 10, name: 'SRV-01', room_id: 3, room_name: 'Lobby', building_name: 'HQ', floor_name: 'F1' }],
      },
    };

    const adapted = adaptResponse('search_asset.php?q=SRV', raw);
    expect(adapted.status).toBe('success');
    expect(adapted.data).toHaveLength(2);
    expect(adapted.data[0].type).toBe('room');
    expect(adapted.data[1]).toMatchObject({ type: 'asset', hardware_id: 10, hardware_name: 'SRV-01' });
  });
});
