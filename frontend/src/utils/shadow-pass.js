import Konva from 'konva';
import { getShadowProps, DEFAULT_HEIGHT_CM } from '../furniture.js';

const OUTER_CLIP_EXTENT = 100000;

/**
 * Extracts world-space wall segments from all visible opaque walls
 * (exterior and interior walls; glass walls transmit light and are excluded).
 *
 * @param {any} wallsLayer - Konva.Group containing wall Line nodes
 * @param {any} stage - Konva.Stage reference for world-space transforms
 * @returns {Array<{x1: number, y1: number, x2: number, y2: number, wallType: string}>}
 */
export function extractOpaqueWallSegments(wallsLayer, stage) {
  if (!wallsLayer || typeof wallsLayer.getChildren !== 'function') return [];

  const segments = [];
  wallsLayer.getChildren().forEach((node) => {
    if (typeof node.visible === 'function' && !node.visible()) return;
    if (typeof node.points !== 'function') return;

    const entityData = typeof node.getAttr === 'function' ? node.getAttr('entityData') : null;
    const wallType = entityData?.wallType || 'exterior';
    if (wallType === 'glass') return;

    const pts = node.points();
    if (!Array.isArray(pts) || pts.length < 4) return;

    const transform =
      stage && typeof node.getAbsoluteTransform === 'function'
        ? node.getAbsoluteTransform(stage)
        : null;

    for (let i = 0; i <= pts.length - 4; i += 2) {
      const p1 = transform
        ? transform.point({ x: pts[i], y: pts[i + 1] })
        : { x: pts[i], y: pts[i + 1] };
      const p2 = transform
        ? transform.point({ x: pts[i + 2], y: pts[i + 3] })
        : { x: pts[i + 2], y: pts[i + 3] };

      if (Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 1) {
        segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, wallType });
      }
    }
  });

  return segments;
}

/**
 * Computes far-side shadow blocker quads for any opaque wall segment that a
 * furniture item's directional shadow would otherwise cross.
 *
 * Each returned quad covers the shadow-occluded region immediately behind the
 * wall segment (on the side opposite the furniture center) so interior and
 * exterior walls cleanly terminate cast shadows without affecting light on the
 * caster's own side.
 *
 * @param {{x: number, y: number}} itemCenter - World center of the shadow caster
 * @param {number} itemHalfExtent - Bounding radius of the shadow caster (px)
 * @param {{shadowOffsetX: number, shadowOffsetY: number, shadowBlur: number}} shadow
 * @param {Array<{x1: number, y1: number, x2: number, y2: number, wallType?: string}>} wallSegments
 * @returns {Array<{x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number}>}
 */
export function computeWallBlockerQuads(itemCenter, itemHalfExtent, shadow, wallSegments) {
  if (!Array.isArray(wallSegments) || wallSegments.length === 0) return [];

  const ox = shadow.shadowOffsetX || 0;
  const oy = shadow.shadowOffsetY || 0;
  const blur = shadow.shadowBlur || 0;
  const shadowLen = Math.hypot(ox, oy);
  const blockers = [];

  for (let i = 0; i < wallSegments.length; i++) {
    const seg = wallSegments[i];
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;

    // Unit normal perpendicular to segment
    const nx = -dy / len;
    const ny = dx / len;

    const relX = itemCenter.x - seg.x1;
    const relY = itemCenter.y - seg.y1;
    const signedDist = relX * nx + relY * ny;

    // Skip wall-mounted items centered directly on the wall centerline
    if (Math.abs(signedDist) < 1) continue;

    // Far-side normal points away from the item across the wall
    const farSign = signedDist > 0 ? -1 : 1;
    const fnx = nx * farSign;
    const fny = ny * farSign;

    // Shadow must project toward the far side of this wall
    const proj = ox * fnx + oy * fny;
    if (proj <= 0) continue;

    // Distance check perpendicular to wall
    const maxPerpReach = itemHalfExtent + proj + blur * 1.5;
    if (Math.abs(signedDist) > maxPerpReach) continue;

    // Span check along wall segment
    const along = (relX * dx + relY * dy) / len;
    const spanMargin = itemHalfExtent + shadowLen + blur * 1.5;
    if (along < -spanMargin || along > len + spanMargin) continue;

    // Extrude blocker quad behind the wall far enough to cover offset + blur
    const extrude = Math.max(80, proj + blur * 2 + 40);
    blockers.push({
      x1: seg.x1,
      y1: seg.y1,
      x2: seg.x2,
      y2: seg.y2,
      x3: seg.x2 + fnx * extrude,
      y3: seg.y2 + fny * extrude,
      x4: seg.x1 + fnx * extrude,
      y4: seg.y1 + fny * extrude,
    });
  }

  return blockers;
}

