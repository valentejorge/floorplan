import Konva from 'konva';
import { computeAdaptiveLabelScale } from './utils/positioning.js';
import { mapStore } from './state/map-store.js';
import { handleNodeSmartGuideDrag, clearSmartGuides } from './tools/smart-guides.js';
import {
  isWallOpeningNode,
  isWallMountedNode,
  applyDoorWallSnap,
  clearArchHud,
} from './tools/wall-handles.js';
import { createFloorShadowShape } from './utils/shadow-pass.js';

export let stage;
export let backgroundLayer;
export let gridLayer;
export let zonesLayer;
export let wallsLayer;
export let furnitureLayer;
export let overlayLayer;
export let globalTransformer;

// Constants
const SCALE_BY = 1.15;
const MIN_SCALE = 0.05;
const MAX_SCALE = 20;
export const GRID_SIZE = 20;

export function syncAdaptiveLabels(scaleOverride) {
  if (!furnitureLayer || !stage) return;
  const scale = scaleOverride || stage.scaleX() || 1;
  const labelScale = computeAdaptiveLabelScale(scale);
  const hideExtreme = scale < 0.22;

  furnitureLayer.getChildren().forEach((group) => {
    const labelGroup = typeof group.findOne === 'function' ? group.findOne('.asset-label-group') : null;
    if (labelGroup) {
      const flipSign = (group.scaleX?.() || 1) < 0 ? -1 : 1;
      const targetVisible = !hideExtreme;
      const targetRot = -(group.rotation?.() || 0) * flipSign;
      const targetScaleX = labelScale * flipSign;

      const changed =
        labelGroup.visible() !== targetVisible ||
        Math.abs((labelGroup.scaleX() || 1) - targetScaleX) > 0.002 ||
        Math.abs((labelGroup.scaleY() || 1) - labelScale) > 0.002 ||
        Math.abs((labelGroup.rotation() || 0) - targetRot) > 0.1;

      if (changed) {
        labelGroup.visible(targetVisible);
        labelGroup.rotation(targetRot);
        labelGroup.scale({ x: targetScaleX, y: labelScale });
        if (group.isCached()) {
          group.clearCache();
          group.cache();
        }
      }
    }
  });
}

export function getStage() { return stage; }
export function getLayerFloor() { return zonesLayer; }
export function getLayerArchitecture() { return wallsLayer; }
export function getLayerFurniture() { return furnitureLayer; }
export function getOverlayLayer() { return overlayLayer; }
export function getTransformer() { return globalTransformer; }

/**
 * Pure helper computing a percentage bounding box (0..100%) for a hardware node
 * inside a cropped thumbnail rectangle, padded slightly to match the live
 * Floorplan selection contour (`view-selection-ring`).
 *
 * @param {{x: number, y: number, width: number, height: number}} box
 * @param {{x: number, y: number, width: number, height: number}} crop
 * @param {number} [pad=5]
 * @returns {{left: number, top: number, width: number, height: number}|null}
 */
export function computeNormalizedMarker(box, crop, pad = 5) {
  if (!box || !crop || crop.width <= 0 || crop.height <= 0) return null;
  if (box.width <= 0 || box.height <= 0) return null;

  const rawLeft = ((box.x - pad - crop.x) / crop.width) * 100;
  const rawTop = ((box.y - pad - crop.y) / crop.height) * 100;
  const rawRight = ((box.x + box.width + pad - crop.x) / crop.width) * 100;
  const rawBottom = ((box.y + box.height + pad - crop.y) / crop.height) * 100;

  const left = Math.max(0, Math.min(100, rawLeft));
  const top = Math.max(0, Math.min(100, rawTop));
  const right = Math.max(left, Math.min(100, rawRight));
  const bottom = Math.max(top, Math.min(100, rawBottom));

  return {
    left: Number(left.toFixed(2)),
    top: Number(top.toFixed(2)),
    width: Number((right - left).toFixed(2)),
    height: Number((bottom - top).toFixed(2)),
  };
}

/**
 * Captures a crisp 800px label-free room thumbnail PNG along with exact
 * normalized percentage bounding boxes (`markers`) for every mapped OCS host.
 *
 * @returns {{dataUrl: string|null, markers: Record<string, {left: number, top: number, width: number, height: number}>}}
 */
