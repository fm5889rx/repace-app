<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】ログインの失敗が上限（同じ メール+IP で5回）に達し、24時間ロック中であることを表す。
 * 429 と設計書 3.4 のメッセージを返す（F-02）。
 */
class LoginLockedException extends Exception
{
    public function __construct()
    {
        parent::__construct('ログインに5回失敗したため、24時間ログインできません。時間をおいてからやり直してください。');
    }

    /**
     * 429 の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 429);
    }
}
