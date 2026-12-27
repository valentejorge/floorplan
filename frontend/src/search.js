import { api } from './api.js';
import { notify } from './notify.js';
import { escapeHtml } from './utils/dom.js';
import { highlightFocusNode } from './utils/focus-highlight.js';
import { checkEditMode } from './edit-mode.js';
import { updateBreadcrumb } from './map-navigator.js';
import { persistActiveRoomId } from './utils/room-persistence.js';

const MAP_ICON_SVG =
  '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="2.5 5 7.5 2.5 12.5 5 17.5 2.5 17.5 15 12.5 17.5 7.5 15 2.5 17.5"/><line x1="7.5" y1="2.5" x2="7.5" y2="15"/><line x1="12.5" y1="5" x2="12.5" y2="17.5"/></svg>';

const ASSET_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>';

/**
 * Escapes `text` and wraps case-insensitive matches of `query` in `<mark>`.
 * 100% XSS-safe: escaping runs on every segment outside and inside `<mark>`.
 *
 * @param {unknown} text
 * @param {string} query
 * @returns {string}
 */
export function highlightMatch(text, query) {
  const str = text === null || text === undefined ? '' : String(text);
  const q = (query || '').trim();
  if (!q) return escapeHtml(str);

  const lowerStr = str.toLowerCase();
  const lowerQ = q.toLowerCase();
  let result = '';
  let cursor = 0;

  while (cursor < str.length) {
    const idx = lowerStr.indexOf(lowerQ, cursor);
    if (idx === -1) {
      result += escapeHtml(str.slice(cursor));
      break;
    }
    if (idx > cursor) {
      result += escapeHtml(str.slice(cursor, idx));
    }
    result += `<mark class="fp-search-mark">${escapeHtml(str.slice(idx, idx + q.length))}</mark>`;
    cursor = idx + q.length;
  }

  return result;
}

/**
 * Builds grouped, XSS-safe search results HTML with SVG icons and metadata.
 *
 * @param {Array<Record<string, any>>} items
 * @param {string} query
 * @returns {string}
 */
export function renderSearchResultsHtml(items, query) {
  if (!Array.isArray(items) || items.length === 0) {
    return `<div class="fp-search-results__empty">No results found for "${escapeHtml(query)}".</div>`;
  }

  const rooms = items.filter((i) => i.type === 'room');
  const assets = items.filter((i) => i.type !== 'room');
  let html = '';

  if (rooms.length > 0) {
    html += `<div class="fp-search-results__section">Maps (${rooms.length})</div>`;
    html += rooms
      .map((item) => {
        const location = [item.building_name, item.floor_name]
          .filter(Boolean)
          .map((part) => highlightMatch(part, query))
          .join(' › ');
        return `
          <div class="fp-search-results__item" data-type="room" data-room-id="${escapeHtml(item.room_id)}" data-b="${escapeHtml(item.building_name)}" data-f="${escapeHtml(item.floor_name)}" data-r="${escapeHtml(item.room_name)}">
            <span class="fp-search-results__icon fp-search-results__icon--room">${MAP_ICON_SVG}</span>
            <div class="fp-search-results__content">
              <div class="fp-search-results__top">
                <span class="fp-search-results__name">${highlightMatch(item.room_name, query)}</span>
                <span class="fp-search-results__tag">Map</span>
              </div>
              ${location ? `<div class="fp-search-results__location">${location}</div>` : ''}
            </div>
          </div>`;
      })
      .join('');
  }

  if (assets.length > 0) {
    const qLower = (query || '').trim().toLowerCase();
    html += `<div class="fp-search-results__section">IT Assets (${assets.length})</div>`;
    html += assets
      .map((item) => {
        const isMapped = Boolean(item.room_id) && item.room_id !== 'null';
        const location = isMapped
          ? [item.building_name, item.floor_name, item.room_name].filter(Boolean).map(escapeHtml).join(' › ')
          : '';
        const metaParts = [];
        if (item.ip) {
          metaParts.push(`<span class="fp-search-results__meta-pill">${highlightMatch(item.ip, query)}</span>`);
        }
        const macMatches = Boolean(item.mac && qLower && String(item.mac).toLowerCase().includes(qLower));
        if (macMatches) {
          metaParts.push(`<span class="fp-search-results__meta-pill">MAC ${highlightMatch(item.mac, query)}</span>`);
        }
        if (item.username || item.user) {
          metaParts.push(`<span class="fp-search-results__meta-text">${highlightMatch(item.username || item.user, query)}</span>`);
        }

        return `
          <div class="fp-search-results__item" data-type="asset" data-asset-id="${escapeHtml(item.asset_id)}" data-hw-id="${escapeHtml(item.hardware_id)}" data-room-id="${escapeHtml(item.room_id)}" data-r="${escapeHtml(item.room_name)}" data-b="${escapeHtml(item.building_name)}" data-f="${escapeHtml(item.floor_name)}" data-mapped="${isMapped}">
            <span class="fp-search-results__icon fp-search-results__icon--asset">${ASSET_ICON_SVG}</span>
            <div class="fp-search-results__content">
              <div class="fp-search-results__top">
                <span class="fp-search-results__name">${highlightMatch(item.hardware_name, query)}</span>
                ${
                  isMapped
                    ? metaParts.join('')
                    : '<span class="fp-search-results__tag fp-search-results__tag--warn">Unmapped</span>'
                }
              </div>
              <div class="fp-search-results__location">
                ${isMapped ? location : metaParts.length > 0 ? metaParts.join(' · ') : 'Not placed on any floorplan'}
              </div>
            </div>
          </div>`;
      })
      .join('');
  }

  return html;
}

