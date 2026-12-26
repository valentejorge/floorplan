<?php

declare(strict_types=1);

require_once __DIR__ . '/../../require/bootstrap_ajax.php';

$ctx = floorplan_init_ajax(['POST']);
$data = floorplan_read_json_body();

$action = isset($data['action']) ? (string) $data['action'] : '';
if ($action === '') {
    floorplan_json_error(400, 'Invalid payload or missing action');
}

$pdo = $ctx['pdo'];
$engine = $ctx['engine'];

try {
    if ($action === 'delete') {
        $type = (string) ($data['type'] ?? '');
        $id = (int) ($data['id'] ?? 0);

        if ($id <= 0 || !in_array($type, ['room', 'floor', 'building'], true)) {
            floorplan_json_error(400, 'Invalid id or type for delete');
        }

        $engine->deleteLocation($id);
        echo json_encode(['status' => 'success']);
    } elseif ($action === 'rename') {
        $id = (int) ($data['id'] ?? 0);
        $name = trim((string) ($data['name'] ?? ''));
        if ($id <= 0 || $name === '') {
            floorplan_json_error(400, 'Valid id and non-empty name are required');
        }
        $engine->renameLocation($id, $name);
        echo json_encode(['status' => 'success']);
    } elseif ($action === 'move') {
        $id = (int) ($data['id'] ?? $data['room_id'] ?? 0);
        $newParentId = (int) ($data['parent_id'] ?? $data['new_floor_id'] ?? 0);
        if ($id <= 0 || $newParentId <= 0) {
            floorplan_json_error(400, 'Missing id or parent_id for move');
        }
        $engine->moveLocation($id, $newParentId);
        echo json_encode(['status' => 'success']);
    } elseif ($action === 'reorder') {
        $updates = $data['updates'] ?? null;
        if (!is_array($updates)) {
            floorplan_json_error(400, 'Invalid updates payload');
        }

        $pdo->beginTransaction();
        try {
            foreach ($updates as $u) {
                if (!is_array($u) || !isset($u['id'], $u['sort_order'])) {
                    continue;
                }
                $engine->updateSortOrder((int) $u['id'], (int) $u['sort_order']);
            }
            $pdo->commit();
            echo json_encode(['status' => 'success']);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    } else {
        floorplan_json_error(400, 'Unknown action');
    }
} catch (InvalidArgumentException $e) {
    floorplan_json_error(400, $e->getMessage());
} catch (Exception $e) {
    // Domain safety locks (e.g., cannot delete parent with children) return 400
    if (str_starts_with($e->getMessage(), 'Cannot delete location')) {
        floorplan_json_error(400, $e->getMessage());
    }
    floorplan_json_error(500, 'Tree operation failed', $e);
}