export function captureThumbnailWithMarkers() {
  if (!stage) return { dataUrl: null, markers: {} };

  const prevGridVisible = gridLayer ? gridLayer.visible() : false;
  const gridDomCanvas = gridLayer?.getCanvas?.()?._canvas || null;
  const prevGridStyleOpacity = gridDomCanvas ? gridDomCanvas.style.opacity : '';
  if (gridLayer && prevGridVisible) gridLayer.visible(false);

  const prevBgVisible = backgroundLayer ? backgroundLayer.visible() : true;
  if (backgroundLayer) backgroundLayer.visible(false);

  const prevOverlayVisible = overlayLayer ? overlayLayer.visible() : true;
  if (overlayLayer) overlayLayer.visible(false);

  const activeNodes = globalTransformer ? globalTransformer.nodes() : [];
  if (globalTransformer) globalTransformer.nodes([]);

  // Temporarily hide all View Map Labels & selection rings so thumbnails are always clean and standardized
  const hiddenOverlays = [];
  if (furnitureLayer) {
    furnitureLayer.getChildren().forEach((group) => {
      const labelGroup = group.findOne?.('.asset-label-group');
      if (labelGroup && labelGroup.visible()) {
        hiddenOverlays.push({ node: labelGroup, parent: group });
        labelGroup.visible(false);
        if (group.isCached()) {
          group.clearCache();
          group.cache();
        }
      }
      if (
        (group.name() === 'view-selection-ring' ||
          group.name() === 'view-selection-ring-fading' ||
          group.name() === 'fp-focus-reticle' ||
          group.name() === 'fp-focus-reticle-fading') &&
        group.visible()
      ) {
        hiddenOverlays.push({ node: group, parent: null });
        group.visible(false);
      }
    });
  }

  let dataURL;
  const markers = {};

  try {
    // Calculate bounding box of all clean shapes (without labels or shadows skewing the crop)
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const layers = [wallsLayer, zonesLayer, furnitureLayer].filter(Boolean);

    layers.forEach((layer) => {
      layer.getChildren().forEach((node) => {
        if (
          !node.visible() ||
          node.name() === 'view-selection-ring' ||
          node.name() === 'view-selection-ring-fading' ||
          node.name() === 'fp-focus-reticle' ||
          node.name() === 'fp-focus-reticle-fading'
        )
          return;
        const box = node.getClientRect({ skipTransform: false, skipShadow: true });
        if (box.width > 0 && box.height > 0) {
          if (box.x < minX) minX = box.x;
          if (box.y < minY) minY = box.y;
          if (box.x + box.width > maxX) maxX = box.x + box.width;
          if (box.y + box.height > maxY) maxY = box.y + box.height;
        }
      });
    });

    const targetWidth = 800;

    if (minX !== Infinity && maxX > minX) {
      const padding = 40;
      const crop = {
        x: minX - padding,
        y: minY - padding,
        width: (maxX - minX) + (padding * 2),
        height: (maxY - minY) + (padding * 2),
      };

      const ratio = Math.min(targetWidth / crop.width, targetWidth / crop.height);

      // Record exact workstation contour rects (in %) for every mapped OCS host
      const markerPad = 5 * (stage.scaleX() || 1);
      if (furnitureLayer) {
        furnitureLayer.getChildren().forEach((group) => {
          if (!group.visible()) return;
          const entityData = group.getAttr?.('entityData');
          const assigned = entityData?.assigned_hardware;
          if (!Array.isArray(assigned) || assigned.length === 0) return;

          const box = group.getClientRect({ skipTransform: false, skipShadow: true });
          const normalized = computeNormalizedMarker(box, crop, markerPad);
          if (!normalized) return;

          assigned.forEach((hw) => {
            if (hw && hw.hardware_id !== undefined && hw.hardware_id !== null) {
              markers[String(hw.hardware_id)] = normalized;
            }
          });
        });
      }

      dataURL = stage.toDataURL({
        mimeType: 'image/png',
        x: crop.x,
        y: crop.y,
        width: crop.width,
        height: crop.height,
        pixelRatio: ratio,
      });
    } else {
      const ratio = Math.min(targetWidth / stage.width(), 1);
      dataURL = stage.toDataURL({
        mimeType: 'image/png',
        pixelRatio: ratio,
      });
    }
  } finally {
    hiddenOverlays.forEach(({ node, parent }) => {
      node.visible(true);
      if (parent && parent.isCached()) {
        parent.clearCache();
        parent.cache();
      }
    });
    if (gridLayer) gridLayer.visible(prevGridVisible);
    if (gridDomCanvas) gridDomCanvas.style.opacity = prevGridStyleOpacity;
    if (backgroundLayer) backgroundLayer.visible(prevBgVisible);
    if (overlayLayer) overlayLayer.visible(prevOverlayVisible);
    if (globalTransformer) globalTransformer.nodes(activeNodes);
    stage.batchDraw();
  }

  return { dataUrl: dataURL, markers };
}

export function captureThumbnail() {
  return captureThumbnailWithMarkers().dataUrl;
}

export function getRelativePointerPosition() {
  const pointerPosition = stage.getPointerPosition();
  if (!pointerPosition) return { x: 0, y: 0 };
  const transform = stage.getAbsoluteTransform().copy();
  transform.invert();
  return transform.point(pointerPosition);
}

export function snapToGrid(val) {
  if (!mapStore.isEffectiveSnapEnabled()) return Math.round(val);
  return Math.round(val / GRID_SIZE) * GRID_SIZE;
}

