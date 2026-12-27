/**
 * tools/drag-preview.js — The Sims / Habbo-style live Konva Ghost Preview for dragging
 *                         furniture/doors/windows from the sidebar, plus purple Drop Halo
 *                         highlighting when dragging unmapped OCS assets onto desks/racks.
 */
import Konva from 'konva';
import {
  getStage,
  getLayerFurniture,
  getOverlayLayer,
  snapToGrid,
} from '../engine.js';
import { buildFurnitureNode } from '../furniture.js';
import { mapStore } from '../state/map-store.js';
import { findNearestWallSnap, findNearestWallMountSnap } from './arch-geometry.js';
import {
  collectSceneWalls,
  renderSnapRing,
  clearArchHud,
  isWallMountedType,
  WALL_MOUNTED_SPECS,
} from './wall-handles.js';

let activeDrag = null; // { kind: 'furniture', type } | { kind: 'asset', asset }
let ghostGroup = null;
let haloGroup = null;
let lastResolvedDrop = null; // { x, y, rotation, wallSnapped } | { targetNode }
let blankDragImage = null;

/**
 * Pure helper resolving the closest desk/rack furniture node within `maxRadius` world units.
 *
 * @param {{x: number, y: number}} point
 * @param {Array<{id: string, x: number, y: number, type?: string, node?: any}>} candidates
 * @param {number} [maxRadius=72]
 * @returns {{id: string, x: number, y: number, dist: number, node?: any}|null}
 */
export function findNearestDropTarget(point, candidates, maxRadius = 72) {
  if (!point || !Array.isArray(candidates)) return null;

  let best = null;
  const nonDropTypes = new Set([
    'door',
    'window',
    'plant',
    'sofa',
    'armchair',
    'sofa_l',
    'coffee_table',
    'restroom_toilet',
    'restroom_sink',
  ]);
  for (const item of candidates) {
    if (!item) continue;
    // Skip architectural openings and non-IT lounge/decor fixtures
    if (nonDropTypes.has(item.type)) continue;
    const dist = Math.hypot((Number(item.x) || 0) - point.x, (Number(item.y) || 0) - point.y);
    if (dist <= maxRadius && (!best || dist < best.dist)) {
      best = { ...item, dist };
    }
  }
  return best;
}

/**
 * Hides the browser's default blurry HTML drag thumbnail so the crisp Konva ghost takes over.
 */
export function attachSilentDragImage(dataTransfer) {
  if (!dataTransfer || typeof dataTransfer.setDragImage !== 'function') return;
  if (!blankDragImage && typeof document !== 'undefined') {
    blankDragImage = document.createElement('canvas');
    blankDragImage.width = 1;
    blankDragImage.height = 1;
  }
  if (blankDragImage) {
    dataTransfer.setDragImage(blankDragImage, 0, 0);
  }
}

export function startCatalogDrag(payload, dataTransfer) {
  activeDrag = payload;
  lastResolvedDrop = null;
  attachSilentDragImage(dataTransfer);
}

export function getActiveCatalogDrag() {
  return activeDrag;
}

export function getLastResolvedDrop() {
  return lastResolvedDrop;
}

export function clearCatalogDragPreview() {
  if (ghostGroup) {
    ghostGroup.destroy();
    ghostGroup = null;
  }
  if (haloGroup) {
    haloGroup.destroy();
    haloGroup = null;
  }
  clearArchHud();
  getOverlayLayer()?.batchDraw();
}

export function clearCatalogDrag() {
  activeDrag = null;
  lastResolvedDrop = null;
  clearCatalogDragPreview();
}

