import Konva from 'konva';
import { skinManager } from './skins.js';

// ── Height Map ────────────────────────────────────────────────────────────────
// Real-world approximate heights in cm for each asset type.
// Used by getShadowProps() and the architectural ground-shadow pass.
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
  // Chairs (plush floor elevation beneath desk)
  office_chair:           85,
  executive_chair:        95,
  meeting_chairs_4:       85,
  meeting_chairs_6:       85,
  // IT Devices (tabletop / surface elevation)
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

/**
 * Asset types that rest on top of desks, tables, or walls rather than directly
 * on the floor. They render crisp tabletop contact shadows directly on
 * `furnitureLayer` instead of casting into the floor-level ground-shadow pass.
 */
export const SURFACE_DEVICE_TYPES = new Set([
  'desktop_single',
  'desktop_dual',
  'laptop',
  'macbook',
  'server_unit',
  'switch_unit',
  'printer_unit',
  'monitor_wall',
  'conference_phone',
]);

/**
 * Shared architectural wall shadow styles aligned with the global top-left
 * studio light vector (~54° casting down-right).
 */
export const WALL_SHADOW_PRESETS = {
  exterior: {
    stroke: '#1e293b',
    strokeWidth: 10,
    dash: [],
    opacity: 1,
    shadowColor: 'rgba(15, 23, 42, 0.34)',
    shadowBlur: 16,
    shadowOffsetX: 7,
    shadowOffsetY: 10,
  },
  interior: {
    stroke: '#64748b',
    strokeWidth: 5,
    dash: [],
    opacity: 1,
    shadowColor: 'rgba(15, 23, 42, 0.22)',
    shadowBlur: 10,
    shadowOffsetX: 4,
    shadowOffsetY: 6,
  },
  glass: {
    stroke: 'rgba(56, 189, 248, 0.95)',
    strokeWidth: 4,
    dash: [10, 6],
    opacity: 0.85,
    shadowColor: 'rgba(56, 189, 248, 0.36)',
    shadowBlur: 8,
    shadowOffsetX: 3,
    shadowOffsetY: 4,
  },
};

// ── Shadow Utilities ──────────────────────────────────────────────────────────
/**
 * Returns lush, sculptural directional architectural drop shadow properties
 * proportional to the asset's real height, lit from a single top-left studio
 * light source (~54° projecting down-right).
 *
 * IMPORTANT: HTML5 Canvas 2D `shadowOffsetX` / `shadowOffsetY` are always
 * applied in untransformed screen space (Konva multiplies them only by scale,
 * NEVER by node rotation). Offsets must remain positive world-space vectors so
 * every rotated piece of furniture shares one consistent light direction.
 *
 * @param {number} heightCm - Real-world height in centimetres
 * @returns {Object} Konva / Canvas2D shadow props
 */
export function getShadowProps(heightCm) {
  const t = Math.min(Math.max(heightCm, 0), 200) / 200;

  return {
    shadowColor:   'rgba(15, 23, 42, 1)',
    shadowBlur:    Number((8 + t * 20).toFixed(2)),       // 8px (flat) → 28px (tall rack)
    shadowOffsetX: Number((4 + t * 18).toFixed(2)),       // 4px (flat) → 22px (tall rack)
    shadowOffsetY: Number((6 + t * 24).toFixed(2)),       // 6px (flat) → 30px (tall rack)
    shadowOpacity: Number((0.18 + t * 0.22).toFixed(3)),  // 18% → 40% sculptural depth
    shadowEnabled: true,
  };
}

/**
 * Crisp directional contact shadow for IT devices resting on a desk or table
 * surface (monitors, laptops, keyboards, conference phones), matching the
 * global ~54° top-left studio light direction.
 *
 * @returns {Object} Konva shadow props
 */
export function getSurfaceShadowProps() {
  return {
    shadowColor:   'rgba(15, 23, 42, 1)',
    shadowBlur:    7,
    shadowOffsetX: 3.5,
    shadowOffsetY: 5.0,
    shadowOpacity: 0.24,
    shadowEnabled: true,
  };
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
      shadowEnabled: false,
    });
    fallbackRect.setAttr('shadowMode', 'floor');
    fallbackRect.setAttr('shadowHeightCm', DEFAULT_HEIGHT_CM);
    group.add(fallbackRect);
    return group;
  }

  const heightCm = ASSET_HEIGHT_CM[type] ?? DEFAULT_HEIGHT_CM;
  const isOpening = type === 'door' || type === 'window';
  const isSurface = SURFACE_DEVICE_TYPES.has(type);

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
    ...(isSurface ? getSurfaceShadowProps() : { shadowEnabled: false }),
  });
  if (!isOpening) {
    node.setAttr('shadowMode', isSurface ? 'surface' : 'floor');
    if (!isSurface) {
      node.setAttr('shadowHeightCm', heightCm);
    }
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
