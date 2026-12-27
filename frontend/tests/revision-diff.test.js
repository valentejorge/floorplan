import { describe, it, expect } from 'vitest';
import { computeVisualDiff } from '../src/utils/revision-diff.js';

describe('computeVisualDiff', () => {
  it('treats a revision with no predecessor as an initial snapshot', () => {
    const rev1 = {
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1', name: 'Main Carpet', x: 0, y: 0, width: 400, height: 300, fill: '#9ab8a0' }],
          walls: [{ id: 'w1', name: 'North Wall', points: [0, 0, 400, 0], wallType: 'exterior' }],
          furniture: [
            {
              id: 'f1',
              name: 'Desk 1',
              type: 'desk_straight',
              x: 100,
              y: 120,
              assigned_hardware: [{ hardware_id: 7, hardware_name: 'DESKTOP-IT01' }],
            },
          ],
          doors: [],
        },
        assets: [],
      },
    };

    const diff = computeVisualDiff(rev1, null);
    expect(diff.isInitial).toBe(true);
    expect(diff.summary).toEqual({ added: 3, removed: 0, changed: 0, total: 3 });
    expect(diff.entries[0].label).toBe('DESKTOP-IT01');
    expect(diff.entries[0].center).toEqual({ x: 100, y: 120 });
  });

  it('detects added, removed, moved, rotated, and host-reassigned furniture accurately', () => {
    const before = {
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1', x: 0, y: 0, width: 300, height: 200, fill: '#9ab8a0' }],
          walls: [{ id: 'w1', points: [0, 0, 300, 0], wallType: 'exterior' }],
          furniture: [
            {
              id: 'f1',
              name: 'Desk A',
              type: 'desk_straight',
              x: 100,
              y: 100,
              rotation: 0,
              assigned_hardware: [{ hardware_id: 1, hardware_name: 'PC-ALPHA' }],
            },
            {
              id: 'f2',
              name: 'Old Rack',
              type: 'rack_cabinet',
              x: 240,
              y: 60,
              rotation: 0,
              assigned_hardware: [],
            },
          ],
          doors: [],
        },
      },
    };

    const after = {
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1', x: 0, y: 0, width: 360, height: 200, fill: '#9ab8a0' }],
          walls: [
            { id: 'w1', points: [0, 0, 360, 0], wallType: 'exterior' },
            { id: 'w2', points: [360, 0, 360, 200], wallType: 'glass' },
          ],
          furniture: [
            {
              id: 'f1',
              name: 'Desk A',
              type: 'desk_straight',
              x: 180,
              y: 140,
              rotation: 90,
              assigned_hardware: [{ hardware_id: 2, hardware_name: 'PC-BETA' }],
            },
            {
              id: 'f3',
              name: 'New Meeting Table',
              type: 'meeting_table',
              x: 60,
              y: 160,
              rotation: 0,
              assigned_hardware: [],
            },
          ],
          doors: [],
        },
      },
    };

    const diff = computeVisualDiff(after, before);
    expect(diff.isInitial).toBe(false);
    expect(diff.summary).toEqual({ added: 2, removed: 1, changed: 3, total: 6 });

    const movedDesk = diff.entries.find((e) => e.id === 'f1');
    expect(movedDesk.status).toBe('changed');
    expect(movedDesk.moved).toBe(true);
    expect(movedDesk.rotated).toBe(true);
    expect(movedDesk.hostsChanged).toBe(true);
    expect(movedDesk.fromCenter).toEqual({ x: 100, y: 100 });
    expect(movedDesk.toCenter).toEqual({ x: 180, y: 140 });
    expect(movedDesk.detail).toContain('Moved');
    expect(movedDesk.detail).toContain('Rotated');
    expect(movedDesk.detail).toContain('Assigned PC-BETA');
    expect(movedDesk.detail).toContain('Unassigned PC-ALPHA');

    const removedRack = diff.entries.find((e) => e.id === 'f2');
    expect(removedRack.status).toBe('removed');

    const addedTable = diff.entries.find((e) => e.id === 'f3');
    expect(addedTable.status).toBe('added');

    const reshapedWall = diff.entries.find((e) => e.id === 'w1');
    expect(reshapedWall.status).toBe('changed');
    expect(reshapedWall.detail).toContain('Reshaped');

    const addedWall = diff.entries.find((e) => e.id === 'w2');
    expect(addedWall.status).toBe('added');

    const resizedZone = diff.entries.find((e) => e.id === 'z1');
    expect(resizedZone.status).toBe('changed');
    expect(resizedZone.detail).toContain('Resized');
  });

  it('returns zero entries when two snapshots are identical', () => {
    const snap = {
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1', x: 10, y: 20, width: 100, height: 100, fill: '#ccc' }],
          walls: [{ id: 'w1', points: [0, 0, 100, 0], wallType: 'interior' }],
          furniture: [{ id: 'f1', type: 'desk_small', x: 50, y: 50, rotation: 0 }],
          doors: [],
        },
      },
    };
    const diff = computeVisualDiff(snap, snap);
    expect(diff.isInitial).toBe(false);
    expect(diff.summary).toEqual({ added: 0, removed: 0, changed: 0, total: 0 });
    expect(diff.entries).toEqual([]);
  });

  it('detects blueprint underlay add, modify, and remove actions', () => {
    const base = { map_snapshot: { architecture: { floor_zones: [], walls: [], furniture: [] } } };
    const withUnderlay = {
      map_snapshot: {
        architecture: {
          floor_zones: [],
          walls: [],
          furniture: [],
          underlay: {
            src: 'data:image/png;base64,AAA=',
            name: 'hq-floor1.png',
            x: 10,
            y: 20,
            scale: 1,
            opacity: 0.35,
            visible: true,
            locked: true,
          },
        },
      },
    };
    const modifiedUnderlay = {
      map_snapshot: {
        architecture: {
          floor_zones: [],
          walls: [],
          furniture: [],
          underlay: {
            src: 'data:image/png;base64,AAA=',
            name: 'hq-floor1.png',
            x: 80,
            y: 20,
            scale: 1.5,
            opacity: 0.6,
            visible: false,
            locked: true,
          },
        },
      },
    };

    const added = computeVisualDiff(withUnderlay, base);
    expect(added.summary).toEqual({ added: 1, removed: 0, changed: 0, total: 1 });
    expect(added.entries[0]).toMatchObject({ kind: 'underlay', status: 'added', label: 'hq-floor1.png' });

    const changed = computeVisualDiff(modifiedUnderlay, withUnderlay);
    expect(changed.summary).toEqual({ added: 0, removed: 0, changed: 1, total: 1 });
    expect(changed.entries[0].detail).toContain('Repositioned');
    expect(changed.entries[0].detail).toContain('Scale 100% → 150%');
    expect(changed.entries[0].detail).toContain('Opacity 35% → 60%');
    expect(changed.entries[0].detail).toContain('Hidden');

    const removed = computeVisualDiff(base, modifiedUnderlay);
    expect(removed.summary).toEqual({ added: 0, removed: 1, changed: 0, total: 1 });
    expect(removed.entries[0]).toMatchObject({ kind: 'underlay', status: 'removed', label: 'hq-floor1.png' });
  });

  it('detects layer renames, zone opacity/scale changes, and lock toggles', () => {
    const before = {
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1', name: 'Carpet', x: 0, y: 0, width: 200, height: 100, scaleX: 1, scaleY: 1, opacity: 0.4, fill: '#9ab8a0' }],
          walls: [{ id: 'w1', name: 'Outer Wall', points: [0, 0, 200, 0], wallType: 'exterior', locked: false }],
          furniture: [{ id: 'f1', name: 'Old Desk', type: 'desk_straight', x: 50, y: 50, rotation: 0, locked: false }],
        },
      },
    };
    const after = {
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1', name: 'Finance Carpet', x: 0, y: 0, width: 200, height: 100, scaleX: 1.5, scaleY: 1, opacity: 0.7, fill: '#9ab8a0' }],
          walls: [{ id: 'w1', name: 'Perimeter Wall', points: [0, 0, 200, 0], wallType: 'exterior', locked: true }],
          furniture: [{ id: 'f1', name: 'CFO Desk', type: 'desk_straight', x: 50, y: 50, rotation: 0, locked: true }],
        },
      },
    };

    const diff = computeVisualDiff(after, before);
    expect(diff.summary).toEqual({ added: 0, removed: 0, changed: 3, total: 3 });

    const zoneEntry = diff.entries.find((e) => e.id === 'z1');
    expect(zoneEntry.detail).toContain('Resized');
    expect(zoneEntry.detail).toContain('Opacity 40% → 70%');
    expect(zoneEntry.detail).toContain('Renamed');

    const wallEntry = diff.entries.find((e) => e.id === 'w1');
    expect(wallEntry.detail).toContain('Renamed');
    expect(wallEntry.detail).toContain('Locked');

    const furnEntry = diff.entries.find((e) => e.id === 'f1');
    expect(furnEntry.detail).toContain('Renamed');
    expect(furnEntry.detail).toContain('Locked');
  });
});
