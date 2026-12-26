import { describe, it, expect, vi, beforeEach } from 'vitest';
import { summarizeRevision, computeRevisionDiff, renderRevisionsList } from '../src/history-modal.js';

describe('history-modal', () => {
  let container;

  beforeEach(() => {
    document.body.innerHTML = '<div id="history-modal-body"></div>';
    container = document.getElementById('history-modal-body');
  });

  it('summarizes architecture and asset counts safely', () => {
    const counts = summarizeRevision({
      map_snapshot: {
        architecture: {
          floor_zones: [{ id: 'z1' }],
          walls: [{ id: 'w1' }, { id: 'w2' }],
          furniture: [{ id: 'f1' }, { id: 'f2' }, { id: 'f3' }],
        },
        assets: [{ hardware_id: 1 }],
      },
    });
    expect(counts).toEqual({ zones: 1, walls: 2, furniture: 3, assets: 1 });
    expect(summarizeRevision({})).toEqual({ zones: 0, walls: 0, furniture: 0, assets: 0 });
  });

  it('computes structural diff badges against the previous revision', () => {
    const initial = {
      map_snapshot: {
        architecture: { floor_zones: [{}], walls: [{}, {}], furniture: [{}] },
        assets: [],
      },
    };
    const next = {
      map_snapshot: {
        architecture: { floor_zones: [{}], walls: [{}], furniture: [{}, {}, {}] },
        assets: [{ hardware_id: 10 }],
      },
    };

    expect(computeRevisionDiff(initial, null)).toEqual({ isInitial: true, items: [] });
    expect(computeRevisionDiff(next, initial)).toEqual({
      isInitial: false,
      items: [
        { key: 'walls', delta: -1, label: '-1 wall' },
        { key: 'furniture', delta: 2, label: '+2 furniture' },
        { key: 'assets', delta: 1, label: '+1 asset' },
      ],
    });
    expect(computeRevisionDiff(initial, initial)).toEqual({ isInitial: false, items: [] });
  });

  it('renders escaped revision rows, diff badges, and requires two-step inline confirmation before restore', () => {
    const onRestore = vi.fn();
    renderRevisionsList(
      container,
      [
        {
          id: 10,
          user_id: '<script>admin</script>',
          created_at: '2026-12-26 02:30:00',
          map_snapshot: { architecture: { walls: [{}, {}], floor_zones: [], furniture: [{}] }, assets: [] },
        },
        {
          id: 9,
          user_id: 'admin',
          created_at: '2026-12-26 02:00:00',
          map_snapshot: { architecture: { walls: [{}], floor_zones: [], furniture: [] }, assets: [] },
        },
      ],
      { onRestore }
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('Revision #10');
    expect(container.textContent).toContain('<script>admin</script>');
    expect(container.textContent).toContain('+1 wall');
    expect(container.textContent).toContain('+1 furniture');
    expect(container.textContent).toContain('Initial snapshot');

    // Step 1: clicking Restore opens inline confirmation without calling onRestore yet
    container.querySelector('.fp-btn-restore-rev').click();
    expect(onRestore).not.toHaveBeenCalled();

    const cancelBtn = container.querySelector('.fp-btn-cancel-restore');
    const confirmBtn = container.querySelector('.fp-btn-confirm-restore');
    expect(cancelBtn).not.toBeNull();
    expect(confirmBtn).not.toBeNull();

    // Cancel returns row back to idle state
    cancelBtn.click();
    expect(container.querySelector('.fp-btn-confirm-restore')).toBeNull();
    expect(onRestore).not.toHaveBeenCalled();

    // Step 2: confirm triggers restore callback with revision ID
    container.querySelector('.fp-btn-restore-rev').click();
    container.querySelector('.fp-btn-confirm-restore').click();
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onRestore.mock.calls[0][0]).toBe(10);
  });
});
