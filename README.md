# floorplan — OCS Inventory Plugin

Native plugin for OCS Inventory 2.12+ that adds an interactive 2D floor plan viewer and CAD editor for physical IT infrastructure using HTML5 Canvas (**Konva.js**) and PHP/MySQL.

---

## Development & Testing

All development tasks are exposed via the root [Makefile](file:///home/jorge/projects/floorplan/Makefile):

```bash
# Run PHPUnit integration tests (against isolated MySQL `ocsweb_test` DB)
make test-backend

# Run frontend unit tests (Vitest + jsdom)
make test-frontend

# Run PHP syntax checks and ESLint
make lint

# Build production bundle into dist/floorplan/ms_floorplan/assets/
make build

# Run full verification gate (lint + tests + build)
make check
```

### Live OCS Docker Environment

When running alongside `ocsinventory-docker-dev`:
- `dist/floorplan` is bind-mounted directly into `ocsinventory-server` at `/usr/share/ocsinventory-reports/ocsreports/extensions/floorplan`.
- Run `make build` and refresh `http://localhost/ocsreports` (or `http://127.0.0.1/ocsreports`) to see changes immediately.
- Backend tests run exclusively against the isolated `ocsweb_test` database and refuse to connect to the live `ocsweb` database.

### Standalone Frontend Dev Server

```bash
cd frontend
npm run dev
```

---

## Architecture

See [ARCHITECTURE.md](file:///home/jorge/projects/floorplan/ARCHITECTURE.md) for architecture rules, directory layout, database schema, and testing standards.
