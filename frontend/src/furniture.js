import Konva from 'konva';
import { skinManager } from './skins.js';

// ── Height Map ────────────────────────────────────────────────────────────────
// Real-world approximate heights in cm for each asset type.
// Used by getShadowProps() to compute grounded architectural contact shadows.
export const ASSET_HEIGHT_CM = {
  // Furniture & Tables
  desk_small:             75,
  desk_straight:          75,
  desk_l:                 75,
  desk_round:             75,
  meeting_table:          75,
  reception_counter:      105,
  coffee_table:           45,
  rack_cabinet:           180,
  printer_floor:          105,
  wifi_ap:                8,
  sofa:                   85,
  armchair:               85,
  sofa_l:                 85,
  cabinet:                90,
  coffee_station:         95,
  plant:                  120,
  ac_unit:                200,
  water_cooler:           130,
  restroom_toilet:        75,
  restroom_sink:          85,
  office_partition_80:    80,
  office_partition_160:   160,
  tv_wall:                10,   // flat on wall
  whiteboard:             10,   // flat on wall
  // Chairs (effective seat-contact height so chairs sit firmly grounded on floor)
  office_chair:           50,
  executive_chair:        55,
  meeting_chairs_4:       50,
  meeting_chairs_6:       50,
  // IT Devices
  desktop_single:         45,
  desktop_dual:           45,
  laptop:                 5,
  macbook:                5,
  server_unit:            4,    // 1U = 4.4 cm
  switch_unit:            4,
  printer_unit:           35,
  monitor_wall:           5,
  conference_phone:       10,
  // Architecture
  door:                   210,
  window:                 120,
};

export const DEFAULT_HEIGHT_CM = 75; // fallback for unknown types

// ── Shadow Utilities ──────────────────────────────────────────────────────────
/**
 * Counter-rotates a world-space shadow vector `(wx, wy)` into a shape's local
 * coordinate space so every asset across the floorplan shares one consistent
 * overhead architectural light direction regardless of rotation.
 *
 * @param {number} wx - World shadow X offset (px)
 * @param {number} wy - World shadow Y offset (px)
 * @param {number} [worldRotationDeg=0] - Cumulative world rotation in degrees
 * @returns {{x: number, y: number}}
 */
export function computeLocalShadowOffset(wx, wy, worldRotationDeg = 0) {
  const rad = (-worldRotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: Number((wx * cos - wy * sin).toFixed(2)),
    y: Number((wx * sin + wy * cos).toFixed(2)),
  };
}

/**
 * Returns grounded architectural ambient-occlusion + subtle overhead directional
 * shadow props proportional to the asset's real height.
 *
 * Kept intentionally tight (1.2–5.8px offset, 3.5–11px blur, 9–19% opacity) so
 * furniture feels physically planted on the floor without hovering or bleeding
 * past 10px exterior walls.
 *
 * @param {number} heightCm - Real-world height in centimetres
 * @param {number} [worldRotationDeg=0] - Cumulative world rotation in degrees
 * @returns {Object} Konva shadow props
 */
export function getShadowProps(heightCm, worldRotationDeg = 0) {
  const t = Math.min(Math.max(heightCm, 0), 200) / 200;
  const wx = 1.2 + t * 3.2; // 1.2px (flat) → 4.4px (tall rack)
  const wy = 1.8 + t * 4.0; // 1.8px (flat) → 5.8px (tall rack)
  const offset = computeLocalShadowOffset(wx, wy, worldRotationDeg);

  return {
    shadowColor:   'rgba(15, 23, 42, 1)',
    shadowBlur:    Number((3.5 + t * 7.5).toFixed(2)),   // 3.5px → 11px
    shadowOffsetX: offset.x,
    shadowOffsetY: offset.y,
    shadowOpacity: Number((0.09 + t * 0.1).toFixed(3)),  // 9% → 19%
    shadowEnabled: true,
  };
}

/**
 * Tight tabletop contact shadow for IT devices resting flush on a desk surface
 * (monitors, laptops, keyboards, conference phones). Prevents the "floating" look.
 *
 * @param {number} [worldRotationDeg=0] - Cumulative world rotation in degrees
 * @returns {Object} Konva shadow props
 */
