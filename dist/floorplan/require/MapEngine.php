<?php

declare(strict_types=1);

namespace Floorplan;

use Exception;
use InvalidArgumentException;
use PDO;

class MapEngine
{
    private const ALLOWED_LOCATION_TYPES = ['building', 'floor', 'room'];
    private const MAX_CANVAS_DIMENSION = 20000;

    private PDO $pdo;
    private bool $lastSaveCreatedRevision = true;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    }

    /**
     * Insert a new location node (building, floor, or room).
     */
    public function createLocation(?int $parentId, string $type, string $name, int $sequence = 0): int
    {
        if (!in_array($type, self::ALLOWED_LOCATION_TYPES, true)) {
            throw new InvalidArgumentException("Invalid location type: {$type}");
        }

        $trimmedName = trim($name);
        if ($trimmedName === '') {
            throw new InvalidArgumentException('Location name cannot be empty');
        }

        $stmt = $this->pdo->prepare(
            'INSERT INTO plugin_floorplan_locations (parent_id, type, name, sequence) VALUES (?, ?, ?, ?)'
        );
        $stmt->execute([$parentId, $type, $trimmedName, $sequence]);
        return (int) $this->pdo->lastInsertId();
    }

    /**
     * GET /api/tree logic
     */
    public function getMapTree(): array
    {
        $stmt = $this->pdo->query('
            SELECT l.id, l.parent_id, l.type, l.name, l.sequence, d.thumbnail,
                   COALESCE(ac.asset_count, 0) AS asset_count
            FROM plugin_floorplan_locations l
            LEFT JOIN plugin_floorplan_rooms_data d ON l.id = d.room_id
            LEFT JOIN (
                SELECT room_id, COUNT(DISTINCT hardware_id) AS asset_count
                FROM plugin_floorplan_assets
                GROUP BY room_id
            ) ac ON l.id = ac.room_id
            ORDER BY l.sequence ASC, l.name ASC
        ');
        $locations = $stmt->fetchAll();

        $tree = [];
        $lookup = [];
        foreach ($locations as $loc) {
            $loc['asset_count'] = (int) ($loc['asset_count'] ?? 0);
            $loc['children'] = [];
            $lookup[$loc['id']] = $loc;
        }

        foreach ($lookup as &$loc) {
            if ($loc['parent_id'] !== null && isset($lookup[$loc['parent_id']])) {
                $lookup[$loc['parent_id']]['children'][] = &$loc;
            } else {
                $tree[] = &$loc;
            }
        }
        unset($loc);

        return ['locations' => $tree];
    }

    /**
     * GET /api/room/{id} logic
     */
    public function getRoom(int $roomId): array
    {
        $stmt = $this->pdo->prepare('
            SELECT l1.id, l1.name,
                   l2.name as floor_name,
                   l3.name as building_name
            FROM plugin_floorplan_locations l1
            LEFT JOIN plugin_floorplan_locations l2 ON l1.parent_id = l2.id
            LEFT JOIN plugin_floorplan_locations l3 ON l2.parent_id = l3.id
            WHERE l1.id = ? AND l1.type = "room"
        ');
        $stmt->execute([$roomId]);
        $room = $stmt->fetch();

        if (!$room) {
            throw new InvalidArgumentException('Room not found');
        }

        $dataStmt = $this->pdo->prepare(
            'SELECT canvas_width, canvas_height, architecture_payload FROM plugin_floorplan_rooms_data WHERE room_id = ?'
        );
        $dataStmt->execute([$roomId]);
        $data = $dataStmt->fetch();

        $width = $data ? (int) $data['canvas_width'] : 1200;
        $height = $data ? (int) $data['canvas_height'] : 800;
        $architecture = $data && $data['architecture_payload']
            ? json_decode($data['architecture_payload'], true)
            : ['walls' => [], 'floors' => [], 'furniture' => []];
        if (!is_array($architecture)) {
            $architecture = ['walls' => [], 'floors' => [], 'furniture' => []];
        }

        $assetsStmt = $this->pdo->prepare('
            SELECT a.hardware_id,
                   ANY_VALUE(a.pos_x) as pos_x,
                   ANY_VALUE(a.pos_y) as pos_y,
                   ANY_VALUE(a.rotation) as rotation,
                   ANY_VALUE(h.NAME) as hardware_name,
                   ANY_VALUE(n.IPADDRESS) as ip,
                   ANY_VALUE(n.MACADDR) as mac,
                   ANY_VALUE(h.DESCRIPTION) as description,
                   ANY_VALUE(h.USERID) as username,
                   ANY_VALUE(h.LASTCOME) as last_come,
                   ANY_VALUE(UNIX_TIMESTAMP(h.LASTCOME)) as last_come_unix,
                   ANY_VALUE(h.LASTDATE) as last_date
            FROM plugin_floorplan_assets a
            LEFT JOIN hardware h ON a.hardware_id = h.ID
            LEFT JOIN networks n ON n.HARDWARE_ID = h.ID
            WHERE a.room_id = ?
            GROUP BY a.hardware_id
        ');
        $assetsStmt->execute([$roomId]);

        $assets = [];
        $liveByHwId = [];
        while ($row = $assetsStmt->fetch()) {
            $item = [
                'hardware_id' => (int) $row['hardware_id'],
                'pos_x' => (float) $row['pos_x'],
                'pos_y' => (float) $row['pos_y'],
                'rotation' => (float) $row['rotation'],
                'hardware_name' => $row['hardware_name'] ?: 'Unknown',
                'ip' => $row['ip'],
                'mac' => $row['mac'],
                'description' => $row['description'],
                'username' => $row['username'],
                'last_come' => $row['last_come'],
                'last_come_iso' => self::formatUnixIso($row['last_come_unix']),
                'last_date' => $row['last_date'],
            ];
            $assets[] = $item;
            $liveByHwId[$item['hardware_id']] = $item;
        }

        // Hydrate furniture.assigned_hardware with live OCS hardware/network metadata
        if (!empty($architecture['furniture']) && is_array($architecture['furniture'])) {
            $missingIds = [];
            foreach ($architecture['furniture'] as $furn) {
                if (!empty($furn['assigned_hardware']) && is_array($furn['assigned_hardware'])) {
                    foreach ($furn['assigned_hardware'] as $hw) {
                        $hwId = is_array($hw) ? (int) ($hw['hardware_id'] ?? $hw['id'] ?? 0) : (int) $hw;
                        if ($hwId > 0 && !isset($liveByHwId[$hwId])) {
                            $missingIds[$hwId] = $hwId;
                        }
                    }
                }
            }

            if (!empty($missingIds)) {
                $placeholders = implode(',', array_fill(0, count($missingIds), '?'));
                $extraStmt = $this->pdo->prepare("
                    SELECT h.ID as hardware_id,
                           ANY_VALUE(h.NAME) as hardware_name,
                           ANY_VALUE(n.IPADDRESS) as ip,
                           ANY_VALUE(n.MACADDR) as mac,
                           ANY_VALUE(h.DESCRIPTION) as description,
                           ANY_VALUE(h.USERID) as username,
                           ANY_VALUE(h.LASTCOME) as last_come,
                           ANY_VALUE(UNIX_TIMESTAMP(h.LASTCOME)) as last_come_unix,
                           ANY_VALUE(h.LASTDATE) as last_date
                    FROM hardware h
                    LEFT JOIN networks n ON n.HARDWARE_ID = h.ID
                    WHERE h.ID IN ({$placeholders})
                    GROUP BY h.ID
                ");
                $extraStmt->execute(array_values($missingIds));
                while ($row = $extraStmt->fetch()) {
                    $hwId = (int) $row['hardware_id'];
                    $liveByHwId[$hwId] = [
                        'hardware_id' => $hwId,
                        'hardware_name' => $row['hardware_name'] ?: 'Unknown',
                        'ip' => $row['ip'],
                        'mac' => $row['mac'],
                        'description' => $row['description'],
                        'username' => $row['username'],
                        'last_come' => $row['last_come'],
                        'last_come_iso' => self::formatUnixIso($row['last_come_unix']),
                        'last_date' => $row['last_date'],
                    ];
                }
            }

            foreach ($architecture['furniture'] as &$furn) {
                if (!empty($furn['assigned_hardware']) && is_array($furn['assigned_hardware'])) {
                    foreach ($furn['assigned_hardware'] as &$hw) {
                        $hwId = is_array($hw) ? (int) ($hw['hardware_id'] ?? $hw['id'] ?? 0) : (int) $hw;
                        if ($hwId > 0 && isset($liveByHwId[$hwId])) {
                            $base = is_array($hw) ? $hw : ['hardware_id' => $hwId];
                            $live = $liveByHwId[$hwId];
                            $hw = array_merge($base, [
                                'hardware_id' => $live['hardware_id'],
                                'hardware_name' => $live['hardware_name'],
                                'ip' => $live['ip'] ?? ($base['ip'] ?? null),
                                'mac' => $live['mac'] ?? ($base['mac'] ?? null),
                                'description' => $live['description'] ?? ($base['description'] ?? null),
                                'username' => $live['username'] ?? ($base['username'] ?? null),
                                'last_come' => $live['last_come'],
                                'last_come_iso' => $live['last_come_iso'],
                                'last_date' => $live['last_date'],
                            ]);
                        }
                    }
                    unset($hw);
                }
            }
            unset($furn);
        }

        return [
            'room_data' => [
                'id' => (int) $room['id'],
                'name' => $room['name'],
                'floor_name' => $room['floor_name'] ?: '',
                'building_name' => $room['building_name'] ?: '',
                'canvas_width' => $width,
                'canvas_height' => $height,
            ],
            'architecture' => $architecture,
            'assets' => $assets,
        ];
    }

    /**
     * POST /api/room/{id}/save logic.
     *
     * Atomically updates room architecture, deduplicates and relocates hardware
     * placements across rooms, and appends an immutable audit revision.
     *
     * @return int The newly created revision ID.
     */
    public function saveRoom(int $roomId, int $width, int $height, array $payload, string $userId = 'system'): int
    {
        if ($width <= 0 || $height <= 0 || $width > self::MAX_CANVAS_DIMENSION || $height > self::MAX_CANVAS_DIMENSION) {
            throw new InvalidArgumentException('Canvas dimensions must be positive integers within valid bounds');
        }

        // Verify room exists and is a room before opening transaction
        $roomCheck = $this->pdo->prepare('SELECT id FROM plugin_floorplan_locations WHERE id = ? AND type = "room"');
        $roomCheck->execute([$roomId]);
        if (!$roomCheck->fetch()) {
            throw new InvalidArgumentException('Room not found');
        }

        $architecture = isset($payload['architecture']) && is_array($payload['architecture'])
            ? $payload['architecture']
            : [];

        if (array_key_exists('underlay', $architecture)) {
            $architecture['underlay'] = $this->sanitizeUnderlay($architecture['underlay']);
            if ($architecture['underlay'] === null) {
                unset($architecture['underlay']);
            }
        }

        $architectureJson = json_encode($architecture, JSON_UNESCAPED_UNICODE);
        if ($architectureJson === false) {
            throw new InvalidArgumentException('Failed to encode architecture payload');
        }

        $thumbnail = isset($payload['thumbnail']) && is_string($payload['thumbnail'])
            ? $payload['thumbnail']
            : null;

        // Deduplicate assets within the payload by hardware_id (last entry wins)
        $dedupAssets = [];
        if (!empty($payload['assets']) && is_array($payload['assets'])) {
            foreach ($payload['assets'] as $a) {
                if (!is_array($a) || empty($a['hardware_id'])) {
                    continue;
                }
                $hwId = (int) $a['hardware_id'];
                if ($hwId <= 0) {
                    continue;
                }
                $dedupAssets[$hwId] = [
                    'hardware_id' => $hwId,
                    'pos_x' => (float) ($a['pos_x'] ?? 0),
                    'pos_y' => (float) ($a['pos_y'] ?? 0),
                    'rotation' => (float) ($a['rotation'] ?? 0),
                ];
            }
        }
        $normalizedAssets = array_values($dedupAssets);

        $auditUser = trim($userId) !== '' ? trim($userId) : 'system';

        $this->pdo->beginTransaction();
        try {
            // 1. Upsert room architecture and thumbnail
            $stmt = $this->pdo->prepare('
                INSERT INTO plugin_floorplan_rooms_data (room_id, canvas_width, canvas_height, architecture_payload, thumbnail)
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    canvas_width = VALUES(canvas_width),
                    canvas_height = VALUES(canvas_height),
                    architecture_payload = VALUES(architecture_payload),
                    thumbnail = VALUES(thumbnail)
            ');
            $stmt->execute([$roomId, $width, $height, $architectureJson, $thumbnail]);

            // 2. Refresh assets for this room and relocate any hardware moved from other rooms
            $delRoomStmt = $this->pdo->prepare('DELETE FROM plugin_floorplan_assets WHERE room_id = ?');
            $delRoomStmt->execute([$roomId]);

            if (!empty($normalizedAssets)) {
                $hwIds = array_column($normalizedAssets, 'hardware_id');
                $placeholders = implode(',', array_fill(0, count($hwIds), '?'));
                $delOtherStmt = $this->pdo->prepare(
                    "DELETE FROM plugin_floorplan_assets WHERE hardware_id IN ({$placeholders})"
                );
                $delOtherStmt->execute($hwIds);

                $insStmt = $this->pdo->prepare('
                    INSERT INTO plugin_floorplan_assets (room_id, hardware_id, pos_x, pos_y, rotation)
                    VALUES (?, ?, ?, ?, ?)
                ');
                foreach ($normalizedAssets as $a) {
                    $insStmt->execute([
                        $roomId,
                        $a['hardware_id'],
                        $a['pos_x'],
                        $a['pos_y'],
                        $a['rotation'],
                    ]);
                }
            }

            // 3. Record immutable audit revision snapshot (skip duplicate identical snapshots)
            $snapshotData = [
                'canvas_width' => $width,
                'canvas_height' => $height,
                'architecture' => $architecture,
                'assets' => $normalizedAssets,
            ];

            $latestStmt = $this->pdo->prepare(
                'SELECT id, map_snapshot FROM plugin_floorplan_revisions WHERE room_id = ? ORDER BY id DESC LIMIT 1'
            );
            $latestStmt->execute([$roomId]);
            $latestRow = $latestStmt->fetch();

            $latestSnapshot = $latestRow ? json_decode((string) $latestRow['map_snapshot'], true) : null;
            if (
                $latestRow
                && is_array($latestSnapshot)
                && self::canonicalizeSnapshot($latestSnapshot) === self::canonicalizeSnapshot($snapshotData)
            ) {
                $this->lastSaveCreatedRevision = false;
                $revisionId = (int) $latestRow['id'];
            } else {
                $snapshotJson = json_encode($snapshotData, JSON_UNESCAPED_UNICODE);
                $revStmt = $this->pdo->prepare('
                    INSERT INTO plugin_floorplan_revisions (room_id, user_id, map_snapshot)
                    VALUES (?, ?, ?)
                ');
                $revStmt->execute([$roomId, $auditUser, $snapshotJson]);
                $this->lastSaveCreatedRevision = true;
                $revisionId = (int) $this->pdo->lastInsertId();
            }

            $this->pdo->commit();
            return $revisionId;
        } catch (Exception $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Returns whether the most recent `saveRoom()` call recorded a new audit revision
     * or deduplicated an unchanged snapshot.
     */
    public function didLastSaveCreateRevision(): bool
    {
        return $this->lastSaveCreatedRevision;
    }

    /**
     * Formats a MySQL `UNIX_TIMESTAMP(...)` value into a UTC ISO-8601 string (`...Z`)
     * so browsers convert timestamps accurately regardless of server timezone.
     *
     * @param mixed $unixVal
     */
    private static function formatUnixIso($unixVal): ?string
    {
        if ($unixVal === null || $unixVal === '' || !is_numeric($unixVal)) {
            return null;
        }
        $ts = (int) $unixVal;
        if ($ts <= 0) {
            return null;
        }
        return gmdate('Y-m-d\TH:i:s\Z', $ts);
    }

    /**
     * Produces a deterministic canonical JSON string for snapshot deduplication,
     * stripping volatile thumbnail markers and normalizing associative key order.
     *
     * @param array<string, mixed> $snapshot
     */
    private static function canonicalizeSnapshot(array $snapshot): string
    {
        $arch = is_array($snapshot['architecture'] ?? null) ? $snapshot['architecture'] : [];
        unset($arch['thumbnail_markers']);

        $normalized = [
            'canvas_width' => (int) ($snapshot['canvas_width'] ?? 1200),
            'canvas_height' => (int) ($snapshot['canvas_height'] ?? 800),
            'architecture' => self::sortKeysRecursive($arch),
            'assets' => self::sortKeysRecursive(is_array($snapshot['assets'] ?? null) ? $snapshot['assets'] : []),
        ];

        return (string) json_encode($normalized, JSON_UNESCAPED_UNICODE);
    }

    /**
     * Recursively sorts associative array keys while preserving list element order.
     *
     * @param mixed $value
     * @return mixed
     */
    private static function sortKeysRecursive($value)
    {
        if (!is_array($value)) {
            return $value;
        }
        if (array_is_list($value)) {
            return array_map([self::class, 'sortKeysRecursive'], $value);
        }
        ksort($value);
        foreach ($value as $k => $v) {
            $value[$k] = self::sortKeysRecursive($v);
        }
        return $value;
    }

    /**
     * Validates and sanitizes an optional blueprint tracing underlay payload.
     * Only raster base64 data URIs (png, jpeg, webp) under 5 MB are allowed.
     *
     * @param mixed $raw
     * @return array<string, mixed>|null
     */
    private function sanitizeUnderlay($raw): ?array
    {
        if ($raw === null || $raw === '' || (is_array($raw) && empty($raw['src']))) {
            return null;
        }
        if (!is_array($raw) || !isset($raw['src']) || !is_string($raw['src'])) {
            throw new InvalidArgumentException('Invalid underlay payload');
        }

        $src = trim($raw['src']);
        if (strlen($src) > 5 * 1024 * 1024) {
            throw new InvalidArgumentException('Underlay image exceeds maximum allowed size');
        }
        if (!preg_match('/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+\/=]+$/', $src)) {
            throw new InvalidArgumentException('Invalid underlay image format');
        }

        $name = isset($raw['name']) && is_string($raw['name']) ? trim(substr($raw['name'], 0, 120)) : 'Blueprint';
        $scale = isset($raw['scale']) && is_numeric($raw['scale']) ? (float) $raw['scale'] : 1.0;
        $opacity = isset($raw['opacity']) && is_numeric($raw['opacity']) ? (float) $raw['opacity'] : 0.35;

        return [
            'src' => $src,
            'name' => $name !== '' ? $name : 'Blueprint',
            'x' => isset($raw['x']) && is_numeric($raw['x']) ? (float) $raw['x'] : 0.0,
            'y' => isset($raw['y']) && is_numeric($raw['y']) ? (float) $raw['y'] : 0.0,
            'scale' => max(0.1, min(5.0, $scale)),
            'opacity' => max(0.05, min(1.0, $opacity)),
            'visible' => array_key_exists('visible', $raw) ? (bool) $raw['visible'] : true,
            'locked' => array_key_exists('locked', $raw) ? (bool) $raw['locked'] : true,
        ];
    }

    /**
     * Fetch audit revisions for a room, newest first.
     *
     * @return array<int, array{id: int, room_id: int, user_id: string, created_at: string, created_at_iso: ?string, map_snapshot: array<string, mixed>}>
     */
    public function getRevisions(int $roomId, int $limit = 50): array
    {
        $safeLimit = max(1, min($limit, 200));
        $stmt = $this->pdo->prepare(
            "SELECT id, room_id, user_id, created_at, UNIX_TIMESTAMP(created_at) AS created_at_unix, map_snapshot
             FROM plugin_floorplan_revisions
             WHERE room_id = ?
             ORDER BY id DESC
             LIMIT {$safeLimit}"
        );
        $stmt->execute([$roomId]);

        $revisions = [];
        while ($row = $stmt->fetch()) {
            $decoded = json_decode((string) $row['map_snapshot'], true);
            $revisions[] = [
                'id' => (int) $row['id'],
                'room_id' => (int) $row['room_id'],
                'user_id' => (string) $row['user_id'],
                'created_at' => (string) $row['created_at'],
                'created_at_iso' => self::formatUnixIso($row['created_at_unix']),
                'map_snapshot' => is_array($decoded) ? $decoded : [],
            ];
        }

        return $revisions;
    }

    /**
     * Restores a room to a previous revision snapshot and records a new audit revision.
     *
     * @return int The newly created revision ID recording this restore action.
     */
    public function restoreRevision(int $roomId, int $revisionId, string $userId = 'system'): int
    {
        $stmt = $this->pdo->prepare(
            'SELECT map_snapshot FROM plugin_floorplan_revisions WHERE id = ? AND room_id = ?'
        );
        $stmt->execute([$revisionId, $roomId]);
        $row = $stmt->fetch();

        if (!$row) {
            throw new InvalidArgumentException('Revision not found');
        }

        $snapshot = json_decode((string) $row['map_snapshot'], true);
        if (!is_array($snapshot)) {
            throw new InvalidArgumentException('Corrupted revision snapshot');
        }

        $width = isset($snapshot['canvas_width']) ? (int) $snapshot['canvas_width'] : 1200;
        $height = isset($snapshot['canvas_height']) ? (int) $snapshot['canvas_height'] : 800;

        // Preserve existing thumbnail if present
        $thumbStmt = $this->pdo->prepare('SELECT thumbnail FROM plugin_floorplan_rooms_data WHERE room_id = ?');
        $thumbStmt->execute([$roomId]);
        $existingThumb = $thumbStmt->fetchColumn();

        return $this->saveRoom($roomId, $width, $height, [
            'architecture' => is_array($snapshot['architecture'] ?? null) ? $snapshot['architecture'] : [],
            'assets' => is_array($snapshot['assets'] ?? null) ? $snapshot['assets'] : [],
            'thumbnail' => is_string($existingThumb) ? $existingThumb : null,
        ], $userId);
    }

    /**
     * GET /api/search?q={query} logic
     */
    public function searchAsset(string $query): array
    {
        $like = '%' . $query . '%';

        $hwStmt = $this->pdo->prepare('
            SELECT h.ID AS hardware_id,
                   ANY_VALUE(h.NAME) AS name,
                   ANY_VALUE(n.IPADDRESS) AS ip,
                   ANY_VALUE(n.MACADDR) AS mac,
                   ANY_VALUE(h.USERID) AS username,
                   ANY_VALUE(a.room_id) AS room_id,
                   ANY_VALUE(l.name) AS room_name,
                   ANY_VALUE(f.name) AS floor_name,
                   ANY_VALUE(b.name) AS building_name
            FROM hardware h
            LEFT JOIN plugin_floorplan_assets a ON a.hardware_id = h.ID
            LEFT JOIN plugin_floorplan_locations l ON a.room_id = l.id
            LEFT JOIN plugin_floorplan_locations f ON l.parent_id = f.id
            LEFT JOIN plugin_floorplan_locations b ON f.parent_id = b.id
            LEFT JOIN networks n ON n.HARDWARE_ID = h.ID
            WHERE h.NAME LIKE :q OR n.IPADDRESS LIKE :q OR n.MACADDR LIKE :q OR h.USERID LIKE :q
            GROUP BY h.ID
            LIMIT 50
        ');
        $hwStmt->execute(['q' => $like]);
        $assets = $hwStmt->fetchAll();

        $roomStmt = $this->pdo->prepare('
            SELECT l.id, l.name, ANY_VALUE(p.name) as floor_name, ANY_VALUE(b.name) as building_name
            FROM plugin_floorplan_locations l
            LEFT JOIN plugin_floorplan_locations p ON l.parent_id = p.id
            LEFT JOIN plugin_floorplan_locations b ON p.parent_id = b.id
            WHERE l.type = "room" AND (l.name LIKE :q OR p.name LIKE :q OR b.name LIKE :q)
            GROUP BY l.id
            LIMIT 50
        ');
        $roomStmt->execute(['q' => $like]);
        $rooms = $roomStmt->fetchAll();

        return [
            'results' => [
                'assets' => $assets,
                'rooms' => $rooms,
            ],
        ];
    }

    /**
     * Delete a location with safety lock
     */
    public function deleteLocation(int $id): void
    {
        $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM plugin_floorplan_locations WHERE parent_id = ?');
        $stmt->execute([$id]);
        if ((int) $stmt->fetchColumn() > 0) {
            throw new Exception('Cannot delete location. It contains nested maps or floors.');
        }

        $stmt = $this->pdo->prepare('DELETE FROM plugin_floorplan_locations WHERE id = ?');
        $stmt->execute([$id]);
    }

    /**
     * Move a location to a new parent
     */
    public function moveLocation(int $id, ?int $newParentId): void
    {
        $stmt = $this->pdo->prepare('UPDATE plugin_floorplan_locations SET parent_id = ? WHERE id = ?');
        $stmt->execute([$newParentId, $id]);
    }

    /**
     * Update sequence/sort order
     */
    public function updateSortOrder(int $id, int $newOrder): void
    {
        $stmt = $this->pdo->prepare('UPDATE plugin_floorplan_locations SET sequence = ? WHERE id = ?');
        $stmt->execute([$newOrder, $id]);
    }

    /**
     * GET /api/unmapped logic
     */
    public function getUnmappedAssets(): array
    {
        $stmt = $this->pdo->query('
            SELECT h.ID as hardware_id,
                   h.NAME as hardware_name,
                   MAX(n.IPADDRESS) as ip,
                   MAX(n.MACADDR) as mac,
                   MAX(h.USERID) as username,
                   MAX(h.LASTCOME) as last_come,
                   MAX(UNIX_TIMESTAMP(h.LASTCOME)) as last_come_unix,
                   MAX(h.LASTDATE) as last_date
            FROM hardware h
            LEFT JOIN plugin_floorplan_assets a ON h.ID = a.hardware_id
            LEFT JOIN networks n ON h.ID = n.HARDWARE_ID
            WHERE a.hardware_id IS NULL
            GROUP BY h.ID
            ORDER BY h.NAME ASC
            LIMIT 100
        ');

        $assets = [];
        while ($row = $stmt->fetch()) {
            $assets[] = [
                'hardware_id' => (int) $row['hardware_id'],
                'hardware_name' => $row['hardware_name'] ?: 'Unknown',
                'ip' => $row['ip'],
                'mac' => $row['mac'],
                'username' => $row['username'],
                'last_come' => $row['last_come'],
                'last_come_iso' => self::formatUnixIso($row['last_come_unix']),
                'last_date' => $row['last_date'],
            ];
        }
        return $assets;
    }

    /**
     * Find the room ID where a given OCS hardware ID is currently placed, or null if unmapped.
     */
    public function findRoomByHardwareId(int $hardwareId): ?int
    {
        if ($hardwareId <= 0) {
            return null;
        }
        $stmt = $this->pdo->prepare(
            'SELECT room_id FROM plugin_floorplan_assets WHERE hardware_id = ? LIMIT 1'
        );
        $stmt->execute([$hardwareId]);
        $row = $stmt->fetch();
        return $row ? (int) $row['room_id'] : null;
    }

    /**
     * Returns spatial location metadata, thumbnail, and normalized marker rect
     * for the OCS Computer Details Floorplan card, or null if the host is unmapped.
     *
     * @return array<string, mixed>|null
     */
    public function getHardwareLocationCard(int $hardwareId): ?array
    {
        if ($hardwareId <= 0) {
            return null;
        }

        $stmt = $this->pdo->prepare('
            SELECT
                a.room_id,
                a.pos_x,
                a.pos_y,
                r.name AS room_name,
                f.name AS floor_name,
                b.name AS building_name,
                rd.thumbnail,
                rd.architecture_payload
            FROM plugin_floorplan_assets a
            INNER JOIN plugin_floorplan_locations r ON a.room_id = r.id
            LEFT JOIN plugin_floorplan_locations f ON r.parent_id = f.id
            LEFT JOIN plugin_floorplan_locations b ON f.parent_id = b.id
            LEFT JOIN plugin_floorplan_rooms_data rd ON rd.room_id = a.room_id
            WHERE a.hardware_id = ?
            LIMIT 1
        ');
        $stmt->execute([$hardwareId]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        $marker = null;
        if (!empty($row['architecture_payload'])) {
            $payload = json_decode((string) $row['architecture_payload'], true);
            $rawMarker = $payload['thumbnail_markers'][(string) $hardwareId] ?? null;
            if (is_array($rawMarker)) {
                $left = isset($rawMarker['left']) && is_numeric($rawMarker['left']) ? (float) $rawMarker['left'] : null;
                $top = isset($rawMarker['top']) && is_numeric($rawMarker['top']) ? (float) $rawMarker['top'] : null;
                $width = isset($rawMarker['width']) && is_numeric($rawMarker['width']) ? (float) $rawMarker['width'] : null;
                $height = isset($rawMarker['height']) && is_numeric($rawMarker['height']) ? (float) $rawMarker['height'] : null;
                if (
                    $left !== null && $top !== null && $width !== null && $height !== null
                    && $left >= 0 && $left <= 100
                    && $top >= 0 && $top <= 100
                    && $width > 0 && $width <= 100
                    && $height > 0 && $height <= 100
                ) {
                    $marker = [
                        'left' => round($left, 2),
                        'top' => round($top, 2),
                        'width' => round($width, 2),
                        'height' => round($height, 2),
                    ];
                }
            }
        }

        $thumbnail = is_string($row['thumbnail']) && str_starts_with($row['thumbnail'], 'data:image/')
            ? $row['thumbnail']
            : null;

        return [
            'hardware_id' => $hardwareId,
            'room_id' => (int) $row['room_id'],
            'room_name' => (string) $row['room_name'],
            'floor_name' => $row['floor_name'] !== null ? (string) $row['floor_name'] : null,
            'building_name' => $row['building_name'] !== null ? (string) $row['building_name'] : null,
            'pos_x' => (float) $row['pos_x'],
            'pos_y' => (float) $row['pos_y'],
            'thumbnail' => $thumbnail,
            'marker' => $marker,
        ];
    }

    /**
     * Rename a location
     */
    public function renameLocation(int $id, string $newName): void
    {
        $trimmed = trim($newName);
        if ($trimmed === '') {
            throw new InvalidArgumentException('Location name cannot be empty');
        }
        $stmt = $this->pdo->prepare('UPDATE plugin_floorplan_locations SET name = ? WHERE id = ?');
        $stmt->execute([$trimmed, $id]);
    }
}
