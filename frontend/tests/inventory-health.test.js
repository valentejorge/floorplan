import { describe, it, expect } from 'vitest';
import {
  computeInventoryHealth,
  formatRelativeContact,
  formatExactDateTime,
  formatTimestampDisplay,
  setExactTimestampMode,
  toggleExactTimestampMode,
  hydrateAssignedHardware,
} from '../src/utils/inventory-health.js';

describe('utils/inventory-health', () => {
  const NOW = new Date('2026-12-26T15:00:00');

  it('classifies Active (<=48h), Stale (3-14d), and Inactive (>14d or missing)', () => {
    const active = computeInventoryHealth('2026-12-26 12:00:00', NOW);
    expect(active.status).toBe('active');
    expect(active.label).toBe('Active');
    expect(active.color).toBe('#10b981');

    const stale = computeInventoryHealth('2026-12-21 15:00:00', NOW);
    expect(stale.status).toBe('stale');
    expect(stale.label).toBe('Stale');
    expect(stale.color).toBe('#f59e0b');

    const inactive = computeInventoryHealth('2026-11-01 10:00:00', NOW);
    expect(inactive.status).toBe('inactive');
    expect(inactive.label).toBe('Inactive');
    expect(inactive.color).toBe('#ef4444');

    const missing = computeInventoryHealth(null, NOW);
    expect(missing.status).toBe('inactive');
    expect(missing.relativeTime).toBe('Never');
  });

  it('formats relative contact timestamps cleanly', () => {
    expect(formatRelativeContact('2026-12-26 14:45:00', NOW)).toBe('15m ago');
    expect(formatRelativeContact('2026-12-26 11:00:00', NOW)).toBe('4h ago');
    expect(formatRelativeContact('2026-12-21 15:00:00', NOW)).toBe('5d ago');
    expect(formatRelativeContact('2026-10-20 15:00:00', NOW)).toBe('2mo ago');
    expect(formatRelativeContact('', NOW)).toBe('Never');
  });

  it('hydrates assigned hardware entries with live OCS asset metadata', () => {
    const staleAssigned = [
      { hardware_id: 2, hardware_name: 'OLD-PC', ip: '0.0.0.0' },
      { hardware_id: 99, hardware_name: 'MANUAL-PC', ip: '10.0.0.99' },
    ];
    const liveAssets = [
      {
        hardware_id: 2,
        hardware_name: 'WS-DEV-042',
        ip: '192.168.10.42',
        mac: 'AA:BB:CC:DD:EE:42',
        username: 'jorge.silva',
        last_come: '2026-12-26 14:00:00',
        last_date: '2026-12-25 14:00:00',
      },
    ];

    const merged = hydrateAssignedHardware(staleAssigned, liveAssets);
    expect(merged[0]).toMatchObject({
      hardware_id: 2,
      hardware_name: 'WS-DEV-042',
      ip: '192.168.10.42',
      username: 'jorge.silva',
      last_come: '2026-12-26 14:00:00',
    });
    expect(merged[1]).toMatchObject({ hardware_id: 99, hardware_name: 'MANUAL-PC' });
  });

  it('computes accurate relative and exact timestamps for UTC ISO strings and toggles cleanly', () => {
    setExactTimestampMode(false);
    const utcNow = new Date('2026-12-27T18:30:00Z');
    const tenMinsEarlierUtc = '2026-12-27T18:20:00Z';

    expect(formatRelativeContact(tenMinsEarlierUtc, utcNow)).toBe('10m ago');
    expect(formatExactDateTime(tenMinsEarlierUtc)).toMatch(/2026/);
    expect(formatExactDateTime(null)).toBe('Never');

    const relDisplay = formatTimestampDisplay(tenMinsEarlierUtc, { exact: false, now: utcNow });
    expect(relDisplay.label).toBe('10m ago');
    expect(relDisplay.tooltip).toContain('Click for exact date & time');

    toggleExactTimestampMode();
    const absDisplay = formatTimestampDisplay(tenMinsEarlierUtc, { now: utcNow });
    expect(absDisplay.label).toBe(formatExactDateTime(tenMinsEarlierUtc));
    expect(absDisplay.tooltip).toContain('10m ago');
    setExactTimestampMode(false);
  });
});
