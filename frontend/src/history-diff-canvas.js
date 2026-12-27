/**
 * history-diff-canvas.js — Renders Git-style visual diffs onto Konva overlayLayer
 * and manages the interactive Before/After split curtain.
 */
import Konva from 'konva';
import {
  getStage,
  getLayerFurniture,
  getOverlayLayer,
  syncAdaptiveLabels,
  requestRender,
} from './engine.js';
import { buildFurnitureNode } from './furniture.js';

const COLORS = {
  added: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.16)', badge: '#059669' },
  removed: { stroke: '#ef4444', fill: 'rgba(239, 68, 68, 0.16)', badge: '#dc2626' },
  changed: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.16)', badge: '#d97706' },
};

let diffGroup = null;
let pulseCircle = null;

/**
 * Removes any active visual diff markings from the Konva overlay layer.
 */
export function clearDiffOverlay() {
  if (diffGroup) {
    diffGroup.destroy();
    diffGroup = null;
  }
  if (pulseCircle) {
    pulseCircle.destroy();
    pulseCircle = null;
  }
  const overlay = getOverlayLayer();
  if (overlay) overlay.batchDraw();
}

function addStatusBadge(group, x, y, symbol, color) {
  const pill = new Konva.Group({ x, y, listening: false });
  pill.add(
    new Konva.Circle({
      radius: 9,
      fill: color,
      stroke: '#ffffff',
      strokeWidth: 2,
      shadowColor: 'rgba(15, 23, 42, 0.35)',
      shadowBlur: 4,
      shadowOffsetY: 1,
    })
  );
  pill.add(
    new Konva.Text({
      text: symbol,
      fontSize: 11,
      fontStyle: 'bold',
      fontFamily: 'Inter, -apple-system, sans-serif',
      fill: '#ffffff',
      width: 18,
      height: 18,
      x: -9,
      y: -6,
      align: 'center',
    })
  );
  group.add(pill);
}

function getFurnitureFootprint(id, fallbackCenter) {
  const furnLayer = getLayerFurniture();
  const existing = furnLayer?.findOne(`#${id}`);
  if (existing) {
    const rect = existing.getClientRect({ relativeTo: furnLayer });
    if (rect.width > 4 && rect.height > 4) {
      return {
        x: rect.x - 6,
        y: rect.y - 6,
        width: rect.width + 12,
        height: rect.height + 12,
      };
    }
  }
  const cx = fallbackCenter?.x || 0;
  const cy = fallbackCenter?.y || 0;
  return { x: cx - 34, y: cy - 26, width: 68, height: 52 };
}

function drawFurnitureGhost(parent, itemData, color) {
  if (!itemData) return;
  const x = Number(itemData.x ?? itemData.pos_x ?? 0);
  const y = Number(itemData.y ?? itemData.pos_y ?? 0);
  const rotation = Number(itemData.rotation ?? itemData.layout?.rotation ?? 0);

  const ghost = buildFurnitureNode({
    id: `ghost-${itemData.id || Math.random()}`,
    type: itemData.type || itemData.layout?.table || 'desk_straight',
    x,
    y,
    rotation,
    scaleX: itemData.scaleX || 1,
    scaleY: itemData.scaleY || 1,
    name: itemData.name || 'Ghost',
  });

  if (ghost) {
    ghost.opacity(0.35);
    ghost.listening(false);
    parent.add(ghost);
  }

  parent.add(
    new Konva.Rect({
      x: x - 34,
      y: y - 26,
      width: 68,
      height: 52,
      stroke: color.stroke,
      fill: color.fill,
      strokeWidth: 2,
      dash: [6, 4],
      cornerRadius: 6,
      listening: false,
    })
  );
}

/**
 * Draws the Git-style visual diff overlay for a computed `diffResult` onto `overlayLayer`.
 */
