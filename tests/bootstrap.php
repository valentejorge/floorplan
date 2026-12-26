<?php

declare(strict_types=1);

// Define OCS constants that are usually defined by OCS header.php
if (!defined('AJAX')) {
    define('AJAX', true);
}
if (!defined('DO_NOT_REQUIRE_GUI')) {
    define('DO_NOT_REQUIRE_GUI', true);
}

// Include canonical backend classes
$requireDir = file_exists(__DIR__ . '/../dist/floorplan/require/MapEngine.php')
    ? __DIR__ . '/../dist/floorplan/require'
    : __DIR__ . '/../require';

require_once $requireDir . '/MapEngine.php';
if (file_exists($requireDir . '/AuthGuard.php')) {
    require_once $requireDir . '/AuthGuard.php';
}

/**
 * Returns a PDO connection pointing strictly to the isolated test database.
 * Refuses to connect to the live OCS development database (`ocsweb`) to
 * prevent accidental data loss.
 */
function getTestDbConnection(): PDO
{
    $host = getenv('FLOORPLAN_TEST_DB_HOST') ?: '127.0.0.1';
    $port = getenv('FLOORPLAN_TEST_DB_PORT') ?: '3306';
    $db   = getenv('FLOORPLAN_TEST_DB_NAME') ?: 'ocsweb_test';
    $user = getenv('FLOORPLAN_TEST_DB_USER') ?: 'ocsuser';
    $pass = getenv('FLOORPLAN_TEST_DB_PASS') ?: 'ocspass';

    if ($db === 'ocsweb') {
        throw new RuntimeException(
            'Refusing to run destructive test suite against live database "ocsweb". Use "ocsweb_test".'
        );
    }

    $dsn = "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4";
    $pdo = new PDO($dsn, $user, $pass);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

    return $pdo;
}
