<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\User;
use App\Models\Week;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * 【新規作成】Week のテスト用ファクトリ。既定は未確定の週（目標・所感なし）。
 *
 * @extends Factory<Week>
 */
class WeekFactory extends Factory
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
            'start_date' => '2026-11-02',
            'weekly_goal' => null,
            'weekly_reflection' => null,
        ];
    }

    /**
     * 確定済みの週（is_confirmed と confirmed_at は一括代入できないため、ここで直接設定する）。
     */
    public function confirmed(): static
    {
        return $this->state(fn (array $attributes): array => [
            'weekly_reflection' => $attributes['weekly_reflection'] ?? '今週は、少しずつ生活のリズムが整ってきた。',
            'is_confirmed' => true,
            'confirmed_at' => '2026-11-09 08:30:00',
        ]);
    }
}
