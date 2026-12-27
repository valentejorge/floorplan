/**
 * tools/underlay.js — Blueprint Tracing Underlay controller on Konva `backgroundLayer`.
 * Allows IT admins to import a real floorplan PNG/JPG/WebP behind the canvas,
 * adjust opacity & scale, unlock/reposition, toggle visibility, and trace over it cleanly.
 */
import Konva from 'konva';
import { getStage, backgroundLayer, requestRender, zoomFit } from '../engine.js';
import { on } from '../event-bus.js';
import { EVENTS } from '../state/map-store.js';
import { commitHistory } from '../history.js';
import { notify } from '../notify.js';

export const MAX_UNDERLAY_DIMENSION = 2000;
const ALLOWED_MIME_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

let currentUnderlay = null;
let underlayImageNode = null;
let underlayExpanded = false;

/**
 * Pure validator & normalizer for serialized blueprint underlay payloads.
 *
 * @param {any} raw
 * @returns {{src: string, name: string, x: number, y: number, scale: number, opacity: number, visible: boolean, locked: boolean}|null}
 */
export function normalizeUnderlayData(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.src !== 'string') return null;
  const src = raw.src.trim();
  if (!ALLOWED_MIME_REGEX.test(src)) return null;

  const scale = Number.isFinite(Number(raw.scale)) ? Number(raw.scale) : 1;
  const opacity = Number.isFinite(Number(raw.opacity)) ? Number(raw.opacity) : 0.35;

  return {
    src,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 120) : 'Blueprint',
    x: Number.isFinite(Number(raw.x)) ? Number(raw.x) : 0,
    y: Number.isFinite(Number(raw.y)) ? Number(raw.y) : 0,
    scale: Math.max(0.1, Math.min(5, scale)),
    opacity: Math.max(0.05, Math.min(1, opacity)),
    visible: raw.visible !== undefined ? Boolean(raw.visible) : true,
    locked: raw.locked !== undefined ? Boolean(raw.locked) : true,
  };
}

/**
 * Computes scaled target dimensions so large blueprint photos stay crisp yet lightweight.
 */
export function computeUnderlayTargetSize(width, height, maxDim = MAX_UNDERLAY_DIMENSION) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  if (w <= maxDim && h <= maxDim) {
    return { width: Math.round(w), height: Math.round(h) };
  }
  const ratio = maxDim / Math.max(w, h);
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
  };
}

/**
 * Returns a clean serializable copy of the active blueprint underlay, or null.
 */
export function getUnderlayState() {
  if (!currentUnderlay) return null;
  return { ...currentUnderlay };
}

/**
 * Clears the underlay image from `backgroundLayer` and resets state.
 */
export function clearUnderlay(commit = false) {
  currentUnderlay = null;
  underlayExpanded = false;
  if (underlayImageNode) {
    underlayImageNode.destroy();
    underlayImageNode = null;
  }
  if (backgroundLayer) {
    backgroundLayer.destroyChildren();
    backgroundLayer.listening(false);
    backgroundLayer.batchDraw();
  }
  syncUnderlayUi();
  if (commit) commitHistory();
}

function applyUnderlayPropsToNode() {
  if (!underlayImageNode || !currentUnderlay || !backgroundLayer) return;

  const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));
  const canDrag = isEditing && !currentUnderlay.locked && currentUnderlay.visible;

  underlayImageNode.position({ x: currentUnderlay.x, y: currentUnderlay.y });
  underlayImageNode.scale({ x: currentUnderlay.scale, y: currentUnderlay.scale });
  underlayImageNode.opacity(currentUnderlay.opacity);
  underlayImageNode.visible(currentUnderlay.visible);
  underlayImageNode.draggable(canDrag);
  underlayImageNode.listening(canDrag);

  backgroundLayer.listening(canDrag);
  backgroundLayer.batchDraw();
}

/**
 * Expands or collapses the Opacity & Scale disclosure section inside the Layers Blueprint card.
 */
export function setUnderlayExpanded(expanded) {
  underlayExpanded = Boolean(expanded);
  syncUnderlayUi();
}

/**
 * Loads a blueprint underlay onto `backgroundLayer` (called on room load, Undo/Redo, or Upload).
 */
