/**
 * map-navigator.js — Map tree state, breadcrumb, room loading, and Navigator controller.
 */
import { api } from './api.js';
import { notify } from './notify.js';
import { closeModal } from './modal.js';
import { checkEditMode } from './edit-mode.js';
import { emit, on } from './event-bus.js';
import { mapStore, EVENTS } from './state/map-store.js';
import { escapeHtml } from './utils/dom.js';
import { persistActiveRoomId } from './utils/room-persistence.js';
import { moveItemInArray, resolvePreselectedFloorId } from './navigator/tree-helpers.js';
import { openLocationPropertiesModal } from './navigator/properties-modal.js';
import { renderSidebarView, renderGridView } from './navigator/navigator-view.js';

let currentMapTree = null;
let renderNavigatorSidebar = () => {};

export function getMapTree() {
  return currentMapTree;
}

export function setMapTree(tree) {
  currentMapTree = tree;
  mapStore.setMapTree(tree);
}

export function updateBreadcrumb(building, floor, room) {
  const bc = document.getElementById('breadcrumb');
  if (!bc) return;
  bc.innerHTML = `
    <a href="#" data-nav="root" class="fp-breadcrumb__root" title="Open Navigator">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon>
        <line x1="9" y1="3" x2="9" y2="18"></line>
        <line x1="15" y1="6" x2="15" y2="21"></line>
      </svg>
      <span>All Maps</span>
    </a>
    <span> › </span>
    <a href="#" data-nav="building" title="Open Navigator">${escapeHtml(building)}</a>
    <span> › </span>
    <a href="#" data-nav="floor" title="Open Navigator">${escapeHtml(floor)}</a>
    <span> › </span>
    <span>${escapeHtml(room)}</span>
  `;

  bc.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!(await checkEditMode())) return;
      const text = a.dataset.nav === 'root' ? '' : a.innerText.trim();
      openMapNavigator(text);
    });
  });
}

export async function loadRoomMap(roomId, roomName, buildingName, floorName) {
  if (!(await checkEditMode())) return;
  const { exitTimeTravel } = await import('./history-modal.js');
  await exitTimeTravel(true);

  updateBreadcrumb(buildingName, floorName, roomName);
  persistActiveRoomId(roomId);
  const modal = document.getElementById('map-navigator-modal');
  if (modal) closeModal(modal);

  notify(`Loading map: ${roomName}...`);

  api(`get_room.php?id=${roomId}`)
    .then((json) => {
      if (json.status === 'success') {
        import('./renderer.js').then(({ loadMapData }) => {
          loadMapData(json.data);
          const roomData = json.data.room_data;
          updateBreadcrumb(roomData.building_name, roomData.floor_name, roomData.name);
          persistActiveRoomId(roomData.id || roomId);
          import('./history.js').then(({ initHistory }) => initHistory());
        });
      }
    })
    .catch(() => {
      notify(`No data found for "${roomName}". Loading empty map.`, 'warning');
      import('./renderer.js').then(({ loadMapData }) => {
        loadMapData({ floor_zones: [], walls: [], doors: [], furniture: [], assets: [] });
        import('./history.js').then(({ initHistory }) => initHistory());
      });
    });
}

export async function openMapNavigator(preselect = '') {
  if (!(await checkEditMode())) return;

  const modal = document.getElementById('map-navigator-modal');
  const sidebar = document.getElementById('navigator-sidebar');
  const sidebarSearch = document.getElementById('nav-sidebar-search');
  if (!modal) return;

  modal.classList.add('visible');
  if (sidebarSearch) sidebarSearch.value = '';

  if (currentMapTree) {
    renderNavigatorSidebar('', resolvePreselectedFloorId(currentMapTree, preselect));
  }

  try {
    const json = await api('get_map_tree.php');
    setMapTree(json.data);
    if (modal.classList.contains('visible')) {
      const currentSearch = sidebarSearch?.value.toLowerCase().trim() || '';
      const activeFid =
        sidebar?.querySelector('.fp-nav-floor.active')?.dataset.fid ||
        resolvePreselectedFloorId(currentMapTree, preselect);
      renderNavigatorSidebar(currentSearch, activeFid);
    }
  } catch (e) {
    console.error('Failed to load map tree', e);
    if (!currentMapTree && sidebar) {
      sidebar.innerHTML = '<div style="padding:16px;color:red;">Error loading tree.</div>';
    }
  }
}

