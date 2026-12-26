/**
 * toolbar.js — Tool button switching, shortcut sync, Grid Snap toggle, Undo/Redo, and style pickers.
 */
import { setActiveTool, setFloorColor, setWallType, setActiveFurnitureType } from './tools.js';
import { undo, redo, getHistoryCapabilities } from './history.js';
import { refreshExplorer } from './explorer.js';
import { on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { closeModal } from './modal.js';
import { notify } from './notify.js';

export function bindToolbar() {
  const buttons = document.querySelectorAll('.fp-tool-btn[data-tool]');
  const btnSnap = document.getElementById('btn-toggle-snap');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');

  const getPanels = () => ({
    furniture: document.getElementById('furniture-catalog-panel'),
    assets: document.getElementById('assets-catalog-panel'),
    floor: document.getElementById('floor-catalog-panel') || document.getElementById('floor-color-picker'),
    wall: document.getElementById('wall-catalog-panel') || document.getElementById('wall-type-picker'),
  });

  const syncToolbarVisuals = (tool) => {
    buttons.forEach((b) => {
      const active = b.dataset.tool === tool;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const titleEl = document.getElementById('right-panel-title');
    const isEditing = document.getElementById('main-layout')?.classList.contains('is-editing');
    const panels = getPanels();

    ['furniture', 'floor', 'wall', 'assets'].forEach((k) => {
      if (panels[k]) panels[k].style.display = 'none';
    });

    if (panels[tool]) {
      panels[tool].style.display = 'flex';
    } else if (titleEl) {
      titleEl.textContent = isEditing ? 'Layers' : 'Hosts';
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

  // Keep toolbar UI in sync regardless of whether tool/history/snap changed via click or keyboard
  on(EVENTS.TOOL_CHANGED, syncToolbarVisuals);
  on(EVENTS.HISTORY_CHANGED, syncHistoryButtons);
  on(EVENTS.SNAP_CHANGED, syncSnapButton);

  syncHistoryButtons(getHistoryCapabilities());
  syncSnapButton({ enabled: mapStore.isGridSnapEnabled() });

  // Close buttons on right-dock overlay panels return cleanly to Select tool
  ['btn-close-floor', 'btn-close-wall', 'btn-close-assets', 'btn-close-furniture'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => {
      setActiveTool('select');
    });
  });

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.tool;
      syncToolbarVisuals(tool);
      setActiveTool(tool);
    });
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

  document.querySelectorAll('.fp-floor-option').forEach((s) => {
    s.addEventListener('click', () => {
      document.querySelectorAll('.fp-floor-option').forEach((x) => x.classList.remove('active'));
      s.classList.add('active');
      setFloorColor(s.dataset.color);
    });
  });

  document.querySelectorAll('.fp-wall-option').forEach((opt) => {
    opt.addEventListener('click', () => {
      document.querySelectorAll('.fp-wall-option').forEach((x) => x.classList.remove('active'));
      opt.classList.add('active');
      setWallType(opt.dataset.type);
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
