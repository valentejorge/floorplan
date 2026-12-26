import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mapStore, EVENTS } from '../src/state/map-store.js';
import { on, off } from '../src/event-bus.js';

describe('state/map-store', () => {
  beforeEach(() => {
    localStorage.clear();
    mapStore.reset();
  });

  it('stores room data and assets and emits room:loaded', () => {
    const listener = vi.fn();
    on(EVENTS.ROOM_LOADED, listener);

    mapStore.setRoom({
      room_data: { id: 7, name: 'Open Office', canvas_width: 1400, canvas_height: 900 },
      assets: [{ hardware_id: 10, hardware_name: 'PC-01' }],
    });

    expect(mapStore.getRoomData()).toMatchObject({ id: 7, name: 'Open Office' });
    expect(mapStore.getAssets()).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);

    off(EVENTS.ROOM_LOADED, listener);
  });

  it('tracks edit mode, active tool, selection, and dirty state with events', () => {
    const modeListener = vi.fn();
    const dirtyListener = vi.fn();
    on(EVENTS.MODE_CHANGED, modeListener);
    on(EVENTS.DIRTY_CHANGED, dirtyListener);

    expect(mapStore.isEditMode()).toBe(false);
    expect(mapStore.isDirty()).toBe(false);

    mapStore.setEditMode(true);
    mapStore.setDirty(true);
    mapStore.setActiveTool('wall');
    mapStore.setSelectedNodeId('wall_1');

    expect(mapStore.isEditMode()).toBe(true);
    expect(mapStore.isDirty()).toBe(true);
    expect(mapStore.getActiveTool()).toBe('wall');
    expect(mapStore.getSelectedNodeId()).toBe('wall_1');
    expect(modeListener).toHaveBeenCalledWith(true);
    expect(dirtyListener).toHaveBeenCalledWith(true);

    off(EVENTS.MODE_CHANGED, modeListener);
    off(EVENTS.DIRTY_CHANGED, dirtyListener);
  });

  it('persists viewFilters to localStorage and recovers from corrupted JSON', () => {
    localStorage.setItem('fpViewFilters', '{invalid-json');
    const filters = mapStore.loadViewFilters();
    expect(filters).toEqual({
      'filter-hostname': false,
      'filter-ip': false,
      'filter-mac': false,
      'filter-user': false,
    });

    mapStore.setViewFilter('filter-hostname', true);
    expect(mapStore.getViewFilters()['filter-hostname']).toBe(true);
    expect(JSON.parse(localStorage.getItem('fpViewFilters'))['filter-hostname']).toBe(true);

    mapStore.clearViewFilters();
    expect(mapStore.getViewFilters()['filter-hostname']).toBe(false);
  });

  it('tracks microEditNode without leaking to window', () => {
    const fakeNode = { id: () => 'furn_1' };
    mapStore.setMicroEditNode(fakeNode);

    expect(mapStore.getMicroEditNode()).toBe(fakeNode);
    expect(window.currentMicroEditNode).toBeUndefined();

    mapStore.setMicroEditNode(null);
    expect(mapStore.getMicroEditNode()).toBeNull();
  });

  it('manages grid snap toggle and Alt-key temporary bypass with snap:changed events', () => {
    const snapListener = vi.fn();
    on(EVENTS.SNAP_CHANGED, snapListener);

    expect(mapStore.isGridSnapEnabled()).toBe(true);
    expect(mapStore.isEffectiveSnapEnabled()).toBe(true);

    mapStore.setAltBypassSnap(true);
    expect(mapStore.isGridSnapEnabled()).toBe(true);
    expect(mapStore.isEffectiveSnapEnabled()).toBe(false);

    mapStore.setAltBypassSnap(false);
    expect(mapStore.isEffectiveSnapEnabled()).toBe(true);

    expect(mapStore.toggleGridSnap()).toBe(false);
    expect(mapStore.isEffectiveSnapEnabled()).toBe(false);
    expect(snapListener).toHaveBeenCalledTimes(3);

    off(EVENTS.SNAP_CHANGED, snapListener);
  });
});
