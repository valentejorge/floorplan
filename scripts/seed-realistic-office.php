<?php

declare(strict_types=1);

/**
 * scripts/seed-realistic-office.php
 *
 * Replaces all AI-generated demo rooms across HQ Tower, Innovation Hub,
 * and Logistics Center in the development OCS database with realistic,
 * proportionally scaled (1px = 1cm) floorplans built to match the
 * calibrated Floorplan CAD library (160x80cm desks, 80cm doors, 120cm
 * windows, 80x80cm server racks).
 *
 * Preserves "IT Service Desk" (room 4) untouched and leaves NOC monitor
 * workstations (#27, #28) unmapped for Assets tab drag-and-drop testing.
 *
 * Usage:
 *   php -d extension=pdo_mysql scripts/seed-realistic-office.php
 *   php -d extension=pdo_mysql scripts/seed-realistic-office.php --only="AI Research & Data Center,UX/UI Design Studio"
 */

require_once __DIR__ . '/../dist/floorplan/require/MapEngine.php';

use Floorplan\MapEngine;

$host = getenv('FLOORPLAN_DEV_DB_HOST') ?: '127.0.0.1';
$port = getenv('FLOORPLAN_DEV_DB_PORT') ?: '3306';
$db   = getenv('FLOORPLAN_DEV_DB_NAME') ?: 'ocsweb';
$user = getenv('FLOORPLAN_DEV_DB_USER') ?: 'ocsuser';
$pass = getenv('FLOORPLAN_DEV_DB_PASS') ?: 'ocspass';

$pdo = new PDO(
    "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4",
    $user,
    $pass,
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]
);

$engine = new MapEngine($pdo);

/**
 * Populates realistic OCS Inventory user identities on existing hosts (#1..#30)
 * and seeds additional workstations/servers/printers (#31..#59) idempotently
 * so every room has realistic asset density, health variety, and subtle
 * corporate-sitcom / tech-culture usernames.
 */
