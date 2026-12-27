/**
 * history.js — Immutable Undo/Redo HistoryStack & Konva map state serialization.
 *
 * Always preserves full room metadata (`room_data`) and mapped IT `assets`
 * alongside `architecture` layers so Undo/Redo and Edit-Cancel never lose
 * room context or hardware assignments.
 */
import { getLayerFloor, getLayerArchitecture, getLayerFurniture } from './engine.js';
import { emit } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { getUnderlayState } from './tools/underlay.js';

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export class HistoryStack {
  constructor(maxSize = 50) {
    this.maxSize = Math.max(1, maxSize);
    this.stack = [];
    this.index = -1;
    this.savedIndex = 0;
  }

  reset(initialState) {
    this.stack = [deepClone(initialState)];
    this.index = 0;
    this.savedIndex = 0;
  }

  push(state) {
    if (this.index < this.stack.length - 1) {
      this.stack = this.stack.slice(0, this.index + 1);
      if (this.savedIndex > this.index) {
        this.savedIndex = -1;
      }
    }

    this.stack.push(deepClone(state));
    if (this.stack.length > this.maxSize) {
      const overflow = this.stack.length - this.maxSize;
      this.stack.splice(0, overflow);
      this.savedIndex = this.savedIndex >= overflow ? this.savedIndex - overflow : -1;
    }

    this.index = this.stack.length - 1;
  }

  canUndo() {
    return this.index > 0;
  }

  canRedo() {
    return this.index >= 0 && this.index < this.stack.length - 1;
  }

  undo() {
    if (!this.canUndo()) return null;
    this.index--;
    return deepClone(this.stack[this.index]);
  }

  redo() {
    if (!this.canRedo()) return null;
    this.index++;
    return deepClone(this.stack[this.index]);
  }

  current() {
    if (this.index < 0 || this.index >= this.stack.length) return null;
    return deepClone(this.stack[this.index]);
  }

  markSaved() {
    this.savedIndex = this.index;
  }

  isDirty() {
    return this.index !== this.savedIndex;
  }

  size() {
    return this.stack.length;
  }
}

const history = new HistoryStack(50);
let isRestoring = false;

function emitHistoryState() {
  emit(EVENTS.HISTORY_CHANGED, {
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
  });
}

export function getHistoryCapabilities() {
  return {
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
  };
}

export function initHistory() {
  history.reset(serializeMapState());
  mapStore.setDirty(false);
  emitHistoryState();
}

export function commitHistory() {
  if (isRestoring) return;
  history.push(serializeMapState());
  mapStore.setDirty(history.isDirty());
  emitHistoryState();
}

export function undo() {
  const prev = history.undo();
  if (prev) {
    restoreState(prev);
    mapStore.setDirty(history.isDirty());
    emitHistoryState();
  }
}

export function redo() {
  const next = history.redo();
  if (next) {
    restoreState(next);
    mapStore.setDirty(history.isDirty());
    emitHistoryState();
  }
}

export function resetHistory(state) {
  history.reset(state);
  mapStore.setDirty(false);
  emitHistoryState();
}

export function markHistorySaved() {
  history.markSaved();
  mapStore.setDirty(false);
  emitHistoryState();
}

export function serializeMapState() {
  const getNodesData = (layer) => {
    if (!layer) return [];
    return layer.getChildren().map((node) => {
      let data;

      if (node.getAttr('assetData')) {
        data = deepClone(node.getAttr('assetData') || {});
        data.pos_x = node.x();
        data.pos_y = node.y();
        if (data.layout) {
          data.layout.rotation = node.rotation();
        } else {
          data.rotation = node.rotation();
        }
      } else {
        data = deepClone(node.getAttr('entityData') || {});
        data.x = node.x();
        data.y = node.y();
        data.rotation = node.rotation();
      }

      data.scaleX = node.scaleX();
      data.scaleY = node.scaleY();

      if (node.getClassName() === 'Rect') {
        data.width = node.width();
        data.height = node.height();
      } else if (node.getClassName() === 'Line') {
        data.points = node.points();
      }

      return data;
    });
  };

  const floor_zones = getNodesData(getLayerFloor());
  const walls = getNodesData(getLayerArchitecture());
  const furniture = getNodesData(getLayerFurniture());

  const roomData = mapStore.getRoomData();
  const assets = [];
  for (const item of furniture) {
    if (Array.isArray(item.assigned_hardware)) {
      for (const hw of item.assigned_hardware) {
        if (hw && hw.hardware_id) {
          assets.push({
            ...hw,
            pos_x: item.x,
            pos_y: item.y,
            rotation: item.rotation || 0,
          });
        }
      }
    }
  }

  const underlay = getUnderlayState();

  return {
    room_data: roomData ? deepClone(roomData) : null,
    architecture: {
      floor_zones,
      walls,
      doors: [],
      furniture,
      ...(underlay ? { underlay } : {}),
    },
    floor_zones,
    walls,
    doors: [],
    furniture,
    underlay,
    assets: assets.length > 0 ? assets : deepClone(mapStore.getAssets()),
  };
}

let restoreSeq = 0;

function restoreState(state) {
  const seq = ++restoreSeq;
  isRestoring = true;
  const isEditing = mapStore.isEditMode();

  import('./renderer.js')
    .then(async ({ loadMapData }) => {
      if (seq !== restoreSeq) return;
      loadMapData(state, false);

      if (isEditing) {
        const { setEngineEditMode } = await import('./engine.js');
        if (seq === restoreSeq) {
          setEngineEditMode(true);
        }
      }
    })
    .finally(() => {
      if (seq === restoreSeq) {
        isRestoring = false;
      }
    });
}
