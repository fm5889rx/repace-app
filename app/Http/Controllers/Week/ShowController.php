<?php

declare(strict_types=1);

namespace App\Http\Controllers\Week;

use App\Http\Controllers\Controller;
use App\Http\Requests\Week\ShowWeekRequest;
use App\Http\Resources\WeekResource;
use App\UseCases\Week\ShowWeekAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-01 週の取得。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class ShowController extends Controller
{
    /**
     * その日を含む週の全データを返す。
     */
    public function __invoke(ShowWeekRequest $request, ShowWeekAction $action): JsonResponse
    {
        $view = $action->execute($request->user(), CarbonImmutable::parse((string) $request->validated('date')));

        return (new WeekResource($view))->response();
    }
}
