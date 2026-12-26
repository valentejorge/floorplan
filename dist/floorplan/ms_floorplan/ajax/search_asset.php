<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['GET']);

$query = isset($_GET['q']) ? trim((string) $_GET['q']) : '';
if ($query === '') {
    echo json_encode(['results' => ['assets' => [], 'rooms' => []]]);
    exit;
}

try {
    echo json_encode($ctx['engine']->searchAsset($query));
} catch (Throwable $e) {
    floorplan_json_error(500, 'Search failed', $e);
}
