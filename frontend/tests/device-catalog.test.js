import { describe, it, expect } from 'vitest';
import {
  DEVICE_REGISTRY,
  normalizeDeviceId,
  buildDeviceSvgMap,
  buildDeviceHeightMap,
  buildSurfaceDeviceTypeSet,
  getDeviceSelectGroups,
  getChairSelectGroups,
} from '../src/device-catalog.js';

describe('device-catalog declarative registry', () => {
  it('excludes vendor trademarks from UI options while preserving legacy macbook alias compatibility', () => {
    const deskGroups = getDeviceSelectGroups('desk');
    const allLabels = deskGroups.flatMap((g) => g.options.map((o) => o.label));
    const allValues = deskGroups.flatMap((g) => g.options.map((o) => o.value));

    expect(allLabels.some((l) => /macbook/i.test(l))).toBe(false);
    expect(allValues).toContain('desktop_triple');
    expect(allValues).toContain('desktop_ultrawide');
    expect(allValues).toContain('laptop_monitor');
    expect(allValues).toContain('tablet_kiosk');

    expect(normalizeDeviceId('macbook')).toBe('laptop');
    expect(normalizeDeviceId(null)).toBe('none');

    const svgs = buildDeviceSvgMap();
    const heights = buildDeviceHeightMap();
    const surfaceTypes = buildSurfaceDeviceTypeSet();
    expect(svgs.macbook).toBe(svgs.laptop);
    expect(heights.macbook).toBe(heights.laptop);
    expect(surfaceTypes.has('macbook')).toBe(true);
    expect(surfaceTypes.has('desktop_triple')).toBe(true);
    expect(surfaceTypes.has('desktop_ultrawide')).toBe(true);
    expect(surfaceTypes.has('laptop_monitor')).toBe(true);
    expect(surfaceTypes.has('tablet_kiosk')).toBe(true);
  });

  it('provides valid 1px=1cm SVG markup with unique sk-* gradient IDs for every registered device', () => {
    const seenGradients = new Set();
    for (const dev of DEVICE_REGISTRY) {
      expect(dev.svg).toContain('<svg');
      expect(dev.svg).toMatch(/width="\d+"/);
      expect(dev.svg).toMatch(/height="\d+"/);
      expect(dev.heightCm).toBeGreaterThan(0);

      for (const m of dev.svg.matchAll(/id="([^"]+)"/g)) {
        const id = m[1];
        expect(id.startsWith('sk-')).toBe(true);
        expect(seenGradients.has(id)).toBe(false);
        seenGradients.add(id);
      }
    }
  });

  it('filters meeting table options to meeting-friendly tabletop devices only', () => {
    const meetingValues = getDeviceSelectGroups('meeting').flatMap((g) => g.options.map((o) => o.value));
    expect(meetingValues).toEqual(['none', 'laptop', 'conference_phone', 'tablet_kiosk']);

    const chairValues = getChairSelectGroups().flatMap((g) => g.options.map((o) => o.value));
    expect(chairValues).toEqual(['none', 'office_chair', 'executive_chair']);
  });
});
