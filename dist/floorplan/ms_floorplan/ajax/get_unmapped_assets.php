<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['GET']);

try {
    echo json_encode([
        'status' => 'success',
        'data' => $ctx['engine']->getUnmappedAssets(),
    ]);
} catch (Throwable $e) {
    floorplan_json_error(500, 'Failed to load unmapped assets', $e);
}
