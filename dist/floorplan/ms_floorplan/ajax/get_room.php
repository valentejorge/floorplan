<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['GET']);

$id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
if ($id <= 0) {
    floorplan_json_error(400, 'Invalid room ID');
}

try {
    echo json_encode($ctx['engine']->getRoom($id));
} catch (InvalidArgumentException $e) {
    floorplan_json_error(404, $e->getMessage());
} catch (Throwable $e) {
    floorplan_json_error(500, 'Failed to load room', $e);
}
