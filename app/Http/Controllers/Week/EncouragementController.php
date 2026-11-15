<?php

declare(strict_types=1);

namespace App\Http\Controllers\Week;

use App\Http\Controllers\Controller;
use App\Http\Requests\Week\EncouragementRequest;
use App\UseCases\Week\EncouragementAction;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】R-09 労いメッセージの作成。受け付けて Action に渡し、200 で返すだけの薄い層（保存しない）。
 */
class EncouragementController extends Controller
{
    /**
     * 確定済みの週の労いメッセージ（message と、source: ai か fallback）を返す。常に 200（外部の失敗は定型文）。
     */
    public function __invoke(EncouragementRequest $request, EncouragementAction $action): JsonResponse
    {
        $data = $action->execute($request->user(), CarbonImmutable::parse((string) $request->validated('start_date')));

        return response()->json(['data' => $data]);
    }
}