export function applySnapOnDragEnd(node) {
  node.dragBoundFunc(function(pos) {
    if (!mapStore.isEffectiveSnapEnabled()) return pos;
    const scale = stage.scaleX();
    const logicalX = (pos.x - stage.x()) / scale;
    const logicalY = (pos.y - stage.y()) / scale;
    
    return {
      x: Math.round(logicalX / GRID_SIZE) * GRID_SIZE * scale + stage.x(),
      y: Math.round(logicalY / GRID_SIZE) * GRID_SIZE * scale + stage.y()
    };
  });

  node.off('dragmove.smartguides dragend.smartguides dragend.history');
  node.on('dragmove.smartguides', () => {
    if (isWallOpeningNode(node) || isWallMountedNode(node)) {
      applyDoorWallSnap(node, true);
    } else {
      handleNodeSmartGuideDrag(node);
    }
    import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
  });
  node.on('dragend.smartguides', () => {
    clearSmartGuides();
    clearArchHud();
    import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
  });
  node.on('dragend.history', () => {
    import('./explorer.js').then(({ getSelectedNodeId, selectNodeById }) => {
      if (getSelectedNodeId() === node.id()) {
        selectNodeById(node.id());
      }
    });
    import('./history.js').then(({ commitHistory }) => commitHistory());
  });
}


