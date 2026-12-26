import { describe, it, expect } from 'vitest';
import { resolveEditorShortcut, shouldStartMarquee } from '../src/tools/shortcuts.js';

describe('tools/shortcuts', () => {
  it('resolves Figma single-key tool & snap shortcuts only in Edit Mode', () => {
    expect(resolveEditorShortcut({ key: 'v' }, true)).toEqual({ type: 'tool', tool: 'select' });
    expect(resolveEditorShortcut({ key: 'H' }, true)).toEqual({ type: 'tool', tool: 'hand' });
    expect(resolveEditorShortcut({ key: 'f' }, true)).toEqual({ type: 'tool', tool: 'floor' });
    expect(resolveEditorShortcut({ key: 'w' }, true)).toEqual({ type: 'tool', tool: 'wall' });
    expect(resolveEditorShortcut({ key: 'm' }, true)).toEqual({ type: 'tool', tool: 'furniture' });
    expect(resolveEditorShortcut({ key: 'a' }, true)).toEqual({ type: 'tool', tool: 'assets' });
    expect(resolveEditorShortcut({ key: 'g' }, true)).toEqual({ type: 'toggle-snap' });
    expect(resolveEditorShortcut({ key: 'r' }, true)).toEqual({ type: 'rotate-cw' });
    expect(resolveEditorShortcut({ key: 'l' }, true)).toEqual({ type: 'toggle-lock' });
    expect(resolveEditorShortcut({ key: 'd' }, true)).toEqual({ type: 'place-opening', openingType: 'door' });

    // Ignored in View Mode
    expect(resolveEditorShortcut({ key: 'w' }, false)).toBeNull();
    expect(resolveEditorShortcut({ key: 'g' }, false)).toBeNull();

    // Ignored when modifiers are held (e.g., Ctrl+A select all, Ctrl+V paste)
    expect(resolveEditorShortcut({ key: 'a', ctrlKey: true }, true)).toBeNull();
    expect(resolveEditorShortcut({ key: 'v', metaKey: true }, true)).toBeNull();
    expect(resolveEditorShortcut({ key: 'w', altKey: true }, true)).toBeNull();
  });

  it('resolves camera zoom shortcuts in both View and Edit Mode', () => {
    expect(resolveEditorShortcut({ key: '0', ctrlKey: true }, false)).toEqual({ type: 'zoom-fit' });
    expect(resolveEditorShortcut({ key: '1', metaKey: true }, true)).toEqual({ type: 'zoom-reset' });
    expect(resolveEditorShortcut({ key: '=', ctrlKey: true }, false)).toEqual({ type: 'zoom-in' });
    expect(resolveEditorShortcut({ key: '+', ctrlKey: true }, true)).toEqual({ type: 'zoom-in' });
    expect(resolveEditorShortcut({ key: '-', ctrlKey: true }, true)).toEqual({ type: 'zoom-out' });
  });

  it('prevents marquee box selection during Hand mode, Spacebar pan, or non-left mouse buttons', () => {
    expect(shouldStartMarquee({ activeTool: 'select', button: 0, isSpacePanning: false })).toBe(true);
    expect(shouldStartMarquee({ activeTool: 'assets', button: 0, isSpacePanning: false })).toBe(true);
    expect(shouldStartMarquee({ activeTool: 'select', button: 1, isSpacePanning: false })).toBe(false);
    expect(shouldStartMarquee({ activeTool: 'select', button: 2, isSpacePanning: false })).toBe(false);
    expect(shouldStartMarquee({ activeTool: 'select', button: 0, isSpacePanning: true })).toBe(false);
    expect(shouldStartMarquee({ activeTool: 'hand', button: 0, isSpacePanning: false })).toBe(false);
    expect(shouldStartMarquee({ activeTool: 'wall', button: 0, isSpacePanning: false })).toBe(false);
  });
});
