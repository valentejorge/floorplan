import { notify } from './notify.js';
import { refreshExplorer, renderHostDetails } from './explorer.js';

export function checkEditMode() {
  return new Promise((resolve) => {
    const layout = document.getElementById('main-layout');
    if (layout && layout.classList.contains('is-editing')) {
      const modal = document.getElementById('confirm-modal');
      const btnCancel = document.getElementById('confirm-modal-cancel');
      const btnOk = document.getElementById('confirm-modal-ok');
      
      if (!modal) return resolve(true);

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
    } else {
      resolve(true);
    }
  });
}

window.checkEditMode = checkEditMode;

export function handleAssetSelect(assetData) {
  const panel = document.getElementById('properties-panel');
  if (!panel) return;
  renderHostDetails(assetData, panel);

  // Update selection in explorer list
  const explorerBody = document.getElementById('explorer-body');
  if (explorerBody) {
    explorerBody.querySelectorAll('.fp-explorer__item').forEach(el => {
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

window.selectAsset = handleAssetSelect;

export function bindModeToggle() {
  const layout = document.getElementById('main-layout');
  const explorerBody = document.getElementById('explorer-body');
  
  const btnEdit = document.getElementById('btn-edit-mode');
  const btnCancel = document.getElementById('btn-cancel-edit');
  const btnSave = document.getElementById('btn-save-edit');

  if (!btnEdit || !btnCancel || !btnSave) return;

  let preEditState = null;

  async function setMode(mode) {
    if (mode === 'edit') {
      import('./history.js').then(({ serializeMapState }) => {
        preEditState = serializeMapState();
      });
      
      layout.classList.add('is-editing');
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
          const { serializeMapState } = await import('./history.js');
          const { currentRoomData } = await import('./renderer.js');
          
          if (!currentRoomData || !currentRoomData.id) {
            throw new Error("No active room loaded to save.");
          }
          
          const state = serializeMapState();
          const { captureThumbnail } = await import('./engine.js');
          const payload = {
            id: currentRoomData.id,
            width: currentRoomData.canvas_width || currentRoomData.width || 1200,
            height: currentRoomData.canvas_height || currentRoomData.height || 800,
            thumbnail: captureThumbnail(),
            architecture: {
              walls: state.walls || [],
              floor_zones: state.floor_zones || [],
              furniture: state.furniture || [],
              doors: state.doors || []
            },
            assets: (state.furniture || []).reduce((acc, f) => {
              if (f.assigned_hardware && f.assigned_hardware.length > 0) {
                f.assigned_hardware.forEach(hw => {
                  acc.push({
                    hardware_id: hw.hardware_id,
                    pos_x: f.x,
                    pos_y: f.y,
                    rotation: f.rotation || 0
                  });
                });
              }
              return acc;
            }, [])
          };

          const apiModule = await import('./api.js');
          const api = apiModule.api || apiModule.default;
          
          const res = await api('save_room.php', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          
          if (res.status === 'success') {
            notify('Changes saved successfully!', 'success');
          } else {
            throw new Error(res.message || 'Unknown backend error');
          }
        } catch (e) {
          console.error(e);
          notify('Error saving changes: ' + e.message, 'error');
        }
      } else if (mode === 'cancel' && preEditState) {
        // Restore map to exactly how it was before clicking Edit
        const { loadMapData } = await import('./renderer.js');
        loadMapData(preEditState, false);
        
        // Reset history to only contain this state
        import('./history.js').then(({ resetHistory }) => {
          resetHistory(preEditState);
        });
        notify('Edit cancelled.', 'success');
      }

      layout.classList.remove('is-editing');
      const panelTitle = document.getElementById('right-panel-title');
      if (panelTitle) panelTitle.textContent = 'Hosts';
      btnEdit.style.display = 'flex';
      btnCancel.style.display = 'none';
      btnSave.style.display = 'none';
      
      const furniturePanel = document.getElementById('furniture-catalog-panel');
      if (furniturePanel) furniturePanel.style.display = 'none';

      // Close layout config modal if open
      const assetEditModal = document.getElementById('asset-edit-modal');
      if (assetEditModal) {
        assetEditModal.classList.remove('visible');
        assetEditModal.style.display = 'none';
      }

      // Clear selection
      import('./explorer.js').then(({ clearSelection }) => clearSelection());
      
      document.querySelectorAll('.fp-tool-btn').forEach(b => b.classList.remove('active'));
      document.querySelector('.fp-tool-btn[data-tool="select"]')?.classList.add('active');
      
      import('./tools.js').then(({ setActiveTool }) => setActiveTool('select'));
      import('./renderer.js').then(({ repopulateAssetsExplorer }) => {
        repopulateAssetsExplorer();
      });
    }
    
    // Animate stage alignment to safe area and zoom fit when entering/exiting edit mode
    const { zoomFit, setEngineEditMode } = await import('./engine.js');
    zoomFit(true);
    setEngineEditMode(mode === 'edit');
  }

  btnEdit.addEventListener('click', () => setMode('edit'));
  btnCancel.addEventListener('click', () => setMode('cancel'));
  btnSave.addEventListener('click', () => setMode('save'));
}
