<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;

abstract class TestCase extends BaseTestCase
{
    /**
     * 外部サービスへの実通信を防ぐ（モックしていないリクエストは例外にして、テストを失敗させる）。
     */
    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
    }

    /**
     * SPA（Next.js）からのリクエストと同じ Origin を付ける。
     * Sanctum は、この Origin が SANCTUM_STATEFUL_DOMAINS にあるときだけ、セッションと Cookie 認証を使う。
     *
     * @return array<string, string>
     */
    protected function spaHeaders(): array
    {
        return ['Origin' => 'http://localhost:3000', 'Accept' => 'application/json'];
    }
}