export function getSurfaceShadowProps(worldRotationDeg = 0) {
  const offset = computeLocalShadowOffset(0.8, 1.4, worldRotationDeg);

  return {
    shadowColor:   'rgba(15, 23, 42, 1)',
    shadowBlur:    3,
    shadowOffsetX: offset.x,
    shadowOffsetY: offset.y,
    shadowOpacity: 0.14,
    shadowEnabled: true,
  };
}

/**
 * Re-computes local shadow offsets for all shadow-bearing shapes inside a
 * furniture Group after rotation changes, keeping overhead light consistent.
 *
 * @param {any} group - Konva.Group representing a furniture item
 */
export function syncNodeShadowDirection(group) {
  if (!group || typeof group.find !== 'function') return;
  const groupRot = group.rotation?.() || 0;

  group.find('Image, Rect').forEach((shape) => {
    if (!shape.shadowEnabled?.()) return;
    const mode = shape.getAttr?.('shadowMode');
    const parent = shape.getParent?.();
    const localParentRot = parent && parent !== group ? parent.rotation?.() || 0 : 0;
    const totalRot = groupRot + localParentRot;

    const next =
      mode === 'surface'
        ? getSurfaceShadowProps(totalRot)
        : getShadowProps(shape.getAttr?.('shadowHeightCm') ?? DEFAULT_HEIGHT_CM, totalRot);

    shape.shadowOffsetX(next.shadowOffsetX);
    shape.shadowOffsetY(next.shadowOffsetY);
  });
}

// ── Node Builder ──────────────────────────────────────────────────────────────
export function buildFurnitureNode(data) {
  const type = data.type;
  const rot = data.rotation || 0;

  // Try to find image
  const skinData = skinManager.getImage(type);
  if (!skinData) {
    console.warn(`[furniture] Unknown SVG type or not loaded: ${type}`);
    const group = new Konva.Group({
      x: data.x, y: data.y, rotation: rot,
      id: data.id, name: 'furniture'
    });
    const fallbackRect = new Konva.Rect({
      width: 40, height: 40, x: -20, y: -20, fill: '#ccc',
      ...getShadowProps(DEFAULT_HEIGHT_CM, rot)
    });
    fallbackRect.setAttr('shadowHeightCm', DEFAULT_HEIGHT_CM);
    group.add(fallbackRect);
    return group;
  }

  const heightCm = ASSET_HEIGHT_CM[type] ?? DEFAULT_HEIGHT_CM;
  const isOpening = type === 'door' || type === 'window';

  const group = new Konva.Group({
    x: data.x, y: data.y, rotation: rot,
    id: data.id, name: 'furniture',
    scaleX: data.scaleX || 1, scaleY: data.scaleY || 1
  });

  // Doors anchor their pivot (0, 0) on the threshold centerline (y = height - 5) so they sit flush on walls
  const imgX = -skinData.width / 2;
  const imgY = type === 'door' ? -(skinData.height - 5) : -skinData.height / 2;

  const node = new Konva.Image({
    image: skinData.image,
    width: skinData.width,
    height: skinData.height,
    x: imgX,
    y: imgY,
    perfectDrawEnabled: false,
    ...(isOpening ? {} : getShadowProps(heightCm, rot))
  });
  if (!isOpening) {
    node.setAttr('shadowHeightCm', heightCm);
  }

  group.add(node);

  group.setAttr('entityData', {
    ...data,
    assigned_hardware: data.assigned_hardware || [],
    layout: data.layout || null,
    layer: 'furniture'
  });
  group.setAttr('entityType', type);
  group.draggable(false);

  // In edit mode, add hover states
  group.on('mouseenter', () => {
    const layout = document.getElementById('main-layout');
    if (layout?.classList.contains('is-editing') && group.listening()) {
      document.body.style.cursor = 'grab';
    }
  });
  group.on('mouseleave', () => {
    document.body.style.cursor = 'default';
  });

  return group;
}
