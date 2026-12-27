/**
 * toolbar.js — Canva-style Edit Mode 4-tab studio dock, minimalist cursor pill,
 * Grid Snap toggle, Undo/Redo sync, and Build/Style actions.
 */
import { setActiveTool, setFloorColor, setWallType, setActiveFurnitureType } from './tools.js';
import { undo, redo, getHistoryCapabilities } from './history.js';
import { refreshExplorer } from './explorer.js';
import { on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { closeModal } from './modal.js';
import { notify } from './notify.js';
import { startCatalogDrag, clearCatalogDrag } from './tools/drag-preview.js';
import { dismissEditInspector } from './panels/properties-panel.js';

let activeEditTab = 'build';
let selectedWallType = 'exterior';
let selectedFloorColor = '#9ab8a0';
let selectedOpeningType = null;

/**
 * Switches the active Canva-style right-dock tab while in Edit Mode.
 *
 * @param {'build'|'furniture'|'assets'|'layers'} tabName
 */
export function setActiveEditTab(tabName) {
  const valid = ['build', 'furniture', 'assets', 'layers'];
  const next = valid.includes(tabName) ? tabName : 'build';
  activeEditTab = next;

  // Switching to any studio tab smoothly slides out the contextual Inspector takeover
  dismissEditInspector();

  const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));

  document.querySelectorAll('#edit-dock-tabs .fp-edit-tab').forEach((btn) => {
    const selected = btn.dataset.tab === next;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
  });

  const panels = {
    build: document.getElementById('build-tab-panel'),
    furniture: document.getElementById('furniture-catalog-panel'),
    assets: document.getElementById('assets-catalog-panel'),
    layers: document.getElementById('layers-tab-panel'),
  };

  Object.entries(panels).forEach(([key, el]) => {
    if (!el) return;
    if (!isEditing) {
      el.style.display = 'none';
      return;
    }
    el.style.display = key === next ? 'flex' : 'none';
  });

  if (isEditing && next === 'layers') {
    refreshExplorer();
  } else if (isEditing && next === 'assets') {
    import('./assets-catalog.js').then(({ loadAndRenderAssetsCatalog }) => {
      loadAndRenderAssetsCatalog(true);
    });
  }
}