export function initEngine(containerId) {
  const container = document.getElementById(containerId);
  if (!container) {
    console.error(`Container #${containerId} not found`);
    return;
  }

  // Supersample primary map layers cleanly (1.5x on 1x displays, up to 2x on HiDPI)
  // for crisp text pills & 4x SVG skins without saturating GPU texture uploads on transitions.
  const dpr =
    typeof window !== 'undefined' && Number(window.devicePixelRatio) > 0
      ? Number(window.devicePixelRatio)
      : 1;
  const crispPixelRatio = dpr > 1 ? Math.min(dpr, 2) : 1.5;
  const lightPixelRatio = Math.min(dpr, 1.5);
  Konva.pixelRatio = crispPixelRatio;

  // Initialize Stage
  stage = new Konva.Stage({
    container: containerId,
    width: container.clientWidth,
    height: container.clientHeight,
    draggable: true,
  });

  const enableHighQualitySmoothing = (layer) => {
    const apply = () => {
      const rawCtx = layer?.getCanvas?.()?._canvas?.getContext?.('2d');
      if (rawCtx) {
        rawCtx.imageSmoothingEnabled = true;
        rawCtx.imageSmoothingQuality = 'high';
      }
    };
    apply();
    layer.on('beforeDraw', apply);
  };

  // Create Layers (gridLayer stays mounted in DOM; faded purely via GPU CSS opacity to prevent flick)
  backgroundLayer = new Konva.Layer({ listening: false });
  gridLayer = new Konva.Layer({ listening: false, visible: true, opacity: 1 });
  gridLayer.getCanvas().setPixelRatio(lightPixelRatio);
  const gridDomCanvas = gridLayer.getCanvas()?._canvas;
  if (gridDomCanvas) {
    gridDomCanvas.style.opacity = '0';
    gridDomCanvas.style.transition = 'opacity 0.3s ease';
    gridDomCanvas.style.willChange = 'opacity';
  }

  // Combine elements into logical layers to stay within Konva's 3-5 layer recommendation
  const architectureLayer = new Konva.Layer();
  const contentLayer = new Konva.Layer();
  
  zonesLayer = new Konva.Group({ listening: false, name: 'zonesLayer' }); 
  wallsLayer = new Konva.Group({ listening: false, name: 'wallsLayer' });
  furnitureLayer = new Konva.Group({ listening: true, name: 'furnitureLayer' });

  const floorShadowShape = createFloorShadowShape({
    getStage: () => stage,
    getZonesLayer: () => zonesLayer,
    getWallsLayer: () => wallsLayer,
    getFurnitureLayer: () => furnitureLayer,
  });

  architectureLayer.add(zonesLayer);
  architectureLayer.add(floorShadowShape);
  architectureLayer.add(wallsLayer);

  contentLayer.add(furnitureLayer);

  // Keep floor shadows synchronized in real time when furniture moves/rotates independently
  let archDrawnThisTick = false;
  architectureLayer.on('draw', () => {
    archDrawnThisTick = true;
    queueMicrotask(() => {
      archDrawnThisTick = false;
    });
  });
  contentLayer.on('draw', () => {
    if (!archDrawnThisTick) {
      architectureLayer.drawScene();
    }
  });
  
  overlayLayer = new Konva.Layer();
  overlayLayer.getCanvas().setPixelRatio(lightPixelRatio);
  
  globalTransformer = new Konva.Transformer({
    nodes: [],
    padding: 0,
    borderStroke: '#961B7E',
    borderStrokeWidth: 1.5,
    anchorStroke: '#961B7E',
    anchorStrokeWidth: 1.5,
    anchorFill: '#ffffff',
    anchorSize: 8,
    anchorCornerRadius: 2,
    rotateAnchorOffset: 24,
    rotationSnaps: [0, 45, 90, 135, 180, 225, 270, 315],
  });
  overlayLayer.add(globalTransformer);

  // Fast GPU Pattern Grid
  const patternCanvas = document.createElement('canvas');
  patternCanvas.width = GRID_SIZE;
  patternCanvas.height = GRID_SIZE;
  const pCtx = patternCanvas.getContext('2d');
  pCtx.fillStyle = 'rgba(99, 179, 237, 0.4)';
  pCtx.beginPath();
  pCtx.arc(1, 1, 1, 0, Math.PI * 2);
  pCtx.fill();

  const gridShape = new Konva.Rect({
    x: 0,
    y: 0,
    width: stage.width(),
    height: stage.height(),
    fillPatternImage: patternCanvas,
    listening: false,
    perfectDrawEnabled: false
  });
  gridLayer.add(gridShape);

  // Sync grid offset and scale on every render
  gridLayer.on('beforeDraw', () => {
    const scale = stage.scaleX();
    gridShape.width(stage.width() / scale);
    gridShape.height(stage.height() / scale);
    gridShape.x(-stage.x() / scale);
    gridShape.y(-stage.y() / scale);
    gridShape.fillPatternScale({ x: 1/scale, y: 1/scale });
    gridShape.fillPatternOffset({
      x: stage.x(),
      y: stage.y()
    });
  });

  stage.add(backgroundLayer);
  stage.add(gridLayer);
  stage.add(architectureLayer);
  stage.add(contentLayer);
  stage.add(overlayLayer);

  enableHighQualitySmoothing(backgroundLayer);
  enableHighQualitySmoothing(contentLayer);

  // Keep Edit Mode sidebar slide distance as an exact pixel length so Chromium's GPU
  // compositor thread interpolates translate3d() with zero container-query (cqw) fallback.
  const syncExplorerSlideVar = () => {
    const layoutEl = document.getElementById('main-layout');
    if (layoutEl && layoutEl.clientWidth > 0) {
      const slideX = Math.max(0, Math.round(layoutEl.clientWidth - 268 - 32));
      layoutEl.style.setProperty('--fp-explorer-edit-x', `${slideX}px`);
    }
  };
  syncExplorerSlideVar();

  // Resize event
  const handleResize = () => {
    syncExplorerSlideVar();
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      if (stage.width() !== container.clientWidth || stage.height() !== container.clientHeight) {
        stage.width(container.clientWidth);
        stage.height(container.clientHeight);
        stage.batchDraw();
      }
    }
  };

  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
  }

  // Wheel Zoom Mathematics (rAF-coalesced so high-polling mice/trackpads draw once per frame)
  let pendingWheelFactor = 1;
  let pendingWheelPointer = null;
  let wheelRafId = null;

  const flushWheelZoom = () => {
    wheelRafId = null;
    if (!pendingWheelPointer || Math.abs(pendingWheelFactor - 1) < 1e-4) {
      pendingWheelFactor = 1;
      return;
    }

    const oldScale = stage.scaleX();
    const pointer = pendingWheelPointer;
    const factor = pendingWheelFactor;
    pendingWheelFactor = 1;

    const mousePointTo = {
      x: (pointer.x - stage.x()) / oldScale,
      y: (pointer.y - stage.y()) / oldScale,
    };

    const newScale = Math.max(MIN_SCALE, Math.min(oldScale * factor, MAX_SCALE));
    stage.scale({ x: newScale, y: newScale });
    stage.position({
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    });
    syncAdaptiveLabels(newScale);
    stage.batchDraw();
  };

  stage.on('wheel', (e) => {
    e.evt.preventDefault();
    if (activeForwardCleanup) activeForwardCleanup();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    let direction = e.evt.deltaY > 0 ? -1 : 1;
    if (e.evt.ctrlKey) {
      direction = -direction;
    }

    pendingWheelFactor *= direction > 0 ? SCALE_BY : 1 / SCALE_BY;
    pendingWheelPointer = pointer;

    if (wheelRafId === null) {
      wheelRafId = requestAnimationFrame(flushWheelZoom);
    }
  });

  // Drag pan event
  stage.on('dragstart', (e) => {
    if (e.target === stage && activeForwardCleanup) {
      activeForwardCleanup();
    }
  });
  stage.on('dragmove', () => {
    // Only redraw the stage if necessary, though dragging natively pans the stage
  });

  stage.batchDraw();
}

export function requestRender() {
  if (!stage) return;
  stage.batchDraw();
}

// ── Safe Area Math ──────────────────────────────────────────────────
/**
 * Calculates the true visual bounding box of the drawn map (zones, walls, doors, furniture)
 * in stage world coordinates, accurately accounting for node scaleX/scaleY, rotation, and offsets.
 */
