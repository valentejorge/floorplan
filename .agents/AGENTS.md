# Workspace Rules

- **Language Constraint:** All user interface text, code, tests, documentation, and commit messages MUST be written in English. This is an OCS Inventory plugin, and multi-language support is built on an English foundation. Do not program or write UI strings in Portuguese or any other language. (Converse with the user in the language they speak.)
- **Frontend Architecture:** Modular Vanilla ES modules in `frontend/src/` with a single UI shell in `frontend/src/template.js`, centralized state in `frontend/src/state/map-store.js`, and decoupled pub/sub via `frontend/src/event-bus.js`. Do NOT re-introduce monolithic scripts or mutate global `window.*` properties.
- **Canvas Library & Scale:** Use **Konva.js** exclusively (never Fabric.js) at calibrated architectural scale **`1 px = 1 cm`**.
- **Visual & UX Design Invariants:**
  - **Aesthetic:** Ultra-minimalist modern **ice-white & soft-slate** CAD look (`#ffffff → #f1f5f9`), never wood textures, never heavy black strokes. Keep **lush, sculptural directional drop shadows** (unified ~54° top-left studio light in screen space — never counter-rotated; floor shadows clipped to floor zones & opaque walls with `destination-out` silhouette punch-out via `utils/shadow-pass.js`, chairs layered *under* desks).
  - **No hidden modals:** All entity/workstation editing lives inside the contextual Edit Mode takeover **Inspector** drawer (`frontend/src/panels/properties-panel.js`), never hidden double-click modals.
  - **Search & Focus:** Global search keeps full-room Fit context (never force-zooms on a desk), supports instant `Enter` selection, keeps search input clean (no `×` clear button), and uses 120fps shadow-free Hard-In → Ease-Out focus highlights on `overlayLayer`.
  - **Demo Data Invariant:** Keep **Room #4 (`IT Service Desk`)** layout untouched when seeding or modifying demo rooms.
- **Critical Konva Gotchas:**
  - `zonesLayer`, `wallsLayer`, and `furnitureLayer` are `Konva.Group` instances (NOT `Konva.Layer`), so never call `.batchDraw()` directly on them — use `.getLayer()?.batchDraw()`.
  - `overlayLayer` IS a real `Konva.Layer`. All transient UI highlights (`view-selection-ring`, `fp-focus-reticle`, `globalTransformer`, smart guides, drag previews) belong on `overlayLayer`, and world bounds MUST be measured via `node.getClientRect({ skipShadow: true, relativeTo: stage })` (never `relativeTo: overlayLayer`).
  - Inline SVG `<linearGradient>` / `<radialGradient>` IDs in `frontend/src/skins.js` MUST use unique `sk-*` prefixes so catalog previews never collide.
- **Test-Driven Development:** Every backend and frontend change must be verified with automated tests (`make lint`, `make test-frontend` with Vitest, `make test-backend` against the isolated `ocsweb_test` MySQL DB, and `make test-e2e` with Playwright). Never run destructive tests against the live `ocsweb` database.
- **Build & Packaging:** Verify frontend changes with `make build` (compiles into `dist/floorplan/ms_floorplan/assets/`, bind-mounted live into the `ocsinventory-server` Docker container) and `make package` (rebuilds `release/floorplan-v1.1.0.zip`).
