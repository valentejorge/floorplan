import { describe, it, expect, beforeEach } from 'vitest';
import {
  computeSelectionBarPosition,
  getNodesClientBounds,
  setSelectionBarInteracting,
  bindSelectionBar,
  updateSelectionBar,
} from '../src/panels/selection-bar.js';
import { mapStore, EVENTS } from '../src/state/map-store.js';
import { emit } from '../src/event-bus.js';

describe('panels/selection-bar positioning', () => {
  const canvas = { width: 1200, height: 800 };
  const bar = { width: 240, height: 36 };

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="main-layout" class="is-editing">
        <div id="canvas-area">
          <div id="selection-action-bar" style="display:flex;" class="visible"></div>
        </div>
      </div>
    `;
    mapStore.reset();
    mapStore.setEditMode(true);
  });

  it('centers the floating action bar directly above the selected node', () => {
    const pos = computeSelectionBarPosition({ x: 400, y: 300, width: 80, height: 60 }, canvas, bar, 292);
    // centerX = 440, left = 440 - 120 = 320; top = 300 - 36 - 12 = 252
    expect(pos).toEqual({ left: 320, top: 252 });
  });

  it('flips below the selection when near the top edge of the canvas', () => {
    const pos = computeSelectionBarPosition({ x: 400, y: 40, width: 80, height: 50 }, canvas, bar, 292);
    // top would be 40 - 36 - 12 = -8 < 56 -> flips below: 40 + 50 + 12 = 102
    expect(pos).toEqual({ left: 320, top: 102 });
  });

  it('clamps horizontally away from the right studio dock and left edge', () => {
    const nearLeft = computeSelectionBarPosition({ x: 5, y: 300, width: 40, height: 40 }, canvas, bar, 292);
    expect(nearLeft.left).toBe(12);

    const nearRight = computeSelectionBarPosition({ x: 880, y: 300, width: 60, height: 40 }, canvas, bar, 292);
    // maxRight = 1200 - 292 - 12 = 896 -> max left = 896 - 240 = 656
    expect(nearRight.left).toBe(656);
  });

  it('hides #selection-action-bar immediately when selection is cleared via SELECTION_CHANGED', () => {
    bindSelectionBar();
    const barEl = document.getElementById('selection-action-bar');
    expect(barEl.style.display).toBe('flex');
    expect(barEl.classList.contains('visible')).toBe(true);

    emit(EVENTS.SELECTION_CHANGED, null);
    expect(barEl.style.display).toBe('none');
    expect(barEl.classList.contains('visible')).toBe(false);

    // Direct call also keeps it hidden when no nodes are selected
    barEl.style.display = 'flex';
    updateSelectionBar();
    expect(barEl.style.display).toBe('none');
  });

  it('supports a stable fixed clearance above rotatable items and fades smoothly during active gestures', () => {
    const fakeNode = {
      getClientRect: () => ({ x: 400, y: 300, width: 120, height: 80 }),
    };
    const bounds = getNodesClientBounds([fakeNode]);
    expect(bounds).toEqual({ x: 400, y: 300, width: 120, height: 80 });

    // Fixed 38px clearance clears the 24px rotater stem + handle cleanly without bouncing during rotation
    const pos = computeSelectionBarPosition(bounds, canvas, bar, 292, 38);
    expect(pos.top + bar.height).toBe(262);

    const barEl = document.getElementById('selection-action-bar');
    setSelectionBarInteracting(true);
    expect(barEl.classList.contains('is-interacting')).toBe(true);

    setSelectionBarInteracting(false);
    expect(barEl.classList.contains('is-interacting')).toBe(false);
  });
});