/**
 * Collects all visible floor-standing shadow casters from furnitureLayer.
 * Tabletop surface devices (`shadowMode === 'surface'`) and architectural
 * openings (doors, windows) are intentionally excluded.
 *
 * @param {any} furnitureLayer - Konva.Group holding furniture items
 * @param {any} stage - Konva.Stage reference
 * @returns {Array<{kind: 'image'|'rect', image: any, fill: string, width: number, height: number, matrix: number[], center: {x: number, y: number}, halfExtent: number, shadow: Object}>}
 */
export function collectFloorShadowCasters(furnitureLayer, stage) {
  if (!furnitureLayer || typeof furnitureLayer.getChildren !== 'function') return [];
  if (typeof furnitureLayer.visible === 'function' && !furnitureLayer.visible()) return [];

  const casters = [];

  const visit = (node) => {
    if (!node || (typeof node.visible === 'function' && !node.visible())) return;

    if (typeof node.getChildren === 'function') {
      const name = typeof node.name === 'function' ? node.name() : '';
      if (name === 'asset-label-group') return;
      node.getChildren().forEach(visit);
      return;
    }

    const mode = typeof node.getAttr === 'function' ? node.getAttr('shadowMode') : null;
    if (mode !== 'floor') return;

    const width = typeof node.width === 'function' ? node.width() : 0;
    const height = typeof node.height === 'function' ? node.height() : 0;
    if (width <= 0 || height <= 0) return;

    const className = typeof node.getClassName === 'function' ? node.getClassName() : '';
    const image = className === 'Image' && typeof node.image === 'function' ? node.image() : null;
    if (className === 'Image' && !image) return;

    const transform =
      stage && typeof node.getAbsoluteTransform === 'function'
        ? node.getAbsoluteTransform(stage)
        : null;
    const matrix = transform ? transform.getMatrix() : [1, 0, 0, 1, 0, 0];
    const center = transform
      ? transform.point({ x: width / 2, y: height / 2 })
      : { x: width / 2, y: height / 2 };

    const scaleX = Math.hypot(matrix[0], matrix[1]) || 1;
    const scaleY = Math.hypot(matrix[2], matrix[3]) || 1;
    const halfExtent = 0.5 * Math.hypot(width * scaleX, height * scaleY);

    const heightCm =
      (typeof node.getAttr === 'function' ? node.getAttr('shadowHeightCm') : null) ??
      DEFAULT_HEIGHT_CM;

    casters.push({
      kind: className === 'Image' ? 'image' : 'rect',
      image,
      fill: typeof node.fill === 'function' ? node.fill() || '#0f172a' : '#0f172a',
      width,
      height,
      matrix,
      center,
      halfExtent,
      shadow: getShadowProps(heightCm),
    });
  };

  furnitureLayer.getChildren().forEach(visit);
  return casters;
}

/**
 * Applies a union clip path of all visible floor zones onto `ctx` (in world
 * coordinates). Returns true if at least one zone rect was added to the clip.
 */
