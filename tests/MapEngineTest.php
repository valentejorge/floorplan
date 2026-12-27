<?php

declare(strict_types=1);

use Floorplan\MapEngine;
use PHPUnit\Framework\TestCase;

class MapEngineTest extends TestCase
{
    private ?PDO $db = null;
    private MapEngine $engine;

    protected function setUp(): void
    {
        $this->db = getTestDbConnection();
        $this->setupTestDatabase();
        $this->engine = new MapEngine($this->db);
    }

    protected function tearDown(): void
    {
        $this->db = null;
    }

    private function setupTestDatabase(): void
    {
        $this->db->exec('SET FOREIGN_KEY_CHECKS = 0');
        $this->db->exec('DROP TABLE IF EXISTS plugin_floorplan_revisions');
        $this->db->exec('DROP TABLE IF EXISTS plugin_floorplan_rooms_data');
        $this->db->exec('DROP TABLE IF EXISTS plugin_floorplan_assets');
        $this->db->exec('DROP TABLE IF EXISTS plugin_floorplan_locations');
        $this->db->exec('DROP TABLE IF EXISTS networks');
        $this->db->exec('DROP TABLE IF EXISTS hardware');
        $this->db->exec('SET FOREIGN_KEY_CHECKS = 1');

        // Minimal OCS Inventory tables needed by MapEngine JOINs
        $this->db->exec('
            CREATE TABLE hardware (
                ID INT AUTO_INCREMENT PRIMARY KEY,
                NAME VARCHAR(255) NOT NULL,
                DESCRIPTION VARCHAR(255) DEFAULT NULL,
                USERID VARCHAR(255) DEFAULT NULL,
                LASTCOME DATETIME DEFAULT NULL,
                LASTDATE DATETIME DEFAULT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        $this->db->exec('
            CREATE TABLE networks (
                ID INT AUTO_INCREMENT PRIMARY KEY,
                HARDWARE_ID INT NOT NULL,
                IPADDRESS VARCHAR(45) DEFAULT NULL,
                MACADDR VARCHAR(32) DEFAULT NULL,
                INDEX idx_hw (HARDWARE_ID)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        // Floorplan schema (Phase 1 hardened)
        $this->db->exec("
            CREATE TABLE plugin_floorplan_locations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                parent_id INT NULL,
                type ENUM('building', 'floor', 'room') NOT NULL,
                name VARCHAR(255) NOT NULL,
                sequence INT NOT NULL DEFAULT 0,
                KEY idx_parent_id (parent_id),
                FOREIGN KEY (parent_id) REFERENCES plugin_floorplan_locations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        $this->db->exec('
            CREATE TABLE plugin_floorplan_assets (
                id INT AUTO_INCREMENT PRIMARY KEY,
                room_id INT NOT NULL,
                hardware_id INT NOT NULL,
                pos_x FLOAT NOT NULL,
                pos_y FLOAT NOT NULL,
                rotation FLOAT NOT NULL DEFAULT 0,
                KEY idx_room_id (room_id),
                UNIQUE KEY uq_fp_assets_hardware (hardware_id),
                FOREIGN KEY (room_id) REFERENCES plugin_floorplan_locations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        $this->db->exec('
            CREATE TABLE plugin_floorplan_rooms_data (
                room_id INT PRIMARY KEY,
                canvas_width INT NOT NULL DEFAULT 1200,
                canvas_height INT NOT NULL DEFAULT 800,
                architecture_payload LONGTEXT,
                thumbnail LONGTEXT DEFAULT NULL,
                FOREIGN KEY (room_id) REFERENCES plugin_floorplan_locations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        $this->db->exec('
            CREATE TABLE plugin_floorplan_revisions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                room_id INT NOT NULL,
                user_id VARCHAR(255) NOT NULL DEFAULT \'system\',
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                map_snapshot LONGTEXT NOT NULL,
                KEY idx_rev_room (room_id, created_at),
                FOREIGN KEY (room_id) REFERENCES plugin_floorplan_locations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        // Seed sample OCS hardware with varied inventory contact timestamps
        $this->db->exec("
            INSERT INTO hardware (ID, NAME, DESCRIPTION, USERID, LASTCOME, LASTDATE) VALUES
            (1, 'SRV-DC-01', 'Core Domain Controller', 'admin', '2026-12-26 12:00:00', '2026-12-26 11:30:00'),
            (2, 'WS-DEV-042', 'Developer Workstation', 'jorge.silva', '2026-12-20 09:00:00', '2026-12-19 09:00:00'),
            (3, 'PRT-FIN-01', 'Finance Laser Printer', 'system', NULL, NULL)
        ");

        $this->db->exec("
            INSERT INTO networks (HARDWARE_ID, IPADDRESS, MACADDR) VALUES
            (1, '192.168.10.5', 'AA:BB:CC:DD:EE:01'),
            (2, '192.168.10.42', 'AA:BB:CC:DD:EE:42'),
            (3, '192.168.10.80', 'AA:BB:CC:DD:EE:80')
        ");
    }

    public function testTheBlobSaveAndRetrieve(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Test Room Blob');
        $this->assertGreaterThan(0, $roomId);

        $mockArchitecture = [
            'walls' => [['x' => 0, 'y' => 0, 'length' => 100]],
            'floors' => [],
            'furniture' => [['type' => 'desk', 'x' => 50, 'y' => 50]],
        ];

        $payload = [
            'architecture' => $mockArchitecture,
            'assets' => [],
            'thumbnail' => 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD',
        ];

        $this->engine->saveRoom($roomId, 1200, 800, $payload, 'admin');

        $retrieved = $this->engine->getRoom($roomId);
        $this->assertSame(1200, $retrieved['room_data']['canvas_width']);
        $this->assertSame(800, $retrieved['room_data']['canvas_height']);
        $this->assertIsArray($retrieved['architecture']);
        $this->assertCount(1, $retrieved['architecture']['walls']);
        $this->assertSame(100, $retrieved['architecture']['walls'][0]['length']);

        $tree = $this->engine->getMapTree();
        $this->assertNotEmpty($tree['locations']);
        $this->assertSame('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD', $tree['locations'][0]['thumbnail']);
    }

    public function testSaveRoomSupportsLargePayloadOver64KB(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Dense Open Office');

        // Generate > 120 KB of furniture entries (well above MySQL TEXT 64 KB cap)
        $furniture = [];
        for ($i = 0; $i < 600; $i++) {
            $furniture[] = [
                'id' => "desk_{$i}",
                'name' => "Workstation Desk #{$i}",
                'x' => ($i % 30) * 80,
                'y' => intdiv($i, 30) * 80,
                'rotation' => 0,
                'layout' => [
                    'table' => 'desk_straight',
                    'device' => 'desktop_dual',
                    'chair' => 'office_chair',
                    'notes' => str_repeat('dense-office-metadata-', 6),
                ],
            ];
        }

        $jsonSize = strlen(json_encode(['furniture' => $furniture]));
        $this->assertGreaterThan(100000, $jsonSize);

        $this->engine->saveRoom($roomId, 3000, 2000, [
            'architecture' => ['walls' => [], 'floor_zones' => [], 'furniture' => $furniture],
            'assets' => [],
        ], 'admin');

        $retrieved = $this->engine->getRoom($roomId);
        $this->assertCount(600, $retrieved['architecture']['furniture']);
        $this->assertSame('desk_599', $retrieved['architecture']['furniture'][599]['id']);
    }

    public function testSaveRoomPreventsDuplicateHardwareAcrossRooms(): void
    {
        $roomA = $this->engine->createLocation(null, 'room', 'Room A');
        $roomB = $this->engine->createLocation(null, 'room', 'Room B');

        // Place hardware 1 in Room A
        $this->engine->saveRoom($roomA, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 1, 'pos_x' => 10, 'pos_y' => 20, 'rotation' => 0],
            ],
        ], 'admin');

        // Relocate hardware 1 to Room B — must move cleanly without duplicate row or FK/UNIQUE error
        $this->engine->saveRoom($roomB, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 1, 'pos_x' => 300, 'pos_y' => 400, 'rotation' => 90],
            ],
        ], 'admin');

        $count = (int) $this->db->query('SELECT COUNT(*) FROM plugin_floorplan_assets WHERE hardware_id = 1')->fetchColumn();
        $this->assertSame(1, $count);

        $dataA = $this->engine->getRoom($roomA);
        $dataB = $this->engine->getRoom($roomB);
        $this->assertCount(0, $dataA['assets']);
        $this->assertCount(1, $dataB['assets']);
        $this->assertSame(300.0, $dataB['assets'][0]['pos_x']);
    }

    public function testSaveRoomDeduplicatesHardwareWithinSamePayload(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Dedup Room');

        $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 2, 'pos_x' => 10, 'pos_y' => 20, 'rotation' => 0],
                ['hardware_id' => 2, 'pos_x' => 80, 'pos_y' => 90, 'rotation' => 180],
            ],
        ], 'admin');

        $retrieved = $this->engine->getRoom($roomId);
        $this->assertCount(1, $retrieved['assets']);
        $this->assertSame(80.0, $retrieved['assets'][0]['pos_x']);
        $this->assertSame(180.0, $retrieved['assets'][0]['rotation']);
    }

    public function testSaveRoomRecordsAuditRevisions(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Audited Room');

        $rev1 = $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => ['walls' => [['id' => 'w1']]],
            'assets' => [['hardware_id' => 1, 'pos_x' => 10, 'pos_y' => 20, 'rotation' => 0]],
        ], 'alice');

        $rev2 = $this->engine->saveRoom($roomId, 1400, 900, [
            'architecture' => ['walls' => [['id' => 'w1'], ['id' => 'w2']]],
            'assets' => [],
        ], 'bob');

        $this->assertGreaterThan(0, $rev1);
        $this->assertGreaterThan($rev1, $rev2);

        $revisions = $this->engine->getRevisions($roomId);
        $this->assertCount(2, $revisions);
        $this->assertSame($rev2, $revisions[0]['id']);
        $this->assertSame('bob', $revisions[0]['user_id']);
        $this->assertSame(1400, $revisions[0]['map_snapshot']['canvas_width']);
        $this->assertCount(2, $revisions[0]['map_snapshot']['architecture']['walls']);

        $this->assertSame($rev1, $revisions[1]['id']);
        $this->assertSame('alice', $revisions[1]['user_id']);
        $this->assertCount(1, $revisions[1]['map_snapshot']['assets']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/', (string) $revisions[0]['created_at_iso']);
    }

    public function testSaveRoomDeduplicatesIdenticalSnapshotsAndSkipsNoOpRevisions(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Smart Save Room');

        $rev1 = $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => [
                'walls' => [['id' => 'w1', 'points' => [0, 0, 100, 0]]],
                'furniture' => [['id' => 'f1', 'x' => 100, 'y' => 120]],
                'thumbnail_markers' => ['1' => ['left' => 10, 'top' => 20, 'width' => 5, 'height' => 5]],
            ],
            'assets' => [['hardware_id' => 1, 'pos_x' => 100, 'pos_y' => 120, 'rotation' => 0]],
        ], 'alice');
        $this->assertTrue($this->engine->didLastSaveCreateRevision());

