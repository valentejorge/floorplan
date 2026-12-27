import { describe, it, expect, beforeEach } from 'vitest';
import {
  collectAllRoomIds,
  resolveInitialRoomId,
  resolveTargetHardwareId,
  persistActiveRoomId,
  getStoredRoomId,
} from '../src/utils/room-persistence.js';

const SAMPLE_TREE = {
  buildings: [
    {
      id: 1,
      name: 'HQ Tower',
      floors: [
        {
          id: 2,
          name: 'Floor 1',
          rooms: [
            { id: 10, name: 'Main Lobby' },
            { id: 11, name: 'IT Service Desk' },
          ],
        },
        {
          id: 3,
          name: 'Floor 2',
          rooms: [{ id: 20, name: 'Server Room' }],
        },
      ],
    },
  ],
};

describe('utils/room-persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('collects all valid numeric room IDs in tree order', () => {
    expect(collectAllRoomIds(SAMPLE_TREE)).toEqual([10, 11, 20]);
    expect(collectAllRoomIds(null)).toEqual([]);
  });

  it('prefers URL ?room= over localStorage, and falls back to first room on first visit or deleted room', () => {
    // First visit -> first room
    expect(resolveInitialRoomId(SAMPLE_TREE, '?function=ms_floorplan', null)).toBe(10);

    // Reload (Ctrl+R) with stored room -> stays on IT Service Desk
    expect(resolveInitialRoomId(SAMPLE_TREE, '?function=ms_floorplan', '11')).toBe(11);

    // Explicit URL ?room= wins over localStorage
    expect(resolveInitialRoomId(SAMPLE_TREE, '?function=ms_floorplan&room=20', '11')).toBe(20);

    // Deleted / stale room ID falls back cleanly to first valid room
    expect(resolveInitialRoomId(SAMPLE_TREE, '?function=ms_floorplan&room=999', '888')).toBe(10);
  });

  it('persists active room ID into localStorage', () => {
    persistActiveRoomId(11);
    expect(getStoredRoomId()).toBe('11');
  });

  it('resolves deep-link hardware IDs from ?hardware_id= or ?systemid= safely', () => {
    expect(resolveTargetHardwareId('?function=ms_floorplan&hardware_id=25')).toBe(25);
    expect(resolveTargetHardwareId('?function=ms_floorplan&systemid=42')).toBe(42);
    expect(resolveTargetHardwareId('?function=ms_floorplan&hardware_id=0')).toBeNull();
    expect(resolveTargetHardwareId('?function=ms_floorplan&hardware_id=abc')).toBeNull();
    expect(resolveTargetHardwareId('')).toBeNull();
  });
});
