<?php

namespace Tests;

use App\Models\User;
use App\Models\WeekStartSetting;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Carbon;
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

    /**
     * 登録直後と同じ利用者（月曜始まり。2000-01-01 から）を作り、ログイン状態にする。
     */
    protected function signIn(?User $user = null): User
    {
        $user ??= User::factory()->create();
        if (! $user->weekStartSettings()->exists()) {
            WeekStartSetting::factory()->create(['user_id' => $user->id]);
        }
        $this->actingAs($user, 'web');

        return $user;
    }

    /**
     * 「今日」を固定する（既定は 2026-11-16（月）の正午。日本時間）。この週は 11/16〜11/22。
     */
    protected function today(string $at = '2026-11-16 12:00:00'): void
    {
        Carbon::setTestNow(Carbon::parse($at, 'Asia/Tokyo'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }
}
