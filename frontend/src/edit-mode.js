import { notify } from './notify.js';
import { refreshExplorer, renderHostDetails, clearSelection } from './explorer.js';
import { on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { zoomFit, setEngineEditMode, captureThumbnailWithMarkers } from './engine.js';
import { setActiveTool } from './tools.js';
import { serializeMapState, resetHistory, markHistorySaved } from './history.js';
import { loadMapData, currentRoomData } from './renderer.js';

export function checkEditMode() {
  return new Promise((resolve) => {
    const layout = document.getElementById('main-layout');
    const inEdit = mapStore.isEditMode() || (layout && layout.classList.contains('is-editing'));
    if (!inEdit) return resolve(true);

    // If no unsaved edits exist, exit edit mode cleanly without blocking dialog
    if (!mapStore.isDirty()) {
      document.getElementById('btn-cancel-edit')?.click();
      return resolve(true);
    }

    const modal = document.getElementById('confirm-modal');
    const btnCancel = document.getElementById('confirm-modal-cancel');
    const btnOk = document.getElementById('confirm-modal-ok');

    if (!modal || !btnCancel || !btnOk) return resolve(true);

    modal.classList.add('visible');

    const cleanup = () => {
      modal.classList.remove('visible');
      btnCancel.removeEventListener('click', onCancel);
      btnOk.removeEventListener('click', onOk);
    };

    const onCancel = () => {
      cleanup();
      resolve(false);
    };

    const onOk = () => {
      cleanup();
      document.getElementById('btn-cancel-edit')?.click();
      resolve(true);
    };

    btnCancel.addEventListener('click', onCancel);
    btnOk.addEventListener('click', onOk);
  });
}

export function handleAssetSelect(assetData) {
  const panel = document.getElementById('properties-panel');
  if (!panel) return;
  renderHostDetails(assetData, panel);

  const explorerBody = document.getElementById('explorer-body');
  if (explorerBody) {
    explorerBody.querySelectorAll('.fp-explorer__item').forEach((el) => {
      const hwId = assetData?.hardware_id || assetData?.id;
      if (hwId && String(el.dataset.hwId) === String(hwId)) {
        el.classList.add('selected');
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        el.classList.remove('selected');
      }
    });
  }
}

export function bindModeToggle() {
  const layout = document.getElementById('main-layout');
  const btnEdit = document.getElementById('btn-edit-mode');
  const btnCancel = document.getElementById('btn-cancel-edit');
  const btnSave = document.getElementById('btn-save-edit');
  const unsavedBadge = document.getElementById('unsaved-indicator');

  const syncUnsavedIndicator = () => {
    if (!unsavedBadge) return;
    unsavedBadge.style.display = mapStore.isEditMode() && mapStore.isDirty() ? 'inline-flex' : 'none';
  };

  on(EVENTS.ASSET_SELECT, handleAssetSelect);
  on(EVENTS.DIRTY_CHANGED, syncUnsavedIndicator);
  on(EVENTS.MODE_CHANGED, syncUnsavedIndicator);

  if (!btnEdit || !btnCancel || !btnSave) return;

  let preEditState = null;

  async function setMode(mode) {
    if (mode === 'edit') {
      // Only await Time Travel exit when Time Travel is actually open; otherwise enter
      // Edit Mode 100% synchronously in the click frame for zero-latency GPU animation launch.
      if (layout.classList.contains('is-history')) {
        const { exitTimeTravel } = await import('./history-modal.js');
        await exitTimeTravel();
      }

      preEditState = serializeMapState();
      // Anchor Undo/Redo cleanly to the current room's pre-edit state so Ctrl+Z never jumps to a previous room
      resetHistory(preEditState);

      // Clear any View Mode selection synchronously BEFORE toggling layout so no selection ring tweens during zoomFit
      clearSelection(false);
      layout.classList.add('is-editing');
      mapStore.setEditMode(true);
      const panelTitle = document.getElementById('right-panel-title');
      if (panelTitle) panelTitle.textContent = 'Layers';
      btnEdit.style.display = 'none';
      btnCancel.style.display = 'flex';
      btnSave.style.display = 'flex';

      setEngineEditMode(true);
      zoomFit(true);
      notify('Edit Mode activated.', 'warning');
      return;
    }

    const wasDirtyOnExit = mapStore.isDirty();
    if (mode === 'save') {
      if (!mapStore.isDirty()) {
        notify('No changes to save.', 'info');
      } else {
        try {
          const roomData = mapStore.getRoomData() || currentRoomData;

          if (!roomData || !roomData.id) {
            throw new Error('No active room loaded to save.');
          }

          const state = serializeMapState();
          const { dataUrl: thumbnail, markers: thumbnailMarkers } = captureThumbnailWithMarkers();
          const payload = {
            id: roomData.id,
            width: roomData.canvas_width || roomData.width || 1200,
            height: roomData.canvas_height || roomData.height || 800,
            thumbnail,
            architecture: {
              walls: state.walls || [],
              floor_zones: state.floor_zones || [],
              furniture: state.furniture || [],
              doors: state.doors || [],
              ...(Object.keys(thumbnailMarkers).length > 0 ? { thumbnail_markers: thumbnailMarkers } : {}),
              ...(state.underlay ? { underlay: state.underlay } : {}),
            },
            assets: (state.furniture || []).reduce((acc, f) => {
              if (f.assigned_hardware && f.assigned_hardware.length > 0) {
                f.assigned_hardware.forEach((hw) => {
                  acc.push({
                    hardware_id: hw.hardware_id,
                    pos_x: f.x,
                    pos_y: f.y,
                    rotation: f.rotation || 0,
                  });
                });
              }
              return acc;
            }, []),
          };

          const { api } = await import('./api.js');
          const res = await api('save_room.php', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

          if (res.status === 'success') {
            markHistorySaved();
            const { invalidateAssetsCatalog } = await import('./assets-catalog.js');
            invalidateAssetsCatalog();
            notify(
              res.unchanged ? 'No changes to save.' : 'Changes saved successfully!',
              res.unchanged ? 'info' : 'success'
            );
          } else {
            throw new Error(res.error || res.message || 'Unknown backend error');
          }
        } catch (e) {
          console.error(e);
          notify('Error saving changes: ' + e.message, 'error');
          return;
        }
      }
    } else if (mode === 'cancel' && preEditState) {
      // Only rebuild the Konva stage if actual unsaved edits exist — avoids a 300ms freeze on clean Cancel!
      if (mapStore.isDirty()) {
        loadMapData(preEditState, false);
        resetHistory(preEditState);
        const { invalidateAssetsCatalog } = await import('./assets-catalog.js');
        invalidateAssetsCatalog();
      }
      notify('Edit cancelled.', 'success');
    }

    // All exit DOM & canvas updates happen synchronously in ONE single frame so sidebar + canvas glide together!
    clearSelection(false);
    mapStore.setEditMode(false);
    layout.classList.remove('is-editing');
    const panelTitle = document.getElementById('right-panel-title');
    if (panelTitle) panelTitle.textContent = 'Hosts';
    btnEdit.style.display = 'flex';
    btnCancel.style.display = 'none';
    btnSave.style.display = 'none';

    const furniturePanel = document.getElementById('furniture-catalog-panel');
    if (furniturePanel) furniturePanel.style.display = 'none';

    document.querySelectorAll('.fp-tool-btn').forEach((b) => b.classList.remove('active'));
    document.querySelector('.fp-tool-btn[data-tool="select"]')?.classList.add('active');

    setActiveTool('select');
    const explorerBodyEl = document.getElementById('explorer-body');
    if (wasDirtyOnExit || !explorerBodyEl || explorerBodyEl.childElementCount === 0) {
      refreshExplorer();
    }
    setEngineEditMode(false);
    zoomFit(true);
  }

  btnEdit.addEventListener('click', () => setMode('edit'));
  btnCancel.addEventListener('click', () => setMode('cancel'));
  btnSave.addEventListener('click', () => setMode('save'));
}
