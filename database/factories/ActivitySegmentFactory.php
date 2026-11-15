<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\ActivitySegment;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * 【新規作成】ActivitySegment のテスト用ファクトリ。既定は 9:00〜9:30 の「診察」（強調）。
 *
 * @extends Factory<ActivitySegment>
 */
class ActivitySegmentFactory extends Factory
{
    /**
     * 既定の状態。
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'record_date' => '2026-11-02',
            'start_minute' => 540,
            'end_minute' => 570,
            'content' => '診察',
            'is_sleep' => false,
            'is_highlight' => true,
        ];
    }

    /**
     * 睡眠の区間にする。
     */
    public function sleep(int $startMinute = 0, int $endMinute = 420): static
    {
        return $this->state(fn (): array => [
            'start_minute' => $startMinute,
            'end_minute' => $endMinute,
            'content' => '睡眠',
            'is_sleep' => true,
            'is_highlight' => false,
        ]);
    }
}
