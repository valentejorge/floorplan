/**
 * Modular SkinManager — Ultra-Minimalist Modern CAD Asset Library (1 px = 1 cm).
 *
 * Unified visual grammar:
 * - Pure ice-white & soft-slate surfaces with subtle top-left gradients
 * - Zero heavy dark strokes; crisp 1px hairlines only where needed
 * - Single shared chair silhouette across office, executive, and meeting sets
 * - Unique gradient IDs per SVG so inline sidebar cards never collide
 */

export const SVG_ARCH = {
  // Real 1px = 1cm scale: 80cm interior/office door leaf + 5px jamb margins (90x90)
  door: `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90" viewBox="0 0 90 90">
    <rect x="5" y="80" width="80" height="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
    <path d="M5,5 L5,85 L85,85 A80,80 0 0,0 5,5 Z" fill="rgba(59, 130, 246, 0.08)"/>
    <path d="M5,5 A80,80 0 0,1 85,85" fill="none" stroke="#60a5fa" stroke-width="1.4" stroke-dasharray="5 4"/>
    <line x1="5" y1="5" x2="5" y2="85" stroke="#334155" stroke-width="3.5" stroke-linecap="round"/>
    <rect x="3" y="80" width="4" height="10" rx="1" fill="#334155"/>
    <rect x="83" y="80" width="4" height="10" rx="1" fill="#334155"/>
  </svg>`,

  // Real 1px = 1cm scale: 120cm modern glass window
  window: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="12" viewBox="0 0 120 12">
    <rect width="120" height="12" rx="1" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
    <rect x="1" y="3.5" width="118" height="5" fill="#7dd3fc" opacity="0.55"/>
    <line x1="60" y1="0" x2="60" y2="12" stroke="#cbd5e1" stroke-width="1"/>
  </svg>`,
};

export const SVG_TABLES = {
  // ── Desks & Tables (Ice-White Minimalist) ──────────────────────────────────
  desk_small: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80">
    <defs><linearGradient id="sk-ds" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f1f5f9"/></linearGradient></defs>
    <rect x="1" y="1" width="118" height="78" rx="7" fill="url(#sk-ds)" stroke="#cbd5e1" stroke-width="1.2"/>
    <circle cx="60" cy="12" r="3" fill="#e2e8f0"/>
  </svg>`,

  desk_straight: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80" viewBox="0 0 160 80">
    <defs><linearGradient id="sk-dst" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f1f5f9"/></linearGradient></defs>
    <rect x="1" y="1" width="158" height="78" rx="7" fill="url(#sk-dst)" stroke="#cbd5e1" stroke-width="1.2"/>
    <circle cx="80" cy="12" r="3" fill="#e2e8f0"/>
  </svg>`,

  desk_l: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <defs><linearGradient id="sk-dl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f1f5f9"/></linearGradient></defs>
    <path d="M1,8C1,4.1,4.1,1,8,1H152C155.9,1,159,4.1,159,8V76C159,79.9,155.9,83,152,83H83V152C83,155.9,79.9,159,76,159H8C4.1,159,1,155.9,1,152V8Z" fill="url(#sk-dl)" stroke="#cbd5e1" stroke-width="1.2"/>
    <circle cx="18" cy="18" r="3.2" fill="#e2e8f0"/>
  </svg>`,

  desk_round: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
    <defs><radialGradient id="sk-dr" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef2f6"/></radialGradient></defs>
    <circle cx="60" cy="60" r="58.5" fill="url(#sk-dr)" stroke="#cbd5e1" stroke-width="1.2"/>
    <circle cx="60" cy="60" r="6" fill="#e2e8f0" opacity="0.7"/>
  </svg>`,

  meeting_table: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100" viewBox="0 0 240 100">
    <defs><linearGradient id="sk-mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef2f6"/></linearGradient></defs>
    <rect x="1" y="1" width="238" height="98" rx="49" fill="url(#sk-mt)" stroke="#cbd5e1" stroke-width="1.2"/>
    <rect x="82" y="47" width="76" height="6" rx="3" fill="#e2e8f0" opacity="0.8"/>
  </svg>`,

  reception_counter: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="80" viewBox="0 0 220 80">
    <defs><linearGradient id="sk-rc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f1f5f9"/></linearGradient></defs>
    <rect x="1" y="1" width="218" height="78" rx="10" fill="url(#sk-rc)" stroke="#cbd5e1" stroke-width="1.2"/>
    <rect x="1" y="54" width="218" height="25" rx="8" fill="#e2e8f0" opacity="0.7"/>
    <line x1="16" y1="54" x2="204" y2="54" stroke="#cbd5e1" stroke-width="1"/>
  </svg>`,

  coffee_table: `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60" viewBox="0 0 100 60">
    <defs><linearGradient id="sk-ct" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
    <rect x="1" y="1" width="98" height="58" rx="10" fill="url(#sk-ct)" stroke="#cbd5e1" stroke-width="1.1"/>
    <rect x="8" y="8" width="84" height="44" rx="6" fill="#ffffff" opacity="0.55"/>
  </svg>`,

  // ── IT & Network Infrastructure ────────────────────────────────────────────
  rack_cabinet: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">
    <defs><linearGradient id="sk-rk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs>
    <rect x="1" y="1" width="78" height="78" rx="6" fill="url(#sk-rk)"/>
    <rect x="9" y="9" width="62" height="62" rx="3" fill="#273449"/>
    <rect x="16" y="18" width="42" height="5" rx="2.5" fill="#475569"/>
    <rect x="16" y="37.5" width="42" height="5" rx="2.5" fill="#475569"/>
    <rect x="16" y="57" width="42" height="5" rx="2.5" fill="#475569"/>
    <circle cx="64" cy="20.5" r="2.2" fill="#10b981"/>
    <circle cx="64" cy="40" r="2.2" fill="#10b981"/>
    <circle cx="64" cy="59.5" r="2.2" fill="#38bdf8"/>
  </svg>`,

  printer_floor: `<svg xmlns="http://www.w3.org/2000/svg" width="66" height="66" viewBox="0 0 66 66">
    <defs><linearGradient id="sk-pf" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
    <rect x="3" y="3" width="60" height="60" rx="8" fill="url(#sk-pf)" stroke="#cbd5e1" stroke-width="1.2"/>
    <rect x="10" y="9" width="46" height="34" rx="4" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>
    <rect x="10" y="48" width="32" height="9" rx="3" fill="#cbd5e1"/>
    <circle cx="52" cy="52.5" r="2.8" fill="#38bdf8"/>
  </svg>`,

  wifi_ap: `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
    <circle cx="18" cy="18" r="16.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.1"/>
    <circle cx="18" cy="18" r="9.5" fill="none" stroke="#38bdf8" stroke-width="1.8" opacity="0.85"/>
    <circle cx="18" cy="18" r="2.5" fill="#e2e8f0"/>
  </svg>`,

  tv_wall: `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="14" viewBox="0 0 140 14">
    <rect x="1" y="2" width="138" height="10" rx="4" fill="#1e293b"/>
    <rect x="6" y="8" width="128" height="2" rx="1" fill="#475569"/>
  </svg>`,

  whiteboard: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="14" viewBox="0 0 160 14">
    <rect x="1" y="2" width="158" height="8" rx="3" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.1"/>
    <rect x="46" y="10" width="68" height="3" rx="1.5" fill="#94a3b8"/>
  </svg>`,

  // ── Lounge, Storage & Office Utilities ─────────────────────────────────────
  sofa: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60">
    <defs><linearGradient id="sk-sf" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#eef2f6"/></linearGradient></defs>
    <!-- Clean architectural frame: slim arms + backrest -->
    <rect x="1" y="1" width="118" height="58" rx="9" fill="#cbd5e1"/>
    <!-- Two crisp inset seat cushions -->
    <rect x="12" y="14" width="46.5" height="43" rx="6" fill="url(#sk-sf)"/>
    <rect x="61.5" y="14" width="46.5" height="43" rx="6" fill="url(#sk-sf)"/>
    <!-- Subtle top backrest bolster -->
    <rect x="12" y="3" width="96" height="9" rx="4.5" fill="#94a3b8" opacity="0.55"/>
  </svg>`,

  armchair: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <defs><linearGradient id="sk-ac" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#eef2f6"/></linearGradient></defs>
    <!-- Matching modern minimalist frame -->
    <rect x="2" y="2" width="60" height="60" rx="9" fill="#cbd5e1"/>
    <!-- Single centered plush seat cushion -->
    <rect x="13" y="15" width="38" height="44" rx="6" fill="url(#sk-ac)"/>
    <!-- Subtle backrest bolster -->
    <rect x="13" y="4" width="38" height="9" rx="4.5" fill="#94a3b8" opacity="0.55"/>
  </svg>`,

  sofa_l: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="140" viewBox="0 0 180 140">
    <defs><linearGradient id="sk-sfl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#eef2f6"/></linearGradient></defs>
    <!-- Clean architectural L-frame -->
    <path d="M10,1 H170 A9,9 0 0,1 179,10 V51 A9,9 0 0,1 170,60 H60 V130 A9,9 0 0,1 51,139 H10 A9,9 0 0,1 1,130 V10 A9,9 0 0,1 10,1 Z" fill="#cbd5e1"/>
    <!-- North & West continuous slim backrest bolsters -->
    <rect x="14" y="3" width="154" height="9" rx="4.5" fill="#94a3b8" opacity="0.55"/>
    <rect x="3" y="14" width="9" height="114" rx="4.5" fill="#94a3b8" opacity="0.55"/>
    <!-- Crisp modular seat cushions with uniform 3px seams -->
    <rect x="14" y="14" width="44" height="44" rx="5" fill="url(#sk-sfl)"/>
    <rect x="61" y="14" width="52" height="44" rx="5" fill="url(#sk-sfl)"/>
    <rect x="116" y="14" width="52" height="44" rx="5" fill="url(#sk-sfl)"/>
    <rect x="14" y="61" width="44" height="33" rx="5" fill="url(#sk-sfl)"/>
    <rect x="14" y="97" width="44" height="31" rx="5" fill="url(#sk-sfl)"/>
  </svg>`,

  cabinet: `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="44" viewBox="0 0 100 44">
    <defs><linearGradient id="sk-cb" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
    <rect x="1" y="1" width="98" height="42" rx="5" fill="url(#sk-cb)" stroke="#cbd5e1" stroke-width="1.1"/>
    <line x1="50" y1="4" x2="50" y2="40" stroke="#e2e8f0" stroke-width="1.2"/>
    <rect x="20" y="36" width="12" height="2.5" rx="1.2" fill="#94a3b8"/>
    <rect x="68" y="36" width="12" height="2.5" rx="1.2" fill="#94a3b8"/>
  </svg>`,

  coffee_station: `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="54" viewBox="0 0 100 54">
    <defs><linearGradient id="sk-cs" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f1f5f9"/></linearGradient></defs>
    <rect x="1" y="1" width="98" height="52" rx="6" fill="url(#sk-cs)" stroke="#cbd5e1" stroke-width="1.1"/>
    <rect x="10" y="10" width="32" height="30" rx="5" fill="#334155"/>
    <rect x="15" y="15" width="22" height="12" rx="2.5" fill="#475569"/>
    <circle cx="62" cy="24" r="7" fill="#e2e8f0"/>
    <circle cx="62" cy="24" r="4" fill="#78350f" opacity="0.65"/>
    <circle cx="81" cy="24" r="7" fill="#e2e8f0"/>
    <circle cx="81" cy="24" r="4" fill="#78350f" opacity="0.65"/>
  </svg>`,

  plant: `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 52 52">
    <circle cx="26" cy="26" r="18" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>
    <circle cx="20" cy="18" r="10" fill="#34d399" opacity="0.82"/>
    <circle cx="33" cy="20" r="9.5" fill="#10b981" opacity="0.85"/>
    <circle cx="28" cy="33" r="10" fill="#059669" opacity="0.82"/>
    <circle cx="17" cy="30" r="8.5" fill="#10b981" opacity="0.8"/>
    <circle cx="26" cy="25" r="7" fill="#6ee7b7" opacity="0.85"/>
  </svg>`,

  ac_unit: `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="120" viewBox="0 0 50 120">
    <defs><linearGradient id="sk-acu" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs>
    <rect x="1" y="1" width="48" height="118" rx="7" fill="url(#sk-acu)" stroke="#cbd5e1" stroke-width="1.1"/>
    <rect x="10" y="14" width="30" height="92" rx="4" fill="#f1f5f9"/>
    <line x1="15" y1="26" x2="35" y2="26" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
    <line x1="15" y1="36" x2="35" y2="36" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
    <line x1="15" y1="46" x2="35" y2="46" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
    <circle cx="25" cy="96" r="2.5" fill="#38bdf8"/>
  </svg>`,

  water_cooler: `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 46 46">
    <defs><linearGradient id="sk-wc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f1f5f9"/></linearGradient></defs>
    <rect x="2" y="2" width="42" height="42" rx="7" fill="url(#sk-wc)" stroke="#cbd5e1" stroke-width="1.1"/>
    <circle cx="23" cy="21" r="11.5" fill="#f0f9ff" stroke="#bae6fd" stroke-width="1.2"/>
    <circle cx="23" cy="21" r="3.5" fill="#e0f2fe"/>
    <circle cx="19" cy="38.5" r="1.6" fill="#38bdf8"/>
    <circle cx="27" cy="38.5" r="1.6" fill="#f87171"/>
  </svg>`,

  restroom_toilet: `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="66" viewBox="0 0 44 66">
    <rect x="4" y="2" width="36" height="16" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.1"/>
    <rect x="6" y="18" width="32" height="45" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.1"/>
    <ellipse cx="22" cy="40" rx="10" ry="14" fill="#f1f5f9"/>
  </svg>`,

  restroom_sink: `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="46" viewBox="0 0 60 46">
    <rect x="2" y="2" width="56" height="42" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.1"/>
    <rect x="10" y="10" width="40" height="26" rx="10" fill="#f1f5f9"/>
    <circle cx="30" cy="23" r="3" fill="#cbd5e1"/>
    <rect x="28" y="4" width="4" height="8" rx="2" fill="#94a3b8"/>
  </svg>`,

  office_partition_80: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="10" viewBox="0 0 80 10">
    <rect x="0.5" y="1" width="79" height="8" rx="4" fill="#94a3b8"/>
    <rect x="4" y="3.5" width="72" height="3" rx="1.5" fill="#cbd5e1"/>
  </svg>`,

  office_partition_160: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="10" viewBox="0 0 160 10">
    <rect x="0.5" y="1" width="159" height="8" rx="4" fill="#94a3b8"/>
    <rect x="4" y="3.5" width="152" height="3" rx="1.5" fill="#cbd5e1"/>
  </svg>`,

  none: ``,
};

