/**
 * device-catalog.js — Single declarative registry for tabletop IT devices and chairs.
 *
 * Adding a new device requires only ONE entry in `DEVICE_REGISTRY`:
 * it automatically wires 4x SVG skin loading (`skins.js`), tabletop shadow
 * classification & height (`furniture.js`), and grouped Edit Inspector options
 * (`properties-panel.js`) — ready for contributor PRs and future OCS hardware
 * auto-inference (`bios.TYPE` + `monitors`).
 */

/**
 * Legacy device keys mapped transparently to neutral semantic IDs so existing
 * saved rooms never break when brand-specific names are retired from the UI.
 */
export const DEVICE_ALIASES = {
  macbook: 'laptop',
};

/**
 * Resolves any legacy device alias (e.g. `macbook` -> `laptop`) to its canonical ID.
 *
 * @param {string|null|undefined} id
 * @returns {string}
 */
export function normalizeDeviceId(id) {
  if (!id || id === 'none') return 'none';
  return DEVICE_ALIASES[id] || id;
}

/**
 * Shared ultra-minimalist CAD keyboard & mouse silhouette matching the redesigned
 * top-down Laptop aesthetic (ice-slate gradient, crisp hairline, 3 subtle key rows,
 * and delicate mouse scroll wheel). Uses a unique `sk-*` gradient ID per device SVG.
 */
function buildDesktopPeripherals(gradId, kbX, kbY, kbW = 35, mouseGap = 3.5) {
  const mX = kbX + kbW + mouseGap;
  const lineL = kbX + 3.5;
  const lineR = kbX + kbW - 3.5;
  const spaceL = kbX + 7;
  const spaceR = kbX + kbW - 7;
  return `
      <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
      <rect x="${kbX}" y="${kbY}" width="${kbW}" height="11" rx="2.4" fill="url(#${gradId})" stroke="#cbd5e1" stroke-width="0.9"/>
      <line x1="${lineL}" y1="${kbY + 3}" x2="${lineR}" y2="${kbY + 3}" stroke="#94a3b8" stroke-width="1.15" stroke-linecap="round" opacity="0.45"/>
      <line x1="${lineL}" y1="${kbY + 5.6}" x2="${lineR}" y2="${kbY + 5.6}" stroke="#94a3b8" stroke-width="1.15" stroke-linecap="round" opacity="0.45"/>
      <line x1="${spaceL}" y1="${kbY + 8.2}" x2="${spaceR}" y2="${kbY + 8.2}" stroke="#94a3b8" stroke-width="1.15" stroke-linecap="round" opacity="0.45"/>
      <rect x="${mX}" y="${kbY + 1.2}" width="7" height="9.2" rx="3.5" fill="url(#${gradId})" stroke="#cbd5e1" stroke-width="0.9"/>
      <line x1="${mX + 3.5}" y1="${kbY + 3.1}" x2="${mX + 3.5}" y2="${kbY + 5.2}" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round" opacity="0.55"/>`;
}

/**
 * Declarative tabletop & infrastructure IT device registry (1 px = 1 cm scale).
 *
 * Fields:
 * - id: stable canonical key stored in `layout.device`
 * - label: neutral English UI label (no vendor trademarks)
 * - category: dropdown group label (`Workstations` | `Peripherals` | `Infrastructure`)
 * - heightCm: approximate physical height in cm for proportional shadow depth
 * - surface: whether it rests on a desk/table/wall (crisp surface contact shadow)
 * - selectable: whether it appears in the Inspector Device dropdown
 * - tables: `'all'` (desks + meeting tables) or `'desk'` (workstations only)
 * - svg: clean top-down CAD SVG using ice-white & soft-slate palette
 */
