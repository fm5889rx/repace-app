<?php

declare(strict_types=1);

namespace App\UseCases\Activity;

use App\Models\ActivitySegment;
use App\Models\User;
use Carbon\CarbonImmutable;

/**
 * 【新規作成】R-08 行動がある日の一覧の業務操作（F-13 のコピー元のカレンダーに点を付ける日付）。
 * 指定した月の、行動の区間が1件以上ある日付を、重複なく昇順で返す（user_id と record_date の範囲で絞る）。
 */
class ListRecordedDaysAction
{
    /**
     * その月の、行動がある日付（YYYY-MM-DD）の一覧を返す。
     *
     * @return list<string>
     */
    public function execute(User $user, string $month): array
    {
        $first = CarbonImmutable::createFromFormat('!Y-m', $month);

        return ActivitySegment::where('user_id', $user->id)
            ->whereBetween('record_date', [$first->toDateString(), $first->endOfMonth()->toDateString()])
            ->select('record_date')->distinct()->orderBy('record_date')
            ->get()
            ->map(fn (ActivitySegment $s): string => $s->record_date->toDateString())
            ->all();
    }
}