function seedOcsInventory(PDO $pdo): int
{
    $now = time();
    $ts = static fn(int $hoursAgo): string => date('Y-m-d H:i:s', $now - ($hoursAgo * 3600));

    // 1. Enrich existing 30 hosts with subtle USERIDs (preserving existing IDs & IPs)
    $existingUsers = [
        1  => ['svc.postgres',     'Primary PostgreSQL & ERP Database Server'],
        2  => ['svc.nginx',        'Production Reverse Proxy & Web Cluster'],
        3  => ['svc.k8s',          'Production Application Microservices Node'],
        4  => ['svc.ldap',         'Primary Active Directory Domain Controller'],
        5  => ['svc.borg',         'Offsite Encrypted Backup & Snapshot Vault'],
        6  => ['svc.cuda',         '8x GPU Deep Learning Training Server'],
        7  => ['bertram.gilfoyle', 'Systems Architecture & SRE Workstation'],
        8  => ['dinesh.chugtai',   'Platform DevOps MacBook Pro'],
        9  => ['ada.lovelace',     'Principal ML Research Workstation'],
        10 => ['ron.swanson',      'Senior CAD & Spatial Architecture Tower'],
        11 => ['ben.wyatt',        'Structural CAD & Budget Modeling Tower'],
        12 => ['leslie.knope',     'Lead UX/UI Design Studio MacBook Pro'],
        13 => ['alan.turing',      'Applied AI & Inference Research Station'],
        14 => ['creed.bratton',    'Quality Assurance Verification Station'],
        15 => ['michael.scott',    'Executive CEO MacBook Pro'],
        16 => ['david.wallace',    'Chief Financial Officer Ultrabook'],
        17 => ['toby.flenderson',  'HR Director Corporate Laptop'],
        18 => ['holly.flax',       'Talent & People Operations Laptop'],
        19 => ['oscar.martinez',   'Senior Financial Analyst Workstation'],
        20 => ['jim.halpert',      'Engineering & Product Operations MacBook'],
        21 => ['richmond.avenal',  'Infrastructure Support Linux Laptop'],
        22 => ['jen.barber',       'IT Service Delivery Manager MacBook'],
        23 => ['pam.beesly',       'Front Desk Reception Workstation 1'],
        24 => ['erin.hannon',      'Front Desk Reception Workstation 2'],
        25 => ['roy.trenneman',    'Tier-2 IT Helpdesk Workstation 1'],
        26 => ['maurice.moss',     'Tier-2 IT Helpdesk Workstation 2'],
        27 => ['andy.bernard',     'Unassigned NOC Monitoring Terminal 1'],
        28 => ['ryan.howard',      'Unassigned NOC Monitoring Terminal 2'],
        29 => ['darryl.philbin',   'Warehouse Dispatch Operations Console'],
        30 => ['nate.nickerson',   'Inventory & Barcode Tracking Console'],
    ];

    $updHw = $pdo->prepare('UPDATE hardware SET USERID = ?, DESCRIPTION = ? WHERE ID = ?');
    foreach ($existingUsers as $id => [$userId, $desc]) {
        $updHw->execute([$userId, $desc, $id]);
    }

    // 2. Idempotently upsert 29 additional OCS hosts (#31..#59)
    // Columns: [id, name, user, os, osVer, cpu, ramMb, ip, gateway, mac, hoursAgo, desc]
    $newHosts = [
        // Software Engineering Open Space (#31..#38)
        [31, 'WS-ENG-BE01',        'richard.hendricks', 'Ubuntu Workstation',    '24.04 LTS', 'AMD Ryzen 9 7950X', 65536, '192.168.10.121', '192.168.10.1', 'F8:B1:56:00:1F:D9', 2,   'Backend Compression & Core API Station'],
        [32, 'WS-ENG-BE02',        'jared.dunn',        'Ubuntu Workstation',    '24.04 LTS', 'Intel Core i9-14900K', 32768, '192.168.10.122', '192.168.10.1', 'F8:B1:56:00:20:E0', 4,   'Backend Services & Release Station'],
        [33, 'WS-ENG-FE01',        'monica.hall',       'macOS Sonoma',          '14.6',      'Apple M3 Max',      65536, '192.168.10.123', '192.168.10.1', 'F8:B1:56:00:21:E7', 3,   'Frontend Architecture Mac Studio'],
        [34, 'LAPTOP-ENG-FE02',    'carla.walton',      'macOS Sonoma',          '14.6',      'Apple M3 Pro',      32768, '192.168.10.124', '192.168.10.1', 'F8:B1:56:00:22:EE', 120, 'Design Systems Frontend MacBook Pro'],
        [35, 'WS-ENG-DATA01',      'nelson.bighetti',   'Windows 11 Pro',        '23H2',      'Intel Core i7-13700', 32768, '192.168.10.125', '192.168.10.1', 'F8:B1:56:00:23:F5', 672, 'Data Pipeline Sandbox Workstation'],
        [36, 'WS-ENG-SEC01',       'elliot.alderson',   'Debian Linux',          '12.7',      'AMD Ryzen 9 7900',  65536, '192.168.10.126', '192.168.10.1', 'F8:B1:56:00:24:FC', 1,   'Application Security & Audit Station'],
        [37, 'WS-ENG-QA02',        'darlene.alderson',  'Ubuntu Workstation',    '24.04 LTS', 'AMD Ryzen 7 7800X', 32768, '192.168.10.127', '192.168.10.1', 'F8:B1:56:00:25:03', 5,   'Automated E2E & Load Testing Station'],
        [38, 'LAPTOP-ENG-MOB01',   'angela.moss',       'macOS Sonoma',          '14.6',      'Apple M3 Pro',      32768, '192.168.10.128', '192.168.10.1', 'F8:B1:56:00:26:0A', 6,   'Mobile & Cross-Platform Engineering Laptop'],

        // Executive Boardroom & Offices (#39..#40)
        [39, 'CONF-BOARDROOM01',   'svc.zoomroom',      'Ubuntu Server',         '24.04 LTS', 'Intel Core i5-1340P', 16384, '192.168.30.50',  '192.168.30.1', 'F8:B1:56:00:27:11', 1,   'Boardroom AV & Conference Controller'],
        [40, 'DESKTOP-EXEC-ASST',  'dwight.schrute',    'Windows 11 Pro',        '23H2',      'Intel Core i7-14700', 32768, '192.168.30.12',  '192.168.30.1', 'F8:B1:56:00:28:18', 2,   'Assistant to the Regional Manager Desktop'],

        // Finance & HR Suite (#41..#42)
        [41, 'DESKTOP-FIN-ACC01',  'angela.martin',     'Windows 11 Pro',        '23H2',      'Intel Core i7-13700', 16384, '192.168.30.31',  '192.168.30.1', 'F8:B1:56:00:29:1F', 3,   'Head of Accounting Ledger Workstation'],
        [42, 'DESKTOP-FIN-ACC02',  'kevin.malone',      'Windows 11 Pro',        '23H2',      'Intel Core i5-13500', 16384, '192.168.30.32',  '192.168.30.1', 'F8:B1:56:00:2A:26', 144, 'Accounts Payable Workstation'],

        // AI Research & Data Center (#43..#45)
        [43, 'SRV-AI-STOR01',      'svc.ceph',          'Ubuntu Server',         '24.04 LTS', 'AMD EPYC 9354',    262144, '10.0.2.51',      '10.0.2.1',     'F8:B1:56:00:2B:2D', 1,   'NVMe Dataset & Model Checkpoint Storage'],
        [44, 'SRV-AI-FABRIC01',    'svc.infiniband',    'Red Hat Enterprise Linux', '9.4',   'Intel Xeon Gold 6430', 131072, '10.0.2.52',    '10.0.2.1',     'F8:B1:56:00:2C:34', 2,   'InfiniBand High-Throughput Interconnect Node'],
        [45, 'LAPTOP-AI-BENCH01',  'grace.hopper',      'Ubuntu Workstation',    '24.04 LTS', 'AMD Ryzen 9 7940HS', 65536, '192.168.10.140', '192.168.10.1', 'F8:B1:56:00:2D:3B', 4,   'Model Evaluation & Compiler Benchmark Laptop'],

        // UX/UI Design Studio (#46..#47)
        [46, 'LAPTOP-UX-PROTO01',  'april.ludgate',     'macOS Sonoma',          '14.6',      'Apple M3 Pro',      32768, '192.168.20.22',  '192.168.20.1', 'F8:B1:56:00:2E:42', 110, 'Interactive Prototyping & QA MacBook'],
        [47, 'PRT-STUDIO-PLOT01',  'svc.cups',          'Embedded Linux',        '6.1',       'ARM Cortex-A53',     2048, '192.168.20.90',  '192.168.20.1', 'F8:B1:56:00:2F:49', 2,   'A0 Wide-Format Architectural Plotter'],

        // NOC - Network Operations Center (#48..#53)
        [48, 'DESKTOP-NOC-OP01',   'linus.torvalds',    'Fedora Workstation',    '41',        'AMD Ryzen 9 7950X', 65536, '192.168.40.12',  '192.168.40.1', 'F8:B1:56:00:30:50', 1,   'NOC Tier-1 Telemetry & BGP Console 01'],
        [49, 'DESKTOP-NOC-OP02',   'ken.thompson',      'Debian Linux',          '12.7',      'Intel Core i9-14900', 32768, '192.168.40.13',  '192.168.40.1', 'F8:B1:56:00:31:57', 2,   'NOC Tier-1 Packet Inspection Console 02'],
        [50, 'DESKTOP-NOC-SR01',   'dennis.ritchie',    'Ubuntu Workstation',    '24.04 LTS', 'Intel Core i9-14900', 65536, '192.168.40.14',  '192.168.40.1', 'F8:B1:56:00:32:5E', 3,   'Senior Incident Commander Console'],
        [51, 'SRV-CORE-RTR01',     'svc.netops',        'Linux Network OS',      '24.2',      'Intel Xeon D-2775TE', 65536, '10.0.40.1',     '10.0.40.254',  'F8:B1:56:00:33:65', 1,   'Campus Core Distribution Router A'],
        [52, 'SRV-FW-EDGE01',      'svc.secops',        'FreeBSD',               '14.1',      'Intel Xeon D-2752', 32768, '10.0.40.2',      '10.0.40.254',  'F8:B1:56:00:34:6C', 1,   'Perimeter High-Availability Firewall'],
        [53, 'LAPTOP-NOC-DIAG01',  'stanley.hudson',    'Windows 11 Pro',        '23H2',      'Intel Core i5-1345U', 16384, '192.168.40.20',  '192.168.40.1', 'F8:B1:56:00:35:73', 600, 'Telecom Bay Diagnostic Laptop'],

        // Warehouse & Dispatch Office (#54..#57)
        [54, 'PRT-LABEL-DOCK01',   'svc.zebra',         'Embedded Linux',        '5.15',      'ARM Cortex-A7',      1024, '192.168.50.30',  '192.168.50.1', 'F8:B1:56:00:36:7A', 2,   'Thermal Shipping Manifest & Barcode Printer'],
        [55, 'LAPTOP-PACK-BAY01',  'val.johnson',       'Windows 11 Enterprise', '23H2',      'Intel Core i5-1345U', 16384, '192.168.50.21',  '192.168.50.1', 'F8:B1:56:00:37:81', 3,   'Staging Bay North Packing Terminal'],
        [56, 'PRT-PACK-BAY02',     'svc.zebra',         'Embedded Linux',        '5.15',      'ARM Cortex-A7',      1024, '192.168.50.31',  '192.168.50.1', 'F8:B1:56:00:38:88', 130, 'Staging Bay South Parcel Labeler'],
        [57, 'SRV-RF-GATEWAY01',   'svc.wms',           'Ubuntu Server',         '24.04 LTS', 'Intel Xeon E-2388G', 32768, '10.0.50.5',      '10.0.50.1',    'F8:B1:56:00:39:8F', 1,   'Warehouse RF Scanner & WMS Gateway'],

        // Unmapped spare pool (#58..#59) — alongside #27 & #28 in Assets tab
        [58, 'LAPTOP-SPARE-01',    'kelly.kapoor',      'macOS Sonoma',          '14.6',      'Apple M3',          16384, '192.168.10.190', '192.168.10.1', 'F8:B1:56:00:3A:96', 5,   'Customer Relations Loaner MacBook Air'],
        [59, 'LAPTOP-SPARE-02',    'phyllis.vance',     'Windows 11 Pro',        '23H2',      'Intel Core i5-1345U', 16384, '192.168.10.191', '192.168.10.1', 'F8:B1:56:00:3B:9D', 150, 'Regional Sales Reserve Ultrabook'],
    ];

    $insHw = $pdo->prepare('
        INSERT INTO hardware (
            ID, DEVICEID, NAME, WORKGROUP, OSNAME, OSVERSION, PROCESSORT,
            PROCESSORS, MEMORY, IPADDR, LASTDATE, LASTCOME, FIDELITY,
            USERID, TYPE, DESCRIPTION, CHECKSUM, SSTATE, IPSRC
        ) VALUES (
            ?, ?, ?, "CORP.LOCAL", ?, ?, ?,
            0, ?, ?, ?, ?, 1,
            ?, 0, ?, ?, 0, ?
        )
        ON DUPLICATE KEY UPDATE
            NAME = VALUES(NAME),
            OSNAME = VALUES(OSNAME),
            OSVERSION = VALUES(OSVERSION),
            PROCESSORT = VALUES(PROCESSORT),
            MEMORY = VALUES(MEMORY),
            IPADDR = VALUES(IPADDR),
            LASTDATE = VALUES(LASTDATE),
            LASTCOME = VALUES(LASTCOME),
            USERID = VALUES(USERID),
            DESCRIPTION = VALUES(DESCRIPTION),
            IPSRC = VALUES(IPSRC)
    ');

    $delNet = $pdo->prepare('DELETE FROM networks WHERE HARDWARE_ID = ?');
    $insNet = $pdo->prepare('
        INSERT INTO networks (
            HARDWARE_ID, DESCRIPTION, MACADDR, IPADDRESS, IPMASK, IPGATEWAY, VIRTUALDEV
        ) VALUES (?, "Primary Gigabit Ethernet", ?, ?, "255.255.255.0", ?, 0)
    ');

    foreach ($newHosts as $h) {
        [$id, $name, $userId, $os, $osVer, $cpu, $ram, $ip, $gw, $mac, $hoursAgo, $desc] = $h;
        $lastCome = $ts($hoursAgo);
        $lastDate = $ts($hoursAgo + 1);
        $deviceId = "{$name}-2026-12-26";
        $checksum = 100000 + $id;

        $insHw->execute([
            $id, $deviceId, $name, $os, $osVer, $cpu,
            $ram, $ip, $lastDate, $lastCome,
            $userId, $desc, $checksum, $ip,
        ]);

        $delNet->execute([$id]);
        $insNet->execute([$id, $mac, $ip, $gw]);
    }

    return count($newHosts);
}

$seededHosts = seedOcsInventory($pdo);
echo "[ok] Enriched 30 existing OCS hosts with usernames and upserted {$seededHosts} additional hosts (total 59).\n";

/**
 * Helper to build a clean workstation furniture entry.
 */
function makeWorkstation(
    string $id,
    string $name,
    float $x,
    float $y,
    float $rotation,
    string $table = 'desk_straight',
    string $device = 'desktop_dual',
    string $chair = 'office_chair',
    ?int $hardwareId = null
): array {
    $assigned = $hardwareId ? [['hardware_id' => $hardwareId]] : [];
    return [
        'id' => $id,
        'name' => $name,
        'type' => $table,
        'x' => $x,
        'y' => $y,
        'rotation' => $rotation,
        'scaleX' => 1,
        'scaleY' => 1,
        'locked' => false,
        'layer' => 'furniture',
        'layout' => [
            'table' => $table,
            'device' => $device,
            'chair' => $chair,
            'rotation' => $rotation,
        ],
        'assigned_hardware' => $assigned,
    ];
}

/**
 * Helper to build a simple furniture or architectural opening item.
 */
function makeItem(
    string $id,
    string $name,
    string $type,
    float $x,
    float $y,
    float $rotation = 0,
    ?int $hardwareId = null
): array {
    $assigned = $hardwareId ? [['hardware_id' => $hardwareId]] : [];
    return [
        'id' => $id,
        'name' => $name,
        'type' => $type,
        'x' => $x,
        'y' => $y,
        'rotation' => $rotation,
        'scaleX' => 1,
        'scaleY' => 1,
        'locked' => false,
        'layer' => 'furniture',
        'layout' => null,
        'assigned_hardware' => $assigned,
    ];
}

/**
 * Extracts `assets` array from furniture items that have `assigned_hardware`.
 */
function extractAssets(array $furniture): array
{
    $assets = [];
    foreach ($furniture as $item) {
        foreach (($item['assigned_hardware'] ?? []) as $hw) {
            if (!empty($hw['hardware_id'])) {
                $assets[] = [
                    'hardware_id' => (int) $hw['hardware_id'],
                    'pos_x' => (float) $item['x'],
                    'pos_y' => (float) $item['y'],
                    'rotation' => (float) ($item['rotation'] ?? 0),
                ];
            }
        }
    }
    return $assets;
}

// Fetch existing rooms by name so IDs resolve cleanly
$roomIds = [];
foreach ($pdo->query("SELECT id, name FROM plugin_floorplan_locations WHERE type = 'room'") as $row) {
    $roomIds[$row['name']] = (int) $row['id'];
}

$layouts = [];

// ── 1. Main Lobby & Reception (10.0m x 6.4m) ─────────────────────────────────
$lobbyFurniture = [
    // Receptionist workstations facing south toward entrance
    makeWorkstation('f-rec-1', 'Reception Desk 1', 300, 240, 180, 'desk_straight', 'desktop_dual', 'office_chair', 23),
    makeWorkstation('f-rec-2', 'Reception Desk 2', 480, 240, 180, 'desk_straight', 'desktop_dual', 'office_chair', 24),
    // Visitor lounge on the right side
    makeItem('f-rec-sofa1', 'Visitor Sofa North', 'sofa', 880, 220, 180),
    makeItem('f-rec-sofa2', 'Visitor Sofa South', 'sofa', 880, 480, 0),
    makeItem('f-rec-table', 'Coffee Table', 'desk_round', 880, 350, 0),
    // Decor & amenities
    makeItem('f-rec-plant1', 'Lobby Plant NW', 'plant', 150, 150, 0),
    makeItem('f-rec-plant2', 'Lobby Plant NE', 'plant', 1040, 150, 0),
    makeItem('f-rec-plant3', 'Lobby Plant SW', 'plant', 150, 680, 0),
    makeItem('f-rec-cooler', 'Water Dispenser', 'water_cooler', 620, 150, 0),
    // Flush entrance door (south wall) + glass windows (north & south)
    makeItem('f-rec-door-main', 'Main Entrance Door', 'door', 390, 740, 0),
    makeItem('f-rec-door-back', 'Internal Hallway Door', 'door', 390, 100, 180),
    makeItem('f-rec-win-1', 'Front Window Left', 'window', 230, 740, 0),
    makeItem('f-rec-win-2', 'Front Window Right', 'window', 880, 740, 0),
];

$layouts['Main Lobby & Reception'] = [
    'width' => 1200,
    'height' => 840,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-rec-lobby', 'name' => 'Marble Lobby Tile', 'x' => 100, 'y' => 100, 'width' => 1000, 'height' => 640, 'fill' => '#e8e0d0', 'opacity' => 0.45, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-rec-desk', 'name' => 'Reception Wood Platform', 'x' => 160, 'y' => 130, 'width' => 460, 'height' => 230, 'fill' => '#c4b896', 'opacity' => 0.5, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-rec-lounge', 'name' => 'Visitor Waiting Carpet', 'x' => 700, 'y' => 140, 'width' => 360, 'height' => 440, 'fill' => '#8fa8c8', 'opacity' => 0.28, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-rec-ext', 'name' => 'Lobby Perimeter', 'wallType' => 'exterior', 'points' => [100, 100, 1100, 100, 1100, 740, 100, 740, 100, 100], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-rec-glass', 'name' => 'Lounge Glass Divider', 'wallType' => 'glass', 'points' => [680, 100, 680, 440], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $lobbyFurniture,
    ],
];

// ── 2. DevOps & Primary Server Room (10.4m x 6.8m) ───────────────────────────
$serverFurniture = [
    // Cold-Aisle Row of 5 aligned 19" Server Racks (80x80cm with 20cm spacing)
    makeItem('f-srv-r1', 'Rack 01 - Database', 'rack_cabinet', 180, 260, 0, 1),
    makeItem('f-srv-r2', 'Rack 02 - Web', 'rack_cabinet', 280, 260, 0, 2),
    makeItem('f-srv-r3', 'Rack 03 - App', 'rack_cabinet', 380, 260, 0, 3),
    makeItem('f-srv-r4', 'Rack 04 - AD / DC', 'rack_cabinet', 480, 260, 0, 4),
    makeItem('f-srv-r5', 'Rack 05 - Backup', 'rack_cabinet', 580, 260, 0, 5),
    // Precision HVAC cooling units on west & south walls
    makeItem('f-srv-ac1', 'CRAC Unit A', 'ac_unit', 135, 560, 0),
    makeItem('f-srv-ac2', 'CRAC Unit B', 'ac_unit', 560, 680, 90),
    // DevOps Monitoring Bay (east side behind glass wall)
    makeWorkstation('f-srv-dev1', 'DevOps Station 1', 900, 280, 0, 'desk_straight', 'desktop_dual', 'executive_chair', 7),
    makeWorkstation('f-srv-dev2', 'DevOps Station 2', 900, 520, 0, 'desk_straight', 'desktop_dual', 'executive_chair', 8),
    makeItem('f-srv-plant', 'Ops Plant', 'plant', 1070, 150, 0),
    // Access-controlled doors & observation window
    makeItem('f-srv-door-dc', 'Data Center Access Door', 'door', 700, 560, 270),
    makeItem('f-srv-door-ext', 'Corridor Entry Door', 'door', 920, 760, 0),
    makeItem('f-srv-win-1', 'North Window', 'window', 920, 80, 0),
];

$layouts['DevOps & Primary Server Room'] = [
    'width' => 1240,
    'height' => 840,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-srv-dc', 'name' => 'Raised Anti-Static Floor', 'x' => 80, 'y' => 80, 'width' => 620, 'height' => 680, 'fill' => '#8fa8c8', 'opacity' => 0.35, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-srv-ops', 'name' => 'DevOps Monitoring Carpet', 'x' => 700, 'y' => 80, 'width' => 420, 'height' => 680, 'fill' => '#9ab8a0', 'opacity' => 0.35, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-srv-ext', 'name' => 'Server Room Perimeter', 'wallType' => 'exterior', 'points' => [80, 80, 1120, 80, 1120, 760, 80, 760, 80, 80], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-srv-glass', 'name' => 'Acoustic Glass Partition', 'wallType' => 'glass', 'points' => [700, 80, 700, 760], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $serverFurniture,
    ],
];

