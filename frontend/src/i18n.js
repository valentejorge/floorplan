/**
 * i18n.js — Lightweight English-first translation helper ready for OCS language packs.
 */

const DEFAULT_EN = Object.freeze({
  'app.title': 'floorplan',
  'action.edit_map': 'Edit Map',
  'action.save': 'Save',
  'action.cancel': 'Cancel',
  'action.history': 'History',
  'action.export_png': 'Export PNG',
  'action.restore': 'Restore',
  'action.confirm_restore': 'Confirm Restore',
  'history.title': 'Revision History (Time Travel)',
  'history.empty': 'No saved revisions for this room yet.',
  'history.restored': 'Room restored to revision #{id}.',
  'history.initial': 'Initial snapshot',
  'history.layout_updated': 'Layout updated',
  'export.success': 'Floorplan exported as PNG.',
  'export.empty': 'Nothing to export on the canvas.',
});

let overrides = {};

export function setTranslations(dict) {
  overrides = dict && typeof dict === 'object' ? { ...dict } : {};
}

export function resetTranslations() {
  overrides = {};
}

/**
 * Resolves a translation key with optional `{placeholder}` interpolation.
 *
 * @param {string} key
 * @param {Record<string, string|number>} [params]
 * @returns {string}
 */
export function t(key, params = {}) {
  const template = overrides[key] ?? DEFAULT_EN[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`
  );
}
