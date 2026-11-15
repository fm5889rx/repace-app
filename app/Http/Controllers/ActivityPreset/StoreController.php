<?php

declare(strict_types=1);

namespace App\Http\Controllers\ActivityPreset;

use App\Http\Controllers\Controller;
use App\Http\Requests\ActivityPreset\StorePresetRequest;
use App\Http\Resources\ActivityPresetResource;
use App\UseCases\ActivityPreset\StorePresetAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】P-01 選択肢の追加。受け付けて Action に渡し、201 で返すだけの薄い層。
 */
class StoreController extends Controller
{
    /**
     * 選択肢を追加して返す。
     */
    public function __invoke(StorePresetRequest $request, StorePresetAction $action): JsonResponse
    {
        $preset = $action->execute($request->user(), (string) $request->validated('label'));

        return response()->json(['data' => (new ActivityPresetResource($preset))->resolve()], 201);
    }
}
