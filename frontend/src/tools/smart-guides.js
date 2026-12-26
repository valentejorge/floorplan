/**
 * tools/smart-guides.js — Figma/Canva-style magnetic Smart Guides calculation & Konva overlay renderer.
 */
import Konva from 'konva';
import {
  getStage,
  getLayerFloor,
  getLayerArchitecture,
  getLayerFurniture,
  getOverlayLayer,
} from '../engine.js';
import { mapStore } from '../state/map-store.js';

export const SMART_GUIDE_THRESHOLD = 6;
const GUIDE_STROKE_COLOR = '#e11d48';

let guidesGroup = null;

/**
 * Converts a `{ x, y, width, height }` box into 6 alignment edges.
 *
 * @param {{x: number, y: number, width: number, height: number}} rect
 * @returns {{left: number, center: number, right: number, top: number, middle: number, bottom: number}}
 */
export function rectToSnapBox(rect) {
  const x = Number(rect?.x) || 0;
  const y = Number(rect?.y) || 0;
  const w = Number(rect?.width) || 0;
  const h = Number(rect?.height) || 0;
  return {
    left: x,
    center: x + w / 2,
    right: x + w,
    top: y,
    middle: y + h / 2,
    bottom: y + h,
  };
}

/**
 * Pure magnetic Smart Guides solver.
 * Finds the tightest horizontal and vertical alignment matches between `movingBox`
 * and `targetBoxes` within `threshold` world units.
 *
 * @param {{left: number, center: number, right: number, top: number, middle: number, bottom: number}} movingBox
 * @param {Array<{left: number, center: number, right: number, top: number, middle: number, bottom: number}>} targetBoxes
 * @param {number} [threshold=6]
 * @returns {{
 *   dx: number,
 *   dy: number,
 *   guides: Array<{orientation: 'vertical'|'horizontal', pos: number, start: number, end: number}>
 * }}
 */
export function computeSmartGuides(movingBox, targetBoxes, threshold = SMART_GUIDE_THRESHOLD) {
  if (!movingBox || !Array.isArray(targetBoxes) || targetBoxes.length === 0) {
    return { dx: 0, dy: 0, guides: [] };
  }

  const vKeys = ['left', 'center', 'right'];
  const hKeys = ['top', 'middle', 'bottom'];

  let bestV = null;
  let bestH = null;

  for (const target of targetBoxes) {
    if (!target) continue;

    for (const mKey of vKeys) {
      for (const tKey of vKeys) {
        const diff = target[tKey] - movingBox[mKey];
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && (!bestV || absDiff < bestV.absDiff)) {
          bestV = {
            diff,
            absDiff,
            pos: target[tKey],
            start: Math.min(movingBox.top, target.top) - 14,
            end: Math.max(movingBox.bottom, target.bottom) + 14,
          };
        }
      }
    }

    for (const mKey of hKeys) {
      for (const tKey of hKeys) {
        const diff = target[tKey] - movingBox[mKey];
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && (!bestH || absDiff < bestH.absDiff)) {
          bestH = {
            diff,
            absDiff,
            pos: target[tKey],
            start: Math.min(movingBox.left, target.left) - 14,
            end: Math.max(movingBox.right, target.right) + 14,
          };
        }
      }
    }
  }

  const guides = [];
  const dx = bestV ? bestV.diff : 0;
  const dy = bestH ? bestH.diff : 0;

  if (bestV) {
    guides.push({
      orientation: 'vertical',
      pos: bestV.pos,
      start: bestV.start + dy,
      end: bestV.end + dy,
    });
  }

  if (bestH) {
    guides.push({
      orientation: 'horizontal',
      pos: bestH.pos,
      start: bestH.start + dx,
      end: bestH.end + dx,
    });
  }

  return { dx, dy, guides };
}

/**
 * Clears any active magnetic guide lines from the Konva overlay layer.
 */
export function clearSmartGuides() {
  if (guidesGroup) {
    guidesGroup.destroy();
    guidesGroup = null;
    getOverlayLayer()?.batchDraw();
  }
}

/**
 * Renders crisp zoom-compensated magenta Smart Guide lines onto `overlayLayer`.
 */
export function renderSmartGuides(guides) {
  clearSmartGuides();
  const overlay = getOverlayLayer();
  if (!overlay || !Array.isArray(guides) || guides.length === 0) return;

  const scale = getStage()?.scaleX() || 1;
  guidesGroup = new Konva.Group({ name: 'fp-smart-guides', listening: false });

  guides.forEach((g) => {
    const points =
      g.orientation === 'vertical'
        ? [g.pos, g.start, g.pos, g.end]
        : [g.start, g.pos, g.end, g.pos];

    guidesGroup.add(
      new Konva.Line({
        points,
        stroke: GUIDE_STROKE_COLOR,
        strokeWidth: 1.25 / scale,
        dash: [4 / scale, 3 / scale],
        listening: false,
      })
    );
  });

  overlay.add(guidesGroup);
  overlay.batchDraw();
}

function getWorldSnapBox(node) {
  const stage = getStage();
  if (!stage || !node) return null;
  const rect = node.getClientRect({ relativeTo: stage });
  if (rect.width <= 0 || rect.height <= 0) return null;
  return rectToSnapBox(rect);
}

/**
 * Collects alignment target boxes from sibling furniture, floor zones, and walls.
 */
export function collectGuideTargets(excludeNode) {
  const excludeId = excludeNode?.id?.();
  const targets = [];
  const layers = [getLayerFurniture(), getLayerFloor(), getLayerArchitecture()];

  layers.forEach((layer) => {
    if (!layer) return;
    layer.getChildren().forEach((child) => {
      if (child === excludeNode || (excludeId && child.id() === excludeId)) return;
      if (child.name() === 'view-selection-ring') return;
      const box = getWorldSnapBox(child);
      if (box) targets.push(box);
    });
  });

  return targets;
}

/**
 * Applies magnetic Smart Guide snapping and live overlay lines while dragging a node.
 */
export function handleNodeSmartGuideDrag(node) {
  if (!node || !mapStore.isEffectiveSnapEnabled()) {
    clearSmartGuides();
    return;
  }

  const movingBox = getWorldSnapBox(node);
  if (!movingBox) return;

  const targets = collectGuideTargets(node);
  const scale = getStage()?.scaleX() || 1;
  const worldThreshold = SMART_GUIDE_THRESHOLD / Math.max(scale, 0.5);
  const { dx, dy, guides } = computeSmartGuides(movingBox, targets, worldThreshold);

  if (dx !== 0) node.x(node.x() + dx);
  if (dy !== 0) node.y(node.y() + dy);

  renderSmartGuides(guides);
}
