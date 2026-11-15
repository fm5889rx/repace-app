<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\RegisterRequest;
use App\Http\Resources\UserResource;
use App\UseCases\User\RegisterAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】A-01 ユーザー登録。受け付けて Action に渡し、201 で返すだけの薄い層。
 */
class RegisterController extends Controller
{
    /**
     * 登録して、ログイン状態の利用者情報を 201 で返す。
     */
    public function __invoke(RegisterRequest $request, RegisterAction $action): JsonResponse
    {
        $user = $action->execute($request->safe()->only(['name', 'email', 'password']));

        return (new UserResource($user))->response()->setStatusCode(201);
    }
}
