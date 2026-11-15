<?php

declare(strict_types=1);

namespace App\Http\Controllers\Activity;

use App\Http\Controllers\Controller;
use App\Http\Requests\Activity\RecordedDaysRequest;
use App\UseCases\Activity\ListRecordedDaysAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-08 行動がある日の一覧。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class RecordedDaysController extends Controller
{
    /**
     * 指定した月の、行動がある日付の一覧を返す。
     */
    public function __invoke(RecordedDaysRequest $request, ListRecordedDaysAction $action): JsonResponse
    {
        $month = (string) $request->validated('month');

        return response()->json(['data' => ['month' => $month, 'dates' => $action->execute($request->user(), $month)]]);
    }
}
