import { describe, it, expect, beforeEach } from 'vitest';
import { updatePropertiesPanel, dismissEditInspector } from '../src/panels/properties-panel.js';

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
        <aside id="explorer-panel">
          <div id="properties-panel"></div>
        </aside>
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

  it('opens full-height takeover drawer on selection and dismisses cleanly via Back button', () => {
    const desk = makeMockNode({
      id: 'desk-takeover',
      entityData: {
        id: 'desk-takeover',
        name: 'Analyst Desk',
        type: 'desk_straight',
        layer: 'furniture',
      },
    });

    updatePropertiesPanel(desk);
    const panel = document.getElementById('properties-panel');
    const explorer = document.getElementById('explorer-panel');

    expect(panel.classList.contains('is-inspector-open')).toBe(true);
    expect(explorer.classList.contains('has-inspector-open')).toBe(true);
    expect(panel.querySelector('.fp-inspector-badge')?.textContent).toBe('Workstation');

    panel.querySelector('#btn-inspector-back')?.click();
    expect(panel.classList.contains('is-inspector-open')).toBe(false);
    expect(explorer.classList.contains('has-inspector-open')).toBe(false);

    // Re-open and verify programmatic dismissal
    updatePropertiesPanel(desk);
    expect(panel.classList.contains('is-inspector-open')).toBe(true);
    dismissEditInspector();
    expect(panel.classList.contains('is-inspector-open')).toBe(false);
  });

  it('normalizes legacy macbook device to Laptop and enables tabletop device setup on meeting tables', () => {
    const legacyDesk = makeMockNode({
      id: 'desk-legacy',
      entityData: {
        id: 'desk-legacy',
        name: 'Legacy Mac Desk',
        type: 'desk_l',
        layer: 'furniture',
        layout: { table: 'desk_l', device: 'macbook', chair: 'executive_chair' },
      },
    });

    updatePropertiesPanel(legacyDesk);
    const panel = document.getElementById('properties-panel');
    const deviceSelect = panel.querySelector('#prop-workstation-device');
    expect(deviceSelect.value).toBe('laptop');
    expect(deviceSelect.querySelector('.fp-cselect__value')?.textContent).toBe('Laptop');
    expect(panel.textContent).not.toContain('MacBook');

    const meetingTable = makeMockNode({
      id: 'meeting-1',
      entityData: {
        id: 'meeting-1',
        name: 'War Room Table',
        type: 'meeting_table',
        layer: 'furniture',
        layout: { table: 'meeting_table', device: 'conference_phone', chair: 'none' },
      },
    });

    updatePropertiesPanel(meetingTable);
    const meetingDevice = panel.querySelector('#prop-workstation-device');
    expect(meetingDevice).not.toBeNull();
    expect(meetingDevice.value).toBe('conference_phone');
    expect(panel.querySelector('#prop-workstation-chair')).toBeNull();
  });

  it('flips furniture horizontally via the Inspector Flip button while keeping labels un-mirrored', () => {
    let sx = 1;
    let labelScale = { x: 1, y: 1 };
    let labelRot = 0;
    const mockLabel = {
      scaleY: () => labelScale.y,
      rotation: (v) => (v !== undefined ? (labelRot = v) : labelRot),
      scale: (v) => (v !== undefined ? (labelScale = v) : labelScale),
    };
    const sofa = {
      ...makeMockNode({
        id: 'sofa-l-1',
        rotation: 90,
        entityData: { id: 'sofa-l-1', name: 'Corner Sofa', type: 'sofa_l', layer: 'furniture' },
      }),
      scaleX: (v) => (v !== undefined ? (sx = v) : sx),
      findOne: (sel) => (sel === '.asset-label-group' ? mockLabel : null),
    };

    updatePropertiesPanel(sofa);
    const flipBtn = document.querySelector('#prop-flip-h');
    expect(flipBtn).not.toBeNull();
    expect(flipBtn.classList.contains('is-active')).toBe(false);

    flipBtn.click();
    expect(sx).toBe(-1);
    expect(flipBtn.classList.contains('is-active')).toBe(true);
    expect(labelScale.x).toBe(-1);
    expect(labelRot).toBe(90);

    flipBtn.click();
    expect(sx).toBe(1);
    expect(flipBtn.classList.contains('is-active')).toBe(false);
    expect(labelScale.x).toBe(1);
    expect(labelRot).toBe(-90);
  });
});
