<?php

declare(strict_types=1);

namespace App\UseCases\Week;

use App\Models\ActivitySegment;
use App\Models\DailySummary;
use App\Models\Week;
use App\Services\WeekRange;
use Illuminate\Support\Collection;

/**
 * 【新規作成】R-01 週の取得の結果（画面の描画に必要な、1週間分のデータ）。
 */
final readonly class WeekView
{
    /**
     * @param  Week|null  $week  weeks の行（まだ作られていない週は null）
     * @param  Collection<string, DailySummary>  $summaries  日付（Y-m-d）→ サマリー
     * @param  Collection<string, Collection<int, ActivitySegment>>  $segments  日付（Y-m-d）→ 区間（開始の昇順）
     * @param  array<string, int>  $sleepMinutes  日付 → 睡眠時間（分）
     */
    public function __construct(
        public WeekRange $range,
        public ?Week $week,
        public Collection $summaries,
        public Collection $segments,
        public array $sleepMinutes,
    ) {}
}
