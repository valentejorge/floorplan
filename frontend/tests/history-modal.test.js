import { describe, it, expect, vi, beforeEach } from 'vitest';
import { summarizeRevision, renderRevisionsList } from '../src/history-modal.js';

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

  it('renders escaped revision rows and invokes restore callback', () => {
    const onRestore = vi.fn();
    renderRevisionsList(
      container,
      [
        {
          id: 9,
          user_id: '<script>admin</script>',
          created_at: '2026-12-26 02:30:00',
          map_snapshot: { architecture: { walls: [{}], floor_zones: [], furniture: [] }, assets: [] },
        },
      ],
      { onRestore }
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('Revision #9');
    expect(container.textContent).toContain('<script>admin</script>');

    container.querySelector('.fp-btn-restore-rev').click();
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onRestore.mock.calls[0][0]).toBe(9);
  });
});