// Shared ultra-minimalist borderless chair primitive (46x46) reused across all chair sets
const MINIMAL_CHAIR_UNIT = `
  <rect x="7" y="12" width="32" height="27" rx="8" fill="#475569"/>
  <rect x="3" y="16" width="4" height="17" rx="2" fill="#64748b"/>
  <rect x="39" y="16" width="4" height="17" rx="2" fill="#64748b"/>
  <rect x="9" y="3" width="28" height="8" rx="4" fill="#334155"/>
`;

export const SVG_CHAIRS = {
  office_chair: `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 46 46">${MINIMAL_CHAIR_UNIT}</svg>`,

  executive_chair: `<svg xmlns="http://www.w3.org/2000/svg" width="54" height="54" viewBox="0 0 54 54">
    <rect x="8" y="13" width="38" height="33" rx="10" fill="#334155"/>
    <rect x="3" y="18" width="5" height="21" rx="2.5" fill="#475569"/>
    <rect x="46" y="18" width="5" height="21" rx="2.5" fill="#475569"/>
    <rect x="10" y="3" width="34" height="9" rx="4.5" fill="#1e293b"/>
  </svg>`,

  meeting_chairs_4: `<svg xmlns="http://www.w3.org/2000/svg" width="212" height="212" viewBox="0 0 212 212">
    <g transform="translate(83, 6)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(83, 160) rotate(180 23 23)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(6, 83) rotate(270 23 23)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(160, 83) rotate(90 23 23)">${MINIMAL_CHAIR_UNIT}</g>
  </svg>`,

  meeting_chairs_6: `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="190" viewBox="0 0 260 190">
    <g transform="translate(43, 6)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(107, 6)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(171, 6)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(43, 138) rotate(180 23 23)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(107, 138) rotate(180 23 23)">${MINIMAL_CHAIR_UNIT}</g>
    <g transform="translate(171, 138) rotate(180 23 23)">${MINIMAL_CHAIR_UNIT}</g>
  </svg>`,

  none: ``,
};