// ── 3. Software Engineering Open Space (12.0m x 7.6m) ────────────────────────
$engFurniture = [
    // Squad Pod North (2x2 back-to-back with acoustic partition)
    makeWorkstation('f-eng-p1a', 'Squad A - Seat 1', 260, 220, 180, 'desk_straight', 'desktop_dual', 'office_chair', 31),
    makeWorkstation('f-eng-p1b', 'Squad A - Seat 2', 440, 220, 180, 'desk_straight', 'desktop_dual', 'office_chair', 32),
    makeItem('f-eng-div1', 'Pod A Divider', 'office_partition_160', 260, 270, 0),
    makeItem('f-eng-div2', 'Pod A Divider 2', 'office_partition_160', 440, 270, 0),
    makeWorkstation('f-eng-p1c', 'Squad A - Seat 3', 260, 320, 0, 'desk_straight', 'desktop_dual', 'office_chair', 33),
    makeWorkstation('f-eng-p1d', 'Squad A - Seat 4', 440, 320, 0, 'desk_straight', 'macbook', 'office_chair', 34),

    // Squad Pod South (2x2 back-to-back with acoustic partition)
    makeWorkstation('f-eng-p2a', 'Squad B - Seat 1', 260, 560, 180, 'desk_straight', 'desktop_dual', 'office_chair', 35),
    makeWorkstation('f-eng-p2b', 'Squad B - Seat 2', 440, 560, 180, 'desk_straight', 'desktop_dual', 'office_chair', 36),
    makeItem('f-eng-div3', 'Pod B Divider', 'office_partition_160', 260, 610, 0),
    makeItem('f-eng-div4', 'Pod B Divider 2', 'office_partition_160', 440, 610, 0),
    makeWorkstation('f-eng-p2c', 'Squad B - Seat 3', 260, 660, 0, 'desk_straight', 'desktop_single', 'office_chair', 37),
    makeWorkstation('f-eng-p2d', 'Squad B - Seat 4', 440, 660, 0, 'desk_straight', 'macbook', 'office_chair', 38),

    // Tech Lead Corner L-Desk (NE)
    makeWorkstation('f-eng-lead', 'Engineering Manager Desk', 1020, 220, 0, 'desk_l', 'macbook', 'executive_chair', 20),

    // Enclosed Glass Sprint / Huddle Room (SE) — chairs placed beneath table edge
    makeItem('f-eng-mchairs', 'Meeting Chairs', 'meeting_chairs_6', 980, 620, 0),
    makeItem('f-eng-meet', 'Sprint Meeting Table', 'meeting_table', 980, 620, 0),

    // Break Nook & Decor
    makeItem('f-eng-cooler', 'Water Cooler', 'water_cooler', 720, 140, 0),
    makeItem('f-eng-plant1', 'Office Plant NW', 'plant', 120, 130, 0),
    makeItem('f-eng-plant2', 'Office Plant NE', 'plant', 1220, 130, 0),

    // Flush doors & panoramic windows
    makeItem('f-eng-door-main', 'Main Floor Entry', 'door', 680, 820, 0),
    makeItem('f-eng-door-meet', 'Huddle Room Door', 'door', 760, 560, 90),
    makeItem('f-eng-win1', 'North Window 1', 'window', 280, 60, 0),
    makeItem('f-eng-win2', 'North Window 2', 'window', 520, 60, 0),
    makeItem('f-eng-win3', 'East Window', 'window', 1260, 260, 90),
];

