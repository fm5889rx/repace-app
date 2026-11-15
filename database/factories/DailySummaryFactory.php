<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\DailySummary;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * 【新規作成】DailySummary のテスト用ファクトリ。気分・食事・日記がそろった1日分（食事は合計70文字以内）。
 *
 * @extends Factory<DailySummary>
 */
class DailySummaryFactory extends Factory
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
            'morning_mood' => 60,
            'fatigue' => 40,
            'day_mood' => 55,
            'breakfast' => 'トースト',
            'lunch' => 'うどん',
            'snack' => null,
            'dinner' => '焼き魚',
            'alcohol' => null,
            'diary' => 'リワークで運動した。',
        ];
    }
}
