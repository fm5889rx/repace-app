<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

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

        // Vercel（rewrites）と Render のリバースプロキシを経由して届くため、X-Forwarded-* を信頼する。
        // 信頼しないと、HTTPS で来ていても Laravel が HTTP と誤認し、URL の生成・リダイレクトが http になる。
        // Render は、前段のロードバランサーしかコンテナに届かない（直接の接続はない）ため、すべてを信頼してよい。
        $middleware->trustProxies(at: '*');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // 未ログインで保護された API を呼んだとき（401）。フロントは W-01 へ遷移する（設計書 5.3）
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            return response()->json(['message' => 'ログインしていません。'], 401);
        });

        // 試行・呼び出しが多すぎる（429。A-05・R-09）。設計書 3.4 の文言
        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            return response()->json(['message' => '試行回数が多すぎます。しばらくしてからやり直してください。'], 429, $e->getHeaders());
        });

        // 存在しない資源・他人の資源（404）。モデル名などの内部情報を出さず、存在の有無も漏らさない
        $exceptions->render(function (ModelNotFoundException|NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => '見つかりませんでした。'], 404);
            }
        });
    })->create();
