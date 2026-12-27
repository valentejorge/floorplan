import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  summarizeRevision,
  computeRevisionDiff,
  renderTimelineList,
  renderChangelogList,
} from '../src/history-modal.js';
import { computeVisualDiff } from '../src/utils/revision-diff.js';
import { setExactTimestampMode } from '../src/utils/inventory-health.js';

describe('history-modal (Time Travel)', () => {
  let timeline;
  let changelog;

  beforeEach(() => {
    setExactTimestampMode(false);
    document.body.innerHTML = `
      <div id="history-timeline-list"></div>
      <div id="history-changelog-list"></div>
    `;
    timeline = document.getElementById('history-timeline-list');
    changelog = document.getElementById('history-changelog-list');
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

  it('computes structural diff counts against the previous revision', () => {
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
    expect(computeRevisionDiff(next, initial).items).toEqual([
      { key: 'walls', delta: -1, label: '-1 wall' },
      { key: 'furniture', delta: 2, label: '+2 furniture' },
      { key: 'assets', delta: 1, label: '+1 asset' },
    ]);
  });

  it('renders escaped timeline items with spatial diff badges and invokes onSelect', () => {
    const onSelect = vi.fn();
    const revisions = [
      {
        id: 10,
        user_id: '<script>admin</script>',
        created_at: '2026-12-26 02:30:00',
        map_snapshot: {
          architecture: {
            walls: [
              { id: 'w1', points: [0, 0, 100, 0] },
              { id: 'w2', points: [100, 0, 100, 100] },
            ],
            floor_zones: [],
            furniture: [{ id: 'f1', name: 'Desk 1', x: 200, y: 100 }],
          },
        },
      },
      {
        id: 9,
        user_id: 'admin',
        created_at: '2026-12-26 02:00:00',
        map_snapshot: {
          architecture: {
            walls: [{ id: 'w1', points: [0, 0, 100, 0] }],
            floor_zones: [],
            furniture: [{ id: 'f1', name: 'Desk 1', x: 100, y: 100 }],
          },
        },
      },
    ];

    renderTimelineList(timeline, revisions, 10, { onSelect });

    expect(timeline.querySelector('script')).toBeNull();
    expect(timeline.textContent).toContain('Rev #10');
    expect(timeline.textContent).toContain('<script>admin</script>');
    expect(timeline.textContent).toContain('+1');
    expect(timeline.textContent).toContain('~1');
    expect(timeline.textContent).toContain('Initial snapshot');

    const items = timeline.querySelectorAll('.fp-timeline-item');
    expect(items[0].classList.contains('is-selected')).toBe(true);

    items[1].click();
    expect(onSelect).toHaveBeenCalledWith(9);
  });

  it('renders clickable changelog items and invokes onFocusEntry with world center', () => {
    const onFocusEntry = vi.fn();
    const before = {
      map_snapshot: {
        architecture: {
          furniture: [{ id: 'f1', x: 50, y: 50, assigned_hardware: [{ hardware_id: 1, hardware_name: 'PC-01' }] }],
        },
      },
    };
    const after = {
      map_snapshot: {
        architecture: {
          furniture: [{ id: 'f1', x: 250, y: 120, assigned_hardware: [{ hardware_id: 1, hardware_name: 'PC-01' }] }],
        },
      },
    };

    const diff = computeVisualDiff(after, before);
    renderChangelogList(changelog, diff, { onFocusEntry });

    const btn = changelog.querySelector('.fp-change-item');
    expect(btn).not.toBeNull();
    expect(btn.textContent).toContain('PC-01');
    expect(btn.textContent).toContain('Moved');

    btn.click();
    expect(onFocusEntry).toHaveBeenCalledTimes(1);
    expect(onFocusEntry.mock.calls[0][0].center).toEqual({ x: 250, y: 120 });
  });

  it('toggles all timeline timestamps between relative and exact date on click without selecting revision', () => {
    const onSelect = vi.fn();
    const tenMinsAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const revisions = [
      {
        id: 21,
        user_id: 'admin',
        created_at: '2026-12-27 18:00:00',
        created_at_iso: tenMinsAgoIso,
        map_snapshot: { architecture: { walls: [], floor_zones: [], furniture: [] } },
      },
      {
        id: 20,
        user_id: 'admin',
        created_at: '2026-12-27 17:00:00',
        created_at_iso: new Date(Date.now() - 70 * 60 * 1000).toISOString(),
        map_snapshot: { architecture: { walls: [], floor_zones: [], furniture: [] } },
      },
    ];

    renderTimelineList(timeline, revisions, 21, { onSelect });
    const timeEls = timeline.querySelectorAll('.fp-time-toggle');
    expect(timeEls).toHaveLength(2);
    expect(timeEls[0].textContent).toBe('10m ago');
    expect(timeEls[1].textContent).toBe('1h ago');

    // Clicking the timestamp toggles both items to exact date/time without triggering onSelect
    timeEls[0].click();
    expect(onSelect).not.toHaveBeenCalled();
    expect(timeEls[0].textContent).not.toBe('10m ago');
    expect(timeEls[0].textContent).toMatch(/\d{4}/);
    expect(timeEls[1].textContent).toMatch(/\d{4}/);

    // Clicking again switches back to relative
    timeEls[1].click();
    expect(onSelect).not.toHaveBeenCalled();
    expect(timeEls[0].textContent).toBe('10m ago');
    expect(timeEls[1].textContent).toBe('1h ago');
  });
});
