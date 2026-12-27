# Floorplan — Interactive 2D Infrastructure Mapping for OCS Inventory

[![OCS Inventory](https://img.shields.io/badge/OCS%20Inventory-2.12%2B-961B7E?style=flat-square)](https://ocsinventory-ng.org/)
[![Canvas Engine](https://img.shields.io/badge/Engine-Konva.js%20%7C%201px%3D1cm-0F172A?style=flat-square)](https://konvajs.org/)
[![PHP](https://img.shields.io/badge/PHP-8.0%2B-777BB4?style=flat-square)](https://www.php.net/)
[![Automated Tests](https://img.shields.io/badge/Tests-161%20Passing-10B981?style=flat-square)](#testing--quality-gates)
[![License: GPL v2](https://img.shields.io/badge/License-GPL%20v2-64748B?style=flat-square)](LICENSE)

**Floorplan** is a native **OCS Inventory 2.12+** extension that transforms your IT hardware inventory into a fast, proportionally scaled (**`1 px = 1 cm`**) 2D floor plan viewer and browser-based CAD editor. Design buildings, floors, rooms, server racks, and workstations — hydrated live from your OCS Inventory database and linked directly from every computer's OCS details page.

---

## Highlights at a Glance

| Capability | What It Delivers |
| :--- | :--- |
| **True Architectural Scale** | Every wall, desk, chair, door, and rack is drawn at **`1 px = 1 cm`** in a minimalist ice-white & soft-slate CAD aesthetic. |
| **Native OCS Integration** | Live `hardware` / `networks` / `accountinfo` hydration + dedicated **Computer Details (`cd_floorplan`)** viewport with 1-click deep-link focus to the exact desk. |
| **Pro Browser CAD Editor** | 4-tab studio dock (**Build · Furniture · Assets · Layers**), contextual **Takeover Inspector**, magnetic wall/corner snapping, smart alignment guides, and **Blueprint Tracing Underlay**. |
| **Time Travel Visual Diff** | Smart deduplicated revisions with **Diff Overlay**, draggable **Before / After Split Curtain**, full underlay/property diffing, and safe 2-step restore. |
| **60/120fps Graphics Engine** | World-space baked directional ground shadows (~54° studio light clipped to floor zones & opaque walls), HiDPI supersampling, `rAF`-coalesced zoom, and zero-stall GPU Edit ↔ View transitions. |
| **Hardened PHP 8 Backend** | Session-authenticated AJAX endpoints (`AuthGuard`), prepared PDO statements, `LONGTEXT` payload support, strict MIME/XSS sanitization, and isolated test suite. |

---

## Key Features

### 1. Live Spatial Viewer & OCS Inventory Health
- **Multi-Building Map Navigator:** Organize your organization by **Building › Floor › Room** with auto-captured label-free thumbnails, live per-room asset counters, drag-and-drop reordering, and persistent active room state across reloads.
- **Native OCS Computer Details Integration (`cd_floorplan`):** Opening any mapped host in OCS Inventory displays an interactive miniature floor plan highlighting the exact workstation with a direct **"Open on Floorplan"** deep link.
- **Real-Time Inventory Health (`LASTCOME` / `LASTDATE`):** Color-coded status dots on canvas badges, tooltips, Hosts panel, Details inspector, and Assets catalog:
  - **Active** (green): contacted OCS within the last 48 hours
  - **Stale** (amber): contacted 2–14 days ago
  - **Inactive** (red): >14 days or never contacted
- **Jira-Style Interactive Timestamps:** Click any relative timestamp (`Just now`, `3 hours ago`, `4 days ago`) in Host Details or Version History to toggle between relative time and exact local date/time (`UTC ISO-8601` backed).
- **Global Multi-Field Search (`/`):** Instant search across **hostnames, IP addresses, MAC addresses, OCS users, buildings, floors, and rooms**. Press `Enter` to focus the top match with a shadow-free 120fps target reticle while preserving full-room spatial context.
- **Composable Map Labels & HD PNG Export:** Toggle **Hostname**, **IP Address**, **MAC Address**, and **User** overlays independently, and export print-ready **1× / 2× / 3× PNGs** with optional white/transparent background, title/date banner, health legend, and blueprint underlay.

### 2. Pro CAD Floorplan Editor (`1 px = 1 cm`)
- **Canva/Figma-Style Studio Dock:** Right-side 4-tab dock (**Build | Furniture | Assets | Layers**) paired with a minimalist bottom cursor bar (**Select**, **Pan**, **Undo/Redo**, **Grid Snap**) and a full-height contextual **Takeover Inspector** (zero hidden double-click modals).
- **Declarative, Brand-Neutral Device & Workstation Catalog:** Configure desks and meeting tables inline with theme-native dropdowns:
  - **Displays & Computers:** `1 Monitor`, `2 Monitors`, `3 Monitors`, `Ultrawide`, `Laptop`, `Laptop + Monitor`, `Tablet / Kiosk`
  - **Office Hardware:** `Desk Printer`, `Conf. Phone`
  - **Seating & Ergonomics:** `Task Chair`, `Executive Chair`, `Visitor Chair`, plus **Quick Rotate (`0°/90°/180°/270°`)** and **Horizontal Flip** (with automatic upright label compensation).
- **Architectural Wall, Opening & Fixture Snapping:**
  - Magnetic wall corner snapping, auto-closing loops, live meter/degree HUD, `Backspace` vertex undo, and post-draw draggable corner handles + midpoint `+` vertex insertion.
  - **Doors (80 cm)** and **Windows (120 cm)** snap flush onto walls and auto-swing toward the cursor side.
  - **Wall-Flush Fixture Snap:** `TV / Display`, `Whiteboard`, and `A/C Unit` automatically rotate and snap flush against the nearest interior wall face on all 4 orientations.
- **Live Session Asset Reconciliation:** Unassigning an OCS host or deleting a desk immediately returns the host to the top of the **Assets** catalog for 1-click reassignment without needing an intermediate save — fully synchronized with `Ctrl+Z` / `Ctrl+Y`.
- **Smart Guides, Multi-Select & Node Locking:** Magnetic alignment guides, marquee selection, floating contextual bar (Rotate ±90°, Duplicate, Z-order, Lock/Unlock, 6-way Align, Distribute), and pinned collapsible **Blueprint Tracing Underlay** controls in the **Layers** tab.

### 3. Time Travel Visual Diff & Smart Revisions
- **Smart Deduplicated Saves:** Canonical snapshot comparison prevents duplicate empty revisions when nothing changed (`No changes to save`), keeping audit history clean.
- **Full Spatial & Property Diffing:** Tracks added, removed, moved, rotated, resized, renamed, locked, and reconfigured entities — including **Blueprint Underlay** additions, removals, opacity/scale tweaks, and workstation setup changes.
- **3 Inspection Modes:**
  - **Diff Overlay:** Color-coded badges (`+` green added, `−` red removed ghosts, `~` amber moved with motion vectors)
  - **Before / After Split Curtain:** Interactive draggable divider comparing revisions side by side
  - **Clean Preview** + safe 2-step **Restore** (creates a new audited revision).

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph Frontend["Frontend (Vanilla ES Modules + Vite + Konva.js)"]
    UI["template.js & Modular Panels (Hosts, Layers, Inspector, Diff)"]
    Store["map-store.js & event-bus.js (Centralized State)"]
    Canvas["engine.js (1 px = 1 cm, 5 Layers + Baked Shadows)"]
    Catalog["device-catalog.js & skins.js (Declarative SVG Registry)"]
    UI <--> Store
    Store <--> Canvas
    Catalog --> Canvas
  end

  subgraph Backend["OCS Plugin Backend (PHP 8 + PDO)"]
    Guard["AuthGuard.php & bootstrap_ajax.php (Session + Validation)"]
    Engine["MapEngine.php (Transactions, Smart Diff, OCS Hydration)"]
    Guard --> Engine
  end

  subgraph DB["MySQL 8 / MariaDB"]
    PluginTables["plugin_floorplan_* (locations, rooms_data, assets, revisions)"]
    OcsTables["OCS Native Tables (hardware, networks, accountinfo)"]
  end

  Frontend <-->|"JSON AJAX"| Guard
  Engine <--> PluginTables
  Engine -->|"Read-Only Live Join"| OcsTables
```

> See [ARCHITECTURE.md](ARCHITECTURE.md) for detailed module boundaries, Konva layer invariants, shadow-pass rendering mechanics, and database schema documentation.

---

## Keyboard Shortcuts

| Context | Shortcut | Action |
| :--- | :--- | :--- |
| **Global** | `/` | Focus global search |
| **Global** | `Escape` | Clear selection / close active modal or popover |
| **Navigation** | `Space` + Drag / `H` / Middle-Click | Pan canvas (locks objects against accidental drag) |
| **Navigation** | `Ctrl/Cmd + 0` / `Ctrl/Cmd + 1` | Zoom to Fit / Zoom to 100% |
| **Navigation** | `Ctrl/Cmd + +` / `Ctrl/Cmd + -` | Zoom In / Zoom Out |
| **Edit Mode** | `V` / `W` / `F` / `D` | Select / Wall / Floor Zone / Doors & Windows |
| **Edit Mode** | `G` (hold `Alt` while dragging) | Toggle Grid Snap (temporary snap bypass) |
| **Edit Mode** | `R` / `L` / `Delete` | Rotate 90° / Lock or Unlock / Delete selection |
| **Edit Mode** | `Backspace` (while drawing walls) | Step back last wall corner vertex |
| **Edit Mode** | `Ctrl/Cmd + Z` / `Ctrl+Shift+Z` / `Ctrl+Y` | Undo / Redo (scoped cleanly per room) |
| **Edit Mode** | `Ctrl/Cmd + S` | Smart Save & record audit revision |

---

## Installation in OCS Inventory

### Option A — Install from Release Package
1. Download `floorplan-v1.1.0.zip` from Releases (or build it locally with `make package`).
2. Extract it into your OCS Reports extensions directory:
   ```text
   /usr/share/ocsinventory-reports/ocsreports/extensions/floorplan/
   ```
3. In the OCS Inventory web console, go to **Extensions → Extension Manager** and install **floorplan**.
4. Open **Extensions → Floorplan** (`index.php?function=ms_floorplan`).

### Option B — Build from Source
```bash
# Install frontend dependencies
npm --prefix frontend install

# Run full lint, unit tests, production build & create release ZIP
make lint
make test-frontend
make package
# Output: release/floorplan-v1.1.0.zip
```

---

## Development & Testing

All linting, testing, building, and packaging workflows are exposed via the root [Makefile](Makefile):

```bash
make lint           # PHP syntax checks (php -l) + ESLint (0 warnings/errors)
make test-backend   # PHPUnit 10 integration tests against isolated `ocsweb_test` DB
make test-frontend  # Vitest + jsdom unit & component tests
make test-e2e       # Playwright E2E suite against live OCS Inventory container
make build          # Compile Vite bundle into dist/floorplan/ms_floorplan/assets/
make package        # Build distributable release/floorplan-v1.1.0.zip
make check          # Full quality gate: lint + test-backend + test-frontend + build
```

### Testing & Quality Gates

| Suite | Runner | Coverage | Count |
| :--- | :--- | :--- | :---: |
| **Backend & Security** | PHPUnit 10 (`tests/`) | Transactions, >64 KB `LONGTEXT` payloads, cross-room hardware relocation, underlay MIME/XSS rejection, revision deduplication & UTC ISO timestamps, `AuthGuard` HTTP 401/405 contracts | **33 tests** *(157 assertions)* |
| **Frontend Units & UI** | Vitest + jsdom (`frontend/tests/`) | Geometry, wall-flush & door snapping, smart guides, baked floor shadow pass, device catalog, custom select, inventory health, revision diffing, search, export, underlay & edit mode | **124 tests** *(33 suites)* |
| **End-to-End** | Playwright (`frontend/e2e/`) | Unauthenticated HTTP 401 rejection, authenticated OCS rendering with zero runtime errors, global search & map switching, CAD draw → unsaved badge → save → reload persistence + revision audit | **4 tests** |

> **Database Safety:** `make test-backend` executes exclusively against the isolated `ocsweb_test` database and explicitly aborts if pointed at a live `ocsweb` database.

### Local Docker Environment & Realistic Demo Seeder

For a complete turnkey local OCS Inventory 2.12+ development environment (Nginx proxy, OCS server with live `dist/floorplan/` bind mount, MySQL 8 `ocsweb` + isolated `ocsweb_test`), use the companion stack:

- **[valentejorge/ocsinventory-docker-dev](https://github.com/valentejorge/ocsinventory-docker-dev)**

To populate the development OCS database with 59 realistic mock OCS hosts (with subtle tech/sitcom easter-egg usernames) and calibrated `1 px = 1 cm` rooms across 3 buildings (idempotent, preserves **Room #4 `IT Service Desk`**):

```bash
php -d extension=pdo_mysql scripts/seed-realistic-office.php
```

If you are targeting a non-bind-mounted `ocsinventory-server` container, you can also deploy directly using [`deploy-local.sh`](deploy-local.sh).

### Standalone Frontend Dev Server

```bash
cd frontend && npm run dev
```

---

## Contributing New Devices & Furniture

Workstation devices and chairs are driven by a single declarative registry in [`frontend/src/device-catalog.js`](frontend/src/device-catalog.js):

1. Add a top-down minimalist SVG in [`frontend/src/skins.js`](frontend/src/skins.js) using the ice-white/soft-slate palette and unique `sk-*` gradient IDs.
2. Register one entry in `DEVICE_REGISTRY` (with `id`, `label`, `group`, `skinKey`, and dimensions in cm) — the Inspector dropdown, renderer, and layout configuration pick it up automatically.
3. Run `make check` to validate linting, unit tests, and bundle compilation.

---

## Security

- Every AJAX endpoint under `dist/floorplan/ms_floorplan/ajax/` runs through `bootstrap_ajax.php` and `AuthGuard.php` (authenticated OCS session check, strict HTTP method validation, JSON/type validation, prepared PDO statements).
- Blueprint Underlay uploads are validated server-side against an explicit raster MIME allowlist (`image/png`, `image/jpeg`, `image/webp`) and reject SVG/script payloads.
- All user-supplied strings rendered in DOM panels are HTML-escaped via [`frontend/src/utils/dom.js`](frontend/src/utils/dom.js).

---

## License

Copyright (c) 2026 Jorge Valente Jr.

Released under the **[GNU General Public License v2.0](LICENSE)** (`GPL-2.0-only`), aligned with OCS Inventory NG and [`dist/floorplan/infos.json`](dist/floorplan/infos.json).

> **Commercial / Proprietary Licensing:** If your organization wishes to embed or distribute Floorplan inside a closed-source or white-label commercial product outside the terms of GPLv2, please contact the author regarding a commercial license.
