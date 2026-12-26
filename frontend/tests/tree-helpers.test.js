import { describe, it, expect } from 'vitest';
import {
  moveItemInArray,
  resolvePreselectedFloorId,
  filterBuildingsTree,
} from '../src/navigator/tree-helpers.js';

const SAMPLE_TREE = {
  buildings: [
    {
      id: 1,
      name: 'HQ Tower',
      floors: [
        { id: 10, name: 'Ground Floor', rooms: [{ id: 100, name: 'Main Lobby' }] },
        { id: 11, name: '2nd Floor', rooms: [{ id: 101, name: 'Open Office' }] },
      ],
    },
    {
      id: 2,
      name: 'Logistics Center',
      floors: [
        { id: 20, name: 'Warehouse Level', rooms: [{ id: 200, name: 'Loading Dock' }] },
      ],
    },
  ],
};

describe('navigator/tree-helpers', () => {
  it('moves items up and down safely within array bounds', () => {
    const arr = ['a', 'b', 'c'];
    expect(moveItemInArray(arr, 0, 'up')).toBe(false);
    expect(moveItemInArray(arr, 2, 'down')).toBe(false);
    expect(moveItemInArray(arr, 1, 'up')).toBe(true);
    expect(arr).toEqual(['b', 'a', 'c']);
    expect(moveItemInArray(arr, 0, 'down')).toBe(true);
    expect(arr).toEqual(['a', 'b', 'c']);
  });

  it('resolves preselected floor ID by building or floor name', () => {
    expect(resolvePreselectedFloorId(SAMPLE_TREE, 'HQ Tower')).toBe(10);
    expect(resolvePreselectedFloorId(SAMPLE_TREE, '2nd Floor')).toBe(11);
    expect(resolvePreselectedFloorId(SAMPLE_TREE, 'unknown')).toBeNull();
    expect(resolvePreselectedFloorId(null, 'HQ Tower')).toBeNull();
  });

  it('filters buildings, floors, and rooms case-insensitively', () => {
    const byRoom = filterBuildingsTree(SAMPLE_TREE.buildings, 'lobby');
    expect(byRoom).toHaveLength(1);
    expect(byRoom[0].building.id).toBe(1);
    expect(byRoom[0].floors).toHaveLength(1);
    expect(byRoom[0].floors[0].id).toBe(10);

    const byBuilding = filterBuildingsTree(SAMPLE_TREE.buildings, 'logistics');
    expect(byBuilding).toHaveLength(1);
    expect(byBuilding[0].building.id).toBe(2);

    const all = filterBuildingsTree(SAMPLE_TREE.buildings, '');
    expect(all).toHaveLength(2);
  });
});
