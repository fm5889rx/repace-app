<?php

declare(strict_types=1);

namespace App\Http\Controllers\Week;

use App\Http\Controllers\Controller;
use App\Http\Requests\Week\UnconfirmWeekRequest;
use App\UseCases\Week\UnconfirmWeekAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-10 週の確定の解除。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class UnconfirmController extends Controller
{
    /**
     * 週の確定を解除し、解除後の状態（目標・所感は残っている）を返す。
     */
    public function __invoke(UnconfirmWeekRequest $request, UnconfirmWeekAction $action): JsonResponse
    {
        $start = (string) $request->validated('start_date');
        $week = $action->execute($request->user(), CarbonImmutable::parse($start));

        return response()->json(['data' => [
            'start_date' => $start,
            'weekly_goal' => $week->weekly_goal,
            'weekly_reflection' => $week->weekly_reflection,
            'is_confirmed' => $week->is_confirmed,
            'confirmed_at' => $week->confirmed_at?->toIso8601String(),
        ]]);
    }
}
