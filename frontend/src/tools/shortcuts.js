/**
 * tools/shortcuts.js — Pure keyboard shortcut resolver for Figma-grade CAD ergonomics.
 */

const SINGLE_KEY_TOOLS = Object.freeze({
  v: 'select',
  h: 'hand',
  f: 'floor',
  w: 'wall',
  m: 'furniture',
  a: 'assets',
});

/**
 * Resolves a keyboard event into a high-level editor or camera command.
 *
 * @param {{key: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean}} evt
 * @param {boolean} isEditing
 * @returns {{type: string, tool?: string}|null}
 */
export function resolveEditorShortcut(evt, isEditing) {
  if (!evt || typeof evt.key !== 'string') return null;

  const isCmd = Boolean(evt.ctrlKey || evt.metaKey);
  const key = evt.key.toLowerCase();

  // Camera shortcuts work in both View Mode and Edit Mode
  if (isCmd && !evt.altKey) {
    if (key === '0') return { type: 'zoom-fit' };
    if (key === '1') return { type: 'zoom-reset' };
    if (key === '=' || key === '+') return { type: 'zoom-in' };
    if (key === '-') return { type: 'zoom-out' };
  }

  if (!isEditing) return null;

  // Single-key tool & snap shortcuts (no modifier keys)
  if (!isCmd && !evt.altKey && !evt.shiftKey) {
    if (key in SINGLE_KEY_TOOLS) {
      return { type: 'tool', tool: SINGLE_KEY_TOOLS[key] };
    }
    if (key === 'g') {
      return { type: 'toggle-snap' };
    }
    if (key === 'r') {
      return { type: 'rotate-cw' };
    }
    if (key === 'l') {
      return { type: 'toggle-lock' };
    }
    if (key === 'd') {
      return { type: 'place-opening', openingType: 'door' };
    }
  }

  return null;
}

/**
 * Computes whether dragging on empty canvas in the current tool should draw a marquee box.
 */
export function shouldStartMarquee({ activeTool, button = 0, isSpacePanning = false }) {
  if (isSpacePanning) return false;
  if (button !== 0) return false;
  return activeTool === 'select' || activeTool === 'assets';
}
