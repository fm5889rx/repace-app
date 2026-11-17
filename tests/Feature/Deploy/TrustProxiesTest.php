<?php

declare(strict_types=1);

namespace Tests\Feature\Deploy;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * 【新規作成】本番（Vercel の rewrites と Render のリバースプロキシ経由）で、X-Forwarded-* を信頼する設定の Feature テスト。
 * 信頼しないと、HTTPS で届いても Laravel が HTTP と誤認し、生成する URL が http になる（bootstrap/app.php の trustProxies）。
 */
class TrustProxiesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();

        // 受け取ったリクエストが、HTTPS・どのホストとして見えているかを返すだけのテスト用ルート
        Route::get('/__proxy-check', fn (Request $request) => response()->json([
            'secure' => $request->isSecure(),
            'host' => $request->getHost(),
            'url' => url('/example'),
        ]));
    }

    public function test_プロキシ経由でhttpsのとき_httpsのリクエストとして扱い_urlもhttpsになる(): void
    {
        $this->withHeaders([
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'repace.example.com',
            'X-Forwarded-Port' => '443',
        ])->getJson('/__proxy-check', ['REMOTE_ADDR' => '10.20.30.40'])
            ->assertOk()
            ->assertJson([
                'secure' => true,
                'host' => 'repace.example.com',
                'url' => 'https://repace.example.com/example',
            ]);
    }

    public function test_プロキシを経由しない直接のhttpでは_httpのままになる(): void
    {
        $this->getJson('/__proxy-check')
            ->assertOk()
            ->assertJson(['secure' => false]);
    }

    public function test_信頼するプロキシは接続元のipを問わない(): void
    {
        // Render では、コンテナに届くのは前段のロードバランサーだけ。IP が毎回変わるため、すべてを信頼する
        foreach (['10.0.0.1', '172.16.5.9', '203.0.113.7'] as $ip) {
            $this->withHeaders(['X-Forwarded-Proto' => 'https'])
                ->getJson('/__proxy-check', ['REMOTE_ADDR' => $ip])
                ->assertOk()
                ->assertJson(['secure' => true]);
        }
    }
}