export const DEVICE_REGISTRY = [
  // ── Workstations ──────────────────────────────────────────────────────────
  {
    id: 'desktop_single',
    label: '1 Monitor',
    category: 'Workstations',
    heightCm: 45,
    surface: true,
    selectable: true,
    tables: 'desk',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="36" viewBox="0 0 56 36">
      <rect x="6" y="3" width="44" height="9" rx="3" fill="#1e293b"/>
      <rect x="25" y="12" width="6" height="5" fill="#475569"/>
      <rect x="20" y="17" width="16" height="3.5" rx="1.75" fill="#64748b"/>${buildDesktopPeripherals('sk-dkb-s', 9, 24, 34, 3)}
    </svg>`,
  },
  {
    id: 'desktop_dual',
    label: '2 Monitors',
    category: 'Workstations',
    heightCm: 45,
    surface: true,
    selectable: true,
    tables: 'desk',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="46" viewBox="0 0 100 46">
      <g transform="translate(3, 6) rotate(-10 22 5)">
        <rect x="0" y="0" width="44" height="9" rx="3" fill="#1e293b"/>
        <rect x="19" y="9" width="6" height="5" fill="#475569"/>
        <rect x="14" y="14" width="16" height="3.5" rx="1.75" fill="#64748b"/>
      </g>
      <g transform="translate(53, 6) rotate(10 22 5)">
        <rect x="0" y="0" width="44" height="9" rx="3" fill="#1e293b"/>
        <rect x="19" y="9" width="6" height="5" fill="#475569"/>
        <rect x="14" y="14" width="16" height="3.5" rx="1.75" fill="#64748b"/>
      </g>${buildDesktopPeripherals('sk-dkb-d', 30, 32, 35, 3.5)}
    </svg>`,
  },
  {
    id: 'desktop_triple',
    label: '3 Monitors',
    category: 'Workstations',
    heightCm: 45,
    surface: true,
    selectable: true,
    tables: 'desk',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="122" height="48" viewBox="0 0 122 48">
      <g transform="translate(3, 12) rotate(-16 19 4.5)">
        <rect x="0" y="0" width="38" height="8" rx="2.8" fill="#1e293b"/>
        <rect x="16" y="8" width="6" height="4.5" fill="#475569"/>
      </g>
      <g transform="translate(41, 3)">
        <rect x="0" y="0" width="40" height="8.5" rx="2.8" fill="#1e293b"/>
        <rect x="17" y="8.5" width="6" height="5" fill="#475569"/>
        <rect x="12" y="13.5" width="16" height="3.5" rx="1.75" fill="#64748b"/>
      </g>
      <g transform="translate(81, 12) rotate(16 19 4.5)">
        <rect x="0" y="0" width="38" height="8" rx="2.8" fill="#1e293b"/>
        <rect x="16" y="8" width="6" height="4.5" fill="#475569"/>
      </g>${buildDesktopPeripherals('sk-dkb-t', 41, 34, 35, 3.5)}
    </svg>`,
  },
  {
    id: 'desktop_ultrawide',
    label: 'Ultrawide',
    category: 'Workstations',
    heightCm: 45,
    surface: true,
    selectable: true,
    tables: 'desk',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="92" height="38" viewBox="0 0 92 38">
      <rect x="4" y="3" width="84" height="9" rx="3" fill="#1e293b"/>
      <rect x="42.5" y="12" width="7" height="5" fill="#475569"/>
      <rect x="34" y="17" width="24" height="3.5" rx="1.75" fill="#64748b"/>${buildDesktopPeripherals('sk-dkb-u', 24, 25, 36, 3.5)}
    </svg>`,
  },
  {
    id: 'laptop',
    label: 'Laptop',
    category: 'Workstations',
    heightCm: 5,
    surface: true,
    selectable: true,
    tables: 'all',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="34" viewBox="0 0 46 34">
      <defs><linearGradient id="sk-lap" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
      <rect x="2" y="6" width="42" height="26.5" rx="3.5" fill="url(#sk-lap)" stroke="#cbd5e1" stroke-width="1"/>
      <rect x="2" y="1.5" width="42" height="5.5" rx="2.2" fill="#1e293b"/>
      <rect x="6" y="10.5" width="34" height="11.5" rx="1.8" fill="#cbd5e1" opacity="0.65"/>
      <line x1="8.5" y1="13.5" x2="37.5" y2="13.5" stroke="#94a3b8" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
      <line x1="8.5" y1="16.2" x2="37.5" y2="16.2" stroke="#94a3b8" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
      <line x1="10.5" y1="19" x2="35.5" y2="19" stroke="#94a3b8" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
      <rect x="16.5" y="24" width="13" height="6" rx="1.6" fill="#cbd5e1" opacity="0.8"/>
    </svg>`,
  },
  {
    id: 'laptop_monitor',
    label: 'Laptop + Monitor',
    category: 'Workstations',
    heightCm: 45,
    surface: true,
    selectable: true,
    tables: 'desk',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="40" viewBox="0 0 96 40">
      <defs><linearGradient id="sk-lapm" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
      <g transform="translate(2, 9) rotate(-8 22 9)">
        <rect x="0" y="0" width="44" height="9" rx="3" fill="#1e293b"/>
        <rect x="19" y="9" width="6" height="5" fill="#475569"/>
        <rect x="14" y="14" width="16" height="3.5" rx="1.75" fill="#64748b"/>
      </g>
      <g transform="translate(50, 3) rotate(10 21 16)">
        <rect x="1" y="5.5" width="40" height="25.5" rx="3.2" fill="url(#sk-lapm)" stroke="#cbd5e1" stroke-width="1"/>
        <rect x="1" y="1" width="40" height="5.2" rx="2" fill="#1e293b"/>
        <rect x="5" y="9.8" width="32" height="11" rx="1.6" fill="#cbd5e1" opacity="0.65"/>
        <line x1="7.5" y1="12.6" x2="34.5" y2="12.6" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        <line x1="7.5" y1="15.3" x2="34.5" y2="15.3" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        <line x1="9.5" y1="18" x2="32.5" y2="18" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        <rect x="15" y="22.8" width="12" height="5.6" rx="1.5" fill="#cbd5e1" opacity="0.8"/>
      </g>
    </svg>`,
  },

  // ── Peripherals & Comms ───────────────────────────────────────────────────
  {
    id: 'printer_unit',
    label: 'Desk Printer',
    category: 'Peripherals',
    heightCm: 35,
    surface: true,
    selectable: true,
    tables: 'desk',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="36" viewBox="0 0 48 36">
      <rect x="7" y="1" width="34" height="11" rx="3" fill="#f8fafc"/>
      <rect x="1" y="11" width="46" height="20" rx="5" fill="#cbd5e1"/>
      <rect x="10" y="30" width="28" height="5" rx="1.5" fill="#ffffff"/>
      <circle cx="38" cy="17" r="2.2" fill="#38bdf8"/>
    </svg>`,
  },
  {
    id: 'conference_phone',
    label: 'Conference Phone',
    category: 'Peripherals',
    heightCm: 10,
    surface: true,
    selectable: true,
    tables: 'all',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10.5" fill="#334155"/>
      <circle cx="12" cy="12" r="4.5" fill="#1e293b"/>
      <circle cx="12" cy="12" r="2" fill="#38bdf8"/>
    </svg>`,
  },
  {
    id: 'tablet_kiosk',
    label: 'Tablet / Kiosk',
    category: 'Peripherals',
    heightCm: 15,
    surface: true,
    selectable: true,
    tables: 'all',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="26" viewBox="0 0 34 26">
      <rect x="11" y="1" width="12" height="5" rx="2" fill="#94a3b8"/>
      <rect x="2" y="4" width="30" height="20" rx="3.5" fill="#cbd5e1" stroke="#94a3b8" stroke-width="0.8"/>
      <rect x="4.5" y="6.5" width="25" height="15" rx="2" fill="#1e293b"/>
      <circle cx="17" cy="22.8" r="0.9" fill="#64748b"/>
    </svg>`,
  },

  // ── Non-desk Infrastructure Skins (used directly in racks/walls) ──────────
  {
    id: 'server_unit',
    label: 'Server Unit',
    category: 'Infrastructure',
    heightCm: 4,
    surface: true,
    selectable: false,
    tables: 'none',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="26" viewBox="0 0 80 26">
      <rect x="1" y="1" width="78" height="24" rx="4" fill="#e2e8f0"/>
      <circle cx="12" cy="13" r="3.5" fill="#10b981"/>
      <circle cx="23" cy="13" r="3.5" fill="#10b981"/>
      <rect x="36" y="8" width="35" height="10" rx="3" fill="#475569"/>
    </svg>`,
  },
  {
    id: 'switch_unit',
    label: 'Network Switch',
    category: 'Infrastructure',
    heightCm: 4,
    surface: true,
    selectable: false,
    tables: 'none',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20" viewBox="0 0 80 20">
      <rect x="1" y="1" width="78" height="18" rx="4" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1"/>
      <circle cx="14" cy="10" r="2.8" fill="#10b981"/>
      <circle cx="24" cy="10" r="2.8" fill="#10b981"/>
      <circle cx="34" cy="10" r="2.8" fill="#10b981"/>
      <circle cx="44" cy="10" r="2.8" fill="#f59e0b"/>
      <circle cx="54" cy="10" r="2.8" fill="#cbd5e1"/>
      <circle cx="64" cy="10" r="2.8" fill="#cbd5e1"/>
    </svg>`,
  },
  {
    id: 'monitor_wall',
    label: 'Wall Monitor',
    category: 'Infrastructure',
    heightCm: 5,
    surface: true,
    selectable: false,
    tables: 'none',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="14" viewBox="0 0 70 14">
      <rect x="1" y="2" width="68" height="10" rx="3.5" fill="#1e293b"/>
      <rect x="5" y="8.5" width="60" height="1.8" rx="0.9" fill="#475569"/>
    </svg>`,
  },
];

