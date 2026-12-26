import { describe, it, expect, vi } from 'vitest';
import { on, off, emit } from '../src/event-bus.js';

describe('event-bus', () => {
  it('delivers emitted payloads to subscribed listeners', () => {
    const handler = vi.fn();
    on('test:event', handler);

    emit('test:event', { id: 42 });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 42 });
    off('test:event', handler);
  });

  it('stops delivering events after unsubscribing with off()', () => {
    const handler = vi.fn();
    on('test:unsub', handler);
    off('test:unsub', handler);

    emit('test:unsub', { id: 1 });

    expect(handler).not.toHaveBeenCalled();
  });

  it('supports multiple listeners and ignores unknown events safely', () => {
    const first = vi.fn();
    const second = vi.fn();
    on('test:multi', first);
    on('test:multi', second);

    emit('test:multi', 'payload');
    emit('test:nonexistent', 'ignored');

    expect(first).toHaveBeenCalledWith('payload');
    expect(second).toHaveBeenCalledWith('payload');

    off('test:multi', first);
    off('test:multi', second);
  });
});
