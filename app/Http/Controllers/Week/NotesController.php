<?php

declare(strict_types=1);

namespace App\Http\Controllers\Week;

use App\Http\Controllers\Controller;
use App\Http\Requests\Week\SaveNotesRequest;
use App\UseCases\Week\SaveNotesAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-04 週の目標・所感の保存。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class NotesController extends Controller
{
    /**
     * 目標・所感を保存して返す。
     */
    public function __invoke(SaveNotesRequest $request, SaveNotesAction $action): JsonResponse
    {
        $data = $action->execute(
            $request->user(),
            CarbonImmutable::parse((string) $request->validated('start_date')),
            $request->safe()->only(['weekly_goal', 'weekly_reflection']),
        );

        return response()->json(['data' => $data]);
    }
}
