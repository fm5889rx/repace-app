<?php

declare(strict_types=1);

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Services\WeekCalendar;
use App\Services\WeekStartService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * 【新規作成】S-02 週開始曜日の設定の取得（W-04 用）。
 * 今日に有効な開始曜日、予定されている変更（なければ null）、選べる最初の日 P を返す。
 */
class SettingsShowController extends Controller
{
    /**
     * W-04 の表示に必要な値を返す。
     */
    public function __invoke(Request $request, WeekCalendar $calendar, WeekStartService $service): JsonResponse
    {
        $user = $request->user();
        $settings = $calendar->settingsOf($user);

        return response()->json(['data' => [
            'week_start_day' => $calendar->weekContaining($settings, $calendar->today())->weekStartDay,
            'scheduled' => $service->scheduled($user, $settings),
            'selectable_from' => $service->selectableFrom($user, $settings)->toDateString(),
        ]]);
    }
}
