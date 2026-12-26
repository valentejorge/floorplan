## Why

The current floorplan UI demo needs to leverage the 10 dense office maps and 3 buildings already seeded in the Docker environment (`sql/03-floorplan-seed.sql`). To produce an impressive, production-grade application suitable for high-impact demonstrations (such as LinkedIn videos) and enterprise deployments, we will refine asset rendering, wall/glass textures, drop shadows, and add Visio/Canvas-level power editing UX.

## What Changes

- **Dense Office Seed Utilization**: Utilize the existing 10-room corporate hierarchy (*HQ Tower*, *Innovation Hub*, *Logistics Center*) seeded in Docker (`sql/03-floorplan-seed.sql`) featuring 30+ IT workstations across open office spaces, executive suites, server rooms, and NOCs.
- **Enhanced Visual Rendering**: Upgrade canvas rendering for workstations, dual monitors, translucent glass partitions, wall corner caps, and ambient drop shadows.
- **Power Canvas Editing UX**: Add Z-Index layer ordering (*Bring to Front*, *Send to Back*, *Move Up*, *Move Down*), bulk selection alignment, multi-item copy-paste offsets, and undo/redo reliability.

## Capabilities

### New Capabilities
- `office-canvas-ux`: Covers dense office mapping rendering, high-fidelity asset visuals, and advanced canvas vector manipulation tools.

### Modified Capabilities
<!-- None -->

## Impact

- `frontend/src/renderer.js`: Enhanced geometry, dual-monitor visual indicators, and workstation skin rendering.
- `frontend/src/tools.js`: Expanded selection box, multi-node transformation, alignment helpers, and layer ordering APIs.
- `frontend/src/explorer.js`: Context actions for Z-index layer ordering.
- `ocsinventory-docker-dev/sql/03-floorplan-seed.sql`: Source database seed for the 10 dense room maps and IT assets.
