import { describe, it, expect } from 'vitest';
import {
  computeLocalShadowOffset,
  getShadowProps,
  getSurfaceShadowProps,
} from '../src/furniture.js';

describe('furniture architectural shadows', () => {
  it('counter-rotates world shadow vectors so rotated items share one global light direction', () => {
    const zero = computeLocalShadowOffset(4, 6, 0);
    expect(zero).toEqual({ x: 4, y: 6 });

    // 180° rotated chair/desk must invert local shadow offset to stay down-right in world space
    const flipped = computeLocalShadowOffset(4, 6, 180);
    expect(flipped.x).toBeCloseTo(-4, 1);
    expect(flipped.y).toBeCloseTo(-6, 1);

    // 90° clockwise rotated item shifts world (+4, +6) to local (+6, -4)
    const quarter = computeLocalShadowOffset(4, 6, 90);
    expect(quarter.x).toBeCloseTo(6, 1);
    expect(quarter.y).toBeCloseTo(-4, 1);
  });

  it('delivers rich visual elevation proportional to height without runaway 30px bleed', () => {
    const deskShadow = getShadowProps(75, 0);
    const rackShadow = getShadowProps(180, 0);

    expect(deskShadow.shadowBlur).toBeGreaterThanOrEqual(14);
    expect(deskShadow.shadowOpacity).toBeGreaterThanOrEqual(0.2);

    expect(rackShadow.shadowOffsetX).toBeLessThanOrEqual(10);
    expect(rackShadow.shadowOffsetY).toBeLessThanOrEqual(14);
    expect(rackShadow.shadowBlur).toBeLessThanOrEqual(24);
    expect(rackShadow.shadowOpacity).toBeLessThanOrEqual(0.35);

    expect(rackShadow.shadowBlur).toBeGreaterThan(deskShadow.shadowBlur);
    expect(rackShadow.shadowOpacity).toBeGreaterThan(deskShadow.shadowOpacity);
  });

  it('uses crisp tabletop shadows for desktop devices', () => {
    const laptop = getSurfaceShadowProps(0);
    expect(laptop.shadowBlur).toBeGreaterThanOrEqual(6);
    expect(laptop.shadowBlur).toBeLessThanOrEqual(8);
    expect(laptop.shadowOffsetX).toBeCloseTo(2.5, 1);
    expect(laptop.shadowOffsetY).toBeCloseTo(4, 1);
    expect(laptop.shadowOpacity).toBeCloseTo(0.22, 2);
  });
});
