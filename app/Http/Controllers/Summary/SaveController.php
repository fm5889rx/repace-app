<?php

declare(strict_types=1);

namespace App\Http\Controllers\Summary;

use App\Http\Controllers\Controller;
use App\Http\Requests\Summary\SaveSummaryRequest;
use App\UseCases\Summary\SaveSummaryAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-03 サマリーの保存。受け付けて Action に渡し、その日のサマリー全体を 200 で返すだけの薄い層。
 */
class SaveController extends Controller
{
    /**
     * 送られた項目だけを更新して、その日のサマリーを返す。
     */
    public function __invoke(SaveSummaryRequest $request, SaveSummaryAction $action): JsonResponse
    {
        $date = (string) $request->validated('date');
        $summary = $action->execute($request->user(), CarbonImmutable::parse($date), $request->summaryInput());

        return response()->json(['data' => ['date' => $date, 'summary' => $summary]]);
    }
}
