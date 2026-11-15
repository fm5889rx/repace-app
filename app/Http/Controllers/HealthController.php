<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】H-01 ヘルスチェック。Render の無料枠のスリープ復帰（コールドスタート）の確認に使う。
 * 認証不要・DB に触れない軽量な応答で、起動していれば 200 を返す。
 */
class HealthController extends Controller
{
    /**
     * 起動していることを 200 で返す。
     */
    public function __invoke(): JsonResponse
    {
        return response()->json(['status' => 'ok']);
    }
}
