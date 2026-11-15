<?php

declare(strict_types=1);

namespace App\UseCases\User;

use Illuminate\Support\Facades\Auth;

/**
 * 【新規作成】ログアウト（A-03）の業務操作。セッションを破棄し、CSRF トークンを再生成する。
 * 設計: docs/design/F-02_ログイン・ログアウト.md の 3。
 */
class LogoutAction
{
    /**
     * ログアウトする。
     */
    public function execute(): void
    {
        Auth::guard('web')->logout();

        if (request()->hasSession()) {
            request()->session()->invalidate();
            request()->session()->regenerateToken();
        }
    }
}
