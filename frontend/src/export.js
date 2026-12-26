/**
 * export.js — High-resolution PNG export for the active floorplan room.
 */
import {
  getStage,
  getLayerFloor,
  getLayerArchitecture,
  getLayerFurniture,
  getTransformer,
  gridLayer,
} from './engine.js';
import { mapStore } from './state/map-store.js';
import { notify } from './notify.js';
import { t } from './i18n.js';

/**
 * Builds a filesystem-safe PNG filename from room metadata.
 *
 * @param {{building_name?: string, floor_name?: string, name?: string}|null} roomData
 * @returns {string}
 */
export function buildExportFilename(roomData) {
  const parts = [roomData?.building_name, roomData?.floor_name, roomData?.name]
    .filter((p) => typeof p === 'string' && p.trim() !== '')
    .map((p) =>
      p
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    )
    .filter(Boolean);

  const base = parts.length > 0 ? parts.join('-') : 'floorplan';
  return `${base}.png`;
}

/**
 * Exports the current Konva floorplan scene as a crisp 2x PNG download.
 */
export function exportStageToPng() {
  const stage = getStage();
  if (!stage) return false;

  const layers = [getLayerFloor(), getLayerArchitecture(), getLayerFurniture()].filter(Boolean);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  layers.forEach((layer) => {
    layer.getChildren().forEach((node) => {
      const box = node.getClientRect({ skipTransform: false });
      if (box.width > 0 && box.height > 0) {
        if (box.x < minX) minX = box.x;
        if (box.y < minY) minY = box.y;
        if (box.x + box.width > maxX) maxX = box.x + box.width;
        if (box.y + box.height > maxY) maxY = box.y + box.height;
      }
    });
  });

  if (minX === Infinity || maxX <= minX || maxY <= minY) {
    notify(t('export.empty'), 'warning');
    return false;
  }

  const prevGridOpacity = gridLayer ? gridLayer.opacity() : 0;
  const tr = getTransformer();
  const prevSelected = tr ? tr.nodes() : [];

  if (gridLayer) gridLayer.opacity(0);
  if (tr) tr.nodes([]);

  const padding = 40;
  const dataUrl = stage.toDataURL({
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
    pixelRatio: 2,
    mimeType: 'image/png',
  });

  if (gridLayer) gridLayer.opacity(prevGridOpacity);
  if (tr && prevSelected.length > 0) tr.nodes(prevSelected);

  const link = document.createElement('a');
  link.download = buildExportFilename(mapStore.getRoomData());
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  notify(t('export.success'), 'success');
  return true;
}
