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
                USERID VARCHAR(255) DEFAULT NULL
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

        // Floorplan schema
        $this->db->exec("
            CREATE TABLE plugin_floorplan_locations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                parent_id INT NULL,
                type ENUM('building', 'floor', 'room') NOT NULL,
                name VARCHAR(255) NOT NULL,
                sequence INT DEFAULT 0,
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
                rotation FLOAT DEFAULT 0,
                FOREIGN KEY (room_id) REFERENCES plugin_floorplan_locations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        $this->db->exec('
            CREATE TABLE plugin_floorplan_rooms_data (
                room_id INT PRIMARY KEY,
                canvas_width INT NOT NULL,
                canvas_height INT NOT NULL,
                architecture_payload LONGTEXT,
                thumbnail LONGTEXT DEFAULT NULL,
                FOREIGN KEY (room_id) REFERENCES plugin_floorplan_locations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ');

        // Seed sample OCS hardware
        $this->db->exec("
            INSERT INTO hardware (ID, NAME, DESCRIPTION, USERID) VALUES
            (1, 'SRV-DC-01', 'Core Domain Controller', 'admin'),
            (2, 'WS-DEV-042', 'Developer Workstation', 'jorge.silva'),
            (3, 'PRT-FIN-01', 'Finance Laser Printer', 'system')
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

        $this->engine->saveRoom($roomId, 1200, 800, $payload);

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
    }

    public function testGetTreeHierarchy(): void
    {
        $bId = $this->engine->createLocation(null, 'building', 'HQ');
        $fId = $this->engine->createLocation($bId, 'floor', 'Floor 1');
        $this->engine->createLocation($fId, 'room', 'Server Room');

        $tree = $this->engine->getMapTree();
        $this->assertArrayHasKey('locations', $tree);
        $this->assertCount(1, $tree['locations']);

        $building = $tree['locations'][0];
        $this->assertSame('building', $building['type']);
        $this->assertSame('HQ', $building['name']);
        $this->assertCount(1, $building['children']);

        $floor = $building['children'][0];
        $this->assertSame('floor', $floor['type']);
        $this->assertCount(1, $floor['children']);

        $room = $floor['children'][0];
        $this->assertSame('room', $room['type']);
        $this->assertSame('Server Room', $room['name']);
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

        // Search by hostname
        $byName = $this->engine->searchAsset('SRV-DC');
        $this->assertNotEmpty($byName['results']['assets']);
        $this->assertSame('SRV-DC-01', $byName['results']['assets'][0]['name']);
        $this->assertSame('Data Center Alpha', $byName['results']['assets'][0]['room_name']);

        // Search by IP
        $byIp = $this->engine->searchAsset('192.168.10.5');
        $this->assertNotEmpty($byIp['results']['assets']);
        $this->assertSame(1, (int) $byIp['results']['assets'][0]['hardware_id']);

        // Search by MAC
        $byMac = $this->engine->searchAsset('EE:01');
        $this->assertNotEmpty($byMac['results']['assets']);

        // Search by Room name
        $byRoom = $this->engine->searchAsset('Alpha');
        $this->assertNotEmpty($byRoom['results']['rooms']);
        $this->assertSame('Data Center Alpha', $byRoom['results']['rooms'][0]['name']);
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
}