export function getMapBoundingBox() {
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;

  const includeRect = (x, y, w, h) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return;
    if (w <= 0 && h <= 0) return;
    const x1 = Math.min(x, x + w);
    const y1 = Math.min(y, y + h);
    const x2 = Math.max(x, x + w);
    const y2 = Math.max(y, y + h);
    if (x1 < minX) minX = x1;
    if (y1 < minY) minY = y1;
    if (x2 > maxX) maxX = x2;
    if (y2 > maxY) maxY = y2;
  };

  const layers = [zonesLayer, wallsLayer, furnitureLayer].filter(Boolean);
  layers.forEach((layer) => {
    layer.getChildren().forEach((node) => {
      if (
        node.name() === 'view-selection-ring' ||
        node.name() === 'view-selection-ring-fading' ||
        node.name() === 'fp-focus-reticle' ||
        node.name() === 'fp-focus-reticle-fading'
      )
        return;

      if (stage && typeof node.getClientRect === 'function') {
        const rect = node.getClientRect({ skipShadow: true, relativeTo: stage });
        if (rect && (rect.width > 0 || rect.height > 0)) {
          includeRect(rect.x, rect.y, rect.width, rect.height);
          return;
        }
      }

      // Fallback math when stage transform is unavailable
      if (node.getClassName() === 'Line') {
        const pts = node.points();
        const ox = node.x() || 0;
        const oy = node.y() || 0;
        const sx = node.scaleX() || 1;
        const sy = node.scaleY() || 1;
        for (let i = 0; i < pts.length; i += 2) {
          const px = ox + pts[i] * sx;
          const py = oy + pts[i + 1] * sy;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      } else if (node.getClassName() === 'Rect') {
        includeRect(
          node.x(),
          node.y(),
          node.width() * (node.scaleX() || 1),
          node.height() * (node.scaleY() || 1)
        );
      }
    });
  });

  if (minX === Infinity || maxX <= minX || maxY <= minY) {
    // If the room has no walls/zones/furniture yet, frame an uploaded blueprint underlay cleanly
    if (backgroundLayer && stage) {
      const bgNode = backgroundLayer.findOne('.blueprint_underlay');
      if (bgNode && bgNode.visible()) {
        const bgRect = bgNode.getClientRect({ skipShadow: true, relativeTo: stage });
        if (bgRect && bgRect.width > 0 && bgRect.height > 0) {
          return { x: bgRect.x, y: bgRect.y, width: bgRect.width, height: bgRect.height };
        }
      }
    }
    return { x: 0, y: 0, width: 800, height: 600 };
  }

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Returns the Safe Area Viewport (Canvas minus UI Panels)
 */
function getSafeArea() {
  const isEditing = document.getElementById('main-layout')?.classList.contains('is-editing');
  
  const w = stage ? stage.width() : 1200;
  const h = stage ? stage.height() : 800;
  
  const margin = 16;
  const topOffset = 56; // Clean clearance below breadcrumb (16px top + 34px height + 6px gap)
  const explorerW = 268 + margin;
  
  let safeX, safeY, safeW, safeH;
  
  if (isEditing) {
    // Edit Mode: Explorer is on the RIGHT, minimalist control pill is at bottom
    safeX = margin;
    safeW = w - explorerW - margin;
    safeY = topOffset;
    safeH = h - topOffset - 60;
  } else {
    // View Mode: Explorer is on the LEFT
    safeX = explorerW + margin;
    safeW = w - safeX - margin;
    safeY = topOffset;
    safeH = h - topOffset - margin;
  }
  
  return {
    x: Math.max(10, safeX),
    y: Math.max(10, safeY),
    width: Math.max(100, safeW),
    height: Math.max(100, safeH)
  };
}


// ── UI Camera Controls ────────────────────────────────────────────────
export function zoomIn() { zoomBy(SCALE_BY); }
export function zoomOut() { zoomBy(1 / SCALE_BY); }

export function zoomReset() {
  const safe = getSafeArea();
  const bbox = getMapBoundingBox();
  
  const newScale = 1.0;
  const newX = safe.x + (safe.width - bbox.width * newScale) / 2 - bbox.x * newScale;
  const newY = safe.y + (safe.height - bbox.height * newScale) / 2 - bbox.y * newScale;
  
  animateStage(newScale, newX, newY);
}

export function zoomFit(animate = true) {
  const safe = getSafeArea();
  const bbox = getMapBoundingBox();
  
  const padding = 0.95;
  const scaleX = (safe.width * padding) / bbox.width;
  const scaleY = (safe.height * padding) / bbox.height;
  
  let newScale = Math.min(scaleX, scaleY);
  newScale = Math.max(MIN_SCALE, Math.min(newScale, MAX_SCALE));
  
  const newX = safe.x + (safe.width - bbox.width * newScale) / 2 - bbox.x * newScale;
  const newY = safe.y + (safe.height - bbox.height * newScale) / 2 - bbox.y * newScale;
  
  if (animate) {
    animateStage(newScale, newX, newY);
  } else {
    if (activeForwardCleanup) activeForwardCleanup();
    stage.scale({ x: newScale, y: newScale });
    stage.position({ x: newX, y: newY });
    syncAdaptiveLabels(newScale);
    stage.batchDraw();
  }
}

function zoomBy(factor) {
  const oldScale = stage.scaleX();
  let newScale = oldScale * factor;
  newScale = Math.max(MIN_SCALE, Math.min(newScale, MAX_SCALE));

  const safe = getSafeArea();
  const center = { 
    x: safe.x + safe.width / 2, 
    y: safe.y + safe.height / 2 
  };
  
  const mousePointTo = {
    x: (center.x - stage.x()) / oldScale,
    y: (center.y - stage.y()) / oldScale,
  };

  const newX = center.x - mousePointTo.x * newScale;
  const newY = center.y - mousePointTo.y * newScale;

  animateStage(newScale, newX, newY, 0.2);
}

export function panToSafeArea() {
  return new Promise((resolve) => {
    const safe = getSafeArea();
    const bbox = getMapBoundingBox();
    
    let newScale = stage.scaleX(); // Maintain current zoom
    
    const newX = safe.x + (safe.width - bbox.width * newScale) / 2 - bbox.x * newScale;
    const newY = safe.y + (safe.height - bbox.height * newScale) / 2 - bbox.y * newScale;
    
    animateStage(newScale, newX, newY, resolve);
  });
}

let activeAnimateTimer = null;
let activeForwardCleanup = null;

function animateStage(newScale, newX, newY, onFinish) {
  const finishCb = typeof onFinish === 'function' ? onFinish : null;
  const container = document.getElementById('floorplan-container');
  if (!container) {
    stage.scale({ x: newScale, y: newScale });
    stage.position({ x: newX, y: newY });
    syncAdaptiveLabels(newScale);
    stage.batchDraw();
    if (finishCb) finishCb();
    return;
  }

  if (activeAnimateTimer) {
    clearTimeout(activeAnimateTimer);
    activeAnimateTimer = null;
  }
  if (activeForwardCleanup) {
    activeForwardCleanup();
  }

  const oldX = stage.x();
  const oldY = stage.y();
  const oldScale = stage.scaleX();

  // Forward CSS transform mapping current painted canvas pixels -> target viewport position
  const sFwd = newScale / oldScale;
  const txFwd = newX - oldX * sFwd;
  const tyFwd = newY - oldY * sFwd;

  // If no meaningful movement, keep stable GPU layer untouched and return immediately
  if (Math.abs(txFwd) < 0.5 && Math.abs(tyFwd) < 0.5 && Math.abs(sFwd - 1) < 0.001) {
    container.style.transition = 'none';
    container.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
    if (finishCb) finishCb();
    return;
  }

  // Check if the entire map is already painted inside the current canvas viewport and scale
  // delta is small (<= 25%). When true (all standard View <-> Edit transitions), we use
  // Zero-Stall Forward-FLIP: animate the existing GPU canvas texture immediately with 0ms
  // Frame-0 redraw so the sliding sidebar launches at full refresh rate with zero micro-flick,
  // then commit the crisp vector stage.draw() atomically once the glide settles.
  const bbox = getMapBoundingBox();
  const curLeft = oldX + bbox.x * oldScale;
  const curTop = oldY + bbox.y * oldScale;
  const curRight = curLeft + bbox.width * oldScale;
  const curBottom = curTop + bbox.height * oldScale;
  const mapFullyInView =
    curLeft >= -8 &&
    curTop >= -8 &&
    curRight <= stage.width() + 8 &&
    curBottom <= stage.height() + 8;
  const canForwardFlip = mapFullyInView && sFwd >= 0.8 && sFwd <= 1.25;

  if (canForwardFlip) {
    let committed = false;
    const commitVectorStage = (invokeCallback) => {
      if (committed) return;
      committed = true;
      activeForwardCleanup = null;
      if (activeAnimateTimer) {
        clearTimeout(activeAnimateTimer);
        activeAnimateTimer = null;
      }
      container.removeEventListener('transitionend', onTransitionEnd);
      stage.scale({ x: newScale, y: newScale });
      stage.position({ x: newX, y: newY });
      syncAdaptiveLabels(newScale);
      stage.draw();
      container.style.transition = 'none';
      container.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
      if (invokeCallback && finishCb) finishCb();
    };

    const onTransitionEnd = (e) => {
      if (e.target === container && e.propertyName === 'transform') {
        commitVectorStage(true);
      }
    };

    activeForwardCleanup = () => commitVectorStage(false);
    container.addEventListener('transitionend', onTransitionEnd);

    // Pure GPU transform from current identity -> target (zero Frame-0 canvas draw or reflow!)
    container.style.transition = 'transform 0.45s cubic-bezier(0.4, 0, 0.2, 1)';
    container.style.transform = `translate3d(${txFwd}px, ${tyFwd}px, 0) scale(${sFwd})`;

    activeAnimateTimer = setTimeout(() => commitVectorStage(true), 480);
    return;
  }

  // Fallback Inverse-FLIP (when zoomed/cropped or large scale delta): redraw target state first
  // so edges that were previously off-canvas are painted before sliding into view.
  const sInv = oldScale / newScale;
  const txInv = oldX - newX * sInv;
  const tyInv = oldY - newY * sInv;

  stage.scale({ x: newScale, y: newScale });
  stage.position({ x: newX, y: newY });
  syncAdaptiveLabels(newScale);
  stage.draw();

  container.style.transition = 'none';
  container.style.transform = `translate3d(${txInv}px, ${tyInv}px, 0) scale(${sInv})`;

  // Force reflow so inverse transform commits before transition starts
  void container.offsetHeight;

  // Animate CSS transform to identity on GPU in exact lockstep with sidebar, breadcrumb & camera controls
  container.style.transition = 'transform 0.45s cubic-bezier(0.4, 0, 0.2, 1)';
  container.style.transform = 'translate3d(0px, 0px, 0) scale(1)';

  activeAnimateTimer = setTimeout(() => {
    activeAnimateTimer = null;
    container.style.transition = 'none';
    if (finishCb) finishCb();
  }, 450);
}

export function animateMapEntrance(options = {}) {
  const { instant = false } = options;
  if (activeForwardCleanup) activeForwardCleanup();
  const container = document.getElementById('floorplan-container');
  if (container && stage) {
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      stage.width(container.clientWidth);
      stage.height(container.clientHeight);
    }
  }

  const safe = getSafeArea();
  const bbox = getMapBoundingBox();
  
  const padding = 0.95;
  const scaleX = (safe.width * padding) / (bbox.width || 1);
  const scaleY = (safe.height * padding) / (bbox.height || 1);
  
  let newScale = Math.min(scaleX, scaleY);
  newScale = Math.max(MIN_SCALE, Math.min(newScale, MAX_SCALE));
  
  const newX = safe.x + (safe.width - bbox.width * newScale) / 2 - bbox.x * newScale;
  const newY = safe.y + (safe.height - bbox.height * newScale) / 2 - bbox.y * newScale;
  
  stage.scale({ x: newScale, y: newScale });
  stage.position({ x: newX, y: newY });
  syncAdaptiveLabels(newScale);
  stage.batchDraw();

  const stageContainer = stage.container();
  if (stageContainer) {
    if (instant) {
      stageContainer.style.transition = 'none';
      stageContainer.style.opacity = '1';
    } else {
      stageContainer.style.transition = 'none';
      stageContainer.style.opacity = '0';
      void stageContainer.offsetHeight;
      stageContainer.style.transition = 'opacity 0.16s ease-out';
      stageContainer.style.opacity = '1';
    }
  }
}

