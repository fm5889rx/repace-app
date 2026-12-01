<?php

declare(strict_types=1);

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】すでに確定済みの週を、もう一度確定しようとしたことを表す（R-07。409）。
 * 設計: docs/design/F-11_週の確定.md の 3。確定済みの週は、解除（R-10）するまで、もう一度確定できない。
 */
class WeekAlreadyConfirmedException extends Exception
{
    public function __construct()
    {
        parent::__construct('この週はすでに完成しています。');
    }

    /**
     * 409 の JSON を返す。
     */
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
