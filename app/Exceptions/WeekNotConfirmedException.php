<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】確定していない週で、確定済みの週だけに許す操作（労いメッセージ R-09）を呼んだことを表す（409）。
 */
class WeekNotConfirmedException extends Exception
{
    public function __construct()
    {
        parent::__construct('この週はまだ完成していません。');
    }

    /**
     * 409 の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
