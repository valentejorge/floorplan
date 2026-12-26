<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

/**
 * Live HTTP security contract tests against the OCS Inventory Docker stack.
 * Verifies that every Floorplan AJAX endpoint enforces OCS authentication
 * and HTTP method restrictions.
 */
class AjaxSecurityContractTest extends TestCase
{
    private string $ajaxBase;

    protected function setUp(): void
    {
        $base = rtrim(getenv('FLOORPLAN_OCS_URL') ?: 'http://127.0.0.1/ocsreports', '/');
        $this->ajaxBase = $base . '/extensions/floorplan/ms_floorplan/ajax';

        // Skip gracefully only if no local OCS server is reachable (e.g., offline CI unit-only run)
        $ctx = stream_context_create(['http' => ['timeout' => 2, 'ignore_errors' => true]]);
        if (@file_get_contents($this->ajaxBase . '/get_map_tree.php', false, $ctx) === false) {
            $this->markTestSkipped("OCS HTTP server not reachable at {$base}");
        }
    }

    /**
     * @return array{status: int, body: array<string, mixed>}
     */
    private function request(string $method, string $path, ?string $jsonBody = null): array
    {
        $headers = ["Accept: application/json"];
        $opts = [
            'method' => $method,
            'ignore_errors' => true,
            'timeout' => 5,
        ];
        if ($jsonBody !== null) {
            $headers[] = 'Content-Type: application/json';
            $opts['content'] = $jsonBody;
        }
        $opts['header'] = implode("\r\n", $headers);

        $ctx = stream_context_create(['http' => $opts]);
        $raw = (string) @file_get_contents($this->ajaxBase . '/' . ltrim($path, '/'), false, $ctx);

        $status = 0;
        if (!empty($http_response_header[0]) && preg_match('/HTTP\/\S+\s+(\d{3})/', $http_response_header[0], $m)) {
            $status = (int) $m[1];
        }

        $decoded = json_decode($raw, true);
        return [
            'status' => $status,
            'body' => is_array($decoded) ? $decoded : [],
        ];
    }

    public function testAllAjaxEndpointsRejectUnauthenticatedRequestsWith401(): void
    {
        $endpoints = [
            ['GET', 'get_map_tree.php'],
            ['GET', 'get_room.php?id=3'],
            ['GET', 'get_unmapped_assets.php'],
            ['GET', 'search_asset.php?q=HQ'],
            ['GET', 'get_revisions.php?room_id=3'],
            ['POST', 'save_room.php'],
            ['POST', 'create_map.php'],
            ['POST', 'manage_tree.php'],
            ['POST', 'restore_revision.php'],
        ];

        foreach ($endpoints as [$method, $path]) {
            $res = $this->request($method, $path, $method === 'POST' ? '{}' : null);
            $this->assertSame(
                401,
                $res['status'],
                "Expected 401 for unauthenticated {$method} {$path}, got {$res['status']}"
            );
            $this->assertSame('error', $res['body']['status'] ?? null);
        }
    }

    public function testMutatingEndpointsRejectGetWith405(): void
    {
        foreach (['save_room.php', 'create_map.php', 'manage_tree.php', 'restore_revision.php'] as $path) {
            $res = $this->request('GET', $path);
            $this->assertSame(
                405,
                $res['status'],
                "Expected 405 for GET {$path}, got {$res['status']}"
            );
        }
    }
}