export function bindMapNavigator() {
  const modal = document.getElementById('map-navigator-modal');
  const closeBtn = modal?.querySelector('.fp-navigator__close');
  const sidebar = document.getElementById('navigator-sidebar');
  const grid = document.getElementById('navigator-grid');
  const sidebarSearch = document.getElementById('nav-sidebar-search');

  if (!modal) return;

  let isEditMapMode = false;
  let mapOrderUpdates = [];

  const btnEditOrder = document.getElementById('btn-edit-order');
  const btnSaveOrder = document.getElementById('btn-save-order');
  const btnCancelOrder = document.getElementById('btn-cancel-order');
  const btnNewMap = document.getElementById('btn-new-map');
  const navDefaultActions = document.getElementById('nav-default-actions');
  const navEditActions = document.getElementById('nav-edit-actions');

  function setEditModeUI(editing) {
    if (navEditActions) {
      navEditActions.style.opacity = editing ? '1' : '0';
      navEditActions.style.pointerEvents = editing ? 'auto' : 'none';
    }
    if (navDefaultActions) {
      navDefaultActions.style.opacity = editing ? '0' : '1';
      navDefaultActions.style.pointerEvents = editing ? 'none' : 'auto';
    }
    const sidebarContainer = document.querySelector('.fp-navigator__sidebar');
    if (sidebarContainer) sidebarContainer.style.width = editing ? '300px' : '220px';
  }

  function registerOrderUpdate(type, id, newOrder) {
    const existing = mapOrderUpdates.find((u) => u.type === type && String(u.id) === String(id));
    if (existing) existing.sort_order = newOrder;
    else mapOrderUpdates.push({ type, id, sort_order: newOrder });
  }

  function exitEditOrderMode(reloadFromServer) {
    if (!isEditMapMode) return;
    isEditMapMode = false;
    mapOrderUpdates = [];
    setEditModeUI(false);

    document.querySelectorAll('.fp-sidebar-actions, .fp-room-card-actions').forEach((el) => {
      el.classList.add('is-closing');
    });

    const activeFid = sidebar.querySelector('.fp-nav-floor.active')?.dataset.fid;
    const finish = () => setTimeout(() => renderNavigatorSidebar('', activeFid), 300);

    if (reloadFromServer) {
      api('get_map_tree.php')
        .then((json) => setMapTree(json.data))
        .finally(finish);
    } else {
      finish();
    }
  }

  const closeModalFunc = () => {
    exitEditOrderMode(true);
    closeModal(modal);
  };

  closeBtn?.addEventListener('click', closeModalFunc);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModalFunc();
  });

  btnEditOrder?.addEventListener('click', () => {
    isEditMapMode = true;
    mapOrderUpdates = [];
    setEditModeUI(true);
    const activeFid = sidebar.querySelector('.fp-nav-floor.active')?.dataset.fid;
    renderNavigatorSidebar('', activeFid);
  });

  btnCancelOrder?.addEventListener('click', () => exitEditOrderMode(true));

  btnSaveOrder?.addEventListener('click', async () => {
    btnSaveOrder.innerText = 'Saving...';
    try {
      if (mapOrderUpdates.length > 0) {
        await api('manage_tree.php', {
          method: 'POST',
          body: JSON.stringify({ action: 'reorder', updates: mapOrderUpdates }),
        });
      }
      notify('Order saved successfully', 'success');
      const json = await api('get_map_tree.php');
      setMapTree(json.data);
    } catch (e) {
      notify('Error saving order: ' + e.message, 'error');
    }
    btnSaveOrder.innerText = 'Save';
    exitEditOrderMode(false);
  });

  async function handleDelete(type, id) {
    if (!confirm(`Are you sure you want to delete this ${type}?`)) return;
    try {
      const res = await api('manage_tree.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete', type, id }),
      });
      if (res.status === 'success') {
        notify(`${type} deleted successfully.`, 'success');
        const json = await api('get_map_tree.php');
        setMapTree(json.data);
        renderNavigatorSidebar();
      } else {
        notify('Error deleting: ' + (res.error || res.message), 'error');
      }
    } catch (e) {
      notify('Failed to delete: ' + e.message, 'error');
    }
  }

  function handleRename(type, id, oldName) {
    openLocationPropertiesModal({
      type,
      id,
      oldName,
      mapTree: currentMapTree,
      onSaved: async () => {
        const json = await api('get_map_tree.php');
        setMapTree(json.data);
        const activeFid = document.querySelector('.fp-nav-floor.active')?.dataset.fid;
        renderNavigatorSidebar('', activeFid);
      },
    });
  }

  function renderGrid(building, floor) {
    renderGridView(grid, building, floor, {
      isEditMapMode,
      onOpenRoom: (roomId, roomName, bName, fName) => loadRoomMap(roomId, roomName, bName, fName),
      onMoveRoom: (b, f, idx, dir) => {
        if (moveItemInArray(f.rooms, idx, dir)) {
          f.rooms.forEach((r, i) => registerOrderUpdate('room', r.id, i));
          renderGrid(b, f);
        }
      },
      onDelete: handleDelete,
      onRename: handleRename,
    });
  }

  async function handleMoveOrder({ btn, type, dir, idx, bid, id }) {
    if (type === 'building') {
      const arr = currentMapTree.buildings;
      if (moveItemInArray(arr, idx, dir)) {
        arr.forEach((item, i) => registerOrderUpdate(type, item.id, i));
        renderNavigatorSidebar('', sidebar.querySelector('.fp-nav-floor.active')?.dataset.fid);
      }
      return;
    }

    if (type === 'floor') {
      const b = currentMapTree.buildings.find((x) => String(x.id) === String(bid));
      if (!b) return;
      const bIdx = currentMapTree.buildings.indexOf(b);
      const arr = b.floors;

      let moveTargetBid = null;
      if (dir === 'up' && idx === 0 && bIdx > 0) {
        moveTargetBid = currentMapTree.buildings[bIdx - 1].id;
      } else if (dir === 'down' && idx === arr.length - 1 && bIdx < currentMapTree.buildings.length - 1) {
        moveTargetBid = currentMapTree.buildings[bIdx + 1].id;
      }

      if (moveTargetBid) {
        btn.innerText = '...';
        try {
          if (mapOrderUpdates.length > 0) {
            await api('manage_tree.php', {
              method: 'POST',
              body: JSON.stringify({ action: 'reorder', updates: mapOrderUpdates }),
            });
            mapOrderUpdates = [];
          }
          await api('manage_tree.php', {
            method: 'POST',
            body: JSON.stringify({ action: 'move', id, parent_id: moveTargetBid }),
          });
          const json = await api('get_map_tree.php');
          setMapTree(json.data);
          renderNavigatorSidebar('', sidebar.querySelector('.fp-nav-floor.active')?.dataset.fid);
        } catch (err) {
          notify('Error moving floor: ' + err.message, 'error');
          btn.innerText = dir === 'up' ? '▲' : '▼';
        }
      } else if (moveItemInArray(arr, idx, dir)) {
        arr.forEach((item, i) => registerOrderUpdate(type, item.id, i));
        renderNavigatorSidebar('', sidebar.querySelector('.fp-nav-floor.active')?.dataset.fid);
      }
    }
  }

  renderNavigatorSidebar = (filter = '', preselectFid = null) => {
    renderSidebarView(sidebar, grid, {
      mapTree: currentMapTree,
      filter,
      preselectFid,
      isEditMapMode,
      onSelectFloor: renderGrid,
      onQuickOpenRoom: (r, b, f) => loadRoomMap(r.id, r.name, b.name, f.name),
      onMoveOrder: handleMoveOrder,
      onDelete: handleDelete,
      onRename: handleRename,
    });
  };

  sidebarSearch?.addEventListener('input', (e) => {
    renderNavigatorSidebar(e.target.value.toLowerCase().trim());
  });

  on(EVENTS.NAVIGATOR_OPEN, (preselect) => openMapNavigator(preselect || ''));

  const createModal = document.getElementById('create-map-modal');
  if (btnNewMap && createModal) {
    btnNewMap.addEventListener('click', () => {
      closeModal(modal);
      emit(EVENTS.CREATE_MAP_OPEN);
    });
  }
}
