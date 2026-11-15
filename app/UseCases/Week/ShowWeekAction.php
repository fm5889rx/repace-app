<?php

declare(strict_types=1);

namespace App\UseCases\Week;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use App\Services\SleepCalculator;
use App\Services\WeekCalendar;
use Carbon\CarbonImmutable;

/**
 * 【新規作成】R-01 週の取得の業務操作。設計: 設計書 5.2、docs/design/F-03 の 4。
 * 日付を含む週（利用者の週開始曜日の履歴で区切る）の、weeks・daily_summaries・activity_segments を
 * 日付範囲で絞って取得する（履歴を含めて4クエリ。行の作成やロックはしない）。
 * 睡眠時間は、起きた日に全体を数える規則で計算する。週の前日と翌日の区間も読む。
 */
class ShowWeekAction
{
    public function __construct(private readonly WeekCalendar $calendar, private readonly SleepCalculator $sleep) {}

    /**
     * その日を含む週のデータを返す。
     */
    public function execute(User $user, CarbonImmutable $date): WeekView
    {
        $range = $this->calendar->weekContaining($this->calendar->settingsOf($user), $date);
        $start = $range->start->toDateString();
        $end = $range->end->toDateString();

        $week = Week::where('user_id', $user->id)->where('start_date', $start)->first();

        $summaries = DailySummary::where('user_id', $user->id)
            ->whereBetween('record_date', [$start, $end])
            ->get()
            ->keyBy(fn (DailySummary $s): string => $s->record_date->toDateString());

        $segments = ActivitySegment::where('user_id', $user->id)
            ->whereBetween('record_date', [$range->start->subDay()->toDateString(), $range->end->addDay()->toDateString()])
            ->orderBy('record_date')->orderBy('start_minute')->orderBy('end_minute')->orderBy('id')
            ->get()
            ->groupBy(fn (ActivitySegment $s): string => $s->record_date->toDateString());

        $dates = array_map(fn (CarbonImmutable $d): string => $d->toDateString(), $range->days());
        $sleepByDate = $segments->map(
            fn ($day) => $day->where('is_sleep', true)->map(fn (ActivitySegment $s): array => [$s->start_minute, $s->end_minute])->values()->all(),
        )->all();

        return new WeekView($range, $week, $summaries, $segments, $this->sleep->minutesByDate($sleepByDate, $dates));
    }
}
