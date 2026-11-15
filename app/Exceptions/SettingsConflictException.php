<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】週開始曜日の保存が重なった（UNIQUE 違反）ことを表す（S-01。409）。
 * 設計: docs/design/F-09_週開始曜日設定.md の 3、tables/week_start_settings.md の 4。
 */
class SettingsConflictException extends Exception
{
    public function __construct()
    {
        parent::__construct('設定の保存が重なりました。もう一度お試しください。');
    }

    /**
     * 409 の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
