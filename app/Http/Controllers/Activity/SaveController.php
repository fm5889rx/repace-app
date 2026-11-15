<?php

declare(strict_types=1);

namespace App\Http\Controllers\Activity;

use App\Http\Controllers\Controller;
use App\Http\Requests\Activity\SaveActivitiesRequest;
use App\Http\Resources\ActivitySegmentResource;
use App\UseCases\Activity\SaveActivitiesAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-02 行動記録の保存。受け付けて Action に渡し、保存後の区間と睡眠時間を 200 で返すだけの薄い層。
 */
class SaveController extends Controller
{
    /**
     * その日の区間を置き換えて返す。
     */
    public function __invoke(SaveActivitiesRequest $request, SaveActivitiesAction $action): JsonResponse
    {
        $date = (string) $request->validated('date');
        $result = $action->execute($request->user(), CarbonImmutable::parse($date), $request->segments());

        return response()->json(['data' => [
            'date' => $date,
            'segments' => ActivitySegmentResource::collection($result['segments'])->resolve(),
            'sleep_hours' => round($result['sleep_minutes'] / 60, 1),
        ]]);
    }
}
