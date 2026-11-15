<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Carbon\CarbonInterface;

/**
 * 【新規作成】週の区切りの計算（週開始曜日の履歴から、日付ごとの開始曜日・週の開始日を求める）。
 * 設計: docs/design/tables/week_start_settings.md の 3、設計書 5.2。
 * 今は「今日に有効な開始曜日」だけを実装している（A-01・A-02・A-04 の week_start_day）。
 * 週の開始日・終了日の計算は、週の取得（R-01）の実装で、このクラスに足す。
 */
class WeekCalendar
{
    /**
     * 指定した日（既定は今日。Asia/Tokyo）に有効な開始曜日（0=日〜6=土）を返す。
     * 履歴は effective_from の昇順で1回だけ取得し、日付 X 以前で最大の行を使う。
     * 行が見つからない（登録時の 2000-01-01 の行がない）ときは、既定の月曜（1）。
     */
    public function weekStartDayOn(User $user, ?CarbonInterface $date = null): int
    {
        $day = ($date ?? now('Asia/Tokyo'))->toDateString();

        $row = $user->weekStartSettings()
            ->whereDate('effective_from', '<=', $day)
            ->orderByDesc('effective_from')
            ->first();

        return $row === null ? 1 : $row->week_start_day;
    }
}