let preZoomState = null;

export function focusNode(node) {
  if (!stage || !node) return;
  const nodeAbsPos = node.getAbsolutePosition();
  const safe = getSafeArea();
  const targetScale = Math.min(Math.max(stage.scaleX(), 1.5), 2.2);

  const centerX = safe.x + safe.width / 2;
  const centerY = safe.y + safe.height / 2;

  const nodeLocalX = (nodeAbsPos.x - stage.x()) / stage.scaleX();
  const nodeLocalY = (nodeAbsPos.y - stage.y()) / stage.scaleY();

  new Konva.Tween({
    node: stage,
    duration: 0.45,
    scaleX: targetScale,
    scaleY: targetScale,
    x: centerX - nodeLocalX * targetScale,
    y: centerY - nodeLocalY * targetScale,
    easing: Konva.Easings.StrongEaseOut,
    onUpdate: () => {
      syncAdaptiveLabels(stage.scaleX());
      stage.batchDraw();
    },
  }).play();
}

export function zoomToNode(node) {
  preZoomState = {
    x: stage.x(),
    y: stage.y(),
    scaleX: stage.scaleX(),
    scaleY: stage.scaleY()
  };

  const nodeAbsPos = node.getAbsolutePosition();
  const safe = getSafeArea();
  const zoomScale = 3.0;

  const centerX = safe.x + safe.width / 2;
  const centerY = safe.y + safe.height / 2;

  const nodeLocalX = (nodeAbsPos.x - stage.x()) / stage.scaleX();
  const nodeLocalY = (nodeAbsPos.y - stage.y()) / stage.scaleY();

  const newX = centerX - nodeLocalX * zoomScale;
  const newY = centerY - nodeLocalY * zoomScale;

  new Konva.Tween({
    node: stage,
    duration: 0.5,
    scaleX: zoomScale,
    scaleY: zoomScale,
    x: newX,
    y: newY,
    easing: Konva.Easings.StrongEaseOut,
    onUpdate: () => stage.batchDraw()
  }).play();
}

