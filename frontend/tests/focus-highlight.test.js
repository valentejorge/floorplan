import { describe, it, expect } from 'vitest';
import { computeRippleScale } from '../src/utils/focus-highlight.js';

describe('focus-highlight dual-ripple geometry', () => {
  it('computes uniform outward expansion for rectangular desks', () => {
    const scale = computeRippleScale(160, 80, 20);
    // 160 + 40 = 200 (1.25x), 80 + 40 = 120 (1.5x)
    expect(scale.scaleX).toBeCloseTo(1.25, 4);
    expect(scale.scaleY).toBeCloseTo(1.5, 4);
  });

  it('clamps tiny dimensions safely to avoid division instability', () => {
    const scale = computeRippleScale(0, 10, 24);
    // Clamped to 24 => (24 + 48) / 24 = 3.0
    expect(scale.scaleX).toBeCloseTo(3.0, 4);
    expect(scale.scaleY).toBeCloseTo(3.0, 4);
  });
});
