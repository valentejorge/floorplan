## Context

See `proposal.md` for overall motivation. The MySQL database in Docker (`ocsinventory-db`) already contains `sql/03-floorplan-seed.sql` with 3 buildings and 10 dense room maps. We need to polish visual rendering and implement vector editing features in the frontend engine.

## Goals / Non-Goals

**Goals:**
- Utilize the 10 dense room layouts seeded in Docker (`03-floorplan-seed.sql`).
- Upgrade visual rendering of workstation pods, glass walls, corner caps, and drop shadows in `frontend/src/renderer.js`.
- Provide Z-Index layer ordering (*Bring to Front*, *Send to Back*, *Move Up*, *Move Down*) and multi-selection alignment tools in `frontend/src/tools.js` & `explorer.js`.

**Non-Goals:**
- Real-time multi-user WebSocket collaboration (out of scope for MVP).

## Decisions

### Decision 1: Database Seed Integration
- **Choice**: Utilize `03-floorplan-seed.sql` directly mounted into `ocsinventory-db` docker container.
- **Rationale**: Eliminates duplicate seed logic and ensures dev environments start with full realistic office data immediately.

### Decision 2: Konva Node Z-Index Manipulation
- **Choice**: Utilize Konva's native layer ordering methods (`node.moveToTop()`, `node.moveToBottom()`, `node.moveUp()`, `node.moveDown()`) bound to Explorer right-click / action icons and hotkeys (`Ctrl+]`, `Ctrl+[`).
- **Rationale**: Instant visual updates with minimal overhead and seamless integration with `commitHistory()`.

### Decision 3: High-Fidelity Rendering Enhancements
- **Choice**: Render glass walls with RGBA translucency (`rgba(99, 179, 237, 0.35)`) and dashed stroke overlays; render dual-monitor desks with defined screen bevels and soft drop shadows (`shadowBlur: 10`).

## Risks / Trade-offs

- **[Performance on Large Maps]**: Rendering 50+ cached Konva groups on canvas.
  - *Mitigation*: Call `node.cache()` on static furniture groups and clear cache only during transformations.
