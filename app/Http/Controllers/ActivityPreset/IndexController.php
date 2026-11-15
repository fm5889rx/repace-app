<?php

declare(strict_types=1);

namespace App\Http\Controllers\ActivityPreset;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityPresetResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * 【新規作成】R-05 選択肢の一覧。睡眠を先頭に固定し、残りは利用回数の多い順（ActivityPreset の ordered スコープ）。
 */
class IndexController extends Controller
{
    /**
     * 自分の選択肢を、並び順どおりに返す。
     */
    public function __invoke(Request $request): JsonResponse
    {
        $presets = $request->user()->activityPresets()->ordered()->get();

        return response()->json(['data' => ActivityPresetResource::collection($presets)->resolve()]);
    }
}
