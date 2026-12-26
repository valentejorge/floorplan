# Workspace Rules

- **Language Constraint:** All user interface text, code, tests, documentation, and commit messages MUST be written in English. This is an OCS Inventory plugin, and multi-language support is built on an English foundation. Do not program or write UI strings in Portuguese or any other language.
- **Frontend Architecture:** The frontend is organized as modular ES modules in `frontend/src/` with a single UI shell in `frontend/src/template.js`. Do NOT re-introduce monolithic scripts or mutate global `window.*` properties. Use `event-bus.js` and centralized state modules for decoupled communication.
- **Canvas Library:** Use **Konva.js** for all HTML5 Canvas rendering logic (do NOT import or reference Fabric.js).
- **Test-Driven Development:** Every backend and frontend change must be verified with automated tests (`make test-backend` against the isolated `ocsweb_test` MySQL database, `make test-frontend` with Vitest, and `make lint`). Never run destructive tests against the live `ocsweb` database.
- **Build & Verification:** Verify frontend changes with `make build` (compiles into `dist/floorplan/ms_floorplan/assets/`, bind-mounted live into the `ocsinventory-server` Docker container) and `make check`.
