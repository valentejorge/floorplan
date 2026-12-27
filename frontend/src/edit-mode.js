import { notify } from './notify.js';
import { refreshExplorer, renderHostDetails } from './explorer.js';
import { on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';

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
      const { exitTimeTravel } = await import('./history-modal.js');
      await exitTimeTravel();

      const { serializeMapState, resetHistory } = await import('./history.js');
      preEditState = serializeMapState();
      // Anchor Undo/Redo cleanly to the current room's pre-edit state so Ctrl+Z never jumps to a previous room
      resetHistory(preEditState);

      layout.classList.add('is-editing');
      mapStore.setEditMode(true);
      const panelTitle = document.getElementById('right-panel-title');
      if (panelTitle) panelTitle.textContent = 'Layers';
      btnEdit.style.display = 'none';
      btnCancel.style.display = 'flex';
      btnSave.style.display = 'flex';

      refreshExplorer();
      notify('Edit Mode activated.', 'warning');
    } else {
      if (mode === 'save') {
        try {
          const { serializeMapState, markHistorySaved } = await import('./history.js');
          const { currentRoomData } = await import('./renderer.js');
          const roomData = mapStore.getRoomData() || currentRoomData;

          if (!roomData || !roomData.id) {
            throw new Error('No active room loaded to save.');
          }

          const state = serializeMapState();
          const { captureThumbnailWithMarkers } = await import('./engine.js');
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
            notify('Changes saved successfully!', 'success');
          } else {
            throw new Error(res.error || res.message || 'Unknown backend error');
          }
        } catch (e) {
          console.error(e);
          notify('Error saving changes: ' + e.message, 'error');
          return;
        }
      } else if (mode === 'cancel' && preEditState) {
        const { loadMapData } = await import('./renderer.js');
        loadMapData(preEditState, false);

        const { resetHistory } = await import('./history.js');
        resetHistory(preEditState);
        const { invalidateAssetsCatalog } = await import('./assets-catalog.js');
        invalidateAssetsCatalog();
        notify('Edit cancelled.', 'success');
      }

      mapStore.setEditMode(false);
      layout.classList.remove('is-editing');
      const panelTitle = document.getElementById('right-panel-title');
      if (panelTitle) panelTitle.textContent = 'Hosts';
      btnEdit.style.display = 'flex';
      btnCancel.style.display = 'none';
      btnSave.style.display = 'none';

      const furniturePanel = document.getElementById('furniture-catalog-panel');
      if (furniturePanel) furniturePanel.style.display = 'none';

      const { clearSelection } = await import('./explorer.js');
      clearSelection();

      document.querySelectorAll('.fp-tool-btn').forEach((b) => b.classList.remove('active'));
      document.querySelector('.fp-tool-btn[data-tool="select"]')?.classList.add('active');

      const { setActiveTool } = await import('./tools.js');
      setActiveTool('select');
      const { repopulateAssetsExplorer } = await import('./renderer.js');
      repopulateAssetsExplorer();
    }

    const { zoomFit, setEngineEditMode } = await import('./engine.js');
    zoomFit(true);
    setEngineEditMode(mode === 'edit');
  }

  btnEdit.addEventListener('click', () => setMode('edit'));
  btnCancel.addEventListener('click', () => setMode('cancel'));
  btnSave.addEventListener('click', () => setMode('save'));
}
