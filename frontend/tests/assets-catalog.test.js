import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockChildren = [];

vi.mock('../src/engine.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getLayerFurniture: () => ({
      getChildren: () => mockChildren,
      findOne: (selector) => {
        const id = selector.startsWith('#') ? selector.slice(1) : selector;
        return mockChildren.find((c) => c.id() === id) || null;
      },
    }),
  };
});

vi.mock('../src/api.js', () => ({
  api: vi.fn(async () => ({
    status: 'success',
    data: [
      { hardware_id: 99, hardware_name: 'SPARE-LAPTOP-01', ip: '192.168.10.200', type: 'ASSET' },
    ],
  })),
}));

import {
  reconcileUnmappedAssets,
  loadAndRenderAssetsCatalog,
  returnAssetToCatalog,
  syncAssetsCatalogWithCanvas,
  getUnmappedAssetsList,
  invalidateAssetsCatalog,
} from '../src/assets-catalog.js';
import { mapStore } from '../src/state/map-store.js';

function makeDeskNode(id, name, assignedHardware = []) {
  const entityData = {
    id,
    name,
    type: 'desk_straight',
    layer: 'furniture',
    assigned_hardware: [...assignedHardware],
  };
  return {
    id: () => id,
    name: () => 'furniture',
    getAttr: (key) => (key === 'entityData' ? entityData : null),
    setAttr: (key, val) => {
      if (key === 'entityData') Object.assign(entityData, val);
    },
  };
}

describe('assets-catalog live reconciliation & desk-swap without save', () => {
  beforeEach(() => {
    mockChildren.length = 0;
    mapStore.reset();
    invalidateAssetsCatalog();
    document.body.innerHTML = `
      <div id="assets-catalog-panel">
        <input id="assets-catalog-search" value="" />
        <div id="assets-catalog-body"></div>
      </div>
    `;
  });

  it('reconciles unassigned session hosts at top and excludes live-mapped server assets', () => {
    const pcA = { hardware_id: 11, hardware_name: 'DESKTOP-HELPDESK01', ip: '192.168.10.11' };
    const pcB = { hardware_id: 12, hardware_name: 'DESKTOP-HELPDESK02', ip: '192.168.10.12' };
    const spare1 = { hardware_id: 99, hardware_name: 'SPARE-01', ip: '192.168.10.99' };
    const spare2 = { hardware_id: 100, hardware_name: 'SPARE-02', ip: '192.168.10.100' };

    const sessionPool = new Map([
      ['11', pcA],
      ['12', pcB],
    ]);

    // User unassigned PC-A then PC-B, and assigned SPARE-01 onto another desk without saving
    const result = reconcileUnmappedAssets({
      serverAssets: [spare1, spare2],
      sessionPool,
      liveMappedIds: new Set(['99']),
      releasedOrder: ['12', '11'],
    });

    expect(result.map((a) => a.hardware_name)).toEqual([
      'DESKTOP-HELPDESK02',
      'DESKTOP-HELPDESK01',
      'SPARE-02',
    ]);
    expect(result[0]._sessionReleased).toBe(true);
    expect(result[1]._sessionReleased).toBe(true);
    expect(result[2]._sessionReleased).toBe(false);
  });

  it('allows swapping two PCs between desks without saving even after server re-fetch', async () => {
    const pc1 = { hardware_id: 1, hardware_name: 'DESKTOP-HELPDESK01', ip: '192.168.10.10' };
    const pc2 = { hardware_id: 2, hardware_name: 'DESKTOP-HELPDESK02', ip: '192.168.10.11' };
    const desk1 = makeDeskNode('desk-1', 'Analyst 1', [pc1]);
    const desk2 = makeDeskNode('desk-2', 'Analyst 2', [pc2]);
    mockChildren.push(desk1, desk2);

    // 1. Initial load: only server spare is unmapped
    await loadAndRenderAssetsCatalog(true);
    expect(getUnmappedAssetsList().map((a) => a.hardware_id)).toEqual([99]);

    // 2. Unassign PC-1 from Desk 1 and PC-2 from Desk 2 (without saving)
    desk1.getAttr('entityData').assigned_hardware = [];
    returnAssetToCatalog(pc1);
    desk2.getAttr('entityData').assigned_hardware = [];
    returnAssetToCatalog(pc2);

    // 3. Re-fetching from server (e.g., clicking Assets tab) still keeps PC-2 & PC-1 available!
    await loadAndRenderAssetsCatalog(true);
    const listAfterUnassign = getUnmappedAssetsList();
    expect(listAfterUnassign.map((a) => a.hardware_id)).toEqual([2, 1, 99]);

    const body = document.getElementById('assets-catalog-body');
    expect(body.textContent).toContain('DESKTOP-HELPDESK02');
    expect(body.textContent).toContain('DESKTOP-HELPDESK01');
    expect(body.querySelectorAll('.fp-asset-session-badge').length).toBe(2);

    // 4. Swap: place PC-2 on Desk 1 and PC-1 on Desk 2
    desk1.getAttr('entityData').assigned_hardware = [pc2];
    desk2.getAttr('entityData').assigned_hardware = [pc1];
    syncAssetsCatalogWithCanvas();

    expect(getUnmappedAssetsList().map((a) => a.hardware_id)).toEqual([99]);
  });

  it('returns an assigned host to the catalog immediately when its desk is deleted', async () => {
    const pc1 = { hardware_id: 5, hardware_name: 'LAPTOP-PM-01', ip: '192.168.10.50' };
    const desk1 = makeDeskNode('desk-pm', 'PM Desk', [pc1]);
    mockChildren.push(desk1);

    await loadAndRenderAssetsCatalog(true);
    expect(getUnmappedAssetsList().map((a) => a.hardware_id)).toEqual([99]);

    // Delete desk from canvas without saving
    mockChildren.length = 0;
    syncAssetsCatalogWithCanvas();

    expect(getUnmappedAssetsList().map((a) => a.hardware_id)).toEqual([5, 99]);
  });
});
