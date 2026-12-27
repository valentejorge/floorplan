import { describe, it, expect } from 'vitest';
import { computeCornerBrackets } from '../src/utils/focus-highlight.js';

describe('focus-highlight geometry', () => {
  it('computes 4 symmetric corner L-brackets around a bounding box', () => {
    const brackets = computeCornerBrackets(160, 80, 4);
    expect(brackets).toHaveLength(4);
    // Half width = 84, half height = 44, arm = min(18, 80*0.26 = 20.8) = 18
    expect(brackets[0]).toEqual([-84, -26, -84, -44, -66, -44]);
    expect(brackets[1]).toEqual([66, -44, 84, -44, 84, -26]);
    expect(brackets[2]).toEqual([84, 26, 84, 44, 66, 44]);
    expect(brackets[3]).toEqual([-66, 44, -84, 44, -84, 26]);
  });

  it('clamps bracket arm length cleanly for small items', () => {
    const brackets = computeCornerBrackets(24, 24, 4);
    // Half width = 16, arm = max(8, 24*0.26 = 6.24) = 8
    expect(brackets[0]).toEqual([-16, -8, -16, -16, -8, -16]);
  });
});