$layouts['Software Engineering Open Space'] = [
    'width' => 1360,
    'height' => 880,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-eng-main', 'name' => 'Open Office Carpet', 'x' => 60, 'y' => 60, 'width' => 1200, 'height' => 760, 'fill' => '#9ab8a0', 'opacity' => 0.30, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-eng-huddle', 'name' => 'Sprint Room Carpet', 'x' => 760, 'y' => 440, 'width' => 500, 'height' => 380, 'fill' => '#d4cfc4', 'opacity' => 0.55, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-eng-ext', 'name' => 'Engineering Floor Perimeter', 'wallType' => 'exterior', 'points' => [60, 60, 1260, 60, 1260, 820, 60, 820, 60, 60], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-eng-huddle', 'name' => 'Sprint Room Glass Walls', 'wallType' => 'glass', 'points' => [760, 820, 760, 440, 1260, 440], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $engFurniture,
    ],
];

// ── 4. Executive Boardroom & Offices (9.6m x 6.4m) ───────────────────────────
$execFurniture = [
    makeWorkstation('f-exec-ceo', 'CEO Executive Desk', 280, 260, 0, 'desk_l', 'macbook', 'executive_chair', 15),
    makeItem('f-exec-sofa', 'Executive Sofa', 'sofa', 280, 580, 0),
    makeWorkstation('f-exec-asst', 'Executive Assistant Desk', 640, 200, 180, 'desk_small', 'desktop_dual', 'office_chair', 40),
    makeItem('f-exec-chairs', 'Boardroom Chairs', 'meeting_chairs_6', 780, 440, 0),
    makeItem('f-exec-board', 'Boardroom Table', 'meeting_table', 780, 440, 0),
    makeItem('f-exec-conf', 'Boardroom AV Controller', 'conference_phone', 780, 440, 0, 39),
    makeItem('f-exec-plant1', 'Corner Plant 1', 'plant', 150, 150, 0),
    makeItem('f-exec-plant2', 'Corner Plant 2', 'plant', 1000, 150, 0),
    makeItem('f-exec-door-1', 'Boardroom Entry Door', 'door', 780, 740, 0),
    makeItem('f-exec-door-2', 'CEO Office Door', 'door', 500, 560, 270),
    makeItem('f-exec-win-1', 'Executive Window 1', 'window', 280, 100, 0),
    makeItem('f-exec-win-2', 'Executive Window 2', 'window', 780, 100, 0),
];

