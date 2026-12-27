import Konva from 'konva';
import { getStage, zonesLayer, wallsLayer, furnitureLayer, requestRender, animateMapEntrance, syncAdaptiveLabels } from './engine.js';
import { skinManager } from './skins.js';
import {
  buildFurnitureNode,
  getShadowProps,
  getSurfaceShadowProps,
  ASSET_HEIGHT_CM,
  DEFAULT_HEIGHT_CM,
} from './furniture.js';
import { mapStore } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import {
  computeTooltipPosition,
  computeAdaptiveLabelScale,
  buildAssetLabelLines,
} from './utils/positioning.js';
import { computeInventoryHealth, hydrateAssignedHardware } from './utils/inventory-health.js';
import { loadUnderlay } from './tools/underlay.js';

export let currentAssets = [];
export let currentRoomData = null;

export function repopulateAssetsExplorer() {
  import('./explorer.js').then(({ refreshExplorer }) => {
    refreshExplorer();
  });
}

export function loadMapData(data, isInitial = true) {
  const emptyStateOverlay = document.getElementById('empty-state-overlay');
  
  if (!data || (!data.id && (!data.room_data || !data.room_data.id))) {
    if (emptyStateOverlay) emptyStateOverlay.style.display = 'block';
    if (!data) return;
  } else {
    if (emptyStateOverlay) emptyStateOverlay.style.display = 'none';
  }

  currentRoomData = data.room_data || (data.id ? data : currentRoomData);
  currentAssets = data.assets || [];
  mapStore.setRoom({ room_data: currentRoomData, assets: currentAssets });
  const architecture = data.architecture || data;

  // Clear existing objects & view overlays
  import('./engine.js').then(({ globalTransformer, getOverlayLayer }) => {
    if (globalTransformer) globalTransformer.nodes([]);
    const overlay = getOverlayLayer();
    if (overlay) {
      overlay
        .find('.view-selection-ring, .view-selection-ring-fading, .fp-focus-reticle, .fp-focus-reticle-fading')
        .forEach((n) => n.destroy());
      overlay.batchDraw();
    }
  });
  
  zonesLayer.destroyChildren();
  wallsLayer.destroyChildren();
  furnitureLayer.destroyChildren();

  // 0. Render optional Blueprint Tracing Underlay on backgroundLayer
  loadUnderlay(architecture.underlay || null);

  // 1. Render Floor Zones
  if (architecture.floor_zones) {
    architecture.floor_zones.forEach(zone => {
      const rect = new Konva.Rect({
        x: zone.x,
        y: zone.y,
        width: zone.width,
        height: zone.height,
        fill: zone.fill,
        opacity: zone.opacity,
        id: zone.id,
        name: 'zone',
        perfectDrawEnabled: false, // Performance boost
        listening: false, // No hit graph
        scaleX: zone.scaleX || 1,
        scaleY: zone.scaleY || 1
      });
      rect.setAttr('entityData', { id: zone.id, name: zone.name || 'Zone', fill: zone.fill, opacity: zone.opacity || 0.4, locked: Boolean(zone.locked), layer: 'floor' });
      zonesLayer.add(rect);
    });
  }

  // 2. Render Walls
  if (architecture.walls) {
    architecture.walls.forEach(wall => {
      let strokeColor = '#1e293b';
      let strokeWidth = 10;
      let opacity = 1;
      let dash = [];
      let shadowColor = 'rgba(15, 23, 42, 0.22)';
      let shadowBlur = 10;
      let shadowOffsetX = 2;
      let shadowOffsetY = 3;

      if (wall.wallType === 'interior') {
        strokeColor = '#64748b';
        strokeWidth = 5;
        shadowBlur = 6;
        shadowOffsetX = 1.5;
        shadowOffsetY = 2;
        shadowColor = 'rgba(15, 23, 42, 0.14)';
      } else if (wall.wallType === 'glass') {
        strokeColor = 'rgba(56, 189, 248, 0.95)';
        strokeWidth = 4;
        dash = [10, 6];
        opacity = 0.85;
        shadowColor = 'rgba(56, 189, 248, 0.25)';
        shadowBlur = 5;
        shadowOffsetX = 1;
        shadowOffsetY = 2;
      }

      const line = new Konva.Line({
        points: wall.points,
        stroke: strokeColor,
        strokeWidth: strokeWidth,
        dash: dash,
        lineCap: 'round',
        lineJoin: 'round',
        opacity: opacity,
        id: wall.id,
        name: 'wall',
        perfectDrawEnabled: false,
        listening: false,
        scaleX: wall.scaleX || 1,
        scaleY: wall.scaleY || 1,
        shadowColor: shadowColor,
        shadowBlur: shadowBlur,
        shadowOffsetX: shadowOffsetX,
        shadowOffsetY: shadowOffsetY,
        shadowEnabled: true
      });
      line.setAttr('entityData', { id: wall.id, name: wall.name || 'Wall', wallType: wall.wallType, locked: Boolean(wall.locked), layer: 'architecture' });
      wallsLayer.add(line);
    });
  }

  // 3. Render Doors
  if (architecture.doors) {
    architecture.doors.forEach(door => {
      const rect = new Konva.Rect({
        x: door.x,
        y: door.y,
        width: door.width,
        height: door.height,
        fill: '#8c6b5d',
        id: door.id,
        name: 'door',
        perfectDrawEnabled: false,
        listening: false
      });
      rect.setAttr('entityData', { id: door.id, name: 'Door', layer: 'architecture' });
      wallsLayer.add(rect);
    });
  }

  // 3. Render Furniture (hydrating assigned_hardware with live OCS data)
  if (architecture.furniture) {
    architecture.furniture.forEach(item => {
      const hydratedHardware = hydrateAssignedHardware(item.assigned_hardware || [], currentAssets);
      const fnNode = buildFurnitureNode({
        id: item.id,
        type: item.type || item.layout?.table || 'desk_straight',
        x: item.x !== undefined ? item.x : (item.pos_x || 0),
        y: item.y !== undefined ? item.y : (item.pos_y || 0),
        rotation: item.rotation !== undefined ? item.rotation : (item.layout?.rotation || 0),
        name: item.name || 'Furniture',
        assigned_hardware: hydratedHardware,
        layout: item.layout || null,
        locked: Boolean(item.locked),
        scaleX: item.scaleX || 1,
        scaleY: item.scaleY || 1
      });
      if (fnNode) {
        furnitureLayer.add(fnNode);
        
        // If this furniture has a layout with device/chair skins, render them
        const entityData = fnNode.getAttr('entityData');
        if (entityData.layout && (entityData.layout.device !== 'none' || entityData.layout.chair !== 'none')) {
          renderAssetContent(fnNode, entityData, skinManager);
        }
      }
    });
  }



  requestRender();
  
  if (isInitial) {
    animateMapEntrance();
  }
  
  import('./explorer.js').then(({ refreshExplorer }) => {
    refreshExplorer();
  });
}