function clipToFloorZones(ctx, zonesLayer, stage) {
  if (!zonesLayer || typeof zonesLayer.getChildren !== 'function') return false;
  if (typeof zonesLayer.visible === 'function' && !zonesLayer.visible()) return false;

  const rects = [];
  zonesLayer.getChildren().forEach((zone) => {
    if (typeof zone.visible === 'function' && !zone.visible()) return;
    const w = typeof zone.width === 'function' ? zone.width() : 0;
    const h = typeof zone.height === 'function' ? zone.height() : 0;
    if (w <= 0 || h <= 0) return;

    const transform =
      stage && typeof zone.getAbsoluteTransform === 'function'
        ? zone.getAbsoluteTransform(stage)
        : null;

    if (transform) {
      rects.push([
        transform.point({ x: 0, y: 0 }),
        transform.point({ x: w, y: 0 }),
        transform.point({ x: w, y: h }),
        transform.point({ x: 0, y: h }),
      ]);
    } else {
      const x = typeof zone.x === 'function' ? zone.x() : 0;
      const y = typeof zone.y === 'function' ? zone.y() : 0;
      rects.push([
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
    }
  });

  if (rects.length === 0) return false;

  ctx.beginPath();
  rects.forEach((pts) => {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
  });
  // nonzero winding rule merges overlapping decorative floor zones cleanly
  ctx.clip('nonzero');
  return true;
}

function drawCasterSilhouette(ctx, caster) {
  if (caster.kind === 'image' && caster.image) {
    ctx.drawImage(caster.image, 0, 0, caster.width, caster.height);
  } else {
    ctx.fillStyle = caster.fill;
    ctx.fillRect(0, 0, caster.width, caster.height);
  }
}

/**
 * Builds the dedicated architectural ground-shadow Konva.Shape that renders
 * between `zonesLayer` and `wallsLayer` on `architectureLayer`.
 *
 * Uses a dirty-checked world-space baked shadow map:
 *  - Baking (Pass 1 directional shadows clipped to floor zones & opaque walls +
 *    Pass 2 `destination-out` silhouette punch-out) runs ONLY when world geometry
 *    changes (furniture moved/rotated/edited, wall or zone updated).
 *  - Camera pan and wheel zoom reuse the baked world-space texture with a single
 *    `drawImage` blit (< 0.5 ms), keeping zoom locked at 60–120 FPS and preventing
 *    Gaussian blur radii from exploding when zoomed in.
 */
export function createFloorShadowShape({
  getStage,
  getZonesLayer,
  getWallsLayer,
  getFurnitureLayer,
}) {
  const MAX_BAKE_DIM = 2048;
  const imageIds = new WeakMap();
  let nextImageId = 1;

  let bakedCanvas = null;
  let bakedSignature = '';
  let bakedBounds = null; // { x, y, width, height }

  const getImageId = (img) => {
    if (!img || typeof img !== 'object') return 0;
    let id = imageIds.get(img);
    if (!id) {
      id = nextImageId++;
      imageIds.set(img, id);
    }
    return id;
  };

  const buildGeometrySignature = (casters, wallSegments, zonesLayer, stage) => {
    const parts = [];
    for (let i = 0; i < casters.length; i++) {
      const c = casters[i];
      const m = c.matrix;
      parts.push(
        c.kind === 'image' ? getImageId(c.image) : c.fill,
        Math.round(c.width),
        Math.round(c.height),
        Math.round(m[0] * 100),
        Math.round(m[1] * 100),
        Math.round(m[2] * 100),
        Math.round(m[3] * 100),
        Math.round(m[4] * 2),
        Math.round(m[5] * 2),
        c.shadow.shadowBlur
      );
    }
    parts.push('|w|');
    for (let i = 0; i < wallSegments.length; i++) {
      const w = wallSegments[i];
      parts.push(
        Math.round(w.x1 * 2),
        Math.round(w.y1 * 2),
        Math.round(w.x2 * 2),
        Math.round(w.y2 * 2)
      );
    }
    parts.push('|z|');
    if (zonesLayer && (typeof zonesLayer.visible !== 'function' || zonesLayer.visible())) {
      zonesLayer.getChildren().forEach((z) => {
        if (typeof z.visible === 'function' && !z.visible()) return;
        const w = typeof z.width === 'function' ? z.width() : 0;
        const h = typeof z.height === 'function' ? z.height() : 0;
        if (w <= 0 || h <= 0) return;
        const t = stage && typeof z.getAbsoluteTransform === 'function' ? z.getAbsoluteTransform(stage) : null;
        if (t) {
          const m = t.getMatrix();
          parts.push(
            Math.round(w),
            Math.round(h),
            Math.round(m[0] * 100),
            Math.round(m[3] * 100),
            Math.round(m[4] * 2),
            Math.round(m[5] * 2)
          );
        } else {
          parts.push(Math.round(z.x?.() || 0), Math.round(z.y?.() || 0), Math.round(w), Math.round(h));
        }
      });
    }
    return parts.join(',');
  };

  const computeWorldShadowBounds = (casters) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < casters.length; i++) {
      const c = casters[i];
      const pad = c.halfExtent + Math.max(c.shadow.shadowOffsetX, c.shadow.shadowOffsetY) + c.shadow.shadowBlur * 2.5 + 16;
      if (c.center.x - pad < minX) minX = c.center.x - pad;
      if (c.center.y - pad < minY) minY = c.center.y - pad;
      if (c.center.x + pad > maxX) maxX = c.center.x + pad;
      if (c.center.y + pad > maxY) maxY = c.center.y + pad;
    }

    if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return null;
    const x = Math.floor(minX);
    const y = Math.floor(minY);
    const width = Math.ceil(maxX - x);
    const height = Math.ceil(maxY - y);
    return { x, y, width, height };
  };

  const bakeShadowMap = (casters, wallSegments, zonesLayer, stage) => {
    const bounds = computeWorldShadowBounds(casters);
    if (!bounds) {
      bakedBounds = null;
      return;
    }

    const bakeScale = Math.min(1, MAX_BAKE_DIM / Math.max(bounds.width, bounds.height, 1));
    const pixelW = Math.max(1, Math.ceil(bounds.width * bakeScale));
    const pixelH = Math.max(1, Math.ceil(bounds.height * bakeScale));

    if (!bakedCanvas) {
      bakedCanvas = document.createElement('canvas');
    }
    if (bakedCanvas.width !== pixelW || bakedCanvas.height !== pixelH) {
      bakedCanvas.width = pixelW;
      bakedCanvas.height = pixelH;
    }

    const sCtx = bakedCanvas.getContext('2d');
    if (!sCtx) {
      bakedBounds = null;
      return;
    }

    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    sCtx.clearRect(0, 0, pixelW, pixelH);

    // ── Pass 1: Cast directional floor shadows in world space clipped to floor & walls ──
    sCtx.save();
    sCtx.setTransform(bakeScale, 0, 0, bakeScale, -bounds.x * bakeScale, -bounds.y * bakeScale);
    clipToFloorZones(sCtx, zonesLayer, stage);

    for (let i = 0; i < casters.length; i++) {
      const caster = casters[i];
      const { shadow, matrix } = caster;
      const blockers = computeWallBlockerQuads(
        caster.center,
        caster.halfExtent,
        shadow,
        wallSegments
      );

      sCtx.save();

      // Intersect each active wall blocker individually to avoid corner parity flips
      for (let b = 0; b < blockers.length; b++) {
        const q = blockers[b];
        sCtx.beginPath();
        sCtx.rect(-OUTER_CLIP_EXTENT, -OUTER_CLIP_EXTENT, OUTER_CLIP_EXTENT * 2, OUTER_CLIP_EXTENT * 2);
        sCtx.moveTo(q.x1, q.y1);
        sCtx.lineTo(q.x2, q.y2);
        sCtx.lineTo(q.x3, q.y3);
        sCtx.lineTo(q.x4, q.y4);
        sCtx.closePath();
        sCtx.clip('evenodd');
      }

      sCtx.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
      sCtx.shadowColor = `rgba(15, 23, 42, ${shadow.shadowOpacity})`;
      sCtx.shadowBlur = shadow.shadowBlur * bakeScale;
      sCtx.shadowOffsetX = shadow.shadowOffsetX * bakeScale;
      sCtx.shadowOffsetY = shadow.shadowOffsetY * bakeScale;

      drawCasterSilhouette(sCtx, caster);
      sCtx.restore();
    }
    sCtx.restore();

    // ── Pass 2: Punch out furniture footprints so shadows stay strictly on floor ──
    sCtx.save();
    sCtx.setTransform(bakeScale, 0, 0, bakeScale, -bounds.x * bakeScale, -bounds.y * bakeScale);
    sCtx.globalCompositeOperation = 'destination-out';
    sCtx.shadowColor = 'rgba(0, 0, 0, 0)';
    sCtx.shadowBlur = 0;
    sCtx.shadowOffsetX = 0;
    sCtx.shadowOffsetY = 0;

    for (let i = 0; i < casters.length; i++) {
      const caster = casters[i];
      const { matrix } = caster;
      sCtx.save();
      sCtx.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
      drawCasterSilhouette(sCtx, caster);
      sCtx.restore();
    }
    sCtx.restore();

    bakedBounds = bounds;
  };

  return new Konva.Shape({
    name: 'furniture-shadows',
    listening: false,
    perfectDrawEnabled: false,
    sceneFunc(konvaCtx) {
      const stage = getStage();
      const furnitureLayer = getFurnitureLayer();
      if (!stage || !furnitureLayer) return;

      const casters = collectFloorShadowCasters(furnitureLayer, stage);
      if (casters.length === 0) {
        bakedSignature = '';
        bakedBounds = null;
        return;
      }

      const rawCtx = konvaCtx._context;
      const targetCanvas = rawCtx?.canvas;
      if (!rawCtx || !targetCanvas || targetCanvas.width === 0 || targetCanvas.height === 0) {
        return;
      }

      const zonesLayer = getZonesLayer();
      const wallsLayer = getWallsLayer();
      const wallSegments = extractOpaqueWallSegments(wallsLayer, stage);
      const signature = buildGeometrySignature(casters, wallSegments, zonesLayer, stage);

      if (signature !== bakedSignature || !bakedCanvas || !bakedBounds) {
        bakeShadowMap(casters, wallSegments, zonesLayer, stage);
        bakedSignature = signature;
      }

      if (bakedCanvas && bakedBounds) {
        rawCtx.drawImage(
          bakedCanvas,
          bakedBounds.x,
          bakedBounds.y,
          bakedBounds.width,
          bakedBounds.height
        );
      }
    },
  });
}
