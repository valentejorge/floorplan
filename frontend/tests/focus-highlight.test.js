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
  getWorldBounds,
  highlightFocusNode,
  fadeOutFocusHighlights,
} from '../src/utils/focus-highlight.js';

describe('focus-highlight 120fps hard-in / ease-out & world alignment', () => {
  it('measures bounds relative to stage (common ancestor), never a sibling layer', () => {
    const fakeStage = { isStage: true };
    const getClientRect = vi.fn(() => ({ x: 360, y: 520, width: 160, height: 80 }));
    const desk = {
      getStage: () => fakeStage,
      getParent: () => ({ isFurnitureGroup: true }),
      getClientRect,
    };

    const bounds = getWorldBounds(desk);
    expect(getClientRect).toHaveBeenCalledWith({ skipShadow: true, relativeTo: fakeStage });
    expect(bounds).toEqual({ x: 360, y: 520, width: 160, height: 80 });
  });

  it('draws a single shadow-free Hard-In rect aligned to world bounds and plays opacity-only EaseOut', () => {
    playedTweens.length = 0;

    const fakeStage = { isStage: true };
    const desk = {
      getStage: () => fakeStage,
      getClientRect: () => ({ x: 360, y: 520, width: 160, height: 80 }),
    };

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

    const flash = highlightFocusNode(desk, overlayLayer);
    expect(flash._attrs.x).toBe(354);
    expect(flash._attrs.y).toBe(514);
    expect(flash._attrs.width).toBe(172);
    expect(flash._attrs.height).toBe(92);
    expect(flash._attrs.opacity).toBe(1);
    expect(flash._attrs.shadowBlur).toBeUndefined();
    expect(flash._attrs.perfectDrawEnabled).toBe(false);
    expect(overlayDraw).toHaveBeenCalledTimes(1);
    expect(playedTweens).toHaveLength(1);
    expect(playedTweens[0].opacity).toBe(0);

    // Calling again replaces previous flash cleanly
    highlightFocusNode(desk, overlayLayer);
    expect(overlayLayer.find('.fp-focus-reticle')).toHaveLength(1);

    fadeOutFocusHighlights(overlayLayer);
    expect(overlayLayer.find('.fp-focus-reticle')).toHaveLength(0);
  });
});
