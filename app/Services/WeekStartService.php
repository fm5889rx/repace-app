<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\User;
use App\Models\Week;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * 【新規作成】週開始曜日の設定（W-04・S-01）に必要な値の計算。設計: docs/design/F-09_週開始曜日設定.md の 3・4。
 * - P（選べる最初の日）: 今日（Asia/Tokyo）を含む週が未確定ならその週の開始日、確定済みならその週の終了日の翌日。
 * - L（最新の記録日）: 日次サマリー・行動区間の最大の日付と、データを持つ週（目標・所感がある、または確定済み）の
 *   開始日の最大値のうち、最も新しい日。記録がなければ null。
 * - 予定（予約）: 今日より後の effective_from を持つ設定の行（最も近い1つ）。
 */
class WeekStartService
{
    public function __construct(private readonly WeekCalendar $calendar) {}

    /**
     * 選べる最初の日 P。
     *
     * @param  Collection<int, array{from: CarbonImmutable, day: int}>|null  $settings
     */
    public function selectableFrom(User $user, ?Collection $settings = null): CarbonImmutable
    {
        $settings ??= $this->calendar->settingsOf($user);
        $week = $this->calendar->weekContaining($settings, $this->calendar->today());

        $confirmed = Week::where('user_id', $user->id)
            ->where('start_date', $week->start->toDateString())
            ->where('is_confirmed', true)
            ->exists();

        return $confirmed ? $week->end->addDay() : $week->start;
    }

    /**
     * 最新の記録日 L（記録がなければ null）。
     */
    public function latestRecordDate(User $user): ?CarbonImmutable
    {
        $dates = [
            DailySummary::where('user_id', $user->id)->max('record_date'),
            ActivitySegment::where('user_id', $user->id)->max('record_date'),
            Week::where('user_id', $user->id)
                ->where(fn ($q) => $q->whereNotNull('weekly_goal')->orWhereNotNull('weekly_reflection')->orWhere('is_confirmed', true))
                ->max('start_date'),
        ];

        $latest = collect($dates)->filter()->map(fn ($d): string => substr((string) $d, 0, 10))->max();

        return $latest === null ? null : CarbonImmutable::parse($latest);
    }

    /**
     * 予定されている変更（今日より後の effective_from の最も近い行）。なければ null。
     *
     * @param  Collection<int, array{from: CarbonImmutable, day: int}>|null  $settings
     * @return array{effective_from: string, week_start_day: int}|null
     */
    public function scheduled(User $user, ?Collection $settings = null): ?array
    {
        $settings ??= $this->calendar->settingsOf($user);
        $next = $settings->first(fn (array $s): bool => $s['from']->gt($this->calendar->today()));

        return $next === null ? null : ['effective_from' => $next['from']->toDateString(), 'week_start_day' => $next['day']];
    }
}
