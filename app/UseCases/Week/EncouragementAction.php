<?php

declare(strict_types=1);

namespace App\UseCases\Week;

use App\Exceptions\WeekNotConfirmedException;
use App\Models\User;
use App\Services\EncouragementService;
use Carbon\CarbonImmutable;

/**
 * 【新規作成】R-09 労いメッセージの作成の業務操作。設計: docs/design/F-14_週確定時の労いメッセージ.md の 4。
 * 確定済みの週だけ（未確定は 409）。週の集計の数値（記録した日数・平均睡眠時間・朝の気分と疲労感の平均）を、
 * サーバーが DB から計算して EncouragementService に渡す（クライアントから数値を受け取らない）。保存しない。
 */
class EncouragementAction
{
    public function __construct(private readonly ShowWeekAction $showWeek, private readonly EncouragementService $service) {}

    /**
     * その週の労いメッセージを返す。
     *
     * @return array{message: string, source: 'ai'|'fallback'}
     *
     * @throws WeekNotConfirmedException 週が確定していない（409）
     */
    public function execute(User $user, CarbonImmutable $start): array
    {
        $view = $this->showWeek->execute($user, $start);
        if (! ($view->week?->is_confirmed ?? false)) {
            throw new WeekNotConfirmedException;
        }

        return $this->service->generate($this->stats($view));
    }

    /**
     * 週の集計の数値を求める（入力のない項目は null）。
     *
     * @return array{recorded_days: int, avg_sleep_hours: ?float, avg_morning_mood: ?int, avg_fatigue: ?int}
     */
    private function stats(WeekView $view): array
    {
        $dates = array_map(fn (CarbonImmutable $d): string => $d->toDateString(), $view->range->days());

        $recorded = array_filter($dates, fn (string $d): bool => $view->segments->has($d) && $view->segments->get($d)->isNotEmpty() || $view->summaries->has($d));
        $sleeps = array_filter(array_map(fn (string $d): int => $view->sleepMinutes[$d] ?? 0, $dates), fn (int $m): bool => $m > 0);
        $moods = $view->summaries->pluck('morning_mood')->filter(fn ($v) => $v !== null);
        $fatigues = $view->summaries->pluck('fatigue')->filter(fn ($v) => $v !== null);

        return [
            'recorded_days' => count($recorded),
            'avg_sleep_hours' => $sleeps === [] ? null : round(array_sum($sleeps) / count($sleeps) / 60, 1),
            'avg_morning_mood' => $moods->isEmpty() ? null : (int) round($moods->avg()),
            'avg_fatigue' => $fatigues->isEmpty() ? null : (int) round($fatigues->avg()),
        ];
    }
}