$layouts['Executive Boardroom & Offices'] = [
    'width' => 1160,
    'height' => 840,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-exec-ceo', 'name' => 'CEO Hardwood Suite', 'x' => 100, 'y' => 100, 'width' => 400, 'height' => 640, 'fill' => '#c4b896', 'opacity' => 0.45, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-exec-board', 'name' => 'Boardroom Dark Carpet', 'x' => 500, 'y' => 100, 'width' => 560, 'height' => 640, 'fill' => '#7a9a8a', 'opacity' => 0.30, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-exec-ext', 'name' => 'Executive Suite Perimeter', 'wallType' => 'exterior', 'points' => [100, 100, 1060, 100, 1060, 740, 100, 740, 100, 100], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-exec-div', 'name' => 'CEO Office Partition', 'wallType' => 'glass', 'points' => [500, 100, 500, 740], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $execFurniture,
    ],
];

// ── 5. Finance & HR Suite (10.0m x 6.4m) ─────────────────────────────────────
$finFurniture = [
    // Finance & Accounting Wing (west)
    makeWorkstation('f-fin-cfo', 'CFO Desk', 240, 230, 0, 'desk_l', 'laptop', 'executive_chair', 16),
    makeWorkstation('f-fin-acc1', 'Accounting Lead Desk', 440, 240, 180, 'desk_small', 'desktop_dual', 'office_chair', 41),
    makeWorkstation('f-fin-an1', 'Finance Analyst Desk', 240, 560, 0, 'desk_straight', 'desktop_dual', 'office_chair', 19),
    makeWorkstation('f-fin-acc2', 'Accounts Payable Desk', 440, 560, 0, 'desk_small', 'desktop_single', 'office_chair', 42),
    // HR Wing (east)
    makeWorkstation('f-hr-dir', 'HR Director Desk', 840, 240, 0, 'desk_l', 'laptop', 'executive_chair', 17),
    makeWorkstation('f-hr-rec', 'HR Recruiter Desk', 840, 540, 0, 'desk_straight', 'laptop', 'office_chair', 18),
    makeItem('f-fin-plant', 'Suite Plant', 'plant', 640, 150, 0),
    makeItem('f-fin-door-main', 'Suite Main Door', 'door', 580, 740, 0),
    makeItem('f-fin-door-hr', 'HR Partition Door', 'door', 580, 480, 90),
    makeItem('f-fin-win1', 'Finance Window', 'window', 280, 100, 0),
    makeItem('f-fin-win2', 'HR Window', 'window', 840, 100, 0),
];