export function bindSearch() {
  const input = document.getElementById('search-input');
  const btn = document.getElementById('search-btn');
  const results = document.getElementById('search-results');
  let selectedIndex = -1;
  let lastSearchedQuery = '';

  function closeResults() {
    results?.classList.remove('visible');
    selectedIndex = -1;
  }

  async function doSearch() {
    const q = input.value.trim();
    if (!q) {
      closeResults();
      return;
    }

    try {
      const res = await api(`search_asset.php?q=${encodeURIComponent(q)}`);
      const items = res.data || [];
      lastSearchedQuery = q;
      selectedIndex = items.length > 0 ? 0 : -1;

      results.innerHTML = renderSearchResultsHtml(items, q);

      results.querySelectorAll('.fp-search-results__item').forEach((el) => {
        el.addEventListener('click', async () => {
          if (!(await checkEditMode())) return;
          const { exitTimeTravel } = await import('./history-modal.js');
          await exitTimeTravel(true);

          const roomId = el.dataset.roomId || el.dataset.rId;
          const roomName = el.dataset.r;

          if (el.dataset.type === 'room') {
            updateBreadcrumb(el.dataset.b, el.dataset.f, roomName);
            persistActiveRoomId(roomId);
            notify(`Switched to map: ${roomName}`);

            api(`get_room.php?id=${roomId}`)
              .then((json) => {
                if (json.status === 'success') {
                  import('./renderer.js').then(({ loadMapData }) => {
                    loadMapData(json.data);
                    persistActiveRoomId(json.data?.room_data?.id || roomId);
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
          } else {
            const isMapped = el.dataset.mapped === 'true';
            if (!isMapped) {
              closeResults();
              input.value = '';
              notify('This asset has not been mapped to any floorplan yet.', 'warning');

              const panel = document.getElementById('assets-catalog-panel');
              if (panel) {
                panel.style.display = 'flex';
                import('./assets-catalog.js').then(({ loadAndRenderAssetsCatalog }) => {
                  loadAndRenderAssetsCatalog(true);
                });
              }
              return;
            }

            const assetId = el.dataset.assetId;
            const hwId = el.dataset.hwId;
            updateBreadcrumb(el.dataset.b, el.dataset.f, roomName);
            persistActiveRoomId(roomId);

            const focusTargetInRoom = () => {
              Promise.all([import('./engine.js'), import('./explorer.js')]).then(
                ([{ getLayerFurniture, getOverlayLayer }, { selectNodeById }]) => {
                  const furnitureLayer = getLayerFurniture();
                  const overlayLayer = getOverlayLayer() || furnitureLayer;
                  const group = furnitureLayer?.getChildren().find((node) => {
                    const data = node.getAttr('entityData');
                    if (data && data.assigned_hardware) {
                      return data.assigned_hardware.some(
                        (hw) =>
                          String(hw.hardware_id) === String(hwId) ||
                          String(hw.hardware_id) === String(assetId)
                      );
                    }
                    return false;
                  });

                  if (group) {
                    selectNodeById(group.id());
                    highlightFocusNode(group, overlayLayer);
                  }
                }
              );
            };

            const { mapStore } = await import('./state/map-store.js');
            const activeRoomId = mapStore.getRoomData()?.id;

            // Already in this room: skip full room reload & flash — ping immediately!
            if (activeRoomId && String(activeRoomId) === String(roomId)) {
              focusTargetInRoom();
            } else {
              notify(`Focusing asset in ${roomName}...`);
              api(`get_room.php?id=${roomId}`)
                .then((json) => {
                  if (json.status === 'success') {
                    import('./renderer.js').then(({ loadMapData }) => {
                      loadMapData(json.data);
                      persistActiveRoomId(json.data?.room_data?.id || roomId);
                      import('./history.js').then(({ initHistory }) => initHistory());
                      // Fire ping right as room entrance fade becomes clearly visible
                      setTimeout(focusTargetInRoom, 240);
                    });
                  }
                })
                .catch(() => {
                  notify(`No map found for asset "${el.dataset.hwId}".`, 'warning');
                  import('./renderer.js').then(({ loadMapData }) => {
                    loadMapData({ floor_zones: [], walls: [], doors: [], furniture: [], assets: [] });
                  });
                });
            }
          }
          closeResults();
        });
      });

      results.classList.add('visible');
      const renderedItems = Array.from(results.querySelectorAll('.fp-search-results__item'));
      if (renderedItems.length > 0) {
        updateSelection(renderedItems);
      }
    } catch (e) {
      console.warn('Search API failed', e);
    }
  }

  let searchTimeout;
  input?.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(doSearch, 200);
  });

  input?.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
      closeResults();
      input.blur();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;

      // If results aren't open yet or input changed before debounce fired, fetch immediately
      if (!results.classList.contains('visible') || lastSearchedQuery !== q) {
        clearTimeout(searchTimeout);
        await doSearch();
      }

      const items = Array.from(results.querySelectorAll('.fp-search-results__item'));
      if (items.length === 0) return;

      const idx = selectedIndex >= 0 && selectedIndex < items.length ? selectedIndex : 0;
      items[idx].click();
      input.blur();
      return;
    }

    if (!results.classList.contains('visible')) return;

    const items = Array.from(results.querySelectorAll('.fp-search-results__item'));
    if (items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % items.length;
      updateSelection(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + items.length) % items.length;
      updateSelection(items);
    }
  });

  function updateSelection(items) {
    items.forEach((item, idx) => {
      if (idx === selectedIndex) {
        item.classList.add('selected');
        item.scrollIntoView({ block: 'nearest' });
      } else {
        item.classList.remove('selected');
      }
    });
  }

  btn?.addEventListener('click', () => {
    clearTimeout(searchTimeout);
    doSearch();
  });

  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      return;
    }

    if (e.key === '/' || e.key === 'i') {
      e.preventDefault();
      input?.focus();
      return;
    }

    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

    if (isCmdOrCtrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      import('./history.js').then(({ undo }) => undo());
    } else if (isCmdOrCtrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      import('./history.js').then(({ redo }) => redo());
    }
  });

  document.addEventListener('click', (e) => {
    if (results?.classList.contains('visible') && !results.contains(e.target) && e.target !== input && e.target !== btn) {
      closeResults();
    }
  });
}
