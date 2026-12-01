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
 * - password-reset: A-07 のパスワード再設定（メールごと・IP ごとに 1 分 5 回）。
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

        // A-07 パスワード再設定: メールごと・IP ごとの両方で 1 分に 5 回まで（総当たりと、特定の利用者への集中攻撃を防ぐ）
        RateLimiter::for('password-reset', fn (Request $request): array => [
            Limit::perMinute(5)->by('ip:'.$request->ip()),
            Limit::perMinute(5)->by('email:'.mb_strtolower(trim((string) $request->input('email')))),
        ]);
    }
}