export function bindToolbar() {
  const cursorButtons = document.querySelectorAll('.fp-tool-btn[data-tool]');
  const tabButtons = document.querySelectorAll('#edit-dock-tabs .fp-edit-tab');
  const btnSnap = document.getElementById('btn-toggle-snap');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');
  const btnStopDraw = document.getElementById('btn-stop-draw');
  const buildHint = document.getElementById('build-active-hint');
  const buildHintText = document.getElementById('build-active-hint-text');

  const syncBuildOptionHighlights = (tool) => {
    document.querySelectorAll('.fp-wall-option').forEach((opt) => {
      opt.classList.toggle('active', tool === 'wall' && opt.dataset.type === selectedWallType);
    });
    document.querySelectorAll('.fp-floor-option').forEach((opt) => {
      opt.classList.toggle('active', tool === 'floor' && opt.dataset.color === selectedFloorColor);
    });
    document.querySelectorAll('.fp-opening-option').forEach((opt) => {
      opt.classList.toggle(
        'active',
        tool === 'furniture' && Boolean(selectedOpeningType) && opt.dataset.opening === selectedOpeningType
      );
    });
  };

  const syncCursorAndHint = (tool) => {
    cursorButtons.forEach((b) => {
      const active = b.dataset.tool === tool;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (tool !== 'furniture') {
      selectedOpeningType = null;
    }
    syncBuildOptionHighlights(tool);

    const isEditing = Boolean(document.getElementById('main-layout')?.classList.contains('is-editing'));
    if (!isEditing) return;

    // Auto-switch right dock tab when tool is activated via shortcut (W/F/M/A)
    if (tool === 'wall' || tool === 'floor') {
      if (activeEditTab !== 'build') setActiveEditTab('build');
    } else if (tool === 'furniture' && activeEditTab !== 'build') {
      if (activeEditTab !== 'furniture') setActiveEditTab('furniture');
    } else if (tool === 'assets') {
      if (activeEditTab !== 'assets') setActiveEditTab('assets');
    }

    if (buildHint && buildHintText) {
      if (tool === 'wall') {
        buildHintText.textContent = 'Drawing Wall · Click corners (Backspace undoes)';
        buildHint.style.display = 'flex';
      } else if (tool === 'floor') {
        buildHintText.textContent = 'Drawing Floor Zone · Click & drag';
        buildHint.style.display = 'flex';
      } else if (tool === 'furniture' && activeEditTab === 'build') {
        buildHintText.textContent = 'Place Opening · Click near any wall to snap';
        buildHint.style.display = 'flex';
      } else {
        buildHint.style.display = 'none';
      }
    }
  };

  const syncHistoryButtons = ({ canUndo, canRedo }) => {
    if (btnUndo) btnUndo.disabled = !canUndo;
    if (btnRedo) btnRedo.disabled = !canRedo;
  };

  const syncSnapButton = ({ enabled }) => {
    if (!btnSnap) return;
    btnSnap.classList.toggle('active', Boolean(enabled));
    btnSnap.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btnSnap.setAttribute(
      'data-tooltip',
      enabled ? 'Grid Snap: ON (G · hold Alt to bypass)' : 'Grid Snap: OFF (G)'
    );
  };

  const handleModeChange = (isEditing) => {
    if (isEditing) {
      setActiveEditTab('build');
      syncCursorAndHint(mapStore.getActiveTool());
    } else {
      dismissEditInspector();
      ['build-tab-panel', 'furniture-catalog-panel', 'assets-catalog-panel', 'layers-tab-panel'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      if (buildHint) buildHint.style.display = 'none';
    }
  };

  on(EVENTS.TOOL_CHANGED, syncCursorAndHint);
  on(EVENTS.HISTORY_CHANGED, syncHistoryButtons);
  on(EVENTS.SNAP_CHANGED, syncSnapButton);
  on(EVENTS.MODE_CHANGED, handleModeChange);

  syncHistoryButtons(getHistoryCapabilities());
  syncSnapButton({ enabled: mapStore.isGridSnapEnabled() });

  // Canva-style studio tabs
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      setActiveEditTab(tab);
      if (tab === 'layers' || tab === 'assets') {
        setActiveTool('select');
      }
    });
  });

  // Minimalist bottom pill cursor mode buttons (Select / Pan)
  cursorButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.tool;
      setActiveTool(tool);
      syncCursorAndHint(tool);
    });
  });

  btnStopDraw?.addEventListener('click', () => {
    setActiveTool('select');
  });

  btnSnap?.addEventListener('click', () => {
    const enabled = mapStore.toggleGridSnap();
    notify(`Grid snap ${enabled ? 'enabled' : 'disabled'}.`, 'info');
  });

  btnUndo?.addEventListener('click', () => {
    undo();
    refreshExplorer();
  });

  btnRedo?.addEventListener('click', () => {
    redo();
    refreshExplorer();
  });

  // Clicking any Floor style in Build tab activates Floor drawing (clicking active again returns to Select)
  document.querySelectorAll('.fp-floor-option').forEach((s) => {
    s.addEventListener('click', () => {
      const color = s.dataset.color;
      if (mapStore.getActiveTool() === 'floor' && selectedFloorColor === color) {
        setActiveTool('select');
        syncCursorAndHint('select');
        return;
      }
      selectedFloorColor = color;
      setFloorColor(color);
      setActiveTool('floor');
      syncCursorAndHint('floor');
    });
  });

  // Clicking any Wall style in Build tab activates Wall drawing (clicking active again returns to Select)
  document.querySelectorAll('.fp-wall-option').forEach((opt) => {
    opt.addEventListener('click', () => {
      const wallType = opt.dataset.type;
      if (mapStore.getActiveTool() === 'wall' && selectedWallType === wallType) {
        setActiveTool('select');
        syncCursorAndHint('select');
        return;
      }
      selectedWallType = wallType;
      setWallType(wallType);
      setActiveTool('wall');
      syncCursorAndHint('wall');
    });
  });

  // Doors & Windows quick placement / live The Sims drag-to-wall in Build tab
  document.querySelectorAll('.fp-opening-option').forEach((opt) => {
    const type = opt.dataset.opening;
    opt.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('furniture-type', type);
      e.dataTransfer.effectAllowed = 'copy';
      startCatalogDrag({ kind: 'furniture', type }, e.dataTransfer);
    });
    opt.addEventListener('dragend', () => {
      clearCatalogDrag();
    });
    opt.addEventListener('click', () => {
      if (mapStore.getActiveTool() === 'furniture' && selectedOpeningType === type) {
        selectedOpeningType = null;
        setActiveTool('select');
        syncCursorAndHint('select');
        return;
      }
      selectedOpeningType = type;
      setActiveFurnitureType(type);
      setActiveTool('furniture');
      syncCursorAndHint('furniture');
      notify(`Click near any wall (or drag) to snap a ${type}.`, 'info');
    });
  });
}

export function bindLegacyFurnitureModal() {
  const modal = document.getElementById('furniture-modal');
  if (!modal) return;

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal(modal);
  });

  modal.querySelectorAll('.fp-furniture-card').forEach((card) => {
    card.addEventListener('click', () => {
      const type = card.dataset.type;
      closeModal(modal);

      setActiveFurnitureType(type);
      setActiveTool('furniture');

      notify(`Furniture "${type}" selected. Click on canvas to place it.`, 'info');
    });
  });
}
