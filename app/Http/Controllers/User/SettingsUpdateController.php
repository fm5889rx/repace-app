<?php

declare(strict_types=1);

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\UpdateSettingsRequest;
use App\UseCases\User\UpdateSettingsAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】S-01 週開始曜日の設定。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class SettingsUpdateController extends Controller
{
    /**
     * 選んだ日以降の週に、その日の曜日を適用する。
     */
    public function __invoke(UpdateSettingsRequest $request, UpdateSettingsAction $action): JsonResponse
    {
        $data = $action->execute($request->user(), CarbonImmutable::parse((string) $request->validated('week_start_date')));

        return response()->json(['data' => $data]);
    }
}
