<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * 【新規作成】A-04 ユーザー情報。ログイン中の利用者の基本情報を返す（フロントは起動時にログイン状態の判定に使う）。
 */
class CurrentUserController extends Controller
{
    /**
     * ログイン中の利用者情報を 200 で返す（未ログインは、認証ミドルウェアが 401 にする）。
     */
    public function __invoke(Request $request): JsonResponse
    {
        return (new UserResource($request->user()))->response();
    }
}
