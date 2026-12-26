import { describe, it, expect, beforeEach } from 'vitest';
import { mountAppShell } from '../src/template.js';

const REQUIRED_IDS = [
  'search-input',
  'search-btn',
  'search-results',
  'btn-view-filters',
  'view-filters-dropdown',
  'btn-clear-filters',
  'filter-hostname',
  'filter-ip',
  'filter-mac',
  'filter-user',
  'btn-edit-mode',
  'unsaved-indicator',
  'btn-history',
  'btn-export-png',
  'export-dropdown',
  'export-bg-group',
  'export-scale-group',
  'export-opt-header',
  'export-opt-legend',
  'export-opt-underlay',
  'btn-run-export',
  'btn-cancel-edit',
  'btn-save-edit',
  'history-panel',
  'history-panel-close',
  'history-timeline-list',
  'history-changelog-list',
  'history-banner',
  'history-banner-label',
  'history-mode-group',
  'history-banner-restore-wrap',
  'btn-history-restore',
  'btn-history-exit',
  'history-split-overlay',
  'history-split-before-img',
  'history-split-handle',
  'main-layout',
  'canvas-area',
  'grid-layer',
  'floorplan-container',
  'empty-state-overlay',
  'btn-empty-open-nav',
  'breadcrumb',
  'breadcrumb-all-maps',
  'selection-action-bar',
  'toolbar-panel',
  'btn-toggle-snap',
  'btn-undo',
  'btn-redo',
  'btn-zoom-in',
  'btn-zoom-out',
  'btn-zoom-reset',
  'btn-zoom-fit',
  'explorer-panel',
  'edit-dock-tabs',
  'build-tab-panel',
  'build-active-hint',
  'btn-stop-draw',
  'assets-catalog-panel',
  'assets-catalog-search',
  'assets-catalog-body',
  'furniture-catalog-panel',
  'furniture-catalog-body',
  'floor-color-picker',
  'wall-type-picker',
  'opening-picker',
  'underlay-file-input',
  'btn-underlay-upload',
  'underlay-controls',
  'underlay-opacity',
  'underlay-scale',
  'right-panel-title',
  'explorer-body',
  'layers-body',
  'properties-panel',
  'properties-title',
  'asset-edit-modal',
  'asset-edit-close',
  'asset-edit-table',
  'asset-edit-device',
  'asset-edit-chair',
  'asset-edit-rotation',
  'asset-edit-assigned-list',
  'asset-edit-assign-btn',
  'asset-edit-cancel',
  'asset-edit-save',
  'map-navigator-modal',
  'nav-default-actions',
  'nav-edit-actions',
  'btn-edit-order',
  'btn-new-map',
  'btn-cancel-order',
  'btn-save-order',
  'nav-sidebar-search',
  'navigator-sidebar',
  'navigator-grid',
  'create-map-modal',
  'create-map-close',
  'create-map-building-sel',
  'create-map-building-txt',
  'create-map-floor-sel',
  'create-map-floor-txt',
  'create-map-room-txt',
  'create-map-w',
  'create-map-h',
  'btn-cancel-create',
  'btn-submit-create',
  'fp-properties-modal',
  'prop-close-header-btn',
  'prop-name-input',
  'prop-parent-group',
  'prop-parent-select',
  'btn-cancel-prop',
  'btn-save-prop',
  'confirm-modal',
  'confirm-modal-message',
  'confirm-modal-cancel',
  'confirm-modal-ok',
  'asset-tooltip',
  'notification',
];

describe('mountAppShell', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="floorplan-root"></div>';
  });

  it('mounts every required UI element inside #floorplan-root', () => {
    const root = document.getElementById('floorplan-root');
    mountAppShell(root);

    for (const id of REQUIRED_IDS) {
      expect(document.getElementById(id), `Missing expected element #${id}`).not.toBeNull();
    }
  });

  it('is idempotent when called multiple times', () => {
    const root = document.getElementById('floorplan-root');
    mountAppShell(root);
    const firstTopbar = root.querySelector('.fp-topbar');

    mountAppShell(root);
    expect(root.querySelectorAll('.fp-topbar')).toHaveLength(1);
    expect(root.querySelector('.fp-topbar')).toBe(firstTopbar);
  });

  it('uses clean inline SVGs instead of raw emojis in breadcrumb and confirm dialog', () => {
    const root = document.getElementById('floorplan-root');
    mountAppShell(root);

    const breadcrumb = document.getElementById('breadcrumb');
    const confirmIcon = root.querySelector('.fp-confirm-dialog__icon');

    expect(breadcrumb.textContent).not.toContain('🗺️');
    expect(breadcrumb.querySelector('svg')).not.toBeNull();
    expect(confirmIcon.textContent).not.toContain('⚠️');
    expect(confirmIcon.querySelector('svg')).not.toBeNull();
  });
});
