<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】週の開始曜日の変更履歴との整合性が崩れるため、週の確定を解除できないことを表す（R-10。422）。
 * 設計: docs/design/F-11_週の確定.md の 3。次の週から開始曜日が切り替わる週（移行週）は、
 * 週の終わりが設定の切り替え日で決まっているため、確定の解除を受け付けない。
 */
class WeekUnconfirmBlockedException extends Exception
{
    public function __construct()
    {
        parent::__construct('週の開始曜日の変更履歴があるため、この週の確定は解除できません。');
    }

    /**
     * 422（code: week_unconfirm_blocked）の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'errors' => ['start_date' => [$this->getMessage()]],
            'code' => 'week_unconfirm_blocked',
        ], 422);
    }
}
