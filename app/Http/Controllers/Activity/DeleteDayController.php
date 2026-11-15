<?php

declare(strict_types=1);

namespace App\Http\Controllers\Activity;

use App\Http\Controllers\Controller;
use App\Http\Requests\Activity\DeleteDayRequest;
use App\UseCases\Activity\DeleteDayAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\Response;

/**
 * 【新規作成】R-06 日の削除。Action に渡し、204 で返すだけの薄い層。
 */
class DeleteDayController extends Controller
{
    /**
     * その日の区間とサマリーを削除する。
     */
    public function __invoke(DeleteDayRequest $request, DeleteDayAction $action): Response
    {
        $action->execute($request->user(), CarbonImmutable::parse((string) $request->validated('date')));

        return response()->noContent();
    }
}
