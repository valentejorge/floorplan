# floorplan — Architecture and Guidelines

## 1. Overview

Native OCS Inventory 2.12+ extension providing an interactive 2D spatial visualization and browser-based CAD floorplan editor (`1 px = 1 cm` real-world scale) for buildings, floors, rooms, furniture, and mapped IT assets using **Konva.js** (Vanilla ES Modules + Vite) and **PHP 8 + PDO/MySQL**.

## 2. Local Development Environment

- **Sibling Docker Stack:** `../ocsinventory-docker-dev` runs:
  - `ocsinventory-proxy` (Nginx): `http://localhost/ocsreports` (login `admin` / `admin`), plugin route `http://localhost/ocsreports/?function=ms_floorplan`
  - `ocsinventory-server`: bind-mounts `dist/floorplan/` live — running `make build` updates the live OCS UI immediately on browser reload (`Ctrl+R`)
  - `ocsinventory-db` (MySQL 8.0 on `127.0.0.1:3306`, user `ocsuser` / pass `ocspass`): `ocsweb` (live dev DB) and `ocsweb_test` (isolated PHPUnit DB)
- **Demo Seeder:** `php scripts/seed-realistic-office.php` (supports `--only="Room A,Room B"`) idempotently maintains 59 realistic OCS hosts and calibrated `1 px = 1 cm` rooms across 3 buildings while preserving **Room #4 (`IT Service Desk`)** untouched and keeping 4 spare unmapped hosts for Assets drag-and-drop testing.

## 3. Core Architecture Rules

1. **Language:** All code, UI strings, tests, comments, commit messages, and documentation MUST be written in English.
2. **Single Source of Truth:**
   - The UI DOM shell lives exclusively in `frontend/src/template.js` and mounts into `#floorplan-root` in both standalone dev (`frontend/index.html`) and OCS (`dist/floorplan/ms_floorplan/ms_floorplan.php`).
   - All frontend application state flows through `frontend/src/state/map-store.js` and `frontend/src/event-bus.js` (zero `window.*` app globals).
   - The canonical PHP backend lives in `dist/floorplan/`.
3. **Konva Layer Hierarchy (`frontend/src/engine.js`):**
   - `backgroundLayer` (`Konva.Layer`): optional Blueprint Tracing Underlay (`tools/underlay.js`).
   - `architectureLayer` (`Konva.Layer`): contains `zonesLayer` (`Konva.Group`), `floorShadowShape` (`utils/shadow-pass.js`, two-pass clipped ground-shadow canvas), and `wallsLayer` (`Konva.Group`).
   - `contentLayer` (`Konva.Layer`): contains `furnitureLayer` (`Konva.Group`).
   - `overlayLayer` (`Konva.Layer`): `globalTransformer`, smart alignment guides, live catalog drag preview, `view-selection-ring`, and 120fps shadow-free `fp-focus-reticle`.
   - **Rule:** Never call `.batchDraw()` on `Konva.Group` layers (`zonesLayer`, `wallsLayer`, `furnitureLayer`); always use `.getLayer()?.batchDraw()`. Measure world rects with `node.getClientRect({ skipShadow: true, relativeTo: stage })`.
4. **Scale & Rendering (`1 px = 1 cm`):**
   - All SVG assets live in `frontend/src/skins.js` (ultra-minimalist ice-white & soft-slate CAD palette, shared `MINIMAL_CHAIR_UNIT`, unique `sk-*` gradient IDs).
   - Inside composite workstations (`renderer.js`), Z-order is strictly `chairGroup` → `tableNode` → `deviceGroup` so chairs tuck cleanly under desks without casting shadows onto desktops.
   - Architectural shadows (`furniture.js`, `utils/shadow-pass.js`): Canvas 2D `shadowOffsetX/Y` are always in screen space (never counter-rotated), so all furniture, devices, and walls share one consistent ~54° top-left studio light casting down-right. Floor-standing furniture casts into a dedicated two-pass `destination-out` ground-shadow pass between `zonesLayer` and `wallsLayer`, clipped to floor zones and blocked by opaque walls so shadows never cross walls or bleed onto desks.

## 4. UX Architecture