export const SVG_DEVICES = {
  desktop_single: `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="36" viewBox="0 0 56 36">
    <rect x="6" y="3" width="44" height="9" rx="3" fill="#1e293b"/>
    <rect x="25" y="12" width="6" height="5" fill="#475569"/>
    <rect x="20" y="17" width="16" height="3.5" rx="1.75" fill="#64748b"/>
    <rect x="10" y="24" width="34" height="11" rx="2.5" fill="#e2e8f0"/>
    <rect x="47" y="25.5" width="7" height="9" rx="3.5" fill="#cbd5e1"/>
  </svg>`,

  desktop_dual: `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="46" viewBox="0 0 100 46">
    <g transform="translate(3, 6) rotate(-10 22 5)">
      <rect x="0" y="0" width="44" height="9" rx="3" fill="#1e293b"/>
      <rect x="19" y="9" width="6" height="5" fill="#475569"/>
      <rect x="14" y="14" width="16" height="3.5" rx="1.75" fill="#64748b"/>
    </g>
    <g transform="translate(53, 6) rotate(10 22 5)">
      <rect x="0" y="0" width="44" height="9" rx="3" fill="#1e293b"/>
      <rect x="19" y="9" width="6" height="5" fill="#475569"/>
      <rect x="14" y="14" width="16" height="3.5" rx="1.75" fill="#64748b"/>
    </g>
    <rect x="31" y="32" width="35" height="11" rx="2.5" fill="#e2e8f0"/>
    <rect x="70" y="33.5" width="7" height="9" rx="3.5" fill="#cbd5e1"/>
  </svg>`,

  laptop: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="36" viewBox="0 0 48 36">
    <rect x="1" y="1" width="46" height="22" rx="4" fill="#64748b"/>
    <rect x="3.5" y="3.5" width="41" height="17" rx="2" fill="#1e293b"/>
    <rect x="1" y="23.5" width="46" height="11.5" rx="3.5" fill="#cbd5e1"/>
    <rect x="18" y="26.5" width="12" height="5" rx="1.5" fill="#94a3b8"/>
  </svg>`,

  macbook: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="36" viewBox="0 0 48 36">
    <rect x="1" y="1" width="46" height="22" rx="4" fill="#cbd5e1"/>
    <rect x="3.5" y="3.5" width="41" height="17" rx="2" fill="#1e293b"/>
    <rect x="1" y="23.5" width="46" height="11.5" rx="3.5" fill="#e2e8f0"/>
    <rect x="18" y="26.5" width="12" height="5" rx="1.5" fill="#cbd5e1"/>
  </svg>`,

  server_unit: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="26" viewBox="0 0 80 26">
    <rect x="1" y="1" width="78" height="24" rx="4" fill="#e2e8f0"/>
    <circle cx="12" cy="13" r="3.5" fill="#10b981"/>
    <circle cx="23" cy="13" r="3.5" fill="#10b981"/>
    <rect x="36" y="8" width="35" height="10" rx="3" fill="#475569"/>
  </svg>`,

  switch_unit: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20" viewBox="0 0 80 20">
    <rect x="1" y="1" width="78" height="18" rx="4" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1"/>
    <circle cx="14" cy="10" r="2.8" fill="#10b981"/>
    <circle cx="24" cy="10" r="2.8" fill="#10b981"/>
    <circle cx="34" cy="10" r="2.8" fill="#10b981"/>
    <circle cx="44" cy="10" r="2.8" fill="#f59e0b"/>
    <circle cx="54" cy="10" r="2.8" fill="#cbd5e1"/>
    <circle cx="64" cy="10" r="2.8" fill="#cbd5e1"/>
  </svg>`,

  printer_unit: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="36" viewBox="0 0 48 36">
    <rect x="7" y="1" width="34" height="11" rx="3" fill="#f8fafc"/>
    <rect x="1" y="11" width="46" height="20" rx="5" fill="#cbd5e1"/>
    <rect x="10" y="30" width="28" height="5" rx="1.5" fill="#ffffff"/>
    <circle cx="38" cy="17" r="2.2" fill="#38bdf8"/>
  </svg>`,

  monitor_wall: `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="14" viewBox="0 0 70 14">
    <rect x="1" y="2" width="68" height="10" rx="3.5" fill="#1e293b"/>
    <rect x="5" y="8.5" width="60" height="1.8" rx="0.9" fill="#475569"/>
  </svg>`,

  conference_phone: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10.5" fill="#334155"/>
    <circle cx="12" cy="12" r="4.5" fill="#1e293b"/>
    <circle cx="12" cy="12" r="2" fill="#38bdf8"/>
  </svg>`,

  none: ``,
};

