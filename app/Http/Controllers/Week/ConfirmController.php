<?php

declare(strict_types=1);

namespace App\Http\Controllers\Week;

use App\Http\Controllers\Controller;
use App\Http\Requests\Week\ConfirmWeekRequest;
use App\UseCases\Week\ConfirmWeekAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-07 週の確定。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class ConfirmController extends Controller
{
    /**
     * 目標・所感を保存して週を確定し、確定後の状態を返す。
     */
    public function __invoke(ConfirmWeekRequest $request, ConfirmWeekAction $action): JsonResponse
    {
        $start = (string) $request->validated('start_date');
        $week = $action->execute($request->user(), CarbonImmutable::parse($start), $request->safe()->only(['weekly_goal', 'weekly_reflection']));

        return response()->json(['data' => [
            'start_date' => $start,
            'weekly_goal' => $week->weekly_goal,
            'weekly_reflection' => $week->weekly_reflection,
            'is_confirmed' => $week->is_confirmed,
            'confirmed_at' => $week->confirmed_at?->toIso8601String(),
        ]]);
    }
}
