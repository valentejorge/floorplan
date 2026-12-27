# Floorplan — Interactive 2D Infrastructure Mapping for OCS Inventory

[![OCS Inventory](https://img.shields.io/badge/OCS%20Inventory-2.12%2B-961B7E)](https://ocsinventory-ng.org/)
[![Canvas Engine](https://img.shields.io/badge/Canvas-Konva.js-0F172A)](https://konvajs.org/)
[![PHP](https://img.shields.io/badge/PHP-8.0%2B-777BB4)](https://www.php.net/)
[![CI](https://img.shields.io/badge/Tests-127%20Automated-10B981)](#testing--quality-gates)

**Floorplan** is a native **OCS Inventory 2.12+** plugin that turns your hardware inventory into an interactive, proportionally scaled (**`1 px = 1 cm`**) 2D floor plan viewer and browser-based CAD editor. Map buildings, floors, rooms, server racks, and workstations directly onto architectural layouts — hydrated live from OCS Inventory tables.

<!--
Showcase tip: add screenshots/GIFs under docs/media/ and uncomment below!
![Floorplan Viewer](docs/media/viewer-overview.png)
-->

---

## Key Features

### Interactive Viewer & Live OCS Inventory Health
- **Multi-Building Hierarchy & Map Navigator:** Organize locations by **Building › Floor › Room** with live room thumbnails, real per-room asset counts, drag/reorder controls, and persistent active room across reloads.
- **Live Inventory Health (`LASTCOME` / `LASTDATE`):** Real-time color-coded telemetry dots on canvas badges, tooltips, Hosts panel, Details inspector, and Assets catalog:
  - **Active** (green): contacted OCS within 48 hours
  - **Stale** (amber): contacted 2–14 days ago
  - **Inactive** (red): >14 days or never contacted
- **Global Multi-Field Search (`/`):** Instant search across **hostnames, IP addresses, MAC addresses, OCS usernames, buildings, floors, and rooms** with highlighted matches, keyboard navigation, smooth camera focus, and an architectural target reticle.
- **Composable Map Labels:** Toggle **Hostname**, **IP Address**, **MAC Address**, and **User** overlays independently (multi-select for printing & reporting).
- **Print-Ready HD PNG Export:** Export clean 1× / 2× / 3× PNGs with white or transparent backgrounds, optional title/date header, inventory health legend, and optional blueprint underlay.

### Pro CAD Floorplan Editor (`1 px = 1 cm`)
- **Canva/Figma-Style Dock:** Clean 4-tab inspector (**Build | Furniture | Assets | Layers**) + minimalist floating canvas bar (**Select**, **Pan**, **Undo/Redo**, **Grid Snap**) and contextual **Properties Inspector**.
- **Architectural Wall & Opening Tools:** Magnetic corner snapping, auto-closing wall loops, live dimension & angle HUD (meters & degrees), `Backspace` vertex step-back, post-draw draggable corner handles + midpoint `+` vertex insertion, and **80 cm Doors / 120 cm Windows** that snap flush onto walls and auto-swing toward the cursor side.
- **Live Drag-and-Drop Ghost Preview:** Real-time Konva preview while dragging furniture, doors, or OCS assets onto the canvas, with purple drop-zone halos for assigning hardware to desks and racks.
- **Smart Guides, Multi-Select & Node Locking:** Figma-style magnetic alignment guides, marquee selection, floating contextual action bar (Rotate ±90°, Duplicate, Z-order, Lock/Unlock, 6-way Align, Horizontal/Vertical Distribute).
- **Blueprint Tracing Underlay:** Upload PNG/JPG/WebP architectural blueprints (auto-compressed client-side and strictly MIME/XSS-validated server-side) with opacity, scale, visibility, and click-through lock controls — automatically omitted from room preview thumbnails.

### Time Travel Visual Diff & Audit History
- **Immutable Revision Snapshots:** Every save records a full JSON revision in `plugin_floorplan_revisions` tagged with the authenticated OCS user.
- **Visual Diff Mode:** Inspect any historical revision directly on the canvas with:
  - **Diff Overlay** (`+` added in green, `−` removed ghosts in red, `~` moved items with amber motion vectors)
  - **Before / After Split Curtain** (draggable comparison divider)
  - **Clean Preview** + safe 2-step **Restore** (which records a new audit revision).

---

## Keyboard Shortcuts

| Context | Shortcut | Action |
| :--- | :--- | :--- |
| Global | `/` | Focus global search |
| Canvas Navigation | `Space` + Drag / `H` / Middle-Click | Pan canvas (locks objects against accidental drag) |
| Canvas Navigation | `Ctrl/Cmd + 0` / `Ctrl/Cmd + 1` | Zoom to Fit / Zoom to 100% |
| Canvas Navigation | `Ctrl/Cmd + +` / `Ctrl/Cmd + -` | Zoom In / Zoom Out |
| Edit Mode | `V` / `W` / `F` / `D` | Select / Wall / Floor Zone / Doors & Windows |
| Edit Mode | `G` (`Alt` while dragging) | Toggle Grid Snap (temporary snap bypass) |
| Edit Mode | `R` / `L` / `Delete` | Rotate 90° / Lock or Unlock / Delete selection |
| Edit Mode | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` | Undo / Redo (scoped per room) |
| Edit Mode | `Ctrl/Cmd + S` | Save room & record audit revision |

---

## Installation in OCS Inventory

1. Download or build the distributable plugin archive:
   ```bash
   make package
   # Produces: release/floorplan-v1.1.0.zip
   ```
2. Extract `floorplan-v1.1.0.zip` into your OCS Reports extensions directory (typically `/usr/share/ocsinventory-reports/ocsreports/extensions/floorplan/`).
3. In the OCS Inventory web console, navigate to **Extensions → Extension Manager** and install **floorplan**.
4. Open **Extensions → Floorplan** (`index.php?function=ms_floorplan`).

---

## Development & Testing

All development, linting, testing, and packaging commands are exposed via the root [Makefile](Makefile):

```bash
# PHP syntax checks + ESLint
make lint

# PHPUnit integration tests (isolated `ocsweb_test` MySQL DB only)
make test-backend

# Vitest frontend unit & component tests (jsdom)
make test-frontend

# Playwright E2E tests against live OCS Inventory container
make test-e2e

# Production Vite build into dist/floorplan/ms_floorplan/assets/
make build

# Full verification gate (lint + backend + frontend + build)
make check

# Build distributable OCS Inventory plugin ZIP
make package
```

### Testing & Quality Gates
- **Backend (`tests/`):** PHPUnit 10 integration suite covering `MapEngine` (transactions, >64 KB `LONGTEXT` payloads, cross-room hardware relocation, underlay XSS rejection, live OCS metadata hydration, revision audit & restore) and `AuthGuard` / AJAX security contracts. Always runs against the isolated `ocsweb_test` database and refuses to run against `ocsweb`.
- **Frontend (`frontend/tests/`):** Vitest + jsdom suites covering geometry, wall snapping, smart guides, inventory health, search highlighting, revision diffing, export popovers, underlay sanitization, and UI shell wiring.
- **E2E (`frontend/e2e/`):** Playwright tests against the live OCS container verifying unauthenticated HTTP 401 rejection, authenticated session rendering, search navigation, CAD save/reload persistence, and Time Travel restore.

### Realistic Demo Office Seeder (Dev Environment)

To populate a development OCS database with 59 realistic OCS hosts and proportionally scaled (`1 px = 1 cm`) architectural layouts across 3 buildings:

```bash
php -d extension=pdo_mysql scripts/seed-realistic-office.php
```

### Standalone Frontend Dev Server

```bash
cd frontend
npm run dev
```

---

## Architecture & Security

- Modular ES frontend (`frontend/src/`) compiled with Vite + Konva.js (no `window.*` app globals; decoupled state via `event-bus.js` and `state/map-store.js`).
- Authenticated PHP 8 AJAX endpoints guarded by `AuthGuard` + `bootstrap_ajax.php` (session validation, HTTP method enforcement, prepared PDO statements, strict payload validation).
- See [ARCHITECTURE.md](ARCHITECTURE.md) for detailed module boundaries, database schema, and conventions.

---

## License

Released under the [GNU General Public License v2.0](LICENSE).
