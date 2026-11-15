<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\UseCases\User\LogoutAction;
use Illuminate\Http\Response;

/**
 * 【新規作成】A-03 ログアウト。Action に渡し、204 で返すだけの薄い層。
 */
class LogoutController extends Controller
{
    /**
     * ログアウトして 204 を返す。
     */
    public function __invoke(LogoutAction $action): Response
    {
        $action->execute();

        return response()->noContent();
    }
}