function renderAssetHalo(targetNode, assetName, cursorPos) {
  const overlay = getOverlayLayer();
  const stage = getStage();
  if (!overlay || !stage) return;

  if (haloGroup) {
    haloGroup.destroy();
    haloGroup = null;
  }

  const scale = stage.scaleX() || 1;
  const inv = 1 / Math.max(scale, 0.25);
  haloGroup = new Konva.Group({ name: 'fp-asset-drop-halo', listening: false });

  if (targetNode) {
    const rect = targetNode.getClientRect({ skipShadow: true, relativeTo: stage });
    const pad = 8;
    haloGroup.add(
      new Konva.Rect({
        x: rect.x - pad,
        y: rect.y - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
        fill: 'rgba(150, 27, 126, 0.14)',
        stroke: '#961b7e',
        strokeWidth: 2.5 * inv,
        dash: [6 * inv, 4 * inv],
        cornerRadius: 10,
      })
    );

    const pill = new Konva.Group({
      x: rect.x + rect.width / 2,
      y: rect.y - pad - 16 * inv,
      scaleX: inv,
      scaleY: inv,
    });
    const text = new Konva.Text({
      text: `Drop to assign ${assetName}`,
      fontSize: 11,
      fontStyle: '600',
      fontFamily: 'Inter, -apple-system, sans-serif',
      fill: '#ffffff',
      padding: 5,
    });
    const w = Math.ceil(text.width()) + 8;
    const h = Math.ceil(text.height());
    text.x(-w / 2 + 4);
    text.y(-h / 2);
    pill.add(
      new Konva.Rect({
        x: -w / 2,
        y: -h / 2,
        width: w,
        height: h,
        fill: '#961b7e',
        cornerRadius: 6,
        shadowColor: 'rgba(150, 27, 126, 0.35)',
        shadowBlur: 8,
        shadowOffsetY: 2,
      })
    );
    pill.add(text);
    haloGroup.add(pill);
  } else if (cursorPos) {
    const pill = new Konva.Group({
      x: cursorPos.x,
      y: cursorPos.y - 22 * inv,
      scaleX: inv,
      scaleY: inv,
    });
    const text = new Konva.Text({
      text: `Drag ${assetName} onto a desk or rack`,
      fontSize: 10.5,
      fontStyle: '500',
      fontFamily: 'Inter, -apple-system, sans-serif',
      fill: '#f8fafc',
      padding: 5,
    });
    const w = Math.ceil(text.width()) + 6;
    const h = Math.ceil(text.height());
    text.x(-w / 2 + 3);
    text.y(-h / 2);
    pill.add(
      new Konva.Rect({
        x: -w / 2,
        y: -h / 2,
        width: w,
        height: h,
        fill: 'rgba(15, 23, 42, 0.86)',
        cornerRadius: 6,
      })
    );
    pill.add(text);
    haloGroup.add(pill);
  }

  overlay.add(haloGroup);
  overlay.batchDraw();
}

/**
 * Updates the live Konva ghost or drop halo during `dragover` on `#floorplan-container`.
 */
export function updateCatalogDragPreview(worldPos) {
  const overlay = getOverlayLayer();
  if (!overlay || !activeDrag || !worldPos) return;

  if (activeDrag.kind === 'furniture') {
    const type = activeDrag.type;
    const isOpening = type === 'door' || type === 'window';
    const isMounted = isWallMountedType(type);

    let x = snapToGrid(worldPos.x);
    let y = snapToGrid(worldPos.y);
    let rotation = 0;
    let wallSnapped = false;

    if ((isOpening || isMounted) && mapStore.isEffectiveSnapEnabled()) {
      const walls = collectSceneWalls();
      const snap = isOpening
        ? findNearestWallSnap(worldPos, walls, 42)
        : findNearestWallMountSnap(worldPos, walls, {
            backOffset: WALL_MOUNTED_SPECS[type].backOffset,
            angleOffset: WALL_MOUNTED_SPECS[type].angleOffset,
            maxDistance: 48,
          });
      if (snap) {
        x = snap.x;
        y = snap.y;
        rotation = snap.angleDeg;
        wallSnapped = true;
        renderSnapRing(x, y, '#0ea5e9');
      } else {
        clearArchHud();
      }
    }

    if (!ghostGroup || ghostGroup.getAttr('ghostType') !== type) {
      if (ghostGroup) ghostGroup.destroy();
      ghostGroup = buildFurnitureNode({
        id: 'fp-drag-ghost',
        type,
        x,
        y,
        rotation,
        name: 'Ghost',
      });
      if (ghostGroup) {
        ghostGroup.setAttr('ghostType', type);
        ghostGroup.opacity(0.72);
        ghostGroup.listening(false);
        overlay.add(ghostGroup);
      }
    }

    if (ghostGroup) {
      ghostGroup.position({ x, y });
      ghostGroup.rotation(rotation);
      overlay.batchDraw();
    }

    lastResolvedDrop = { x, y, rotation, wallSnapped };
    return;
  }

  if (activeDrag.kind === 'asset') {
    const furnLayer = getLayerFurniture();
    const candidates = [];
    if (furnLayer) {
      furnLayer.getChildren().forEach((child) => {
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
    }

    const match = findNearestDropTarget(worldPos, candidates, 72);
    const assetName = activeDrag.asset?.hardware_name || 'Asset';
    renderAssetHalo(match?.node || null, assetName, worldPos);
    lastResolvedDrop = { targetNode: match?.node || null };
  }
}