export function zoomOutToSafe() {
  if (preZoomState) {
    new Konva.Tween({
      node: stage,
      duration: 0.5,
      scaleX: preZoomState.scaleX,
      scaleY: preZoomState.scaleY,
      x: preZoomState.x,
      y: preZoomState.y,
      easing: Konva.Easings.StrongEaseOut,
      onUpdate: () => stage.batchDraw()
    }).play();
    preZoomState = null;
  }
}

export function setCanvasPanLock(isPanning) {
  const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));
  const lockObjects = Boolean(isPanning && isEditing);

  if (zonesLayer) zonesLayer.listening(lockObjects ? false : isEditing);
  if (wallsLayer) wallsLayer.listening(lockObjects ? false : isEditing);
  if (furnitureLayer) furnitureLayer.listening(lockObjects ? false : true);

  if (stage) {
    stage.draggable(!isEditing || lockObjects);
    if (lockObjects) {
      stage.container().style.cursor = 'grab';
    }
  }
}

export function setEngineEditMode(isEditing) {
  // Pure GPU opacity fade on gridLayer canvas (never toggle display:none mid-transition!)
  if (gridLayer) {
    const gridDomCanvas = gridLayer.getCanvas()?._canvas;
    if (gridDomCanvas) {
      gridDomCanvas.style.opacity = isEditing ? '1' : '0';
    }
  }
  
  // Enable interaction with architectural nodes (respecting locked state)
  [zonesLayer, wallsLayer].forEach(layer => {
    layer.listening(isEditing);
    layer.getChildren().forEach(node => {
      const locked = Boolean((node.getAttr('entityData') || {}).locked);
      node.listening(isEditing);
      node.draggable(isEditing && !locked);
      node.off('dragmove.smartguides dragend.smartguides dragend.history');
      if (isEditing && !locked) {
        node.on('dragmove.smartguides', () => {
          handleNodeSmartGuideDrag(node);
          import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
        });
        node.on('dragend.smartguides', () => {
          clearSmartGuides();
          import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
        });
        node.on('dragend.history', () => {
          import('./history.js').then(({ commitHistory }) => commitHistory());
        });
      }
    });
  });

  // Furniture should always be listening for tooltips
  [getLayerFurniture()].forEach(layer => {
    layer.listening(true);
    layer.getChildren().forEach(node => {
      const locked = Boolean((node.getAttr('entityData') || node.getAttr('assetData') || {}).locked);
      // If it's an IT asset with a tooltip, it should always listen
      if (node.name() === 'it-asset' || node.name() === 'furniture') {
        node.listening(true);
      } else {
        node.listening(isEditing);
      }
      node.draggable(isEditing && !locked);
      
      // Manage live snap, smart guides & history listeners
      node.off('dragend.snap');
      node.off('dragend.history');
      node.off('dragmove.smartguides dragend.smartguides');
      
      if (isEditing) {
        node.dragBoundFunc(function(pos) {
          if (!mapStore.isEffectiveSnapEnabled()) return pos;
          const scale = stage.scaleX();
          const logicalX = (pos.x - stage.x()) / scale;
          const logicalY = (pos.y - stage.y()) / scale;
          return {
            x: Math.round(logicalX / GRID_SIZE) * GRID_SIZE * scale + stage.x(),
            y: Math.round(logicalY / GRID_SIZE) * GRID_SIZE * scale + stage.y()
          };
        });

        node.on('dragmove.smartguides', () => {
          if (isWallOpeningNode(node) || isWallMountedNode(node)) {
            applyDoorWallSnap(node, true);
          } else {
            handleNodeSmartGuideDrag(node);
          }
          import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
        });

        node.on('dragend.smartguides', () => {
          clearSmartGuides();
          clearArchHud();
          import('./panels/selection-bar.js').then(({ updateSelectionBar }) => updateSelectionBar());
        });
        
        node.on('dragend.history', () => {
          // Refresh properties panel if this node is selected
          import('./explorer.js').then(({ getSelectedNodeId, selectNodeById }) => {
            if (getSelectedNodeId() === node.id()) {
              selectNodeById(node.id());
            }
          });
          
          import('./history.js').then(({ commitHistory }) => commitHistory());
        });
      } else {
        node.dragBoundFunc(null);
      }
    });
  });

  // In Edit Mode, default Select tool draws marquee (no accidental pan);
  // Hand tool, Spacebar, or Middle-Mouse handles panning. In View Mode, free stage drag is enabled.
  setCanvasPanLock(isEditing && mapStore.getActiveTool() === 'hand');
  if (stage && (!isEditing || mapStore.getActiveTool() !== 'hand')) {
    stage.container().style.cursor = 'default';
  }
  
  if (!isEditing) {
    clearSmartGuides();
    globalTransformer.nodes([]);
    overlayLayer.batchDraw();
  }
}
