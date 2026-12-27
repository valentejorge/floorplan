import { describe, it, expect, vi } from 'vitest';

const playedTweens = [];

vi.mock('konva', () => {
  class MockNode {
    constructor(attrs = {}) {
      this._attrs = { ...attrs };
      this._children = [];
      this._parent = null;
      this._destroyed = false;
    }
    name(val) {
      if (val !== undefined) this._attrs.name = val;
      return this._attrs.name || '';
    }
    add(child) {
      child._parent = this;
      this._children.push(child);
    }
    find(selector) {
      const cls = selector.replace(/^\./, '');
      return this._children.filter((c) => !c._destroyed && c.name() === cls);
    }
    getStage() {
      return this._destroyed ? null : { mockStage: true };
    }
    getLayer() {
      return this._layer || this._parent?.getLayer?.() || null;
    }
    destroy() {
      this._destroyed = true;
      if (this._parent) {
        this._parent._children = this._parent._children.filter((c) => c !== this);
      }
    }
  }

  class MockTween {
    constructor(cfg) {
      this.cfg = cfg;
    }
    play() {
      playedTweens.push(this.cfg);
    }
  }

  return {
    default: {
      Group: MockNode,
      Rect: MockNode,
      Tween: MockTween,
      Easings: { StrongEaseOut: 'StrongEaseOut', EaseOut: 'EaseOut' },
    },
  };
});

import {
  computeRippleScale,
  highlightFocusNode,
  fadeOutFocusHighlights,
} from '../src/utils/focus-highlight.js';

describe('focus-highlight dual-ripple geometry & Konva safety', () => {
  it('computes uniform outward expansion for rectangular desks', () => {
    const scale = computeRippleScale(160, 80, 20);
    expect(scale.scaleX).toBeCloseTo(1.25, 4);
    expect(scale.scaleY).toBeCloseTo(1.5, 4);
  });

  it('clamps tiny dimensions safely to avoid division instability', () => {
    const scale = computeRippleScale(0, 10, 24);
    expect(scale.scaleX).toBeCloseTo(3.0, 4);
    expect(scale.scaleY).toBeCloseTo(3.0, 4);
  });

  it('plays tweens repeatedly on both a Konva.Group (no batchDraw) and a Konva.Layer without throwing', () => {
    playedTweens.length = 0;

    const parentLayerDraw = vi.fn();
    const furnitureGroup = {
      _children: [],
      add(c) {
        c._parent = this;
        this._children.push(c);
      },
      find(sel) {
        const cls = sel.replace(/^\./, '');
        return this._children.filter((c) => !c._destroyed && c.name() === cls);
      },
      getLayer() {
        return { batchDraw: parentLayerDraw };
      },
    };

    const desk = {
      getClientRect: () => ({ x: 120, y: 110, width: 160, height: 80 }),
    };

    // Repeated calls on a Konva.Group (which lacks .batchDraw) must succeed every time
    expect(() => highlightFocusNode(desk, furnitureGroup)).not.toThrow();
    expect(() => highlightFocusNode(desk, furnitureGroup)).not.toThrow();
    expect(furnitureGroup.find('.fp-focus-reticle')).toHaveLength(1);
    expect(parentLayerDraw).toHaveBeenCalledTimes(2);
    expect(playedTweens.length).toBeGreaterThanOrEqual(2);

    // Works cleanly on overlayLayer with direct batchDraw() + fades out cleanly
    const overlayDraw = vi.fn();
    const overlayLayer = {
      _children: [],
      add(c) {
        c._parent = this;
        this._children.push(c);
      },
      find(sel) {
        const cls = sel.replace(/^\./, '');
        return this._children.filter((c) => !c._destroyed && c.name() === cls);
      },
      batchDraw: overlayDraw,
    };

    expect(() => highlightFocusNode(desk, overlayLayer)).not.toThrow();
    expect(() => highlightFocusNode(desk, overlayLayer)).not.toThrow();
    expect(overlayDraw).toHaveBeenCalledTimes(2);
    expect(overlayLayer.find('.fp-focus-reticle')).toHaveLength(1);

    expect(() => fadeOutFocusHighlights(overlayLayer)).not.toThrow();
    expect(overlayLayer.find('.fp-focus-reticle')).toHaveLength(0);
  });
});