export function loadUnderlay(rawData, { fitIfEmpty = false, expandControls = false } = {}) {
  const normalized = normalizeUnderlayData(rawData);
  if (!normalized) {
    clearUnderlay(false);
    return;
  }

  const isSameSrc = Boolean(currentUnderlay && currentUnderlay.src === normalized.src);
  currentUnderlay = normalized;
  if (expandControls) {
    underlayExpanded = true;
  } else if (!isSameSrc) {
    underlayExpanded = false;
  }
  syncUnderlayUi();

  if (!backgroundLayer) return;

  const img = new window.Image();
  img.onload = () => {
    // Guard against stale async load if room switched before decode finished
    if (!currentUnderlay || currentUnderlay.src !== normalized.src) return;

    backgroundLayer.destroyChildren();
    underlayImageNode = new Konva.Image({
      image: img,
      x: currentUnderlay.x,
      y: currentUnderlay.y,
      scaleX: currentUnderlay.scale,
      scaleY: currentUnderlay.scale,
      opacity: currentUnderlay.opacity,
      visible: currentUnderlay.visible,
      name: 'blueprint_underlay',
      perfectDrawEnabled: false,
    });

    underlayImageNode.on('mouseenter', () => {
      if (underlayImageNode.draggable()) document.body.style.cursor = 'move';
    });
    underlayImageNode.on('mouseleave', () => {
      if (underlayImageNode.draggable()) document.body.style.cursor = 'default';
    });
    underlayImageNode.on('dragend', () => {
      if (!currentUnderlay) return;
      currentUnderlay.x = Math.round(underlayImageNode.x());
      currentUnderlay.y = Math.round(underlayImageNode.y());
      commitHistory();
    });

    backgroundLayer.add(underlayImageNode);
    applyUnderlayPropsToNode();
    requestRender();

    if (fitIfEmpty) {
      zoomFit(true);
    }
  };
  img.onerror = () => {
    notify('Could not decode blueprint image.', 'error');
  };
  img.src = normalized.src;
}

/**
 * Syncs the Blueprint Underlay UI controls inside the Layers tab with `currentUnderlay`.
 */
export function syncUnderlayUi() {
  const emptyWrap = document.getElementById('underlay-empty-state');
  const activeWrap = document.getElementById('underlay-controls');
  const slidersWrap = document.getElementById('underlay-sliders');
  const btnExpand = document.getElementById('btn-underlay-expand');
  const nameEl = document.getElementById('underlay-file-name');
  const opacityInput = document.getElementById('underlay-opacity');
  const opacityVal = document.getElementById('underlay-opacity-val');
  const scaleInput = document.getElementById('underlay-scale');
  const scaleVal = document.getElementById('underlay-scale-val');
  const btnVis = document.getElementById('btn-underlay-visibility');
  const btnLock = document.getElementById('btn-underlay-lock');
  const tabDot = document.getElementById('layers-tab-underlay-dot');

  if (tabDot) {
    tabDot.classList.toggle('is-visible', Boolean(currentUnderlay));
  }

  if (!emptyWrap || !activeWrap) return;

  if (!currentUnderlay) {
    emptyWrap.style.display = 'block';
    activeWrap.style.display = 'none';
    activeWrap.classList.remove('is-expanded');
    if (slidersWrap) slidersWrap.style.display = 'none';
    if (btnExpand) btnExpand.setAttribute('aria-expanded', 'false');
    return;
  }

  emptyWrap.style.display = 'none';
  activeWrap.style.display = 'flex';
  activeWrap.classList.toggle('is-expanded', underlayExpanded);

  if (slidersWrap) {
    slidersWrap.style.display = underlayExpanded ? 'flex' : 'none';
  }
  if (btnExpand) {
    btnExpand.setAttribute('aria-expanded', underlayExpanded ? 'true' : 'false');
    btnExpand.title = underlayExpanded
      ? 'Collapse opacity and scale controls'
      : 'Expand opacity and scale controls';
  }

  if (nameEl) {
    nameEl.textContent = currentUnderlay.name;
    nameEl.title = currentUnderlay.name;
  }

  const opacityPct = Math.round(currentUnderlay.opacity * 100);
  if (opacityInput) opacityInput.value = String(opacityPct);
  if (opacityVal) opacityVal.textContent = `${opacityPct}%`;

  const scalePct = Math.round(currentUnderlay.scale * 100);
  if (scaleInput) scaleInput.value = String(scalePct);
  if (scaleVal) scaleVal.textContent = `${scalePct}%`;

  if (btnVis) {
    btnVis.classList.toggle('is-active', currentUnderlay.visible);
    btnVis.title = currentUnderlay.visible ? 'Hide Blueprint' : 'Show Blueprint';
    btnVis.setAttribute('aria-pressed', currentUnderlay.visible ? 'true' : 'false');
  }

  if (btnLock) {
    btnLock.classList.toggle('is-locked', currentUnderlay.locked);
    btnLock.title = currentUnderlay.locked
      ? 'Unlock to reposition blueprint on canvas'
      : 'Lock blueprint position';
    btnLock.setAttribute('aria-pressed', currentUnderlay.locked ? 'true' : 'false');
  }
}

function readAndCompressImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      reject(new Error('Please select a PNG, JPG, or WebP image.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const img = new window.Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const target = computeUnderlayTargetSize(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const canvas = document.createElement('canvas');
        canvas.width = target.width;
        canvas.height = target.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ src: rawDataUrl, width: target.width, height: target.height });
          return;
        }
        ctx.drawImage(img, 0, 0, target.width, target.height);

        // Keep PNG if small or transparent-friendly, otherwise compress neatly as JPEG
        const mime = file.type === 'image/png' && target.width * target.height < 1400 * 1400
          ? 'image/png'
          : 'image/jpeg';
        const compressed = mime === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.84) : canvas.toDataURL('image/png');
        resolve({ src: compressed, width: target.width, height: target.height });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Binds Blueprint Underlay upload, opacity, scale, visibility, lock, and removal controls.
 */
export function bindUnderlayControls() {
  const btnUpload = document.getElementById('btn-underlay-upload');
  const fileInput = document.getElementById('underlay-file-input');
  const btnExpand = document.getElementById('btn-underlay-expand');
  const opacityInput = document.getElementById('underlay-opacity');
  const scaleInput = document.getElementById('underlay-scale');
  const btnVis = document.getElementById('btn-underlay-visibility');
  const btnLock = document.getElementById('btn-underlay-lock');
  const btnRemove = document.getElementById('btn-underlay-remove');

  on(EVENTS.MODE_CHANGED, () => {
    // Re-lock background layer cleanly when leaving Edit Mode
    if (currentUnderlay && !document.getElementById('main-layout')?.classList.contains('is-editing')) {
      currentUnderlay.locked = true;
    }
    applyUnderlayPropsToNode();
    syncUnderlayUi();
  });

  btnUpload?.addEventListener('click', () => fileInput?.click());

  btnExpand?.addEventListener('click', () => {
    if (!currentUnderlay) return;
    underlayExpanded = !underlayExpanded;
    syncUnderlayUi();
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { src } = await readAndCompressImageFile(file);
      const stage = getStage();
      // Place top-left near current visible world origin
      const x = stage ? Math.round((80 - stage.x()) / (stage.scaleX() || 1)) : 0;
      const y = stage ? Math.round((80 - stage.y()) / (stage.scaleX() || 1)) : 0;

      loadUnderlay(
        {
          src,
          name: file.name,
          x,
          y,
          scale: 1,
          opacity: 0.35,
          visible: true,
          locked: true,
        },
        { fitIfEmpty: true, expandControls: true }
      );
      commitHistory();
      notify(`Blueprint "${file.name}" loaded for tracing. Unlock it to reposition.`, 'success');
    } catch (err) {
      notify(err.message || 'Could not load blueprint image.', 'error');
    } finally {
      fileInput.value = '';
    }
  });

  opacityInput?.addEventListener('input', (e) => {
    if (!currentUnderlay) return;
    const pct = parseInt(e.target.value, 10);
    currentUnderlay.opacity = Math.max(0.05, Math.min(1, pct / 100));
    applyUnderlayPropsToNode();
    syncUnderlayUi();
  });
  opacityInput?.addEventListener('change', () => {
    if (currentUnderlay) commitHistory();
  });

  scaleInput?.addEventListener('input', (e) => {
    if (!currentUnderlay) return;
    const pct = parseInt(e.target.value, 10);
    currentUnderlay.scale = Math.max(0.1, Math.min(5, pct / 100));
    applyUnderlayPropsToNode();
    syncUnderlayUi();
  });
  scaleInput?.addEventListener('change', () => {
    if (currentUnderlay) commitHistory();
  });

  btnVis?.addEventListener('click', () => {
    if (!currentUnderlay) return;
    currentUnderlay.visible = !currentUnderlay.visible;
    applyUnderlayPropsToNode();
    syncUnderlayUi();
    commitHistory();
  });

  btnLock?.addEventListener('click', () => {
    if (!currentUnderlay) return;
    currentUnderlay.locked = !currentUnderlay.locked;
    applyUnderlayPropsToNode();
    syncUnderlayUi();
    notify(
      currentUnderlay.locked
        ? 'Blueprint locked (click-through enabled for drawing).'
        : 'Blueprint unlocked — drag the image on the canvas to align it.',
      'info'
    );
  });

  btnRemove?.addEventListener('click', () => {
    if (!currentUnderlay) return;
    clearUnderlay(true);
    notify('Blueprint underlay removed.', 'info');
  });

  syncUnderlayUi();
}
