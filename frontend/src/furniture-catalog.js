import { notify } from './notify.js';
import {
  startCatalogDrag,
  updateCatalogDragPreview,
  getLastResolvedDrop,
  clearCatalogDrag,
  clearCatalogDragPreview,
  findNearestDropTarget,
} from './tools/drag-preview.js';

export async function populateFurnitureCatalog() {
  const panel = document.getElementById('furniture-catalog-body');
  if (!panel) return;

  const { SVG_ARCH, SVG_TABLES, SVG_CHAIRS } = await import('./skins.js');

  const items = [
    // Architecture
    { type: 'door', label: 'Door (80cm)', svg: SVG_ARCH.door },
    { type: 'window', label: 'Window (1.2m)', svg: SVG_ARCH.window },

    // Desks & Tables
    { type: 'desk_straight', label: 'Straight Desk', svg: SVG_TABLES.desk_straight },
    { type: 'desk_small', label: 'Small Desk', svg: SVG_TABLES.desk_small },
    { type: 'desk_l', label: 'L-Desk', svg: SVG_TABLES.desk_l },
    { type: 'desk_round', label: 'Round Table', svg: SVG_TABLES.desk_round },
    { type: 'meeting_table', label: 'Meeting Table', svg: SVG_TABLES.meeting_table },

    // Chairs
    { type: 'office_chair', label: 'Chair', svg: SVG_CHAIRS.office_chair },
    { type: 'executive_chair', label: 'Executive Chair', svg: SVG_CHAIRS.executive_chair },
    { type: 'meeting_chairs_4', label: 'Chairs (x4)', svg: SVG_CHAIRS.meeting_chairs_4 },
    { type: 'meeting_chairs_6', label: 'Chairs (x6)', svg: SVG_CHAIRS.meeting_chairs_6 },

    // Decor & Utilities
    { type: 'rack_cabinet', label: 'Server Rack', svg: SVG_TABLES.rack_cabinet },
    { type: 'office_partition_80', label: 'Partition 80', svg: SVG_TABLES.office_partition_80 },
    { type: 'office_partition_160', label: 'Partition 160', svg: SVG_TABLES.office_partition_160 },
    { type: 'sofa', label: 'Sofa', svg: SVG_TABLES.sofa },
    { type: 'ac_unit', label: 'AC Unit', svg: SVG_TABLES.ac_unit },
    { type: 'water_cooler', label: 'Water Cooler', svg: SVG_TABLES.water_cooler },
    { type: 'plant', label: 'Plant', svg: SVG_TABLES.plant },
  ];

  panel.innerHTML = items
    .map(
      (it) => `
    <div class="fp-furniture-card" draggable="true" data-type="${it.type}">
      ${it.svg}
      <div class="fp-furniture-card__label">${it.label}</div>
    </div>
  `
    )
    .join('');

  panel.querySelectorAll('.fp-furniture-card').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      const type = card.dataset.type;
      e.dataTransfer.setData('furniture-type', type);
      e.dataTransfer.effectAllowed = 'copy';
      startCatalogDrag({ kind: 'furniture', type }, e.dataTransfer);
    });
    card.addEventListener('dragend', () => {
      clearCatalogDrag();
    });
    card.addEventListener('click', async () => {
      const { setActiveFurnitureType, setActiveTool } = await import('./tools.js');
      panel.querySelectorAll('.fp-furniture-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      setActiveFurnitureType(card.dataset.type);
      setActiveTool('furniture');
      notify(
        `Click on the canvas to place "${card.querySelector('.fp-furniture-card__label')?.textContent || card.dataset.type}" — or drag it directly.`,
        'info'
      );
    });
  });

  // Always clear preview if drag ends anywhere in document
  document.addEventListener('dragend', () => clearCatalogDrag());

  const container = document.getElementById('floorplan-container');
  if (!container) return;

  container.addEventListener('dragover', async (e) => {
    const layout = document.getElementById('main-layout');
    if (!layout?.classList.contains('is-editing')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';

    const { stage, getRelativePointerPosition } = await import('./engine.js');
    if (stage) {
      stage.setPointersPositions(e);
      updateCatalogDragPreview(getRelativePointerPosition());
    }
  });

  container.addEventListener('dragleave', (e) => {
    if (!container.contains(e.relatedTarget)) {
      clearCatalogDragPreview();
    }
  });

  container.addEventListener('drop', async (e) => {
    const layout = document.getElementById('main-layout');
    if (!layout?.classList.contains('is-editing')) return;

    e.preventDefault();

    const { stage, getRelativePointerPosition, applySnapOnDragEnd, getLayerFurniture, snapToGrid } =
      await import('./engine.js');
    stage.setPointersPositions(e);
    const rawPos = getRelativePointerPosition();
    const resolved = getLastResolvedDrop();

    const furType = e.dataTransfer.getData('furniture-type');
    if (furType) {
      const dropX = resolved?.x ?? snapToGrid(rawPos.x);
      const dropY = resolved?.y ?? snapToGrid(rawPos.y);
      const dropRot = resolved?.rotation ?? 0;

      clearCatalogDrag();

      const { buildFurnitureNode } = await import('./furniture.js');
      const id = 'fur_' + Date.now();
      const node = buildFurnitureNode({
        id,
        type: furType,
        x: dropX,
        y: dropY,
        rotation: dropRot,
        name: furType === 'door' ? 'Door' : furType === 'window' ? 'Window' : 'New ' + furType,
      });

      if (node) {
        const furnitureLayer = getLayerFurniture();
        furnitureLayer.add(node);
        node.draggable(true);
        applySnapOnDragEnd(node);
        if (!resolved?.wallSnapped) {
          const { applyDoorWallSnap } = await import('./tools/wall-handles.js');
          applyDoorWallSnap(node, false);
        }
        furnitureLayer.getLayer().batchDraw();

        const { refreshExplorer, selectNodeById } = await import('./explorer.js');
        refreshExplorer();
        selectNodeById(id);

        const { commitHistory } = await import('./history.js');
        commitHistory();
      }
      return;
    }

    const jsonData = e.dataTransfer.getData('application/json');
    clearCatalogDrag();

    if (jsonData) {
      try {
        const payload = JSON.parse(jsonData);
        if (payload.source === 'assets-catalog' && payload.asset) {
          const asset = payload.asset;

          let targetGroup = resolved?.targetNode || null;
          if (!targetGroup) {
            const candidates = [];
            getLayerFurniture()
              .getChildren()
              .forEach((child) => {
                if (child.name() !== 'furniture') return;
                const data = child.getAttr('entityData') || {};
                candidates.push({
                  id: child.id(),
                  x: child.x(),
                  y: child.y(),
                  type: child.getAttr('entityType') || data.type || '',
                  node: child,
                });
              });
            const match = findNearestDropTarget(rawPos, candidates, 72);
            targetGroup = match?.node || null;
          }

          if (!targetGroup) {
            notify('Drag the computer closer to the center of a Desk or Rack.', 'warning');
            return;
          }

          const { assignHardwareToNode, selectNodeById } = await import('./explorer.js');
          await assignHardwareToNode(targetGroup, asset);
          selectNodeById(targetGroup.id());
          notify(`${asset.hardware_name || 'Asset'} assigned successfully!`, 'success');
        }
      } catch (err) {
        console.error('Drop asset parse error', err);
      }
    }
  });
}