$layouts['Finance & HR Suite'] = [
    'width' => 1200,
    'height' => 840,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-fin-west', 'name' => 'Finance Wing Carpet', 'x' => 100, 'y' => 100, 'width' => 480, 'height' => 640, 'fill' => '#d4cfc4', 'opacity' => 0.45, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-fin-east', 'name' => 'HR Wing Carpet', 'x' => 580, 'y' => 100, 'width' => 520, 'height' => 640, 'fill' => '#dbb8a0', 'opacity' => 0.35, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-fin-ext', 'name' => 'Suite Perimeter', 'wallType' => 'exterior', 'points' => [100, 100, 1100, 100, 1100, 740, 100, 740, 100, 100], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-fin-div', 'name' => 'Finance / HR Wall', 'wallType' => 'interior', 'points' => [580, 100, 580, 620], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $finFurniture,
    ],
];

// ── 6. AI Research & Data Center (11.2m x 6.8m) ──────────────────────────────
$aiFurniture = [
    // GPU Compute Cold-Aisle Cage (west wing behind acoustic glass)
    makeItem('f-ai-r1', 'GPU Cluster Rack 01', 'rack_cabinet', 180, 250, 0, 6),
    makeItem('f-ai-r2', 'NVMe Storage Rack 02', 'rack_cabinet', 280, 250, 0, 43),
    makeItem('f-ai-r3', 'InfiniBand Core Rack 03', 'rack_cabinet', 380, 250, 0, 44),
    makeItem('f-ai-ac1', 'Liquid-Assist CRAC A', 'ac_unit', 120, 560, 0),
    makeItem('f-ai-ac2', 'Liquid-Assist CRAC B', 'ac_unit', 310, 715, 90),
    // ML Research Lab (east wing)
    makeWorkstation('f-ai-dev1', 'ML Researcher 1', 740, 240, 180, 'desk_straight', 'desktop_dual', 'executive_chair', 9),
    makeWorkstation('f-ai-dev2', 'ML Researcher 2', 960, 240, 180, 'desk_straight', 'desktop_dual', 'executive_chair', 13),
    makeWorkstation('f-ai-bench', 'Benchmarking Bench', 1060, 600, 0, 'desk_small', 'laptop', 'office_chair', 45),
    // Round Research Huddle Table — chairs tucked under circular edge
    makeItem('f-ai-hchairs', 'Huddle Chairs', 'meeting_chairs_4', 750, 560, 0),
    makeItem('f-ai-huddle', 'Research Huddle Table', 'desk_round', 750, 560, 0),
    makeItem('f-ai-phone', 'Conference Phone', 'conference_phone', 750, 560, 0),
    // Telemetry Wall Monitor & Amenities
    makeItem('f-ai-mon', 'GPU Telemetry Display', 'monitor_wall', 850, 98, 0),
    makeItem('f-ai-cooler', 'Water Dispenser', 'water_cooler', 600, 140, 0),
    makeItem('f-ai-plant', 'Lab Corner Plant', 'plant', 1140, 140, 0),
    // Doors & Windows
    makeItem('f-ai-door-main', 'Lab Entry Door', 'door', 760, 760, 0),
    makeItem('f-ai-door-cage', 'GPU Cage Access Door', 'door', 540, 560, 270),
    makeItem('f-ai-win1', 'North Lab Window 1', 'window', 740, 80, 0),
    makeItem('f-ai-win2', 'North Lab Window 2', 'window', 980, 80, 0),
    makeItem('f-ai-win3', 'East Lab Window', 'window', 1200, 420, 90),
];

$layouts['AI Research & Data Center'] = [
    'width' => 1280,
    'height' => 840,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-ai-cage', 'name' => 'GPU Raised Anti-Static Floor', 'x' => 80, 'y' => 80, 'width' => 460, 'height' => 680, 'fill' => '#8fa8c8', 'opacity' => 0.36, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-ai-lab', 'name' => 'AI Research Lab Floor', 'x' => 540, 'y' => 80, 'width' => 660, 'height' => 680, 'fill' => '#9ab8a0', 'opacity' => 0.28, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-ai-ext', 'name' => 'R&D Lab Perimeter', 'wallType' => 'exterior', 'points' => [80, 80, 1200, 80, 1200, 760, 80, 760, 80, 80], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-ai-glass', 'name' => 'GPU Cage Glass Wall', 'wallType' => 'glass', 'points' => [540, 80, 540, 760], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $aiFurniture,
    ],
];

