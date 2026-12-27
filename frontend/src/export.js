/**
 * export.js — Print-ready PNG export composer & topbar popover controller.
 */
import {
  getStage,
  getLayerFloor,
  getLayerArchitecture,
  getLayerFurniture,
  getOverlayLayer,
  getTransformer,
  backgroundLayer,
  gridLayer,
} from './engine.js';
import { mapStore } from './state/map-store.js';
import { notify } from './notify.js';
import { t } from './i18n.js';

export const DEFAULT_EXPORT_OPTIONS = Object.freeze({
  background: 'white',
  includeHeader: true,
  includeLegend: true,
  includeUnderlay: false,
  pixelRatio: 2,
});

/**
 * Normalizes export options safely with defaults.
 *
 * @param {Partial<typeof DEFAULT_EXPORT_OPTIONS>} [raw]
 * @returns {{background: 'white'|'transparent', includeHeader: boolean, includeLegend: boolean, includeUnderlay: boolean, pixelRatio: 2|3}}
 */
export function normalizeExportOptions(raw = {}) {
  const opts = raw && typeof raw === 'object' ? raw : {};
  const background = opts.background === 'transparent' ? 'transparent' : 'white';
  const pixelRatio = Number(opts.pixelRatio) === 3 ? 3 : 2;
  return {
    background,
    includeHeader: opts.includeHeader !== undefined ? Boolean(opts.includeHeader) : DEFAULT_EXPORT_OPTIONS.includeHeader,
    includeLegend: opts.includeLegend !== undefined ? Boolean(opts.includeLegend) : DEFAULT_EXPORT_OPTIONS.includeLegend,
    includeUnderlay: opts.includeUnderlay !== undefined ? Boolean(opts.includeUnderlay) : DEFAULT_EXPORT_OPTIONS.includeUnderlay,
    pixelRatio,
  };
}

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
 * Formats the title line for exported headers from room metadata.
 *
 * @param {{building_name?: string, floor_name?: string, name?: string}|null} roomData
 * @returns {{title: string, subtitle: string}}
 */
export function buildExportHeaderText(roomData) {
  const title = roomData?.name?.trim() || 'Floorplan';
  const locationParts = [roomData?.building_name, roomData?.floor_name]
    .filter((p) => typeof p === 'string' && p.trim() !== '')
    .map((p) => p.trim());
  const subtitle = locationParts.length > 0 ? locationParts.join(' › ') : 'OCS Inventory';
  return { title, subtitle };
}

/**
 * Composes a print-ready canvas wrapping the exported Konva scene with optional
 * white backdrop, room title/date header, and OCS Inventory Health legend.
 *
 * @param {HTMLCanvasElement|{width: number, height: number}} sceneCanvas
 * @param {object|null} roomData
 * @param {Partial<typeof DEFAULT_EXPORT_OPTIONS>} [rawOptions]
 * @param {Date} [now]
 * @returns {{canvas: HTMLCanvasElement, width: number, height: number, headerHeight: number, legendHeight: number}}
 */
