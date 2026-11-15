<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * 【新規作成】ログイン済みの利用者が、登録（A-01）・ログイン（A-02）を呼んだときに 403 を返す。
 * フロントは 403 を受けたらメイン画面へ遷移する（設計書 5.3）。
 */
class RejectAuthenticated
{
    /**
     * ログイン済みなら 403、未ログインなら次へ進める。
     *
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response|JsonResponse
    {
        if (Auth::guard('web')->check()) {
            return response()->json(['message' => 'すでにログインしています。'], 403);
        }

        return $next($request);
    }
}