const ALL_SVGS = { ...SVG_ARCH, ...SVG_TABLES, ...SVG_CHAIRS, ...SVG_DEVICES };

export class SkinManager {
  constructor() {
    this.imageCache = new Map();
  }

  async load() {
    const promises = Object.entries(ALL_SVGS).map(([key, svgStr]) => {
      if (!svgStr) return Promise.resolve();
      return new Promise((resolve, reject) => {
        // Extract original width/height
        const wMatch = svgStr.match(/width="(\d+)"/);
        const hMatch = svgStr.match(/height="(\d+)"/);

        const origW = wMatch ? parseInt(wMatch[1], 10) : 100;
        const origH = hMatch ? parseInt(hMatch[1], 10) : 100;

        // Create a 4x version for high-DPI rendering
        const scaledStr = svgStr
          .replace(/width="\d+"/, `width="${origW * 4}"`)
          .replace(/height="\d+"/, `height="${origH * 4}"`);

        const img = new Image();
        const svgBlob = new Blob([scaledStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);

        img.onload = () => {
          this.imageCache.set(key, { image: img, width: origW, height: origH });
          URL.revokeObjectURL(url);
          resolve();
        };

        img.onerror = () => {
          console.error(`Failed to load SVG for: ${key}`);
          URL.revokeObjectURL(url);
          reject(new Error(`SVG load error for ${key}`));
        };

        img.src = url;
      });
    });

    await Promise.all(promises);
  }

  getImage(key) {
    return this.imageCache.get(key) || null;
  }
}

export const skinManager = new SkinManager();
