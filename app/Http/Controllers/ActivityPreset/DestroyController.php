<?php

declare(strict_types=1);

namespace App\Http\Controllers\ActivityPreset;

use App\Http\Controllers\Controller;
use App\UseCases\ActivityPreset\DeletePresetAction;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * 【新規作成】P-02 選択肢の削除。Action に渡し、204 で返すだけの薄い層（ルートのパラメータ名 {id} と引数名を一致させる）。
 */
class DestroyController extends Controller
{
    /**
     * 選択肢を削除する。
     */
    public function __invoke(Request $request, string $id, DeletePresetAction $action): Response
    {
        $action->execute($request->user(), $id);

        return response()->noContent();
    }
}
