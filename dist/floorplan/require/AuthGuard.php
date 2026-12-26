<?php

declare(strict_types=1);

namespace Floorplan;

use RuntimeException;

class AuthException extends RuntimeException
{
    public function __construct(string $message, int $httpStatusCode = 401)
    {
        parent::__construct($message, $httpStatusCode);
    }
}

class AuthGuard
{
    /**
     * Validates that the current PHP session belongs to an authenticated OCS user
     * with permission to access the required OCS page (default: ms_floorplan).
     *
     * @param array<string, mixed> $session
     * @return array{user: string}
     */
    public static function requireSession(array $session, string $requiredPage = 'ms_floorplan'): array
    {
        $ocs = $session['OCS'] ?? null;
        if (!is_array($ocs)) {
            throw new AuthException('Authentication required', 401);
        }

        $loggedUser = isset($ocs['loggeduser']) ? trim((string) $ocs['loggeduser']) : '';
        if ($loggedUser === '') {
            throw new AuthException('Authentication required', 401);
        }

        $profile = $ocs['profile'] ?? null;
        if (is_object($profile)) {
            $profileName = method_exists($profile, 'getName') ? (string) $profile->getName() : '';
            $isSuperAdmin = ($profileName === 'sadmin');

            if (!$isSuperAdmin && method_exists($profile, 'hasPage') && !$profile->hasPage($requiredPage)) {
                throw new AuthException('Forbidden: insufficient permissions for floorplan', 403);
            }
        }

        return ['user' => $loggedUser];
    }

    /**
     * Enforces allowed HTTP methods for an endpoint.
     *
     * @param array<string, mixed> $server
     * @param string[] $allowedMethods
     */
    public static function requireMethod(array $server, array $allowedMethods): void
    {
        $method = strtoupper((string) ($server['REQUEST_METHOD'] ?? 'GET'));
        $allowed = array_map('strtoupper', $allowedMethods);

        if (!in_array($method, $allowed, true)) {
            throw new AuthException('Method not allowed', 405);
        }
    }

    /**
     * Guards mutating requests against cross-origin CSRF by checking Origin / Referer
     * against the HTTP Host header whenever either header is present.
     *
     * @param array<string, mixed> $server
     */
    public static function requireSameOrigin(array $server): void
    {
        $method = strtoupper((string) ($server['REQUEST_METHOD'] ?? 'GET'));
        if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return;
        }

        $hostHeader = (string) ($server['HTTP_HOST'] ?? '');
        if ($hostHeader === '') {
            return;
        }

        $expectedHost = self::extractHost($hostHeader);

        if (!empty($server['HTTP_ORIGIN'])) {
            $originHost = self::extractHostFromUrl((string) $server['HTTP_ORIGIN']);
            if ($originHost === '' || strcasecmp($originHost, $expectedHost) !== 0) {
                throw new AuthException('Forbidden: cross-origin request rejected', 403);
            }
            return;
        }

        if (!empty($server['HTTP_REFERER'])) {
            $refererHost = self::extractHostFromUrl((string) $server['HTTP_REFERER']);
            if ($refererHost === '' || strcasecmp($refererHost, $expectedHost) !== 0) {
                throw new AuthException('Forbidden: cross-origin referer rejected', 403);
            }
        }
    }

    private static function extractHost(string $hostHeader): string
    {
        $parsed = parse_url('http://' . trim($hostHeader), PHP_URL_HOST);
        return is_string($parsed) ? strtolower($parsed) : strtolower(trim($hostHeader));
    }

    private static function extractHostFromUrl(string $url): string
    {
        $parsed = parse_url(trim($url), PHP_URL_HOST);
        return is_string($parsed) ? strtolower($parsed) : '';
    }
}
