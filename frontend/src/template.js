/**
 * template.js — Single Source of Truth for the Floorplan UI shell.
 *
 * Mounted into `#floorplan-root` both in Vite standalone dev mode (`index.html`)
 * and inside OCS Inventory (`ms_floorplan.php`), eliminating HTML duplication.
 */

export const APP_SHELL_HTML = `
    <!-- ── Topbar ──────────────────────────────────────────────── -->
    <header class="fp-topbar">
      <!-- Left: Brand -->
      <div class="fp-topbar__left">
        <div class="fp-topbar__brand">
          <span class="fp-topbar__logo" aria-hidden="true">
            <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <rect x="1.5" y="1.5" width="15" height="15" rx="2.5"/>
              <line x1="1.5" y1="9" x2="16.5" y2="9"/>
              <line x1="9" y1="1.5" x2="9" y2="16.5"/>
            </svg>
          </span>
          <span class="fp-topbar__title">floorplan</span>
        </div>
      </div>

      <!-- Center: Unified Command Search Pill -->
      <div class="fp-topbar__center">
        <div class="fp-search-wrapper">
          <button id="search-btn" type="button" class="fp-search-pill__icon" aria-label="Search" title="Search">
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="9" cy="9" r="6"/>
              <line x1="13.5" y1="13.5" x2="17.5" y2="17.5"/>
            </svg>
          </button>
          <input id="search-input" class="fp-topbar__input" type="text" placeholder="Search hostname, IP, MAC, user, maps…" autocomplete="off" aria-label="Search floorplans and IT assets" />
          <kbd class="fp-search-pill__kbd" aria-hidden="true">/</kbd>
          <div id="search-results" class="fp-search-results"></div>
        </div>
      </div>

      <!-- Right: Contextual Toolbar -->
      <div class="fp-topbar__right" role="toolbar" aria-label="Floorplan actions">
        <!-- Secondary Canvas Controls -->
        <div class="fp-topbar__group" role="group" aria-label="View and map utilities">
          <div class="fp-dropdown">
            <button id="btn-view-filters" type="button" class="fp-topbar__tool-btn" aria-haspopup="true" aria-expanded="false" title="Map Label Filters">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M10 3.5C4.8 3.5 1.8 10 1.8 10C1.8 10 4.8 16.5 10 16.5C15.2 16.5 18.2 10 18.2 10C18.2 10 15.2 3.5 10 3.5Z"/>
                <circle cx="10" cy="10" r="2.75"/>
              </svg>
              <span>View</span>
              <span id="view-filters-badge" class="fp-topbar__badge" style="display:none;">0</span>
            </button>

            <div id="view-filters-dropdown" class="fp-dropdown__panel">
              <div class="fp-flex fp-items-center fp-justify-between fp-mb-8">
                <div class="fp-text-label">Map Labels</div>
                <button id="btn-clear-filters" type="button" class="fp-btn-clear">Clear</button>
              </div>

              <label class="fp-filter-label">
                <input type="checkbox" id="filter-hostname"> Hostname
              </label>
              <label class="fp-filter-label">
                <input type="checkbox" id="filter-ip"> IP Address
              </label>
              <label class="fp-filter-label">
                <input type="checkbox" id="filter-mac"> MAC Address
              </label>
              <label class="fp-filter-label">
                <input type="checkbox" id="filter-user"> User
              </label>
            </div>
          </div>

          <button id="btn-history" type="button" class="fp-topbar__icon-btn" aria-label="Revision History" title="Revision History">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/>
              <polyline points="12 7 12 12 15 14"/>
            </svg>
          </button>

          <div class="fp-dropdown">
            <button id="btn-export-png" type="button" class="fp-topbar__icon-btn" aria-expanded="false" aria-controls="export-dropdown" aria-label="Export PNG" title="Export PNG">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
            </button>

            <div id="export-dropdown" class="fp-dropdown__panel fp-export-panel">
              <div class="fp-text-label fp-mb-8">Export PNG</div>

              <div class="fp-export-section">
                <div class="fp-export-section__label">Background</div>
                <div id="export-bg-group" class="fp-seg-group" role="group" aria-label="Export background">
                  <button type="button" class="fp-seg-btn is-active" data-value="white" aria-pressed="true">White</button>
                  <button type="button" class="fp-seg-btn" data-value="transparent" aria-pressed="false">Transparent</button>
                </div>
              </div>

              <div class="fp-export-section">
                <div class="fp-export-section__label">Quality</div>
                <div id="export-scale-group" class="fp-seg-group" role="group" aria-label="Export quality">
                  <button type="button" class="fp-seg-btn is-active" data-value="2" aria-pressed="true">Standard 2×</button>
                  <button type="button" class="fp-seg-btn" data-value="3" aria-pressed="false">Print HD 3×</button>
                </div>
              </div>

              <div class="fp-export-section">
                <label class="fp-filter-label">
                  <input type="checkbox" id="export-opt-header" checked> Title &amp; Date Header
                </label>
                <label class="fp-filter-label">
                  <input type="checkbox" id="export-opt-legend" checked> Health Legend
                </label>
                <label class="fp-filter-label">
                  <input type="checkbox" id="export-opt-underlay"> Blueprint Underlay
                </label>
              </div>

              <button id="btn-run-export" type="button" class="fp-topbar__primary-btn fp-export-submit">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>

        <span class="fp-topbar__divider" role="separator" aria-orientation="vertical"></span>

        <!-- Primary Mode CTA -->
        <div class="fp-topbar__cta" role="group" aria-label="Map editing">
          <span id="unsaved-indicator" class="fp-unsaved-pill" style="display:none;">Unsaved</span>
          <button id="btn-edit-mode" type="button" class="fp-topbar__primary-btn">
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14.5 3.5L16.5 5.5L5.5 16.5L3.5 16.5L3.5 14.5L14.5 3.5Z"/>
            </svg>
            <span>Edit Map</span>
          </button>
          <button id="btn-cancel-edit" type="button" class="fp-topbar__ghost-btn" style="display:none;">
            <span>Cancel</span>
          </button>
          <button id="btn-save-edit" type="button" class="fp-topbar__primary-btn" style="display:none;">
            <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
              <polyline points="7 3 7 8 15 8"/>
            </svg>
            <span>Save</span>
          </button>
        </div>
      </div>
    </header>

    <!-- ── Main Layout ──────────────────────────────────────────── -->
    <div class="fp-layout" id="main-layout">

      <!-- Canvas Area -->
      <div class="fp-canvas-area" id="canvas-area">
        <div class="fp-grid-layer" id="grid-layer"></div>
        <div id="floorplan-container"></div>

        <!-- Empty State Overlay -->
        <div id="empty-state-overlay" class="fp-modal-overlay" style="display:none; pointer-events:none; z-index:40;">
          <div class="fp-modal-card">
            <svg class="fp-empty-icon" viewBox="0 0 24 24" width="64" height="64" stroke="var(--fp-primary)" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon>
              <line x1="9" y1="3" x2="9" y2="18"></line>
              <line x1="15" y1="6" x2="15" y2="21"></line>
            </svg>
            <h2 class="fp-text-h2">No Map Loaded</h2>
            <p class="fp-text-muted fp-mb-24" style="max-width:300px;">Click on <strong>All Maps</strong> in the top-left corner to navigate to an existing room or create a new one.</p>
            <button id="btn-empty-open-nav" class="fp-btn-primary fp-flex fp-justify-center fp-full-w" style="pointer-events:auto; padding:10px;">Open Map Navigator</button>
          </div>
        </div>

        <!-- Interactive Breadcrumb Overlay -->
        <nav id="breadcrumb" class="fp-canvas-breadcrumb"><a href="#" id="breadcrumb-all-maps" class="fp-breadcrumb__root" title="Open Navigator"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg><span>All Maps</span></a></nav>

        <!-- Time Travel Visual Diff Floating Banner -->
        <div id="history-banner" class="fp-history-banner" style="display:none;" role="region" aria-label="Time travel revision controls">
          <div class="fp-history-banner__meta">
            <span class="fp-history-banner__pill">Time Travel</span>
            <span id="history-banner-label" class="fp-history-banner__label">Loading…</span>
          </div>

          <div id="history-mode-group" class="fp-seg-group fp-history-banner__modes" role="group" aria-label="Diff view mode">
            <button type="button" class="fp-seg-btn is-active" data-mode="overlay" aria-pressed="true">Diff Overlay</button>
            <button type="button" class="fp-seg-btn" data-mode="split" aria-pressed="false">Before / After</button>
            <button type="button" class="fp-seg-btn" data-mode="preview" aria-pressed="false">Clean Preview</button>
          </div>

          <div class="fp-history-banner__actions">
            <div id="history-banner-restore-wrap" class="fp-history-banner__restore" data-state="idle">
              <button type="button" id="btn-history-restore" class="fp-topbar__primary-btn fp-history-banner__btn">Restore</button>
            </div>
            <button type="button" id="btn-history-exit" class="fp-topbar__ghost-btn fp-history-banner__btn">Exit</button>
          </div>
        </div>

        <!-- Before / After Draggable Split Curtain -->
        <div id="history-split-overlay" class="fp-history-split" style="display:none; --split-pct: 50%;">
          <div class="fp-history-split__before-wrap">
            <img id="history-split-before-img" class="fp-history-split__before-img" alt="Previous revision snapshot" draggable="false" />
          </div>
          <span id="history-split-before-tag" class="fp-history-split__tag fp-history-split__tag--before">Before</span>
          <span id="history-split-after-tag" class="fp-history-split__tag fp-history-split__tag--after">After</span>
          <div class="fp-history-split__divider">
            <button
              type="button"
              id="history-split-handle"
              class="fp-history-split__handle"
              role="slider"
              aria-label="Drag to compare before and after revisions"
              aria-valuemin="5"
              aria-valuemax="95"
              aria-valuenow="50"
              title="Drag to compare Before / After"
            >
              <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="7 5 2 10 7 15"/>
                <polyline points="13 5 18 10 13 15"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- Floating Contextual Selection Action Bar (Edit Mode) -->
        <div id="selection-action-bar" class="fp-selbar" style="display:none;" role="toolbar" aria-label="Selection actions"></div>

        <!-- Minimalist Bottom Editor Control Pill (Cursor, Undo/Redo, Snap) -->
        <div class="fp-toolbar" id="toolbar-panel" role="toolbar" aria-label="Canvas mode and document actions">
          <button type="button" class="fp-tool-btn fp-tool-btn--labeled active" data-tool="select" data-tooltip="Select &amp; Marquee (V)" aria-label="Select" aria-pressed="true">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 2 L4 16 L8 12 L12 18 L14 17 L10 11 L15 10 Z"/>
            </svg>
            <span>Select</span>
          </button>

          <button type="button" class="fp-tool-btn fp-tool-btn--labeled" data-tool="hand" data-tooltip="Pan Canvas (H · hold Space)" aria-label="Pan" aria-pressed="false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/>
              <path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v6"/>
              <path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/>
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>
            </svg>
            <span>Pan</span>
          </button>

          <div class="fp-toolbar__sep" role="separator"></div>

          <button type="button" id="btn-undo" class="fp-tool-btn" data-tooltip="Undo (Ctrl+Z)" aria-label="Undo" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 14 4 9 9 4"/>
              <path d="M20 20v-7a4 4 0 0 0-4-4H4"/>
            </svg>
          </button>

          <button type="button" id="btn-redo" class="fp-tool-btn" data-tooltip="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 14 20 9 15 4"/>
              <path d="M4 20v-7a4 4 0 0 1 4-4h12"/>
            </svg>
          </button>

          <div class="fp-toolbar__sep" role="separator"></div>

          <button type="button" id="btn-toggle-snap" class="fp-tool-btn fp-tool-btn--labeled fp-tool-btn--toggle active" data-tooltip="Grid Snap: ON (G · hold Alt to bypass)" aria-label="Toggle Grid Snap" aria-pressed="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 15v-2a6 6 0 1 1 12 0v2"/>
              <path d="M6 15h4v4H6z"/>
              <path d="M14 15h4v4h-4z"/>
            </svg>
            <span>Snap</span>
          </button>
        </div>

        <div class="fp-camera-controls">
          <button id="btn-zoom-in" title="Zoom In">+</button>
          <button id="btn-zoom-out" title="Zoom Out">−</button>
          <button id="btn-zoom-reset" class="text-btn" title="100%">100%</button>
          <button id="btn-zoom-fit" class="text-btn" title="Fit">Fit</button>
        </div>
      </div>

      <!-- Single Right Inspector Dock (.fp-explorer) -->
      <aside class="fp-explorer" id="explorer-panel">

        <!-- ── Time Travel Revision History Panel ───────────────────── -->
        <div id="history-panel" class="fp-overlay-panel fp-history-panel" style="display:none;">
          <div class="fp-panel-header fp-explorer__header">
            <h3 class="fp-panel-title">Version History</h3>
            <button id="history-panel-close" type="button" class="fp-panel-close" title="Exit Time Travel">&times;</button>
          </div>
          <div class="fp-history-panel__section-label">Revisions</div>
          <div id="history-timeline-list" class="fp-history-panel__timeline">
            <div class="fp-nav-empty">No saved revisions yet.</div>
          </div>
          <div class="fp-history-panel__section-label">Changes in Revision</div>
          <div id="history-changelog-list" class="fp-history-panel__changelog"></div>
        </div>

        <!-- ── Canva-Style Edit Mode Tabs ───────────────────────────── -->
        <div id="edit-dock-tabs" class="fp-edit-tabs" role="tablist" aria-label="Editor studio tabs">
          <button type="button" class="fp-edit-tab is-active" role="tab" data-tab="build" aria-selected="true" aria-controls="build-tab-panel">Build</button>
          <button type="button" class="fp-edit-tab" role="tab" data-tab="furniture" aria-selected="false" aria-controls="furniture-catalog-panel">Furniture</button>
          <button type="button" class="fp-edit-tab" role="tab" data-tab="assets" aria-selected="false" aria-controls="assets-catalog-panel">Assets</button>
          <button type="button" class="fp-edit-tab" role="tab" data-tab="layers" aria-selected="false" aria-controls="layers-body">Layers</button>
        </div>

        <!-- ── Build Tab Panel (Walls + Floor Zones) ────────────────── -->
        <div id="build-tab-panel" class="fp-dock-tab-panel" data-tab-panel="build" style="display:none;">
          <div id="build-active-hint" class="fp-build-hint" style="display:none;">
            <span id="build-active-hint-text"></span>
            <button type="button" id="btn-stop-draw" class="fp-build-hint__stop">Done (Esc)</button>
          </div>

          <div class="fp-build-section">
            <div class="fp-build-section__header">
              <span class="fp-build-section__title">Walls</span>
              <span class="fp-build-section__kbd">W</span>
            </div>
            <div id="wall-type-picker" class="fp-build-list">
              <button type="button" class="fp-wall-option active" data-type="exterior">
                <div class="fp-wall-preview fp-wall-preview--exterior"></div>
                <span class="fp-picker-label">Exterior Wall</span>
              </button>
              <button type="button" class="fp-wall-option" data-type="interior">
                <div class="fp-wall-preview fp-wall-preview--interior"></div>
                <span class="fp-picker-label">Interior Partition</span>
              </button>
              <button type="button" class="fp-wall-option" data-type="glass">
                <div class="fp-wall-preview fp-wall-preview--glass"></div>
                <span class="fp-picker-label">Glass Wall</span>
              </button>
            </div>
          </div>

          <div class="fp-build-section">
            <div class="fp-build-section__header">
              <span class="fp-build-section__title">Floor Zones</span>
              <span class="fp-build-section__kbd">F</span>
            </div>
            <div id="floor-color-picker" class="fp-floor-grid">
              <button type="button" class="fp-floor-option active" data-color="#9ab8a0">
                <div class="fp-floor-swatch" style="background:#9ab8a0;"></div>
                <span class="fp-picker-label">Carpet Green</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#d4cfc4">
                <div class="fp-floor-swatch" style="background:#d4cfc4;"></div>
                <span class="fp-picker-label">Tile Beige</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#8fa8c8">
                <div class="fp-floor-swatch" style="background:#8fa8c8;"></div>
                <span class="fp-picker-label">Corporate Blue</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#c4b896">
                <div class="fp-floor-swatch" style="background:#c4b896;"></div>
                <span class="fp-picker-label">Wood Floor</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#bbb">
                <div class="fp-floor-swatch" style="background:#bbb;"></div>
                <span class="fp-picker-label">Concrete</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#e8e0d0">
                <div class="fp-floor-swatch" style="background:#e8e0d0;"></div>
                <span class="fp-picker-label">White Tile</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#7a9a8a">
                <div class="fp-floor-swatch" style="background:#7a9a8a;"></div>
                <span class="fp-picker-label">Dark Carpet</span>
              </button>
              <button type="button" class="fp-floor-option" data-color="#dbb8a0">
                <div class="fp-floor-swatch" style="background:#dbb8a0;"></div>
                <span class="fp-picker-label">Terracotta</span>
              </button>
            </div>
          </div>

          <div class="fp-build-section">
            <div class="fp-build-section__header">
              <span class="fp-build-section__title">Doors &amp; Windows</span>
              <span class="fp-build-section__kbd">D</span>
            </div>
            <div id="opening-picker" class="fp-floor-grid">
              <button type="button" class="fp-opening-option" draggable="true" data-opening="door">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 20V4h10v16"/>
                  <path d="M15 20a10 10 0 0 0 6-9.5"/>
                  <line x1="3" y1="20" x2="21" y2="20"/>
                </svg>
                <span class="fp-picker-label">Door</span>
              </button>
              <button type="button" class="fp-opening-option" draggable="true" data-opening="window">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="8" width="18" height="8" rx="1"/>
                  <line x1="12" y1="8" x2="12" y2="16"/>
                  <line x1="3" y1="12" x2="21" y2="12"/>
                </svg>
                <span class="fp-picker-label">Window</span>
              </button>
            </div>
          </div>

          <div class="fp-build-section">
            <div class="fp-build-section__header">
              <span class="fp-build-section__title">Blueprint Underlay</span>
            </div>

            <input type="file" id="underlay-file-input" accept="image/png,image/jpeg,image/webp" hidden />

            <div id="underlay-empty-state">
              <button type="button" id="btn-underlay-upload" class="fp-underlay-upload-btn">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2"/>
                  <circle cx="8.5" cy="8.5" r="1.5"/>
                  <polyline points="21 15 16 10 5 21"/>
                </svg>
                <span>Import Blueprint (PNG/JPG)</span>
              </button>
            </div>

            <div id="underlay-controls" class="fp-underlay-card" style="display:none;">
              <div class="fp-underlay-card__top">
                <span id="underlay-file-name" class="fp-underlay-card__name">blueprint.png</span>
                <div class="fp-underlay-card__actions">
                  <button type="button" id="btn-underlay-visibility" class="fp-underlay-icon-btn is-active" title="Hide Blueprint" aria-pressed="true">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                  <button type="button" id="btn-underlay-lock" class="fp-underlay-icon-btn is-locked" title="Unlock to reposition blueprint" aria-pressed="true">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  </button>
                  <button type="button" id="btn-underlay-remove" class="fp-underlay-icon-btn fp-underlay-icon-btn--danger" title="Remove Blueprint">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  </button>
                </div>
              </div>

              <div class="fp-underlay-slider">
                <div class="fp-prop-row">
                  <span class="fp-text-muted">Opacity</span>
                  <span id="underlay-opacity-val" class="fp-text-body">35%</span>
                </div>
                <input type="range" id="underlay-opacity" min="10" max="85" step="5" value="35" class="fp-range-input" />
              </div>

              <div class="fp-underlay-slider">
                <div class="fp-prop-row">
                  <span class="fp-text-muted">Scale</span>
                  <span id="underlay-scale-val" class="fp-text-body">100%</span>
                </div>
                <input type="range" id="underlay-scale" min="25" max="250" step="5" value="100" class="fp-range-input" />
              </div>
            </div>
          </div>

          <p class="fp-build-tip">Click any wall or floor style to draw. Walls snap to corners automatically — press <strong>Backspace</strong> to undo a corner, or click a wall to drag its vertices. Doors &amp; Windows auto-align to walls.</p>
        </div>

        <!-- ── IT Assets Tab Panel ──────────────────────────────────── -->
        <div id="assets-catalog-panel" class="fp-dock-tab-panel" data-tab-panel="assets" style="display:none;">
          <div class="fp-search-bar">
            <input type="text" id="assets-catalog-search" placeholder="Filter unmapped OCS assets..." class="fp-input-search">
          </div>
          <div id="assets-catalog-body" class="fp-picker-body">
            <div class="fp-nav-empty">Loading...</div>
          </div>
        </div>

        <!-- ── Furniture Tab Panel ──────────────────────────────────── -->
        <div id="furniture-catalog-panel" class="fp-dock-tab-panel" data-tab-panel="furniture" style="display:none;">
          <div class="fp-dock-subtip">Drag onto canvas or click to place</div>
          <div id="furniture-catalog-body" class="fp-catalog-body"></div>
        </div>

        <!-- Main Explorer Header -->
        <div class="fp-panel-header fp-explorer__header" id="explorer-main-header">
          <h3 class="fp-panel-title" id="right-panel-title">Hosts</h3>
        </div>

        <!-- View Mode: IT Hosts List -->
        <div id="explorer-body" class="fp-explorer__body">
          <div class="fp-nav-empty">Loading IT Assets...</div>
        </div>

        <!-- Edit Mode Default: Layers Tree -->
        <div id="layers-body" class="fp-explorer__body" style="display: none;">
          <div class="fp-nav-empty">No Layers</div>
        </div>

        <!-- Dynamic Details / Inspector Panel -->
        <div id="properties-panel" class="fp-properties fp-host-details is-hidden" style="display:none;">
          <div class="fp-panel-header fp-explorer__header">
            <h3 class="fp-panel-title" id="properties-title">Details</h3>
          </div>
          <div class="fp-prop-empty">No selection</div>
        </div>

        <!-- Asset Micro-Edit Panel -->
        <div id="asset-edit-modal" class="fp-overlay-panel fp-asset-edit-panel" style="display:none;">
          <div class="fp-panel-header fp-explorer__header">
            <h3 class="fp-panel-title">Layout Configuration</h3>
            <button id="asset-edit-close" class="fp-panel-close" title="Close Panel">&times;</button>
          </div>
          <div class="fp-picker-body">
            <div class="fp-form-group">
              <label class="fp-form-label">Table</label>
              <select id="asset-edit-table" class="fp-select">
                <option value="none">None</option>
                <option value="desk_small">Small Desk</option>
                <option value="desk_straight">Straight Desk</option>
                <option value="desk_l">L-Desk</option>
                <option value="desk_round">Round Table</option>
                <option value="meeting_table">Meeting Table</option>
                <option value="reception_counter">Reception Desk</option>
                <option value="rack_cabinet">Server Rack</option>
                <option value="printer_floor">Floor Copier</option>
              </select>
            </div>

            <div class="fp-form-group">
              <label class="fp-form-label">Device</label>
              <select id="asset-edit-device" class="fp-select">
                <option value="none">None</option>
                <option value="desktop_single">Desktop (1 Monitor)</option>
                <option value="desktop_dual">Desktop (2 Monitors)</option>
                <option value="laptop">Laptop</option>
                <option value="server_unit">Server 1U</option>
                <option value="switch_unit">Switch</option>
                <option value="printer_unit">Printer</option>
                <option value="monitor_wall">Wall Monitor</option>
                <option value="conference_phone">Conference Phone</option>
              </select>
            </div>

            <div class="fp-form-group">
              <label class="fp-form-label">Chair</label>
              <select id="asset-edit-chair" class="fp-select">
                <option value="none">None</option>
                <option value="office_chair">Office Chair</option>
                <option value="executive_chair">Executive Chair</option>
                <option value="meeting_chairs_4">Meeting Chairs (x4)</option>
                <option value="meeting_chairs_6">Meeting Chairs (x6)</option>
              </select>
            </div>

            <div class="fp-form-group">
              <label class="fp-form-label">Internal Rotation</label>
              <select id="asset-edit-rotation" class="fp-select">
                <option value="0">0º (Up)</option>
                <option value="90">90º (Right)</option>
                <option value="180">180º (Down)</option>
                <option value="270">270º (Left)</option>
              </select>
            </div>

            <div class="fp-form-group" style="margin-top: 12px; border-top: 1px solid var(--fp-border, #e2e8f0); padding-top: 12px;">
              <label class="fp-form-label" style="display:flex; justify-content:space-between;">
                <span>Assigned IT Assets</span>
              </label>
              <div id="asset-edit-assigned-list" style="display:flex; flex-direction:column; gap:6px; margin-bottom: 8px;"></div>
              <div style="display:flex; gap:4px; margin-top:8px;">
                <button id="asset-edit-assign-btn" class="fp-btn fp-btn--outline" style="width:100%; justify-content:center;">
                  + Assign Asset
                </button>
              </div>
            </div>

            <div style="display:flex; gap:8px; margin-top:20px; margin-bottom:12px;">
              <button class="fp-btn fp-btn--outline" id="asset-edit-cancel" style="flex:1;">Cancel</button>
              <button class="fp-btn fp-btn--primary" id="asset-edit-save" style="flex:1;">Save</button>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- ── Map Navigator Modal ──────────────────────────────────── -->
    <div id="map-navigator-modal" class="fp-modal">
      <div class="fp-modal__content fp-navigator">
        <div class="fp-navigator__header">
          <button class="fp-navigator__close" style="margin-right:12px; display:flex; align-items:center; justify-content:center; padding:4px;" title="Back">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          </button>
          <div class="fp-navigator__title">Map Navigator</div>
          <div style="flex:1;"></div>
          <div style="position:relative; display:flex; align-items:center;">
            <div id="nav-default-actions" style="display:flex; transition: opacity 0.2s ease-in-out; opacity: 1; pointer-events: auto;">
              <button class="fp-btn fp-btn--primary" id="btn-edit-order" style="margin-left:8px;" title="Edit Map Order">
                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.5 3.5L16.5 5.5L5.5 16.5L3.5 16.5L3.5 14.5L14.5 3.5Z"/></svg>
                Edit Map
              </button>
              <button class="fp-btn fp-btn--primary" id="btn-new-map" style="margin-left:8px;" title="New Map">
                <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                New Map
              </button>
            </div>
            <div id="nav-edit-actions" style="position:absolute; right:0; display:flex; transition: opacity 0.2s ease-in-out; opacity: 0; pointer-events: none;">
              <button class="fp-btn fp-btn--outline" id="btn-cancel-order" style="margin-left:8px;">Cancel</button>
              <button class="fp-btn fp-btn--primary" id="btn-save-order" style="margin-left:8px;">Save</button>
            </div>
          </div>
        </div>
        <div class="fp-navigator__body">
          <div class="fp-navigator__sidebar fp-nav-sidebar">
            <div class="fp-nav-sidebar-search">
              <input id="nav-sidebar-search" type="text" placeholder="Filter buildings..." class="fp-nav-search" />
            </div>
            <div id="navigator-sidebar" class="fp-nav-sidebar-list"></div>
          </div>
          <div class="fp-navigator__grid" id="navigator-grid">
            <div class="fp-nav-empty">Select a floor on the left to view its rooms.</div>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Create Map Modal ─────────────────────────────────────── -->
    <div id="create-map-modal" class="fp-modal">
      <div class="fp-modal__content" style="width:480px; max-width:90vw; border-radius:8px; overflow:hidden;">
        <div class="fp-navigator__header">
          <div class="fp-navigator__title">Create New Map</div>
          <div style="flex:1;"></div>
          <button id="create-map-close" class="fp-navigator__close">&times;</button>
        </div>
        <div style="padding:24px; background:#fff;">
          <div class="fp-form-group" style="margin-bottom:16px;">
            <label class="fp-form-label">Building</label>
            <div class="fp-form-row">
              <select id="create-map-building-sel" class="fp-select"><option value="">+ New</option></select>
              <input type="text" id="create-map-building-txt" placeholder="Building name" class="fp-input">
            </div>
          </div>
          <div class="fp-form-group" style="margin-bottom:16px;">
            <label class="fp-form-label">Floor</label>
            <div class="fp-form-row">
              <select id="create-map-floor-sel" class="fp-select"><option value="">+ New</option></select>
              <input type="text" id="create-map-floor-txt" placeholder="Floor name" class="fp-input">
            </div>
          </div>
          <div class="fp-form-group" style="margin-bottom:16px;">
            <label class="fp-form-label">Map / Room Name</label>
            <input type="text" id="create-map-room-txt" placeholder="e.g. Open Office A" class="fp-input">
          </div>
          <div class="fp-form-row fp-mb-24">
            <div class="fp-form-group" style="flex:1;">
              <label class="fp-form-label">Width (px)</label>
              <input type="number" id="create-map-w" value="1200" class="fp-input">
            </div>
            <div class="fp-form-group" style="flex:1;">
              <label class="fp-form-label">Height (px)</label>
              <input type="number" id="create-map-h" value="800" class="fp-input">
            </div>
          </div>
          <div class="fp-form-row">
            <button class="fp-btn fp-btn--outline" id="btn-cancel-create" style="flex:1;">Cancel</button>
            <button class="fp-btn fp-btn--primary" id="btn-submit-create" style="flex:1;">Create</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Properties Modal ─────────────────────────────────────── -->
    <div id="fp-properties-modal" class="fp-modal">
      <div class="fp-modal__content" style="width: 360px; padding: 0; overflow: hidden; border-radius: 8px;">
        <div class="fp-navigator__header">
          <button class="fp-navigator__close" id="prop-close-header-btn" style="margin-right:12px; display:flex; align-items:center; justify-content:center; padding:4px;" title="Back">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          </button>
          <div class="fp-navigator__title">Edit Properties</div>
          <div style="flex:1;"></div>
        </div>
        <div style="padding: 24px;">
          <div class="fp-form-group" style="margin-bottom: 16px;">
            <label class="fp-form-label">Name</label>
            <input type="text" id="prop-name-input" class="fp-input">
          </div>
          <div class="fp-form-group" id="prop-parent-group" style="margin-bottom: 24px;">
            <label class="fp-form-label">Parent</label>
            <select id="prop-parent-select" class="fp-select"></select>
          </div>
          <div style="display:flex; gap:10px; margin-top:20px; justify-content:flex-end;">
            <button class="fp-btn fp-btn--outline" id="btn-cancel-prop">Cancel</button>
            <button class="fp-btn fp-btn--primary" id="btn-save-prop">Save</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Confirm Modal ────────────────────────────────────────── -->
    <div id="confirm-modal" class="fp-modal">
      <div class="fp-modal__content fp-confirm-dialog">
        <div class="fp-confirm-dialog__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <div class="fp-confirm-dialog__title">Warning!</div>
        <div class="fp-confirm-dialog__message" id="confirm-modal-message">You are in edit mode. Do you want to discard your changes and continue?</div>
        <div class="fp-confirm-dialog__actions">
          <button class="fp-btn fp-btn--outline" id="confirm-modal-cancel">Cancel</button>
          <button class="fp-btn fp-btn--primary" id="confirm-modal-ok">Continue</button>
        </div>
      </div>
    </div>

    <!-- ── Tooltip & Notification ───────────────────────────────── -->
    <div id="asset-tooltip" class="fp-tooltip"></div>
    <div id="notification" class="fp-notification"></div>
`;

/**
 * Mounts the unified Floorplan UI shell into `#floorplan-root` (or `document.body`
 * as fallback). Idempotent: does nothing if already mounted.
 *
 * @param {HTMLElement|null} [container]
 * @returns {HTMLElement}
 */
export function mountAppShell(container = document.getElementById('floorplan-root')) {
  const target = container || document.body;
  if (!target.querySelector('.fp-topbar')) {
    target.innerHTML = APP_SHELL_HTML;
  }
  return target;
}
