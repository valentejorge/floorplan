/**
 * utils/inventory-health.js — Real OCS Inventory agent health classification
 *                             based on `hardware.LASTCOME` (last agent contact).
 *
 * Thresholds:
 * - Active   (<= 48 hours): Green  (#10b981)
 * - Stale    (<= 14 days):  Amber  (#f59e0b)
 * - Inactive (> 14 days / never): Red (#ef4444)
 */

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const ACTIVE_WINDOW_MS = 48 * HOUR_MS;
const STALE_WINDOW_MS = 14 * DAY_MS;

let exactTimestampMode = false;

export function isExactTimestampMode() {
  return exactTimestampMode;
}

export function setExactTimestampMode(enabled) {
  exactTimestampMode = Boolean(enabled);
  return exactTimestampMode;
}

export function toggleExactTimestampMode() {
  exactTimestampMode = !exactTimestampMode;
  return exactTimestampMode;
}

/**
 * Parses an OCS MySQL datetime (`YYYY-MM-DD HH:MM:SS`) or ISO string safely.
 *
 * @param {string|Date|null|undefined} value
 * @returns {Date|null}
 */
export function parseOcsDate(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  if (!str) return null;
  // Normalize MySQL "YYYY-MM-DD HH:MM:SS" to ISO-like local timestamp
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)
    ? str.replace(' ', 'T')
    : str;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a concise human-readable relative time from `dateStr` to `now`.
 *
 * @param {string|Date|null|undefined} dateStr
 * @param {Date} [now=new Date()]
 * @returns {string}
 */
export function formatRelativeContact(dateStr, now = new Date()) {
  const date = parseOcsDate(dateStr);
  if (!date) return 'Never';

  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;

  const hours = Math.floor(diffMs / HOUR_MS);
  if (hours < 48) return `${hours}h ago`;

  const days = Math.floor(diffMs / DAY_MS);
  if (days < 60) return `${days}d ago`;

  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

/**
 * Formats a timestamp into a crisp local date & 24h time string (e.g. "Dec 27, 2026, 15:10").
 *
 * @param {string|Date|null|undefined} dateStr
 * @returns {string}
 */
export function formatExactDateTime(dateStr) {
  const date = parseOcsDate(dateStr);
  if (!date) return 'Never';

  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Returns the display label and tooltip for a clickable relative/exact timestamp.
 *
 * @param {string|Date|null|undefined} dateStr
 * @param {{ exact?: boolean, now?: Date }} [opts]
 */
export function formatTimestampDisplay(dateStr, { exact = exactTimestampMode, now = new Date() } = {}) {
  const rel = formatRelativeContact(dateStr, now);
  if (rel === 'Never') {
    const fallback = typeof dateStr === 'string' ? dateStr.trim() : '';
    return { label: fallback || 'Never', tooltip: fallback || 'Never', isValid: false };
  }
  const abs = formatExactDateTime(dateStr);
  return exact
    ? { label: abs, tooltip: `${rel} · Click for relative time`, isValid: true }
    : { label: rel, tooltip: `${abs} · Click for exact date & time`, isValid: true };
}

/**
 * Syncs all interactive `.fp-time-toggle` elements in the DOM with the current display mode.
 */
export function syncTimestampToggleElements(root = document) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll('.fp-time-toggle[data-ts]').forEach((el) => {
    const rawTs = el.dataset.ts;
    if (!rawTs) return;
    const { label, tooltip } = formatTimestampDisplay(rawTs);
    el.textContent = label;
    el.title = tooltip;
  });
}

/**
 * Computes OCS agent inventory health status from `lastCome` (`hardware.LASTCOME`).
 *
 * @param {string|Date|null|undefined} lastCome
 * @param {Date} [now=new Date()]
 */
export function computeInventoryHealth(lastCome, now = new Date()) {
  const date = parseOcsDate(lastCome);
  const relativeTime = formatRelativeContact(date, now);
  const exactTime = formatExactDateTime(date);

  if (!date) {
    return {
      status: 'inactive',
      label: 'Inactive',
      color: '#ef4444',
      badgeBg: 'rgba(239, 68, 68, 0.12)',
      badgeText: '#b91c1c',
      relativeTime: 'Never',
      exactTime: 'Never',
    };
  }

  const ageMs = Math.max(0, now.getTime() - date.getTime());
  if (ageMs <= ACTIVE_WINDOW_MS) {
    return {
      status: 'active',
      label: 'Active',
      color: '#10b981',
      badgeBg: 'rgba(16, 185, 129, 0.14)',
      badgeText: '#047857',
      relativeTime,
      exactTime,
    };
  }

  if (ageMs <= STALE_WINDOW_MS) {
    return {
      status: 'stale',
      label: 'Stale',
      color: '#f59e0b',
      badgeBg: 'rgba(245, 158, 11, 0.16)',
      badgeText: '#b45309',
      relativeTime,
      exactTime,
    };
  }

  return {
    status: 'inactive',
    label: 'Inactive',
    color: '#ef4444',
    badgeBg: 'rgba(239, 68, 68, 0.12)',
    badgeText: '#b91c1c',
    relativeTime,
    exactTime,
  };
}

/**
 * Merges live OCS asset records (indexed by `hardware_id`) into a furniture
 * node's `assigned_hardware` array without mutating the source arrays.
 *
 * @param {Array<Record<string, any>>} assignedList
 * @param {Array<Record<string, any>>} liveAssets
 * @returns {Array<Record<string, any>>}
 */
export function hydrateAssignedHardware(assignedList, liveAssets) {
  if (!Array.isArray(assignedList)) return [];
  const byId = new Map();
  for (const asset of liveAssets || []) {
    if (asset && asset.hardware_id !== undefined && asset.hardware_id !== null) {
      byId.set(String(asset.hardware_id), asset);
    }
  }

  return assignedList.map((entry) => {
    const obj = typeof entry === 'object' && entry !== null ? entry : { hardware_id: entry };
    const hwId = obj.hardware_id ?? obj.id;
    const live = hwId !== undefined && hwId !== null ? byId.get(String(hwId)) : null;
    if (!live) return { ...obj };

    return {
      ...obj,
      hardware_id: live.hardware_id,
      hardware_name: live.hardware_name || obj.hardware_name,
      ip: live.ip ?? obj.ip,
      mac: live.mac ?? obj.mac,
      description: live.description ?? obj.description,
      username: live.username ?? obj.username,
      last_come: live.last_come ?? obj.last_come ?? null,
      last_come_iso: live.last_come_iso ?? obj.last_come_iso ?? null,
      last_date: live.last_date ?? obj.last_date ?? null,
    };
  });
}