        // Re-save identical semantic state with reordered keys and different volatile thumbnail_markers
        $revRepeat = $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => [
                'furniture' => [['y' => 120, 'x' => 100, 'id' => 'f1']],
                'walls' => [['points' => [0, 0, 100, 0], 'id' => 'w1']],
                'thumbnail_markers' => ['1' => ['left' => 12, 'top' => 22, 'width' => 6, 'height' => 6]],
            ],
            'assets' => [['rotation' => 0, 'pos_y' => 120, 'pos_x' => 100, 'hardware_id' => 1]],
        ], 'bob');

        $this->assertSame($rev1, $revRepeat);
        $this->assertFalse($this->engine->didLastSaveCreateRevision());
        $this->assertCount(1, $this->engine->getRevisions($roomId));

        // Making a real change (adding a blueprint underlay) creates a new revision
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
        $rev2 = $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => [
                'walls' => [['id' => 'w1', 'points' => [0, 0, 100, 0]]],
                'furniture' => [['id' => 'f1', 'x' => 100, 'y' => 120]],
                'underlay' => ['src' => $tinyPng, 'name' => 'plan.png', 'opacity' => 0.35, 'scale' => 1],
            ],
            'assets' => [['hardware_id' => 1, 'pos_x' => 100, 'pos_y' => 120, 'rotation' => 0]],
        ], 'bob');

        $this->assertGreaterThan($rev1, $rev2);
        $this->assertTrue($this->engine->didLastSaveCreateRevision());
        $this->assertCount(2, $this->engine->getRevisions($roomId));
    }

    public function testRestoreRevisionRevertsRoomStateAndRecordsNewAuditEntry(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Time Travel Room');

        $rev1 = $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => ['walls' => [['id' => 'w-initial']]],
            'assets' => [['hardware_id' => 1, 'pos_x' => 50, 'pos_y' => 60, 'rotation' => 0]],
        ], 'alice');

        $this->engine->saveRoom($roomId, 1600, 1000, [
            'architecture' => ['walls' => []],
            'assets' => [],
        ], 'bob');

        // Restore rev1 as charlie -> state reverts to rev1 AND creates rev3
        $rev3 = $this->engine->restoreRevision($roomId, $rev1, 'charlie');
        $this->assertGreaterThan($rev1, $rev3);

        $room = $this->engine->getRoom($roomId);
        $this->assertSame(1200, $room['room_data']['canvas_width']);
        $this->assertCount(1, $room['architecture']['walls']);
        $this->assertSame('w-initial', $room['architecture']['walls'][0]['id']);
        $this->assertCount(1, $room['assets']);
        $this->assertSame(1, $room['assets'][0]['hardware_id']);

        $revisions = $this->engine->getRevisions($roomId);
        $this->assertCount(3, $revisions);
        $this->assertSame($rev3, $revisions[0]['id']);
        $this->assertSame('charlie', $revisions[0]['user_id']);
    }

    public function testRestoreRevisionRejectsWrongRoomOrMissingRevision(): void
    {
        $roomA = $this->engine->createLocation(null, 'room', 'Room A');
        $roomB = $this->engine->createLocation(null, 'room', 'Room B');

        $revA = $this->engine->saveRoom($roomA, 1200, 800, ['architecture' => []], 'admin');

        $this->expectException(InvalidArgumentException::class);
        $this->engine->restoreRevision($roomB, $revA, 'admin');
    }

    public function testSaveRoomRejectsInvalidDimensions(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Validation Room');

        $this->expectException(InvalidArgumentException::class);
        $this->engine->saveRoom($roomId, 0, 800, ['architecture' => []], 'admin');
    }

    public function testSaveRoomRejectsNonExistentRoom(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->engine->saveRoom(999999, 1200, 800, ['architecture' => []], 'admin');
    }

    public function testCreateLocationValidatesTypeAndName(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->engine->createLocation(null, 'invalid_type', 'Bad');
    }

    public function testAssetRelationWithOcsHardware(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Test Room Asset');

        $payload = [
            'architecture' => ['walls' => []],
            'assets' => [
                [
                    'hardware_id' => 1,
                    'pos_x' => 150.5,
                    'pos_y' => 200.0,
                    'rotation' => 45,
                ],
            ],
        ];

        $this->engine->saveRoom($roomId, 1000, 1000, $payload);

        $retrieved = $this->engine->getRoom($roomId);
        $this->assertCount(1, $retrieved['assets']);

        $asset = $retrieved['assets'][0];
        $this->assertSame(1, $asset['hardware_id']);
        $this->assertSame(150.5, $asset['pos_x']);
        $this->assertSame(200.0, $asset['pos_y']);
        $this->assertSame(45.0, $asset['rotation']);
        $this->assertSame('SRV-DC-01', $asset['hardware_name']);
        $this->assertSame('192.168.10.5', $asset['ip']);
        $this->assertSame('AA:BB:CC:DD:EE:01', $asset['mac']);
        $this->assertSame('Core Domain Controller', $asset['description']);
        $this->assertSame('admin', $asset['username']);
        $this->assertSame('2026-12-26 12:00:00', $asset['last_come']);
        $this->assertSame('2026-12-26 11:30:00', $asset['last_date']);
    }

    public function testGetRoomHydratesFurnitureAssignedHardwareWithLiveOcsMetadata(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Live Sync Room');

        // Save room with stale/minimal assigned_hardware inside architecture JSON
        $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => [
                'walls' => [],
                'furniture' => [
                    [
                        'id' => 'desk-1',
                        'x' => 100,
                        'y' => 100,
                        'assigned_hardware' => [
                            ['hardware_id' => 2, 'hardware_name' => 'OLD-NAME', 'ip' => '0.0.0.0'],
                        ],
                    ],
                ],
            ],
            'assets' => [
                ['hardware_id' => 2, 'pos_x' => 100, 'pos_y' => 100, 'rotation' => 0],
            ],
        ], 'admin');

        $retrieved = $this->engine->getRoom($roomId);
        $hw = $retrieved['architecture']['furniture'][0]['assigned_hardware'][0];

        $this->assertSame('WS-DEV-042', $hw['hardware_name']);
        $this->assertSame('192.168.10.42', $hw['ip']);
        $this->assertSame('jorge.silva', $hw['username']);
        $this->assertSame('2026-12-20 09:00:00', $hw['last_come']);
        $this->assertSame('2026-12-19 09:00:00', $hw['last_date']);
    }

    public function testSaveRoomPersistsValidBlueprintUnderlayAndRejectsSvgXss(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Blueprint Tracing Room');
        $tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

        $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => [
                'walls' => [],
                'underlay' => [
                    'src' => $tinyPng,
                    'name' => 'floor2-blueprint.png',
                    'x' => 120,
                    'y' => 80,
                    'scale' => 1.25,
                    'opacity' => 0.4,
                    'visible' => true,
                    'locked' => true,
                ],
            ],
            'assets' => [],
        ], 'admin');

        $room = $this->engine->getRoom($roomId);
        $this->assertArrayHasKey('underlay', $room['architecture']);
        $this->assertSame('floor2-blueprint.png', $room['architecture']['underlay']['name']);
        $this->assertSame(1.25, $room['architecture']['underlay']['scale']);
        $this->assertSame(0.4, $room['architecture']['underlay']['opacity']);

        // Reject unsafe SVG/XSS data URI
        $this->expectException(InvalidArgumentException::class);
        $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => [
                'underlay' => [
                    'src' => 'data:image/svg+xml;base64,PHN2Zy8+',
                    'name' => 'evil.svg',
                ],
            ],
        ], 'admin');
    }

    public function testGetTreeHierarchy(): void
    {
        $bId = $this->engine->createLocation(null, 'building', 'HQ');
        $fId = $this->engine->createLocation($bId, 'floor', 'Floor 1');
        $rId = $this->engine->createLocation($fId, 'room', 'Server Room');
        $rEmptyId = $this->engine->createLocation($fId, 'room', 'Empty Room');

        $this->engine->saveRoom($rId, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 1, 'pos_x' => 100, 'pos_y' => 100, 'rotation' => 0],
                ['hardware_id' => 2, 'pos_x' => 220, 'pos_y' => 100, 'rotation' => 0],
            ],
        ], 'admin');

        $tree = $this->engine->getMapTree();
        $this->assertArrayHasKey('locations', $tree);
        $this->assertCount(1, $tree['locations']);

        $building = $tree['locations'][0];
        $this->assertSame('building', $building['type']);
        $this->assertSame('HQ', $building['name']);
        $this->assertCount(1, $building['children']);

        $floor = $building['children'][0];
        $this->assertSame('floor', $floor['type']);
        $this->assertCount(2, $floor['children']);

        $byId = [];
        foreach ($floor['children'] as $child) {
            $byId[(int) $child['id']] = $child;
        }

        $this->assertSame('room', $byId[$rId]['type']);
        $this->assertSame('Server Room', $byId[$rId]['name']);
        $this->assertSame(2, $byId[$rId]['asset_count']);
        $this->assertSame(0, $byId[$rEmptyId]['asset_count']);
    }

    public function testMoveRenameAndReorderLocation(): void
    {
        $bId  = $this->engine->createLocation(null, 'building', 'HQ Move');
        $fId1 = $this->engine->createLocation($bId, 'floor', 'Floor 1 Move');
        $fId2 = $this->engine->createLocation($bId, 'floor', 'Floor 2 Move');
        $rId  = $this->engine->createLocation($fId1, 'room', 'Room Move');

        $this->engine->moveLocation($rId, $fId2);
        $this->assertSame($fId2, (int) $this->db->query("SELECT parent_id FROM plugin_floorplan_locations WHERE id = {$rId}")->fetchColumn());

        $this->engine->updateSortOrder($rId, 10);
        $this->assertSame(10, (int) $this->db->query("SELECT sequence FROM plugin_floorplan_locations WHERE id = {$rId}")->fetchColumn());

        $this->engine->renameLocation($rId, 'Renamed Room');
        $this->assertSame('Renamed Room', (string) $this->db->query("SELECT name FROM plugin_floorplan_locations WHERE id = {$rId}")->fetchColumn());
    }

    public function testDeleteLocationWithSafetyLock(): void
    {
        $bId = $this->engine->createLocation(null, 'building', 'HQ Delete');
        $this->engine->createLocation($bId, 'floor', 'Floor Delete');

        $this->expectException(Exception::class);
        $this->expectExceptionMessage('Cannot delete location. It contains nested maps or floors.');
        $this->engine->deleteLocation($bId);
    }

    public function testSearchAssetByHostnameIpMacAndRoom(): void
    {
        $bId = $this->engine->createLocation(null, 'building', 'HQ Tower');
        $fId = $this->engine->createLocation($bId, 'floor', 'Floor 1');
        $rId = $this->engine->createLocation($fId, 'room', 'Data Center Alpha');

        $this->engine->saveRoom($rId, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 1, 'pos_x' => 100, 'pos_y' => 200, 'rotation' => 0],
            ],
        ]);

        // Search by hostname (must also return IP, MAC, and username)
        $byName = $this->engine->searchAsset('SRV-DC');
        $this->assertNotEmpty($byName['results']['assets']);
        $this->assertSame('SRV-DC-01', $byName['results']['assets'][0]['name']);
        $this->assertSame('192.168.10.5', $byName['results']['assets'][0]['ip']);
        $this->assertSame('AA:BB:CC:DD:EE:01', $byName['results']['assets'][0]['mac']);
        $this->assertSame('admin', $byName['results']['assets'][0]['username']);
        $this->assertSame('Data Center Alpha', $byName['results']['assets'][0]['room_name']);

        // Search by IP
        $byIp = $this->engine->searchAsset('192.168.10.5');
        $this->assertNotEmpty($byIp['results']['assets']);
        $this->assertSame(1, (int) $byIp['results']['assets'][0]['hardware_id']);

        // Search by MAC
        $byMac = $this->engine->searchAsset('EE:01');
        $this->assertNotEmpty($byMac['results']['assets']);

        // Search by Username
        $byUser = $this->engine->searchAsset('jorge.silva');
        $this->assertNotEmpty($byUser['results']['assets']);
        $this->assertSame('WS-DEV-042', $byUser['results']['assets'][0]['name']);

        // Search by Room name, Floor name, and Building name
        $byRoom = $this->engine->searchAsset('Alpha');
        $this->assertNotEmpty($byRoom['results']['rooms']);
        $this->assertSame('Data Center Alpha', $byRoom['results']['rooms'][0]['name']);

        $byFloor = $this->engine->searchAsset('Floor 1');
        $this->assertNotEmpty($byFloor['results']['rooms']);
        $this->assertSame('Data Center Alpha', $byFloor['results']['rooms'][0]['name']);

        $byBuilding = $this->engine->searchAsset('HQ Tower');
        $this->assertNotEmpty($byBuilding['results']['rooms']);
        $this->assertSame('Data Center Alpha', $byBuilding['results']['rooms'][0]['name']);
    }

    public function testGetUnmappedAssetsExcludesPlacedAssets(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Office');
        $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 1, 'pos_x' => 50, 'pos_y' => 50, 'rotation' => 0],
            ],
        ]);

        $unmapped = $this->engine->getUnmappedAssets();
        $ids = array_column($unmapped, 'hardware_id');

        $this->assertNotContains(1, $ids);
        $this->assertContains(2, $ids);
        $this->assertContains(3, $ids);
    }

    public function testFindRoomByHardwareIdResolvesMappedAndUnmappedHosts(): void
    {
        $roomId = $this->engine->createLocation(null, 'room', 'Deep Link Room');
        $this->engine->saveRoom($roomId, 1200, 800, [
            'architecture' => ['walls' => []],
            'assets' => [
                ['hardware_id' => 2, 'pos_x' => 120, 'pos_y' => 240, 'rotation' => 0],
            ],
        ]);

        $this->assertSame($roomId, $this->engine->findRoomByHardwareId(2));
        $this->assertNull($this->engine->findRoomByHardwareId(3));
        $this->assertNull($this->engine->findRoomByHardwareId(0));
    }

    public function testGetHardwareLocationCardReturnsBreadcrumbThumbnailAndSanitizedMarker(): void
    {
        $bId = $this->engine->createLocation(null, 'building', 'HQ Tower');
        $fId = $this->engine->createLocation($bId, 'floor', 'Floor 1');
        $rId = $this->engine->createLocation($fId, 'room', 'IT Service Desk');

        $this->engine->saveRoom($rId, 1200, 800, [
            'thumbnail' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
            'architecture' => [
                'walls' => [],
                'thumbnail_markers' => [
                    '1' => ['left' => 25.5, 'top' => 40.25, 'width' => 14.2, 'height' => 12.8],
                    '2' => ['left' => -10, 'top' => 50, 'width' => 200, 'height' => 10], // invalid -> ignored
                ],
            ],
            'assets' => [
                ['hardware_id' => 1, 'pos_x' => 300, 'pos_y' => 400, 'rotation' => 0],
                ['hardware_id' => 2, 'pos_x' => 500, 'pos_y' => 400, 'rotation' => 0],
            ],
        ]);

        $card1 = $this->engine->getHardwareLocationCard(1);
        $this->assertNotNull($card1);
        $this->assertSame($rId, $card1['room_id']);
        $this->assertSame('HQ Tower', $card1['building_name']);
        $this->assertSame('Floor 1', $card1['floor_name']);
        $this->assertSame('IT Service Desk', $card1['room_name']);
        $this->assertStringStartsWith('data:image/png;base64,', $card1['thumbnail']);
        $this->assertSame(['left' => 25.5, 'top' => 40.25, 'width' => 14.2, 'height' => 12.8], $card1['marker']);

        // Out-of-bounds marker must be rejected safely
        $card2 = $this->engine->getHardwareLocationCard(2);
        $this->assertNotNull($card2);
        $this->assertNull($card2['marker']);

        // Unmapped hardware returns null
        $this->assertNull($this->engine->getHardwareLocationCard(3));
    }
}
