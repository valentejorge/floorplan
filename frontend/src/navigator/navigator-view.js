/**
 * navigator/navigator-view.js — Sidebar tree & Room Grid renderer with FLIP animations.
 */
import { escapeHtml } from '../utils/dom.js';
import { filterBuildingsTree } from './tree-helpers.js';

const PENCIL_SVG =
  '<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.5L16.5 5.5L5.5 16.5L3.5 16.5L3.5 14.5L14.5 3.5Z"/></svg>';
const TRASH_SVG =
  '<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h14M8 6V4a1 1 0 011-1h2a1 1 0 011 1v2M5 6v10a2 2 0 002 2h6a2 2 0 002-2V6"/></svg>';
const BUILDING_ICON =
  '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" style="margin-right:6px;color:#64748b;flex-shrink:0;"><rect x="4" y="2" width="12" height="16" rx="1"/><line x1="7" y1="5" x2="9" y2="5"/><line x1="11" y1="5" x2="13" y2="5"/><line x1="7" y1="9" x2="9" y2="9"/><line x1="11" y1="9" x2="13" y2="9"/><line x1="7" y1="13" x2="9" y2="13"/><line x1="11" y1="13" x2="13" y2="13"/><line x1="9" y1="18" x2="9" y2="15"/></svg>';
const FLOOR_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:8px;color:#94a3b8;flex-shrink:0;"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>';
const CHEVRON_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:2px;color:#cbd5e1;flex-shrink:0;"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" /></svg>';
const ASSET_MONITOR_ICON =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>';

function animateFlip(container, selector, keyFn) {
  const firstRects = new Map();
  container.querySelectorAll(selector).forEach((el) => {
    firstRects.set(keyFn(el), el.getBoundingClientRect());
  });
  return () => {
    if (firstRects.size === 0) return;
    requestAnimationFrame(() => {
      container.querySelectorAll(selector).forEach((el) => {
        const first = firstRects.get(keyFn(el));
        if (!first) return;
        const last = el.getBoundingClientRect();
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        if (dx !== 0 || dy !== 0) {
          el.style.transform = `translate(${dx}px, ${dy}px)`;
          el.style.transition = 'none';
          requestAnimationFrame(() => {
            el.style.transform = '';
            el.style.transition = 'transform 0.35s cubic-bezier(0.34, 1.15, 0.64, 1)';
            setTimeout(() => {
              el.style.transition = '';
            }, 350);
          });
        }
      });
    });
  };
}

