import { describe, it, expect, beforeEach } from 'vitest';
import { mountAppShell } from '../src/template.js';
import { mapStore } from '../src/state/map-store.js';
import { checkEditMode } from '../src/edit-mode.js';

describe('edit-mode dirty check', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="floorplan-root"></div>';
    mountAppShell();
    mapStore.reset();
  });

  it('resolves immediately without modal when not in edit mode', async () => {
    const allowed = await checkEditMode();
    expect(allowed).toBe(true);
    expect(document.getElementById('confirm-modal').classList.contains('visible')).toBe(false);
  });

  it('resolves immediately when in edit mode with NO unsaved changes', async () => {
    document.getElementById('main-layout').classList.add('is-editing');
    mapStore.setEditMode(true);
    mapStore.setDirty(false);

    const allowed = await checkEditMode();
    expect(allowed).toBe(true);
    expect(document.getElementById('confirm-modal').classList.contains('visible')).toBe(false);
  });

  it('opens confirm modal when in edit mode WITH unsaved changes and respects Cancel/Continue', async () => {
    document.getElementById('main-layout').classList.add('is-editing');
    mapStore.setEditMode(true);
    mapStore.setDirty(true);

    const promise = checkEditMode();
    const modal = document.getElementById('confirm-modal');
    expect(modal.classList.contains('visible')).toBe(true);

    document.getElementById('confirm-modal-cancel').click();
    expect(await promise).toBe(false);
    expect(modal.classList.contains('visible')).toBe(false);
  });
});
