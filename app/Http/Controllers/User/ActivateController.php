<?php

declare(strict_types=1);

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\ActivateRequest;
use App\Http\Resources\UserResource;
use App\UseCases\User\ActivateAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】A-05 アクティベーション。受け付けて Action に渡し、A-04 と同じ形式で 200 を返すだけの薄い層。
 */
class ActivateController extends Controller
{
    /**
     * 招待コードが一致すれば、プレミアムアクセスを有効にする。
     */
    public function __invoke(ActivateRequest $request, ActivateAction $action): JsonResponse
    {
        $user = $action->execute($request->user(), (string) $request->validated('invite_code'));

        return (new UserResource($user))->response();
    }
}