export function composeExportCanvas(sceneCanvas, roomData, rawOptions = {}, now = new Date()) {
  const opts = normalizeExportOptions(rawOptions);
  const scale = opts.pixelRatio;
  const headerHeight = opts.includeHeader ? 64 * scale : 0;
  const legendHeight = opts.includeLegend ? 44 * scale : 0;
  const padX = 24 * scale;
  const padY = 20 * scale;

  const sceneW = Math.max(1, Number(sceneCanvas?.width) || 1);
  const sceneH = Math.max(1, Number(sceneCanvas?.height) || 1);

  const minPrintWidth = (opts.includeHeader || opts.includeLegend) ? 620 * scale : 0;
  const totalW = Math.max(sceneW + padX * 2, minPrintWidth);
  const totalH = headerHeight + sceneH + padY * 2 + legendHeight;

  const out = document.createElement('canvas');
  out.width = totalW;
  out.height = totalH;

  const ctx = out.getContext ? out.getContext('2d') : null;
  if (!ctx) {
    return { canvas: out, width: totalW, height: totalH, headerHeight, legendHeight };
  }

  // Backdrop
  if (opts.background === 'white') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, totalW, totalH);
  }

  // Optional Header
  if (opts.includeHeader) {
    const { title, subtitle } = buildExportHeaderText(roomData);
    const dateStr = now.toISOString().slice(0, 10);

    ctx.fillStyle = opts.background === 'white' ? '#f8fafc' : 'rgba(255,255,255,0.92)';
    ctx.fillRect(0, 0, totalW, headerHeight);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    ctx.moveTo(0, headerHeight - 0.5 * scale);
    ctx.lineTo(totalW, headerHeight - 0.5 * scale);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${18 * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(title, padX, 13 * scale);

    ctx.fillStyle = '#64748b';
    ctx.font = `500 ${11 * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(subtitle, padX, 38 * scale);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${11 * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(`Exported ${dateStr}`, totalW - padX, 25 * scale);
  }

  // Draw the Konva floorplan centered horizontally
  const drawX = Math.round((totalW - sceneW) / 2);
  const drawY = headerHeight + padY;
  if (typeof ctx.drawImage === 'function') {
    try {
      ctx.drawImage(sceneCanvas, drawX, drawY);
    } catch {
      // Allow pure layout tests with mock scene objects
    }
  }

  // Optional Inventory Health Legend Footer
  if (opts.includeLegend) {
    const legendTop = totalH - legendHeight;

    ctx.fillStyle = opts.background === 'white' ? '#f8fafc' : 'rgba(255,255,255,0.92)';
    ctx.fillRect(0, legendTop, totalW, legendHeight);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    ctx.moveTo(0, legendTop + 0.5 * scale);
    ctx.lineTo(totalW, legendTop + 0.5 * scale);
    ctx.stroke();

    const items = [
      { color: '#10b981', label: 'Active (<=48h)' },
      { color: '#f59e0b', label: 'Stale (2-14d)' },
      { color: '#ef4444', label: 'Inactive (>14d)' },
    ];

    const centerY = legendTop + legendHeight / 2;
    let cursorX = padX;

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 ${11 * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;

    items.forEach((item) => {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(cursorX + 4 * scale, centerY, 4 * scale, 0, Math.PI * 2);
      ctx.fill();

      cursorX += 13 * scale;
      ctx.fillStyle = '#334155';
      ctx.fillText(item.label, cursorX, centerY);

      const width = ctx.measureText ? ctx.measureText(item.label).width : item.label.length * 7 * scale;
      cursorX += width + 18 * scale;
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 ${10 * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText('OCS Inventory Floorplan', totalW - padX, centerY);
  }

  return { canvas: out, width: totalW, height: totalH, headerHeight, legendHeight };
}

/**
 * Exports the current Konva floorplan scene as a crisp print-ready PNG download.
 *
 * @param {Partial<typeof DEFAULT_EXPORT_OPTIONS>} [rawOptions]
 * @returns {boolean}
 */
export function exportStageToPng(rawOptions = {}) {
  const stage = getStage();
  if (!stage) return false;

  const opts = normalizeExportOptions(rawOptions);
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
  const prevBgVisible = backgroundLayer ? backgroundLayer.visible() : true;
  const overlay = getOverlayLayer();
  const prevOverlayVisible = overlay ? overlay.visible() : true;
  const tr = getTransformer();
  const prevSelected = tr ? tr.nodes() : [];

  if (gridLayer) gridLayer.opacity(0);
  if (backgroundLayer && !opts.includeUnderlay) backgroundLayer.visible(false);
  if (overlay) overlay.visible(false);
  if (tr) tr.nodes([]);

  const padding = 32;
  const cropConfig = {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
    pixelRatio: opts.pixelRatio,
  };

  let dataUrl;
  const needsComposition = opts.background === 'white' || opts.includeHeader || opts.includeLegend;

  if (needsComposition && typeof stage.toCanvas === 'function') {
    const sceneCanvas = stage.toCanvas(cropConfig);
    const composed = composeExportCanvas(sceneCanvas, mapStore.getRoomData(), opts);
    dataUrl = composed.canvas.toDataURL('image/png');
  } else {
    dataUrl = stage.toDataURL({
      ...cropConfig,
      mimeType: 'image/png',
    });
  }

  if (gridLayer) gridLayer.opacity(prevGridOpacity);
  if (backgroundLayer) backgroundLayer.visible(prevBgVisible);
  if (overlay) overlay.visible(prevOverlayVisible);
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

/**
 * Reads current user choices from the Export popover DOM.
 */
export function readExportOptionsFromDom() {
  const bgActive = document.querySelector('#export-bg-group .fp-seg-btn.is-active');
  const scaleActive = document.querySelector('#export-scale-group .fp-seg-btn.is-active');
  const includeHeader = document.getElementById('export-opt-header')?.checked ?? true;
  const includeLegend = document.getElementById('export-opt-legend')?.checked ?? true;
  const includeUnderlay = document.getElementById('export-opt-underlay')?.checked ?? false;

  return normalizeExportOptions({
    background: bgActive?.dataset.value || 'white',
    pixelRatio: Number(scaleActive?.dataset.value || 2),
    includeHeader,
    includeLegend,
    includeUnderlay,
  });
}

/**
 * Binds the topbar Export PNG popover toggle, option pills, and download button.
 */
export function bindExportPopover() {
  const btnExport = document.getElementById('btn-export-png');
  const panel = document.getElementById('export-dropdown');
  const btnRun = document.getElementById('btn-run-export');

  if (!btnExport) return;

  if (!panel) {
    btnExport.addEventListener('click', () => exportStageToPng());
    return;
  }

  const isOpen = () => panel.classList.contains('is-open');

  const setOpen = (open) => {
    panel.classList.toggle('is-open', open);
    panel.style.display = open ? 'block' : 'none';
    btnExport.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      // Close View Filters dropdown so topbar popovers never overlap
      const viewPanel = document.getElementById('view-filters-dropdown');
      const viewBtn = document.getElementById('btn-view-filters');
      if (viewPanel) viewPanel.style.display = 'none';
      viewBtn?.setAttribute('aria-expanded', 'false');
    }
  };

  setOpen(false);

  btnExport.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!isOpen());
  });

  // Segmented pill groups (Background & Quality)
  panel.querySelectorAll('.fp-seg-group').forEach((group) => {
    group.querySelectorAll('.fp-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        group.querySelectorAll('.fp-seg-btn').forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
      });
    });
  });

  btnRun?.addEventListener('click', () => {
    const opts = readExportOptionsFromDom();
    const exported = exportStageToPng(opts);
    if (exported) setOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) {
      setOpen(false);
      btnExport.focus();
    }
  });

  document.addEventListener('click', (e) => {
    if (isOpen() && !panel.contains(e.target) && !btnExport.contains(e.target)) {
      setOpen(false);
    }
  });
}