// ── 7. UX/UI Design Studio (11.6m x 7.2m) ────────────────────────────────────
$uxFurniture = [
    // UX Lead Corner L-Desk (NW)
    makeWorkstation('f-ux-lead', 'UX Lead Studio Desk', 250, 240, 0, 'desk_l', 'macbook', 'executive_chair', 12),
    // CAD / Architecture Dual-Monitor Pod (SW)
    makeWorkstation('f-ux-cad1', 'CAD Architect Desk 1', 260, 540, 180, 'desk_straight', 'desktop_dual', 'executive_chair', 10),
    makeWorkstation('f-ux-cad2', 'CAD Architect Desk 2', 460, 540, 180, 'desk_straight', 'desktop_dual', 'executive_chair', 11),
    makeItem('f-ux-div1', 'Studio Pod Divider 1', 'office_partition_160', 260, 590, 0),
    makeItem('f-ux-div2', 'Studio Pod Divider 2', 'office_partition_160', 460, 590, 0),
    makeWorkstation('f-ux-proto', 'Prototype Testing Desk', 260, 640, 0, 'desk_straight', 'macbook', 'office_chair', 46),
    makeWorkstation('f-ux-print', 'Plotter & Print Station', 460, 640, 0, 'desk_small', 'printer_unit', 'none', 47),
    // Design Critique Table (NE)
    makeItem('f-ux-cchairs', 'Critique Chairs', 'meeting_chairs_6', 960, 250, 0),
    makeItem('f-ux-critique', 'Design Critique Table', 'meeting_table', 960, 250, 0),
    makeItem('f-ux-cphone', 'Studio Speakerphone', 'conference_phone', 960, 250, 0),
    makeItem('f-ux-display', 'Critique Display Wall', 'monitor_wall', 1222, 250, 90),
    // Creative Lounge (SE)
    makeItem('f-ux-sofa1', 'Studio Sofa West', 'sofa', 900, 620, 90),
    makeItem('f-ux-sofa2', 'Studio Sofa East', 'sofa', 1160, 620, 270),
    makeItem('f-ux-coffee', 'Lounge Table', 'desk_round', 1030, 620, 0),
    // Decor & Amenities
    makeItem('f-ux-cooler', 'Water Dispenser', 'water_cooler', 660, 135, 0),
    makeItem('f-ux-plant1', 'Studio Plant NW', 'plant', 130, 130, 0),
    makeItem('f-ux-plant2', 'Studio Plant NE', 'plant', 1190, 130, 0),
    makeItem('f-ux-plant3', 'Studio Plant SE', 'plant', 1190, 750, 0),
    // Entry Door & Panoramic Studio Windows
    makeItem('f-ux-door', 'Studio Main Door', 'door', 680, 800, 0),
    makeItem('f-ux-win1', 'North Window 1', 'window', 280, 80, 0),
    makeItem('f-ux-win2', 'North Window 2', 'window', 560, 80, 0),
    makeItem('f-ux-win3', 'North Window 3', 'window', 960, 80, 0),
    makeItem('f-ux-win4', 'West Window', 'window', 80, 420, 90),
];

$layouts['UX/UI Design Studio'] = [
    'width' => 1320,
    'height' => 880,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-ux-main', 'name' => 'Studio Hardwood Floor', 'x' => 80, 'y' => 80, 'width' => 1160, 'height' => 720, 'fill' => '#c4b896', 'opacity' => 0.36, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-ux-lounge', 'name' => 'Creative Lounge Rug', 'x' => 800, 'y' => 440, 'width' => 440, 'height' => 360, 'fill' => '#dbb8a0', 'opacity' => 0.44, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-ux-ext', 'name' => 'Design Studio Perimeter', 'wallType' => 'exterior', 'points' => [80, 80, 1240, 80, 1240, 800, 80, 800, 80, 80], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-ux-div', 'name' => 'Lounge Glass Screen', 'wallType' => 'glass', 'points' => [800, 440, 800, 800], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $uxFurniture,
    ],
];

// ── 8. NOC - Network Operations Center (11.6m x 7.2m) ────────────────────────
// Keeps #27 (DESKTOP-NOC-MON01) and #28 (DESKTOP-NOC-MON02) unmapped so users
// can drag them straight from the Assets tab onto these NOC consoles.
$nocFurniture = [
    // 3-Screen Command Video Wall (north wall)
    makeItem('f-noc-vw1', 'Video Wall Left', 'monitor_wall', 300, 98, 0),
    makeItem('f-noc-vw2', 'Video Wall Center', 'monitor_wall', 510, 98, 0),
    makeItem('f-noc-vw3', 'Video Wall Right', 'monitor_wall', 720, 98, 0),
    // Tier 1 Operator Consoles facing Video Wall
    makeWorkstation('f-noc-op1', 'NOC Console 01', 300, 300, 0, 'desk_straight', 'desktop_dual', 'executive_chair', 48),
    makeWorkstation('f-noc-op2', 'NOC Console 02', 510, 300, 0, 'desk_straight', 'desktop_dual', 'executive_chair', 49),
    makeWorkstation('f-noc-op3', 'NOC Console 03', 720, 300, 0, 'desk_straight', 'desktop_dual', 'executive_chair', null),
    // Tier 2 Senior Incident Analyst Consoles
    makeWorkstation('f-noc-sr1', 'Senior Analyst Console 04', 380, 540, 0, 'desk_straight', 'desktop_dual', 'executive_chair', 50),
    makeWorkstation('f-noc-sr2', 'Senior Analyst Console 05', 640, 540, 0, 'desk_straight', 'desktop_dual', 'executive_chair', null),
    // East Telecom & Core Routing Bay (behind glass wall)
    makeItem('f-noc-r1', 'Core Router Rack A', 'rack_cabinet', 1040, 200, 0, 51),
    makeItem('f-noc-r2', 'Firewall & Patch Rack B', 'rack_cabinet', 1140, 200, 0, 52),
    makeWorkstation('f-noc-patch', 'Telemetry Diagnostic Desk', 1090, 440, 0, 'desk_small', 'laptop', 'office_chair', 53),
    makeItem('f-noc-ac', 'Telecom CRAC Unit', 'ac_unit', 1195, 650, 0),
    // Amenities & Decor
    makeItem('f-noc-cooler', 'Water Dispenser', 'water_cooler', 140, 735, 0),
    makeItem('f-noc-plant', 'Operations Plant', 'plant', 140, 140, 0),
    // Doors & Windows
    makeItem('f-noc-door-main', 'NOC Secure Entry', 'door', 510, 800, 0),
    makeItem('f-noc-door-tel', 'Telecom Bay Door', 'door', 940, 620, 270),
    makeItem('f-noc-win1', 'West Observation Window 1', 'window', 80, 300, 90),
    makeItem('f-noc-win2', 'West Observation Window 2', 'window', 80, 540, 90),
];