export function renderDiffOverlay(diffResult) {
  clearDiffOverlay();
  const overlay = getOverlayLayer();
  if (!overlay || !diffResult || !Array.isArray(diffResult.entries)) return;

  diffGroup = new Konva.Group({ name: 'fp-diff-overlay', listening: false });

  diffResult.entries.forEach((entry) => {
    const palette = COLORS[entry.status] || COLORS.changed;

    if (entry.kind === 'underlay') {
      return;
    }

    if (entry.kind === 'wall') {
      if (entry.status === 'removed' && Array.isArray(entry.before?.points)) {
        diffGroup.add(
          new Konva.Line({
            points: entry.before.points,
            stroke: palette.stroke,
            strokeWidth: 9,
            dash: [10, 6],
            lineCap: 'round',
            lineJoin: 'round',
            opacity: 0.85,
          })
        );
        addStatusBadge(diffGroup, entry.center.x, entry.center.y, '−', palette.badge);
      } else if (entry.status === 'added' && Array.isArray(entry.after?.points)) {
        diffGroup.add(
          new Konva.Line({
            points: entry.after.points,
            stroke: palette.stroke,
            strokeWidth: 14,
            lineCap: 'round',
            lineJoin: 'round',
            opacity: 0.35,
          })
        );
        diffGroup.add(
          new Konva.Line({
            points: entry.after.points,
            stroke: palette.stroke,
            strokeWidth: 4,
            lineCap: 'round',
            lineJoin: 'round',
            opacity: 0.95,
          })
        );
        addStatusBadge(diffGroup, entry.center.x, entry.center.y, '+', palette.badge);
      } else if (entry.status === 'changed') {
        if (Array.isArray(entry.before?.points)) {
          diffGroup.add(
            new Konva.Line({
              points: entry.before.points,
              stroke: palette.stroke,
              strokeWidth: 6,
              dash: [8, 6],
              lineCap: 'round',
              opacity: 0.55,
            })
          );
        }
        if (Array.isArray(entry.after?.points)) {
          diffGroup.add(
            new Konva.Line({
              points: entry.after.points,
              stroke: palette.stroke,
              strokeWidth: 10,
              lineCap: 'round',
              opacity: 0.4,
            })
          );
        }
        addStatusBadge(diffGroup, entry.center.x, entry.center.y, '~', palette.badge);
      }
      return;
    }

    if (entry.kind === 'zone' || entry.kind === 'door') {
      const target = entry.status === 'removed' ? entry.before : entry.after;
      if (target) {
        const w = (Number(target.width) || 0) * (Number(target.scaleX) || 1);
        const h = (Number(target.height) || 0) * (Number(target.scaleY) || 1);
        diffGroup.add(
          new Konva.Rect({
            x: Number(target.x) || 0,
            y: Number(target.y) || 0,
            width: w,
            height: h,
            fill: palette.fill,
            stroke: palette.stroke,
            strokeWidth: 2.5,
            dash: entry.status === 'added' ? [] : [8, 5],
            cornerRadius: 4,
          })
        );
        const sym = entry.status === 'added' ? '+' : entry.status === 'removed' ? '−' : '~';
        addStatusBadge(
          diffGroup,
          (Number(target.x) || 0) + w - 4,
          (Number(target.y) || 0) + 4,
          sym,
          palette.badge
        );
      }
      if (entry.status === 'changed' && entry.before) {
        const bw = (Number(entry.before.width) || 0) * (Number(entry.before.scaleX) || 1);
        const bh = (Number(entry.before.height) || 0) * (Number(entry.before.scaleY) || 1);
        diffGroup.add(
          new Konva.Rect({
            x: Number(entry.before.x) || 0,
            y: Number(entry.before.y) || 0,
            width: bw,
            height: bh,
            stroke: palette.stroke,
            strokeWidth: 1.5,
            dash: [5, 5],
            opacity: 0.55,
          })
        );
      }
      return;
    }

    // Furniture / IT Asset
    if (entry.status === 'added') {
      const fp = getFurnitureFootprint(entry.id, entry.center);
      diffGroup.add(
        new Konva.Rect({
          x: fp.x,
          y: fp.y,
          width: fp.width,
          height: fp.height,
          fill: palette.fill,
          stroke: palette.stroke,
          strokeWidth: 2.5,
          cornerRadius: 8,
        })
      );
      addStatusBadge(diffGroup, fp.x + fp.width, fp.y, '+', palette.badge);
    } else if (entry.status === 'removed') {
      drawFurnitureGhost(diffGroup, entry.before, palette);
      addStatusBadge(diffGroup, entry.center.x + 34, entry.center.y - 26, '−', palette.badge);
      diffGroup.add(
        new Konva.Text({
          text: entry.label,
          x: entry.center.x - 60,
          y: entry.center.y + 30,
          width: 120,
          align: 'center',
          fontSize: 10,
          fontStyle: '600',
          fontFamily: 'Inter, -apple-system, sans-serif',
          fill: '#b91c1c',
        })
      );
    } else if (entry.status === 'changed') {
      if (entry.moved && entry.fromCenter && entry.toCenter) {
        drawFurnitureGhost(diffGroup, entry.before, palette);
        diffGroup.add(
          new Konva.Arrow({
            points: [entry.fromCenter.x, entry.fromCenter.y, entry.toCenter.x, entry.toCenter.y],
            stroke: palette.stroke,
            fill: palette.stroke,
            strokeWidth: 2.5,
            dash: [6, 4],
            pointerLength: 9,
            pointerWidth: 8,
            opacity: 0.9,
          })
        );
      }

      const fp = getFurnitureFootprint(entry.id, entry.center);
      diffGroup.add(
        new Konva.Rect({
          x: fp.x,
          y: fp.y,
          width: fp.width,
          height: fp.height,
          fill: palette.fill,
          stroke: palette.stroke,
          strokeWidth: 2.5,
          cornerRadius: 8,
        })
      );
      addStatusBadge(diffGroup, fp.x + fp.width, fp.y, '~', palette.badge);
    }
  });

  overlay.add(diffGroup);
  overlay.batchDraw();
}

