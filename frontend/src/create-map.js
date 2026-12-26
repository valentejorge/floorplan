import { api } from './api.js';
import { notify } from './notify.js';
import { closeModal } from './modal.js';
import { emit, on } from './event-bus.js';
import { EVENTS } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import { getMapTree, setMapTree, updateBreadcrumb } from './map-navigator.js';

export async function openCreateMapModal() {
  const modal = document.getElementById('create-map-modal');
  if (!modal) return;

  modal.classList.add('visible');

  if (!getMapTree()) {
    try {
      const json = await api('get_map_tree.php');
      setMapTree(json.data);
    } catch (_err) {
      // Tree load fallback handled below
    }
  }

  const bSel = document.getElementById('create-map-building-sel');
  const fSel = document.getElementById('create-map-floor-sel');
  const bTxt = document.getElementById('create-map-building-txt');
  const fTxt = document.getElementById('create-map-floor-txt');
  const rTxt = document.getElementById('create-map-room-txt');

  if (bSel && getMapTree()?.buildings) {
    let bHtml = '<option value="">+ New</option>';
    getMapTree().buildings.forEach((b) => {
      bHtml += `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`;
    });
    bSel.innerHTML = bHtml;
  }

  if (bTxt) {
    bTxt.value = '';
    bTxt.style.display = 'block';
  }
  if (fTxt) {
    fTxt.value = '';
    fTxt.style.display = 'block';
  }
  if (rTxt) rTxt.value = '';

  if (fSel) {
    fSel.innerHTML = '<option value="">+ New</option>';
    fSel.style.flex = '0 0 25%';
  }
  if (bSel) bSel.style.flex = '0 0 25%';
}

export function bindCreateMap() {
  const modal = document.getElementById('create-map-modal');
  const btnCancel = document.getElementById('btn-cancel-create');
  const btnSubmit = document.getElementById('btn-submit-create');
  const btnCloseHeader = document.getElementById('create-map-close');
  const bSel = document.getElementById('create-map-building-sel');
  const fSel = document.getElementById('create-map-floor-sel');

  if (!modal) return;

  on(EVENTS.CREATE_MAP_OPEN, () => openCreateMapModal());

  const closeAndReopenNav = () => {
    closeModal(modal);
    emit(EVENTS.NAVIGATOR_OPEN, '');
  };

  btnCloseHeader?.addEventListener('click', closeAndReopenNav);
  btnCancel?.addEventListener('click', closeAndReopenNav);

  bSel?.addEventListener('change', () => {
    const bTxt = document.getElementById('create-map-building-txt');
    const fTxt = document.getElementById('create-map-floor-txt');

    if (bSel.value === '') {
      bSel.style.flex = '0 0 25%';
      if (bTxt) bTxt.style.display = 'block';
      if (fSel) {
        fSel.style.flex = '0 0 25%';
        fSel.innerHTML = '<option value="">+ New</option>';
      }
      if (fTxt) fTxt.style.display = 'block';
    } else {
      bSel.style.flex = '1 1 100%';
      if (bTxt) bTxt.style.display = 'none';
      if (fSel) fSel.style.flex = '0 0 25%';
      if (fTxt) fTxt.style.display = 'block';

      const b = getMapTree()?.buildings?.find((x) => String(x.id) === String(bSel.value));
      let fHtml = '<option value="">+ New</option>';
      if (b?.floors) {
        b.floors.forEach((f) => {
          fHtml += `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`;
        });
      }
      if (fSel) fSel.innerHTML = fHtml;
    }
  });

  fSel?.addEventListener('change', () => {
    const fTxt = document.getElementById('create-map-floor-txt');
    if (fSel.value === '') {
      fSel.style.flex = '0 0 25%';
      if (fTxt) fTxt.style.display = 'block';
    } else {
      fSel.style.flex = '1 1 100%';
      if (fTxt) fTxt.style.display = 'none';
    }
  });

  btnSubmit?.addEventListener('click', async () => {
    const bTxt = document.getElementById('create-map-building-txt');
    const fTxt = document.getElementById('create-map-floor-txt');
    const rTxt = document.getElementById('create-map-room-txt');
    const wTxt = document.getElementById('create-map-w');
    const hTxt = document.getElementById('create-map-h');

    const payload = {
      building_id: bSel?.value || '',
      building_name: bTxt?.value.trim() || '',
      floor_id: fSel?.value || '',
      floor_name: fTxt?.value.trim() || '',
      room_name: rTxt?.value.trim() || '',
      width: parseFloat(wTxt?.value) || 1200,
      height: parseFloat(hTxt?.value) || 800,
    };

    if (!payload.room_name) return notify('Map Name is required', 'warning');
    if (!payload.building_id && !payload.building_name) return notify('Building is required', 'warning');
    if (!payload.floor_id && !payload.floor_name) return notify('Floor is required', 'warning');

    btnSubmit.innerText = 'Creating...';
    btnSubmit.disabled = true;

    try {
      const res = await api('create_map.php', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.status === 'success') {
        notify('Map created! Loading...', 'success');
        closeModal(modal);
        setMapTree(null);

        const mapRes = await api(`get_room.php?id=${res.room_id}`);
        if (mapRes.status === 'success') {
          const { loadMapData } = await import('./renderer.js');
          loadMapData(mapRes.data);
          const roomData = mapRes.data.room_data;
          updateBreadcrumb(roomData.building_name, roomData.floor_name, roomData.name);
          document.getElementById('btn-edit-mode')?.click();
        }
      } else {
        notify('Error: ' + (res.error || res.message), 'error');
      }
    } catch (e) {
      console.error(e);
      notify('Failed to create map', 'error');
    } finally {
      btnSubmit.innerText = 'Create';
      btnSubmit.disabled = false;
    }
  });
}
