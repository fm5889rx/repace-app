<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】確定済みの週への書き込みを表す（409）。設計: docs/design/tables/weeks.md の 3、設計書 3.4。
 * 確定済みの週の行動・サマリー・目標・所感は、変更できない（閲覧と印刷のみ）。
 */
class WeekConfirmedException extends Exception
{
    public function __construct()
    {
        parent::__construct('この週は確定済みのため、変更できません。閲覧と印刷のみできます。');
    }

    /**
     * 409 の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
