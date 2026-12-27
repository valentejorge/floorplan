import { describe, it, expect, beforeEach } from 'vitest';
import { updatePropertiesPanel } from '../src/panels/properties-panel.js';

function makeMockNode({ id, name = 'furniture', entityData = {}, x = 200, y = 150, rotation = 0 }) {
  return {
    id: () => id,
    name: () => name,
    x: () => x,
    y: () => y,
    rotation: () => rotation,
    width: () => 0,
    height: () => 0,
    scaleX: () => 1,
    scaleY: () => 1,
    getAttr: (key) => (key === 'entityData' ? entityData : null),
    setAttr: () => {},
    getParent: () => null,
    getClientRect: () => ({ x: 120, y: 110, width: 160, height: 80 }),
  };
}

describe('panels/properties-panel contextual Edit Inspector', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="main-layout" class="is-editing">
        <div id="properties-panel"></div>
      </div>
    `;
  });

  it('shows inline Device/Chair selectors and OCS host pills with unassign button for workstation desks', () => {
    const desk = makeMockNode({
      id: 'desk-1',
      entityData: {
        id: 'desk-1',
        name: 'Squad A - Seat 1',
        type: 'desk_straight',
        layer: 'furniture',
        layout: { table: 'desk_straight', device: 'desktop_dual', chair: 'office_chair' },
        assigned_hardware: [{ hardware_id: 31, hardware_name: 'WS-ENG-BE01' }],
      },
    });

    updatePropertiesPanel(desk);
    const panel = document.getElementById('properties-panel');

    const deviceSelect = panel.querySelector('#prop-workstation-device');
    const chairSelect = panel.querySelector('#prop-workstation-chair');
    expect(deviceSelect).not.toBeNull();
    expect(deviceSelect.value).toBe('desktop_dual');
    expect(chairSelect).not.toBeNull();
    expect(chairSelect.value).toBe('office_chair');

    const removeBtn = panel.querySelector('.fp-inspector-host-remove[data-hw-id="31"]');
    expect(removeBtn).not.toBeNull();
    expect(panel.textContent).toContain('WS-ENG-BE01');
    expect(panel.querySelector('#btn-inspector-assign-asset')).not.toBeNull();
  });

  it('shows OCS Assets without Desk Device/Chair selects for server racks', () => {
    const rack = makeMockNode({
      id: 'rack-1',
      entityData: {
        id: 'rack-1',
        name: 'Rack 01',
        type: 'rack_cabinet',
        layer: 'furniture',
        assigned_hardware: [{ hardware_id: 1, hardware_name: 'SRV-DB-PROD01' }],
      },
    });

    updatePropertiesPanel(rack);
    const panel = document.getElementById('properties-panel');

    expect(panel.querySelector('#prop-workstation-device')).toBeNull();
    expect(panel.querySelector('#prop-workstation-chair')).toBeNull();
    expect(panel.querySelector('.fp-inspector-host-remove[data-hw-id="1"]')).not.toBeNull();
  });

  it('keeps pure decor and openings clean without IT/workstation clutter', () => {
    const plant = makeMockNode({
      id: 'plant-1',
      entityData: { id: 'plant-1', name: 'Office Plant', type: 'plant', layer: 'furniture' },
    });

    updatePropertiesPanel(plant);
    const panel = document.getElementById('properties-panel');

    expect(panel.querySelector('#prop-name')).not.toBeNull();
    expect(panel.querySelector('#prop-rot-presets')).not.toBeNull();
    expect(panel.querySelector('#prop-workstation-device')).toBeNull();
    expect(panel.querySelector('#prop-workstation-chair')).toBeNull();
    expect(panel.querySelector('#btn-inspector-assign-asset')).toBeNull();
  });
});