/**
 * Smoothly focuses the Konva camera on a world coordinate and plays a visual pulse ring.
 */
export function focusDiffPoint(center, color = '#961b7e') {
  const stage = getStage();
  const overlay = getOverlayLayer();
  if (!stage || !center) return;

  const targetScale = Math.max(stage.scaleX() || 1, 0.95);
  // Account for left sidebar (268px + 16px margin) in View/History mode
  const sidebarOffset = 284;
  const visibleW = Math.max(200, stage.width() - sidebarOffset);
  const targetX = sidebarOffset + visibleW / 2 - center.x * targetScale;
  const targetY = stage.height() / 2 - center.y * targetScale;

  stage.to({
    x: targetX,
    y: targetY,
    scaleX: targetScale,
    scaleY: targetScale,
    duration: 0.35,
    easing: Konva.Easings.EaseOut,
    onFinish: () => {
      syncAdaptiveLabels(targetScale);
      requestRender();
    },
  });

  if (overlay) {
    if (pulseCircle) {
      pulseCircle.destroy();
      pulseCircle = null;
    }
    pulseCircle = new Konva.Circle({
      x: center.x,
      y: center.y,
      radius: 16,
      stroke: color,
      strokeWidth: 3,
      opacity: 0.95,
      listening: false,
    });
    overlay.add(pulseCircle);
    pulseCircle.to({
      radius: 56,
      opacity: 0,
      duration: 0.75,
      easing: Konva.Easings.EaseOut,
      onFinish: () => {
        if (pulseCircle) {
          pulseCircle.destroy();
          pulseCircle = null;
          overlay.batchDraw();
        }
      },
    });
  }
}

/**
 * Captures the current stage viewport as a data URL for the Before/After split curtain.
 */
export function captureViewportSnapshot() {
  const stage = getStage();
  if (!stage) return '';
  return stage.toDataURL({
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    mimeType: 'image/png',
  });
}
