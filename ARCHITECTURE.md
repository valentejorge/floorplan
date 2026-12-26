# floorplan — Architecture and Guidelines

## 1. Overview

Native OCS Inventory 2.12+ extension that adds an interactive 2D spatial visualization and CAD editing layer (buildings, floors, rooms, furniture, and mapped IT assets) rendered with HTML5 Canvas (**Konva.js**).

## 2. Core Architecture Rules

1. **Language:** All code, UI text, tests, comments, commit messages, and documentation MUST be written in English.
2. **Stack:** Vanilla ES Modules + Vite + **Konva.js** (Frontend) and **PHP 8 + PDO/MySQL** (Backend).
3. **Single Source of Truth:**
   - The UI DOM shell lives exclusively in `frontend/src/template.js` and mounts into `#floorplan-root` in both standalone dev (`frontend/index.html`) and OCS (`dist/floorplan/ms_floorplan/ms_floorplan.php`).
   - The canonical PHP backend lives in `dist/floorplan/` (bind-mounted directly into `ocsinventory-server`).
4. **Native OCS Visual Identity:** The plugin inherits OCS Inventory typography, layout density, and Light/Dark theme compatibility without feeling like an external app.
5. **Test-Driven Quality Gates:** All changes are validated via `make check` (`php -l`, ESLint, PHPUnit against isolated MySQL `ocsweb_test`, Vitest unit tests, and Vite production build).

## 3. Repository Structure

```text
/
├── Makefile                        # Standard dev/test/lint/build entrypoints
├── phpunit.xml                     # PHPUnit configuration
├── tests/                          # Backend PHPUnit integration tests (uses ocsweb_test)
│   ├── bootstrap.php
│   └── MapEngineTest.php
├── frontend/                       # Vite + Konva.js frontend source & Vitest suite
│   ├── index.html                  # Minimal standalone entrypoint (#floorplan-root)
│   ├── vite.config.js              # Compiles bundle into dist/floorplan/ms_floorplan/assets/
│   ├── vitest.config.js            # Vitest + jsdom configuration
│   ├── eslint.config.js            # ESLint flat config
│   ├── src/
│   │   ├── main.js                 # Application entrypoint
│   │   ├── template.js             # Canonical UI shell HTML
│   │   ├── event-bus.js            # Lightweight pub/sub event bus
│   │   ├── engine.js               # Konva stage, layers, camera & zoom/pan
│   │   ├── renderer.js             # Map/furniture/asset rendering
│   │   ├── tools.js                # Interactive drawing & transform tools
│   │   ├── explorer.js             # Right inspector dock (hosts, layers, properties)
│   │   ├── map-navigator.js        # Building/floor/room navigator modal
│   │   ├── edit-mode.js            # Edit/View mode lifecycle & save flow
│   │   ├── history.js              # Undo/Redo state history
│   │   ├── api.js                  # Environment-aware fetch wrapper
│   │   └── ...
│   └── tests/                      # Vitest frontend unit tests
└── dist/floorplan/                 # Canonical OCS Inventory extension package (bind-mounted in Docker)
    ├── infos.json
    ├── hook.xml
    ├── install.php
    ├── uninstall.php
    ├── setup.php
    ├── language/
    ├── require/
    │   ├── db.php
    │   └── MapEngine.php
    └── ms_floorplan/
        ├── ms_floorplan.php        # Minimal OCS page shell loading map-bundle.js & style.css
        ├── ajax/                   # PHP JSON API endpoints
        └── assets/                 # Compiled map-bundle.js & style.css
```

## 4. Database Schema

Tables created by `dist/floorplan/install.php`:
- `plugin_floorplan_locations`: Hierarchical tree (`building` -> `floor` -> `room`) with `parent_id` FK (`ON DELETE CASCADE`) and `sequence`.
- `plugin_floorplan_rooms_data`: Per-room canvas dimensions, JSON `architecture_payload`, and base64 `thumbnail`.
- `plugin_floorplan_assets`: Spatial placement (`pos_x`, `pos_y`, `rotation`) linking `room_id` to OCS `hardware.ID`.

## 5. Development & Testing Workflow

- **Backend tests (isolated `ocsweb_test` DB):** `make test-backend`
- **Frontend unit tests (Vitest):** `make test-frontend`
- **Linters (PHP + JS):** `make lint`
- **Production bundle (live-mounted in Docker):** `make build`
- **Full verification gate:** `make check`
