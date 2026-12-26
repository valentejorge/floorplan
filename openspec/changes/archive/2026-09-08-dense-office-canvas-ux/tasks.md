## 1. Database Seeding & Dense Room Map Integration (Phase 1)

- [x] 1.1 Verify and test loading the 10 dense room maps (*HQ Tower*, *Innovation Hub*, *Logistics Center*) seeded from `ocsinventory-docker-dev/sql/03-floorplan-seed.sql` in the frontend UI.
- [x] 1.2 Ensure all 30+ IT workstations across the 10 rooms display correctly with hostname, IP, MAC, and assigned status.

## 2. High-Fidelity Visual Asset Polish (Phase 2)

- [x] 2.1 Refine workstation cluster rendering, dual monitor visual skins, and soft ambient drop shadows in `frontend/src/renderer.js`.
- [x] 2.2 Upgrade glass partition translucent fills and exterior wall caps styling in `frontend/src/renderer.js` & `frontend/src/style.css`.

## 3. Power Canvas Editing UX & Layer Ordering (Phase 3)

- [x] 3.1 Implement Z-Index layer ordering methods (`moveToTop`, `moveToBottom`, `moveUp`, `moveDown`) in `frontend/src/explorer.js` and `frontend/src/tools.js`.
- [x] 3.2 Add alignment helper functions (Align Left, Center, Right, Top, Middle, Bottom) and multi-item copy-paste offset handling in `frontend/src/tools.js`.
- [x] 3.3 Run `npm run build` and `./deploy-local.sh` to verify all dense office layouts, visual enhancements, and power canvas tools in Docker environment.
