<?php

declare(strict_types=1);

/**
 * scripts/seed-realistic-office.php
 *
 * Replaces AI-generated demo rooms in the development OCS database with
 * realistic, proportionally scaled (1px = 1cm) office floorplans built to
 * match the calibrated Floorplan CAD library (160x80cm desks, 80cm doors,
 * 120cm windows, 80x80cm server racks).
 *
 * Preserves "IT Service Desk" (room 4) untouched.
 *
 * Usage:
 *   php -d extension=pdo_mysql scripts/seed-realistic-office.php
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
    makeWorkstation('f-eng-p1a', 'Squad A - Seat 1', 260, 220, 180, 'desk_straight', 'desktop_dual', 'office_chair', null),
    makeWorkstation('f-eng-p1b', 'Squad A - Seat 2', 440, 220, 180, 'desk_straight', 'desktop_dual', 'office_chair', null),
    makeItem('f-eng-div1', 'Pod A Divider', 'office_partition_160', 260, 270, 0),
    makeItem('f-eng-div2', 'Pod A Divider 2', 'office_partition_160', 440, 270, 0),
    makeWorkstation('f-eng-p1c', 'Squad A - Seat 3', 260, 320, 0, 'desk_straight', 'desktop_dual', 'office_chair', null),
    makeWorkstation('f-eng-p1d', 'Squad A - Seat 4', 440, 320, 0, 'desk_straight', 'laptop', 'office_chair', null),

    // Squad Pod South (2x2 back-to-back with acoustic partition)
    makeWorkstation('f-eng-p2a', 'Squad B - Seat 1', 260, 560, 180, 'desk_straight', 'desktop_dual', 'office_chair', null),
    makeWorkstation('f-eng-p2b', 'Squad B - Seat 2', 440, 560, 180, 'desk_straight', 'desktop_dual', 'office_chair', null),
    makeItem('f-eng-div3', 'Pod B Divider', 'office_partition_160', 260, 610, 0),
    makeItem('f-eng-div4', 'Pod B Divider 2', 'office_partition_160', 440, 610, 0),
    makeWorkstation('f-eng-p2c', 'Squad B - Seat 3', 260, 660, 0, 'desk_straight', 'desktop_single', 'office_chair', null),
    makeWorkstation('f-eng-p2d', 'Squad B - Seat 4', 440, 660, 0, 'desk_straight', 'laptop', 'office_chair', null),

    // Tech Lead Corner L-Desk (NE)
    makeWorkstation('f-eng-lead', 'Engineering Manager Desk', 1020, 220, 0, 'desk_l', 'laptop', 'executive_chair', 20),

    // Enclosed Glass Sprint / Huddle Room (SE)
    makeItem('f-eng-meet', 'Sprint Meeting Table', 'meeting_table', 980, 620, 0),
    makeItem('f-eng-mchairs', 'Meeting Chairs', 'meeting_chairs_6', 980, 620, 0),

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
    makeWorkstation('f-exec-ceo', 'CEO Executive Desk', 280, 260, 0, 'desk_l', 'laptop', 'executive_chair', 15),
    makeItem('f-exec-sofa', 'Executive Sofa', 'sofa', 280, 580, 0),
    makeItem('f-exec-board', 'Boardroom Table', 'meeting_table', 780, 420, 0),
    makeItem('f-exec-chairs', 'Boardroom Chairs', 'meeting_chairs_6', 780, 420, 0),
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
    // Finance Wing (west)
    makeWorkstation('f-fin-cfo', 'CFO Desk', 280, 240, 0, 'desk_l', 'laptop', 'executive_chair', 16),
    makeWorkstation('f-fin-an1', 'Finance Analyst Desk', 280, 540, 0, 'desk_straight', 'desktop_dual', 'office_chair', 19),
    // HR Wing (east)
    makeWorkstation('f-hr-dir', 'HR Director Desk', 840, 240, 0, 'desk_l', 'laptop', 'executive_chair', 17),
    makeWorkstation('f-hr-rec', 'HR Recruiter Desk', 840, 540, 0, 'desk_straight', 'laptop', 'office_chair', 18),
    makeItem('f-fin-plant', 'Suite Plant', 'plant', 580, 150, 0),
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

$updatedCount = 0;
foreach ($layouts as $roomName => $spec) {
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