- **View Mode:** Left floating `Hosts` list + bottom `Details` panel with real OCS Inventory Health (`LASTCOME`: Active ≤ 48h green, Stale ≤ 14d amber, Inactive > 14d red), multi-checkbox `View` label filters (Hostname, IP, MAC, User), Time Travel revision diff with Before/After split curtain (`history-modal.js`, `history-diff-canvas.js`), HD PNG export popover (`export.js`), and instant global search (`search.js`, Enter selects top result, keeps full-room Fit context).
- **Pro Edit Mode:**
  - Right studio dock with 4 tabs (`Build`, `Furniture`, `Assets`, `Layers`) and minimalist bottom cursor pill (`Select` / `Pan` / `Undo` / `Redo` / `Snap`).
  - **Contextual Takeover Inspector (`panels/properties-panel.js`):** Selecting any entity slides a full-height Inspector drawer smoothly over the active tab (`← Back` or clicking any tab dismisses without losing selection). Edits name, geometry, floor color/opacity, wall style, quick rotate, inline workstation Device/Chair, and inline OCS Asset pills.
  - **Live Session Asset Reconciliation (`assets-catalog.js`):** Unassigning an OCS host or deleting a desk returns the host to the top of the `Assets` catalog immediately (and one-click assigns to a selected desk/rack) without saving in between, synced with `Ctrl+Z` / `Ctrl+Y`.
  - **Smart CAD Tools:** Figma-grade Pan/Marquee separation, wall corner snapping & vertex handles (`tools/wall-handles.js`), flush auto-swing doors/windows, live ghost drag preview (`tools/drag-preview.js`), Smart Alignment Guides (`tools/smart-guides.js`), Floating Selection Bar (`panels/selection-bar.js`), and Node Locking.

## 5. Repository Structure

```text
/
├── Makefile                        # lint, test-backend, test-frontend, test-e2e, build, package, check
├── phpunit.xml                     # PHPUnit config (targets ocsweb_test)
├── scripts/
│   ├── package-ocs.sh              # Builds release/floorplan-v1.1.0.zip
│   └── seed-realistic-office.php   # Idempotent realistic demo seeder (preserves Room #4)
├── tests/                          # PHPUnit backend & security contract tests (30 tests)
├── frontend/
│   ├── src/
│   │   ├── main.js, template.js, api.js, event-bus.js, i18n.js
│   │   ├── state/map-store.js      # Centralized state & EVENTS constants
│   │   ├── engine.js, renderer.js, furniture.js, skins.js
│   │   ├── edit-mode.js, history.js, history-modal.js, history-diff-canvas.js
│   │   ├── toolbar.js, tools.js, explorer.js, search.js, export.js, view-filters.js
│   │   ├── assets-catalog.js, furniture-catalog.js, map-navigator.js, create-map.js
│   │   ├── panels/                 # hosts-panel, layers-panel, properties-panel, layout-config-panel, selection-bar
│   │   ├── tools/                  # drawing-tools, selection-tools, wall-handles, smart-guides, drag-preview, underlay, geometry, shortcuts
│   │   ├── utils/                  # dom, focus-highlight, inventory-health, positioning, revision-diff, tree-helpers
│   │   └── styles/                 # tokens, design-system, layout, panels, overlays, modals
│   ├── tests/                      # Vitest unit tests (30 suites / 100+ tests)
│   └── e2e/                        # Playwright E2E tests against live Docker OCS
└── dist/floorplan/                 # Canonical OCS plugin package (bind-mounted in Docker)
    ├── install.php, uninstall.php, setup.php, infos.json, hook.xml
    ├── require/                    # db.php, AuthGuard.php, bootstrap_ajax.php, MapEngine.php
    └── ms_floorplan/               # ms_floorplan.php, ajax/*.php, assets/{map-bundle.js,style.css}
```

## 6. Database Schema

Tables managed by `dist/floorplan/install.php`:
- `plugin_floorplan_locations`: Building → Floor → Room hierarchy (`parent_id` FK `ON DELETE CASCADE`, `sequence`).
- `plugin_floorplan_rooms_data`: Canvas dimensions, JSON `architecture_payload`, and base64 `thumbnail` (always captured label-free).
- `plugin_floorplan_assets`: Spatial placement (`pos_x`, `pos_y`, `rotation`) linking `room_id` to OCS `hardware.ID`.
- `plugin_floorplan_revisions`: Historical JSON snapshots for Time Travel visual diff & restore.

## 7. Verification Commands

- `make lint` — PHP syntax (`php -l`) + ESLint (`0` errors/warnings)
- `make test-frontend` — Vitest unit test suite
- `make test-backend` — PHPUnit integration tests against isolated `ocsweb_test`
- `make test-e2e` — Playwright E2E tests against live `http://localhost/ocsreports`
- `make build` — Vite production bundle into `dist/floorplan/ms_floorplan/assets/`
- `make package` — Rebuilds `release/floorplan-v1.1.0.zip`
- `make check` — Runs lint + backend + frontend + build
