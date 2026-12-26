/**
 * main.js — Application Orchestrator
 */
import './style.css';

import { mountAppShell } from './template.js';
import { api } from './api.js';
import { initEngine, zoomIn, zoomOut, zoomReset, zoomFit } from './engine.js';
import { loadMapData } from './renderer.js';
import { bindToolsToStage } from './tools.js';
import { initAssetsCatalog } from './assets-catalog.js';

// Newly extracted modules
import { bindEscapeClose } from './modal.js';
import { bindViewFilters } from './view-filters.js';
import { bindToolbar, bindLegacyFurnitureModal } from './toolbar.js';
import { bindSearch } from './search.js';
import { bindModeToggle } from './edit-mode.js';
import { bindExplorerControls } from './explorer.js';
import { bindSelectionBar } from './panels/selection-bar.js';
import { bindWallHandlesSync } from './tools/wall-handles.js';
import { bindUnderlayControls } from './tools/underlay.js';
import { populateFurnitureCatalog } from './furniture-catalog.js';
import { bindMapNavigator, openMapNavigator, updateBreadcrumb, getMapTree, setMapTree } from './map-navigator.js';
import { bindCreateMap } from './create-map.js';
import { bindHistoryModal } from './history-modal.js';
import { notify } from './notify.js';
import { resolveInitialRoomId, getStoredRoomId, persistActiveRoomId } from './utils/room-persistence.js';

function bindCameraControls() {
  document.getElementById('btn-zoom-in')?.addEventListener('click', zoomIn);
  document.getElementById('btn-zoom-out')?.addEventListener('click', zoomOut);
  document.getElementById('btn-zoom-reset')?.addEventListener('click', zoomReset);
  document.getElementById('btn-zoom-fit')?.addEventListener('click', zoomFit);
}

async function init() {
  mountAppShell();

  document.getElementById('btn-empty-open-nav')?.addEventListener('click', () => openMapNavigator());
  document.getElementById('breadcrumb-all-maps')?.addEventListener('click', (e) => {
    e.preventDefault();
    openMapNavigator();
  });

  // Remove preload class to enable CSS transitions
  setTimeout(() => document.body.classList.remove('preload'), 50);

  initEngine('floorplan-container');
  bindToolsToStage();
  bindCameraControls();
  
  bindToolbar();
  bindViewFilters();
  bindSearch();
  bindLegacyFurnitureModal();
  bindMapNavigator();
  bindModeToggle();
  bindExplorerControls();
  bindSelectionBar();
  bindWallHandlesSync();
  bindUnderlayControls();
  populateFurnitureCatalog();
  initAssetsCatalog();
  bindCreateMap();
  bindHistoryModal();
  bindEscapeClose();
  
  // Auto-Load first map
  setTimeout(async () => {
    try {
      const { skinManager } = await import('./skins.js');
      await skinManager.load();
      
      const jsonTree = await api('get_map_tree.php');
      if (jsonTree.status === 'success') {
        setMapTree(jsonTree.data);
        const currentMapTree = getMapTree();
        const initialRoomId = resolveInitialRoomId(
          currentMapTree,
          window.location.search,
          getStoredRoomId()
        );
        
        if (initialRoomId) {
            const roomJson = await api(`get_room.php?id=${initialRoomId}`);
            if (roomJson.status === 'success') {
              loadMapData(roomJson.data);
              const roomData = roomJson.data.room_data;
              updateBreadcrumb(roomData.building_name, roomData.floor_name, roomData.name);
              persistActiveRoomId(roomData.id || initialRoomId);
              import('./history.js').then(({ initHistory }) => initHistory());
            }
        } else {
            notify("No maps found. Click 'All Maps' to create one.", "warning");
        }
      }
    } catch (e) {
      console.warn("Error loading initial map data", e);
    }
  }, 100);

  console.info(`[floorplan] Phase 3: Data Layer & Konva Rendering loaded.`);
}

document.addEventListener('DOMContentLoaded', init);
