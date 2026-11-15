<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\LoginRequest;
use App\Http\Resources\UserResource;
use App\UseCases\User\LoginAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】A-02 ログイン。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class LoginController extends Controller
{
    /**
     * 認証して、利用者情報を 200 で返す。
     */
    public function __invoke(LoginRequest $request, LoginAction $action): JsonResponse
    {
        $user = $action->execute(
            (string) $request->validated('email'),
            (string) $request->validated('password'),
            (string) $request->ip(),
        );

        return (new UserResource($user))->response();
    }
}
