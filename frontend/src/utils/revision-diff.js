/**
 * utils/revision-diff.js — Pure Git-style structural & spatial diff engine for floorplan snapshots.
 */

const POS_EPSILON = 1.5;
const ROT_EPSILON = 0.5;
const SCALE_EPSILON = 0.02;

function getArch(snapshot) {
  const snap = snapshot?.map_snapshot || snapshot || {};
  const arch = snap.architecture || snap || {};
  const rawUnderlay = arch.underlay && typeof arch.underlay === 'object' && arch.underlay.src ? arch.underlay : null;
  return {
    floor_zones: Array.isArray(arch.floor_zones) ? arch.floor_zones : [],
    walls: Array.isArray(arch.walls) ? arch.walls : [],
    doors: Array.isArray(arch.doors) ? arch.doors : [],
    furniture: Array.isArray(arch.furniture) ? arch.furniture : [],
    underlay: rawUnderlay,
  };
}

function getFurniturePos(item) {
  return {
    x: Number(item?.x ?? item?.pos_x ?? 0),
    y: Number(item?.y ?? item?.pos_y ?? 0),
    rotation: Number(item?.rotation ?? item?.layout?.rotation ?? 0),
    scaleX: Number(item?.scaleX ?? 1),
    scaleY: Number(item?.scaleY ?? 1),
  };
}

function getFurnitureLabel(item) {
  const hosts = Array.isArray(item?.assigned_hardware) ? item.assigned_hardware : [];
  if (hosts.length > 0 && hosts[0]?.hardware_name) {
    return hosts[0].hardware_name;
  }
  return item?.name || item?.type || item?.id || 'Furniture';
}

function getHostKeys(item) {
  const hosts = Array.isArray(item?.assigned_hardware) ? item.assigned_hardware : [];
  return hosts
    .map((h) => ({
      id: String(h?.hardware_id ?? h?.id ?? h?.hardware_name ?? ''),
      name: String(h?.hardware_name || `Host #${h?.hardware_id ?? h?.id ?? '?'}`),
    }))
    .filter((h) => h.id !== '');
}

function getWallCenter(wall) {
  const pts = Array.isArray(wall?.points) ? wall.points : [];
  if (pts.length < 2) return { x: 0, y: 0 };
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let i = 0; i < pts.length; i += 2) {
    sumX += Number(pts[i]) || 0;
    sumY += Number(pts[i + 1]) || 0;
    count++;
  }
  return { x: sumX / count, y: sumY / count };
}

function getRectCenter(rect) {
  const x = Number(rect?.x) || 0;
  const y = Number(rect?.y) || 0;
  const w = (Number(rect?.width) || 0) * (Number(rect?.scaleX) || 1);
  const h = (Number(rect?.height) || 0) * (Number(rect?.scaleY) || 1);
  return { x: x + w / 2, y: y + h / 2 };
}

function pointsEqual(a = [], b = []) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs((Number(a[i]) || 0) - (Number(b[i]) || 0)) > POS_EPSILON) return false;
  }
  return true;
}

function indexById(items, prefix) {
  const map = new Map();
  items.forEach((item, idx) => {
    const id = item?.id ? String(item.id) : `${prefix}-${idx}`;
    map.set(id, item);
  });
  return map;
}

/**
 * Computes a detailed visual & human-readable diff between `afterSnapshot` and `beforeSnapshot`.
 *
 * @param {object} afterSnapshot - The target revision (or its `map_snapshot`)
 * @param {object|null|undefined} beforeSnapshot - The preceding revision (null for initial snapshot)
 * @returns {{
 *   isInitial: boolean,
 *   summary: { added: number, removed: number, changed: number, total: number },
 *   entries: Array<object>
 * }}
 */
