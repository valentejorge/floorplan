<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['GET']);

$roomId = isset($_GET['room_id']) ? (int) $_GET['room_id'] : 0;
if ($roomId <= 0) {
    floorplan_json_error(400, 'Invalid room_id');
}

$limit = isset($_GET['limit']) ? (int) $_GET['limit'] : 50;

try {
    echo json_encode([
        'status' => 'success',
        'data' => $ctx['engine']->getRevisions($roomId, $limit),
    ]);
} catch (Throwable $e) {
    floorplan_json_error(500, 'Failed to load revisions', $e);
}
