<?php

declare(strict_types=1);

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

/**
 * 【変更】アプリの起動時の設定。API のレート制限（利用者ごとに1分に5回）を定義する。
 * - activation: A-05 の招待コードの試行（固定コードの総当たりを防ぐ）。
 * - encouragement: R-09 の労いメッセージ（外部 API の呼びすぎを防ぐ）。
 */
class AppServiceProvider extends ServiceProvider
{
    /**
     * アプリのサービスを登録する。
     */
    public function register(): void
    {
        //
    }

    /**
     * 起動時に、レート制限を定義する。
     */
    public function boot(): void
    {
        $perUser = fn (Request $request): Limit => Limit::perMinute(5)->by((string) ($request->user()?->id ?? $request->ip()));

        RateLimiter::for('activation', $perUser);
        RateLimiter::for('encouragement', $perUser);
    }
}
