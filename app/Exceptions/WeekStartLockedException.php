<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】週開始曜日の設定で、P（まだ確定していない現在進行中の最新の週の初日）より前の日付が選ばれたことを表す。
 * 設計: docs/design/F-09_週開始曜日設定.md の 3。422 に code と details.selectable_from を付けて返す。
 */
class WeekStartLockedException extends Exception
{
    public function __construct(public readonly string $selectableFrom)
    {
        parent::__construct("週の開始日は、まだ確定していない現在進行中の週の初日（{$selectableFrom}）以降の日付を選んでください。確定済みの週は変更できません。");
    }

    /**
     * 422（code: week_start_locked）の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'errors' => ['week_start_date' => [$this->getMessage()]],
            'code' => 'week_start_locked',
            'details' => ['selectable_from' => $this->selectableFrom],
        ], 422);
    }
}