export function renderSidebarView(sidebar, grid, {
  mapTree,
  filter = '',
  preselectFid = null,
  isEditMapMode,
  onSelectFloor,
  onQuickOpenRoom,
  onMoveOrder,
  onDelete,
  onRename,
}) {
  if (!mapTree || !sidebar) return;

  const filtered = filterBuildingsTree(mapTree.buildings, filter);
  const bTotal = mapTree.buildings.length;
  let html = '';

  filtered.forEach(({ building: b, floors }) => {
    const bIdx = mapTree.buildings.indexOf(b);
    const showBUp = bTotal > 1 && bIdx > 0;
    const showBDown = bTotal > 1 && bIdx < bTotal - 1;

    html += `<div class="fp-nav-building" data-id="${escapeHtml(b.id)}" style="display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;min-width:0;flex:1;">
        ${CHEVRON_ICON}
        ${BUILDING_ICON}
        <span class="fp-item-title" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(b.name)}</span>
      </div>
      ${
        isEditMapMode
          ? `<div class="fp-sidebar-actions" style="display:flex;gap:2px;align-items:center;flex-shrink:0;">
          <button class="fp-btn-icon fp-btn-rename" data-id="${escapeHtml(b.id)}" data-name="${escapeHtml(b.name)}" title="Rename">${PENCIL_SVG}</button>
          <button class="fp-btn-icon fp-btn-del" data-type="building" data-id="${escapeHtml(b.id)}" title="Delete">${TRASH_SVG}</button>
          ${showBUp ? `<button class="fp-btn-icon fp-btn-up" data-type="building" data-id="${escapeHtml(b.id)}" data-idx="${bIdx}" title="Move up">▲</button>` : ''}
          ${showBDown ? `<button class="fp-btn-icon fp-btn-down" data-type="building" data-id="${escapeHtml(b.id)}" data-idx="${bIdx}" title="Move down">▼</button>` : ''}
      </div>`
          : ''
      }
    </div>`;

    const fTotal = floors.length;
    floors.forEach((f, fIdx) => {
      const showFUp = fTotal > 1 && fIdx > 0;
      const showFDown = fTotal > 1 && fIdx < fTotal - 1;
      html += `<div class="fp-nav-floor" data-bid="${escapeHtml(b.id)}" data-fid="${escapeHtml(f.id)}" style="display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;min-width:0;flex:1;">
          ${FLOOR_ICON}
          <span class="fp-item-title" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(f.name)}</span>
        </div>
        ${
          isEditMapMode
            ? `<div class="fp-sidebar-actions" style="display:flex;gap:2px;align-items:center;flex-shrink:0;">
            <button class="fp-btn-icon fp-btn-rename" data-id="${escapeHtml(f.id)}" data-name="${escapeHtml(f.name)}" title="Rename">${PENCIL_SVG}</button>
            <button class="fp-btn-icon fp-btn-del" data-type="floor" data-id="${escapeHtml(f.id)}" title="Delete">${TRASH_SVG}</button>
            ${showFUp ? `<button class="fp-btn-icon fp-btn-up" data-type="floor" data-bid="${escapeHtml(b.id)}" data-id="${escapeHtml(f.id)}" data-idx="${fIdx}" title="Move up">▲</button>` : ''}
            ${showFDown ? `<button class="fp-btn-icon fp-btn-down" data-type="floor" data-bid="${escapeHtml(b.id)}" data-id="${escapeHtml(f.id)}" data-idx="${fIdx}" title="Move down">▼</button>` : ''}
        </div>`
            : ''
        }
      </div>`;
    });
  });

  const playFlip = isEditMapMode
    ? animateFlip(sidebar, '.fp-nav-building, .fp-nav-floor', (el) =>
        el.dataset.fid ? `floor-${el.dataset.fid}` : `building-${el.dataset.id}`
      )
    : null;

  sidebar.innerHTML =
    html || '<div style="padding:10px;color:var(--fp-text-muted);font-size:11px;">No matches</div>';
  if (playFlip) playFlip();

  sidebar.querySelectorAll('.fp-nav-floor').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      sidebar.querySelectorAll('.fp-nav-floor').forEach((f) => f.classList.remove('active'));
      el.classList.add('active');
      const b = mapTree.buildings.find((x) => String(x.id) === String(el.dataset.bid));
      const f = b?.floors.find((x) => String(x.id) === String(el.dataset.fid));
      if (b && f) onSelectFloor(b, f);
    });

    el.addEventListener('dblclick', (e) => {
      if (isEditMapMode || e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      const b = mapTree.buildings.find((x) => String(x.id) === String(el.dataset.bid));
      const f = b?.floors.find((x) => String(x.id) === String(el.dataset.fid));
      if (f?.rooms?.length > 0) onQuickOpenRoom(f.rooms[0], b, f);
    });
  });

  sidebar.querySelectorAll('.fp-nav-building').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      const b = mapTree.buildings.find((x) => String(x.id) === String(el.dataset.id));
      if (b?.floors?.length > 0) {
        const f = b.floors[0];
        const floorEl = sidebar.querySelector(`.fp-nav-floor[data-bid="${b.id}"][data-fid="${f.id}"]`);
        if (floorEl) floorEl.click();
        else onSelectFloor(b, f);
      }
    });

    el.addEventListener('dblclick', (e) => {
      if (isEditMapMode || e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      const b = mapTree.buildings.find((x) => String(x.id) === String(el.dataset.id));
      for (const f of b?.floors || []) {
        if (f.rooms?.length > 0) {
          onQuickOpenRoom(f.rooms[0], b, f);
          return;
        }
      }
    });
  });

  if (isEditMapMode) {
    sidebar.querySelectorAll('.fp-btn-up, .fp-btn-down').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onMoveOrder({
          btn,
          type: btn.dataset.type,
          dir: btn.classList.contains('fp-btn-up') ? 'up' : 'down',
          idx: parseInt(btn.dataset.idx, 10),
          bid: btn.dataset.bid,
          id: btn.dataset.id,
        });
      });
    });

    sidebar.querySelectorAll('.fp-btn-del').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onDelete(btn.dataset.type, btn.dataset.id);
      });
    });

    sidebar.querySelectorAll('.fp-btn-rename').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const type = btn.closest('.fp-nav-building') ? 'building' : 'floor';
        onRename(type, btn.dataset.id, btn.dataset.name);
      });
    });
  }

  let targetFloor = preselectFid ? sidebar.querySelector(`.fp-nav-floor[data-fid="${preselectFid}"]`) : null;
  if (!targetFloor) targetFloor = sidebar.querySelector('.fp-nav-floor');

  if (targetFloor) {
    targetFloor.style.transition = 'none';
    targetFloor.click();
    targetFloor.offsetHeight;
    targetFloor.style.transition = '';
    if (preselectFid) targetFloor.scrollIntoView({ block: 'nearest' });
  } else if (grid) {
    grid.innerHTML = '<div style="padding:40px;grid-column:1/-1;text-align:center;">Select a floor</div>';
  }
}