$layouts['NOC - Network Operations Center'] = [
    'width' => 1320,
    'height' => 880,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-noc-ops', 'name' => 'NOC Operations Floor', 'x' => 80, 'y' => 80, 'width' => 860, 'height' => 720, 'fill' => '#8fa8c8', 'opacity' => 0.30, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-noc-tel', 'name' => 'Core Telecom Raised Floor', 'x' => 940, 'y' => 80, 'width' => 300, 'height' => 720, 'fill' => '#7a9a8a', 'opacity' => 0.34, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-noc-ext', 'name' => 'NOC Perimeter', 'wallType' => 'exterior', 'points' => [80, 80, 1240, 80, 1240, 800, 80, 800, 80, 80], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-noc-glass', 'name' => 'Telecom Glass Partition', 'wallType' => 'glass', 'points' => [940, 80, 940, 800], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $nocFurniture,
    ],
];

// ── 9. Warehouse & Dispatch Office (11.6m x 6.8m) ────────────────────────────
$whFurniture = [
    // Dispatch & Inventory Office (west)
    makeWorkstation('f-wh-disp', 'Dispatch Control Desk', 240, 240, 0, 'desk_l', 'desktop_dual', 'office_chair', 29),
    makeWorkstation('f-wh-inv', 'Inventory Control Desk', 250, 540, 0, 'desk_straight', 'desktop_dual', 'office_chair', 30),
    makeWorkstation('f-wh-print', 'Manifest & Label Printer', 470, 540, 0, 'desk_small', 'printer_unit', 'none', 54),
    makeItem('f-wh-brief', 'Driver Check-In Table', 'desk_round', 470, 240, 0),
    makeItem('f-wh-bchair1', 'Check-In Chair North', 'office_chair', 470, 155, 180),
    makeItem('f-wh-bchair2', 'Check-In Chair South', 'office_chair', 470, 325, 0),
    makeItem('f-wh-cooler', 'Water Dispenser', 'water_cooler', 135, 695, 0),
    makeItem('f-wh-plant', 'Office Plant', 'plant', 560, 135, 0),
    // Staging & Receiving Bay (east)
    makeWorkstation('f-wh-pack1', 'Packing Bench North', 780, 260, 90, 'desk_straight', 'laptop', 'none', 55),
    makeWorkstation('f-wh-pack2', 'Packing Bench South', 780, 520, 90, 'desk_straight', 'printer_unit', 'none', 56),
    makeItem('f-wh-rack', 'RF Scanner & Net Cabinet', 'rack_cabinet', 1150, 160, 0, 57),
    makeItem('f-wh-board', 'Dispatch Status Display', 'monitor_wall', 930, 98, 0),
    // Doors & Windows
    makeItem('f-wh-door-main', 'Office Entry Door', 'door', 320, 760, 0),
    makeItem('f-wh-door-bay', 'Staging Bay Access Door', 'door', 620, 600, 270),
    makeItem('f-wh-door-dock', 'Receiving Bay Door', 'door', 1240, 420, 270),
    makeItem('f-wh-win1', 'North Office Window', 'window', 260, 80, 0),
    makeItem('f-wh-win2', 'South Bay Window', 'window', 930, 760, 0),
];

$layouts['Warehouse & Dispatch Office'] = [
    'width' => 1320,
    'height' => 840,
    'architecture' => [
        'floor_zones' => [
            ['id' => 'z-wh-office', 'name' => 'Dispatch Office Tile', 'x' => 80, 'y' => 80, 'width' => 540, 'height' => 680, 'fill' => '#e8e0d0', 'opacity' => 0.45, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-wh-bay', 'name' => 'Warehouse Concrete Bay', 'x' => 620, 'y' => 80, 'width' => 620, 'height' => 680, 'fill' => '#b8bec4', 'opacity' => 0.36, 'locked' => false, 'layer' => 'floor'],
            ['id' => 'z-wh-dock', 'name' => 'Loading Dock Staging Zone', 'x' => 920, 'y' => 230, 'width' => 290, 'height' => 450, 'fill' => '#d4cfc4', 'opacity' => 0.55, 'locked' => false, 'layer' => 'floor'],
        ],
        'walls' => [
            ['id' => 'w-wh-ext', 'name' => 'Logistics Suite Perimeter', 'wallType' => 'exterior', 'points' => [80, 80, 1240, 80, 1240, 760, 80, 760, 80, 80], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-wh-div1', 'name' => 'Office Partition Wall', 'wallType' => 'interior', 'points' => [620, 80, 620, 360], 'locked' => false, 'layer' => 'architecture'],
            ['id' => 'w-wh-div2', 'name' => 'Bay Observation Glass', 'wallType' => 'glass', 'points' => [620, 360, 620, 760], 'locked' => false, 'layer' => 'architecture'],
        ],
        'doors' => [],
        'furniture' => $whFurniture,
    ],
];

// Optional --only="Room A,Room B" CLI filter to avoid redundant revisions on untouched rooms
$onlyFilter = null;
foreach (array_slice($argv ?? [], 1) as $arg) {
    if (str_starts_with($arg, '--only=')) {
        $onlyFilter = array_map('trim', explode(',', substr($arg, 7)));
    }
}

$updatedCount = 0;
foreach ($layouts as $roomName => $spec) {
    if ($onlyFilter !== null && !in_array($roomName, $onlyFilter, true)) {
        continue;
    }
    if (!isset($roomIds[$roomName])) {
        fwrite(STDERR, "[skip] Room not found: {$roomName}\n");
        continue;
    }

    $roomId = $roomIds[$roomName];
    $assets = extractAssets($spec['architecture']['furniture']);

    $revId = $engine->saveRoom(
        $roomId,
        $spec['width'],
        $spec['height'],
        [
            'architecture' => $spec['architecture'],
            'assets' => $assets,
            'thumbnail' => null,
        ],
        'seed-realistic-office'
    );

    echo "[ok] Updated Room #{$roomId} ({$roomName}) -> Revision #{$revId} (" . count($assets) . " assets)\n";
    $updatedCount++;
}

echo "\nDone! Updated {$updatedCount} rooms cleanly (IT Service Desk preserved untouched).\n";
