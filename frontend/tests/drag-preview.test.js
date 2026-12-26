import { describe, it, expect, beforeEach } from 'vitest';
import { findNearestDropTarget } from '../src/tools/drag-preview.js';
import { computeNodeRealBounds, updatePropertiesPanel } from '../src/panels/properties-panel.js';

describe('tools/drag-preview findNearestDropTarget', () => {
  it('picks the closest desk or rack within maxRadius and skips doors, windows, and plants', () => {
    const candidates = [
      { id: 'd1', x: 102, y: 100, type: 'door' },
      { id: 'p1', x: 105, y: 100, type: 'plant' },
      { id: 'desk1', x: 120, y: 110, type: 'desk_straight' },
      { id: 'desk2', x: 300, y: 300, type: 'rack_cabinet' },
    ];

    const match = findNearestDropTarget({ x: 100, y: 100 }, candidates, 72);
    expect(match?.id).toBe('desk1');

    const miss = findNearestDropTarget({ x: 500, y: 500 }, candidates, 72);
    expect(miss).toBeNull();
  });
});

describe('panels/properties-panel Inspector', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="main-layout" class="is-editing">
        <div id="properties-panel"></div>
      </div>
    `;
  });

  it('computes real visual width/height for both scaled Rects and zero-width Konva.Group furniture', () => {
    const scaledRect = {
      width: () => 200,
      height: () => 100,
      scaleX: () => 0.5,
      scaleY: () => 1.5,
    };
    expect(computeNodeRealBounds(scaledRect)).toEqual({ width: 100, height: 150 });

    const furnitureGroup = {
      width: () => 0,
      height: () => 0,
      scaleX: () => 1,
      scaleY: () => 1,
      getParent: () => ({}),
      getClientRect: () => ({ x: 0, y: 0, width: 160, height: 80 }),
    };
    expect(computeNodeRealBounds(furnitureGroup)).toEqual({ width: 160, height: 80 });
  });

  it('renders contextual Inspector controls for Walls, Floor Zones, and Furniture in Edit Mode', () => {
    const wallNode = {
      id: () => 'w1',
      name: () => 'wall',
      getClassName: () => 'Line',
      x: () => 0,
      y: () => 0,
      width: () => 0,
      height: () => 0,
      scaleX: () => 1,
      scaleY: () => 1,
      rotation: () => 0,
      getParent: () => ({}),
      getClientRect: () => ({ x: 0, y: 0, width: 400, height: 10 }),
      getAttr: (k) => (k === 'entityData' ? { id: 'w1', name: 'North Wall', wallType: 'exterior', layer: 'architecture' } : null),
      setAttr: () => {},
      setAttrs: () => {},
    };

    updatePropertiesPanel(wallNode, { onOpenLayoutConfig: () => {} });
    const panel = document.getElementById('properties-panel');
    expect(panel.querySelector('#prop-name').value).toBe('North Wall');
    expect(panel.querySelector('#prop-w').value).toBe('400');
    expect(panel.querySelector('#prop-wall-style .is-active').dataset.wallType).toBe('exterior');

    const zoneNode = {
      id: () => 'z1',
      name: () => 'zone',
      getClassName: () => 'Rect',
      x: () => 40,
      y: () => 60,
      width: () => 300,
      height: () => 200,
      scaleX: () => 1,
      scaleY: () => 1,
      rotation: () => 0,
      fill: () => '#9ab8a0',
      opacity: () => 0.4,
      getAttr: (k) => (k === 'entityData' ? { id: 'z1', name: 'Carpet', fill: '#9ab8a0', opacity: 0.4, layer: 'floor' } : null),
      setAttr: () => {},
    };

    updatePropertiesPanel(zoneNode, { onOpenLayoutConfig: () => {} });
    expect(panel.querySelector('#prop-zone-swatches')).not.toBeNull();
    expect(panel.querySelector('#prop-opacity').value).toBe('40');
  });
});