export function renderGridView(grid, building, floor, {
  isEditMapMode,
  onOpenRoom,
  onMoveRoom,
  onDelete,
  onRename,
}) {
  if (!grid) return;
  if (!floor.rooms || floor.rooms.length === 0) {
    grid.innerHTML = '<div style="padding:40px;grid-column:1/-1;text-align:center;">No maps on this floor.</div>';
    return;
  }

  const searchVal = document.getElementById('nav-sidebar-search')?.value.toLowerCase().trim() || '';
  let roomsToRender = floor.rooms;
  if (searchVal) {
    const filtered = roomsToRender.filter((r) => r.name.toLowerCase().includes(searchVal));
    if (filtered.length > 0) roomsToRender = filtered;
  }

  const playFlip = isEditMapMode
    ? animateFlip(grid, '.fp-room-card', (el) => el.dataset.roomId)
    : null;

  const rTotal = roomsToRender.length;
  grid.innerHTML = roomsToRender
    .map((r, idx) => {
      const showRUp = rTotal > 1 && idx > 0;
      const showRDown = rTotal > 1 && idx < rTotal - 1;
      const assetCount = Number(r.assetCount) || 0;
      return `
      <div class="fp-room-card" data-bname="${escapeHtml(building.name)}" data-fname="${escapeHtml(floor.name)}" data-rname="${escapeHtml(r.name)}" data-room-id="${escapeHtml(r.id)}">
        <div class="fp-room-thumb" style="background:${r.thumbnail ? '#f4f5f7' : r.color}; border-bottom: 1px solid var(--fp-border);">
          ${r.thumbnail ? `<img src="${escapeHtml(r.thumbnail)}" style="max-width: 100%; max-height: 100%; object-fit: contain; padding: 4px;" alt="Map">` : r.icon || ''}
        </div>
        ${
          isEditMapMode
            ? `
        <div class="fp-room-card-actions">
            <button class="fp-btn-icon fp-btn-rename" data-id="${escapeHtml(r.id)}" data-name="${escapeHtml(r.name)}" title="Rename">${PENCIL_SVG}</button>
            <button class="fp-btn-icon fp-btn-del" data-type="room" data-id="${escapeHtml(r.id)}" title="Delete">${TRASH_SVG}</button>
            ${showRUp ? `<button class="fp-btn-icon fp-grid-up" data-idx="${idx}" title="Move left">◀</button>` : ''}
            ${showRDown ? `<button class="fp-btn-icon fp-grid-down" data-idx="${idx}" title="Move right">▶</button>` : ''}
        </div>`
            : ''
        }
        <div class="fp-room-info" style="flex:1;">
          <div class="fp-room-name fp-item-title" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</div>
          <div class="fp-room-meta">
            ${ASSET_MONITOR_ICON}
            <span>${assetCount} ${assetCount === 1 ? 'asset' : 'assets'}</span>
          </div>
        </div>
      </div>`;
    })
    .join('');

  if (playFlip) playFlip();

  grid.querySelectorAll('.fp-btn-del').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete(btn.dataset.type, btn.dataset.id);
    });
  });

  grid.querySelectorAll('.fp-btn-rename').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onRename('room', btn.dataset.id, btn.dataset.name);
    });
  });

  if (isEditMapMode) {
    grid.querySelectorAll('.fp-grid-up, .fp-grid-down').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onMoveRoom(building, floor, parseInt(btn.dataset.idx, 10), btn.classList.contains('fp-grid-up') ? 'up' : 'down');
      });
    });
  }

  grid.querySelectorAll('.fp-room-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (isEditMapMode || e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      onOpenRoom(card.dataset.roomId || '100', card.dataset.rname, card.dataset.bname, card.dataset.fname);
    });
  });
}
