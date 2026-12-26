/**
 * state/map-store.js — Centralized Single Source of Truth for Floorplan frontend state.
 *
 * Replaces scattered window.* globals and implicit DOM state with explicit
 * getters, setters, and typed event-bus notifications.
 */
import { emit } from '../event-bus.js';

export const EVENTS = Object.freeze({
  ROOM_LOADED: 'room:loaded',
  MODE_CHANGED: 'mode:changed',
  TOOL_CHANGED: 'tool:changed',
  SELECTION_CHANGED: 'selection:changed',
  FILTERS_CHANGED: 'filters:changed',
  DIRTY_CHANGED: 'dirty:changed',
  HISTORY_CHANGED: 'history:changed',
  SNAP_CHANGED: 'snap:changed',
  TREE_CHANGED: 'tree:changed',
  NAVIGATOR_OPEN: 'navigator:open',
  CREATE_MAP_OPEN: 'create-map:open',
  ROOM_LOAD_REQUESTED: 'room:load-requested',
  ASSET_EDIT_OPEN: 'asset:edit-open',
  ASSET_SELECT: 'asset:select',
});

const FILTER_IDS = ['filter-hostname', 'filter-ip', 'filter-mac', 'filter-user'];
const FILTERS_STORAGE_KEY = 'fpViewFilters';

function defaultFilters() {
  return {
    'filter-hostname': false,
    'filter-ip': false,
    'filter-mac': false,
    'filter-user': false,
  };
}

function createMapStore() {
  let state = {
    roomData: null,
    assets: [],
    mapTree: null,
    editMode: false,
    activeTool: 'select',
    selectedNodeId: null,
    microEditNode: null,
    viewFilters: defaultFilters(),
    dirty: false,
    gridSnapEnabled: true,
    altBypassSnap: false,
  };

  return {
    reset() {
      state = {
        roomData: null,
        assets: [],
        mapTree: null,
        editMode: false,
        activeTool: 'select',
        selectedNodeId: null,
        microEditNode: null,
        viewFilters: defaultFilters(),
        dirty: false,
        gridSnapEnabled: true,
        altBypassSnap: false,
      };
    },

    // ── Room & Assets ───────────────────────────────────────────────
    setRoom(data) {
      state.roomData = data?.room_data ? { ...data.room_data } : (data?.id ? { ...data } : state.roomData);
      state.assets = Array.isArray(data?.assets) ? [...data.assets] : [];
      emit(EVENTS.ROOM_LOADED, { roomData: state.roomData, assets: state.assets });
    },

    getRoomData() {
      return state.roomData;
    },

    getAssets() {
      return state.assets;
    },

    // ── Map Tree ────────────────────────────────────────────────────
    setMapTree(tree) {
      state.mapTree = tree;
      emit(EVENTS.TREE_CHANGED, tree);
    },

    getMapTree() {
      return state.mapTree;
    },

    // ── Edit Mode & Dirty State ─────────────────────────────────────
    setEditMode(isEditing) {
      const next = Boolean(isEditing);
      if (state.editMode !== next) {
        state.editMode = next;
        emit(EVENTS.MODE_CHANGED, next);
      }
    },

    isEditMode() {
      return state.editMode;
    },

    setDirty(isDirty) {
      const next = Boolean(isDirty);
      if (state.dirty !== next) {
        state.dirty = next;
        emit(EVENTS.DIRTY_CHANGED, next);
      }
    },

    isDirty() {
      return state.dirty;
    },

    // ── Grid Snap & Alt Bypass ──────────────────────────────────────
    isGridSnapEnabled() {
      return state.gridSnapEnabled;
    },

    setGridSnapEnabled(enabled) {
      const next = Boolean(enabled);
      if (state.gridSnapEnabled !== next) {
        state.gridSnapEnabled = next;
        emit(EVENTS.SNAP_CHANGED, { enabled: next, effective: next && !state.altBypassSnap });
      }
    },

    toggleGridSnap() {
      this.setGridSnapEnabled(!state.gridSnapEnabled);
      return state.gridSnapEnabled;
    },

    setAltBypassSnap(active) {
      const next = Boolean(active);
      if (state.altBypassSnap !== next) {
        state.altBypassSnap = next;
        emit(EVENTS.SNAP_CHANGED, {
          enabled: state.gridSnapEnabled,
          effective: state.gridSnapEnabled && !next,
        });
      }
    },

    isEffectiveSnapEnabled() {
      return state.gridSnapEnabled && !state.altBypassSnap;
    },

    // ── Active Tool & Selection ─────────────────────────────────────
    setActiveTool(tool) {
      if (state.activeTool !== tool) {
        state.activeTool = tool;
        emit(EVENTS.TOOL_CHANGED, tool);
      }
    },

    getActiveTool() {
      return state.activeTool;
    },

    setSelectedNodeId(nodeId) {
      if (state.selectedNodeId !== nodeId) {
        state.selectedNodeId = nodeId;
        emit(EVENTS.SELECTION_CHANGED, nodeId);
      }
    },

    getSelectedNodeId() {
      return state.selectedNodeId;
    },

    setMicroEditNode(node) {
      state.microEditNode = node || null;
    },

    getMicroEditNode() {
      return state.microEditNode;
    },

    // ── View Filters ────────────────────────────────────────────────
    loadViewFilters() {
      const filters = defaultFilters();
      try {
        const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            for (const id of FILTER_IDS) {
              filters[id] = Boolean(parsed[id]);
            }
          }
        }
      } catch (_err) {
        // Ignore corrupted localStorage values and fall back to defaults
      }
      state.viewFilters = filters;
      return { ...state.viewFilters };
    },

    getViewFilters() {
      return { ...state.viewFilters };
    },

    setViewFilter(id, enabled) {
      if (!FILTER_IDS.includes(id)) return;
      state.viewFilters[id] = Boolean(enabled);
      try {
        localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(state.viewFilters));
      } catch (_err) {
        // Storage quota or restricted mode
      }
      emit(EVENTS.FILTERS_CHANGED, { ...state.viewFilters });
    },

    clearViewFilters() {
      state.viewFilters = defaultFilters();
      try {
        localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(state.viewFilters));
      } catch (_err) {
        // Storage quota or restricted mode
      }
      emit(EVENTS.FILTERS_CHANGED, { ...state.viewFilters });
    },
  };
}

export const mapStore = createMapStore();
export default mapStore;
