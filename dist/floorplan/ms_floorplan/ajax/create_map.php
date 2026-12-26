<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['POST']);
$data = floorplan_read_json_body();

$roomName = isset($data['room_name']) ? trim((string) $data['room_name']) : '';
if ($roomName === '') {
    floorplan_json_error(400, 'Invalid payload or missing room_name');
}

$width = !empty($data['width']) ? (int) $data['width'] : 1200;
$height = !empty($data['height']) ? (int) $data['height'] : 800;
if ($width <= 0 || $height <= 0 || $width > 20000 || $height > 20000) {
    floorplan_json_error(400, 'Invalid canvas dimensions');
}

$pdo = $ctx['pdo'];
$engine = $ctx['engine'];

try {
    $pdo->beginTransaction();

    $buildingId = null;
    if (!empty($data['building_id'])) {
        $buildingId = (int) $data['building_id'];
    } elseif (!empty($data['building_name'])) {
        $buildingId = $engine->createLocation(null, 'building', (string) $data['building_name']);
    }

    $floorId = null;
    if (!empty($data['floor_id'])) {
        $floorId = (int) $data['floor_id'];
    } elseif (!empty($data['floor_name'])) {
        $floorId = $engine->createLocation($buildingId, 'floor', (string) $data['floor_name']);
    }

    $roomId = $engine->createLocation($floorId, 'room', $roomName);

    $initialArchitecture = json_encode(['walls' => [], 'floors' => [], 'furniture' => []]);
    $stmtData = $pdo->prepare(
        'INSERT INTO plugin_floorplan_rooms_data (room_id, canvas_width, canvas_height, architecture_payload) VALUES (?, ?, ?, ?)'
    );
    $stmtData->execute([$roomId, $width, $height, $initialArchitecture]);

    $pdo->commit();

    http_response_code(201);
    echo json_encode(['status' => 'success', 'room_id' => $roomId]);
} catch (InvalidArgumentException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    floorplan_json_error(400, $e->getMessage());
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    floorplan_json_error(500, 'Failed to create map', $e);
}
