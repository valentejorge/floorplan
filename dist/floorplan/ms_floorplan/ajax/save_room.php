<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['POST']);
$data = floorplan_read_json_body();

$roomId = isset($data['id']) ? (int) $data['id'] : 0;
if ($roomId <= 0) {
    floorplan_json_error(400, 'Missing or invalid room id in payload');
}

$width = isset($data['width']) ? (int) $data['width'] : 1200;
$height = isset($data['height']) ? (int) $data['height'] : 800;

try {
    $revisionId = $ctx['engine']->saveRoom($roomId, $width, $height, $data, $ctx['user']);
    echo json_encode([
        'status' => 'success',
        'revision_id' => $revisionId,
        'unchanged' => !$ctx['engine']->didLastSaveCreateRevision(),
    ]);
} catch (InvalidArgumentException $e) {
    floorplan_json_error(400, $e->getMessage());
} catch (Throwable $e) {
    floorplan_json_error(500, 'Failed to save room', $e);
}
