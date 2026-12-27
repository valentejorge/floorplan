<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['GET']);

$id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
$hardwareId = isset($_GET['hardware_id'])
    ? (int) $_GET['hardware_id']
    : (isset($_GET['systemid']) ? (int) $_GET['systemid'] : 0);

try {
    if ($id <= 0 && $hardwareId > 0) {
        $resolvedRoomId = $ctx['engine']->findRoomByHardwareId($hardwareId);
        if ($resolvedRoomId === null) {
            floorplan_json_error(404, 'Hardware is not placed on any floorplan');
        }
        $id = $resolvedRoomId;
    }

    if ($id <= 0) {
        floorplan_json_error(400, 'Invalid room ID');
    }

    echo json_encode($ctx['engine']->getRoom($id));
} catch (InvalidArgumentException $e) {
    floorplan_json_error(404, $e->getMessage());
} catch (Throwable $e) {
    floorplan_json_error(500, 'Failed to load room', $e);
}
