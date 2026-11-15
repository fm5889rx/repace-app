<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // SPA（Next.js）からの Cookie 認証を有効にする（Sanctum。SANCTUM_STATEFUL_DOMAINS の端末だけ）
        $middleware->statefulApi();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // 未ログインで保護された API を呼んだとき（401）。フロントは W-01 へ遷移する（設計書 5.3）
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            return response()->json(['message' => 'ログインしていません。'], 401);
        });
    })->create();