/**
 * Declarative workstation chair options for the Inspector dropdown.
 */
export const CHAIR_REGISTRY = [
  { id: 'office_chair', label: 'Office Chair', heightCm: 85 },
  { id: 'executive_chair', label: 'Executive Chair', heightCm: 95 },
];

/**
 * Builds the `SVG_DEVICES` map consumed by `skins.js`, including legacy aliases.
 */
export function buildDeviceSvgMap() {
  const map = {};
  for (const item of DEVICE_REGISTRY) {
    map[item.id] = item.svg;
  }
  for (const [alias, canonical] of Object.entries(DEVICE_ALIASES)) {
    if (map[canonical]) {
      map[alias] = map[canonical];
    }
  }
  map.none = '';
  return map;
}

/**
 * Builds height metadata (`{ [deviceId]: heightCm }`) for `furniture.js`.
 */
export function buildDeviceHeightMap() {
  const heights = {};
  for (const item of DEVICE_REGISTRY) {
    heights[item.id] = item.heightCm;
  }
  for (const [alias, canonical] of Object.entries(DEVICE_ALIASES)) {
    if (heights[canonical] !== undefined) {
      heights[alias] = heights[canonical];
    }
  }
  return heights;
}

/**
 * Builds the `Set` of surface-mounted device IDs for tabletop contact shadows.
 */
