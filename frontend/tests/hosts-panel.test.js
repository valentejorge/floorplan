import { describe, it, expect, beforeEach } from 'vitest';
import { renderHostDetails } from '../src/panels/hosts-panel.js';
import { setExactTimestampMode } from '../src/utils/inventory-health.js';

describe('panels/hosts-panel renderHostDetails', () => {
  let panel;

  beforeEach(() => {
    setExactTimestampMode(false);
    document.body.innerHTML = '<div id="properties-panel"></div>';
    panel = document.getElementById('properties-panel');
  });

  it('hides panel when hardware is null', () => {
    renderHostDetails(null, panel);
    expect(panel.classList.contains('is-hidden')).toBe(true);
    expect(panel.style.display).toBe('none');
    expect(panel.innerHTML).toBe('');
  });

  it('renders escaped host metadata, inventory health status, and OCS link safely', () => {
    renderHostDetails(
      {
        hardware_id: 42,
        hardware_name: 'PC-<script>alert(1)</script>',
        description: 'Dev & Ops',
        username: 'jorge',
        ip: '10.0.0.5',
        mac: 'AA:BB:CC:DD:EE:FF',
        last_come: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        last_date: '2026-12-26 10:00:00',
      },
      panel
    );

    expect(panel.classList.contains('is-hidden')).toBe(false);
    expect(panel.style.display).toBe('block');
    expect(panel.querySelector('script')).toBeNull();
    expect(panel.textContent).toContain('PC-<script>alert(1)</script>');
    expect(panel.textContent).toContain('10.0.0.5');
    expect(panel.textContent).toContain('Active');
    expect(panel.textContent).toContain('Last Contact');
    expect(panel.textContent).toContain('Last Inventory');

    const link = panel.querySelector('a');
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toContain('systemid=42');
    expect(link.getAttribute('target')).toBeNull();
    expect(link.classList.contains('fp-btn--primary')).toBe(true);
    expect(link.classList.contains('fp-btn--sm')).toBe(true);
    expect(link.textContent).toContain('View in OCS Inventory');
    expect(link.querySelector('.fp-btn-external-arrow')).not.toBeNull();

    // Clicking Last Contact toggles between relative and exact timestamp
    const timeBtn = panel.querySelector('.fp-time-toggle');
    expect(timeBtn).not.toBeNull();
    expect(timeBtn.textContent).toBe('2h ago');
    timeBtn.click();
    expect(timeBtn.textContent).toMatch(/\d{4}/);
    timeBtn.click();
    expect(timeBtn.textContent).toBe('2h ago');
  });
});
