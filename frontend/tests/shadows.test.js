import { describe, it, expect } from 'vitest';
import {
  computeLocalShadowOffset,
  getShadowProps,
  getSurfaceShadowProps,
} from '../src/furniture.js';

describe('furniture architectural shadows', () => {
  it('counter-rotates world shadow vectors so rotated items share one global light direction', () => {
    const zero = computeLocalShadowOffset(2, 4, 0);
    expect(zero).toEqual({ x: 2, y: 4 });

    // 180° rotated chair/desk must invert local shadow offset to stay down-right in world space
    const flipped = computeLocalShadowOffset(2, 4, 180);
    expect(flipped.x).toBeCloseTo(-2, 1);
    expect(flipped.y).toBeCloseTo(-4, 1);

    // 90° clockwise rotated item shifts world (+2, +4) to local (+4, -2)
    const quarter = computeLocalShadowOffset(2, 4, 90);
    expect(quarter.x).toBeCloseTo(4, 1);
    expect(quarter.y).toBeCloseTo(-2, 1);
  });

  it('keeps even tall racks strictly grounded so shadows never bleed past 10px exterior walls', () => {
    const deskShadow = getShadowProps(75, 0);
    const rackShadow = getShadowProps(180, 0);

    expect(rackShadow.shadowOffsetX).toBeLessThanOrEqual(5);
    expect(rackShadow.shadowOffsetY).toBeLessThanOrEqual(6);
    expect(rackShadow.shadowBlur).toBeLessThanOrEqual(11);
    expect(rackShadow.shadowOpacity).toBeLessThanOrEqual(0.2);

    // Taller items still have subtly richer elevation than lower desks
    expect(rackShadow.shadowBlur).toBeGreaterThan(deskShadow.shadowBlur);
    expect(rackShadow.shadowOpacity).toBeGreaterThan(deskShadow.shadowOpacity);
  });

  it('uses ultra-tight tabletop contact shadows for desktop devices', () => {
    const laptop = getSurfaceShadowProps(0);
    expect(laptop.shadowBlur).toBeLessThanOrEqual(4);
    expect(laptop.shadowOffsetX).toBeLessThanOrEqual(1);
    expect(laptop.shadowOffsetY).toBeLessThanOrEqual(2);
    expect(laptop.shadowOpacity).toBeLessThanOrEqual(0.16);
  });
});
