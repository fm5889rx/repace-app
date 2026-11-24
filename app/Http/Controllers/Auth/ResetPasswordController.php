<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\ResetPasswordRequest;
use App\UseCases\User\ResetPasswordAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】A-07 パスワード再設定（メールなしの本人確認つき）。受け付けて Action に渡し、204 で返すだけの薄い層。
 * 再設定したあとは、ログインしない（W-01 でログインし直す）。
 */
class ResetPasswordController extends Controller
{
    /**
     * 本人確認のうえパスワードを更新し、204 で返す。
     */
    public function __invoke(ResetPasswordRequest $request, ResetPasswordAction $action): JsonResponse
    {
        $action->execute(
            (string) $request->validated('email'),
            (string) $request->validated('name'),
            (string) $request->validated('password'),
        );

        return response()->json(null, 204);
    }
}
