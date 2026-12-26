<?php

declare(strict_types=1);

use Floorplan\AuthException;
use Floorplan\AuthGuard;
use Floorplan\MapEngine;

if (!defined('AJAX')) {
    define('AJAX', true);
}
$debut = true;

$ocsRoot = realpath(__DIR__ . '/../../..');
if ($ocsRoot !== false) {
    // Load OCS Profile class BEFORE session_start() so $_SESSION['OCS']['profile'] unserializes cleanly
    $profileFile = $ocsRoot . '/require/config/Profile.php';
    if (file_exists($profileFile)) {
        require_once $profileFile;
    }
    $dbConfigFile = $ocsRoot . '/dbconfig.inc.php';
    if (file_exists($dbConfigFile)) {
        require_once $dbConfigFile;
    }
}

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/AuthGuard.php';
require_once __DIR__ . '/MapEngine.php';

/**
 * Sends a structured JSON error response and terminates execution.
 * Internal exception details are written to the server error log, never exposed.
 */
function floorplan_json_error(int $statusCode, string $message, ?Throwable $e = null): void
{
    if ($e !== null && $statusCode >= 500) {
        error_log('[floorplan] ' . $e->getMessage());
    }
    http_response_code($statusCode);
    echo json_encode([
        'status' => 'error',
        'error' => $message,
        'message' => $message,
    ]);
    exit;
}

/**
 * Bootstraps an authenticated Floorplan AJAX endpoint.
 *
 * @param string[] $allowedMethods
 * @return array{user: string, pdo: PDO, engine: MapEngine}
 */
function floorplan_init_ajax(array $allowedMethods = ['GET']): array
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');

    if (session_status() === PHP_SESSION_NONE) {
        @session_start();
    }

    try {
        AuthGuard::requireMethod($_SERVER, $allowedMethods);
        AuthGuard::requireSameOrigin($_SERVER);
        $auth = AuthGuard::requireSession($_SESSION, 'ms_floorplan');
    } catch (AuthException $e) {
        floorplan_json_error($e->getCode() ?: 401, $e->getMessage());
    }

    try {
        $pdo = get_floorplan_pdo();
        $engine = new MapEngine($pdo);
    } catch (Throwable $e) {
        floorplan_json_error(500, 'Internal server error', $e);
    }

    return [
        'user' => $auth['user'],
        'pdo' => $pdo,
        'engine' => $engine,
    ];
}

/**
 * Reads and decodes a JSON request body.
 *
 * @return array<string, mixed>
 */
function floorplan_read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        floorplan_json_error(400, 'Empty JSON payload');
    }

    $data = json_decode($raw, true);
    if (!is_array($data)) {
        floorplan_json_error(400, 'Invalid JSON payload');
    }

    return $data;
}