export function renderAssetContent(group, asset, skinManager) {
  group.destroyChildren();

  let th = 40; // Default bounding box height for labels
  const groupRot = group.rotation?.() || 0;

  if (asset.layout) {
    // Measure table height first so chair/device offsets stay accurate
    const hasTable = asset.layout.table && asset.layout.table !== 'none';
    const tableImgData = hasTable ? skinManager.getImage(asset.layout.table) : null;
    if (tableImgData) {
      th = Math.max(th, tableImgData.height);
    }

    // Determine offsets based on table type
    let cx = 0, cy = 0, cr = 180; // Chairs face UP by being rotated 180 (backrest is at the top of SVG)
    let dx = 0, dy = 0, dr = 0;

    if (asset.layout.table === 'desk_straight' || asset.layout.table === 'desk_small') {
      cy = th / 2 + 15; // pushed further down
      dy = -15;
    } else if (asset.layout.table === 'desk_l') {
      // Inner corner of L-desk is top-left
      // Person sits South-East of inner corner, facing North-West
      cx = 35; 
      cy = 35; 
      cr = 135; // 180 - 45 = 135 (faces North-West)
      dx = -25; 
      dy = -25;
      dr = -45; // Device faces South-East
    } else if (asset.layout.table === 'desk_round') {
      cy = 55; // chair pulled further out
      dy = -15;
    } else if (asset.layout.table === 'rack_cabinet') {
      cy = th / 2 + 15;
      dy = 0;
    }

    // Override with explicit coordinates if present
    if (asset.layout.chair_x !== undefined) cx = asset.layout.chair_x;
    if (asset.layout.chair_y !== undefined) cy = asset.layout.chair_y;
    if (asset.layout.chair_r !== undefined) cr = asset.layout.chair_r;
    
    if (asset.layout.device_x !== undefined) dx = asset.layout.device_x;
    if (asset.layout.device_y !== undefined) dy = asset.layout.device_y;
    if (asset.layout.device_r !== undefined) dr = asset.layout.device_r;

    // 1. Render Chair Layer FIRST (beneath desk so chair tucks cleanly under table with zero shadow bleed)
    if (asset.layout.chair && asset.layout.chair !== 'none') {
      const imgData = skinManager.getImage(asset.layout.chair);
      if (imgData) {
        const chairType = asset.layout.chair;
        const chairHeight = ASSET_HEIGHT_CM[chairType] ?? 50;
        const chairNode = new Konva.Image({
          image: imgData.image,
          width: imgData.width,
          height: imgData.height,
          perfectDrawEnabled: false,
          ...getShadowProps(chairHeight, groupRot + cr)
        });
        chairNode.setAttr('shadowHeightCm', chairHeight);
        const chairGroup = new Konva.Group({ x: cx, y: cy, rotation: cr });
        chairNode.position({ x: -imgData.width / 2, y: -imgData.height / 2 });
        chairGroup.add(chairNode);
        group.add(chairGroup);
      }
    }

    // 2. Render Table Layer (over chair base, casting crisp grounded floor shadow)
    if (tableImgData) {
      const tableType = asset.layout.table || asset.type || 'desk_straight';
      const tableHeight = ASSET_HEIGHT_CM[tableType] ?? DEFAULT_HEIGHT_CM;
      const tableNode = new Konva.Image({
        image: tableImgData.image,
        width: tableImgData.width,
        height: tableImgData.height,
        x: -tableImgData.width / 2,
        y: -tableImgData.height / 2,
        perfectDrawEnabled: false,
        ...getShadowProps(tableHeight, groupRot)
      });
      tableNode.setAttr('shadowHeightCm', tableHeight);
      group.add(tableNode);
    }

    // 3. Render Device Layer ON TOP with tight tabletop contact shadow (no hovering)
    if (asset.layout.device && asset.layout.device !== 'none') {
      const imgData = skinManager.getImage(asset.layout.device);
      if (imgData) {
        const deviceNode = new Konva.Image({
          image: imgData.image,
          width: imgData.width,
          height: imgData.height,
          perfectDrawEnabled: false,
          ...getSurfaceShadowProps(groupRot + dr)
        });
        deviceNode.setAttr('shadowMode', 'surface');
        const deviceGroup = new Konva.Group({ x: dx, y: dy, rotation: dr });
        deviceNode.position({ x: -imgData.width / 2, y: -imgData.height / 2 });
        deviceGroup.add(deviceNode);
        group.add(deviceGroup);
      }
    }
  } else if (asset.type) {
    // Simple furniture / architectural items (doors, windows, empty desks, plants) without a composite layout
    const imgData = skinManager.getImage(asset.type);
    if (imgData) {
      const itemHeight = ASSET_HEIGHT_CM[asset.type] ?? DEFAULT_HEIGHT_CM;
      const isOpening = asset.type === 'door' || asset.type === 'window';
      const simpleNode = new Konva.Image({
        image: imgData.image,
        width: imgData.width,
        height: imgData.height,
        x: -imgData.width / 2,
        y: asset.type === 'door' ? -(imgData.height - 5) : -imgData.height / 2,
        perfectDrawEnabled: false,
        ...(isOpening ? {} : getShadowProps(itemHeight, groupRot)),
      });
      if (!isOpening) {
        simpleNode.setAttr('shadowHeightCm', itemHeight);
      }
      group.add(simpleNode);
    }
  }

  // Fallback
  if (group.getChildren().length === 0) {
    const fallback = new Konva.Circle({
      radius: 20, fill: '#e2e8f0', stroke: '#a0aec0', strokeWidth: 2, perfectDrawEnabled: false
    });
    group.add(fallback);
  }

  // Only add labels and tooltips if there is assigned IT hardware
  const firstHw = (asset.assigned_hardware && asset.assigned_hardware.length > 0) ? asset.assigned_hardware[0] : null;
  if (firstHw) {
    const filters = mapStore.getViewFilters();
    const textLines = buildAssetLabelLines(asset.assigned_hardware, filters);

    if (textLines.length > 0) {
      const textContent = textLines.join('\n');
      const parentRot = group.rotation() || 0;
      const stageScale = getStage()?.scaleX() || 1;
      const initialLabelScale = computeAdaptiveLabelScale(stageScale);

      const labelGroup = new Konva.Group({
        rotation: -parentRot,
        scaleX: initialLabelScale,
        scaleY: initialLabelScale,
        name: 'asset-label-group',
        listening: false,
      });

      const dotSpace = 18;
      const padX = 8;
      const padY = 6;

      const label = new Konva.Text({
        text: textContent,
        fontSize: 11,
        fontStyle: '600',
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        fill: '#1e293b',
        align: 'left',
        lineHeight: 1.35,
        perfectDrawEnabled: false,
        listening: false,
      });

      const contentW = Math.ceil(label.width());
      const contentH = Math.ceil(label.height());
      const labelWidth = Math.max(92, dotSpace + contentW + padX * 2);
      const labelHeight = contentH + padY * 2;

      label.x(-labelWidth / 2 + dotSpace + padX / 2);
      label.y(-labelHeight / 2 + padY);

      const labelBg = new Konva.Rect({
        x: -labelWidth / 2,
        y: -labelHeight / 2,
        width: labelWidth,
        height: labelHeight,
        fill: 'rgba(255, 255, 255, 0.96)',
        stroke: 'rgba(15, 23, 42, 0.16)',
        strokeWidth: 1,
        cornerRadius: 6,
        shadowColor: 'rgba(15, 23, 42, 0.25)',
        shadowBlur: 8,
        shadowOffsetY: 2,
        perfectDrawEnabled: false,
        listening: false,
      });
      labelGroup.add(labelBg);
      labelGroup.add(label);

      const firstHealth = computeInventoryHealth(firstHw.last_come);
      const dot = new Konva.Circle({
        radius: 3.5,
        fill: firstHealth.color,
        x: -labelWidth / 2 + 11,
        y: 0,
        perfectDrawEnabled: false,
        listening: false,
      });
      labelGroup.add(dot);

      group.add(labelGroup);
    }

    // Hover Insights (Tooltip) — always bind, even without label filters
    const primaryHealth = computeInventoryHealth(firstHw.last_come);

    group.listening(true);
    group.off('mouseenter.tooltip mousemove.tooltip mouseleave.tooltip');

    const placeTooltip = (evt) => {
      const tooltip = document.getElementById('asset-tooltip');
      if (!tooltip || !evt) return;
      const rect = tooltip.getBoundingClientRect();
      const { left, top } = computeTooltipPosition(
        evt.clientX,
        evt.clientY,
        rect.width || 244,
        rect.height || 160,
        window.innerWidth,
        window.innerHeight,
        14
      );
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    };

    group.on('mouseenter.tooltip', (e) => {
      const layoutEl = document.getElementById('main-layout');
      if (mapStore.isEditMode() || (layoutEl && layoutEl.classList.contains('is-editing'))) return;

      document.body.style.cursor = 'pointer';
      const tooltip = document.getElementById('asset-tooltip');
      if (!tooltip) return;

      let hwRows = '';
      asset.assigned_hardware.forEach((hw, idx) => {
        const ip = escapeHtml(hw.ip || '—');
        const mac = escapeHtml(hw.mac || '—');
        const user = escapeHtml(hw.username || hw.user || hw.assignee || '—');
        const health = computeInventoryHealth(hw.last_come);
        const divider = idx > 0 ? 'border-top:1px solid rgba(255,255,255,0.1);padding-top:8px;margin-top:4px;' : '';
        hwRows += `
          <div class="fp-tooltip__row" style="${divider}">
            <span class="fp-tooltip__label" style="display:flex;align-items:center;gap:5px;color:#f8fafc;font-weight:600;">
              <span style="width:6px;height:6px;border-radius:50%;background:${health.color};display:inline-block;"></span>
              ${escapeHtml(hw.hardware_name || 'Unknown')}
            </span>
            <span class="fp-tooltip__value">${ip}</span>
          </div>
          <div class="fp-tooltip__row"><span class="fp-tooltip__label">MAC</span><span class="fp-tooltip__value">${mac}</span></div>
          <div class="fp-tooltip__row"><span class="fp-tooltip__label">User</span><span class="fp-tooltip__value">${user}</span></div>
          <div class="fp-tooltip__row"><span class="fp-tooltip__label">Last Contact</span><span class="fp-tooltip__value" style="color:${health.color};">${escapeHtml(health.label)} · ${escapeHtml(health.relativeTime)}</span></div>
        `;
      });

      tooltip.innerHTML = `
        <div class="fp-tooltip__header">
          <div class="fp-tooltip__title">
            <span style="width:8px;height:8px;border-radius:50%;background:${primaryHealth.color};box-shadow:0 0 8px ${primaryHealth.color}80;flex-shrink:0;"></span>
            <span>${escapeHtml(firstHw.hardware_name || 'Unknown')}</span>
          </div>
          <div class="fp-tooltip__subtitle">${escapeHtml(primaryHealth.label)} · ${asset.assigned_hardware.length} device(s) assigned</div>
        </div>
        <div class="fp-tooltip__body">
          ${hwRows}
        </div>
      `;

      // Position immediately BEFORE revealing so it never jumps from a stale corner
      placeTooltip(e.evt);
      tooltip.classList.add('visible');
    });

    group.on('mousemove.tooltip', (e) => {
      const tooltip = document.getElementById('asset-tooltip');
      if (tooltip && tooltip.classList.contains('visible')) {
        placeTooltip(e.evt);
      }
    });

    group.on('mouseleave.tooltip', () => {
      document.body.style.cursor = 'default';
      const tooltip = document.getElementById('asset-tooltip');
      if (tooltip) tooltip.classList.remove('visible');
    });
  }
}

export function forceRenderLabels() {
  if (!furnitureLayer) return;

  furnitureLayer.getChildren().forEach((group) => {
    const data = group.getAttr('entityData');
    if (!data) return;
    const hasHardware = Array.isArray(data.assigned_hardware) && data.assigned_hardware.length > 0;
    const hasExistingLabel = Boolean(group.findOne?.('.asset-label-group'));
    if (!hasHardware && !hasExistingLabel) return;

    group.clearCache();
    renderAssetContent(group, data, skinManager);
  });
  syncAdaptiveLabels();
  furnitureLayer.getLayer().batchDraw();
}