export function buildSurfaceDeviceTypeSet() {
  const set = new Set();
  for (const item of DEVICE_REGISTRY) {
    if (item.surface) set.add(item.id);
  }
  for (const [alias, canonical] of Object.entries(DEVICE_ALIASES)) {
    if (set.has(canonical)) set.add(alias);
  }
  return set;
}

/**
 * Returns grouped options for the custom Inspector Device dropdown, filtered
 * cleanly for either standard workstation desks or meeting tables.
 *
 * @param {'desk'|'meeting'} [scope='desk']
 * @returns {Array<{ label?: string, options: Array<{ value: string, label: string }> }>}
 */
export function getDeviceSelectGroups(scope = 'desk') {
  const groups = [{ options: [{ value: 'none', label: 'None' }] }];
  const byCategory = new Map();

  for (const item of DEVICE_REGISTRY) {
    if (!item.selectable) continue;
    if (scope === 'meeting' && item.tables !== 'all') continue;
    if (scope === 'desk' && item.tables !== 'desk' && item.tables !== 'all') continue;

    if (!byCategory.has(item.category)) {
      byCategory.set(item.category, []);
    }
    byCategory.get(item.category).push({ value: item.id, label: item.label });
  }

  for (const [category, options] of byCategory.entries()) {
    groups.push({ label: category, options });
  }
  return groups;
}

/**
 * Returns options for the custom Inspector Chair dropdown.
 */
export function getChairSelectGroups() {
  return [
    {
      options: [
        { value: 'none', label: 'None' },
        ...CHAIR_REGISTRY.map((c) => ({ value: c.id, label: c.label })),
      ],
    },
  ];
}
