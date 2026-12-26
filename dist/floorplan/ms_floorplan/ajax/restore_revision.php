<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['POST']);
$data = floorplan_read_json_body();

$roomId = isset($data['room_id']) ? (int) $data['room_id'] : 0;
$revisionId = isset($data['revision_id']) ? (int) $data['revision_id'] : 0;

if ($roomId <= 0 || $revisionId <= 0) {
    floorplan_json_error(400, 'Valid room_id and revision_id are required');
}

try {
    $newRevisionId = $ctx['engine']->restoreRevision($roomId, $revisionId, $ctx['user']);
    $room = $ctx['engine']->getRoom($roomId);
    echo json_encode([
        'status' => 'success',
        'revision_id' => $newRevisionId,
        'data' => $room,
    ]);
} catch (InvalidArgumentException $e) {
    floorplan_json_error(404, $e->getMessage());
} catch (Throwable $e) {
    floorplan_json_error(500, 'Failed to restore revision', $e);
}
