<?php

declare(strict_types=1);

namespace App\UseCases\Activity;

use App\Exceptions\WeekConfirmedException;
use App\Models\ActivityPreset;
use App\Models\ActivitySegment;
use App\Models\User;
use App\Models\Week;
use App\Services\SleepCalculator;
use App\Services\WeekCalendar;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * 【新規作成】R-02 行動記録の保存の業務操作（その日の区間を丸ごと置き換える。過去日のコピー F-13 も同じ）。
 * 設計: docs/design/F-03_24時間行動記録入力.md の 3〜5、docs/design/tables/activity_segments.md の 3、weeks.md の 3。
 * 1つのトランザクションで、対象の週の weeks の行を（なければ作って）ロックし、確定済みなら 409、
 * その日の区間を全削除して挿入し、新しく現れた行動内容を選択肢に学習する。途中で失敗したら全体をロールバックする。
 */
class SaveActivitiesAction
{
    public function __construct(private readonly WeekCalendar $calendar, private readonly SleepCalculator $sleep) {}

    /**
     * その日の区間を置き換え、保存後の区間と睡眠時間（分）を返す。
     *
     * @param  list<array{start_minute: int, end_minute: int, content: string, is_sleep: bool, is_highlight: bool}>  $segments
     * @return array{segments: Collection<int, ActivitySegment>, sleep_minutes: int}
     *
     * @throws WeekConfirmedException 対象の週が確定済み（409）
     */
    public function execute(User $user, CarbonImmutable $date, array $segments): array
    {
        $day = $date->toDateString();
        $weekStart = $this->calendar->weekContaining($this->calendar->settingsOf($user), $date)->start;

        DB::transaction(function () use ($user, $day, $weekStart, $segments): void {
            $week = $this->lockedWeek($user, $weekStart->toDateString());
            if ($week->is_confirmed) {
                throw new WeekConfirmedException;
            }

            // 学習の差分用に、保存前の内容を控える
            $before = ActivitySegment::where('user_id', $user->id)->where('record_date', $day)->pluck('content')->all();

            ActivitySegment::where('user_id', $user->id)->where('record_date', $day)->delete();
            foreach ($segments as $row) {
                ActivitySegment::create($row + ['user_id' => $user->id, 'record_date' => $day]);
            }

            $this->learn($user, array_values(array_diff(array_unique(array_column($segments, 'content')), $before)));
        });

        return $this->read($user, $date);
    }

    /**
     * 週の行を取得し、なければ作り、行ロック（lockForUpdate）をかけて取得し直す。
     * 同時に別の処理が作って UNIQUE 違反になったときは、エラーにせず取得し直す。
     */
    private function lockedWeek(User $user, string $start): Week
    {
        $exists = Week::where('user_id', $user->id)->where('start_date', $start)->exists();
        if (! $exists) {
            try {
                Week::create(['user_id' => $user->id, 'start_date' => $start]);
            } catch (QueryException) {
                // 同時に作られた。次の取得で拾う
            }
        }

        return Week::where('user_id', $user->id)->where('start_date', $start)->lockForUpdate()->firstOrFail();
    }

    /**
     * 新しく現れた行動内容ごとに、選択肢を更新する（なければ追加して利用回数1、あれば加算して最終利用日時を更新）。
     * 同時に同じ文言が追加されて UNIQUE 違反になったときは、追加ではなく加算に切り替える。
     * 学習で is_sleep=true の行は作らない（「睡眠」は登録時に作る）。
     *
     * @param  list<string>  $contents  保存後にあって、保存前になかった行動内容（正規化済み）
     */
    private function learn(User $user, array $contents): void
    {
        $now = now('Asia/Tokyo');
        foreach ($contents as $content) {
            $hash = ActivityPreset::hashLabel($content);
            $query = ActivityPreset::where('user_id', $user->id)->where('label_hash', $hash);

            $preset = $query->first();
            if ($preset === null) {
                try {
                    ActivityPreset::create(['user_id' => $user->id, 'label' => $content, 'is_sleep' => false, 'use_count' => 1, 'last_used_at' => $now]);

                    continue;
                } catch (QueryException) {
                    $preset = ActivityPreset::where('user_id', $user->id)->where('label_hash', $hash)->first();
                }
            }
            $preset?->increment('use_count', 1, ['last_used_at' => $now]);
        }
    }

    /**
     * 保存後のその日の区間と、睡眠時間（分）を読む（睡眠は前日・翌日の区間も使って計算する）。
     *
     * @return array{segments: Collection<int, ActivitySegment>, sleep_minutes: int}
     */
    private function read(User $user, CarbonImmutable $date): array
    {
        $rows = ActivitySegment::where('user_id', $user->id)
            ->whereBetween('record_date', [$date->subDay()->toDateString(), $date->addDay()->toDateString()])
            ->orderBy('record_date')->orderBy('start_minute')->orderBy('end_minute')->orderBy('id')
            ->get();

        $sleepByDate = $rows->where('is_sleep', true)
            ->groupBy(fn (ActivitySegment $s): string => $s->record_date->toDateString())
            ->map(fn ($day) => $day->map(fn (ActivitySegment $s): array => [$s->start_minute, $s->end_minute])->values()->all())
            ->all();
        $day = $date->toDateString();

        return [
            'segments' => $rows->filter(fn (ActivitySegment $s): bool => $s->record_date->toDateString() === $day)->values(),
            'sleep_minutes' => $this->sleep->minutesByDate($sleepByDate, [$day])[$day],
        ];
    }
}
