<?php

declare(strict_types=1);

use Floorplan\AuthException;
use Floorplan\AuthGuard;
use PHPUnit\Framework\TestCase;

class FakeOcsProfile
{
    private string $name;
    /** @var string[] */
    private array $pages;

    /** @param string[] $pages */
    public function __construct(string $name, array $pages)
    {
        $this->name = $name;
        $this->pages = $pages;
    }

    public function getName(): string
    {
        return $this->name;
    }

    public function hasPage(string $page): bool
    {
        return in_array($page, $this->pages, true);
    }
}

class AuthGuardTest extends TestCase
{
    public function testRejectsEmptySessionWith401(): void
    {
        $this->expectException(AuthException::class);
        $this->expectExceptionCode(401);

        AuthGuard::requireSession([]);
    }

    public function testRejectsSessionWithoutLoggedUserWith401(): void
    {
        $this->expectException(AuthException::class);
        $this->expectExceptionCode(401);

        AuthGuard::requireSession(['OCS' => ['loggeduser' => '']]);
    }

    public function testRejectsUserWithoutFloorplanPagePermissionWith403(): void
    {
        $profile = new FakeOcsProfile('readonly', ['ms_all_computers']);

        $this->expectException(AuthException::class);
        $this->expectExceptionCode(403);

        AuthGuard::requireSession([
            'OCS' => [
                'loggeduser' => 'limited_user',
                'profile' => $profile,
            ],
        ]);
    }

    public function testAllowsAuthenticatedUserWithFloorplanPage(): void
    {
        $profile = new FakeOcsProfile('admin', ['ms_floorplan']);

        $auth = AuthGuard::requireSession([
            'OCS' => [
                'loggeduser' => 'jorge',
                'profile' => $profile,
            ],
        ]);

        $this->assertSame('jorge', $auth['user']);
    }

    public function testAllowsSuperAdminProfile(): void
    {
        $profile = new FakeOcsProfile('sadmin', []);

        $auth = AuthGuard::requireSession([
            'OCS' => [
                'loggeduser' => 'admin',
                'profile' => $profile,
            ],
        ]);

        $this->assertSame('admin', $auth['user']);
    }

    public function testRejectsDisallowedHttpMethodWith405(): void
    {
        $this->expectException(AuthException::class);
        $this->expectExceptionCode(405);

        AuthGuard::requireMethod(['REQUEST_METHOD' => 'GET'], ['POST']);
    }

    public function testAllowsExpectedHttpMethod(): void
    {
        AuthGuard::requireMethod(['REQUEST_METHOD' => 'POST'], ['POST']);
        $this->assertTrue(true);
    }

    public function testRejectsCrossOriginPostWith403(): void
    {
        $this->expectException(AuthException::class);
        $this->expectExceptionCode(403);

        AuthGuard::requireSameOrigin([
            'REQUEST_METHOD' => 'POST',
            'HTTP_HOST' => 'localhost',
            'HTTP_ORIGIN' => 'https://evil.example.com',
        ]);
    }

    public function testAllowsSameOriginPost(): void
    {
        AuthGuard::requireSameOrigin([
            'REQUEST_METHOD' => 'POST',
            'HTTP_HOST' => 'localhost:80',
            'HTTP_ORIGIN' => 'http://localhost',
        ]);
        $this->assertTrue(true);
    }

    public function testAllowsSameOriginRefererWhenOriginMissing(): void
    {
        AuthGuard::requireSameOrigin([
            'REQUEST_METHOD' => 'POST',
            'HTTP_HOST' => '127.0.0.1',
            'HTTP_REFERER' => 'http://127.0.0.1/ocsreports/index.php?function=ms_floorplan',
        ]);
        $this->assertTrue(true);
    }
}
