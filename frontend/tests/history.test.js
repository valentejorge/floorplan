import { describe, it, expect } from 'vitest';
import { HistoryStack } from '../src/history.js';

describe('HistoryStack', () => {
  const makeSnapshot = (id, wallCount) => ({
    room_data: { id, name: 'Office A', canvas_width: 1200, canvas_height: 800 },
    architecture: {
      floor_zones: [],
      walls: Array.from({ length: wallCount }, (_, i) => ({ id: `w${i}` })),
      doors: [],
      furniture: [],
    },
    assets: [{ hardware_id: 1, hardware_name: 'SRV-01' }],
  });

  it('preserves room_data and assets across undo and redo', () => {
    const stack = new HistoryStack(50);
    stack.reset(makeSnapshot(7, 1));
    stack.push(makeSnapshot(7, 2));
    stack.push(makeSnapshot(7, 3));

    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);
    expect(stack.isDirty()).toBe(true);

    const prev = stack.undo();
    expect(prev.room_data.id).toBe(7);
    expect(prev.assets).toHaveLength(1);
    expect(prev.architecture.walls).toHaveLength(2);
    expect(stack.canRedo()).toBe(true);

    const initial = stack.undo();
    expect(initial.architecture.walls).toHaveLength(1);
    expect(stack.isDirty()).toBe(false);
    expect(stack.canUndo()).toBe(false);

    const next = stack.redo();
    expect(next.architecture.walls).toHaveLength(2);
    expect(stack.isDirty()).toBe(true);
  });

  it('truncates future redo branch when pushing after undo', () => {
    const stack = new HistoryStack(50);
    stack.reset(makeSnapshot(1, 0));
    stack.push(makeSnapshot(1, 1));
    stack.push(makeSnapshot(1, 2));

    stack.undo(); // back to 1 wall
    stack.push(makeSnapshot(1, 5)); // new branch

    expect(stack.canRedo()).toBe(false);
    expect(stack.current().architecture.walls).toHaveLength(5);
  });

  it('enforces max capacity without crashing', () => {
    const stack = new HistoryStack(3);
    stack.reset(makeSnapshot(1, 0));
    stack.push(makeSnapshot(1, 1));
    stack.push(makeSnapshot(1, 2));
    stack.push(makeSnapshot(1, 3));

    expect(stack.size()).toBe(3);
    expect(stack.current().architecture.walls).toHaveLength(3);
  });

  it('deep-clones snapshots so external mutations cannot corrupt history', () => {
    const stack = new HistoryStack(10);
    const snap = makeSnapshot(9, 1);
    stack.reset(snap);

    snap.room_data.name = 'MUTATED';
    snap.architecture.walls.push({ id: 'injected' });

    expect(stack.current().room_data.name).toBe('Office A');
    expect(stack.current().architecture.walls).toHaveLength(1);
  });
});
