import { describe, it, expect } from 'vitest';
import {
  computeTooltipPosition,
  computeAdaptiveLabelScale,
  buildAssetLabelLines,
} from '../src/utils/positioning.js';

describe('utils/positioning', () => {
  it('positions tooltip neatly next to cursor and flips at viewport edges', () => {
    // Center of viewport -> bottom-right of cursor
    expect(computeTooltipPosition(300, 200, 240, 120, 1440, 900, 14)).toEqual({
      left: 314,
      top: 214,
    });

    // Near right & bottom edges -> flips left and above cursor
    expect(computeTooltipPosition(1380, 860, 240, 120, 1440, 900, 14)).toEqual({
      left: 1126,
      top: 726,
    });

    // Never returns negative off-screen coords
    const clamped = computeTooltipPosition(5, 5, 240, 120, 200, 100, 14);
    expect(clamped.left).toBeGreaterThanOrEqual(8);
    expect(clamped.top).toBeGreaterThanOrEqual(8);
  });

  it('computes inverse zoom scale clamped to keep map labels legible', () => {
    expect(computeAdaptiveLabelScale(0.5)).toBeCloseTo(2.0);
    expect(computeAdaptiveLabelScale(0.25)).toBeCloseTo(2.2); // clamped to maxScale
    expect(computeAdaptiveLabelScale(1.0)).toBeCloseTo(1.0);
    expect(computeAdaptiveLabelScale(2.5)).toBeCloseTo(0.7); // clamped to minScale
    expect(computeAdaptiveLabelScale(0)).toBe(1);
  });

  it('builds label lines using OCS username/user/assignee fields cleanly', () => {
    const lines = buildAssetLabelLines(
      [
        {
          hardware_name: 'DESKTOP-RECEPT02',
          ip: '192.168.1.11',
          mac: '02:00:00:00:18:FF',
          username: 'receptionist.2',
        },
        {
          hardware_name: 'VOIP-PHONE-01',
        },
      ],
      {
        'filter-hostname': true,
        'filter-ip': true,
        'filter-mac': true,
        'filter-user': true,
      }
    );

    expect(lines).toEqual([
      'DESKTOP-RECEPT02',
      '192.168.1.11',
      '02:00:00:00:18:FF',
      'receptionist.2',
      '+1 more',
    ]);
  });

  it('returns empty array when no filters are enabled', () => {
    expect(
      buildAssetLabelLines([{ hardware_name: 'PC-01' }], {
        'filter-hostname': false,
        'filter-ip': false,
        'filter-mac': false,
        'filter-user': false,
      })
    ).toEqual([]);
  });
});
