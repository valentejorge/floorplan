import { describe, it, expect } from 'vitest';
import { buildExportFilename } from '../src/export.js';

describe('export buildExportFilename', () => {
  it('builds clean slugged PNG filenames from room metadata', () => {
    expect(
      buildExportFilename({
        building_name: 'HQ Tower',
        floor_name: 'Floor 1 - Lobby & Service',
        name: 'Main Reception',
      })
    ).toBe('hq-tower-floor-1-lobby-service-main-reception.png');
  });

  it('falls back to floorplan.png when metadata is missing', () => {
    expect(buildExportFilename(null)).toBe('floorplan.png');
    expect(buildExportFilename({})).toBe('floorplan.png');
  });
});