export function computeVisualDiff(afterSnapshot, beforeSnapshot) {
  const afterArch = getArch(afterSnapshot);

  if (!beforeSnapshot) {
    const entries = [];
    afterArch.furniture.forEach((item, idx) => {
      const pos = getFurniturePos(item);
      entries.push({
        kind: 'furniture',
        status: 'added',
        id: String(item?.id || `f-${idx}`),
        label: getFurnitureLabel(item),
        detail: 'Initial placement',
        before: null,
        after: item,
        center: { x: pos.x, y: pos.y },
      });
    });
    afterArch.walls.forEach((wall, idx) => {
      entries.push({
        kind: 'wall',
        status: 'added',
        id: String(wall?.id || `w-${idx}`),
        label: wall?.name || 'Wall',
        detail: `${wall?.wallType || 'exterior'} wall`,
        before: null,
        after: wall,
        center: getWallCenter(wall),
      });
    });
    afterArch.doors.forEach((door, idx) => {
      entries.push({
        kind: 'door',
        status: 'added',
        id: String(door?.id || `d-${idx}`),
        label: door?.name || 'Door',
        detail: 'Initial door',
        before: null,
        after: door,
        center: getRectCenter(door),
      });
    });
    afterArch.floor_zones.forEach((zone, idx) => {
      entries.push({
        kind: 'zone',
        status: 'added',
        id: String(zone?.id || `z-${idx}`),
        label: zone?.name || 'Floor Zone',
        detail: 'Initial floor zone',
        before: null,
        after: zone,
        center: getRectCenter(zone),
      });
    });
    if (afterArch.underlay) {
      entries.push({
        kind: 'underlay',
        status: 'added',
        id: 'blueprint-underlay',
        label: afterArch.underlay.name || 'Blueprint Underlay',
        detail: 'Initial blueprint underlay',
        before: null,
        after: afterArch.underlay,
        center: {
          x: Number(afterArch.underlay.x) || 0,
          y: Number(afterArch.underlay.y) || 0,
        },
      });
    }

    return {
      isInitial: true,
      summary: { added: entries.length, removed: 0, changed: 0, total: entries.length },
      entries,
    };
  }

  const beforeArch = getArch(beforeSnapshot);
  const entries = [];

  // 1. Furniture & IT Assets
  const prevFurn = indexById(beforeArch.furniture, 'f');
  const nextFurn = indexById(afterArch.furniture, 'f');

  for (const [id, item] of nextFurn.entries()) {
    const pos = getFurniturePos(item);
    if (!prevFurn.has(id)) {
      entries.push({
        kind: 'furniture',
        status: 'added',
        id,
        label: getFurnitureLabel(item),
        detail: `Added at (${Math.round(pos.x)}, ${Math.round(pos.y)})`,
        before: null,
        after: item,
        center: { x: pos.x, y: pos.y },
      });
      continue;
    }

    const oldItem = prevFurn.get(id);
    const oldPos = getFurniturePos(oldItem);
    const moved =
      Math.abs(pos.x - oldPos.x) > POS_EPSILON || Math.abs(pos.y - oldPos.y) > POS_EPSILON;
    const rotated = Math.abs(pos.rotation - oldPos.rotation) > ROT_EPSILON;
    const scaled =
      Math.abs(pos.scaleX - oldPos.scaleX) > SCALE_EPSILON ||
      Math.abs(pos.scaleY - oldPos.scaleY) > SCALE_EPSILON;

    const oldHosts = getHostKeys(oldItem);
    const newHosts = getHostKeys(item);
    const oldHostIds = new Set(oldHosts.map((h) => h.id));
    const newHostIds = new Set(newHosts.map((h) => h.id));
    const addedHosts = newHosts.filter((h) => !oldHostIds.has(h.id));
    const removedHosts = oldHosts.filter((h) => !newHostIds.has(h.id));
    const hostsChanged = addedHosts.length > 0 || removedHosts.length > 0;

    const layoutChanged =
      (oldItem?.type || '') !== (item?.type || '') ||
      (oldItem?.layout?.table || '') !== (item?.layout?.table || '') ||
      (oldItem?.layout?.device || '') !== (item?.layout?.device || '') ||
      (oldItem?.layout?.chair || '') !== (item?.layout?.chair || '') ||
      Math.abs((Number(oldItem?.layout?.chair_x) || 0) - (Number(item?.layout?.chair_x) || 0)) > POS_EPSILON ||
      Math.abs((Number(oldItem?.layout?.chair_y) || 0) - (Number(item?.layout?.chair_y) || 0)) > POS_EPSILON ||
      Math.abs((Number(oldItem?.layout?.chair_r) || 0) - (Number(item?.layout?.chair_r) || 0)) > ROT_EPSILON ||
      Math.abs((Number(oldItem?.layout?.device_x) || 0) - (Number(item?.layout?.device_x) || 0)) > POS_EPSILON ||
      Math.abs((Number(oldItem?.layout?.device_y) || 0) - (Number(item?.layout?.device_y) || 0)) > POS_EPSILON ||
      Math.abs((Number(oldItem?.layout?.device_r) || 0) - (Number(item?.layout?.device_r) || 0)) > ROT_EPSILON;

    const renamed = (oldItem?.name || '') !== (item?.name || '');
    const lockChanged = Boolean(oldItem?.locked) !== Boolean(item?.locked);

    if (moved || rotated || scaled || hostsChanged || layoutChanged || renamed || lockChanged) {
      const reasons = [];
      if (moved) {
        reasons.push(
          `Moved (${Math.round(oldPos.x)}, ${Math.round(oldPos.y)} → ${Math.round(pos.x)}, ${Math.round(pos.y)})`
        );
      }
      if (rotated) {
        reasons.push(`Rotated (${Math.round(oldPos.rotation)}° → ${Math.round(pos.rotation)}°)`);
      }
      if (addedHosts.length > 0) {
        reasons.push(`Assigned ${addedHosts.map((h) => h.name).join(', ')}`);
      }
      if (removedHosts.length > 0) {
        reasons.push(`Unassigned ${removedHosts.map((h) => h.name).join(', ')}`);
      }
      if (layoutChanged) {
        reasons.push('Layout updated');
      }
      if (scaled && !moved && !rotated) {
        reasons.push('Resized');
      }
      if (renamed) {
        reasons.push(`Renamed (${oldItem?.name || 'Furniture'} → ${item?.name || 'Furniture'})`);
      }
      if (lockChanged) {
        reasons.push(item?.locked ? 'Locked' : 'Unlocked');
      }

      entries.push({
        kind: 'furniture',
        status: 'changed',
        id,
        label: getFurnitureLabel(item),
        detail: reasons.join(' · '),
        before: oldItem,
        after: item,
        moved,
        rotated,
        hostsChanged,
        fromCenter: { x: oldPos.x, y: oldPos.y },
        toCenter: { x: pos.x, y: pos.y },
        center: { x: pos.x, y: pos.y },
      });
    }
  }

  for (const [id, oldItem] of prevFurn.entries()) {
    if (!nextFurn.has(id)) {
      const oldPos = getFurniturePos(oldItem);
      entries.push({
        kind: 'furniture',
        status: 'removed',
        id,
        label: getFurnitureLabel(oldItem),
        detail: `Removed from (${Math.round(oldPos.x)}, ${Math.round(oldPos.y)})`,
        before: oldItem,
        after: null,
        center: { x: oldPos.x, y: oldPos.y },
      });
    }
  }

  // 2. Walls
  const prevWalls = indexById(beforeArch.walls, 'w');
  const nextWalls = indexById(afterArch.walls, 'w');

  for (const [id, wall] of nextWalls.entries()) {
    const center = getWallCenter(wall);
    if (!prevWalls.has(id)) {
      entries.push({
        kind: 'wall',
        status: 'added',
        id,
        label: wall?.name || 'Wall',
        detail: `Added ${wall?.wallType || 'exterior'} wall`,
        before: null,
        after: wall,
        center,
      });
      continue;
    }
    const oldWall = prevWalls.get(id);
    const reshaped = !pointsEqual(oldWall?.points, wall?.points);
    const moved =
      Math.abs((Number(wall?.x) || 0) - (Number(oldWall?.x) || 0)) > POS_EPSILON ||
      Math.abs((Number(wall?.y) || 0) - (Number(oldWall?.y) || 0)) > POS_EPSILON;
    const restyled = (oldWall?.wallType || 'exterior') !== (wall?.wallType || 'exterior');
    const renamed = (oldWall?.name || '') !== (wall?.name || '');
    const lockChanged = Boolean(oldWall?.locked) !== Boolean(wall?.locked);
    if (reshaped || moved || restyled || renamed || lockChanged) {
      const parts = [];
      if (reshaped) parts.push('Reshaped');
      if (moved && !reshaped) parts.push('Moved');
      if (restyled) parts.push(`Style: ${oldWall?.wallType || 'exterior'} → ${wall?.wallType || 'exterior'}`);
      if (renamed) parts.push(`Renamed (${oldWall?.name || 'Wall'} → ${wall?.name || 'Wall'})`);
      if (lockChanged) parts.push(wall?.locked ? 'Locked' : 'Unlocked');
      entries.push({
        kind: 'wall',
        status: 'changed',
        id,
        label: wall?.name || 'Wall',
        detail: parts.join(' · '),
        before: oldWall,
        after: wall,
        fromCenter: getWallCenter(oldWall),
        toCenter: center,
        center,
      });
    }
  }

  for (const [id, oldWall] of prevWalls.entries()) {
    if (!nextWalls.has(id)) {
      entries.push({
        kind: 'wall',
        status: 'removed',
        id,
        label: oldWall?.name || 'Wall',
        detail: `Removed ${oldWall?.wallType || 'exterior'} wall`,
        before: oldWall,
        after: null,
        center: getWallCenter(oldWall),
      });
    }
  }

  // 3. Doors
  const prevDoors = indexById(beforeArch.doors, 'd');
  const nextDoors = indexById(afterArch.doors, 'd');

  for (const [id, door] of nextDoors.entries()) {
    const center = getRectCenter(door);
    if (!prevDoors.has(id)) {
      entries.push({
        kind: 'door',
        status: 'added',
        id,
        label: door?.name || 'Door',
        detail: 'Added door',
        before: null,
        after: door,
        center,
      });
      continue;
    }
    const oldDoor = prevDoors.get(id);
    const changed =
      Math.abs((Number(door.x) || 0) - (Number(oldDoor.x) || 0)) > POS_EPSILON ||
      Math.abs((Number(door.y) || 0) - (Number(oldDoor.y) || 0)) > POS_EPSILON ||
      Math.abs((Number(door.width) || 0) - (Number(oldDoor.width) || 0)) > POS_EPSILON ||
      Math.abs((Number(door.height) || 0) - (Number(oldDoor.height) || 0)) > POS_EPSILON;
    if (changed) {
      entries.push({
        kind: 'door',
        status: 'changed',
        id,
        label: door?.name || 'Door',
        detail: 'Door repositioned',
        before: oldDoor,
        after: door,
        fromCenter: getRectCenter(oldDoor),
        toCenter: center,
        center,
      });
    }
  }

  for (const [id, oldDoor] of prevDoors.entries()) {
    if (!nextDoors.has(id)) {
      entries.push({
        kind: 'door',
        status: 'removed',
        id,
        label: oldDoor?.name || 'Door',
        detail: 'Removed door',
        before: oldDoor,
        after: null,
        center: getRectCenter(oldDoor),
      });
    }
  }

  // 4. Floor Zones
  const prevZones = indexById(beforeArch.floor_zones, 'z');
  const nextZones = indexById(afterArch.floor_zones, 'z');

  for (const [id, zone] of nextZones.entries()) {
    const center = getRectCenter(zone);
    if (!prevZones.has(id)) {
      entries.push({
        kind: 'zone',
        status: 'added',
        id,
        label: zone?.name || 'Floor Zone',
        detail: `Added zone (${Math.round(Number(zone.width) || 0)}×${Math.round(Number(zone.height) || 0)})`,
        before: null,
        after: zone,
        center,
      });
      continue;
    }
    const oldZone = prevZones.get(id);
    const moved =
      Math.abs((Number(zone.x) || 0) - (Number(oldZone.x) || 0)) > POS_EPSILON ||
      Math.abs((Number(zone.y) || 0) - (Number(oldZone.y) || 0)) > POS_EPSILON;
    const oldW = (Number(oldZone.width) || 0) * (Number(oldZone.scaleX) || 1);
    const oldH = (Number(oldZone.height) || 0) * (Number(oldZone.scaleY) || 1);
    const newW = (Number(zone.width) || 0) * (Number(zone.scaleX) || 1);
    const newH = (Number(zone.height) || 0) * (Number(zone.scaleY) || 1);
    const resized = Math.abs(newW - oldW) > POS_EPSILON || Math.abs(newH - oldH) > POS_EPSILON;
    const recolored = (zone.fill || '') !== (oldZone.fill || '');
    const oldOpacity = oldZone.opacity !== undefined ? Number(oldZone.opacity) : 0.4;
    const newOpacity = zone.opacity !== undefined ? Number(zone.opacity) : 0.4;
    const opacityChanged = Math.abs(newOpacity - oldOpacity) > 0.01;
    const renamed = (oldZone.name || '') !== (zone.name || '');
    const lockChanged = Boolean(oldZone.locked) !== Boolean(zone.locked);

    if (moved || resized || recolored || opacityChanged || renamed || lockChanged) {
      const parts = [];
      if (moved) parts.push('Moved');
      if (resized) parts.push('Resized');
      if (recolored) parts.push('Color changed');
      if (opacityChanged) parts.push(`Opacity ${Math.round(oldOpacity * 100)}% → ${Math.round(newOpacity * 100)}%`);
      if (renamed) parts.push(`Renamed (${oldZone.name || 'Floor Zone'} → ${zone.name || 'Floor Zone'})`);
      if (lockChanged) parts.push(zone.locked ? 'Locked' : 'Unlocked');
      entries.push({
        kind: 'zone',
        status: 'changed',
        id,
        label: zone?.name || 'Floor Zone',
        detail: parts.join(' · '),
        before: oldZone,
        after: zone,
        moved,
        fromCenter: getRectCenter(oldZone),
        toCenter: center,
        center,
      });
    }
  }

  for (const [id, oldZone] of prevZones.entries()) {
    if (!nextZones.has(id)) {
      entries.push({
        kind: 'zone',
        status: 'removed',
        id,
        label: oldZone?.name || 'Floor Zone',
        detail: 'Removed floor zone',
        before: oldZone,
        after: null,
        center: getRectCenter(oldZone),
      });
    }
  }

  // 5. Blueprint Underlay
  const oldUnderlay = beforeArch.underlay;
  const newUnderlay = afterArch.underlay;
  if (!oldUnderlay && newUnderlay) {
    entries.push({
      kind: 'underlay',
      status: 'added',
      id: 'blueprint-underlay',
      label: newUnderlay.name || 'Blueprint Underlay',
      detail: 'Added blueprint underlay',
      before: null,
      after: newUnderlay,
      center: { x: Number(newUnderlay.x) || 0, y: Number(newUnderlay.y) || 0 },
    });
  } else if (oldUnderlay && !newUnderlay) {
    entries.push({
      kind: 'underlay',
      status: 'removed',
      id: 'blueprint-underlay',
      label: oldUnderlay.name || 'Blueprint Underlay',
      detail: 'Removed blueprint underlay',
      before: oldUnderlay,
      after: null,
      center: { x: Number(oldUnderlay.x) || 0, y: Number(oldUnderlay.y) || 0 },
    });
  } else if (oldUnderlay && newUnderlay) {
    const replaced = oldUnderlay.src !== newUnderlay.src;
    const moved =
      Math.abs((Number(newUnderlay.x) || 0) - (Number(oldUnderlay.x) || 0)) > POS_EPSILON ||
      Math.abs((Number(newUnderlay.y) || 0) - (Number(oldUnderlay.y) || 0)) > POS_EPSILON;
    const oldScale = Number(oldUnderlay.scale ?? 1);
    const newScale = Number(newUnderlay.scale ?? 1);
    const scaled = Math.abs(newScale - oldScale) > SCALE_EPSILON;
    const oldOpacity = Number(oldUnderlay.opacity ?? 0.35);
    const newOpacity = Number(newUnderlay.opacity ?? 0.35);
    const opacityChanged = Math.abs(newOpacity - oldOpacity) > 0.01;
    const visChanged = Boolean(oldUnderlay.visible ?? true) !== Boolean(newUnderlay.visible ?? true);
    const lockChanged = Boolean(oldUnderlay.locked ?? true) !== Boolean(newUnderlay.locked ?? true);
    const renamed = (oldUnderlay.name || '') !== (newUnderlay.name || '');

    if (replaced || moved || scaled || opacityChanged || visChanged || lockChanged || renamed) {
      const parts = [];
      if (replaced) parts.push('Replaced blueprint');
      if (moved) parts.push('Repositioned');
      if (scaled) parts.push(`Scale ${Math.round(oldScale * 100)}% → ${Math.round(newScale * 100)}%`);
      if (opacityChanged) parts.push(`Opacity ${Math.round(oldOpacity * 100)}% → ${Math.round(newOpacity * 100)}%`);
      if (visChanged) parts.push(newUnderlay.visible ? 'Shown' : 'Hidden');
      if (lockChanged) parts.push(newUnderlay.locked ? 'Locked' : 'Unlocked');
      if (renamed && !replaced) parts.push(`Renamed (${oldUnderlay.name || 'Blueprint'} → ${newUnderlay.name || 'Blueprint'})`);
      entries.push({
        kind: 'underlay',
        status: 'changed',
        id: 'blueprint-underlay',
        label: newUnderlay.name || 'Blueprint Underlay',
        detail: parts.join(' · '),
        before: oldUnderlay,
        after: newUnderlay,
        center: { x: Number(newUnderlay.x) || 0, y: Number(newUnderlay.y) || 0 },
      });
    }
  }

  let added = 0;
  let removed = 0;
  let changed = 0;
  entries.forEach((e) => {
    if (e.status === 'added') added++;
    else if (e.status === 'removed') removed++;
    else if (e.status === 'changed') changed++;
  });

  return {
    isInitial: false,
    summary: { added, removed, changed, total: entries.length },
    entries,
  };
}
