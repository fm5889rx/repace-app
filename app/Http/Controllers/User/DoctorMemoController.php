<?php

declare(strict_types=1);

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\DoctorMemoRequest;
use App\UseCases\User\UpdateDoctorMemoAction;
use Illuminate\Http\JsonResponse;

/**
 * 【新規作成】A-06 診察メモの保存。受け付けて Action に渡し、200 で返すだけの薄い層。
 */
class DoctorMemoController extends Controller
{
    /**
     * 診察メモを保存して返す。
     */
    public function __invoke(DoctorMemoRequest $request, UpdateDoctorMemoAction $action): JsonResponse
    {
        $user = $action->execute($request->user(), $request->validated('doctor_memo'));

        return response()->json(['data' => ['doctor_memo' => $user->doctor_memo]]);
    }
}
